import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { DiaSemana } from '../cursos/entities/horario.entity';
import { AreaArtistica } from '../programas/entities/programa.entity';
import { HorarioOferta } from './entities/oferta-curso.entity';
import { OfertaItemDto } from './dto/oferta.dto';

export interface FilaOfertaLeida {
  fila: number;                // número de fila en el Excel (para ubicar errores)
  curso: Partial<OfertaItemDto>;
  errores: string[];
}

const HOJA = 'Oferta';
const MAX_HORARIOS = 3;

// Columnas de la hoja "Oferta" (el orden define la plantilla)
const COLUMNAS = [
  { clave: 'tipo',        titulo: 'Tipo *',                      ancho: 12, nota: 'Nuevo o Antiguo' },
  { clave: 'nivel',       titulo: 'Nivel',                       ancho: 8,  nota: 'Número de nivel (1, 2, 3…). Obligatorio para Antiguo; Nuevo = 1 si se deja vacío' },
  { clave: 'nombre',      titulo: 'Nombre del curso *',          ancho: 32 },
  { clave: 'descripcion', titulo: 'Descripción',                 ancho: 40 },
  { clave: 'area',        titulo: 'Área artística',              ancho: 22, nota: 'Sugerencia para administración' },
  { clave: 'asignatura',  titulo: 'Asignatura sugerida',         ancho: 24, nota: 'Administración asigna la definitiva al aprobar' },
  { clave: 'edadMin',     titulo: 'Edad mínima',                 ancho: 11 },
  { clave: 'edadMax',     titulo: 'Edad máxima',                 ancho: 11 },
  { clave: 'cupo',        titulo: 'Cupo máximo *',               ancho: 12 },
  { clave: 'intensidad',  titulo: 'Horas por semana',            ancho: 12 },
  ...Array.from({ length: MAX_HORARIOS }, (_, i) => [
    { clave: `dia${i + 1}`,    titulo: `Día ${i + 1}${i === 0 ? ' *' : ''}`,         ancho: 12 },
    { clave: `inicio${i + 1}`, titulo: `Hora inicio ${i + 1}${i === 0 ? ' *' : ''}`, ancho: 12, nota: 'Formato 24 h, ej.: 14:00' },
    { clave: `fin${i + 1}`,    titulo: `Hora fin ${i + 1}${i === 0 ? ' *' : ''}`,    ancho: 12, nota: 'Formato 24 h, ej.: 16:00' },
  ]).flat(),
  { clave: 'observaciones', titulo: 'Observaciones',           ancho: 36 },
] as const;

type Clave = (typeof COLUMNAS)[number]['clave'];

const DIAS_ETIQUETA: Record<DiaSemana, string> = {
  [DiaSemana.LUNES]: 'Lunes', [DiaSemana.MARTES]: 'Martes', [DiaSemana.MIERCOLES]: 'Miércoles',
  [DiaSemana.JUEVES]: 'Jueves', [DiaSemana.VIERNES]: 'Viernes', [DiaSemana.SABADO]: 'Sábado',
  [DiaSemana.DOMINGO]: 'Domingo',
};

@Injectable()
export class OfertaExcelService {
  // ----------------------------------------------------------------
  // PLANTILLA
  // ----------------------------------------------------------------
  async generarPlantilla(): Promise<Buffer> {
    const libro = new ExcelJS.Workbook();
    libro.creator = 'Casa de la Cultura Girardota';

    const hoja = libro.addWorksheet(HOJA, { views: [{ state: 'frozen', ySplit: 1 }] });
    hoja.columns = COLUMNAS.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }));

    const encabezado = hoja.getRow(1);
    encabezado.height = 30;
    encabezado.eachCell((celda, n) => {
      celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17573A' } };
      celda.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      const nota = (COLUMNAS[n - 1] as { nota?: string }).nota;
      if (nota) celda.note = nota;
    });

    // Listas desplegables (filas 2 a 200)
    const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
    const dias = Object.values(DIAS_ETIQUETA);
    const areas = Object.values(AreaArtistica);
    dias.forEach((d, i) => (listas.getCell(i + 1, 1).value = d));
    areas.forEach((a, i) => (listas.getCell(i + 1, 2).value = a));

    const col = (clave: Clave) => COLUMNAS.findIndex((c) => c.clave === clave) + 1;
    for (let fila = 2; fila <= 200; fila++) {
      hoja.getCell(fila, col('tipo')).dataValidation = {
        type: 'list', allowBlank: true, formulae: ['"Nuevo,Antiguo"'],
        showErrorMessage: true, errorTitle: 'Tipo', error: 'Elige Nuevo o Antiguo',
      };
      hoja.getCell(fila, col('area')).dataValidation = {
        type: 'list', allowBlank: true, formulae: [`Listas!$B$1:$B$${areas.length}`],
      };
      for (let h = 1; h <= MAX_HORARIOS; h++) {
        hoja.getCell(fila, col(`dia${h}` as Clave)).dataValidation = {
          type: 'list', allowBlank: true, formulae: [`Listas!$A$1:$A$${dias.length}`],
          showErrorMessage: true, errorTitle: 'Día', error: 'Elige un día de la lista',
        };
        for (const c of [`inicio${h}`, `fin${h}`] as Clave[]) hoja.getCell(fila, col(c)).numFmt = '@';
      }
      for (const c of ['nivel', 'edadMin', 'edadMax', 'cupo'] as Clave[]) {
        hoja.getCell(fila, col(c)).dataValidation = {
          type: 'whole', operator: 'between', allowBlank: true, formulae: [0, 500],
          showErrorMessage: true, error: 'Debe ser un número entero',
        };
      }
    }

    this.hojaInstrucciones(libro);
    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  private hojaInstrucciones(libro: ExcelJS.Workbook) {
    const hoja = libro.addWorksheet('Instrucciones');
    hoja.getColumn(1).width = 110;
    const lineas: [string, boolean?][] = [
      ['Cómo diligenciar la oferta de cursos', true],
      [''],
      ['• Diligencia un curso por fila en la hoja "Oferta". Puedes incluir cursos para estudiantes nuevos y antiguos en el mismo archivo.'],
      ['• Tipo: "Nuevo" para estudiantes que inician; "Antiguo" para quienes continúan su proceso.'],
      ['• Nivel: número del nivel del curso (1, 2, 3, 4…). Es obligatorio para cursos de estudiantes antiguos. Para nuevos, si lo dejas vacío se asume Nivel 1.'],
      ['• Horarios: indica hasta 3 sesiones por semana (día, hora de inicio y hora de fin, en formato 24 horas: 14:00, 16:30).'],
      ['• Área artística y asignatura son sugerencias: administración asigna la asignatura definitiva y el salón al aprobar.'],
      ['• Las columnas marcadas con * son obligatorias.'],
      ['• No cambies el nombre ni el orden de las columnas.'],
      [''],
      ['Ejemplo', true],
      ['Antiguo | 2 | Guitarra intermedia | Técnica y repertorio… | Música | Guitarra | 10 | 17 | 15 | 4 | Martes | 14:00 | 16:00 | Jueves | 14:00 | 16:00'],
      ['Nuevo |  | Iniciación al ballet | Fundamentos de danza clásica | Danza | Ballet | 6 | 9 | 20 | 3 | Sábado | 08:00 | 11:00'],
    ];
    lineas.forEach(([texto, negrita], i) => {
      const celda = hoja.getCell(i + 1, 1);
      celda.value = texto;
      celda.alignment = { wrapText: true, vertical: 'top' };
      if (negrita) celda.font = { bold: true, size: 13 };
    });
  }

  // ----------------------------------------------------------------
  // LECTURA
  // ----------------------------------------------------------------
  async leer(buffer: Buffer): Promise<FilaOfertaLeida[]> {
    const libro = new ExcelJS.Workbook();
    try {
      await libro.xlsx.load(buffer as any);
    } catch {
      throw new BadRequestException('El archivo no es un Excel válido (.xlsx).');
    }

    const hoja = libro.getWorksheet(HOJA) ?? libro.worksheets[0];
    if (!hoja) throw new BadRequestException('El archivo no tiene hojas.');

    // Ubica cada columna por su título (tolera columnas movidas)
    const indice = new Map<Clave, number>();
    hoja.getRow(1).eachCell((celda, n) => {
      const titulo = this.normalizar(this.texto(celda.value));
      const col = COLUMNAS.find((c) => this.normalizar(c.titulo) === titulo);
      if (col) indice.set(col.clave, n);
    });
    const faltantes = (['tipo', 'nombre', 'cupo', 'dia1', 'inicio1', 'fin1'] as Clave[]).filter((c) => !indice.has(c));
    if (faltantes.length) {
      throw new BadRequestException(
        'El archivo no corresponde a la plantilla de oferta. Descarga la plantilla y copia allí tus cursos.',
      );
    }

    const filas: FilaOfertaLeida[] = [];
    hoja.eachRow({ includeEmpty: false }, (row, numero) => {
      if (numero === 1) return;
      const valor = (c: Clave) => (indice.has(c) ? row.getCell(indice.get(c)!).value : null);
      const textos = COLUMNAS.map((c) => this.texto(valor(c.clave))).filter(Boolean);
      if (!textos.length) return; // fila vacía (solo formato)
      filas.push(this.leerFila(numero, valor));
    });

    if (!filas.length) throw new BadRequestException('La hoja "Oferta" no tiene cursos.');
    if (filas.length > 100) throw new BadRequestException('Máximo 100 cursos por archivo.');
    return filas;
  }

  private leerFila(numero: number, valor: (c: Clave) => ExcelJS.CellValue): FilaOfertaLeida {
    const errores: string[] = [];

    const tipoTexto = this.normalizar(this.texto(valor('tipo')));
    const tipo = tipoTexto.startsWith('nuev') ? 'nuevo' : tipoTexto.startsWith('antig') ? 'antiguo' : null;
    if (!tipo) errores.push('Tipo: escribe "Nuevo" o "Antiguo".');

    let nivel = this.entero(valor('nivel'), 'Nivel', errores);
    if (nivel === null) {
      if (tipo === 'antiguo') errores.push('Nivel: es obligatorio para cursos de estudiantes antiguos.');
      nivel = 1;
    } else if (nivel < 1) {
      errores.push('Nivel: debe ser 1 o mayor.');
    }

    const nombre = this.texto(valor('nombre'));
    if (!nombre) errores.push('Nombre del curso: es obligatorio.');

    const edadMin = this.entero(valor('edadMin'), 'Edad mínima', errores);
    const edadMax = this.entero(valor('edadMax'), 'Edad máxima', errores);
    if (edadMin !== null && edadMax !== null && edadMax < edadMin) {
      errores.push('Edades: la edad máxima debe ser mayor o igual a la mínima.');
    }

    const cupo = this.entero(valor('cupo'), 'Cupo máximo', errores);
    if (cupo === null) errores.push('Cupo máximo: es obligatorio.');
    else if (cupo < 1) errores.push('Cupo máximo: debe ser mayor a 0.');

    const intensidadTexto = this.texto(valor('intensidad')).replace(',', '.');
    const intensidad = intensidadTexto ? Number(intensidadTexto) : null;
    if (intensidad !== null && Number.isNaN(intensidad)) errores.push('Horas por semana: debe ser un número.');

    const horarios: HorarioOferta[] = [];
    for (let h = 1; h <= MAX_HORARIOS; h++) {
      const diaTexto = this.texto(valor(`dia${h}` as Clave));
      const inicioCrudo = valor(`inicio${h}` as Clave);
      const finCrudo = valor(`fin${h}` as Clave);
      if (!diaTexto && !this.texto(inicioCrudo) && !this.texto(finCrudo)) continue;

      const dia = this.dia(diaTexto);
      const inicio = this.hora(inicioCrudo);
      const fin = this.hora(finCrudo);
      if (!dia) errores.push(`Horario ${h}: día no válido ("${diaTexto || 'vacío'}").`);
      if (!inicio) errores.push(`Horario ${h}: hora de inicio no válida.`);
      if (!fin) errores.push(`Horario ${h}: hora de fin no válida.`);
      if (inicio && fin && fin <= inicio) errores.push(`Horario ${h}: la hora de fin debe ser posterior a la de inicio.`);
      if (dia && inicio && fin) horarios.push({ diaSemana: dia, horaInicio: inicio, horaFin: fin });
    }
    if (!horarios.length && !errores.some((e) => e.startsWith('Horario'))) {
      errores.push('Horario: indica al menos un día con hora de inicio y fin.');
    }
    errores.push(...this.cruces(horarios));

    return {
      fila: numero,
      errores,
      curso: {
        tipoEstudiante: tipo ?? undefined,
        nivelNumero: nivel,
        nombre,
        descripcion: this.texto(valor('descripcion')) || null,
        areaSugerida: this.texto(valor('area')) || null,
        asignaturaSugerida: this.texto(valor('asignatura')) || null,
        edadMin,
        edadMax,
        capacidadMax: cupo ?? undefined,
        intensidadHoraria: intensidad,
        horarios,
        observaciones: this.texto(valor('observaciones')) || null,
      },
    };
  }

  // Sesiones del mismo curso que se cruzan el mismo día
  cruces(horarios: HorarioOferta[]): string[] {
    const errores: string[] = [];
    for (let i = 0; i < horarios.length; i++) {
      for (let j = i + 1; j < horarios.length; j++) {
        const a = horarios[i], b = horarios[j];
        if (a.diaSemana === b.diaSemana && a.horaInicio < b.horaFin && b.horaInicio < a.horaFin) {
          errores.push(`Horarios ${i + 1} y ${j + 1}: se cruzan el mismo día.`);
        }
      }
    }
    return errores;
  }

  // ----------------------------------------------------------------
  // Conversión de celdas
  // ----------------------------------------------------------------
  private texto(v: ExcelJS.CellValue): string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') {
      if (v instanceof Date) return v.toISOString();
      if ('richText' in v) return v.richText.map((t) => t.text).join('').trim();
      if ('text' in v) return String(v.text).trim();
      if ('result' in v) return this.texto(v.result as ExcelJS.CellValue);
      return '';
    }
    return String(v).trim();
  }

  private entero(v: ExcelJS.CellValue, campo: string, errores: string[]): number | null {
    const t = this.texto(v);
    if (!t) return null;
    const n = Number(t.replace(',', '.'));
    if (!Number.isInteger(n)) {
      errores.push(`${campo}: debe ser un número entero.`);
      return null;
    }
    return n;
  }

  private dia(t: string): DiaSemana | null {
    const n = this.normalizar(t);
    return (Object.values(DiaSemana) as string[]).includes(n) ? (n as DiaSemana) : null;
  }

  // Acepta "14:00", "2:00 pm", horas de Excel (Date o fracción del día)
  private hora(v: ExcelJS.CellValue): string | null {
    if (v === null || v === undefined || v === '') return null;
    const formatear = (h: number, m: number) =>
      h >= 0 && h < 24 && m >= 0 && m < 60 ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : null;

    if (v instanceof Date) return formatear(v.getUTCHours(), v.getUTCMinutes());
    if (typeof v === 'number') {
      const minutos = Math.round((v % 1) * 24 * 60);
      return formatear(Math.floor(minutos / 60), minutos % 60);
    }
    const t = this.normalizar(this.texto(v)).replace(/\s+/g, '').replace(/\./g, '');
    const m = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/.exec(t);
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const sufijo = m[3];
    if (sufijo) {
      if (h < 1 || h > 12) return null;
      if (sufijo.startsWith('p') && h !== 12) h += 12;
      if (sufijo.startsWith('a') && h === 12) h = 0;
    }
    return formatear(h, min);
  }

  private normalizar(t: string): string {
    return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
}

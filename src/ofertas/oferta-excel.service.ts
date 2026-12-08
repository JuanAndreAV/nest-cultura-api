import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { DiaSemana } from '../cursos/entities/horario.entity';
import { HorarioOferta } from './entities/oferta-curso.entity';
import { OfertaItemDto } from './dto/oferta.dto';

export interface FilaOfertaLeida {
  fila: number;                // número de fila en el Excel (para ubicar errores)
  curso: Partial<OfertaItemDto>;
  modalidad: string | null;    // nombre, solo para mostrar en la vista previa
  errores: string[];
}

interface ModalidadCatalogo { id: string; nombre: string; manejaNiveles: boolean }

const HOJA = 'Oferta';
const MAX_SESIONES = 2; // un curso se dicta una o dos veces por semana

// Plantilla simplificada: una fila por curso, horario tentativo en una sola celda por día
const COLUMNAS = [
  { clave: 'modalidad',     titulo: 'Modalidad *',          ancho: 20, nota: 'Formación continua, Extensión o Primera infancia' },
  { clave: 'tipo',          titulo: 'Tipo *',               ancho: 11, nota: 'Nuevo o Antiguo' },
  { clave: 'nivel',         titulo: 'Nivel',                ancho: 8,  nota: 'Número de nivel (1, 2, 3…). Solo para Formación continua' },
  { clave: 'nombre',        titulo: 'Nombre del curso *',   ancho: 30 },
  { clave: 'area',          titulo: 'Área artística',       ancho: 20 },
  { clave: 'asignatura',    titulo: 'Asignatura sugerida',  ancho: 22, nota: 'Coordinación asigna la definitiva al aprobar' },
  { clave: 'edadMin',       titulo: 'Edad mínima',          ancho: 11 },
  { clave: 'edadMax',       titulo: 'Edad máxima',          ancho: 11 },
  { clave: 'cupo',          titulo: 'Cupo *',               ancho: 9 },
  { clave: 'dia1',          titulo: 'Día 1 *',              ancho: 12 },
  { clave: 'horario1',      titulo: 'Horario 1 *',          ancho: 14, nota: 'Tentativo. Ej.: 14:00-16:00' },
  { clave: 'dia2',          titulo: 'Día 2',                ancho: 12, nota: 'Solo si el curso se dicta dos veces por semana' },
  { clave: 'horario2',      titulo: 'Horario 2',            ancho: 14, nota: 'Tentativo. Ej.: 14:00-16:00' },
  { clave: 'descripcion',   titulo: 'Descripción',          ancho: 36 },
  { clave: 'observaciones', titulo: 'Observaciones',        ancho: 30, nota: 'Notas para coordinación' },
] as const;

type Clave = (typeof COLUMNAS)[number]['clave'];

const DIAS_ETIQUETA: Record<DiaSemana, string> = {
  [DiaSemana.LUNES]: 'Lunes', [DiaSemana.MARTES]: 'Martes', [DiaSemana.MIERCOLES]: 'Miércoles',
  [DiaSemana.JUEVES]: 'Jueves', [DiaSemana.VIERNES]: 'Viernes', [DiaSemana.SABADO]: 'Sábado',
  [DiaSemana.DOMINGO]: 'Domingo',
};

@Injectable()
export class OfertaExcelService {
  constructor(private readonly dataSource: DataSource) {}

  // ----------------------------------------------------------------
  // PLANTILLA
  // ----------------------------------------------------------------
  async generarPlantilla(): Promise<Buffer> {
    const [modalidades, areas] = await Promise.all([this.modalidades(), this.areas()]);

    const libro = new ExcelJS.Workbook();
    libro.creator = 'Casa de la Cultura Girardota';

    const hoja = libro.addWorksheet(HOJA, { views: [{ state: 'frozen', ySplit: 1 }] });
    hoja.columns = COLUMNAS.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }));

    const encabezado = hoja.getRow(1);
    encabezado.height = 32;
    encabezado.eachCell((celda, n) => {
      const obligatoria = COLUMNAS[n - 1].titulo.endsWith('*');
      celda.font = { bold: true, color: { argb: obligatoria ? 'FFFFFFFF' : 'FF0B2E1F' } };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: obligatoria ? 'FF17573A' : 'FFE7F0EA' } };
      celda.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      celda.border = { bottom: { style: 'thin', color: { argb: 'FF17573A' } } };
      const nota = (COLUMNAS[n - 1] as { nota?: string }).nota;
      if (nota) celda.note = nota;
    });

    // Listas desplegables
    const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
    const dias = Object.values(DIAS_ETIQUETA);
    dias.forEach((d, i) => (listas.getCell(i + 1, 1).value = d));
    modalidades.forEach((m, i) => (listas.getCell(i + 1, 2).value = m.nombre));
    areas.forEach((a, i) => (listas.getCell(i + 1, 3).value = a));

    const col = (clave: Clave) => COLUMNAS.findIndex((c) => c.clave === clave) + 1;
    const lista = (rango: string, titulo: string) => ({
      type: 'list' as const, allowBlank: true, formulae: [rango],
      showErrorMessage: true, errorTitle: titulo, error: 'Elige un valor de la lista',
    });
    for (let fila = 2; fila <= 150; fila++) {
      if (modalidades.length) hoja.getCell(fila, col('modalidad')).dataValidation = lista(`Listas!$B$1:$B$${modalidades.length}`, 'Modalidad');
      hoja.getCell(fila, col('tipo')).dataValidation = lista('"Nuevo,Antiguo"', 'Tipo');
      if (areas.length) hoja.getCell(fila, col('area')).dataValidation = { ...lista(`Listas!$C$1:$C$${areas.length}`, 'Área'), showErrorMessage: false };
      for (const d of ['dia1', 'dia2'] as Clave[]) hoja.getCell(fila, col(d)).dataValidation = lista(`Listas!$A$1:$A$${dias.length}`, 'Día');
      for (const h of ['horario1', 'horario2'] as Clave[]) hoja.getCell(fila, col(h)).numFmt = '@';
      for (const c of ['nivel', 'edadMin', 'edadMax', 'cupo'] as Clave[]) {
        hoja.getCell(fila, col(c)).dataValidation = {
          type: 'whole', operator: 'between', allowBlank: true, formulae: [0, 500],
          showErrorMessage: true, error: 'Debe ser un número entero',
        };
      }
    }

    this.hojaInstrucciones(libro, modalidades);
    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  private hojaInstrucciones(libro: ExcelJS.Workbook, modalidades: ModalidadCatalogo[]) {
    const hoja = libro.addWorksheet('Instrucciones');
    hoja.getColumn(1).width = 112;
    const conNiveles = modalidades.filter((m) => m.manejaNiveles).map((m) => m.nombre).join(', ') || 'Formación continua';
    const lineas: [string, boolean?][] = [
      ['Cómo diligenciar tu oferta de cursos', true],
      [''],
      ['1. En la hoja "Oferta" escribe un curso por fila. Las columnas en verde oscuro (*) son obligatorias.'],
      [`2. Modalidad: ${modalidades.map((m) => m.nombre).join(', ')}.`],
      ['3. Tipo: "Nuevo" para estudiantes que inician; "Antiguo" para quienes continúan su proceso.'],
      [`4. Nivel: número del nivel (1, 2, 3…). Solo aplica a ${conNiveles}; en las demás modalidades déjalo vacío.`],
      ['5. Horario (tentativo): el curso se dicta una o dos veces por semana. Escribe el día y el horario en una sola celda, por ejemplo 14:00-16:00.'],
      ['   Coordinación confirma el horario definitivo y asigna el salón al aprobar.'],
      ['6. Área y asignatura son sugerencias para coordinación.'],
      [''],
      ['Ejemplos', true],
      ['Formación continua | Antiguo | 2 | Guitarra intermedia | Música | Guitarra | 10 | 17 | 15 | Martes | 14:00-16:00 | Jueves | 14:00-16:00'],
      ['Extensión | Nuevo |  | Taller de fotografía | Artes Plásticas |  | 14 |  | 20 | Sábado | 08:00-11:00'],
      ['Primera infancia | Nuevo |  | Exploración musical | Música |  | 3 | 5 | 12 | Miércoles | 9:00-10:00'],
    ];
    lineas.forEach(([texto, negrita], i) => {
      const celda = hoja.getCell(i + 1, 1);
      celda.value = texto;
      celda.alignment = { wrapText: true, vertical: 'top' };
      if (negrita) celda.font = { bold: true, size: 13, color: { argb: 'FF17573A' } };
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
      const titulo = this.normalizar(this.texto(celda.value)).replace(/\s*\*$/, '');
      const columna = COLUMNAS.find((c) => this.normalizar(c.titulo).replace(/\s*\*$/, '') === titulo);
      if (columna) indice.set(columna.clave, n);
    });
    const faltantes = (['modalidad', 'tipo', 'nombre', 'cupo', 'dia1', 'horario1'] as Clave[]).filter((c) => !indice.has(c));
    if (faltantes.length) {
      throw new BadRequestException(
        'El archivo no corresponde a la plantilla actual de oferta. Descarga la plantilla y copia allí tus cursos.',
      );
    }

    const modalidades = await this.modalidades();
    const filas: FilaOfertaLeida[] = [];
    hoja.eachRow({ includeEmpty: false }, (row, numero) => {
      if (numero === 1) return;
      const valor = (c: Clave) => (indice.has(c) ? row.getCell(indice.get(c)!).value : null);
      if (!COLUMNAS.some((c) => this.texto(valor(c.clave)))) return; // fila vacía (solo formato)
      filas.push(this.leerFila(numero, valor, modalidades));
    });

    if (!filas.length) throw new BadRequestException('La hoja "Oferta" no tiene cursos.');
    if (filas.length > 100) throw new BadRequestException('Máximo 100 cursos por archivo.');
    return filas;
  }

  private leerFila(numero: number, valor: (c: Clave) => ExcelJS.CellValue, modalidades: ModalidadCatalogo[]): FilaOfertaLeida {
    const errores: string[] = [];

    const modalidadTexto = this.texto(valor('modalidad'));
    const modalidad = modalidades.find((m) => this.normalizar(m.nombre) === this.normalizar(modalidadTexto)) ?? null;
    if (!modalidad) {
      errores.push(modalidadTexto
        ? `Modalidad: "${modalidadTexto}" no existe. Usa ${modalidades.map((m) => m.nombre).join(', ')}.`
        : 'Modalidad: es obligatoria.');
    }

    const tipoTexto = this.normalizar(this.texto(valor('tipo')));
    const tipo = tipoTexto.startsWith('nuev') ? 'nuevo' : tipoTexto.startsWith('antig') ? 'antiguo' : null;
    if (!tipo) errores.push('Tipo: escribe "Nuevo" o "Antiguo".');

    let nivel = this.entero(valor('nivel'), 'Nivel', errores);
    if (modalidad?.manejaNiveles) {
      if (nivel === null) {
        if (tipo === 'antiguo') errores.push(`Nivel: es obligatorio en ${modalidad.nombre} para estudiantes antiguos.`);
        nivel = 1; // nuevos sin nivel = Nivel 1
      } else if (nivel < 1) {
        errores.push('Nivel: debe ser 1 o mayor.');
      }
    } else {
      nivel = null; // la modalidad no maneja niveles: se ignora
    }

    const nombre = this.texto(valor('nombre'));
    if (!nombre) errores.push('Nombre del curso: es obligatorio.');

    const edadMin = this.entero(valor('edadMin'), 'Edad mínima', errores);
    const edadMax = this.entero(valor('edadMax'), 'Edad máxima', errores);
    if (edadMin !== null && edadMax !== null && edadMax < edadMin) {
      errores.push('Edades: la edad máxima debe ser mayor o igual a la mínima.');
    }

    const cupo = this.entero(valor('cupo'), 'Cupo', errores);
    if (cupo === null) errores.push('Cupo: es obligatorio.');
    else if (cupo < 1) errores.push('Cupo: debe ser mayor a 0.');

    const horarios: HorarioOferta[] = [];
    for (let s = 1; s <= MAX_SESIONES; s++) {
      const diaTexto = this.texto(valor(`dia${s}` as Clave));
      const horarioTexto = this.texto(valor(`horario${s}` as Clave));
      if (!diaTexto && !horarioTexto) continue;

      const dia = this.dia(diaTexto);
      const rango = this.rangoHorario(valor(`horario${s}` as Clave));
      if (!dia) errores.push(`Día ${s}: no válido ("${diaTexto || 'vacío'}").`);
      if (!rango) errores.push(`Horario ${s}: escríbelo como 14:00-16:00 ("${horarioTexto || 'vacío'}").`);
      else if (rango.fin <= rango.inicio) errores.push(`Horario ${s}: la hora de fin debe ser posterior a la de inicio.`);
      if (dia && rango && rango.fin > rango.inicio) horarios.push({ diaSemana: dia, horaInicio: rango.inicio, horaFin: rango.fin });
    }
    if (!horarios.length && !errores.some((e) => /^(Día|Horario)/.test(e))) {
      errores.push('Horario: indica al menos un día y su horario.');
    }
    errores.push(...this.cruces(horarios));

    // Horas por semana: se calculan del horario
    const minutos = horarios.reduce((t, h) => t + this.minutos(h.horaFin) - this.minutos(h.horaInicio), 0);

    return {
      fila: numero,
      modalidad: modalidad?.nombre ?? null,
      errores,
      curso: {
        modalidadId: modalidad?.id,
        tipoEstudiante: tipo ?? undefined,
        nivelNumero: nivel,
        nombre,
        descripcion: this.texto(valor('descripcion')) || null,
        areaSugerida: this.texto(valor('area')) || null,
        asignaturaSugerida: this.texto(valor('asignatura')) || null,
        edadMin,
        edadMax,
        capacidadMax: cupo ?? undefined,
        intensidadHoraria: minutos ? Math.round((minutos / 60) * 100) / 100 : null,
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
  // Catálogos
  // ----------------------------------------------------------------
  private async modalidades(): Promise<ModalidadCatalogo[]> {
    return this.dataSource.query(
      `SELECT id, nombre, maneja_niveles AS "manejaNiveles" FROM modalidades WHERE activo = true ORDER BY orden, nombre`,
    );
  }

  private async areas(): Promise<string[]> {
    const filas: { nombre: string }[] = await this.dataSource.query(
      `SELECT nombre FROM areas_artisticas WHERE activo = true ORDER BY orden, nombre`,
    );
    return filas.map((f) => f.nombre);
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

  // "14:00-16:00", "14:00 - 16:00", "2pm a 4pm", "14 a 16", "8:00–11:30"
  private rangoHorario(v: ExcelJS.CellValue): { inicio: string; fin: string } | null {
    const t = this.normalizar(this.texto(v)).replace(/\s+/g, ' ');
    if (!t) return null;
    const partes = t.split(/\s*(?:-|–|—|\ba\b|hasta)\s*/).filter(Boolean);
    if (partes.length !== 2) return null;
    const inicio = this.hora(partes[0]);
    const fin = this.hora(partes[1]);
    return inicio && fin ? { inicio, fin } : null;
  }

  // Acepta "14:00", "2:00 pm", "4pm", "8"
  private hora(texto: string): string | null {
    const t = texto.replace(/\s+/g, '').replace(/\./g, '');
    const m = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?m?$/.exec(t);
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const sufijo = m[3];
    if (sufijo) {
      if (h < 1 || h > 12) return null;
      if (sufijo.startsWith('p') && h !== 12) h += 12;
      if (sufijo.startsWith('a') && h === 12) h = 0;
    }
    return h >= 0 && h < 24 && min >= 0 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
  }

  private minutos(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  private normalizar(t: string): string {
    return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { esFestivo } from './festivos-colombia';

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

export interface SeguimientoCurso {
  cursoId: string;
  curso: string;
  asignatura: string | null;
  nivel: string | null;
  docente: { id: string; nombre: string; email: string | null; telefono: string | null } | null;
  inscritos: number;
  dias: string[];             // días de clase según el horario
  noDictadas: { fecha: string; motivo: string; observacion: string | null }[]; // marcadas como no realizadas
  reprogramadas: { original: string; nueva: string }[]; // asistencia tomada fuera del horario que cubre una clase
  esperadas: number;          // clases que debieron dictarse hasta la fecha de corte (sin no dictadas)
  registradas: number;        // de esas, en cuántas se tomó asistencia
  faltantes: string[];        // fechas sin asistencia (YYYY-MM-DD, más recientes primero)
  ultimaFecha: string | null; // última fecha con asistencia tomada
  cumplimiento: number | null;
}

export interface SeguimientoAsistencia {
  periodo: { id: string; nombre: string; fechaInicio: string; fechaFin: string };
  desde: string;
  hasta: string;
  cursos: SeguimientoCurso[];
}

// Compara las clases que debieron dictarse (según el horario, sin festivos)
// con las fechas en que el docente tomó asistencia.
@Injectable()
export class SeguimientoAsistenciaService {
  constructor(private readonly dataSource: DataSource) {}

  async calcular(opciones: { periodoId?: string; docenteId?: string }): Promise<SeguimientoAsistencia> {
    const periodo = await this.periodo(opciones.periodoId);
    // Corte: ayer (hora Colombia). La clase de hoy puede no haber ocurrido aún.
    const ayer = this.sumarDias(this.hoyBogota(), -1);
    const hasta = periodo.fecha_fin < ayer ? periodo.fecha_fin : ayer;

    const cursos: any[] = await this.dataSource.query(
      `SELECT c.id, c.nombre, to_char(c.created_at AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD') AS creado,
              a.nombre AS asignatura, n.nombre AS nivel,
              u.id AS docente_id, u.email, u.telefono,
              trim(coalesce(u.nombre, '') || ' ' || coalesce(u.apellido, '')) AS docente_nombre,
              (SELECT count(*) FROM inscripciones i WHERE i.curso_id = c.id AND i.estado = 'activa')::int AS inscritos,
              coalesce((SELECT array_agg(DISTINCT h.dia_semana) FROM horarios h WHERE h.curso_id = c.id), '{}') AS dias,
              coalesce((SELECT array_agg(DISTINCT to_char(s.fecha, 'YYYY-MM-DD'))
                          FROM asistencias s JOIN inscripciones i ON i.id = s.inscripcion_id
                         WHERE i.curso_id = c.id), '{}') AS fechas,
              coalesce((SELECT jsonb_agg(jsonb_build_object('fecha', to_char(nr.fecha, 'YYYY-MM-DD'), 'motivo', nr.motivo, 'observacion', nr.observacion)
                                         ORDER BY nr.fecha DESC)
                          FROM clases_no_realizadas nr WHERE nr.curso_id = c.id), '[]'::jsonb) AS no_dictadas
         FROM cursos c
         LEFT JOIN asignaturas a ON a.id = c.asignatura_id
         LEFT JOIN niveles n     ON n.id = c.nivel_id
         LEFT JOIN users u       ON u.id = c.docente_id
        WHERE c.periodo_id = $1 AND c.activo = true
          AND ($2::uuid IS NULL OR c.docente_id = $2)
        ORDER BY docente_nombre, c.nombre`,
      [periodo.id, opciones.docenteId ?? null],
    );

    const resultado: SeguimientoCurso[] = cursos.map((c) => {
      // Un curso creado a mitad de periodo empieza a contar desde su creación
      const desde = c.creado > periodo.fecha_inicio ? c.creado : periodo.fecha_inicio;
      const dias: string[] = c.dias ?? [];
      const tomadas = new Set<string>(c.fechas ?? []);
      const noDictadas: SeguimientoCurso['noDictadas'] = c.no_dictadas ?? [];
      const fechasNoDictadas = new Set(noDictadas.map((n) => n.fecha));

      // Sin estudiantes activos no hay a quién tomar lista: no se le exige
      const programadas = c.inscritos > 0 ? this.fechasDeClase(desde, hasta, dias) : [];
      const esperadas = programadas.filter((f) => !fechasNoDictadas.has(f));
      const sinAsistencia = esperadas.filter((f) => !tomadas.has(f));

      // Asistencia en una fecha fuera del horario = clase reprogramada: cubre la
      // clase pendiente más cercana (preferiblemente una anterior a ella)
      const programadasSet = new Set(programadas);
      const extras = [...tomadas].filter((f) => !programadasSet.has(f) && f >= desde && f <= hasta).sort();
      const { pendientes, reprogramadas } = this.emparejarReprogramadas(sinAsistencia, extras);

      const faltantes = pendientes.reverse();
      const registradas = esperadas.length - faltantes.length;
      const ultima = [...tomadas].sort().pop() ?? null;

      return {
        cursoId: c.id,
        curso: c.nombre,
        asignatura: c.asignatura,
        nivel: c.nivel,
        docente: c.docente_id
          ? { id: c.docente_id, nombre: c.docente_nombre || c.email, email: c.email, telefono: c.telefono }
          : null,
        inscritos: c.inscritos,
        dias: DIAS.filter((d) => dias.includes(d)),
        noDictadas: noDictadas.filter((n) => n.fecha >= desde && n.fecha <= hasta),
        reprogramadas,
        esperadas: esperadas.length,
        registradas,
        faltantes,
        ultimaFecha: ultima,
        cumplimiento: esperadas.length ? Math.round((registradas / esperadas.length) * 1000) / 10 : null,
      };
    });

    return {
      periodo: { id: periodo.id, nombre: periodo.nombre, fechaInicio: periodo.fecha_inicio, fechaFin: periodo.fecha_fin },
      desde: periodo.fecha_inicio,
      hasta,
      cursos: resultado,
    };
  }

  private emparejarReprogramadas(sinAsistencia: string[], extras: string[]) {
    const pendientes = [...sinAsistencia]; // ascendente
    const reprogramadas: { original: string; nueva: string }[] = [];
    for (const nueva of extras) {
      if (!pendientes.length) break;
      // La pendiente anterior más reciente; si no hay, la siguiente más próxima
      let i = -1;
      for (let j = pendientes.length - 1; j >= 0; j--) if (pendientes[j] < nueva) { i = j; break; }
      if (i === -1) i = 0;
      reprogramadas.push({ original: pendientes[i], nueva });
      pendientes.splice(i, 1);
    }
    return { pendientes, reprogramadas };
  }

  private async periodo(periodoId?: string) {
    const [p] = await this.dataSource.query(
      `SELECT id, nombre, to_char(fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio, to_char(fecha_fin, 'YYYY-MM-DD') AS fecha_fin
         FROM periodos
        WHERE ${periodoId ? 'id = $1' : 'activo = true'}
        ORDER BY fecha_inicio DESC
        LIMIT 1`,
      periodoId ? [periodoId] : [],
    );
    if (!p) throw new NotFoundException(periodoId ? 'Periodo no encontrado' : 'No hay un periodo activo');
    return p as { id: string; nombre: string; fecha_inicio: string; fecha_fin: string };
  }

  private fechasDeClase(desde: string, hasta: string, dias: string[]): string[] {
    if (!dias.length || desde > hasta) return [];
    const fechas: string[] = [];
    for (let f = desde; f <= hasta; f = this.sumarDias(f, 1)) {
      const dia = DIAS[new Date(f + 'T00:00:00Z').getUTCDay()];
      if (dias.includes(dia) && !esFestivo(f)) fechas.push(f);
    }
    return fechas;
  }

  private hoyBogota(): string {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  }

  private sumarDias(f: string, n: number): string {
    const d = new Date(f + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
}

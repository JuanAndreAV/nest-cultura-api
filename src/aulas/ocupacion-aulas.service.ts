import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { esFestivo } from '../asistencias/festivos-colombia';

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

export interface SesionAula {
  cursoId: string;
  curso: string;
  asignatura: string | null;
  programa: string | null;
  color: string | null;
  modalidad: string | null;
  modalidadColor: string | null;
  nivel: string | null;
  docente: string | null;
  horaInicio: string;
  horaFin: string;
  noRealizada: { motivo: string; observacion: string | null } | null;
}

export interface OcupacionAulas {
  fecha: string;
  diaSemana: string;
  festivo: boolean;
  periodo: { id: string; nombre: string } | null;
  aulas: { id: string; nombre: string; capacidad: number | null; descripcion: string | null; sesiones: SesionAula[] }[];
}

// Programación de las aulas para un día: qué curso ocupa cada aula y a qué hora.
// Es información pública (panel en el sitio).
@Injectable()
export class OcupacionAulasService {
  constructor(private readonly dataSource: DataSource) {}

  async delDia(fechaParam?: string): Promise<OcupacionAulas> {
    const fecha = fechaParam ?? new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) {
      throw new BadRequestException('Fecha inválida (use YYYY-MM-DD).');
    }
    const diaSemana = DIAS[new Date(fecha + 'T00:00:00Z').getUTCDay()];

    const [periodo] = await this.dataSource.query(
      `SELECT id, nombre FROM periodos
        WHERE activo = true AND $1::date BETWEEN fecha_inicio AND fecha_fin
        ORDER BY fecha_inicio DESC LIMIT 1`,
      [fecha],
    );

    const aulas: OcupacionAulas['aulas'] = (await this.dataSource.query(
      `SELECT id, nombre, capacidad, descripcion FROM aulas WHERE activo = true ORDER BY nombre`,
    )).map((a: any) => ({ ...a, sesiones: [] }));

    if (periodo) {
      const sesiones: (SesionAula & { aulaId: string })[] = await this.dataSource.query(
        `SELECT h.aula_id                         AS "aulaId",
                c.id                              AS "cursoId",
                c.nombre                          AS curso,
                a.nombre                          AS asignatura,
                pr.nombre                         AS programa,
                pr.color_hex                      AS color,
                mo.nombre                         AS modalidad,
                mo.color_hex                      AS "modalidadColor",
                nv.nombre                         AS nivel,
                nullif(trim(coalesce(u.nombre, '') || ' ' || coalesce(u.apellido, '')), '') AS docente,
                to_char(h.hora_inicio, 'HH24:MI') AS "horaInicio",
                to_char(h.hora_fin, 'HH24:MI')    AS "horaFin",
                CASE WHEN nr.id IS NULL THEN NULL
                     ELSE json_build_object('motivo', nr.motivo, 'observacion', nr.observacion) END AS "noRealizada"
           FROM horarios h
           JOIN cursos c            ON c.id = h.curso_id AND c.activo = true AND c.periodo_id = $1
           LEFT JOIN asignaturas a  ON a.id = c.asignatura_id
           LEFT JOIN modalidades mo ON mo.id = c.modalidad_id
           LEFT JOIN niveles nv     ON nv.id = c.nivel_id
           LEFT JOIN users u        ON u.id = c.docente_id
           LEFT JOIN LATERAL (       -- un programa por asignatura (el primero del pensum)
             SELECT p.nombre, p.color_hex FROM pensum pn JOIN programas_academicos p ON p.id = pn.programa_id
              WHERE pn.asignatura_id = c.asignatura_id ORDER BY pn.orden NULLS LAST, p.nombre LIMIT 1
           ) pr ON true
           LEFT JOIN clases_no_realizadas nr ON nr.curso_id = c.id AND nr.fecha = $3::date
          WHERE h.dia_semana = $2 AND h.aula_id IS NOT NULL
          ORDER BY h.hora_inicio`,
        [periodo.id, diaSemana, fecha],
      );
      const porAula = new Map(aulas.map((a) => [a.id, a]));
      for (const { aulaId, ...s } of sesiones) porAula.get(aulaId)?.sesiones.push(s);
    }

    return { fecha, diaSemana, festivo: esFestivo(fecha), periodo: periodo ?? null, aulas };
  }
}

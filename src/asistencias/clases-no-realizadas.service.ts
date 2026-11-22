import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ClaseNoRealizada, MotivoClaseNoRealizada } from './entities/clase-no-realizada.entity';
import { MarcarClaseNoRealizadaDto, RegistrarRecesoDto } from './dto/clase-no-realizada.dto';
import { esFestivo } from './festivos-colombia';

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

@Injectable()
export class ClasesNoRealizadasService {
  constructor(
    @InjectRepository(ClaseNoRealizada) private readonly repo: Repository<ClaseNoRealizada>,
    private readonly dataSource: DataSource,
  ) {}

  async listar(cursoId: string, usuario: any) {
    await this.validarPropiedad(cursoId, usuario);
    return this.repo.find({ where: { cursoId }, order: { fecha: 'DESC' } });
  }

  async marcar(cursoId: string, dto: MarcarClaseNoRealizadaDto, usuario: any) {
    await this.validarPropiedad(cursoId, usuario);
    this.validarFecha(dto.fecha);

    // Si ya hay asistencia ese día, la clase sí se dictó
    const [{ existe }] = await this.dataSource.query(
      `SELECT EXISTS (SELECT 1 FROM asistencias a JOIN inscripciones i ON i.id = a.inscripcion_id
                       WHERE i.curso_id = $1 AND a.fecha = $2) AS existe`,
      [cursoId, dto.fecha],
    );
    if (existe) {
      throw new ConflictException('Ese día ya tiene asistencia registrada. Si la clase no se dictó, corrige primero la asistencia.');
    }

    const actual = await this.repo.findOne({ where: { cursoId, fecha: dto.fecha } });
    return this.repo.save({
      ...(actual ?? {}),
      cursoId,
      fecha: dto.fecha,
      motivo: dto.motivo,
      observacion: dto.observacion?.trim() || null,
      registradoPor: usuario.id,
    });
  }

  async quitar(id: string, usuario: any) {
    const marca = await this.repo.findOne({ where: { id } });
    if (!marca) throw new NotFoundException('Registro no encontrado');
    await this.validarPropiedad(marca.cursoId, usuario);
    await this.repo.delete(id);
    return { mensaje: 'Se quitó la marca de clase no realizada' };
  }

  // Al tomar asistencia en una fecha marcada, la marca deja de aplicar
  async quitarSiExiste(cursoId: string, fecha: string) {
    await this.repo.delete({ cursoId, fecha });
  }

  // Marca todas las clases programadas del rango en todos los cursos activos del periodo
  async registrarReceso(dto: RegistrarRecesoDto, usuario: any) {
    if (dto.hasta < dto.desde) throw new BadRequestException('La fecha final debe ser igual o posterior a la inicial.');
    if (dto.motivo === MotivoClaseNoRealizada.OTRO && !dto.observacion?.trim()) {
      throw new BadRequestException('Describe el motivo del receso.');
    }
    const dias = this.diasEntre(dto.desde, dto.hasta);
    if (dias.length > 120) throw new BadRequestException('El receso no puede superar 120 días.');

    const cursos: { id: string; dias: string[] }[] = await this.dataSource.query(
      `SELECT c.id, coalesce(array_agg(DISTINCT h.dia_semana) FILTER (WHERE h.id IS NOT NULL), '{}') AS dias
         FROM cursos c LEFT JOIN horarios h ON h.curso_id = c.id
        WHERE c.periodo_id = $1 AND c.activo = true
        GROUP BY c.id`,
      [dto.periodoId],
    );

    const filas: { curso_id: string; fecha: string }[] = [];
    for (const c of cursos) {
      for (const f of dias) {
        if (c.dias.includes(DIAS[new Date(f + 'T00:00:00Z').getUTCDay()]) && !esFestivo(f)) {
          filas.push({ curso_id: c.id, fecha: f });
        }
      }
    }
    if (!filas.length) return { marcadas: 0, cursos: 0 };

    // No pisa marcas existentes ni fechas que ya tienen asistencia
    const resultado = await this.dataSource.query(
      `INSERT INTO clases_no_realizadas (curso_id, fecha, motivo, observacion, registrado_por)
       SELECT x.curso_id, x.fecha::date, $2, $3, $4
         FROM jsonb_to_recordset($1::jsonb) AS x(curso_id uuid, fecha text)
        WHERE NOT EXISTS (SELECT 1 FROM asistencias a JOIN inscripciones i ON i.id = a.inscripcion_id
                           WHERE i.curso_id = x.curso_id AND a.fecha = x.fecha::date)
       ON CONFLICT (curso_id, fecha) DO NOTHING
       RETURNING curso_id`,
      [JSON.stringify(filas), dto.motivo, dto.observacion?.trim() || null, usuario.id],
    );
    return { marcadas: resultado.length, cursos: new Set(resultado.map((r: any) => r.curso_id)).size };
  }

  private async validarPropiedad(cursoId: string, usuario: any) {
    const [curso] = await this.dataSource.query(`SELECT docente_id FROM cursos WHERE id = $1`, [cursoId]);
    if (!curso) throw new NotFoundException('Curso no encontrado');
    if (!usuario.es_admin && curso.docente_id !== usuario.id) {
      throw new ForbiddenException('Solo puedes gestionar tus propios cursos.');
    }
  }

  private validarFecha(fecha: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '')) throw new BadRequestException('Fecha inválida (use YYYY-MM-DD).');
  }

  private diasEntre(desde: string, hasta: string): string[] {
    const dias: string[] = [];
    const d = new Date(desde.slice(0, 10) + 'T00:00:00Z');
    const fin = hasta.slice(0, 10);
    while (d.toISOString().slice(0, 10) <= fin && dias.length <= 121) {
      dias.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return dias;
  }
}

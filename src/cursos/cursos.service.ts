import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Curso } from './entities/curso.entity';
import { Horario } from './entities/horario.entity';
import { CreateCursoDto, CreateHorarioDto, MAX_HORARIOS_SEMANA } from './dto/create-curso.dto';
import { Nivel } from '../niveles/entities/nivel.entity';
import { Modalidad } from '../programas/entities/modalidad.entity';
import { UpdateCursoDto } from './dto/update-curso.dto';

@Injectable()
export class CursosService {
  constructor(
    @InjectRepository(Curso)
    private readonly cursoRepository: Repository<Curso>,
    @InjectRepository(Horario)
    private readonly horarioRepository: Repository<Horario>,
  ) {}

  // ----------------------------------------------------------------
  // CURSOS
  // ----------------------------------------------------------------
  async crear(dto: CreateCursoDto): Promise<Curso> {
    if (dto.edadMin && dto.edadMax && dto.edadMax < dto.edadMin) {
      throw new BadRequestException('La edad máxima debe ser mayor a la mínima.');
    }
    const modalidad = await this.resolverModalidad(dto.modalidadId);
    // El nivel solo aplica a modalidades que manejan niveles
    if (!modalidad.manejaNiveles) dto.nivelId = null;
    await this.validarNivel(dto.nivelId, dto.asignaturaId);

    try {
      const curso = this.cursoRepository.create({
        asignaturaId:            dto.asignaturaId,
        periodoId:               dto.periodoId,
        docenteId:               dto.docenteId ?? null,
        nombre:                  dto.nombre,
        descripcion:             dto.descripcion ?? null,
        capacidadMax:            dto.capacidadMax ?? 20,
        edadMin:                 dto.edadMin ?? null,
        edadMax:                 dto.edadMax ?? null,
        intensidadHoraria:       dto.intensidadHoraria ?? null,
        porcentajeAsistenciaMin: dto.porcentajeAsistenciaMin ?? 80,
        notaAprobatoria:         dto.notaAprobatoria ?? 3,
        requiereNivelPrevio:     dto.requiereNivelPrevio ?? false,
        cursoPrerequisitoId:     dto.cursoPrerequisitoId ?? null,
        nivelId:                 dto.nivelId ?? null,
        modalidadId:             modalidad.id,
        tipoEstudiante:          dto.tipoEstudiante ?? null,
      });

      const cursoGuardado = await this.cursoRepository.save(curso);

      if (dto.horarios?.length) {
        try {
          await this.agregarHorarios(cursoGuardado.id, dto.horarios);
        } catch (error) {
          await this.cursoRepository.delete(cursoGuardado.id);
          this.manejarErrorHorario(error);
        }
      }

      return await this.ver(cursoGuardado.id);
    } catch (error) {
      this.manejarErrorGeneral(error);
    }
  }

  async listar(filtros?: {
    periodoId?: string;
    asignaturaId?: string;
    docenteId?: string;
  }): Promise<Curso[]> {
    const where: any = { activo: true };
    if (filtros?.periodoId)    where.periodoId    = filtros.periodoId;
    if (filtros?.asignaturaId) where.asignaturaId = filtros.asignaturaId;
    if (filtros?.docenteId)    where.docenteId    = filtros.docenteId;

    return this.cursoRepository.find({
      where,
      relations: [
        'asignatura',
        'asignatura.pensum',
        'asignatura.pensum.programa', // Jerarquía correcta
        'periodo',
        'docente',
        'horarios',
        'horarios.aula',
        'nivel',
      ],
      order: { nombre: 'ASC' },
    });
  }

  async ver(id: string): Promise<Curso> {
    const curso = await this.cursoRepository.findOne({
      where: { id },
      relations: [
        'asignatura',
        'asignatura.pensum',
        'asignatura.pensum.programa', // Jerarquía correcta
        'periodo',
        'docente',
        'horarios',
        'horarios.aula',
 'cursoPrerequisito',
        'nivel',
      ],
    });
    if (!curso) throw new NotFoundException('Curso no encontrado');
    return curso;
  }

  async actualizar(id: string, dto: UpdateCursoDto): Promise<Curso> {
    const curso = await this.cursoRepository.findOne({ where: { id } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    const edadMin = dto.edadMin !== undefined ? dto.edadMin : curso.edadMin;
    const edadMax = dto.edadMax !== undefined ? dto.edadMax : curso.edadMax;
    if (edadMin != null && edadMax != null && edadMax < edadMin) {
      throw new BadRequestException('La edad máxima debe ser mayor a la mínima.');
    }

    // Cambio de modalidad: si la nueva no maneja niveles, se quita el nivel
    if (dto.modalidadId !== undefined) {
      const modalidad = await this.resolverModalidad(dto.modalidadId);
      dto.modalidadId = modalidad.id;
      if (!modalidad.manejaNiveles) dto.nivelId = null;
    }

    // El nivel debe pertenecer a la asignatura (la nueva o la actual)
    if (dto.nivelId) await this.validarNivel(dto.nivelId, dto.asignaturaId ?? curso.asignaturaId);
    else if (dto.asignaturaId && dto.asignaturaId !== curso.asignaturaId && curso.nivelId && dto.nivelId === undefined) {
      dto.nivelId = null; // cambió de asignatura: el nivel anterior ya no aplica
    }

    // Solo se copian los campos que vienen en el body (incluye 0, '' y null)
    const campos: (keyof UpdateCursoDto & keyof Curso)[] = [
      'asignaturaId', 'periodoId', 'docenteId', 'nombre', 'descripcion',
      'capacidadMax', 'edadMin', 'edadMax', 'intensidadHoraria',
      'porcentajeAsistenciaMin', 'notaAprobatoria', 'requiereNivelPrevio',
      'cursoPrerequisitoId', 'nivelId', 'modalidadId', 'tipoEstudiante',
    ];
    const cambios: Partial<Curso> = {};
    for (const campo of campos) {
      if (dto[campo] !== undefined) (cambios as any)[campo] = dto[campo];
    }

    try {
      await this.cursoRepository.manager.transaction(async (em) => {
        if (Object.keys(cambios).length) {
          await em.update(Curso, id, cambios);
        }

        // Si se envían horarios, reemplazan a los existentes
        if (dto.horarios !== undefined) {
          await em.delete(Horario, { cursoId: id });
          if (dto.horarios.length) {
            try {
              await em.save(
                Horario,
                dto.horarios.map((h) =>
                  em.create(Horario, {
                    cursoId:    id,
                    aulaId:     h.aulaId ?? null,
                    diaSemana:  h.diaSemana,
                    horaInicio: h.horaInicio,
                    horaFin:    h.horaFin,
                  }),
                ),
              );
            } catch (error) {
              this.manejarErrorHorario(error);
            }
          }
        }
      });

      return await this.ver(id);
    } catch (error) {
      this.manejarErrorGeneral(error);
    }
  }

  async desactivar(id: string): Promise<{ mensaje: string }> {
    const curso = await this.cursoRepository.findOne({ where: { id } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    await this.cursoRepository.update(id, { activo: false });
    return { mensaje: `Curso "${curso.nombre}" desactivado con éxito.` };
  }

  // ----------------------------------------------------------------
  // HORARIOS
  // ----------------------------------------------------------------
  async agregarHorarios(cursoId: string, horarios: CreateHorarioDto[]): Promise<Horario[]> {
    const curso = await this.cursoRepository.findOne({ where: { id: cursoId } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    const actuales = await this.horarioRepository.count({ where: { cursoId } });
    if (actuales + horarios.length > MAX_HORARIOS_SEMANA) {
      throw new BadRequestException(
        `Un curso se dicta máximo ${MAX_HORARIOS_SEMANA} veces por semana (este ya tiene ${actuales}).`,
      );
    }

    try {
      const nuevos = horarios.map((h) =>
        this.horarioRepository.create({
          cursoId,
          aulaId:     h.aulaId ?? null,
          diaSemana:  h.diaSemana,
          horaInicio: h.horaInicio,
          horaFin:    h.horaFin,
        }),
      );
      return await this.horarioRepository.save(nuevos);
    } catch (error) {
      this.manejarErrorHorario(error);
    }
  }

  private async resolverModalidad(modalidadId?: string | null): Promise<Modalidad> {
    const em = this.cursoRepository.manager;
    const modalidad = modalidadId
      ? await em.findOne(Modalidad, { where: { id: modalidadId } })
      : await em.findOne(Modalidad, { where: { porDefecto: true } });
    if (!modalidad) throw new BadRequestException(modalidadId ? 'La modalidad no existe.' : 'No hay una modalidad predeterminada configurada.');
    return modalidad;
  }

  private async validarNivel(nivelId: string | null | undefined, asignaturaId: string): Promise<void> {
    if (!nivelId) return;
    const nivel = await this.cursoRepository.manager.findOne(Nivel, { where: { id: nivelId } });
    if (!nivel) throw new BadRequestException('El nivel no existe.');
    if (nivel.asignaturaId !== asignaturaId) {
      throw new BadRequestException('El nivel elegido no pertenece a la asignatura del curso.');
    }
  }

  async eliminarHorario(horarioId: string): Promise<{ mensaje: string }> {
    const horario = await this.horarioRepository.findOne({ where: { id: horarioId } });
    if (!horario) throw new NotFoundException('Horario no encontrado');

    await this.horarioRepository.delete(horarioId);
    return { mensaje: 'Horario eliminado con éxito.' };
  }

  async horariosDelCurso(cursoId: string): Promise<Horario[]> {
    return this.horarioRepository.find({
      where:     { cursoId },
      relations: ['aula'],
      order:     { diaSemana: 'ASC', horaInicio: 'ASC' },
    });
  }

  // ----------------------------------------------------------------
  // VALIDACIONES E INSCRIPCIONES
  // ----------------------------------------------------------------
  async validarEdadEstudiante(cursoId: string, fechaNacimiento: Date): Promise<void> {
    const curso = await this.cursoRepository.findOne({ where: { id: cursoId } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    const edad = this.calcularEdad(fechaNacimiento);

    if (curso.edadMin && edad < curso.edadMin) {
      throw new BadRequestException(
        `El estudiante tiene ${edad} años. La edad mínima requerida es ${curso.edadMin} años.`,
      );
    }

    if (curso.edadMax && edad > curso.edadMax) {
      throw new BadRequestException(
        `El estudiante tiene ${edad} años. La edad máxima permitida es ${curso.edadMax} años.`,
      );
    }
  }

  async validarCupos(cursoId: string): Promise<void> {
    const curso = await this.cursoRepository.findOne({ where: { id: cursoId } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    const result = await this.cursoRepository
      .createQueryBuilder('c')
      .leftJoin('inscripciones', 'i', 'i.curso_id = c.id AND i.estado = :estado', { estado: 'activa' })
      .where('c.id = :id', { id: cursoId })
      .select('COUNT(i.id)', 'total')
      .getRawOne();

    const inscritos = parseInt(result?.total || '0', 10);

    if (inscritos >= curso.capacidadMax) {
      throw new BadRequestException(`El curso "${curso.nombre}" no cuenta con cupos disponibles.`);
    }
  }

  async cursosDisponibles(filtros: {
  periodoId?:  string;
  programaId?: string;
  usuarioId?:  string;
}): Promise<any[]> {
  // Construir query base
  const query = this.cursoRepository
    .createQueryBuilder('c')
    .leftJoin('c.asignatura', 'a')
    .leftJoin('a.pensum', 'pn')
    .leftJoin('pn.programa', 'pr')
    .leftJoin('c.periodo', 'per')
    .leftJoin('c.horarios', 'h')
    .leftJoin('h.aula', 'au')
    .leftJoin(
      'inscripciones',
      'i',
      'i.curso_id = c.id AND i.estado = :activa',
      { activa: 'activa' },
    )
    .leftJoin(
      'inscripciones',
      'ie',
      'ie.curso_id = c.id AND ie.estado = :espera',
      { espera: 'en_espera' },
    )
    .leftJoin(
      'inscripciones',
      'ip',
      'ip.curso_id = c.id AND ip.estado = :pendiente',
      { pendiente: 'pendiente' },
    
    )
    .where('c.activo = true')
    .select([
      'c.id                                    AS id',
      'c.nombre                                AS nombre',
      'c.descripcion                           AS descripcion',
      'c.capacidad_max                         AS capacidad_max',
      'c.edad_min                              AS edad_min',
      'c.edad_max                              AS edad_max',
      'c.intensidad_horaria                    AS intensidad_horaria',
      'a.nombre                                AS asignatura',
      'pr.id                                   AS programa_id',
      'pr.nombre                               AS programa',
      'pr.color_hex                            AS programa_color',
      'per.id                                  AS periodo_id',
      'per.nombre                         AS periodo',          
                               
      'COUNT(DISTINCT i.id)                    AS inscritos',
       'COUNT(DISTINCT ip.id)                   AS pendientes', 
      'c.capacidad_max - (COUNT(DISTINCT i.id ) + COUNT(DISTINCT ip.id))  AS cupos_disponibles',
      'COUNT(DISTINCT ie.id)                   AS en_espera',
      
      `CASE
        WHEN COUNT(DISTINCT i.id) < c.capacidad_max THEN 'disponible'
        ELSE 'lleno'
       END                                     AS estado_cupos`,
    ])
    .groupBy('c.id, a.id, pn.id, pr.id, per.id, h.id, au.id');

  if (filtros.periodoId) {
    query.andWhere('c.periodo_id = :periodoId', { periodoId: filtros.periodoId });
  }

  if (filtros.programaId) {
    query.andWhere('pr.id = :programaId', { programaId: filtros.programaId });
  }

  // Filtrar automáticamente por edad del estudiante
  if (filtros.usuarioId) {
    const usuario = await this.cursoRepository.manager
      .getRepository('users')
      .findOne({ where: { id: filtros.usuarioId } });

    if (usuario?.fechaNacimiento) {
      const edad = this.calcularEdad(new Date(usuario.fechaNacimiento));
      query.andWhere(
        '(c.edad_min IS NULL OR c.edad_min <= :edad) AND (c.edad_max IS NULL OR c.edad_max >= :edad)',
        { edad },
      );
    }
  }

  const cursos = await query.getRawMany();

  // Agrupar horarios por curso
  const cursosConHorarios = await Promise.all(
    cursos.map(async curso => {
      const horarios = await this.horarioRepository.find({
        where:     { cursoId: curso.id },
        relations: ['aula'],
        order:     { diaSemana: 'ASC', horaInicio: 'ASC' },
      });
      return { ...curso, horarios };
    }),
  );

  return cursosConHorarios;
}

  // ----------------------------------------------------------------
  // MÉTODOS PRIVADOS Y MANEJO DE ERRORES
  // ----------------------------------------------------------------
  private calcularEdad(fechaNacimiento: Date | string): number {
  // Asegurar que siempre sea una instancia de Date
  const fechaNac = typeof fechaNacimiento === 'string' 
    ? new Date(fechaNacimiento) 
    : fechaNacimiento;

  // Validar si la fecha provista es válida
  if (!fechaNac || isNaN(fechaNac.getTime())) {
    throw new BadRequestException('La fecha de nacimiento del estudiante no es válida.');
  }

  const hoy  = new Date();
  let edad   = hoy.getFullYear() - fechaNac.getFullYear();
  const mes  = hoy.getMonth() - fechaNac.getMonth();

  if (mes < 0 || (mes === 0 && hoy.getDate() < fechaNac.getDate())) {
    edad--;
  }

  return edad;
}

  private manejarErrorHorario(error: any): never {
    if (error?.driverError?.code === 'P0001' || error?.code === 'P0001') {
      throw new BadRequestException('El aula ya se encuentra ocupada en ese horario.');
    }
    if (error?.driverError?.code === '23505' || error?.code === '23505') {
      throw new BadRequestException('Ya existe un horario asignado igual para este curso.');
    }
    throw new BadRequestException(`Error al procesar el horario: ${error.message}`);
  }

  private manejarErrorGeneral(error: any): never {
    if (error instanceof BadRequestException || error instanceof NotFoundException) {
      throw error;
    }
    if (error?.code === '23503' || error?.driverError?.code === '23503') {
      throw new BadRequestException('El ID asignado de asignatura, periodo, docente o prerrequisito no existe.');
    }
    if (error?.code === '23505' || error?.driverError?.code === '23505') {
      throw new BadRequestException('Ya existe un registro con esos datos únicos.');
    }
    throw new InternalServerErrorException(`Error inesperado en el servidor: ${error.message}`);
  }
  async ofertaPublica(periodoId?: string) {
  const qb = this.cursoRepository.createQueryBuilder('c')
    .leftJoinAndSelect('c.asignatura', 'a')
    .leftJoinAndSelect('a.pensum', 'pn')
    .leftJoinAndSelect('pn.programa', 'pr')
    .leftJoinAndSelect('pr.areaArtistica', 'ar') // QueryBuilder no carga relaciones eager
    .leftJoinAndSelect('c.modalidad', 'mo')
    .leftJoinAndSelect('c.nivel', 'nv')
    .leftJoinAndSelect('c.periodo', 'p')
    .leftJoinAndSelect('c.docente', 'd')
    .leftJoinAndSelect('c.horarios', 'h')
    .leftJoinAndSelect('h.aula', 'au')
    .where('c.activo = true')
    .andWhere('p.activo = true')
    .orderBy('c.nombre', 'ASC');

  if (periodoId) qb.andWhere('p.id = :periodoId', { periodoId });
  else           qb.andWhere('p.fecha_fin >= CURRENT_DATE');

  const cursos = await qb.getMany();
  if (!cursos.length) return [];

  const conteos: { curso_id: string; total: number }[] =
    await this.cursoRepository.manager.query(
      `SELECT curso_id, COUNT(*)::int AS total
       FROM inscripciones
       WHERE curso_id = ANY($1::uuid[]) AND estado = 'activa'
       GROUP BY curso_id`,
      [cursos.map(c => c.id)],
    );
  const inscritosPorCurso = new Map(conteos.map(c => [c.curso_id, c.total]));

  return cursos.map(c => {
    const inscritos = inscritosPorCurso.get(c.id) ?? 0;
    return {
      id:             c.id,
      nombre:         c.nombre,
      descripcion:    c.descripcion,
      asignatura:     c.asignatura?.nombre ?? '',
      programas:      [...new Set((c.asignatura?.pensum ?? []).map(p => p.programa?.nombre).filter(Boolean))],
      areas:          [...new Set((c.asignatura?.pensum ?? []).map(p => p.programa?.area).filter(Boolean))],
      periodo:        c.periodo?.nombre ?? '',
      modalidad:      c.modalidad?.nombre ?? null,
      nivel:          c.nivel?.nombre ?? null,
      docente:        c.docente
        ? { nombre: c.docente.nombre, apellido: c.docente.apellido, fotoUrl: c.docente.fotoUrl }
        : null,
      capacidadMax:   c.capacidadMax,
      inscritos,
      cuposDisponibles: Math.max(c.capacidadMax - inscritos, 0),
      edadMin:        c.edadMin,
      edadMax:        c.edadMax,
      horarios: (c.horarios ?? []).map(h => ({
        diaSemana:  h.diaSemana,
        horaInicio: h.horaInicio.slice(0, 5),
        horaFin:    h.horaFin.slice(0, 5),
        aula:       h.aula?.nombre ?? null,
      })),
    };
  });
}
async reasignarDocente(desdeId: string, haciaId: string, periodoId?: string) {
  if (desdeId === haciaId) throw new BadRequestException('Elige un docente distinto.');

  const [destino] = await this.cursoRepository.manager.query(
    `SELECT 1 FROM users WHERE id = $1 AND activo = true AND 'docente' = ANY(roles)`,
    [haciaId],
  );
  if (!destino) throw new BadRequestException('El docente de destino no existe, está inactivo o no tiene rol docente.');

  const qb = this.cursoRepository.createQueryBuilder()
    .update(Curso)
    .set({ docenteId: haciaId })
    .where('docente_id = :desdeId AND activo = true', { desdeId });
  if (periodoId) qb.andWhere('periodo_id = :periodoId', { periodoId });

  const r = await qb.execute();
  return { mensaje: `${r.affected ?? 0} curso(s) reasignado(s).`, afectados: r.affected ?? 0 };
}
async misCursos(docenteId: string): Promise<Curso[]> {
  return this.cursoRepository.find({
    where: { docenteId, activo: true, periodo: { activo: true } },
    relations: ['asignatura', 'periodo', 'horarios', 'horarios.aula', 'nivel'],
    order: { nombre: 'ASC' },
  });
}
}
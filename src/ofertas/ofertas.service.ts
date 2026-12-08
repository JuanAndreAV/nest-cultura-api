import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Curso } from '../cursos/entities/curso.entity';
import { Horario } from '../cursos/entities/horario.entity';
import { Asignatura } from '../asignaturas/entities/asignatura.entity';
import { Aula } from '../aulas/entities/aula.entity';
import { Periodo } from '../programas/entities/periodo.entity';
import { Nivel } from '../niveles/entities/nivel.entity';
import { Modalidad } from '../programas/entities/modalidad.entity';
import { EstadoOferta, HorarioOferta, OfertaCurso } from './entities/oferta-curso.entity';
import {
  ActualizarOfertaDto, AprobarOfertaDto, EnviarOfertaDto, FiltroOfertasDto, OfertaItemDto, RevisionOfertaDto,
} from './dto/oferta.dto';
import { OfertaExcelService } from './oferta-excel.service';

const EDITABLES = [EstadoOferta.PENDIENTE, EstadoOferta.DEVUELTA];

@Injectable()
export class OfertasService {
  constructor(
    @InjectRepository(OfertaCurso) private readonly ofertaRepository: Repository<OfertaCurso>,
    private readonly dataSource: DataSource,
    private readonly excel: OfertaExcelService,
  ) {}

  // ----------------------------------------------------------------
  // DOCENTE
  // ----------------------------------------------------------------
  async enviar(dto: EnviarOfertaDto, docenteId: string) {
    const periodo = await this.dataSource.getRepository(Periodo).findOne({ where: { id: dto.periodoId } });
    if (!periodo) throw new NotFoundException('Periodo no encontrado');
    if (!periodo.activo) throw new BadRequestException('Solo se puede cargar oferta para un periodo activo.');

    const modalidades = await this.modalidadesPorId(dto.cursos.map((c) => c.modalidadId));
    dto.cursos.forEach((c, i) => this.validarCurso(c, `Curso ${i + 1} (${c.nombre})`, modalidades));

    const cargaId = randomUUID();
    const ofertas = dto.cursos.map((c) =>
      this.ofertaRepository.create({
        ...this.camposCurso(c),
        docenteId,
        periodoId: dto.periodoId,
        cargaId,
        archivoNombre: dto.archivoNombre ?? null,
        estado: EstadoOferta.PENDIENTE,
      }),
    );
    await this.ofertaRepository.save(ofertas);
    return { cargaId, creadas: ofertas.length };
  }

  misOfertas(docenteId: string, periodoId?: string) {
    return this.ofertaRepository.find({
      where: { docenteId, ...(periodoId ? { periodoId } : {}) },
      relations: { periodo: true, curso: { asignatura: true, nivel: true, horarios: { aula: true } } },
      order: { createdAt: 'DESC', nombre: 'ASC' },
    });
  }

  // El docente corrige una oferta pendiente o devuelta; vuelve a "pendiente"
  async actualizarPropia(id: string, dto: ActualizarOfertaDto, usuario: any) {
    const oferta = await this.obtener(id);
    if (!usuario.es_admin && oferta.docenteId !== usuario.id) {
      throw new ForbiddenException('Solo puedes modificar tu propia oferta.');
    }
    if (!EDITABLES.includes(oferta.estado)) {
      throw new BadRequestException('Solo se pueden modificar cursos pendientes o devueltos.');
    }

    const combinado = { ...this.comoItem(oferta), ...dto } as OfertaItemDto;
    this.validarCurso(combinado, oferta.nombre, await this.modalidadesPorId([combinado.modalidadId]));
    Object.assign(oferta, this.camposCurso(combinado), { estado: EstadoOferta.PENDIENTE });
    return this.ofertaRepository.save(oferta);
  }

  async eliminarPropia(id: string, usuario: any) {
    const oferta = await this.obtener(id);
    if (!usuario.es_admin && oferta.docenteId !== usuario.id) {
      throw new ForbiddenException('Solo puedes retirar tu propia oferta.');
    }
    if (!EDITABLES.includes(oferta.estado)) {
      throw new BadRequestException('Solo se pueden retirar cursos pendientes o devueltos.');
    }
    await this.ofertaRepository.delete(id);
    return { mensaje: `"${oferta.nombre}" fue retirado de la oferta` };
  }

  // ----------------------------------------------------------------
  // ADMINISTRACIÓN
  // ----------------------------------------------------------------
  async listar(filtros: FiltroOfertasDto) {
    const where: any = {};
    if (filtros.periodoId) where.periodoId = filtros.periodoId;
    if (filtros.estado) where.estado = filtros.estado;
    if (filtros.docenteId) where.docenteId = filtros.docenteId;
    if (filtros.modalidadId) where.modalidadId = filtros.modalidadId;

    const ofertas = await this.ofertaRepository.find({
      where,
      relations: { docente: true, periodo: true, revisor: true, curso: { asignatura: true, nivel: true, horarios: { aula: true } } },
      order: { createdAt: 'DESC', nombre: 'ASC' },
    });

    // Solo los datos públicos del docente/revisor
    return ofertas.map((o) => ({
      ...o,
      docente: o.docente && { id: o.docente.id, nombre: o.docente.nombre, apellido: o.docente.apellido, email: o.docente.email },
      revisor: o.revisor && { id: o.revisor.id, nombre: o.revisor.nombre, apellido: o.revisor.apellido },
    }));
  }

  async aprobar(id: string, dto: AprobarOfertaDto, admin: any) {
    return this.dataSource.transaction(async (em) => {
      // Sin relaciones eager: FOR UPDATE no admite el LEFT JOIN que agregan
      const oferta = await em.findOne(OfertaCurso, { where: { id }, lock: { mode: 'pessimistic_write' }, loadEagerRelations: false });
      if (!oferta) throw new NotFoundException('Oferta no encontrada');
      if (oferta.estado !== EstadoOferta.PENDIENTE) {
        throw new BadRequestException(`Este curso ya está ${oferta.estado}.`);
      }

      const [asignatura, aula] = await Promise.all([
        em.findOne(Asignatura, { where: { id: dto.asignaturaId } }),
        em.findOne(Aula, { where: { id: dto.aulaId } }),
      ]);
      if (!asignatura) throw new BadRequestException('La asignatura no existe');
      if (!aula) throw new BadRequestException('El salón no existe');

      const modalidad = await em.findOne(Modalidad, { where: { id: oferta.modalidadId } });
      const nivel = modalidad?.manejaNiveles
        ? await this.resolverNivel(em.getRepository(Nivel), asignatura.id, oferta.nivelNumero ?? 1, dto.nivelId)
        : null;

      // El horario del docente es tentativo: coordinación puede confirmarlo o ajustarlo
      if (dto.horarios?.length) {
        const cruces = this.excel.cruces(dto.horarios);
        if (cruces.length) throw new BadRequestException(cruces[0]);
        if (dto.horarios.some((h) => h.horaFin <= h.horaInicio)) {
          throw new BadRequestException('En cada horario la hora de fin debe ser posterior a la de inicio.');
        }
        oferta.horarios = dto.horarios.map((h) => ({ diaSemana: h.diaSemana, horaInicio: h.horaInicio, horaFin: h.horaFin }));
      }
      await this.verificarCruces(em, oferta, aula);

      const curso = await em.save(
        em.create(Curso, {
          asignaturaId: asignatura.id,
          periodoId: oferta.periodoId,
          docenteId: oferta.docenteId,
          nombre: oferta.nombre,
          descripcion: oferta.descripcion,
          capacidadMax: oferta.capacidadMax,
          edadMin: oferta.edadMin,
          edadMax: oferta.edadMax,
          intensidadHoraria: oferta.intensidadHoraria,
          nivelId: nivel?.id ?? null,
          modalidadId: oferta.modalidadId,
          tipoEstudiante: oferta.tipoEstudiante,
          // Un curso de antiguos con niveles exige haber cursado el nivel anterior
          requiereNivelPrevio: !!modalidad?.manejaNiveles && oferta.tipoEstudiante === 'antiguo',
        }),
      );
      await em.save(
        oferta.horarios.map((h) =>
          em.create(Horario, { cursoId: curso.id, aulaId: aula.id, diaSemana: h.diaSemana, horaInicio: h.horaInicio, horaFin: h.horaFin }),
        ),
      );

      Object.assign(oferta, {
        estado: EstadoOferta.APROBADA,
        cursoId: curso.id,
        revisadoPor: admin.id,
        revisadoEn: new Date(),
        observacionRevision: null,
      });
      await em.save(oferta);
      return { mensaje: `"${oferta.nombre}" aprobado y creado como curso`, cursoId: curso.id, nivel: nivel?.nombre ?? null };
    });
  }

  rechazar(id: string, dto: RevisionOfertaDto, admin: any) {
    return this.revisar(id, EstadoOferta.RECHAZADA, dto.observacion, admin);
  }

  devolver(id: string, dto: RevisionOfertaDto, admin: any) {
    return this.revisar(id, EstadoOferta.DEVUELTA, dto.observacion, admin);
  }

  private async revisar(id: string, estado: EstadoOferta, observacion: string, admin: any) {
    const oferta = await this.obtener(id);
    if (oferta.estado !== EstadoOferta.PENDIENTE) {
      throw new BadRequestException(`Solo se pueden revisar cursos pendientes (este está ${oferta.estado}).`);
    }
    Object.assign(oferta, { estado, observacionRevision: observacion.trim(), revisadoPor: admin.id, revisadoEn: new Date() });
    await this.ofertaRepository.save(oferta);
    return { mensaje: estado === EstadoOferta.RECHAZADA ? `"${oferta.nombre}" rechazado` : `"${oferta.nombre}" devuelto al docente` };
  }

  // ----------------------------------------------------------------
  // EXCEL
  // ----------------------------------------------------------------
  plantilla() {
    return this.excel.generarPlantilla();
  }

  async previsualizar(buffer: Buffer) {
    const filas = await this.excel.leer(buffer);
    return {
      filas,
      validas: filas.filter((f) => !f.errores.length).length,
      conErrores: filas.filter((f) => f.errores.length).length,
    };
  }

  // ----------------------------------------------------------------
  // HELPERS
  // ----------------------------------------------------------------
  private async obtener(id: string) {
    const oferta = await this.ofertaRepository.findOne({ where: { id } });
    if (!oferta) throw new NotFoundException('Oferta no encontrada');
    return oferta;
  }

  private async modalidadesPorId(ids: string[]): Promise<Map<string, Modalidad>> {
    const unicos = [...new Set(ids.filter(Boolean))];
    const lista = unicos.length ? await this.dataSource.getRepository(Modalidad).findBy({ id: In(unicos) }) : [];
    return new Map(lista.map((m) => [m.id, m]));
  }

  private validarCurso(c: OfertaItemDto, etiqueta: string, modalidades: Map<string, Modalidad>) {
    const modalidad = modalidades.get(c.modalidadId);
    if (!modalidad || !modalidad.activo) throw new BadRequestException(`${etiqueta}: la modalidad no existe o está inactiva.`);
    if (modalidad.manejaNiveles) {
      if (c.tipoEstudiante === 'antiguo' && !c.nivelNumero) {
        throw new BadRequestException(`${etiqueta}: indica el nivel (obligatorio en ${modalidad.nombre} para estudiantes antiguos).`);
      }
      c.nivelNumero = c.nivelNumero ?? 1;
    } else {
      c.nivelNumero = null; // la modalidad no maneja niveles
    }
    if (c.edadMin != null && c.edadMax != null && c.edadMax < c.edadMin) {
      throw new BadRequestException(`${etiqueta}: la edad máxima debe ser mayor o igual a la mínima.`);
    }
    for (const h of c.horarios ?? []) {
      if (h.horaFin <= h.horaInicio) {
        throw new BadRequestException(`${etiqueta}: la hora de fin debe ser posterior a la de inicio.`);
      }
    }
    const cruces = this.excel.cruces(c.horarios ?? []);
    if (cruces.length) throw new BadRequestException(`${etiqueta}: ${cruces[0]}`);
  }

  private camposCurso(c: OfertaItemDto) {
    return {
      modalidadId: c.modalidadId,
      tipoEstudiante: c.tipoEstudiante,
      nivelNumero: c.nivelNumero ?? null,
      nombre: c.nombre.trim(),
      descripcion: c.descripcion?.trim() || null,
      areaSugerida: c.areaSugerida?.trim() || null,
      asignaturaSugerida: c.asignaturaSugerida?.trim() || null,
      edadMin: c.edadMin ?? null,
      edadMax: c.edadMax ?? null,
      capacidadMax: c.capacidadMax,
      intensidadHoraria: c.intensidadHoraria ?? null,
      horarios: c.horarios.map((h) => ({ diaSemana: h.diaSemana, horaInicio: h.horaInicio, horaFin: h.horaFin })),
      observaciones: c.observaciones?.trim() || null,
    };
  }

  private comoItem(o: OfertaCurso): OfertaItemDto {
    return {
      modalidadId: o.modalidadId, tipoEstudiante: o.tipoEstudiante, nivelNumero: o.nivelNumero, nombre: o.nombre, descripcion: o.descripcion,
      areaSugerida: o.areaSugerida, asignaturaSugerida: o.asignaturaSugerida, edadMin: o.edadMin, edadMax: o.edadMax,
      capacidadMax: o.capacidadMax, intensidadHoraria: o.intensidadHoraria === null ? null : Number(o.intensidadHoraria),
      horarios: o.horarios, observaciones: o.observaciones,
    };
  }

  private async resolverNivel(repo: Repository<Nivel>, asignaturaId: string, numero: number, nivelId?: string | null) {
    if (nivelId) {
      const nivel = await repo.findOne({ where: { id: nivelId } });
      if (!nivel || nivel.asignaturaId !== asignaturaId) {
        throw new BadRequestException('El nivel elegido no pertenece a la asignatura.');
      }
      return nivel;
    }
    // Sin nivel explícito: el de la asignatura con el número que puso el docente
    return repo.findOne({ where: { asignaturaId, orden: numero } });
  }

  // Cruces de horario en el mismo periodo: mismo salón o mismo docente
  private async verificarCruces(em: EntityManager, oferta: OfertaCurso, aula: Aula) {
    for (const h of oferta.horarios as HorarioOferta[]) {
      const choques: { nombre: string; motivo: string; hora_inicio: string; hora_fin: string }[] = await em.query(
        `SELECT c.nombre,
                CASE WHEN h.aula_id = $2 THEN 'salon' ELSE 'docente' END AS motivo,
                to_char(h.hora_inicio, 'HH24:MI') AS hora_inicio,
                to_char(h.hora_fin, 'HH24:MI')    AS hora_fin
           FROM horarios h
           JOIN cursos c ON c.id = h.curso_id
          WHERE c.periodo_id = $1 AND c.activo = true
            AND (h.aula_id = $2 OR c.docente_id = $3)
            AND h.dia_semana = $4
            AND h.hora_inicio < $6::time AND $5::time < h.hora_fin
          LIMIT 1`,
        [oferta.periodoId, aula.id, oferta.docenteId, h.diaSemana, h.horaInicio, h.horaFin],
      );
      if (choques.length) {
        const c = choques[0];
        const donde = c.motivo === 'salon' ? `el salón ${aula.nombre} está ocupado por` : 'el docente ya dicta';
        throw new ConflictException(
          `Cruce de horario el ${h.diaSemana} ${h.horaInicio}–${h.horaFin}: ${donde} "${c.nombre}" (${c.hora_inicio}–${c.hora_fin}).`,
        );
      }
    }
  }
}

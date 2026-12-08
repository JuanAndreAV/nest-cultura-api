import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { OpcionFormulario, TipoOpcion } from './entities/opcion-formulario.entity';
import { ConsentimientoDatos } from './entities/consentimiento-datos.entity';
import { ConsentimientoDto, CreateOpcionDto, UpdateOpcionDto } from './dto/datos-personales.dto';

export interface ContextoSolicitud {
  registradoPor?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

// Campo del perfil → lista configurable que lo alimenta
const CAMPOS_CON_LISTA: Record<string, TipoOpcion> = {
  eps: 'eps',
  enfoquePoblacional: 'enfoque_poblacional',
  genero: 'genero',
  tipoDiscapacidad: 'tipo_discapacidad',
  acudienteParentesco: 'parentesco',
};

const ETIQUETAS: Record<TipoOpcion, string> = {
  eps: 'EPS', enfoque_poblacional: 'grupo poblacional', genero: 'género',
  tipo_discapacidad: 'tipo de discapacidad', parentesco: 'parentesco',
};

@Injectable()
export class DatosPersonalesService {
  constructor(
    @InjectRepository(OpcionFormulario) private readonly opcionRepo: Repository<OpcionFormulario>,
    @InjectRepository(ConsentimientoDatos) private readonly consentRepo: Repository<ConsentimientoDatos>,
  ) {}

  // ── Opciones del formulario ──
  async opcionesActivas(): Promise<Record<TipoOpcion, string[]>> {
    const filas = await this.opcionRepo.find({ where: { activo: true }, order: { tipo: 'ASC', orden: 'ASC', valor: 'ASC' } });
    const r = { eps: [], enfoque_poblacional: [], genero: [], tipo_discapacidad: [], parentesco: [] } as Record<TipoOpcion, string[]>;
    for (const f of filas) r[f.tipo]?.push(f.valor);
    return r;
  }

  listarTodas(tipo?: TipoOpcion) {
    return this.opcionRepo.find({ where: tipo ? { tipo } : {}, order: { tipo: 'ASC', orden: 'ASC', valor: 'ASC' } });
  }

  crearOpcion(dto: CreateOpcionDto) {
    return this.guardar(this.opcionRepo.create(dto));
  }

  async actualizarOpcion(id: string, dto: UpdateOpcionDto) {
    const opcion = await this.opcionRepo.findOne({ where: { id } });
    if (!opcion) throw new NotFoundException('Opción no encontrada');
    Object.assign(opcion, dto);
    return this.guardar(opcion);
  }

  // Los perfiles guardan el texto, así que borrar una opción no altera registros existentes
  async eliminarOpcion(id: string) {
    const opcion = await this.opcionRepo.findOne({ where: { id } });
    if (!opcion) throw new NotFoundException('Opción no encontrada');
    await this.opcionRepo.delete(id);
    return { mensaje: `"${opcion.valor}" eliminada de la lista` };
  }

  /**
   * Verifica que los valores de listas del perfil existan en su lista configurable.
   * Se aceptan opciones inactivas (pueden venir de registros anteriores).
   */
  async validarValores(datos: Record<string, unknown>) {
    const usados = Object.entries(CAMPOS_CON_LISTA).filter(([campo]) => typeof datos[campo] === 'string' && (datos[campo] as string).trim());
    if (!usados.length) return;
    const opciones = await this.opcionRepo.find();
    for (const [campo, tipo] of usados) {
      const valor = (datos[campo] as string).trim().toLowerCase();
      if (!opciones.some((o) => o.tipo === tipo && o.valor.toLowerCase() === valor)) {
        throw new BadRequestException(`El valor "${datos[campo]}" no está en la lista de ${ETIQUETAS[tipo]}. Elige una opción de la lista.`);
      }
    }
  }

  // ── Consentimientos ──
  /** Guarda la aceptación de términos y de política de privacidad (dos registros) */
  async registrarConsentimiento(
    titular: { usuarioId: string | null; documento: string; nombre: string },
    dto: ConsentimientoDto,
    ctx: ContextoSolicitud,
    em?: EntityManager,
  ) {
    const repo = em ? em.getRepository(ConsentimientoDatos) : this.consentRepo;
    const comun = {
      usuarioId: titular.usuarioId,
      titularDocumento: titular.documento,
      titularNombre: titular.nombre,
      version: dto.version,
      aceptado: true,
      otorgadoPor: dto.otorgadoPor,
      representanteNombre: dto.otorgadoPor === 'representante_legal' ? dto.representanteNombre ?? null : null,
      representanteDocumento: dto.otorgadoPor === 'representante_legal' ? dto.representanteDocumento || null : null,
      representanteParentesco: dto.otorgadoPor === 'representante_legal' ? dto.representanteParentesco || null : null,
      canal: dto.canal ?? 'presencial',
      contexto: 'registro_estudiante',
      registradoPor: ctx.registradoPor ?? null,
      ip: ctx.ip ?? null,
      userAgent: ctx.userAgent?.slice(0, 500) ?? null,
    };
    return repo.save([
      repo.create({ ...comun, tipo: 'terminos' }),
      repo.create({ ...comun, tipo: 'privacidad' }),
    ]);
  }

  historialConsentimientos(usuarioId: string) {
    return this.consentRepo.find({ where: { usuarioId }, order: { aceptadoEn: 'DESC' } });
  }

  private async guardar(opcion: OpcionFormulario) {
    try {
      return await this.opcionRepo.save(opcion);
    } catch (err) {
      if (err instanceof QueryFailedError && (err as any).driverError?.code === '23505') {
        throw new ConflictException(`"${opcion.valor}" ya existe en esta lista.`);
      }
      throw err;
    }
  }
}

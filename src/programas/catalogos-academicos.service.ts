import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { AreaArtistica } from './entities/area-artistica.entity';
import { Modalidad } from './entities/modalidad.entity';
import {
  CreateAreaArtisticaDto, CreateModalidadDto, UpdateAreaArtisticaDto, UpdateModalidadDto,
} from './dto/catalogos.dto';

// Catálogos configurables desde el panel: áreas artísticas y modalidades de formación
@Injectable()
export class CatalogosAcademicosService {
  constructor(
    @InjectRepository(AreaArtistica) private readonly areaRepo: Repository<AreaArtistica>,
    @InjectRepository(Modalidad) private readonly modalidadRepo: Repository<Modalidad>,
    private readonly dataSource: DataSource,
  ) {}

  // ── Áreas artísticas ──
  async listarAreas(incluirInactivas = false) {
    const areas = await this.areaRepo.find({
      where: incluirInactivas ? {} : { activo: true },
      order: { orden: 'ASC', nombre: 'ASC' },
    });
    const conteo: { area_id: string; total: number }[] = await this.dataSource.query(
      `SELECT area_id, count(*)::int AS total FROM programas_academicos WHERE activo = true GROUP BY area_id`,
    );
    const mapa = new Map(conteo.map((c) => [c.area_id, c.total]));
    return areas.map((a) => ({ ...a, programas: mapa.get(a.id) ?? 0 }));
  }

  crearArea(dto: CreateAreaArtisticaDto) {
    return this.guardar(this.areaRepo, this.areaRepo.create({ ...dto, nombre: dto.nombre.trim() }), 'área');
  }

  async actualizarArea(id: string, dto: UpdateAreaArtisticaDto) {
    const area = await this.areaRepo.findOne({ where: { id } });
    if (!area) throw new NotFoundException('Área no encontrada');
    Object.assign(area, dto, dto.nombre ? { nombre: dto.nombre.trim() } : {});
    return this.guardar(this.areaRepo, area, 'área');
  }

  async eliminarArea(id: string) {
    const area = await this.areaRepo.findOne({ where: { id } });
    if (!area) throw new NotFoundException('Área no encontrada');
    const [{ total }] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM programas_academicos WHERE area_id = $1`, [id],
    );
    if (total) {
      throw new BadRequestException(`"${area.nombre}" tiene ${total} programa(s). Desactívala en lugar de eliminarla.`);
    }
    await this.areaRepo.delete(id);
    return { mensaje: `Área "${area.nombre}" eliminada` };
  }

  // ── Modalidades ──
  async listarModalidades(incluirInactivas = false) {
    const modalidades = await this.modalidadRepo.find({
      where: incluirInactivas ? {} : { activo: true },
      order: { orden: 'ASC', nombre: 'ASC' },
    });
    const conteo: { modalidad_id: string; total: number }[] = await this.dataSource.query(
      `SELECT modalidad_id, count(*)::int AS total FROM cursos WHERE activo = true GROUP BY modalidad_id`,
    );
    const mapa = new Map(conteo.map((c) => [c.modalidad_id, c.total]));
    return modalidades.map((m) => ({ ...m, cursos: mapa.get(m.id) ?? 0 }));
  }

  async modalidadPorDefecto(): Promise<Modalidad> {
    const m = await this.modalidadRepo.findOne({ where: { porDefecto: true } })
      ?? await this.modalidadRepo.findOne({ where: { activo: true }, order: { orden: 'ASC' } });
    if (!m) throw new BadRequestException('No hay modalidades configuradas.');
    return m;
  }

  crearModalidad(dto: CreateModalidadDto) {
    return this.dataSource.transaction(async (em) => {
      if (dto.porDefecto) await em.update(Modalidad, { porDefecto: true }, { porDefecto: false });
      return this.guardar(em.getRepository(Modalidad), em.create(Modalidad, { ...dto, nombre: dto.nombre.trim() }), 'modalidad');
    });
  }

  async actualizarModalidad(id: string, dto: UpdateModalidadDto) {
    return this.dataSource.transaction(async (em) => {
      const m = await em.findOne(Modalidad, { where: { id } });
      if (!m) throw new NotFoundException('Modalidad no encontrada');
      if (m.porDefecto && (dto.porDefecto === false || dto.activo === false)) {
        throw new BadRequestException('Marca otra modalidad como predeterminada antes de quitarle esa condición a esta.');
      }
      if (dto.porDefecto && !m.porDefecto) await em.update(Modalidad, { porDefecto: true }, { porDefecto: false });
      Object.assign(m, dto, dto.nombre ? { nombre: dto.nombre.trim() } : {});
      return this.guardar(em.getRepository(Modalidad), m, 'modalidad');
    });
  }

  async eliminarModalidad(id: string) {
    const m = await this.modalidadRepo.findOne({ where: { id } });
    if (!m) throw new NotFoundException('Modalidad no encontrada');
    if (m.porDefecto) throw new BadRequestException('No se puede eliminar la modalidad predeterminada.');
    const [{ total }] = await this.dataSource.query(
      `SELECT (SELECT count(*) FROM cursos WHERE modalidad_id = $1) + (SELECT count(*) FROM ofertas_cursos WHERE modalidad_id = $1) AS total`, [id],
    );
    if (Number(total)) {
      throw new BadRequestException(`"${m.nombre}" tiene cursos u ofertas asociados. Desactívala en lugar de eliminarla.`);
    }
    await this.modalidadRepo.delete(id);
    return { mensaje: `Modalidad "${m.nombre}" eliminada` };
  }

  private async guardar<T extends { nombre: string }>(repo: Repository<T>, entidad: T, tipo: string): Promise<T> {
    try {
      return await repo.save(entidad);
    } catch (err) {
      if (err instanceof QueryFailedError && (err as any).driverError?.code === '23505') {
        throw new ConflictException(`Ya existe una ${tipo} llamada "${entidad.nombre}".`);
      }
      throw err;
    }
  }
}

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Nivel } from './entities/nivel.entity';
import { Curso } from '../cursos/entities/curso.entity';
import { CreateNivelDto, GenerarNivelesDto, UpdateNivelDto } from './dto/nivel.dto';

@Injectable()
export class NivelesService {
  constructor(
    @InjectRepository(Nivel) private readonly nivelRepository: Repository<Nivel>,
    @InjectRepository(Curso) private readonly cursoRepository: Repository<Curso>,
  ) {}

  async listar(asignaturaId?: string): Promise<(Nivel & { cursos: number })[]> {
    const qb = this.nivelRepository
      .createQueryBuilder('n')
      .leftJoin(Curso, 'c', 'c.nivel_id = n.id AND c.activo = true')
      .select('n')
      .addSelect('COUNT(c.id)', 'cursos')
      .groupBy('n.id')
      .orderBy('n.orden', 'ASC');
    if (asignaturaId) qb.where('n.asignatura_id = :asignaturaId', { asignaturaId });

    const { entities, raw } = await qb.getRawAndEntities();
    return entities.map((n, i) => ({ ...n, cursos: Number(raw[i]?.cursos ?? 0) }));
  }

  async crear(dto: CreateNivelDto): Promise<Nivel> {
    return this.guardar(this.nivelRepository.create({ ...dto, descripcion: dto.descripcion ?? null }));
  }

  async generar(dto: GenerarNivelesDto): Promise<Nivel[]> {
    const existentes = await this.nivelRepository.find({ where: { asignaturaId: dto.asignaturaId } });
    const ordenes = new Set(existentes.map((n) => n.orden));
    const nuevos: Nivel[] = [];
    for (let orden = 1; orden <= dto.cantidad; orden++) {
      if (!ordenes.has(orden)) {
        nuevos.push(this.nivelRepository.create({ asignaturaId: dto.asignaturaId, orden, nombre: `Nivel ${orden}` }));
      }
    }
    if (nuevos.length) await this.nivelRepository.save(nuevos);
    return this.nivelRepository.find({ where: { asignaturaId: dto.asignaturaId }, order: { orden: 'ASC' } });
  }

  async actualizar(id: string, dto: UpdateNivelDto): Promise<Nivel> {
    const nivel = await this.nivelRepository.findOne({ where: { id } });
    if (!nivel) throw new NotFoundException('Nivel no encontrado');
    Object.assign(nivel, dto);
    return this.guardar(nivel);
  }

  async eliminar(id: string): Promise<{ mensaje: string }> {
    const nivel = await this.nivelRepository.findOne({ where: { id } });
    if (!nivel) throw new NotFoundException('Nivel no encontrado');
    const enUso = await this.cursoRepository.count({ where: { nivelId: id } });
    if (enUso) {
      throw new BadRequestException(
        `"${nivel.nombre}" está asignado a ${enUso} curso(s). Desactívalo en lugar de eliminarlo para conservar el historial.`,
      );
    }
    await this.nivelRepository.delete(id);
    return { mensaje: `"${nivel.nombre}" eliminado` };
  }

  private async guardar(nivel: Nivel): Promise<Nivel> {
    try {
      return await this.nivelRepository.save(nivel);
    } catch (err) {
      if (err instanceof QueryFailedError && (err as any).driverError?.code === '23505') {
        throw new ConflictException(`Esta asignatura ya tiene un nivel con el número ${nivel.orden}`);
      }
      if (err instanceof QueryFailedError && (err as any).driverError?.code === '23503') {
        throw new BadRequestException('La asignatura no existe');
      }
      throw err;
    }
  }
}

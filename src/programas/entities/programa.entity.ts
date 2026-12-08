import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn, OneToMany, ManyToOne, JoinColumn, AfterLoad,
} from 'typeorm';
import { AreaArtistica } from './area-artistica.entity';
import { Periodo } from './periodo.entity';
import { Pensum } from './pensum.entity';

// El área artística ahora es configurable (tabla areas_artisticas).
// "area" se sigue exponiendo como texto en el JSON para no romper a quien lo lee.

@Entity('programas_academicos')
export class Programa {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', unique: true })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'text', nullable: true, name: 'color_hex', default: '#6366f1' })
  colorHex: string | null;

  @Column({ type: 'uuid', name: 'area_id' })
  areaId: string;

  @ManyToOne(() => AreaArtistica, { eager: true })
  @JoinColumn({ name: 'area_id' })
  areaArtistica: AreaArtistica;

  /** Nombre del área (compatibilidad con el campo de texto anterior) */
  area?: string;

  @AfterLoad()
  private copiarNombreArea() {
    this.area = this.areaArtistica?.nombre;
  }

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  

   @OneToMany(() => Pensum, pensum => pensum.programa)
  pensum: Pensum[];


}
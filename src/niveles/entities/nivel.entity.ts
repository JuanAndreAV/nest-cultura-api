import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  ManyToOne, JoinColumn, Unique,
} from 'typeorm';
import { Asignatura } from '../../asignaturas/entities/asignatura.entity';

// Escala de niveles propia de cada asignatura (Nivel 1, 2, 3, 4…).
// "orden" es el número que el docente indica en el Excel de oferta.
@Entity('niveles')
@Unique('uq_niveles_asignatura_orden', ['asignaturaId', 'orden'])
export class Nivel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'asignatura_id' })
  asignaturaId: string;

  @Column({ type: 'int' })
  orden: number;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Asignatura, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'asignatura_id' })
  asignatura: Asignatura;
}

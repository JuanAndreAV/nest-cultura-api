import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Modalidad de formación (Formación continua, Extensión, Primera infancia…).
// Cada curso pertenece a una. Solo las que manejan niveles piden nivel.
@Entity('modalidades')
export class Modalidad {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', unique: true })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'boolean', name: 'maneja_niveles', default: false })
  manejaNiveles: boolean;

  // La que se asigna cuando no se indica otra (índice único parcial en la BD)
  @Column({ type: 'boolean', name: 'por_defecto', default: false })
  porDefecto: boolean;

  @Column({ type: 'text', name: 'color_hex', nullable: true })
  colorHex: string | null;

  @Column({ type: 'int', default: 0 })
  orden: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

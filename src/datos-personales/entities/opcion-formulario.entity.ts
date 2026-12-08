import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export const TIPOS_OPCION = ['eps', 'enfoque_poblacional', 'genero', 'tipo_discapacidad', 'parentesco'] as const;
export type TipoOpcion = (typeof TIPOS_OPCION)[number];

// Opciones configurables de las listas del formulario de inscripción
@Entity('opciones_formulario')
export class OpcionFormulario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  tipo: TipoOpcion;

  @Column({ type: 'text' })
  valor: string;

  @Column({ type: 'int', default: 0 })
  orden: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Curso } from '../../cursos/entities/curso.entity';
import { User } from '../../auth/entities/user.entity';

export enum MotivoClaseNoRealizada {
  VACACIONES  = 'vacaciones',
  FESTIVO     = 'festivo',      // festivos locales o no incluidos en el calendario nacional
  INSTRUCCION = 'instruccion',  // por instrucciones de coordinación / administración
  OTRO        = 'otro',         // requiere observación
}

@Entity('clases_no_realizadas')
@Unique('uq_clase_no_realizada', ['cursoId', 'fecha'])
export class ClaseNoRealizada {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'curso_id' })
  cursoId: string;

  @Column({ type: 'date' })
  fecha: string; // 'YYYY-MM-DD'

  @Column({ type: 'text' })
  motivo: MotivoClaseNoRealizada;

  @Column({ type: 'text', nullable: true })
  observacion: string | null;

  @Column({ type: 'uuid', name: 'registrado_por', nullable: true })
  registradoPor: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Curso, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curso_id' })
  curso: Curso;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'registrado_por' })
  registrador: User | null;
}

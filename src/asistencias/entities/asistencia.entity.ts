import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, ManyToOne, JoinColumn, Unique,
} from 'typeorm';
import { Inscripcion } from '../../inscripciones/entities/inscripcione.entity';
import { User } from '../../auth/entities/user.entity';

export enum EstadoAsistencia {
  PRESENTE = 'presente',
  TARDE    = 'tarde',
  EXCUSA   = 'excusa',   // ausencia justificada: no cuenta en contra del %
  AUSENTE  = 'ausente',
}

// "asistio" se conserva por compatibilidad (vista v_asistencia_resumen y
// reportes): true para presente/tarde, false para excusa/ausente.
export const asistioSegunEstado = (estado: EstadoAsistencia): boolean =>
  estado === EstadoAsistencia.PRESENTE || estado === EstadoAsistencia.TARDE;

@Entity('asistencias')
@Unique(['inscripcionId', 'fecha'])
export class Asistencia {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'inscripcion_id' })
  inscripcionId: string;

  @Column({ type: 'date' })
  fecha: string; // 'YYYY-MM-DD' — sin pasar por new Date()

  @Column({ type: 'boolean', default: false })
  asistio: boolean;

  @Column({ type: 'text', default: EstadoAsistencia.AUSENTE })
  estado: EstadoAsistencia;

  @Column({ type: 'text', nullable: true })
  observacion: string | null;

  @Column({ type: 'uuid', name: 'registrado_por', nullable: true })
  registradoPor: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => Inscripcion)
  @JoinColumn({ name: 'inscripcion_id' })
  inscripcion: Inscripcion;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'registrado_por' })
  registrador: User;
}
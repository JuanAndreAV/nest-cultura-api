import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn,
  ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Asignatura } from '../../asignaturas/entities/asignatura.entity';
import { Periodo } from '../../programas/entities/periodo.entity';
import { User } from '../../auth/entities/user.entity';
import { Horario } from './horario.entity';
import { Nivel } from '../../niveles/entities/nivel.entity';
import { Modalidad } from '../../programas/entities/modalidad.entity';

export type TipoEstudiante = 'nuevo' | 'antiguo';

@Entity('cursos')
export class Curso {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'asignatura_id' })
  asignaturaId: string;

  @Column({ type: 'uuid', name: 'periodo_id' })
  periodoId: string;

  @Column({ type: 'uuid', name: 'docente_id', nullable: true })
  docenteId: string | null;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'int', name: 'capacidad_max', default: 20 })
  capacidadMax: number;

  @Column({ type: 'int', name: 'edad_min', nullable: true })
  edadMin: number | null;

  @Column({ type: 'int', name: 'edad_max', nullable: true })
  edadMax: number | null;

  @Column({ type: 'numeric', name: 'intensidad_horaria', nullable: true })
  intensidadHoraria: number | null;

  @Column({ type: 'numeric', name: 'porcentaje_asistencia_min', default: 80 })
  porcentajeAsistenciaMin: number;

  @Column({ type: 'numeric', name: 'nota_aprobatoria', default: 3 })
  notaAprobatoria: number;

  @Column({ type: 'boolean', name: 'requiere_nivel_previo', default: false })
  requiereNivelPrevio: boolean;

  @Column({ type: 'uuid', name: 'curso_prerequisito_id', nullable: true })
  cursoPrerequisitoId: string | null;

  // Nivel dentro de la escala de la asignatura (para medir progreso)
  @Column({ type: 'uuid', name: 'nivel_id', nullable: true })
  nivelId: string | null;

  // Formación continua, Extensión, Primera infancia…
  @Column({ type: 'uuid', name: 'modalidad_id' })
  modalidadId: string;

  // Curso pensado para estudiantes nuevos o antiguos (continuidad)
  @Column({ type: 'text', name: 'tipo_estudiante', nullable: true })
  tipoEstudiante: TipoEstudiante | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Asignatura)
  @JoinColumn({ name: 'asignatura_id' })
  asignatura: Asignatura;

  @ManyToOne(() => Periodo)
  @JoinColumn({ name: 'periodo_id' })
  periodo: Periodo;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'docente_id' })
  docente: User;

  @ManyToOne(() => Curso)
  @JoinColumn({ name: 'curso_prerequisito_id' })
  cursoPrerequisito: Curso;

  @ManyToOne(() => Modalidad, { eager: true })
  @JoinColumn({ name: 'modalidad_id' })
  modalidad: Modalidad;

  @ManyToOne(() => Nivel, { nullable: true })
  @JoinColumn({ name: 'nivel_id' })
  nivel: Nivel | null;

  @OneToMany(() => Horario, horario => horario.curso)
  horarios: Horario[];
}
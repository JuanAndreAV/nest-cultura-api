import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Periodo } from '../../programas/entities/periodo.entity';
import { Curso } from '../../cursos/entities/curso.entity';
import type { TipoEstudiante } from '../../cursos/entities/curso.entity';
import { DiaSemana } from '../../cursos/entities/horario.entity';
import { Modalidad } from '../../programas/entities/modalidad.entity';

export enum EstadoOferta {
  PENDIENTE = 'pendiente',
  APROBADA  = 'aprobada',
  RECHAZADA = 'rechazada',
  DEVUELTA  = 'devuelta',   // el docente debe corregir y reenviar
}

export interface HorarioOferta {
  diaSemana: DiaSemana;
  horaInicio: string; // HH:MM — tentativo: coordinación puede ajustarlo al aprobar
  horaFin: string;
}

// Curso propuesto por un docente. Al aprobarse se crea el Curso real
// (administración solo agrega aula, asignatura y nivel).
@Entity('ofertas_cursos')
export class OfertaCurso {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'docente_id' })
  docenteId: string;

  @Column({ type: 'uuid', name: 'periodo_id' })
  periodoId: string;

  @Column({ type: 'uuid', name: 'carga_id' })
  cargaId: string;

  @Column({ type: 'text', name: 'archivo_nombre', nullable: true })
  archivoNombre: string | null;

  @Column({ type: 'text', default: EstadoOferta.PENDIENTE })
  estado: EstadoOferta;

  @Column({ type: 'text', name: 'tipo_estudiante' })
  tipoEstudiante: TipoEstudiante;

  @Column({ type: 'uuid', name: 'modalidad_id' })
  modalidadId: string;

  // Solo en modalidades que manejan niveles (Formación continua)
  @Column({ type: 'int', name: 'nivel_numero', nullable: true })
  nivelNumero: number | null;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'text', name: 'area_sugerida', nullable: true })
  areaSugerida: string | null;

  @Column({ type: 'text', name: 'asignatura_sugerida', nullable: true })
  asignaturaSugerida: string | null;

  @Column({ type: 'int', name: 'edad_min', nullable: true })
  edadMin: number | null;

  @Column({ type: 'int', name: 'edad_max', nullable: true })
  edadMax: number | null;

  @Column({ type: 'int', name: 'capacidad_max', default: 20 })
  capacidadMax: number;

  @Column({ type: 'numeric', name: 'intensidad_horaria', nullable: true })
  intensidadHoraria: number | null;

  @Column({ type: 'jsonb', default: () => `'[]'::jsonb` })
  horarios: HorarioOferta[];

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @Column({ type: 'text', name: 'observacion_revision', nullable: true })
  observacionRevision: string | null;

  @Column({ type: 'uuid', name: 'revisado_por', nullable: true })
  revisadoPor: string | null;

  @Column({ type: 'timestamptz', name: 'revisado_en', nullable: true })
  revisadoEn: Date | null;

  @Column({ type: 'uuid', name: 'curso_id', nullable: true })
  cursoId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'docente_id' })
  docente: User;

  @ManyToOne(() => Modalidad, { eager: true })
  @JoinColumn({ name: 'modalidad_id' })
  modalidad: Modalidad;

  @ManyToOne(() => Periodo)
  @JoinColumn({ name: 'periodo_id' })
  periodo: Periodo;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'revisado_por' })
  revisor: User | null;

  @ManyToOne(() => Curso, { nullable: true })
  @JoinColumn({ name: 'curso_id' })
  curso: Curso | null;
}

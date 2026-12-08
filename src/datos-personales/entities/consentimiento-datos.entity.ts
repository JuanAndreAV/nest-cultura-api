import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Prueba de la autorización de tratamiento de datos (Ley 1581 de 2012, art. 9).
// Es un registro de solo inserción: no se edita ni se borra desde la aplicación.
@Entity('consentimientos_datos')
export class ConsentimientoDatos {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'usuario_id', nullable: true })
  usuarioId: string | null;

  @Column({ type: 'text', name: 'titular_documento' })
  titularDocumento: string;

  @Column({ type: 'text', name: 'titular_nombre' })
  titularNombre: string;

  @Column({ type: 'text' })
  tipo: 'terminos' | 'privacidad';

  @Column({ type: 'text' })
  version: string;

  @Column({ type: 'boolean' })
  aceptado: boolean;

  @Column({ type: 'text', name: 'otorgado_por', default: 'titular' })
  otorgadoPor: 'titular' | 'representante_legal';

  @Column({ type: 'text', name: 'representante_nombre', nullable: true })
  representanteNombre: string | null;

  @Column({ type: 'text', name: 'representante_documento', nullable: true })
  representanteDocumento: string | null;

  @Column({ type: 'text', name: 'representante_parentesco', nullable: true })
  representanteParentesco: string | null;

  @Column({ type: 'text', default: 'presencial' })
  canal: 'presencial' | 'web';

  @Column({ type: 'text', default: 'registro_estudiante' })
  contexto: string;

  @Column({ type: 'uuid', name: 'registrado_por', nullable: true })
  registradoPor: string | null;

  @Column({ type: 'text', nullable: true })
  ip: string | null;

  @Column({ type: 'text', name: 'user_agent', nullable: true })
  userAgent: string | null;

  @Column({ type: 'timestamptz', name: 'aceptado_en', default: () => 'now()' })
  aceptadoEn: Date;
}

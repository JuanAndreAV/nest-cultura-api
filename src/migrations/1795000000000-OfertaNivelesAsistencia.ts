import { MigrationInterface, QueryRunner } from 'typeorm';

// Oferta de cursos por docente, niveles por asignatura y estados de asistencia.
// Idempotente (IF NOT EXISTS) por si alguien ya aplicó a mano parte del SQL.
export class OfertaNivelesAsistencia1795000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Niveles: cada asignatura define su escala; "orden" es el número del Excel
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS niveles (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        asignatura_id uuid NOT NULL REFERENCES asignaturas(id) ON DELETE CASCADE,
        orden         int  NOT NULL CHECK (orden >= 1),
        nombre        text NOT NULL,
        descripcion   text,
        activo        boolean NOT NULL DEFAULT true,
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_niveles_asignatura_orden UNIQUE (asignatura_id, orden)
      )
    `);

    // 2. Cursos: nivel y tipo de estudiante
    await queryRunner.query(`ALTER TABLE cursos ADD COLUMN IF NOT EXISTS nivel_id uuid REFERENCES niveles(id) ON DELETE SET NULL`);
    await queryRunner.query(`ALTER TABLE cursos ADD COLUMN IF NOT EXISTS tipo_estudiante text`);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cursos_tipo_estudiante') THEN
          ALTER TABLE cursos ADD CONSTRAINT chk_cursos_tipo_estudiante
            CHECK (tipo_estudiante IS NULL OR tipo_estudiante IN ('nuevo', 'antiguo'));
        END IF;
      END $$
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_cursos_nivel ON cursos (nivel_id)`);

    // 3. Ofertas de cursos (propuestas de los docentes)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ofertas_cursos (
        id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        docente_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        periodo_id           uuid NOT NULL REFERENCES periodos(id),
        carga_id             uuid NOT NULL,
        archivo_nombre       text,
        estado               text NOT NULL DEFAULT 'pendiente',
        tipo_estudiante      text NOT NULL,
        nivel_numero         int  NOT NULL DEFAULT 1 CHECK (nivel_numero >= 1),
        nombre               text NOT NULL,
        descripcion          text,
        area_sugerida        text,
        asignatura_sugerida  text,
        edad_min             int,
        edad_max             int,
        capacidad_max        int  NOT NULL DEFAULT 20 CHECK (capacidad_max >= 1),
        intensidad_horaria   numeric,
        horarios             jsonb NOT NULL DEFAULT '[]'::jsonb,
        observaciones        text,
        observacion_revision text,
        revisado_por         uuid REFERENCES users(id) ON DELETE SET NULL,
        revisado_en          timestamptz,
        curso_id             uuid REFERENCES cursos(id) ON DELETE SET NULL,
        created_at           timestamptz NOT NULL DEFAULT now(),
        updated_at           timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_ofertas_estado CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'devuelta')),
        CONSTRAINT chk_ofertas_tipo   CHECK (tipo_estudiante IN ('nuevo', 'antiguo')),
        CONSTRAINT chk_ofertas_edades CHECK (edad_min IS NULL OR edad_max IS NULL OR edad_max >= edad_min)
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_ofertas_docente_periodo ON ofertas_cursos (docente_id, periodo_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_ofertas_estado ON ofertas_cursos (estado)`);

    // 4. Asistencias: estado (presente, tarde, excusa, ausente).
    // "asistio" se conserva para v_asistencia_resumen y los reportes.
    await queryRunner.query(`ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS estado text`);
    await queryRunner.query(`UPDATE asistencias SET estado = CASE WHEN asistio THEN 'presente' ELSE 'ausente' END WHERE estado IS NULL`);
    await queryRunner.query(`ALTER TABLE asistencias ALTER COLUMN estado SET DEFAULT 'ausente'`);
    await queryRunner.query(`ALTER TABLE asistencias ALTER COLUMN estado SET NOT NULL`);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_asistencias_estado') THEN
          ALTER TABLE asistencias ADD CONSTRAINT chk_asistencias_estado
            CHECK (estado IN ('presente', 'tarde', 'excusa', 'ausente'));
        END IF;
      END $$
    `);

    // Mantiene "estado" coherente cuando alguien escribe solo "asistio"
    // (la API anterior mientras se despliega la nueva, reportes, SQL manual).
    // La API nueva siempre envía ambos coherentes, así que no la afecta.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION fn_asistencias_sincronizar_estado() RETURNS trigger AS $$
      BEGIN
        IF NEW.asistio IS DISTINCT FROM (NEW.estado IN ('presente', 'tarde')) THEN
          NEW.estado := CASE WHEN NEW.asistio THEN 'presente' ELSE 'ausente' END;
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_asistencias_sincronizar_estado ON asistencias`);
    await queryRunner.query(`
      CREATE TRIGGER trg_asistencias_sincronizar_estado
        BEFORE INSERT OR UPDATE ON asistencias
        FOR EACH ROW EXECUTE FUNCTION fn_asistencias_sincronizar_estado()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revertir pierde la distinción tarde/excusa (asistio se conserva)
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_asistencias_sincronizar_estado ON asistencias`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS fn_asistencias_sincronizar_estado()`);
    await queryRunner.query(`ALTER TABLE asistencias DROP CONSTRAINT IF EXISTS chk_asistencias_estado`);
    await queryRunner.query(`ALTER TABLE asistencias DROP COLUMN IF EXISTS estado`);
    await queryRunner.query(`DROP TABLE IF EXISTS ofertas_cursos`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_cursos_nivel`);
    await queryRunner.query(`ALTER TABLE cursos DROP CONSTRAINT IF EXISTS chk_cursos_tipo_estudiante`);
    await queryRunner.query(`ALTER TABLE cursos DROP COLUMN IF EXISTS tipo_estudiante`);
    await queryRunner.query(`ALTER TABLE cursos DROP COLUMN IF EXISTS nivel_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS niveles`);
  }
}

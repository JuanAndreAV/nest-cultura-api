import { MigrationInterface, QueryRunner } from 'typeorm';

// 1) Áreas artísticas configurables: el enum area_artistica_enum pasa a la tabla
//    areas_artisticas y programas_academicos.area_id la referencia.
//    La columna antigua programas_academicos.area se conserva (sin uso) para no
//    perder datos; se puede eliminar en una migración posterior.
// 2) Modalidades configurables (Formación continua, Extensión, Primera infancia):
//    cada curso y cada oferta pertenece a una. Solo las que "manejan niveles"
//    piden nivel (por ahora Formación continua, que es la modalidad por defecto).
export class ModalidadesAreasArtisticas1795200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Áreas artísticas ──
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS areas_artisticas (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        nombre      text NOT NULL UNIQUE,
        descripcion text,
        color_hex   text,
        orden       int  NOT NULL DEFAULT 0,
        activo      boolean NOT NULL DEFAULT true,
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      INSERT INTO areas_artisticas (nombre, orden)
      SELECT t.v::text, t.n::int
        FROM unnest(enum_range(NULL::area_artistica_enum)) WITH ORDINALITY AS t(v, n)
      ON CONFLICT (nombre) DO NOTHING
    `);
    await queryRunner.query(`ALTER TABLE programas_academicos ADD COLUMN IF NOT EXISTS area_id uuid REFERENCES areas_artisticas(id)`);
    await queryRunner.query(`
      UPDATE programas_academicos p SET area_id = a.id
        FROM areas_artisticas a
       WHERE p.area_id IS NULL AND a.nombre = p.area::text
    `);
    // Programas sin área reconocible quedan en "Otro"
    await queryRunner.query(`
      UPDATE programas_academicos SET area_id = (SELECT id FROM areas_artisticas WHERE nombre = 'Otro')
       WHERE area_id IS NULL
    `);
    await queryRunner.query(`ALTER TABLE programas_academicos ALTER COLUMN area_id SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE programas_academicos ALTER COLUMN area DROP NOT NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_programas_area ON programas_academicos (area_id)`);

    // ── Modalidades ──
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS modalidades (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        nombre         text NOT NULL UNIQUE,
        descripcion    text,
        maneja_niveles boolean NOT NULL DEFAULT false,
        por_defecto    boolean NOT NULL DEFAULT false,
        color_hex      text,
        orden          int NOT NULL DEFAULT 0,
        activo         boolean NOT NULL DEFAULT true,
        created_at     timestamptz NOT NULL DEFAULT now(),
        updated_at     timestamptz NOT NULL DEFAULT now()
      )
    `);
    // Solo una modalidad puede ser la predeterminada
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_modalidades_por_defecto ON modalidades (por_defecto) WHERE por_defecto`);
    await queryRunner.query(`
      INSERT INTO modalidades (nombre, descripcion, maneja_niveles, por_defecto, color_hex, orden) VALUES
        ('Formación continua', 'Procesos formativos por niveles a lo largo del tiempo', true,  true,  '#17573a', 1),
        ('Extensión',          'Cursos y talleres de corta duración abiertos a la comunidad', false, false, '#c9a227', 2),
        ('Primera infancia',   'Estimulación y exploración artística para la primera infancia', false, false, '#0e7490', 3)
      ON CONFLICT (nombre) DO NOTHING
    `);

    // Cursos y ofertas existentes quedan en la modalidad por defecto
    for (const tabla of ['cursos', 'ofertas_cursos']) {
      await queryRunner.query(`ALTER TABLE ${tabla} ADD COLUMN IF NOT EXISTS modalidad_id uuid REFERENCES modalidades(id)`);
      await queryRunner.query(`UPDATE ${tabla} SET modalidad_id = (SELECT id FROM modalidades WHERE por_defecto) WHERE modalidad_id IS NULL`);
      await queryRunner.query(`ALTER TABLE ${tabla} ALTER COLUMN modalidad_id SET NOT NULL`);
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_${tabla}_modalidad ON ${tabla} (modalidad_id)`);
    }

    // El nivel solo aplica a modalidades que manejan niveles
    await queryRunner.query(`ALTER TABLE ofertas_cursos ALTER COLUMN nivel_numero DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE ofertas_cursos ALTER COLUMN nivel_numero DROP DEFAULT`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE ofertas_cursos SET nivel_numero = 1 WHERE nivel_numero IS NULL`);
    await queryRunner.query(`ALTER TABLE ofertas_cursos ALTER COLUMN nivel_numero SET DEFAULT 1`);
    await queryRunner.query(`ALTER TABLE ofertas_cursos ALTER COLUMN nivel_numero SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE ofertas_cursos DROP COLUMN IF EXISTS modalidad_id`);
    await queryRunner.query(`ALTER TABLE cursos DROP COLUMN IF EXISTS modalidad_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS modalidades`);

    // Restaura el enum desde el nombre del área (las áreas nuevas quedan en 'Otro')
    await queryRunner.query(`
      UPDATE programas_academicos p
         SET area = CASE WHEN a.nombre = ANY (enum_range(NULL::area_artistica_enum)::text[])
                         THEN a.nombre::area_artistica_enum ELSE 'Otro'::area_artistica_enum END
        FROM areas_artisticas a WHERE a.id = p.area_id
    `);
    await queryRunner.query(`ALTER TABLE programas_academicos ALTER COLUMN area SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE programas_academicos DROP COLUMN IF EXISTS area_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS areas_artisticas`);
  }
}

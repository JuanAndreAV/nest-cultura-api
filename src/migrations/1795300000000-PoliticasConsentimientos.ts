import { MigrationInterface, QueryRunner } from 'typeorm';

// 1) Listas configurables del formulario de inscripción (EPS, grupos poblacionales,
//    género, tipo de discapacidad, parentesco). Los usuarios siguen guardando el texto
//    elegido, así que editar o desactivar una opción no altera registros históricos.
// 2) Registro de consentimientos (Ley 1581 de 2012, art. 9 y Decreto 1074 de 2015,
//    art. 2.2.2.25.2.5: el responsable debe conservar prueba de la autorización).
export class PoliticasConsentimientos1795300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS opciones_formulario (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tipo       text NOT NULL,
        valor      text NOT NULL,
        orden      int  NOT NULL DEFAULT 0,
        activo     boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_opciones_tipo CHECK (tipo IN ('eps', 'enfoque_poblacional', 'genero', 'tipo_discapacidad', 'parentesco'))
      )
    `);
    // Sin duplicados por tipo (sin distinguir mayúsculas)
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_opciones_tipo_valor ON opciones_formulario (tipo, lower(valor))`);

    const semillas: Record<string, string[]> = {
      genero: ['Femenino', 'Masculino', 'No binario', 'Otro', 'Prefiero no responder'],
      enfoque_poblacional: [
        'Ninguno / No aplica', 'Víctima del conflicto armado', 'Persona con discapacidad', 'Indígena',
        'Afrodescendiente / Negro', 'Raizal', 'Palenquero', 'Rrom (Gitano)', 'LGBTIQ+', 'Adulto mayor',
        'Primera infancia', 'Protección ICBF', 'Migrante', 'Campesino', 'Prefiero no responder',
      ],
      tipo_discapacidad: ['Física', 'Auditiva', 'Visual', 'Sordoceguera', 'Intelectual', 'Psicosocial (mental)', 'Múltiple', 'Otra', 'Prefiero no responder'],
      parentesco: ['Madre', 'Padre', 'Abuelo(a)', 'Tío(a)', 'Hermano(a) mayor de edad', 'Tutor(a) o representante legal', 'Otro'],
      eps: [
        'Nueva EPS', 'EPS Sura', 'Savia Salud EPS', 'EPS Sanitas', 'Salud Total EPS', 'Coosalud EPS', 'Compensar EPS',
        'Famisanar EPS', 'Aliansalud EPS', 'Mutual Ser EPS', 'Asmet Salud EPS', 'Emssanar EPS', 'SOS EPS',
        'Capital Salud EPS', 'Cajacopi EPS', 'Régimen especial o de excepción (Magisterio, Fuerzas Militares, Policía, otros)',
        'No afiliado(a)', 'Prefiero no responder',
      ],
    };
    for (const [tipo, valores] of Object.entries(semillas)) {
      for (const [i, valor] of valores.entries()) {
        await queryRunner.query(
          `INSERT INTO opciones_formulario (tipo, valor, orden) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [tipo, valor, i + 1],
        );
      }
    }

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS consentimientos_datos (
        id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        -- Si el usuario se elimina, la prueba de la autorización se conserva
        usuario_id               uuid REFERENCES users(id) ON DELETE SET NULL,
        titular_documento        text NOT NULL,
        titular_nombre           text NOT NULL,
        tipo                     text NOT NULL,
        version                  text NOT NULL,
        aceptado                 boolean NOT NULL,
        otorgado_por             text NOT NULL DEFAULT 'titular',
        representante_nombre     text,
        representante_documento  text,
        representante_parentesco text,
        canal                    text NOT NULL DEFAULT 'presencial',
        contexto                 text NOT NULL DEFAULT 'registro_estudiante',
        registrado_por           uuid REFERENCES users(id) ON DELETE SET NULL,
        ip                       text,
        user_agent               text,
        aceptado_en              timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_consent_tipo    CHECK (tipo IN ('terminos', 'privacidad')),
        CONSTRAINT chk_consent_otorga  CHECK (otorgado_por IN ('titular', 'representante_legal')),
        CONSTRAINT chk_consent_canal   CHECK (canal IN ('presencial', 'web')),
        CONSTRAINT chk_consent_repr    CHECK (otorgado_por = 'titular' OR coalesce(trim(representante_nombre), '') <> '')
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_consentimientos_usuario ON consentimientos_datos (usuario_id, aceptado_en DESC)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_consentimientos_documento ON consentimientos_datos (titular_documento)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS consentimientos_datos`);
    await queryRunner.query(`DROP TABLE IF EXISTS opciones_formulario`);
  }
}

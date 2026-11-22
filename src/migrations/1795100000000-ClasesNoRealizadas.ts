import { MigrationInterface, QueryRunner } from 'typeorm';

// Clases que no se dictaron (vacaciones, festivo local, instrucción de
// coordinación u otro motivo). No cuentan como asistencia pendiente.
export class ClasesNoRealizadas1795100000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS clases_no_realizadas (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_id       uuid NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
        fecha          date NOT NULL,
        motivo         text NOT NULL,
        observacion    text,
        registrado_por uuid REFERENCES users(id) ON DELETE SET NULL,
        created_at     timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_clase_no_realizada UNIQUE (curso_id, fecha),
        CONSTRAINT chk_clase_no_realizada_motivo CHECK (motivo IN ('vacaciones', 'festivo', 'instruccion', 'otro')),
        CONSTRAINT chk_clase_no_realizada_otro CHECK (motivo <> 'otro' OR coalesce(trim(observacion), '') <> '')
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_clases_no_realizadas_fecha ON clases_no_realizadas (fecha)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS clases_no_realizadas`);
  }
}

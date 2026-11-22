// src/data-source.ts — configuración para el CLI de migraciones de TypeORM.
// La app usa app.module.ts; esto solo lo usan los scripts migration:*.
import { DataSource } from 'typeorm';

try {
  process.loadEnvFile('.env');
} catch {
  // Sin .env (CI / App Hosting): se usan las variables del entorno
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: false }, // Supabase
  entities: ['src/**/*.entity{.ts,.js}'],
  migrations: ['src/migrations/*{.ts,.js}'],
  migrationsTableName: 'typeorm_migrations',
  synchronize: false,
});

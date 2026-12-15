import { Module, Logger, OnModuleInit} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerIpGuard } from './seguridad/throttler-ip.guard';
import { DataSource } from 'typeorm';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';

import { AuthModule } from './auth/auth.module';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { ProgramasModule } from './programas/programas.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { AsignaturasModule } from './asignaturas/asignaturas.module';
import { AulasModule } from './aulas/aulas.module';
import { CursosModule } from './cursos/cursos.module';
import { InscripcionesModule } from './inscripciones/inscripciones.module';
import { AsistenciasModule } from './asistencias/asistencias.module';
import { NotasModule } from './notas/notas.module';
import { ReportesModule } from './reportes/reportes.module';
import { MigrationModule } from './migration/migration.module';
import { NivelesModule } from './niveles/niveles.module';
import { OfertasModule } from './ofertas/ofertas.module';
import { DatosPersonalesModule } from './datos-personales/datos-personales.module';

@Module({
  imports: [AuthModule,
    // Límite general por IP: 300 peticiones por minuto (holgado para una oficina
    // que comparte IP; el login tiene su propio límite, más estricto)
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }] }),
    ConfigModule.forRoot(
      {
        isGlobal: true,
      }
    ),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME'),
        // Cargará automáticamente archivos .entity.ts o .entity.js
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        // Sincroniza las tablas con tus entidades (Desactivar en prod)
        synchronize: false, 
        ssl: {
          rejectUnauthorized: false, // Requerido para conexiones seguras con Supabase
        },
      }),
    }),
    ProgramasModule,
   
    UsuariosModule,
    AsignaturasModule,
    AulasModule,
    CursosModule,
    InscripcionesModule,
    AsistenciasModule,
    NotasModule,
    ReportesModule,
    MigrationModule,
    NivelesModule,
    OfertasModule,
    DatosPersonalesModule,
  ],
  controllers: [],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerIpGuard }],
})
export class AppModule implements OnModuleInit {
  private readonly logger = new Logger('Database');

  constructor(private dataSource: DataSource) {}

  onModuleInit() {
    const options = this.dataSource.options as PostgresConnectionOptions;

    if (this.dataSource.isInitialized) {
      this.logger.log('✅ Conexión exitosa a la base de datos de Supabase');
      this.logger.log(`Host: ${options.host}`);
      this.logger.log(`Base de datos: ${options.database}`);
    } else {
      this.logger.error('❌ No se pudo establecer la conexión');
    }
  }
  
}

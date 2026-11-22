import { Module } from '@nestjs/common';
import { AsistenciasService } from './asistencias.service';
import { SeguimientoAsistenciaService } from './seguimiento-asistencia.service';
import { ClasesNoRealizadasService } from './clases-no-realizadas.service';
import { ClaseNoRealizada } from './entities/clase-no-realizada.entity';
import { AsistenciasController } from './asistencias.controller';
import { TypeOrmModule } from '@nestjs/typeorm/dist/typeorm.module';
import { Asistencia } from './entities/asistencia.entity';
import { CursosModule } from 'src/cursos/cursos.module';
import { InscripcionesModule } from 'src/inscripciones/inscripciones.module';
import { Inscripcion } from 'src/inscripciones/entities/inscripcione.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Asistencia, Inscripcion, ClaseNoRealizada]),
CursosModule],
  controllers: [AsistenciasController],
  providers: [AsistenciasService, SeguimientoAsistenciaService, ClasesNoRealizadasService],
  exports: [AsistenciasService],
})
export class AsistenciasModule {}

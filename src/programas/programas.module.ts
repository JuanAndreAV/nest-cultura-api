import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProgramasService } from './programas.service';
import { ProgramasController } from './programas.controller';
import { Periodo } from './entities/periodo.entity';
import { Programa } from './entities/programa.entity';
import { AreaArtistica } from './entities/area-artistica.entity';
import { Modalidad } from './entities/modalidad.entity';
import { CatalogosAcademicosService } from './catalogos-academicos.service';

@Module({
  imports: [TypeOrmModule.forFeature([Programa, Periodo, AreaArtistica, Modalidad])],
  controllers: [ProgramasController],
  providers: [ProgramasService, CatalogosAcademicosService],
  exports: [ProgramasService, CatalogosAcademicosService],
})
export class ProgramasModule {}

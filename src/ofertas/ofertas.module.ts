import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OfertaCurso } from './entities/oferta-curso.entity';
import { OfertasController } from './ofertas.controller';
import { OfertasService } from './ofertas.service';
import { OfertaExcelService } from './oferta-excel.service';

@Module({
  imports: [TypeOrmModule.forFeature([OfertaCurso])],
  controllers: [OfertasController],
  providers: [OfertasService, OfertaExcelService],
})
export class OfertasModule {}

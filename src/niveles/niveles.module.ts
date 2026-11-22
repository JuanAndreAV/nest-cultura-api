import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Nivel } from './entities/nivel.entity';
import { Curso } from '../cursos/entities/curso.entity';
import { NivelesService } from './niveles.service';
import { NivelesController } from './niveles.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Nivel, Curso])],
  controllers: [NivelesController],
  providers: [NivelesService],
  exports: [NivelesService],
})
export class NivelesModule {}

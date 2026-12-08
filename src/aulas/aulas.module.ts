import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AulasService } from './aulas.service';
import { AulasController } from './aulas.controller';
import { Aula } from './entities/aula.entity';
import { OcupacionAulasService } from './ocupacion-aulas.service';
import { OcupacionAulasController } from './ocupacion-aulas.controller';


@Module({
  imports: [TypeOrmModule.forFeature([Aula])],
  controllers: [AulasController, OcupacionAulasController],
  providers: [AulasService, OcupacionAulasService],
  exports: [AulasService],
})
export class AulasModule {}

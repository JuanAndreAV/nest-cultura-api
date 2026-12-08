import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpcionFormulario } from './entities/opcion-formulario.entity';
import { ConsentimientoDatos } from './entities/consentimiento-datos.entity';
import { DatosPersonalesService } from './datos-personales.service';
import { DatosPersonalesController } from './datos-personales.controller';

@Module({
  imports: [TypeOrmModule.forFeature([OpcionFormulario, ConsentimientoDatos])],
  controllers: [DatosPersonalesController],
  providers: [DatosPersonalesService],
  exports: [DatosPersonalesService],
})
export class DatosPersonalesModule {}

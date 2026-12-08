import { Controller, Get, Query } from '@nestjs/common';
import { OcupacionAulasService } from './ocupacion-aulas.service';

// Público (sin sesión): panel de ocupación de aulas en el sitio
@Controller('publico/aulas')
export class OcupacionAulasController {
  constructor(private readonly ocupacion: OcupacionAulasService) {}

  @Get()
  delDia(@Query('fecha') fecha?: string) {
    return this.ocupacion.delDia(fecha);
  }
}

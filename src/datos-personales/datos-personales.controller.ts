import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { DatosPersonalesService } from './datos-personales.service';
import { CreateOpcionDto, UpdateOpcionDto } from './dto/datos-personales.dto';
import type { TipoOpcion } from './entities/opcion-formulario.entity';

@Controller('datos-personales')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DatosPersonalesController {
  constructor(private readonly servicio: DatosPersonalesService) {}

  // Listas activas para el formulario (agrupadas por tipo)
  @Get('opciones')
  @Roles('admin', 'docente')
  opciones() {
    return this.servicio.opcionesActivas();
  }

  @Get('opciones/todas')
  @Roles('admin')
  todas(@Query('tipo') tipo?: TipoOpcion) {
    return this.servicio.listarTodas(tipo);
  }

  @Post('opciones')
  @Roles('admin')
  crear(@Body() dto: CreateOpcionDto) {
    return this.servicio.crearOpcion(dto);
  }

  @Patch('opciones/:id')
  @Roles('admin')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOpcionDto) {
    return this.servicio.actualizarOpcion(id, dto);
  }

  @Delete('opciones/:id')
  @Roles('admin')
  eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.eliminarOpcion(id);
  }

  // Prueba de las autorizaciones otorgadas por un usuario
  @Get('consentimientos/:usuarioId')
  @Roles('admin')
  consentimientos(@Param('usuarioId', ParseUUIDPipe) usuarioId: string) {
    return this.servicio.historialConsentimientos(usuarioId);
  }
}

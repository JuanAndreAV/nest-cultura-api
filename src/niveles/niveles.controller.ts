import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { NivelesService } from './niveles.service';
import { CreateNivelDto, GenerarNivelesDto, UpdateNivelDto } from './dto/nivel.dto';

@Controller('niveles')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NivelesController {
  constructor(private readonly nivelesService: NivelesService) {}

  @Get()
  @Roles('admin', 'docente')
  listar(@Query('asignaturaId') asignaturaId?: string) {
    return this.nivelesService.listar(asignaturaId);
  }

  @Post()
  @Roles('admin')
  crear(@Body() dto: CreateNivelDto) {
    return this.nivelesService.crear(dto);
  }

  @Post('generar')
  @Roles('admin')
  generar(@Body() dto: GenerarNivelesDto) {
    return this.nivelesService.generar(dto);
  }

  @Patch(':id')
  @Roles('admin')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNivelDto) {
    return this.nivelesService.actualizar(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return this.nivelesService.eliminar(id);
  }
}

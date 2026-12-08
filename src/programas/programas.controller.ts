import {
  Controller, Get, Post, Put, Patch, Delete,
  Param, Body, UseGuards, ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ProgramasService } from './programas.service';
import { CreateProgramaDto } from './dto/create-programa.dto';
import { CreatePeriodoDto } from './dto/create-periodo.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CatalogosAcademicosService } from './catalogos-academicos.service';
import { CreateAreaArtisticaDto, CreateModalidadDto, UpdateAreaArtisticaDto, UpdateModalidadDto } from './dto/catalogos.dto';

@Controller('programas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProgramasController {
  constructor(
    private readonly programasService: ProgramasService,
    private readonly catalogos: CatalogosAcademicosService,
  ) {}

  // ----------------------------------------------------------------
  // RUTAS ESPECÍFICAS / ESTáticas (Primero)
  // ----------------------------------------------------------------

  // ── Áreas artísticas (configurables) ──
  @Get('areas')
  listarAreas(@Query('todas') todas?: string) {
    return this.catalogos.listarAreas(todas === 'true');
  }

  @Post('areas')
  @Roles('admin')
  crearArea(@Body() dto: CreateAreaArtisticaDto) {
    return this.catalogos.crearArea(dto);
  }

  @Patch('areas/:id')
  @Roles('admin')
  actualizarArea(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAreaArtisticaDto) {
    return this.catalogos.actualizarArea(id, dto);
  }

  @Delete('areas/:id')
  @Roles('admin')
  eliminarArea(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogos.eliminarArea(id);
  }

  // ── Modalidades de formación (configurables) ──
  @Get('modalidades')
  listarModalidades(@Query('todas') todas?: string) {
    return this.catalogos.listarModalidades(todas === 'true');
  }

  @Post('modalidades')
  @Roles('admin')
  crearModalidad(@Body() dto: CreateModalidadDto) {
    return this.catalogos.crearModalidad(dto);
  }

  @Patch('modalidades/:id')
  @Roles('admin')
  actualizarModalidad(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateModalidadDto) {
    return this.catalogos.actualizarModalidad(id, dto);
  }

  @Delete('modalidades/:id')
  @Roles('admin')
  eliminarModalidad(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogos.eliminarModalidad(id);
  }

  @Get('periodos')
  listarPeriodos() {
    return this.programasService.listarPeriodos();
  }

  @Get('periodos/activo')
  periodoActivo() {
    return this.programasService.periodoActivo();
  }

  @Get()
  listar(@Query('area') area?: string) {
    return this.programasService.listarProgramas(area);
  }

  // ----------------------------------------------------------------
  // PERIODOS - ACCIONES DE ESCRITURA
  // ----------------------------------------------------------------

  @Post('periodos')
  @Roles('admin')
  crearPeriodo(@Body() dto: CreatePeriodoDto) {
    return this.programasService.crearPeriodo(dto);
  }

  @Put('periodos/:id')
  @Roles('admin')
  actualizarPeriodo(
    @Param('id') id: string,
    @Body() dto: Partial<CreatePeriodoDto>,
  ) {
    return this.programasService.actualizarPeriodo(id, dto);
  }

  @Delete('periodos/:id')
  @Roles('admin')
  desactivarPeriodo(@Param('id') id: string) {
    return this.programasService.desactivarPeriodo(id);
  }

  // ----------------------------------------------------------------
  // PROGRAMAS - ACCIONES DE ESCRITURA Y DINÁMICAS (Al final)
  // ----------------------------------------------------------------

  @Post()
  @Roles('admin')
  crear(@Body() dto: CreateProgramaDto) {
    return this.programasService.crearPrograma(dto);
  }

  @Get(':id')
  ver(@Param('id') id: string) {
    return this.programasService.verPrograma(id);
  }

  @Put(':id')
  @Roles('admin')
  actualizar(@Param('id') id: string, @Body() dto: Partial<CreateProgramaDto>) {
    return this.programasService.actualizarPrograma(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  desactivar(@Param('id') id: string) {
    return this.programasService.desactivarPrograma(id);
  }
}
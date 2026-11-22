import {
  Controller, Get, Post, Delete, Param,
  Body, Query, UseGuards, BadRequestException,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AsistenciasService } from './asistencias.service';
import { SeguimientoAsistenciaService } from './seguimiento-asistencia.service';
import { ClasesNoRealizadasService } from './clases-no-realizadas.service';
import { MarcarClaseNoRealizadaDto, RegistrarRecesoDto } from './dto/clase-no-realizada.dto';
import { CreateAsistenciaDto, RegistroMasivoDto } from './dto/create-asistencia.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('asistencias')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AsistenciasController {
  constructor(
    private readonly asistenciasService: AsistenciasService,
    private readonly seguimientoService: SeguimientoAsistenciaService,
    private readonly noRealizadasService: ClasesNoRealizadasService,
  ) {}

  // ── Clases no realizadas ──
  @Get('curso/:cursoId/no-realizadas')
  @Roles('admin', 'docente')
  noRealizadas(@Param('cursoId', ParseUUIDPipe) cursoId: string, @CurrentUser() user: any) {
    return this.noRealizadasService.listar(cursoId, user);
  }

  @Post('curso/:cursoId/no-realizadas')
  @Roles('admin', 'docente')
  marcarNoRealizada(
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Body() dto: MarcarClaseNoRealizadaDto,
    @CurrentUser() user: any,
  ) {
    return this.noRealizadasService.marcar(cursoId, dto, user);
  }

  @Delete('no-realizadas/:id')
  @Roles('admin', 'docente')
  quitarNoRealizada(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.noRealizadasService.quitar(id, user);
  }

  // Vacaciones / receso para todos los cursos del periodo
  @Post('receso')
  @Roles('admin')
  receso(@Body() dto: RegistrarRecesoDto, @CurrentUser() user: any) {
    return this.noRealizadasService.registrarReceso(dto, user);
  }

  // Clases dictadas sin asistencia tomada, por curso y docente (administración)
  @Get('seguimiento')
  @Roles('admin')
  seguimiento(
    @Query('periodoId') periodoId?: string,
    @Query('docenteId') docenteId?: string,
  ) {
    return this.seguimientoService.calcular({ periodoId, docenteId });
  }

  // Las clases del propio docente que aún no tienen asistencia
  @Get('mis-pendientes')
  @Roles('docente')
  misPendientes(@CurrentUser() user: any) {
    return this.seguimientoService.calcular({ docenteId: user.id });
  }

  @Post()
  @Roles('admin', 'docente')
  registrar(@Body() dto: CreateAsistenciaDto, @CurrentUser() user: any) {
    return this.asistenciasService.registrar(dto, user);
  }

  @Post('masivo')
  @Roles('admin', 'docente')
  registrarMasivo(@Body() dto: RegistroMasivoDto, @CurrentUser() user: any) {
    return this.asistenciasService.registrarMasivo(dto, user);
  }

  // Historial de un estudiante — el propio estudiante, su docente, o admin
  @Get('inscripcion/:inscripcionId')
listarPorInscripcion(
  @Param('inscripcionId') inscripcionId: string,
  @CurrentUser() user: any,
) {
  return this.asistenciasService.listarPorInscripcion(inscripcionId, user);
}


  @Get('curso/:cursoId/fecha')
  @Roles('admin', 'docente')
  listarPorFecha(
    @Param('cursoId') cursoId: string,
    @Query('fecha') fecha: string,
    @CurrentUser() user: any,
  ) {
    if (!fecha) throw new BadRequestException('Debes indicar una fecha. Ej: ?fecha=2026-03-15');
    return this.asistenciasService.listarPorCursoYFecha(cursoId, fecha, user);
  }

  @Get('curso/:cursoId/resumen')
  @Roles('admin', 'docente')
  resumen(@Param('cursoId') cursoId: string, @CurrentUser() user: any) {
    return this.asistenciasService.resumenPorCurso(cursoId, user);
  }

  @Get('curso/:cursoId/historial')
  @Roles('admin', 'docente')
  historial(@Param('cursoId', ParseUUIDPipe) cursoId: string, @CurrentUser() user: any) {
    return this.asistenciasService.historialCurso(cursoId, user);
  }

  @Get('curso/:cursoId/fechas')
  @Roles('admin', 'docente')
  fechas(@Param('cursoId') cursoId: string, @CurrentUser() user: any) {
    return this.asistenciasService.fechasRegistradas(cursoId, user);
  }
 
@Get('inscripcion/:inscripcionId/resumen')
resumenPorInscripcion(
  @Param('inscripcionId') inscripcionId: string,
  @CurrentUser() user: any,
) {
  return this.asistenciasService.resumenPorInscripcion(inscripcionId, user);
}
@Get('curso/:cursoId/lista')
@Roles('admin', 'docente')
lista(
  @Param('cursoId', ParseUUIDPipe) cursoId: string,
  @Query('fecha') fecha: string,
  @CurrentUser() user: any,
) {
  return this.asistenciasService.listaParaAsistencia(cursoId, fecha, user);
}
}
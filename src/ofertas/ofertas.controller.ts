import {
  BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query,
  Res, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OfertasService } from './ofertas.service';
import {
  ActualizarOfertaDto, AprobarOfertaDto, EnviarOfertaDto, FiltroOfertasDto, RevisionOfertaDto,
} from './dto/oferta.dto';

const MAX_BYTES = 2 * 1024 * 1024;

@Controller('ofertas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OfertasController {
  constructor(private readonly ofertasService: OfertasService) {}

  // ── Docente ───────────────────────────────────────────────────
  @Get('plantilla')
  @Roles('docente', 'admin')
  async plantilla(@Res() res: Response) {
    const buffer = await this.ofertasService.plantilla();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="plantilla-oferta-cursos.xlsx"',
    });
    res.send(buffer);
  }

  // Lee el Excel y devuelve los cursos con sus errores, sin guardar nada
  @Post('previsualizar')
  @Roles('docente', 'admin')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_BYTES } }))
  previsualizar(@UploadedFile() archivo: Express.Multer.File) {
    if (!archivo) throw new BadRequestException('Adjunta el archivo Excel.');
    if (!/\.xlsx$/i.test(archivo.originalname)) {
      throw new BadRequestException('El archivo debe ser .xlsx (descarga la plantilla).');
    }
    return this.ofertasService.previsualizar(archivo.buffer);
  }

  @Post()
  @Roles('docente')
  enviar(@Body() dto: EnviarOfertaDto, @CurrentUser() user: any) {
    return this.ofertasService.enviar(dto, user.id);
  }

  @Get('mias')
  @Roles('docente')
  misOfertas(@CurrentUser() user: any, @Query('periodoId') periodoId?: string) {
    return this.ofertasService.misOfertas(user.id, periodoId);
  }

  @Patch(':id')
  @Roles('docente', 'admin')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarOfertaDto, @CurrentUser() user: any) {
    return this.ofertasService.actualizarPropia(id, dto, user);
  }

  @Delete(':id')
  @Roles('docente', 'admin')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.ofertasService.eliminarPropia(id, user);
  }

  // ── Administración ────────────────────────────────────────────
  @Get()
  @Roles('admin')
  listar(@Query() filtros: FiltroOfertasDto) {
    return this.ofertasService.listar(filtros);
  }

  @Post(':id/aprobar')
  @Roles('admin')
  aprobar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AprobarOfertaDto, @CurrentUser() user: any) {
    return this.ofertasService.aprobar(id, dto, user);
  }

  @Post(':id/rechazar')
  @Roles('admin')
  rechazar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevisionOfertaDto, @CurrentUser() user: any) {
    return this.ofertasService.rechazar(id, dto, user);
  }

  @Post(':id/devolver')
  @Roles('admin')
  devolver(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevisionOfertaDto, @CurrentUser() user: any) {
    return this.ofertasService.devolver(id, dto, user);
  }
}

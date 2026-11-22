import {
  IsUUID, IsBoolean, IsDateString,
  IsOptional, IsString, IsArray, ValidateNested, IsEnum, ValidateIf, MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { EstadoAsistencia } from '../entities/asistencia.entity';

export class CreateAsistenciaDto {
  @IsUUID()
  inscripcionId: string;

  @IsDateString()
  fecha: string;

  // Se puede enviar "estado" (recomendado) o solo "asistio" (compatibilidad)
  @ValidateIf((o) => o.estado === undefined)
  @IsBoolean()
  asistio?: boolean;

  @IsEnum(EstadoAsistencia)
  @IsOptional()
  estado?: EstadoAsistencia;

  @IsString()
  @MaxLength(300)
  @IsOptional()
  observacion?: string;
}

// Para registrar asistencia de todo un curso en una fecha
export class RegistroMasivoDto {
  @IsUUID()
  cursoId: string;

  @IsDateString()
  fecha: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AsistenciaItemDto)
  asistencias: AsistenciaItemDto[];
}

export class AsistenciaItemDto {
  @IsUUID()
  inscripcionId: string;

  // Se puede enviar "estado" (recomendado) o solo "asistio" (compatibilidad)
  @ValidateIf((o) => o.estado === undefined)
  @IsBoolean()
  asistio?: boolean;

  @IsEnum(EstadoAsistencia)
  @IsOptional()
  estado?: EstadoAsistencia;

  @IsString()
  @MaxLength(300)
  @IsOptional()
  observacion?: string;
}
import { PartialType, OmitType } from '@nestjs/mapped-types';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CreateNivelDto {
  @IsUUID()
  asignaturaId: string;

  @IsInt() @Min(1) @Max(50)
  orden: number;

  @IsString() @IsNotEmpty() @MaxLength(100)
  nombre: string;

  @IsString() @IsOptional() @MaxLength(500)
  descripcion?: string;

  @IsBoolean() @IsOptional()
  activo?: boolean;
}

export class UpdateNivelDto extends PartialType(OmitType(CreateNivelDto, ['asignaturaId'] as const)) {}

// Crea de una vez los niveles 1..cantidad que aún no existan
export class GenerarNivelesDto {
  @IsUUID()
  asignaturaId: string;

  @IsInt() @Min(1) @Max(20)
  cantidad: number;
}

import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsHexColor, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateAreaArtisticaDto {
  @IsString() @IsNotEmpty({ message: 'El nombre es obligatorio' }) @MaxLength(80)
  nombre: string;

  @IsString() @IsOptional() @MaxLength(500)
  descripcion?: string;

  @IsHexColor() @IsOptional()
  colorHex?: string;

  @IsInt() @Min(0) @IsOptional()
  orden?: number;

  @IsBoolean() @IsOptional()
  activo?: boolean;
}

export class UpdateAreaArtisticaDto extends PartialType(CreateAreaArtisticaDto) {}

export class CreateModalidadDto {
  @IsString() @IsNotEmpty({ message: 'El nombre es obligatorio' }) @MaxLength(80)
  nombre: string;

  @IsString() @IsOptional() @MaxLength(500)
  descripcion?: string;

  @IsBoolean() @IsOptional()
  manejaNiveles?: boolean;

  @IsBoolean() @IsOptional()
  porDefecto?: boolean;

  @IsHexColor() @IsOptional()
  colorHex?: string;

  @IsInt() @Min(0) @IsOptional()
  orden?: number;

  @IsBoolean() @IsOptional()
  activo?: boolean;
}

export class UpdateModalidadDto extends PartialType(CreateModalidadDto) {}

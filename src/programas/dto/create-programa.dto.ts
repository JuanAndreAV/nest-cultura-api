import { IsString, IsOptional, IsHexColor, IsUUID, IsNotEmpty } from 'class-validator';

export class CreateProgramaDto {
  @IsString()
  @IsNotEmpty()
  nombre: string;

  @IsUUID('all', { message: 'Selecciona un área artística válida' })
  areaId: string;

  @IsString()
  @IsOptional()
  descripcion?: string;

  @IsHexColor()
  @IsOptional()
  colorHex?: string;
}

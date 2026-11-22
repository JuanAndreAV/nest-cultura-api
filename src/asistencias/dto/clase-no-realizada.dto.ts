import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { MotivoClaseNoRealizada } from '../entities/clase-no-realizada.entity';

export class MarcarClaseNoRealizadaDto {
  @IsDateString()
  fecha: string;

  @IsEnum(MotivoClaseNoRealizada, { message: 'Motivo no válido' })
  motivo: MotivoClaseNoRealizada;

  @ValidateIf((o) => o.motivo === MotivoClaseNoRealizada.OTRO || o.observacion !== undefined)
  @IsString() @IsNotEmpty({ message: 'Describe el motivo' }) @MaxLength(500)
  observacion?: string;
}

// Receso para todos los cursos del periodo (ej.: vacaciones de mitad de año)
export class RegistrarRecesoDto {
  @IsUUID()
  periodoId: string;

  @IsDateString()
  desde: string;

  @IsDateString()
  hasta: string;

  @IsEnum(MotivoClaseNoRealizada, { message: 'Motivo no válido' })
  motivo: MotivoClaseNoRealizada;

  @IsString() @IsOptional() @MaxLength(500)
  observacion?: string;
}

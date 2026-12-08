import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional,
  IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { DiaSemana } from '../../cursos/entities/horario.entity';
import { EstadoOferta } from '../entities/oferta-curso.entity';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export class HorarioOfertaDto {
  @IsEnum(DiaSemana, { message: 'Día no válido' })
  diaSemana: DiaSemana;

  @Matches(HORA, { message: 'Hora de inicio no válida (HH:MM)' })
  horaInicio: string;

  @Matches(HORA, { message: 'Hora de fin no válida (HH:MM)' })
  horaFin: string;
}

export class OfertaItemDto {
  @IsIn(['nuevo', 'antiguo'], { message: 'El tipo debe ser Nuevo o Antiguo' })
  tipoEstudiante: 'nuevo' | 'antiguo';

  @IsUUID('all', { message: 'Selecciona la modalidad' })
  modalidadId: string;

  // Obligatorio solo si la modalidad maneja niveles (se valida en el servicio)
  @IsInt() @Min(1) @Max(50) @IsOptional()
  nivelNumero?: number | null;

  @IsString() @IsNotEmpty() @MaxLength(150)
  nombre: string;

  @IsString() @IsOptional() @MaxLength(1000)
  descripcion?: string | null;

  @IsString() @IsOptional() @MaxLength(100)
  areaSugerida?: string | null;

  @IsString() @IsOptional() @MaxLength(150)
  asignaturaSugerida?: string | null;

  @IsInt() @Min(0) @Max(120) @IsOptional()
  edadMin?: number | null;

  @IsInt() @Min(0) @Max(120) @IsOptional()
  edadMax?: number | null;

  @IsInt() @Min(1) @Max(500)
  capacidadMax: number;

  @IsNumber() @Min(0) @Max(60) @IsOptional()
  intensidadHoraria?: number | null;

  @IsArray() @ArrayMinSize(1, { message: 'Cada curso debe tener al menos un horario' })
  @ArrayMaxSize(2, { message: 'Un curso se dicta una o dos veces por semana' })
  @ValidateNested({ each: true }) @Type(() => HorarioOfertaDto)
  horarios: HorarioOfertaDto[];

  @IsString() @IsOptional() @MaxLength(1000)
  observaciones?: string | null;
}

export class EnviarOfertaDto {
  @IsUUID()
  periodoId: string;

  @IsString() @IsOptional() @MaxLength(255)
  archivoNombre?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => OfertaItemDto)
  cursos: OfertaItemDto[];
}

export class ActualizarOfertaDto extends PartialType(OfertaItemDto) {}

export class AprobarOfertaDto {
  @IsUUID()
  asignaturaId: string;

  @IsUUID()
  aulaId: string;

  // Si no se envía, se usa el nivel de la asignatura con orden = nivel del Excel
  @IsUUID() @IsOptional()
  nivelId?: string | null;

  // El horario del docente es tentativo: coordinación puede confirmarlo o cambiarlo
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(2, { message: 'Un curso se dicta una o dos veces por semana' })
  @ValidateNested({ each: true }) @Type(() => HorarioOfertaDto) @IsOptional()
  horarios?: HorarioOfertaDto[];
}

export class RevisionOfertaDto {
  @IsString() @IsNotEmpty({ message: 'Indica el motivo para el docente' }) @MaxLength(1000)
  observacion: string;
}

export class FiltroOfertasDto {
  @IsUUID() @IsOptional()
  periodoId?: string;

  @IsEnum(EstadoOferta) @IsOptional()
  estado?: EstadoOferta;

  @IsUUID() @IsOptional()
  docenteId?: string;

  @IsUUID() @IsOptional()
  modalidadId?: string;
}

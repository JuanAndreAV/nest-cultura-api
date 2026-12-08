import {
  IsString, IsOptional, IsUUID, IsInt,
  IsNumber, IsBoolean, Min, Max, IsArray, ValidateNested, IsEnum, IsIn, ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DiaSemana } from '../entities/horario.entity';

/** Un curso se dicta una o dos veces por semana */
export const MAX_HORARIOS_SEMANA = 2;

export class CreateHorarioDto {
  @IsEnum(DiaSemana)
  diaSemana: DiaSemana;

  @IsString()
  horaInicio: string; // formato HH:MM

  @IsString()
  horaFin: string;

  @IsUUID()
  @IsOptional()
  aulaId?: string;
}

export class CreateCursoDto {
  @IsUUID()
  asignaturaId: string;

  @IsUUID()
  periodoId: string;

  @IsUUID()
  @IsOptional()
  docenteId?: string ;

  @IsString()
  nombre: string;

  @IsString()
  @IsOptional()
  descripcion?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  capacidadMax?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  edadMin?: number;

  @IsInt()
  @Max(120)
  @IsOptional()
  edadMax?: number;

  @IsNumber()
  @IsOptional()
  intensidadHoraria?: number;

  @IsInt({ message: 'El % de asistencia mínima debe ser un número entero.' })
  @Min(0)
  @Max(100)
  @IsOptional()
  porcentajeAsistenciaMin?: number;

  @IsNumber()
  @IsOptional()
  notaAprobatoria?: number;

  @IsBoolean()
  @IsOptional()
  requiereNivelPrevio?: boolean;

  @IsUUID()
  @IsOptional()
  cursoPrerequisitoId?: string;

  // Si no se envía, se usa la modalidad predeterminada (Formación continua)
  @IsUUID()
  @IsOptional()
  modalidadId?: string;

  @IsUUID()
  @IsOptional()
  nivelId?: string | null;

  @IsIn(['nuevo', 'antiguo'])
  @IsOptional()
  tipoEstudiante?: 'nuevo' | 'antiguo' | null;

  // Horarios opcionales al crear el curso
  @IsArray()
  @ArrayMaxSize(MAX_HORARIOS_SEMANA, { message: `Un curso se dicta máximo ${MAX_HORARIOS_SEMANA} veces por semana.` })
  @ValidateNested({ each: true })
  @Type(() => CreateHorarioDto)
  @IsOptional()
  horarios?: CreateHorarioDto[];
}
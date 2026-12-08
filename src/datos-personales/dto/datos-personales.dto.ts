import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  Equals, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateIf,
} from 'class-validator';
import { TIPOS_OPCION } from '../entities/opcion-formulario.entity';
import type { TipoOpcion } from '../entities/opcion-formulario.entity';

const recortar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

// Aceptación de términos y política de privacidad que acompaña el registro
export class ConsentimientoDto {
  @Equals(true, { message: 'Debe aceptar los términos y condiciones.' })
  aceptaTerminos: boolean;

  @Equals(true, { message: 'Debe aceptar la política de privacidad y tratamiento de datos.' })
  aceptaPrivacidad: boolean;

  @IsString() @IsNotEmpty() @MaxLength(20)
  version: string;

  // Menores de edad: autoriza su representante legal (Ley 1581, art. 7)
  @IsIn(['titular', 'representante_legal'])
  otorgadoPor: 'titular' | 'representante_legal';

  @ValidateIf((o) => o.otorgadoPor === 'representante_legal')
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Indica el nombre del representante legal.' }) @MaxLength(150)
  representanteNombre?: string;

  @Transform(recortar) @IsString() @IsOptional() @MaxLength(30)
  representanteDocumento?: string;

  @Transform(recortar) @IsString() @IsOptional() @MaxLength(60)
  representanteParentesco?: string;

  @IsIn(['presencial', 'web']) @IsOptional()
  canal?: 'presencial' | 'web';
}

export class CreateOpcionDto {
  @IsIn(TIPOS_OPCION as unknown as string[], { message: 'Tipo de lista no válido' })
  tipo: TipoOpcion;

  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'El valor es obligatorio' }) @MaxLength(150)
  valor: string;

  @IsInt() @Min(0) @IsOptional()
  orden?: number;

  @IsBoolean() @IsOptional()
  activo?: boolean;
}

export class UpdateOpcionDto extends PartialType(CreateOpcionDto) {}

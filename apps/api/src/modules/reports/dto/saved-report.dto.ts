import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Reports that can be saved (same keys the Reports Center and the export endpoint use). */
export const SAVEABLE_KINDS = ['sales-trend', 'payments-trend', 'sales-by-representative', 'sales-by-creator', 'sales-by-customer'] as const;
export const SAVED_PRESETS = ['today', 'yesterday', 'week', 'month', 'prevMonth', 'year', 'prevYear', 'custom'] as const;

export class CreateSavedReportDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @MinLength(1) @MaxLength(100)
  name!: string;

  @IsIn(SAVEABLE_KINDS as unknown as string[])
  kind!: (typeof SAVEABLE_KINDS)[number];

  /** preset, group, compare, from, to; anything else is dropped by the service. */
  @IsObject()
  params!: Record<string, unknown>;

  @IsOptional() @IsBoolean()
  isShared?: boolean;
}

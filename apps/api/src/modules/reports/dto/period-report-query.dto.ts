import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

export const PERIOD_GROUPS = ['day', 'week', 'month', 'year'] as const;
export type PeriodGroup = (typeof PERIOD_GROUPS)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PeriodReportQueryDto {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;

  @IsOptional() @IsIn(PERIOD_GROUPS as unknown as string[])
  group?: PeriodGroup;

  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() representativeId?: string;
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @IsUUID() createdById?: string;
}

export class PaymentsReportQueryDto {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;

  @IsOptional() @IsIn(PERIOD_GROUPS as unknown as string[])
  group?: PeriodGroup;

  @IsOptional() @IsIn(['RECEIPT', 'PAYMENT']) type?: 'RECEIPT' | 'PAYMENT';
  @IsOptional() @IsUUID() financialAccountId?: string;
  @IsOptional() @IsUUID() partyId?: string;
  @IsOptional() @IsUUID() representativeId?: string;
  @IsOptional() @IsUUID() createdById?: string;
}

export const SALES_DIMENSIONS = ['representative', 'creator', 'customer'] as const;
export type SalesDimension = (typeof SALES_DIMENSIONS)[number];

export class SalesByDimensionQueryDto {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;

  @IsIn(SALES_DIMENSIONS as unknown as string[])
  dimension!: SalesDimension;

  @IsOptional() @IsUUID() warehouseId?: string;
}

export class ComparisonQueryDto {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;

  @IsIn(['previous', 'lastYear']) compare!: 'previous' | 'lastYear';
}

export class KpiQueryDto {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;
}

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

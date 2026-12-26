import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength,
  ValidateNested,
} from 'class-validator';

const QTY = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,4})?$/; // strictly positive
const COST = /^\d{1,12}(\.\d{1,4})?$/;
const AMOUNT = /^(?!0+(\.0+)?$)\d{1,14}(\.\d{1,2})?$/;
const PERCENT = /^\d{1,2}(\.\d{1,2})?$/; // 0 to 99.99

export class BomLineDto {
  @IsUUID()
  productId!: string;

  /** In the material's base unit, for the recipe's whole output. */
  @Matches(QTY, { message: 'quantity must be a positive number with up to 4 decimals' })
  quantity!: string;

  /** Countable pieces: the required quantity is rounded up. */
  @IsOptional() @IsBoolean()
  wholeUnits?: boolean;
}

export class SaveBomDto {
  @IsString() @MinLength(1) @MaxLength(200)
  name!: string;

  @IsUUID()
  productId!: string;

  @Matches(QTY, { message: 'outputQty must be a positive number with up to 4 decimals' })
  outputQty!: string;

  @IsOptional() @Matches(PERCENT, { message: 'wastePercent must be between 0 and 99.99' })
  wastePercent?: string;

  @IsOptional() @Matches(COST)
  labourPerUnit?: string;

  @IsOptional() @Matches(COST)
  overheadPerUnit?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsOptional() @IsString() @MaxLength(500)
  note?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => BomLineDto)
  lines!: BomLineDto[];
}

export class CreateProductionOrderDto {
  @IsUUID()
  bomId!: string;

  @Matches(QTY, { message: 'plannedQty must be a positive number with up to 4 decimals' })
  plannedQty!: string;

  @IsUUID()
  materialWarehouseId!: string;

  @IsUUID()
  outputWarehouseId!: string;

  @IsISO8601({ strict: true })
  orderDate!: string;

  @IsOptional() @IsString() @MaxLength(500)
  note?: string;

  @IsOptional() @IsString() @MinLength(8) @MaxLength(100)
  idempotencyKey?: string;
}

export class IssueLineDto {
  @IsUUID()
  productId!: string;

  @Matches(QTY, { message: 'quantity must be a positive number with up to 4 decimals' })
  quantity!: string;
}

export class IssueMaterialsDto {
  @IsISO8601({ strict: true })
  date!: string;

  /** Quantities actually taken, when they differ from the required ones. */
  @IsOptional() @IsArray() @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => IssueLineDto)
  lines?: IssueLineDto[];
}

export class AddProductionCostDto {
  @IsIn(['LABOUR', 'OVERHEAD'])
  kind!: 'LABOUR' | 'OVERHEAD';

  @Matches(AMOUNT, { message: 'amount must be positive with up to 2 decimals' })
  amount!: string;

  @IsISO8601({ strict: true })
  date!: string;

  @IsOptional() @IsString() @MaxLength(300)
  note?: string;

  @IsOptional() @IsString() @MinLength(8) @MaxLength(100)
  idempotencyKey?: string;
}

export class CompleteProductionDto {
  @Matches(QTY, { message: 'goodQty must be a positive number with up to 4 decimals' })
  goodQty!: string;

  @IsISO8601({ strict: true })
  date!: string;

  @IsOptional() @IsString() @MaxLength(60)
  batchNo?: string;

  @IsOptional() @IsISO8601({ strict: true })
  expiryDate?: string;
}

export class CancelProductionDto {
  @IsString() @MinLength(3) @MaxLength(300)
  reason!: string;
}

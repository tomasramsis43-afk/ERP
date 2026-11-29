import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

const QTY = /^(?!0+(\\.0+)?$)\\d{1,14}(\\.\\d{1,4})?$/;
const COST = /^\\d{1,14}(\\.\\d{1,4})?$/;

export class IssueLineDto {
  @IsUUID()
  productId!: string;

  @Matches(QTY, { message: "quantity must be a positive number with up to 4 decimals" })
  enteredQty!: string;

  @Matches(COST, { message: "unitCost must be a positive number with up to 4 decimals" })
  unitCost!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  batchNo?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  expiryDate?: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsString()
  fromBinId?: string;
}

export class CreateGoodsIssueDto {
  @IsUUID()
  warehouseId!: string;

  @IsISO8601({ strict: true })
  issueDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => IssueLineDto)
  lines!: IssueLineDto[];
}

export class SetGoodsIssueLinesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => IssueLineDto)
  lines!: IssueLineDto[];
}

export class UpdateGoodsIssueDto {
  @IsOptional()
  @IsEnum(["DRAFT", "APPROVED", "POSTED", "CANCELLED"])
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

import { Module } from "@nestjs/common";
import { GoodsReceiptController } from "./controller/goods-receipt.controller";
import { AuditModule } from "../../audit/audit.module";
import { GoodsReceiptController } from "./controller/goods-receipt.controller";
import { GoodsReceiptService } from "./service/goods-receipt.service";

@Module({
  imports: [AuditModule],
  controllers: [GoodsReceiptController],
  providers: [GoodsReceiptService],
  exports: [GoodsReceiptService],
})
export class GoodsReceiptModule {}


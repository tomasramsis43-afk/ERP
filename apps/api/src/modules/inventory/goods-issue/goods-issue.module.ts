import { Module } from "@nestjs/common";
import { AuditModule } from "../../audit/audit.module";
import { GoodsIssueController } from "./controller/goods-issue.controller";
import { GoodsIssueService } from "./service/goods-issue.service";

@Module({
  imports: [AuditModule],
  controllers: [GoodsIssueController],
  providers: [GoodsIssueService],
  exports: [GoodsIssueService],
})
export class GoodsIssueModule {}

import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { OrganizationsService } from './organizations.service';

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly svc: OrganizationsService) {}
  @Get() @RequirePermissions('settings:view') list() { return this.svc.list(); }
  @Get(':id') @RequirePermissions('settings:view') get(@Param('id', ParseUUIDPipe) id: string) { return this.svc.get(id); }
  @Post() @RequirePermissions('settings:update') create(@Body() body: any) { return this.svc.create(body); }
  @Patch(':id') @RequirePermissions('settings:update') update(@Param('id', ParseUUIDPipe) id: string, @Body() body: any) { return this.svc.update(id, body); }
  @Delete(':id') @RequirePermissions('settings:update') remove(@Param('id', ParseUUIDPipe) id: string) { return this.svc.remove(id); }
}
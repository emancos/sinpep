import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { AuditService } from './audit.service';

@Controller('audit')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  findLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('resource') resource?: string,
    @Query('action') action?: string,
    @Query('actorUserId') actorUserId?: string,
    @Query('resourceId') resourceId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('search') search?: string,
  ) {
    return this.auditService.findLogs({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      resource,
      action,
      actorUserId,
      resourceId,
      dateFrom,
      dateTo,
      search,
    });
  }

  @Get('summary')
  getSummary() {
    return this.auditService.getSummary();
  }
}

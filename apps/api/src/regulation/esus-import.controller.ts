import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
  Res,
  ForbiddenException,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard';
import { EsusImportService, CreateImportJobDto, ProcessBatchDto } from './esus-import.service';

@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('regulation/esus-import')
export class EsusImportController {
  constructor(private readonly esusImportService: EsusImportService) {}

  /**
   * 1. Obtém os parâmetros de configuração da importação e-SUS Regulação (sem credenciais)
   */
  @Get('config')
  @Permissions('regulation-operator:read')
  getConfig() {
    return this.esusImportService.getConfig();
  }

  /**
   * 1.0 Emite credenciais efêmeras do e-SUS Regulação para consulta direta pelo navegador
   * (armazenamento exclusivo em RAM com TTL curto, sem persistência em disco/localStorage).
   */
  @Post('client-credentials')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60_000)
  getClientCredentials(
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
    @Body('context') context?: string,
  ) {
    const allowedPermissions = [
      'admin:access',
      'regulation-operator:read',
      'schedules:read',
      'schedules:write',
      'schedules:book',
    ];
    const userPermissions: string[] = Array.isArray(req?.user?.permissions)
      ? req.user.permissions
      : [];

    if (!allowedPermissions.some((perm) => userPermissions.includes(perm))) {
      throw new ForbiddenException('Sem permissão para acessar a integração com o e-SUS Regulação.');
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');

    return this.esusImportService.getClientCredentials(req?.user?.id, context);
  }

  /**
   * 1.1 Proxy autenticado no backend para consultas ao OpenSearch do e-SUS Regulação
   */
  @Post('query')
  @Permissions('regulation-operator:read')
  queryOpenSearch(@Body() queryBody: any) {
    return this.esusImportService.queryOpenSearch(queryBody);
  }

  /**
   * 2. Lista os jobs de importação anteriores com métricas e auditoria
   */
  @Get('jobs')
  @Permissions('regulation-operator:read')
  getJobs() {
    return this.esusImportService.getJobs();
  }

  /**
   * 3. Registra início de um novo job de importação
   */
  @Post('jobs')
  @Permissions('regulation-operator:read')
  createJob(@Body() dto: CreateImportJobDto, @Req() req: any) {
    const userId = req.user?.id;
    return this.esusImportService.createJob(dto, userId);
  }

  /**
   * 4. Processa em lote as requisições e pacientes transmitidos pelo navegador
   */
  @Post('process-batch')
  @Permissions('regulation-operator:read')
  processBatch(@Body() dto: ProcessBatchDto, @Req() req: any) {
    const userId = req.user?.id;
    return this.esusImportService.processBatch(dto, userId);
  }

  /**
   * 5. Finaliza o job como concluído
   */
  @Post('jobs/:id/complete')
  @Permissions('regulation-operator:read')
  completeJob(@Param('id') id: string, @Body() body: any) {
    return this.esusImportService.completeJob(id, body);
  }

  /**
   * 6. Marca o job como falho com mensagem de erro
   */
  @Post('jobs/:id/fail')
  @Permissions('regulation-operator:read')
  failJob(@Param('id') id: string, @Body('errorMessage') errorMessage: string) {
    return this.esusImportService.failJob(id, errorMessage || 'Erro desconhecido durante a importação.');
  }
}

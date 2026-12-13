import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
  Header,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OciService } from './oci.service';
import {
  AuthorizeOciEpisodeDto,
  BillOciApacDto,
  ConcludeOciEpisodeDto,
  CreateOciEpisodeDto,
  RecordOciAbsenceDto,
  ScheduleOciItemDto,
  TransitionOciStatusDto,
  UpdateOciDefinitionScopeDto,
  UpdateOciEpisodeItemDto,
  UpsertOciParTargetDto,
} from './dto/oci.dto';
import type { SlaSemaphore } from './oci.service';

@Controller('oci')
@UseGuards(JwtAuthGuard)
export class OciController {
  constructor(private readonly ociService: OciService) {}

  @Get('docs')
  listFlowDocs(@Request() req: any) {
    return this.ociService.listFlowDocs(req.user);
  }

  @Get('docs/presentation')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  getPresentationDoc(@Request() req: any) {
    return this.ociService.getPresentationHtml(req.user);
  }

  @Get('docs/:slug')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  getFlowDocBySlug(@Request() req: any, @Param('slug') slug: string) {
    return this.ociService.getFlowDocHtml(req.user, slug);
  }

  @Get('definitions')
  listDefinitions(
    @Query('specialtyArea') specialtyArea?: string,
    @Query('scope') scope?: string,
    @Query('search') search?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.ociService.listDefinitions({
      specialtyArea,
      scope,
      search,
      onlyActive: includeInactive !== 'true',
    });
  }

  @Patch('definitions/:id/scope')
  updateDefinitionScope(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOciDefinitionScopeDto,
  ) {
    return this.ociService.updateDefinitionScope(req.user, id, dto);
  }

  @Get('kanban')
  getKanbanBoard(
    @Query('executionScope') executionScope?: string,
    @Query('specialtyArea') specialtyArea?: string,
    @Query('slaSemaphore') slaSemaphore?: SlaSemaphore,
    @Query('search') search?: string,
  ) {
    return this.ociService.getKanbanBoard({
      executionScope,
      specialtyArea,
      slaSemaphore,
      search,
    });
  }

  @Get('available-slots')
  listAvailableSlots(
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('executingHealthCenterId') executingHealthCenterId?: string,
    @Query('search') search?: string,
    @Query('specialtyArea') specialtyArea?: string,
    @Query('procedureCode') procedureCode?: string,
    @Query('procedureName') procedureName?: string,
    @Query('category') category?: string,
    @Query('showAll') showAll?: string,
  ) {
    return this.ociService.listAvailableSlots({
      dateFrom,
      dateTo,
      executingHealthCenterId,
      search,
      specialtyArea,
      procedureCode,
      procedureName,
      category,
      showAll: showAll === 'true',
    });
  }

  @Get('indicators')
  getPmaeIndicators(
    @Query('competency') competency?: string,
    @Query('executionScope') executionScope?: string,
    @Query('specialtyArea') specialtyArea?: string,
  ) {
    return this.ociService.getPmaeIndicators({
      competency,
      executionScope,
      specialtyArea,
    });
  }

  @Get('par-targets')
  listParTargets(@Query('competency') competency?: string) {
    return this.ociService.listParTargets(competency);
  }

  @Post('par-targets')
  upsertParTarget(@Request() req: any, @Body() dto: UpsertOciParTargetDto) {
    return this.ociService.upsertParTarget(req.user, dto);
  }

  @Get('episodes')
  listEpisodes(
    @Query('status') status?: string,
    @Query('executionScope') executionScope?: string,
    @Query('specialtyArea') specialtyArea?: string,
    @Query('patientId') patientId?: string,
    @Query('search') search?: string,
  ) {
    return this.ociService.listEpisodes({
      status,
      executionScope,
      specialtyArea,
      patientId,
      search,
    });
  }

  @Get('episodes/patient/:patientId/active')
  getActiveForPatient(@Param('patientId') patientId: string) {
    return this.ociService.getActiveEpisodesForPatient(patientId);
  }

  @Get('episodes/:id')
  getEpisodeById(@Param('id') id: string) {
    return this.ociService.getEpisodeById(id);
  }

  @Post('episodes')
  createEpisode(@Request() req: any, @Body() dto: CreateOciEpisodeDto) {
    return this.ociService.createEpisode(req.user, dto);
  }

  @Patch('episodes/:id/authorize')
  authorizeEpisode(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: AuthorizeOciEpisodeDto,
  ) {
    return this.ociService.authorizeEpisode(req.user, id, dto);
  }

  @Patch('episodes/:id/items/:itemId')
  updateEpisodeItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateOciEpisodeItemDto,
  ) {
    return this.ociService.updateEpisodeItem(id, itemId, dto);
  }

  @Patch('episodes/:id/items/:itemId/schedule')
  scheduleEpisodeItem(
    @Request() req: any,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: ScheduleOciItemDto,
  ) {
    return this.ociService.scheduleEpisodeItem(req.user, id, itemId, dto);
  }

  @Patch('episodes/:id/items/:itemId/absence')
  recordItemAbsence(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: RecordOciAbsenceDto,
  ) {
    return this.ociService.recordItemAbsence(id, itemId, dto);
  }

  @Patch('episodes/:id/transition')
  transitionEpisodeStatus(
    @Param('id') id: string,
    @Body() dto: TransitionOciStatusDto,
  ) {
    return this.ociService.transitionEpisodeStatus(id, dto);
  }

  @Patch('episodes/:id/bill')
  billEpisodeApac(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: BillOciApacDto,
  ) {
    return this.ociService.billEpisodeApac(req.user, id, dto);
  }

  @Patch('episodes/:id/conclude')
  concludeEpisode(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ConcludeOciEpisodeDto,
  ) {
    return this.ociService.concludeEpisode(req.user, id, dto);
  }
}

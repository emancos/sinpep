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
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OciService } from './oci.service';
import {
  AuthorizeOciEpisodeDto,
  ConcludeOciEpisodeDto,
  CreateOciEpisodeDto,
  UpdateOciDefinitionScopeDto,
  UpdateOciEpisodeItemDto,
} from './dto/oci.dto';

@Controller('oci')
@UseGuards(JwtAuthGuard)
export class OciController {
  constructor(private readonly ociService: OciService) {}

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

  @Patch('episodes/:id/conclude')
  concludeEpisode(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ConcludeOciEpisodeDto,
  ) {
    return this.ociService.concludeEpisode(req.user, id, dto);
  }
}

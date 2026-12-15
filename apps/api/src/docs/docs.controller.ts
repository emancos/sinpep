import { Controller, Get, Header, Param, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedRequest } from '../auth/interfaces/authenticated-user.interface';
import { DocsService } from './docs.service';

@Controller('docs')
@UseGuards(JwtAuthGuard)
export class DocsController {
  constructor(private readonly docsService: DocsService) {}

  @Get()
  listFlowDocs(@Request() req: AuthenticatedRequest) {
    return this.docsService.listFlowDocs(req.user);
  }

  @Get(':slug')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  getFlowDocBySlug(@Request() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.docsService.getFlowDocHtml(req.user, slug);
  }
}

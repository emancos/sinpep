import { Body, Controller, HttpCode, HttpStatus, Logger, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ReportFrontendErrorDto } from './dto/frontend-error.dto';

@Controller('telemetry')
export class TelemetryController {
  private readonly logger = new Logger('FrontendTelemetry');

  @Post('frontend-errors')
  @HttpCode(HttpStatus.ACCEPTED)
  reportFrontendError(@Body() dto: ReportFrontendErrorDto, @Req() req?: Request) {
    const ip =
      (req?.headers?.['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req?.ip ||
      'unknown';

    this.logger.error(
      JSON.stringify({
        eventId: dto.eventId,
        source: dto.source,
        name: dto.name,
        message: dto.message,
        route: dto.route,
        appVersion: dto.appVersion,
        userId: dto.userId,
        profileName: dto.profileName,
        healthCenterId: dto.healthCenterId,
        timestamp: dto.timestamp || new Date().toISOString(),
        ip,
        stack: dto.stack,
        componentStack: dto.componentStack,
        extra: dto.extra,
      }),
    );

    return {
      accepted: true,
      eventId: dto.eventId,
    };
  }
}

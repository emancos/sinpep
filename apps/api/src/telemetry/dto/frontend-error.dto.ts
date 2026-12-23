import { IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReportFrontendErrorDto {
  @IsString()
  @MaxLength(64)
  eventId: string;

  @IsString()
  @IsIn(['react-error-boundary', 'window-error', 'unhandled-rejection', 'manual'])
  source: 'react-error-boundary' | 'window-error' | 'unhandled-rejection' | 'manual';

  @IsString()
  @MaxLength(160)
  name: string;

  @IsString()
  @MaxLength(1000)
  message: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  stack?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  componentStack?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  route?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  appVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  userAgent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timestamp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  userId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  profileName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  healthCenterId?: string;

  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown>;
}

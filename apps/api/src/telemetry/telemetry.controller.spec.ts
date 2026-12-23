import { Logger } from '@nestjs/common';
import { TelemetryController } from './telemetry.controller';
import { ReportFrontendErrorDto } from './dto/frontend-error.dto';

describe('TelemetryController', () => {
  let controller: TelemetryController;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    controller = new TelemetryController();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('logs structured frontend error telemetry and returns accepted response', () => {
    const dto: ReportFrontendErrorDto = {
      eventId: 'ERR-TEST-12345',
      source: 'react-error-boundary',
      name: 'TypeError',
      message: 'Cannot read properties of undefined',
      route: '/regulation/inbox',
      appVersion: '1.14.0',
      userId: 'user-1',
      profileName: 'Regulador',
      healthCenterId: 'hc-1',
      stack: 'TypeError: Cannot read properties of undefined\n    at Component',
      componentStack: '\n    at OperatorInbox',
    };

    const req = {
      headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
      ip: '127.0.0.1',
    } as any;

    const result = controller.reportFrontendError(dto, req);

    expect(result).toEqual({
      accepted: true,
      eventId: 'ERR-TEST-12345',
    });
    expect(errorSpy).toHaveBeenCalledTimes(1);

    const logged = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(logged).toMatchObject({
      eventId: 'ERR-TEST-12345',
      source: 'react-error-boundary',
      name: 'TypeError',
      message: 'Cannot read properties of undefined',
      route: '/regulation/inbox',
      ip: '203.0.113.10',
      userId: 'user-1',
    });
  });

  it('falls back to req.ip or unknown when x-forwarded-for is absent', () => {
    const dto: ReportFrontendErrorDto = {
      eventId: 'ERR-TEST-99999',
      source: 'window-error',
      name: 'Error',
      message: 'Boom',
    };

    const result = controller.reportFrontendError(dto, undefined);
    expect(result).toEqual({ accepted: true, eventId: 'ERR-TEST-99999' });

    const logged = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(logged.ip).toBe('unknown');
    expect(logged.timestamp).toBeDefined();
  });
});

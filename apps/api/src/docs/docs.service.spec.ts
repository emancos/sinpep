import { ForbiddenException, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import { DocsService } from './docs.service';

jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
}));

describe('DocsService', () => {
  const service = new DocsService();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists all flow docs for admin users and filters by profile for others', () => {
    const adminDocs = service.listFlowDocs({ permissions: ['admin:access'] } as any);
    expect(adminDocs.length).toBe(6);
    expect((adminDocs[0] as any).filename).toBeUndefined();

    const doctorDocs = service.listFlowDocs({ profileName: 'Médico', permissions: [] } as any);
    expect(doctorDocs.some((d) => d.slug === 'fluxo-prontuario-medico')).toBe(true);
    expect(doctorDocs.some((d) => d.slug === 'fluxo-regulador')).toBe(false);

    const solicitorDocs = service.listFlowDocs({ activeProfileName: 'Solicitante (UBS)', permissions: [] } as any);
    expect(solicitorDocs.some((d) => d.slug === 'fluxo-solicitante')).toBe(true);
    expect(solicitorDocs.some((d) => d.slug === 'fluxo-recepcao-tv')).toBe(false);
  });

  it('throws NotFoundException for unknown slug and ForbiddenException for unauthorized profile', () => {
    expect(() => service.getFlowDocHtml({ permissions: ['admin:access'] } as any, 'inexistente')).toThrow(
      NotFoundException,
    );

    expect(() =>
      service.getFlowDocHtml({ profileName: 'Recepcionista', permissions: [] } as any, 'fluxo-prontuario-medico'),
    ).toThrow(ForbiddenException);
  });

  it('reads HTML file when present and throws NotFoundException when file missing on disk', () => {
    (fs.existsSync as jest.Mock).mockReturnValueOnce(true);
    (fs.readFileSync as jest.Mock).mockReturnValueOnce('<html>doc</html>');

    const html = service.getFlowDocHtml({ permissions: ['admin:access'] } as any, 'fluxo-oci');
    expect(html).toBe('<html>doc</html>');

    (fs.existsSync as jest.Mock).mockReturnValue(false);
    expect(() => service.getFlowDocHtml({ permissions: ['admin:access'] } as any, 'fluxo-oci')).toThrow(
      NotFoundException,
    );
  });
});

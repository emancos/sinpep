import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import { apiUrl } from '../../services/api';
import { getAvatarUrl } from '../avatar';
import {
  fetchAuthenticatedFileBlob,
  isSameApiOriginUrl,
  openAuthenticatedAttachment,
  resolveStorageFileUrl,
} from '../storageUrl';

describe('storageUrl and avatar utilities', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolve caminhos relativos, /uploads, /api/storage e preserva data:/blob:/externos sem corromper', () => {
    expect(getAvatarUrl(null)).toBeNull();
    expect(getAvatarUrl('')).toBeNull();
    expect(resolveStorageFileUrl('   ')).toBeNull();
    expect(getAvatarUrl('/uploads/avatars/avatar-1.png')).toBe(`${apiUrl}/uploads/avatars/avatar-1.png`);
    expect(getAvatarUrl('uploads/avatars/avatar-1.png')).toBe(`${apiUrl}/uploads/avatars/avatar-1.png`);
    expect(getAvatarUrl('http://localhost:9999/uploads/avatars/avatar-1.png')).toBe(
      `${apiUrl}/uploads/avatars/avatar-1.png`,
    );
    expect(resolveStorageFileUrl('http://localhost:9999/storage/file/f2?v=1')).toBe(
      `${apiUrl}/storage/file/f2?v=1`,
    );
    expect(getAvatarUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(getAvatarUrl('blob:http://localhost:5173/abc-123')).toBe('blob:http://localhost:5173/abc-123');
    expect(getAvatarUrl('https://cdn.example.com/foto.jpg')).toBe('https://cdn.example.com/foto.jpg');

    expect(resolveStorageFileUrl('/api/storage/file/file-99')).toBe(`${apiUrl}/storage/file/file-99`);
    expect(resolveStorageFileUrl('/storage/file/file-99')).toBe(`${apiUrl}/storage/file/file-99`);

    expect(isSameApiOriginUrl(`${apiUrl}/storage/file/1`)).toBe(true);
    expect(isSameApiOriginUrl('/storage/file/1')).toBe(true);
    expect(isSameApiOriginUrl('https://external.example.com/a.pdf')).toBe(false);
  });

  it('envia Authorization Bearer apenas ao baixar arquivos da própria API', async () => {
    const getSpy = vi.spyOn(axios, 'get').mockResolvedValue({
      data: new Blob(['ok'], { type: 'application/pdf' }),
    } as any);

    await fetchAuthenticatedFileBlob(`${apiUrl}/storage/file/f1`, 'jwt-token-123');
    expect(getSpy).toHaveBeenCalledWith(`${apiUrl}/storage/file/f1`, {
      responseType: 'blob',
      headers: { Authorization: 'Bearer jwt-token-123' },
    });

    getSpy.mockClear();
    await fetchAuthenticatedFileBlob('https://external.example.com/public.pdf', 'jwt-token-123');
    expect(getSpy).toHaveBeenCalledWith('https://external.example.com/public.pdf', {
      responseType: 'blob',
    });
  });

  it('openAuthenticatedAttachment rejeita URL inválida e abre link externo diretamente em modo view', async () => {
    await expect(openAuthenticatedAttachment('', 'tok')).rejects.toThrow('URL do anexo inválida');

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await openAuthenticatedAttachment('https://external.example.com/doc.pdf', 'tok', 'doc.pdf', 'view');
    expect(openSpy).toHaveBeenCalledWith(
      'https://external.example.com/doc.pdf',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('openAuthenticatedAttachment abre blob autenticado em modo view e baixa em modo download', async () => {
    vi.useFakeTimers();
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    vi.spyOn(axios, 'get').mockResolvedValue({ data: blob } as any);
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    await openAuthenticatedAttachment('/storage/file/123', 'jwt-tok', 'exame.pdf', 'view');
    expect(createUrlSpy).toHaveBeenCalledWith(blob);
    expect(openSpy).toHaveBeenCalledWith('blob:mock-url', '_blank', 'noopener,noreferrer');
    vi.advanceTimersByTime(60_000);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-url');

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await openAuthenticatedAttachment('/storage/file/456', 'jwt-tok', undefined, 'download');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(revokeUrlSpy).toHaveBeenCalledTimes(2);
  });
});


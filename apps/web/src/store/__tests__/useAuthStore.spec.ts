import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

function createJwt(expOffsetSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = btoa(JSON.stringify({ sub: 'user-1', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${payload}.signature`;
}

const sampleUser = {
  id: 'u1',
  name: 'Dra. Ana',
  email: 'ana@sinpep.gov.br',
};

const sampleProfile = { id: 'p1', name: 'Médico', isDefault: true };
const sampleHealthCenter = { id: 'hc1', name: 'UBS Centro', cnes: '1234567' };

describe('useAuthStore', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with empty unauthenticated state when localStorage is empty', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    const state = useAuthStore.getState();

    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.permissions).toEqual([]);
    expect(state.activeProfile).toBeNull();
    expect(state.availableProfiles).toEqual([]);
    expect(state.activeHealthCenter).toBeNull();
    expect(state.availableHealthCenters).toEqual([]);
    expect(state.isAuthenticated).toBe(false);
    expect(state.isSwitchingProfile).toBe(false);
  });

  it('hydrates full state from localStorage when token is valid', async () => {
    const validToken = createJwt(3600);
    localStorage.setItem('app_base_token', validToken);
    localStorage.setItem('app_base_user', JSON.stringify(sampleUser));
    localStorage.setItem('app_base_permissions', JSON.stringify(['patients:read']));
    localStorage.setItem('app_base_active_profile', JSON.stringify(sampleProfile));
    localStorage.setItem('app_base_available_profiles', JSON.stringify([sampleProfile]));
    localStorage.setItem('app_base_active_health_center', JSON.stringify(sampleHealthCenter));
    localStorage.setItem('app_base_available_health_centers', JSON.stringify([sampleHealthCenter]));

    const { useAuthStore } = await import('../useAuthStore');
    const state = useAuthStore.getState();

    expect(state.token).toBe(validToken);
    expect(state.isAuthenticated).toBe(true);
    expect(state.user).toEqual(sampleUser);
    expect(state.permissions).toEqual(['patients:read']);
    expect(state.activeProfile).toEqual(sampleProfile);
    expect(state.availableProfiles).toEqual([sampleProfile]);
    expect(state.activeHealthCenter).toEqual(sampleHealthCenter);
    expect(state.availableHealthCenters).toEqual([sampleHealthCenter]);
  });

  it('falls back safely when localStorage contains malformed JSON', async () => {
    const validToken = createJwt(3600);
    localStorage.setItem('app_base_token', validToken);
    localStorage.setItem('app_base_user', '{bad-json');
    localStorage.setItem('app_base_permissions', '{bad-json');
    localStorage.setItem('app_base_active_profile', '{bad-json');
    localStorage.setItem('app_base_available_profiles', '{bad-json');
    localStorage.setItem('app_base_active_health_center', '{bad-json');
    localStorage.setItem('app_base_available_health_centers', '{bad-json');

    const { useAuthStore } = await import('../useAuthStore');
    const state = useAuthStore.getState();

    expect(state.isAuthenticated).toBe(true);
    expect(state.user).toBeNull();
    expect(state.permissions).toEqual([]);
    expect(state.activeProfile).toBeNull();
    expect(state.availableProfiles).toEqual([]);
    expect(state.activeHealthCenter).toBeNull();
    expect(state.availableHealthCenters).toEqual([]);
  });

  it('cleans up expired token and residual keys on init', async () => {
    const expiredToken = createJwt(-300);
    localStorage.setItem('app_base_token', expiredToken);
    localStorage.setItem('app_base_user', JSON.stringify(sampleUser));
    localStorage.setItem('app_base_permissions', JSON.stringify(['admin']));
    localStorage.setItem('app_base_active_profile', JSON.stringify(sampleProfile));
    localStorage.setItem('app_base_available_profiles', JSON.stringify([sampleProfile]));
    localStorage.setItem('app_base_active_health_center', JSON.stringify(sampleHealthCenter));
    localStorage.setItem('app_base_available_health_centers', JSON.stringify([sampleHealthCenter]));

    const { useAuthStore } = await import('../useAuthStore');
    const state = useAuthStore.getState();

    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(localStorage.getItem('app_base_token')).toBeNull();
    expect(localStorage.getItem('app_base_user')).toBeNull();
    expect(localStorage.getItem('app_base_permissions')).toBeNull();
    expect(localStorage.getItem('app_base_active_profile')).toBeNull();
    expect(localStorage.getItem('app_base_available_profiles')).toBeNull();
    expect(localStorage.getItem('app_base_active_health_center')).toBeNull();
    expect(localStorage.getItem('app_base_available_health_centers')).toBeNull();
  });

  it('handles localStorage errors gracefully on init', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    const { useAuthStore } = await import('../useAuthStore');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('handles localStorage.removeItem errors gracefully when cleaning expired token', async () => {
    const expiredToken = createJwt(-300);
    localStorage.setItem('app_base_token', expiredToken);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('remove blocked');
    });

    const { useAuthStore } = await import('../useAuthStore');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('logs in, persists to localStorage, and updates store state', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    const token = createJwt(3600);

    useAuthStore
      .getState()
      .login(
        token,
        sampleUser,
        ['patients:write'],
        sampleProfile,
        [sampleProfile],
        sampleHealthCenter,
        [sampleHealthCenter],
      );

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.token).toBe(token);
    expect(state.user).toEqual(sampleUser);
    expect(state.permissions).toEqual(['patients:write']);
    expect(state.activeProfile).toEqual(sampleProfile);
    expect(state.availableProfiles).toEqual([sampleProfile]);
    expect(state.activeHealthCenter).toEqual(sampleHealthCenter);
    expect(state.availableHealthCenters).toEqual([sampleHealthCenter]);

    expect(localStorage.getItem('app_base_token')).toBe(token);
    expect(JSON.parse(localStorage.getItem('app_base_user')!)).toEqual(sampleUser);
    expect(JSON.parse(localStorage.getItem('app_base_active_profile')!)).toEqual(sampleProfile);
  });

  it('logs in with minimal arguments and survives localStorage write errors', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    useAuthStore.getState().login('tok', sampleUser, []);

    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().activeProfile).toBeNull();
    expect(useAuthStore.getState().availableProfiles).toEqual([]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('selectProfile updates profile, permissions, user fields, and optional token', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    useAuthStore.getState().login('old-token', sampleUser, ['old:perm']);

    const newProfile = { id: 'p2', name: 'Regulador' };
    useAuthStore.getState().selectProfile(newProfile, ['reg:read'], 'new-token');

    const state = useAuthStore.getState();
    expect(state.token).toBe('new-token');
    expect(state.activeProfile).toEqual(newProfile);
    expect(state.permissions).toEqual(['reg:read']);
    expect(state.user?.profileId).toBe('p2');
    expect(state.user?.profileName).toBe('Regulador');
    expect(localStorage.getItem('app_base_token')).toBe('new-token');

    // Keeps existing token when newToken omitted & handles null user
    useAuthStore.setState({ user: null });
    useAuthStore.getState().selectProfile(sampleProfile, ['p:read']);
    expect(useAuthStore.getState().token).toBe('new-token');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('selectProfile handles localStorage error gracefully', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('fail');
    });

    useAuthStore.getState().selectProfile(sampleProfile, ['a']);
    expect(useAuthStore.getState().activeProfile).toEqual(sampleProfile);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('selectHealthCenter updates health center, user.healthCenterId, and optional token', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    useAuthStore.getState().login('t1', sampleUser, []);

    const hc2 = { id: 'hc2', name: 'Policlínica', cnes: '7654321' };
    useAuthStore.getState().selectHealthCenter(hc2, 't2');

    expect(useAuthStore.getState().token).toBe('t2');
    expect(useAuthStore.getState().activeHealthCenter).toEqual(hc2);
    expect(useAuthStore.getState().user?.healthCenterId).toBe('hc2');
    expect(localStorage.getItem('app_base_token')).toBe('t2');

    // Without token and with null user
    useAuthStore.setState({ user: null });
    useAuthStore.getState().selectHealthCenter(sampleHealthCenter);
    expect(useAuthStore.getState().token).toBe('t2');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('selectHealthCenter handles localStorage error gracefully', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('fail');
    });

    useAuthStore.getState().selectHealthCenter(sampleHealthCenter);
    expect(useAuthStore.getState().activeHealthCenter).toEqual(sampleHealthCenter);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('setSwitchingProfile toggles isSwitchingProfile flag', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    useAuthStore.getState().setSwitchingProfile(true);
    expect(useAuthStore.getState().isSwitchingProfile).toBe(true);
    useAuthStore.getState().setSwitchingProfile(false);
    expect(useAuthStore.getState().isSwitchingProfile).toBe(false);
  });

  it('logout clears storage, sets explicit_logout, and resets state', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    useAuthStore.getState().login('tok', sampleUser, ['x'], sampleProfile, [sampleProfile]);
    sessionStorage.setItem('redirect_after_login', '/dashboard');

    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isSwitchingProfile).toBe(false);
    expect(localStorage.getItem('app_base_token')).toBeNull();
    expect(sessionStorage.getItem('redirect_after_login')).toBeNull();
    expect(sessionStorage.getItem('explicit_logout')).toBe('true');
  });

  it('logout handles storage errors gracefully', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('updateUser merges fields into current user and ignores when user is null', async () => {
    const { useAuthStore } = await import('../useAuthStore');
    useAuthStore.getState().updateUser({ name: 'Ghost' });
    expect(useAuthStore.getState().user).toBeNull();

    useAuthStore.getState().login('tok', sampleUser, []);
    useAuthStore.getState().updateUser({ phone: '83999999999' });

    expect(useAuthStore.getState().user).toEqual({
      ...sampleUser,
      phone: '83999999999',
    });
    expect(JSON.parse(localStorage.getItem('app_base_user')!).phone).toBe('83999999999');

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    useAuthStore.getState().updateUser({ avatar: 'pic.png' });
    expect(useAuthStore.getState().user?.avatar).toBe('pic.png');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('syncSession merges session data, preserves omitted fields, and handles storage errors', async () => {
    const { useAuthStore } = await import('../useAuthStore');

    // When state.user is null
    useAuthStore
      .getState()
      .syncSession(
        sampleUser,
        ['p1'],
        sampleProfile,
        [sampleProfile],
        sampleHealthCenter,
        [sampleHealthCenter],
      );

    expect(useAuthStore.getState().user).toEqual(sampleUser);
    expect(useAuthStore.getState().permissions).toEqual(['p1']);
    expect(useAuthStore.getState().activeProfile).toEqual(sampleProfile);
    expect(useAuthStore.getState().activeHealthCenter).toEqual(sampleHealthCenter);

    // Partial sync preserves existing permissions/profiles/healthCenters
    useAuthStore.getState().syncSession({ name: 'Dra. Ana Silva' });
    expect(useAuthStore.getState().user?.name).toBe('Dra. Ana Silva');
    expect(useAuthStore.getState().permissions).toEqual(['p1']);
    expect(useAuthStore.getState().activeProfile).toEqual(sampleProfile);

    // Storage error resilience
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('fail');
    });
    useAuthStore.getState().syncSession({ email: 'new@sinpep.gov.br' }, ['p2']);
    expect(useAuthStore.getState().user?.email).toBe('new@sinpep.gov.br');
    expect(useAuthStore.getState().permissions).toEqual(['p2']);
    expect(errorSpy).toHaveBeenCalled();
  });
});

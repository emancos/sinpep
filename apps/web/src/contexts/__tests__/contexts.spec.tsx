import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const { mockIo, mockSocketHandlers, mockSocket } = vi.hoisted(() => {
  const handlers: Record<string, (...args: any[]) => void> = {};
  const socket = {
    id: 'sock-123',
    on: vi.fn((event: string, cb: (...args: any[]) => void) => {
      handlers[event] = cb;
    }),
    disconnect: vi.fn(),
  };
  return {
    mockSocketHandlers: handlers,
    mockSocket: socket,
    mockIo: vi.fn(() => socket),
  };
});

vi.mock('socket.io-client', () => ({
  io: mockIo,
}));

import { ConfirmProvider, useConfirm } from '../ConfirmContext';
import {
  FontSizeProvider,
  useFontSize,
  FONT_SIZE_SCALES,
} from '../FontSizeContext';
import { SocketProvider, useSocket } from '../SocketContext';
import { ThemeProvider, useTheme } from '../ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';

describe('ConfirmContext', () => {
  it('throws when useConfirm is used outside ConfirmProvider', () => {
    const BadConsumer = () => {
      useConfirm();
      return null;
    };
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<BadConsumer />)).toThrow(
      'useConfirm deve ser usado dentro de um ConfirmProvider',
    );
    errorSpy.mockRestore();
  });

  it('opens info dialog and resolves true on confirm and false on cancel', async () => {
    const results: boolean[] = [];

    const Trigger = () => {
      const confirm = useConfirm();
      return (
        <>
          <button
            onClick={async () => {
              const ok = await confirm({
                title: 'Confirmar ação',
                description: 'Deseja prosseguir?',
              });
              results.push(ok);
            }}
          >
            open-info
          </button>
          <button
            onClick={async () => {
              const ok = await confirm({
                title: 'Excluir item',
                description: 'Ação irreversível',
                variant: 'danger',
                confirmText: 'Sim, excluir',
                cancelText: 'Voltar',
              });
              results.push(ok);
            }}
          >
            open-danger
          </button>
        </>
      );
    };

    render(
      <ConfirmProvider>
        <Trigger />
      </ConfirmProvider>,
    );

    // Info variant -> Confirm
    fireEvent.click(screen.getByText('open-info'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Confirmar ação')).toBeInTheDocument();
    expect(screen.getByText('Deseja prosseguir?')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Confirmar'));
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(results).toEqual([true]);

    // Danger variant -> Cancel
    fireEvent.click(screen.getByText('open-danger'));
    expect(screen.getByText('Excluir item')).toBeInTheDocument();
    expect(screen.getByText('Sim, excluir')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Voltar'));
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(results).toEqual([true, false]);
  });
});

describe('FontSizeContext', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.fontSize = '';
    delete document.documentElement.dataset.fontScale;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws when useFontSize is used outside FontSizeProvider', () => {
    const BadConsumer = () => {
      useFontSize();
      return null;
    };
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<BadConsumer />)).toThrow(
      'useFontSize must be used within a FontSizeProvider',
    );
    errorSpy.mockRestore();
  });

  it('scales font size up, down, resets, persists, and respects bounds', () => {
    const Consumer = () => {
      const ctx = useFontSize();
      return (
        <div>
          <span data-testid="scale">{ctx.fontSize}</span>
          <span data-testid="pct">{ctx.percentage}</span>
          <span data-testid="label">{ctx.label}</span>
          <span data-testid="canDec">{String(ctx.canDecrease)}</span>
          <span data-testid="canInc">{String(ctx.canIncrease)}</span>
          <button onClick={ctx.increaseFontSize}>inc</button>
          <button onClick={ctx.decreaseFontSize}>dec</button>
          <button onClick={ctx.resetFontSize}>reset</button>
          <button onClick={() => ctx.setFontSize('xl')}>set-xl</button>
        </div>
      );
    };

    render(
      <FontSizeProvider storageKey="test-font-key">
        <Consumer />
      </FontSizeProvider>,
    );

    expect(screen.getByTestId('scale').textContent).toBe('md');
    expect(screen.getByTestId('pct').textContent).toBe('100');
    expect(document.documentElement.style.fontSize).toBe(FONT_SIZE_SCALES.md.rootFontSize);
    expect(document.documentElement.dataset.fontScale).toBe('md');

    // Decrease to sm (min bound)
    fireEvent.click(screen.getByText('dec'));
    expect(screen.getByTestId('scale').textContent).toBe('sm');
    expect(screen.getByTestId('canDec').textContent).toBe('false');
    expect(localStorage.getItem('test-font-key')).toBe('sm');

    // Decrease at min bound does nothing
    fireEvent.click(screen.getByText('dec'));
    expect(screen.getByTestId('scale').textContent).toBe('sm');

    // Set to xl (max bound)
    fireEvent.click(screen.getByText('set-xl'));
    expect(screen.getByTestId('scale').textContent).toBe('xl');
    expect(screen.getByTestId('canInc').textContent).toBe('false');
    expect(document.documentElement.style.fontSize).toBe('125%');

    // Increase at max bound does nothing
    fireEvent.click(screen.getByText('inc'));
    expect(screen.getByTestId('scale').textContent).toBe('xl');

    // Reset back to md
    fireEvent.click(screen.getByText('reset'));
    expect(screen.getByTestId('scale').textContent).toBe('md');

    // Increase to lg
    fireEvent.click(screen.getByText('inc'));
    expect(screen.getByTestId('scale').textContent).toBe('lg');
  });

  it('loads valid saved scale, ignores invalid scale, and handles storage errors', () => {
    localStorage.setItem('font-valid', 'lg');
    const Display = () => {
      const { fontSize, setFontSize } = useFontSize();
      return (
        <button onClick={() => setFontSize('sm')} data-testid="val">
          {fontSize}
        </button>
      );
    };

    const { unmount } = render(
      <FontSizeProvider storageKey="font-valid">
        <Display />
      </FontSizeProvider>,
    );
    expect(screen.getByTestId('val').textContent).toBe('lg');
    unmount();

    // Invalid saved value falls back to defaultScale
    localStorage.setItem('font-invalid', 'huge');
    const { unmount: unmount2 } = render(
      <FontSizeProvider storageKey="font-invalid" defaultScale="sm">
        <Display />
      </FontSizeProvider>,
    );
    expect(screen.getByTestId('val').textContent).toBe('sm');
    unmount2();

    // Storage throws on getItem & setItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    render(
      <FontSizeProvider storageKey="font-err" defaultScale="md">
        <Display />
      </FontSizeProvider>,
    );
    expect(screen.getByTestId('val').textContent).toBe('md');
    fireEvent.click(screen.getByTestId('val'));
    expect(screen.getByTestId('val').textContent).toBe('sm');
  });
});

describe('SocketContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockSocketHandlers).forEach((k) => delete mockSocketHandlers[k]);
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
  });

  it('does not connect without user/token and detects extension via postMessage', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const postSpy = vi.spyOn(window, 'postMessage');

    const Consumer = () => {
      const { socket, isConnected, extensionInstalled } = useSocket();
      return (
        <div>
          <span data-testid="has-socket">{String(!!socket)}</span>
          <span data-testid="connected">{String(isConnected)}</span>
          <span data-testid="ext">{String(extensionInstalled)}</span>
        </div>
      );
    };

    render(
      <SocketProvider>
        <Consumer />
      </SocketProvider>,
    );

    expect(mockIo).not.toHaveBeenCalled();
    expect(screen.getByTestId('has-socket').textContent).toBe('false');
    expect(postSpy).toHaveBeenCalledWith({ source: 'REACT_APP', action: 'PING' }, '*');

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          data: { source: 'EXTENSION_INIT' },
        }),
      );
    });

    expect(screen.getByTestId('ext').textContent).toBe('true');
    logSpy.mockRestore();
  });

  it('connects socket when authenticated, tracks connect/disconnect, and disconnects on unmount', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    useAuthStore.setState({
      user: { id: 'u-1', name: 'Dr. Test', email: 'test@sinpep.gov.br' },
      token: 'jwt-abc',
      isAuthenticated: true,
    });

    const Consumer = () => {
      const { socket, isConnected } = useSocket();
      return (
        <div>
          <span data-testid="has-socket">{String(!!socket)}</span>
          <span data-testid="connected">{String(isConnected)}</span>
        </div>
      );
    };

    const { unmount } = render(
      <SocketProvider>
        <Consumer />
      </SocketProvider>,
    );

    expect(mockIo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        auth: { userId: 'u-1', token: 'jwt-abc' },
        transports: ['websocket', 'polling'],
      }),
    );
    expect(screen.getByTestId('has-socket').textContent).toBe('true');

    act(() => {
      mockSocketHandlers.connect?.();
    });
    expect(screen.getByTestId('connected').textContent).toBe('true');

    act(() => {
      mockSocketHandlers.disconnect?.();
    });
    expect(screen.getByTestId('connected').textContent).toBe('false');

    unmount();
    expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
    logSpy.mockRestore();
  });
});

describe('ThemeContext', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('light', 'dark');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies explicit light/dark themes and persists them to localStorage', () => {
    const Consumer = () => {
      const { theme, resolvedTheme, setTheme } = useTheme();
      return (
        <div>
          <span data-testid="theme">{theme}</span>
          <span data-testid="resolved">{resolvedTheme}</span>
          <button onClick={() => setTheme('light')}>light</button>
          <button onClick={() => setTheme('dark')}>dark</button>
        </div>
      );
    };

    render(
      <ThemeProvider defaultTheme="dark" storageKey="test-theme">
        <Consumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('resolved').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByText('light'));
    expect(screen.getByTestId('theme').textContent).toBe('light');
    expect(screen.getByTestId('resolved').textContent).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(localStorage.getItem('test-theme')).toBe('light');
  });

  it('resolves system theme via matchMedia and reacts to system preference changes', () => {
    let changeHandler: ((e: MediaQueryListEvent) => void) | null = null;
    const removeEventListener = vi.fn();

    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: true,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn((_ev: string, cb: any) => {
            changeHandler = cb;
          }),
          removeEventListener,
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );

    const Consumer = () => {
      const { theme, resolvedTheme } = useTheme();
      return (
        <div>
          <span data-testid="theme">{theme}</span>
          <span data-testid="resolved">{resolvedTheme}</span>
        </div>
      );
    };

    const { unmount } = render(
      <ThemeProvider defaultTheme="system" storageKey="test-sys-theme">
        <Consumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('resolved').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    act(() => {
      changeHandler?.({ matches: false } as MediaQueryListEvent);
    });
    expect(screen.getByTestId('resolved').textContent).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);

    unmount();
    expect(removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});

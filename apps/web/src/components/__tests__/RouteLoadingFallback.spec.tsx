import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { RouteLoadingFallback } from '../RouteLoadingFallback';

describe('RouteLoadingFallback', () => {
  it('renders inline loading fallback by default', () => {
    render(<RouteLoadingFallback />);
    const status = screen.getByRole('status', { name: /carregando página/i });
    expect(status).toBeInTheDocument();
    expect(status.className).toContain('min-h-[50vh]');
    expect(screen.getByText(/carregando módulo/i)).toBeInTheDocument();
  });

  it('renders fullScreen loading fallback when fullScreen is true', () => {
    render(<RouteLoadingFallback fullScreen />);
    const status = screen.getByRole('status', { name: /carregando página/i });
    expect(status.className).toContain('min-h-screen');
  });
});

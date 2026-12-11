import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ChangelogModal } from '../ChangelogModal';
import {
  registerChangelogAccessAndCheckBadge,
  markChangelogAsClicked,
  type ChangelogRelease,
} from '../../config/changelog';

const MOCK_RELEASES: ChangelogRelease[] = [
  {
    version: '1.11.0',
    date: '11 de dezembro de 2026',
    summary: 'Resumo 1.11.0',
    items: [
      {
        type: 'feat',
        title: 'Importação Seletiva',
        description: 'Escolha os dados para importar.',
        module: 'Importação e-SUS',
      },
      {
        type: 'sec',
        title: 'Credenciais em RAM',
        description: 'Sem persistência local.',
        module: 'Segurança',
      },
    ],
  },
  {
    version: '1.10.0',
    date: '10 de dezembro de 2026',
    summary: 'Resumo 1.10.0',
    items: [
      {
        type: 'fix',
        title: 'Correção de Cache',
        description: 'Corrige tempo de expiração.',
        module: 'Integra SUS',
      },
    ],
  },
];

describe('Changelog badge rules (per-user & 3-access auto-hide)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('hides the "Novo" badge only for the specific user who clicked', () => {
    expect(registerChangelogAccessAndCheckBadge('user-a', '1.11.0', 'tok-a1')).toBe(true);
    expect(registerChangelogAccessAndCheckBadge('user-b', '1.11.0', 'tok-b1')).toBe(true);

    markChangelogAsClicked('user-a', '1.11.0');

    expect(registerChangelogAccessAndCheckBadge('user-a', '1.11.0', 'tok-a2')).toBe(false);
    expect(registerChangelogAccessAndCheckBadge('user-b', '1.11.0', 'tok-b2')).toBe(true);
  });

  it('automatically hides the "Novo" badge after 3 new accesses without clicking', () => {
    // 1º acesso (mesmo token repetido na mesma sessão não incrementa duas vezes)
    expect(registerChangelogAccessAndCheckBadge('user-c', '1.11.0', 'tok-1')).toBe(true);
    expect(registerChangelogAccessAndCheckBadge('user-c', '1.11.0', 'tok-1')).toBe(true);
    // 2º acesso
    expect(registerChangelogAccessAndCheckBadge('user-c', '1.11.0', 'tok-2')).toBe(true);
    // 3º acesso
    expect(registerChangelogAccessAndCheckBadge('user-c', '1.11.0', 'tok-3')).toBe(true);
    // 4º acesso (após 3 acessos sem clicar -> oculta)
    expect(registerChangelogAccessAndCheckBadge('user-c', '1.11.0', 'tok-4')).toBe(false);
  });

  it('shows the "Novo" badge again when a newer version is released', () => {
    markChangelogAsClicked('user-d', '1.10.0');
    expect(registerChangelogAccessAndCheckBadge('user-d', '1.10.0', 'tok-1')).toBe(false);
    expect(registerChangelogAccessAndCheckBadge('user-d', '1.11.0', 'tok-2')).toBe(true);
  });
});

describe('ChangelogModal (conditional category filters)', () => {
  it('renders only category filter buttons present in the selected release', () => {
    render(
      <ChangelogModal
        isOpen={true}
        onClose={vi.fn()}
        releases={MOCK_RELEASES}
        currentVersion="1.11.0"
      />,
    );

    // v1.11.0 possui apenas 'feat' (Novidades) e 'sec' (Segurança)
    expect(screen.getByRole('button', { name: 'Todas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novidades' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Segurança' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Melhorias' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Correções' })).not.toBeInTheDocument();

    // Filtrando por Segurança oculta o item de Novidades
    fireEvent.click(screen.getByRole('button', { name: 'Segurança' }));
    expect(screen.getByText('Credenciais em RAM')).toBeInTheDocument();
    expect(screen.queryByText('Importação Seletiva')).not.toBeInTheDocument();
  });

  it('hides category filter bar when the selected release has only a single category', () => {
    render(
      <ChangelogModal
        isOpen={true}
        onClose={vi.fn()}
        releases={MOCK_RELEASES}
        currentVersion="1.11.0"
      />,
    );

    // Alterna para v1.10.0 que tem apenas 1 categoria ('fix')
    fireEvent.click(screen.getByRole('button', { name: 'v1.10.0' }));
    expect(screen.getByText('Correção de Cache')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Todas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Correções' })).not.toBeInTheDocument();
  });
});

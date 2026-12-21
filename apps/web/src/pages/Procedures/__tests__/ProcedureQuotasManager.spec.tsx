import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProcedureQuotasManager } from '../ProcedureQuotasManager';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockUseHealthCenters = vi.fn();
const mockUseProcedures = vi.fn();
const mockUseProcedureGroups = vi.fn();
const mockUseQuotasMatrix = vi.fn();
const mockUpdateOffer = vi.fn();
const mockUpdateGroupOffer = vi.fn();
const mockAutoDistribute = vi.fn();
const mockRebalance = vi.fn();
const mockPreviewReallocate = vi.fn();
const mockExecuteReallocate = vi.fn();
const mockUseHistory = vi.fn();

vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenters: (...args: any[]) => mockUseHealthCenters(...args),
}));

vi.mock('../../../hooks/useProcedures', () => ({
  useProcedures: (...args: any[]) => mockUseProcedures(...args),
  useProcedureGroups: (...args: any[]) => mockUseProcedureGroups(...args),
  useProcedureQuotasMatrix: (...args: any[]) => mockUseQuotasMatrix(...args),
  useUpdateExecutingOffer: () => ({ mutate: mockUpdateOffer, isPending: false }),
  useUpdateExecutingGroupOffer: () => ({ mutate: mockUpdateGroupOffer, isPending: false }),
  useAutoDistributeQuotas: () => ({ mutate: mockAutoDistribute, isPending: false }),
  useRebalanceQuotas: () => ({ mutate: mockRebalance, isPending: false }),
  usePreviewReallocateIdleQuotas: () => ({ mutate: mockPreviewReallocate, isPending: false }),
  useExecuteReallocateIdleQuotas: () => ({ mutate: mockExecuteReallocate, isPending: false }),
  useIdleReallocationHistory: (...args: any[]) => mockUseHistory(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('ProcedureQuotasManager', () => {
  const refetchMatrix = vi.fn();
  const refetchHistory = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockUseHealthCenters.mockReturnValue({
      data: {
        data: [
          { id: 'exec-1', name: 'Policlínica Central', cnes: '2606712', stExecutante: true },
        ],
      },
    });
    mockUseProcedures.mockReturnValue({
      data: {
        data: [
          { id: 'proc-1', code: '0205020046', name: 'USG ABDOME', procedureGroupId: 'grp-1' },
        ],
      },
    });
    mockUseProcedureGroups.mockReturnValue({
      data: [{ id: 'grp-1', name: 'ULTRASSONOGRAFIA', groupCode: '02', isActive: true }],
    });
    mockUseQuotasMatrix.mockReturnValue({
      data: {
        totalCapacity: 50,
        isOffered: true,
        allocatedTotal: 40,
        unallocated: 10,
        proceduresCount: 3,
        solicitors: [
          {
            solicitingHealthCenterId: 'ubs-1',
            solicitingHealthCenterName: 'UBS Norte',
            solicitingHealthCenterCnes: '1111111',
            monthlyQuota: 40,
            usedQuota: 10,
            isManualAdjustment: true,
          },
          {
            solicitingHealthCenterId: 'ubs-2',
            solicitingHealthCenterName: 'UBS Sul',
            solicitingHealthCenterCnes: '2222222',
            monthlyQuota: 0,
            usedQuota: 0,
            isManualAdjustment: false,
          },
        ],
      },
      isLoading: false,
      refetch: refetchMatrix,
    });
    mockUseHistory.mockReturnValue({
      data: [
        {
          id: 'hist-1',
          reallocatedSlots: 5,
          strategy: 'DEMAND_QUEUE',
          justification: 'Atendimento fila reprimida',
          createdAt: '2026-11-20T12:00:00.000Z',
          procedure: { name: 'USG ABDOME' },
          sourceSolicitors: [{ name: 'UBS Norte', deducted: 5 }],
          targetSolicitors: [{ name: 'UBS Sul', added: 5 }],
        },
      ],
      isLoading: false,
      refetch: refetchHistory,
    });
  });

  it('manages procedure and group quotas, capacity save, auto-distribute, manual adjust, reallocation modal and history', async () => {
    const user = userEvent.setup();
    mockUpdateOffer.mockImplementation((_p, opts) => opts.onSuccess());
    mockUpdateGroupOffer.mockImplementation((_p, opts) => opts.onSuccess());
    mockAutoDistribute.mockImplementation((_p, opts) => opts.onSuccess());
    mockRebalance.mockImplementation((_p, opts) => opts.onSuccess());
    mockPreviewReallocate.mockImplementation((_p, opts) =>
      opts.onSuccess({
        totalIdlePool: 10,
        pendingRequestsTotal: 8,
        reallocatedSlots: 8,
        sourceSolicitors: [
          {
            healthCenterId: 'ubs-1',
            name: 'UBS Norte',
            currentQuota: 40,
            usedQuota: 10,
            pendingRequests: 0,
            deducted: 8,
            newQuota: 32,
          },
        ],
        targetSolicitors: [
          {
            healthCenterId: 'ubs-2',
            name: 'UBS Sul',
            currentQuota: 0,
            pendingDemand: 8,
            added: 8,
            newQuota: 8,
          },
        ],
      }),
    );
    mockExecuteReallocate.mockImplementation((_p, opts) =>
      opts.onSuccess({ reallocatedSlots: 8 }),
    );

    renderWithProviders(
      <ProcedureQuotasManager initialProcedureId="proc-1" initialExecutingId="exec-1" />,
    );

    expect(screen.getAllByText('UBS Norte').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Invisível (Cota 0)').length).toBeGreaterThan(0);

    // Save capacity & Auto distribute in procedure mode
    await user.click(screen.getByRole('button', { name: /Salvar Capacidade/i }));
    expect(mockUpdateOffer).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Distribuir Igualmente/i }));
    expect(mockAutoDistribute).toHaveBeenCalled();

    // Manual adjustment
    await user.click(screen.getAllByRole('button', { name: 'Ajustar' })[0]);
    expect(mockRebalance).toHaveBeenCalled();

    // Switch to Group mode
    await user.click(screen.getByRole('button', { name: /Grupo de Procedimentos/i }));
    await user.click(screen.getByRole('button', { name: /Salvar Capacidade/i }));
    expect(mockUpdateGroupOffer).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Distribuir Igualmente/i }));
    await user.click(screen.getAllByRole('button', { name: 'Ajustar' })[0]);

    // Open Reallocate Idle Quotas Modal
    await user.click(screen.getByRole('button', { name: /Remanejar Vagas Ociosas/i }));
    expect(screen.getByText('Remanejamento Automático de Vagas Ociosas')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Pool Ocioso Identificado')).toBeInTheDocument());

    // Confirm reallocation
    await user.click(screen.getByRole('button', { name: /Confirmar e Aplicar Remanejamento/i }));
    expect(mockExecuteReallocate).toHaveBeenCalled();

    // Open History Modal and expand details
    await user.click(screen.getByRole('button', { name: /Histórico/i }));
    expect(screen.getByText('Histórico de Remanejamentos de Vagas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Ver detalhes/i }));
    expect(screen.getByText('Cedentes (1):')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
  });
});

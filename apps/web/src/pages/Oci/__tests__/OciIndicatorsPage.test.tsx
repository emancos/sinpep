import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OciIndicatorsPage } from '../OciIndicatorsPage';
import { ociService } from '../../../services/oci';

vi.mock('../../../services/oci', () => ({
  ociService: {
    getPmaeIndicators: vi.fn(),
    listParTargets: vi.fn(),
    upsertParTarget: vi.fn(),
  },
}));

describe('OciIndicatorsPage (SES/PB 4 Official Indicators & PAR Targets)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (ociService.getPmaeIndicators as any).mockResolvedValue({
      competency: '2026-12',
      indicators: {
        schedulingRate: {
          code: 'IND_1',
          title: 'Taxa de Agendamento OCI',
          value: 92.5,
          targetText: '> 85%',
          isWithinTarget: true,
          numerator: 37,
          denominator: 40,
          periodicity: 'Mensal',
        },
        absenteeismRate: {
          code: 'IND_2',
          title: 'Taxa de Absenteísmo OCI',
          value: 10.0,
          targetText: '< 20%',
          isWithinTarget: true,
          numerator: 4,
          denominator: 40,
          periodicity: 'Mensal',
        },
        overloadRate: {
          code: 'IND_3',
          title: 'Taxa de Sobrecarga (Acima da Capacidade)',
          value: 5.0,
          targetText: '< 20%',
          isWithinTarget: true,
          numerator: 2,
          denominator: 40,
          periodicity: 'Mensal',
        },
        parAchievementRate: {
          code: 'IND_4',
          title: 'Alcance da Meta de Produção PAR',
          value: 88.0,
          targetText: '> 85%',
          isWithinTarget: true,
          numerator: 22,
          denominator: 25,
          periodicity: 'Trimestral / Mensal',
        },
      },
      leadTime: {
        overallAvgDays: 18.5,
        oncologyAvgDays: 14.0,
        otherSpecialtiesAvgDays: 21.0,
        withinSlaRate: 95.0,
        concludedCount: 22,
      },
      scopeBreakdown: { municipal: 30, regional: 10, total: 40 },
      outcomes: { ALTA_APS: 18, PROGRESSAO_OCI: 2, CIRURGICO: 2 },
      byOci: [
        {
          ociDefinitionId: 'def-1',
          formattedCode: '09.02.01.002-6',
          name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
          specialtyArea: 'CARDIOLOGIA',
          executionScope: 'MUNICIPAL',
          slaDays: 60,
          requested: 20,
          scheduled: 19,
          absences: 1,
          completed: 15,
          plannedQuantity: 16,
          offeredSlots: 20,
          parAchievementPct: 93.8,
          avgLeadTimeDays: 19,
        },
      ],
    });

    (ociService.listParTargets as any).mockResolvedValue({
      competency: '2026-12',
      items: [
        {
          ociDefinitionId: 'def-1',
          sigtapCode: '0902010026',
          formattedCode: '09.02.01.002-6',
          name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
          specialtyArea: 'CARDIOLOGIA',
          defaultExecutionScope: 'MUNICIPAL',
          sigtapValue: '200.00',
          targetId: null,
          competency: '2026-12',
          plannedQuantity: 16,
          offeredSlots: 20,
          plannedBudget: '3200.00',
          notes: null,
        },
      ],
    });

    (ociService.upsertParTarget as any).mockResolvedValue({ id: 't1' });
  });

  it('renders the 4 official indicators and allows saving a PAR target', async () => {
    render(
      <MemoryRouter>
        <OciIndicatorsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Taxa de Agendamento OCI/i)).toBeTruthy();
      expect(screen.getByText(/92\.5%/)).toBeTruthy();
      expect(screen.getByText(/Alcance da Meta de Produção PAR/i)).toBeTruthy();
      expect(screen.getByText(/88\.0%/)).toBeTruthy();
    });

    // Alterna para aba Metas PAR e salva alteração
    fireEvent.click(screen.getByRole('button', { name: /Metas PAR/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Meta PAR 09\.02\.01\.002-6/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Meta PAR 09\.02\.01\.002-6/i), {
      target: { value: '25' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar/i }));

    await waitFor(() => {
      expect(ociService.upsertParTarget).toHaveBeenCalledWith(
        expect.objectContaining({
          ociDefinitionId: 'def-1',
          plannedQuantity: 25,
          offeredSlots: 20,
        }),
      );
    });
  });
});

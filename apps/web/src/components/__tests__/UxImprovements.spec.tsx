import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import {
  buildWhatsAppAppointmentUrl,
  normalizeWhatsAppPhone,
  stripHtmlToPlainText,
} from '../../utils/whatsappNotification';
import { calculateRegulationSla, RegulationSlaBadge } from '../RegulationSlaBadge';
import { CommandPalette } from '../CommandPalette';
import { StickyClinicalHeader } from '../../pages/MedicalRecords/StickyClinicalHeader';
import { DemandSupplyWidget } from '../../pages/Dashboard/components/DemandSupplyWidget';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { data: [] } }),
  },
}));

const mockAuthState = {
  permissions: ['admin:access', 'rooms:read', 'patients:read', 'regulation-operator:read'],
  activeProfile: { id: 'p-1', name: 'Administrador' },
};

vi.mock('../../store/useAuthStore', () => ({
  useAuthStore: (selector: any) => selector(mockAuthState),
}));

describe('Melhorias UX/UI & Fluxos SINPeP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('WhatsApp Notification com Preparo', () => {
    it('deve remover tags HTML e formatar link wa.me com DDI 55, chave e preparo', () => {
      expect(normalizeWhatsAppPhone('(83) 98888-0001')).toBe('5583988880001');
      expect(stripHtmlToPlainText('<p>Jejum de <b>8 horas</b>.</p>')).toBe('Jejum de 8 horas.');

      const payload = buildWhatsAppAppointmentUrl({
        id: 'req-1',
        protocolNumber: 'REG-2026-0100',
        status: 'AGENDADA',
        confirmationToken: 'SB-8K2A-94YT',
        scheduledDate: '2026-06-20',
        scheduledTime: '08:30',
        patient: { name: 'Paciente Fictício', phone: '(83) 98888-0001' },
        procedure: {
          name: 'Ultrassonografia Abdominal',
          preparationInstructions: '<p>Jejum absoluto de 8h.</p>',
        },
        executingHealthCenter: { name: 'Policlínica Fictícia' },
      } as any);

      expect(payload.hasPhone).toBe(true);
      expect(payload.url).toContain('https://wa.me/5583988880001?text=');
      expect(payload.message).toContain('SB-8K2A-94YT');
      expect(payload.message).toContain('Jejum absoluto de 8h.');
    });
  });

  describe('Indicadores de SLA na Regulação', () => {
    it('deve marcar URGENCIA > 48h como CRITICAL e ignorar solicitações já AGENDADAS', () => {
      const now = new Date('2026-06-20T12:00:00Z').getTime();
      const threeDaysAgo = new Date('2026-06-17T12:00:00Z').toISOString();

      const critical = calculateRegulationSla(threeDaysAgo, 'URGENCIA', 'PENDENTE_REGULACAO', now);
      expect(critical?.level).toBe('CRITICAL');
      expect(critical?.label).toContain('SLA +3d');

      const scheduled = calculateRegulationSla(threeDaysAgo, 'URGENCIA', 'AGENDADA', now);
      expect(scheduled).toBeNull();

      render(
        <RegulationSlaBadge
          createdAt={threeDaysAgo}
          priority="URGENCIA"
          status="PENDENTE_REGULACAO"
        />,
      );
      expect(screen.getByText(/SLA \+/i)).toBeInTheDocument();
    });
  });

  describe('CommandPalette (Ctrl+K)', () => {
    it('deve filtrar atalhos e navegar ao selecionar item', async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();

      render(
        <MemoryRouter>
          <CommandPalette isOpen={true} onClose={onClose} />
        </MemoryRouter>,
      );

      const input = screen.getByPlaceholderText(/buscar paciente/i);
      await user.type(input, 'Painel TV');
      await user.click(screen.getByText('Painel TV de Chamada'));

      expect(onClose).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/reception/tv');
    });
  });

  describe('StickyClinicalHeader (Prontuário)', () => {
    it('deve destacar alertas críticos de alergia, comorbidades e status de rascunho salvo', async () => {
      const onToggleHistory = vi.fn();
      const user = userEvent.setup();

      render(
        <StickyClinicalHeader
          patient={{ name: 'Paciente Teste Clínico', cns: '700000000000001', birthDate: '1980-01-01' }}
          anamnesis={{ allergies: 'Dipirona', isDiabetic: true, isOncological: true }}
          lastSavedAt="10:15:30"
          onToggleHistory={onToggleHistory}
        />,
      );

      expect(screen.getByText('ALERGIA: Dipirona')).toBeInTheDocument();
      expect(screen.getByText('Diabético')).toBeInTheDocument();
      expect(screen.getByText('Oncológico')).toBeInTheDocument();
      expect(screen.getByText('Rascunho salvo às 10:15:30')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /histórico clínico/i }));
      expect(onToggleHistory).toHaveBeenCalledTimes(1);
    });
  });

  describe('DemandSupplyWidget (Gargalos da Rede)', () => {
    it('deve exibir especialidade com déficit crítico e link direto para criar escala', () => {
      render(
        <MemoryRouter>
          <DemandSupplyWidget
            topSpecialties={[{ name: 'Dermatologia', count: 25 }]}
            isLoading={false}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText('Dermatologia')).toBeInTheDocument();
      expect(screen.getByText('25 aguardando')).toBeInTheDocument();
      expect(screen.getByText('Déficit Crítico')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /ofertar vagas/i })).toHaveAttribute(
        'href',
        '/schedules/new?specialty=Dermatologia',
      );
    });
  });
});

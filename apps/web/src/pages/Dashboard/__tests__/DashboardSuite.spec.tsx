import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Dashboard } from '../index';
import { NoticeBoard } from '../components/NoticeBoard';
import { DemandSupplyWidget } from '../components/DemandSupplyWidget';
import { AdminDashboard } from '../components/AdminDashboard';
import { CoordinatorDashboard } from '../components/CoordinatorDashboard';
import { DoctorDashboard } from '../components/DoctorDashboard';
import { ReceptionistDashboard } from '../components/ReceptionistDashboard';
import { SolicitorDashboard } from '../components/SolicitorDashboard';
import {
  useDashboardSummary,
  useDashboardNotices,
  useCreateNotice,
  useUpdateNotice,
  useDeleteNotice,
} from '../../../hooks/useDashboard';
import { setTestAuth } from '../../../test/test-utils';

vi.mock('../../../hooks/useDashboard', () => ({
  useDashboardSummary: vi.fn(),
  useDashboardNotices: vi.fn(),
  useCreateNotice: vi.fn(),
  useUpdateNotice: vi.fn(),
  useDeleteNotice: vi.fn(),
}));

describe('Dashboard & Widgets Suite', () => {
  const mockCreate = vi.fn().mockResolvedValue({});
  const mockUpdate = vi.fn().mockResolvedValue({});
  const mockDelete = vi.fn().mockResolvedValue({});

  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'], activeProfile: { id: 'p1', name: 'Administrador' } });
    vi.mocked(useDashboardSummary).mockReturnValue({
      data: {
        profile: 'ADMIN',
        kpis: {
          totalPatients: 100,
          activePatients: 90,
          totalRequests: 50,
          pendingRegulation: 10,
          waitingList: 12,
          scheduledMonth: 25,
          returnedRequests: 3,
          todayTotal: 8,
          todayAttended: 5,
          todayWaiting: 3,
          activeDoctors: 6,
          activeUnits: 4,
          completedToday: 4,
          pendingEvaluation: 7,
          scheduledToday: 9,
          occupancyRate: 75,
        },
        charts: {
          topSpecialties: [{ name: 'Cardiologia', count: 25 }, { name: 'Ortopedia', count: 7 }, { name: 'Clínica', count: 2 }],
          requestsByStatus: [{ status: 'AGENDADO', count: 10 }],
        },
        alerts: [{ id: 'a1', title: 'Alerta 1', message: 'Desc', severity: 'HIGH' }],
        recentItems: [
          { id: 'r1', protocolNumber: 'REG-1', patientName: 'Ana', procedureName: 'ECG', status: 'AGENDADO', createdAt: '2026-05-01T10:00:00Z' },
        ],
        recentScheduled: [
          { id: 's1', patientName: 'João', procedureName: 'Raio-X', scheduledDate: '2026-05-02', scheduledTime: '08:00', executingUnit: 'Policlínica' },
        ],
        todayFlow: { scheduled: 10, arrived: 6, inService: 2, completed: 3, absent: 1 },
        activeSchedules: [{ id: 'sc1', doctorName: 'Dr. A', specialty: 'Cardio', startTime: '08:00', endTime: '12:00', booked: 5, total: 10 }],
        activeRooms: [{ id: 'rm1', name: 'Sala 1', number: '01', doctorName: 'Dr. A' }],
        doctorInfo: { name: 'Dr. A', crm: '1234', crmState: 'PB', specialties: ['Cardiologia'] },
        recentRecords: [{ id: 'mr1', patientName: 'Maria', recordDate: '2026-05-01T10:00:00Z', cid10: 'I10' }],
      },
      isLoading: false,
    } as any);
    vi.mocked(useDashboardNotices).mockReturnValue({
      data: [
        {
          id: 'n1',
          title: 'Aviso Urgente',
          content: 'Conteúdo urgente',
          type: 'URGENT',
          scope: 'GLOBAL',
          authorId: 'user-1',
          isPinned: true,
          isActive: true,
          createdAt: '2026-05-01T10:00:00Z',
          updatedAt: '2026-05-01T10:00:00Z',
          authorName: 'Admin',
        },
        {
          id: 'n2',
          title: 'Aviso Atenção',
          content: 'Conteúdo atenção',
          type: 'WARNING',
          scope: 'HEALTH_CENTER',
          healthCenterName: 'UBS Sul',
          authorId: 'other',
          isPinned: false,
          isActive: true,
          createdAt: '2026-05-01T11:00:00Z',
          updatedAt: '2026-05-01T11:00:00Z',
          authorName: 'Coord',
        },
      ],
      isLoading: false,
    } as any);
    vi.mocked(useCreateNotice).mockReturnValue({ mutateAsync: mockCreate, isPending: false } as any);
    vi.mocked(useUpdateNotice).mockReturnValue({ mutateAsync: mockUpdate, isPending: false } as any);
    vi.mocked(useDeleteNotice).mockReturnValue({ mutateAsync: mockDelete, isPending: false } as any);
  });

  it('renders Dashboard routing across all 6 user profiles', () => {
    const profiles = [
      'Administrador',
      'Regulador Municipal',
      'Solicitante (UBS)',
      'Coordenador de Unidade',
      'Médico',
      'Recepcionista',
      'Outro',
    ];

    for (const name of profiles) {
      setTestAuth({ permissions: ['admin:access'], activeProfile: { id: 'p', name } });
      const { unmount } = render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>,
      );
      expect(screen.getByText('Mural de Avisos & Comunicados')).toBeInTheDocument();
      unmount();
    }
  });

  it('NoticeBoard opens create/edit modal, submits notice, and deletes notice', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <MemoryRouter>
        <NoticeBoard />
      </MemoryRouter>,
    );

    expect(screen.getByText('Aviso Urgente')).toBeInTheDocument();
    expect(screen.getByText('Aviso Atenção')).toBeInTheDocument();

    // Open create modal
    fireEvent.click(screen.getByRole('button', { name: /publicar comunicado/i }));
    fireEvent.change(screen.getByPlaceholderText(/escala emergencial/i), { target: { value: 'Novo Aviso' } });
    fireEvent.change(screen.getByPlaceholderText(/descreva as instruções/i), { target: { value: 'Texto do aviso' } });
    fireEvent.click(screen.getAllByRole('button', { name: /publicar comunicado/i })[1]);

    await waitFor(() => expect(mockCreate).toHaveBeenCalled());

    // Edit existing notice
    fireEvent.click(screen.getAllByTitle('Editar comunicado')[0]);
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

    // Delete notice
    fireEvent.click(screen.getAllByTitle('Excluir comunicado')[0]);
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('n1'));

    confirmSpy.mockRestore();
  });

  it('DemandSupplyWidget renders critical, warning, and stable tiers and returns null when empty', () => {
    const { rerender, container } = render(
      <MemoryRouter>
        <DemandSupplyWidget topSpecialties={[]} />
      </MemoryRouter>,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <MemoryRouter>
        <DemandSupplyWidget
          topSpecialties={[
            { name: 'Cardiologia', count: 25 },
            { name: 'Ortopedia', count: 7 },
            { name: 'Pediatria', count: 2 },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Déficit Crítico')).toBeInTheDocument();
    expect(screen.getByText('Atenção')).toBeInTheDocument();
    expect(screen.getByText('Fluxo Estável')).toBeInTheDocument();
  });

  it('renders loading states of all role dashboards cleanly', () => {
    const components = [
      <AdminDashboard key="a" summary={undefined} isLoading={true} />,
      <CoordinatorDashboard key="c" summary={undefined} isLoading={true} />,
      <DoctorDashboard key="d" summary={undefined} isLoading={true} />,
      <ReceptionistDashboard key="r" summary={undefined} isLoading={true} />,
      <SolicitorDashboard key="s" summary={undefined} isLoading={true} />,
    ];
    for (const comp of components) {
      const { unmount } = render(<MemoryRouter>{comp}</MemoryRouter>);
      unmount();
    }
  });
});

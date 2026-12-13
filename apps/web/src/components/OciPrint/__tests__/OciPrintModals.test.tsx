import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OciApacPrintModal } from '../OciApacPrintModal';
import { OciCounterReferralPrintModal } from '../OciCounterReferralPrintModal';
import { OciRequestPrintModal } from '../OciRequestPrintModal';
import { OciItineraryPrintModal } from '../OciItineraryPrintModal';
import type { OciEpisode } from '../../../services/oci';

vi.mock('../../../hooks/useMunicipalityBranding', () => ({
  useMunicipalityBranding: () => ({
    branding: {
      name: 'São Bento – PB',
      department: 'SECRETARIA MUNICIPAL DE SAÚDE',
      coatOfArmsUrl: '/brasao-sao-bento.png',
    },
  }),
}));

const mockEpisode: OciEpisode = {
  id: 'ep-1',
  protocolNumber: 'OCI-2026-0042',
  patientId: 'p-1',
  ociDefinitionId: 'def-1',
  parentEpisodeId: null,
  regulationRequestId: null,
  executionScope: 'MUNICIPAL',
  requestingHealthCenterId: 'hc-1',
  executingHealthCenterId: 'hc-2',
  externalExecutingUnitName: null,
  externalExecutingUnitCnes: null,
  sisregKey: 'SIS-999',
  status: 'CONCLUIDA',
  cid10Primary: 'I10',
  cid10Secondary: 'E11',
  cid10Associated: null,
  clinicalHypothesis: 'Hipertensão refratária',
  clinicalJustification: 'PA elevada apesar de terapia tripla.',
  conservativeTreatmentNotes: null,
  requestedByUserId: 'u-1',
  authorizedByUserId: 'u-2',
  authorizedAt: '2026-12-12T10:00:00.000Z',
  apacNumber: '2526200014891',
  apacStartCompetency: '2026-12',
  apacEndCompetency: '2027-01',
  slaDeadlineDate: '2027-02-10',
  firstConsultationDate: '2026-12-16',
  returnConsultationDate: '2027-01-08',
  outcomeType: 'ALTA_APS',
  outcomeDetails: null,
  counterReferralOrientations: 'Manter medicação e acompanhar na UBS.',
  concludedAt: '2027-01-08T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
  definition: {
    id: 'def-1',
    sigtapCode: '0902010026',
    formattedCode: '09.02.01.002-6',
    name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'MUNICIPAL',
    slaDays: 60,
    apacValidityCompetencies: 2,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '200.00',
    clinicalCriteria: ['PA refratária'],
    attentionNotes: ['Maiores de 18 anos'],
    attachNotes: '* ANEXAR FICHA DE AUTORIZAÇÃO DO SISREG',
    isActive: true,
    procedures: [
      {
        id: 'dp-1',
        ociDefinitionId: 'def-1',
        sigtapCode: '0301010072',
        name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
        category: 'CONSULTA',
        isMandatory: true,
        maxQuantity: 2,
        sortOrder: 1,
      },
      {
        id: 'dp-2',
        ociDefinitionId: 'def-1',
        sigtapCode: '0211020036',
        name: 'ELETROCARDIOGRAMA',
        category: 'EXAME',
        isMandatory: true,
        maxQuantity: 1,
        sortOrder: 2,
      },
    ],
  },
  patient: {
    id: 'p-1',
    name: 'MARIA AUXILIADORA DOS SANTOS',
    cpf: '04581293410',
    cns: '700005388055404',
    birthDate: '1964-05-14T00:00:00.000Z',
    gender: 'Feminino',
    address: 'RUA CENTRO, 215',
    phone: '(83) 99912-4480',
  },
  requestingHealthCenter: {
    id: 'hc-1',
    name: 'UBS DR. JOSÉ RAMALHO',
    cnes: '2345678',
  },
  executingHealthCenter: {
    id: 'hc-2',
    name: 'POLICLÍNICA MUNICIPAL DE SÃO BENTO',
    cnes: '2345001',
  },
  items: [
    {
      id: 'it-1',
      episodeId: 'ep-1',
      definitionProcedureId: 'dp-1',
      sigtapCode: '0301010072',
      procedureName: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
      category: 'CONSULTA',
      isMandatory: true,
      quantity: 2,
      status: 'REALIZADO',
      medicalRecordId: null,
      performedAt: '2026-12-16',
      scheduledDate: '2026-12-16',
      scheduledTime: '08:30',
      executingUnitName: 'POLICLÍNICA MUNICIPAL DE SÃO BENTO',
      preparationNotes: 'Trazer exames anteriores.',
      resultSummary: 'Consulta realizada',
      excludeFromBpa: true,
    },
  ],
  sla: { daysElapsed: 20, daysRemaining: 40, semaphore: 'VERDE' },
};

describe('OCI Official A4 Print Modals', () => {
  it('renders OciApacPrintModal with official SUS logo, mandatory CPF warning, APAC number and interactive zoom', () => {
    render(<OciApacPrintModal isOpen={true} onClose={() => {}} episode={mockEpisode} />);
    expect(screen.getByText(/LAUDO PARA SOLICITAÇÃO\/AUTORIZAÇÃO DE/i)).toBeTruthy();
    const susLogo = screen.getByAltText(/Logo SUS/i) as HTMLImageElement;
    expect(susLogo.src).toContain('logo_sus_preto.png');
    expect(screen.getByText(/INSERIR O CPF \(OBRIGATÓRIO\)/i)).toBeTruthy();
    expect(screen.getByText(/2526200014891/)).toBeTruthy();
    expect(screen.getByText(/12\/2026 a 01\/2027/)).toBeTruthy();
    expect(screen.getByText('100%')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Aumentar zoom/i));
    expect(screen.getByText('110%')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Controle dinâmico de zoom/i), { target: { value: '160' } });
    expect(screen.getByText('160%')).toBeTruthy();
  });

  it('renders OciCounterReferralPrintModal with municipality coat of arms and UBS orientations', () => {
    render(<OciCounterReferralPrintModal isOpen={true} onClose={() => {}} episode={mockEpisode} />);
    expect(screen.getAllByText(/FICHA DE CONTRARREFERÊNCIA/i).length).toBeGreaterThan(0);
    expect(screen.getByAltText(/Brasão do Município/i)).toBeTruthy();
    expect(screen.getByText(/Manter medicação e acompanhar na UBS\./i)).toBeTruthy();
  });

  it('renders OciRequestPrintModal with mandatory procedures and municipal badge', () => {
    render(<OciRequestPrintModal isOpen={true} onClose={() => {}} episode={mockEpisode} />);
    expect(screen.getAllByText(/FICHA DE SOLICITAÇÃO/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/ELETROCARDIOGRAMA/i)).toBeTruthy();
    expect(screen.getAllByText(/MUNICIPAL/i).length).toBeGreaterThan(0);
  });

  it('renders OciItineraryPrintModal with scheduled time, preparation notes and coat of arms', () => {
    render(<OciItineraryPrintModal isOpen={true} onClose={() => {}} episode={mockEpisode} />);
    expect(screen.getByText(/CARTÃO DE ITINERÁRIO DO CUIDADO/i)).toBeTruthy();
    expect(screen.getByText(/08:30/)).toBeTruthy();
    expect(screen.getByText(/Trazer exames anteriores\./i)).toBeTruthy();
    expect(screen.getByAltText(/Brasão do Município/i)).toBeTruthy();
  });
});

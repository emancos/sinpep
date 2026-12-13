import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CreateOciEpisodePage } from '../CreateOciEpisodePage';
import { ociService } from '../../../services/oci';
import api from '../../../services/api';

vi.mock('../../../services/api', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('../../../services/oci', () => ({
  ociService: {
    listDefinitions: vi.fn(),
    createEpisode: vi.fn(),
  },
}));

const mockDefinitions = [
  {
    id: 'def-cardio-1',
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
    clinicalCriteria: ['Pressão arterial refratária ao tratamento medicamentoso.'],
    attentionNotes: ['Maiores de 18 anos'],
    attachNotes: '* ANEXAR LAUDOS',
    isActive: true,
    procedures: [
      {
        id: 'p1',
        ociDefinitionId: 'def-cardio-1',
        sigtapCode: '0301010072',
        name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
        category: 'CONSULTA',
        isMandatory: true,
        maxQuantity: 2,
        sortOrder: 1,
      },
      {
        id: 'p2',
        ociDefinitionId: 'def-cardio-1',
        sigtapCode: '0211020036',
        name: 'ELETROCARDIOGRAMA',
        category: 'EXAME',
        isMandatory: true,
        maxQuantity: 1,
        sortOrder: 2,
      },
    ],
  },
];

describe('CreateOciEpisodePage (Step 1 Form -> Step 2 Review -> Back to Edit)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    (ociService.listDefinitions as any).mockResolvedValue(mockDefinitions);
    (ociService.createEpisode as any).mockResolvedValue({ id: 'ep-created-1' });
    (api.get as any).mockImplementation((url: string, opts?: any) => {
      if (url === '/cid10/search') {
        const q = String(opts?.params?.q || '').toUpperCase();
        if (q.includes('I10')) {
          return Promise.resolve({
            data: [{ id: 'c1', code: 'I10', description: 'Hipertensão essencial (primária)' }],
          });
        }
        if (q.includes('E11')) {
          return Promise.resolve({
            data: [{ id: 'c2', code: 'E11', description: 'Diabetes mellitus não-insulino-dependente' }],
          });
        }
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('transitions to review step, allows returning to edit while preserving fields, and submits on confirm', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/oci/new',
            state: {
              preselectedPatient: {
                id: 'pat-1',
                name: 'MARIA AUXILIADORA DOS SANTOS',
                cpf: '04581293410',
                gender: 'Feminino',
              },
            },
          },
        ]}
      >
        <Routes>
          <Route path="/oci/new" element={<CreateOciEpisodePage />} />
          <Route path="/oci/:id" element={<div>Detalhes da OCI Criada</div>} />
          <Route path="/oci" element={<div>Lista de OCIs</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/MARIA AUXILIADORA DOS SANTOS/i)).toBeTruthy();
      expect(screen.getByText(/09\.02\.01\.002-6/i)).toBeTruthy();
    });

    // Preenche Etapa 1 — busca CID-10 Principal no banco
    fireEvent.change(screen.getByPlaceholderText(/Buscar CID-10 principal/i), {
      target: { value: 'I10' },
    });
    await waitFor(() => {
      expect(screen.getByText(/Hipertensão essencial \(primária\)/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByText(/Hipertensão essencial \(primária\)/i));

    // Busca CID-10 Secundário no banco
    fireEvent.change(screen.getByPlaceholderText(/Buscar CID-10 secundário/i), {
      target: { value: 'E11' },
    });
    await waitFor(() => {
      expect(screen.getByText(/Diabetes mellitus não-insulino-dependente/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByText(/Diabetes mellitus não-insulino-dependente/i));

    fireEvent.change(screen.getByPlaceholderText(/Descreva a hipótese diagnóstica/i), {
      target: { value: 'Hipertensão refratária' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Sinais, sintomas, tempo de evolução/i), {
      target: { value: 'Duas medidas elevadas em dias distintos com terapia tripla.' },
    });

    // Avança para Etapa 2 (Revisão)
    fireEvent.click(screen.getByRole('button', { name: /Revisar Solicitação/i }));

    await waitFor(() => {
      expect(screen.getByText(/Revisão da Solicitação de OCI/i)).toBeTruthy();
      expect(screen.getByText(/I10 — Hipertensão essencial \(primária\)/i)).toBeTruthy();
      expect(screen.getByText(/E11 — Diabetes mellitus não-insulino-dependente/i)).toBeTruthy();
      expect(screen.getByText(/Hipertensão refratária/i)).toBeTruthy();
      expect(screen.getByText(/045\.812\.934-10/i)).toBeTruthy();
    });

    // Volta para correção
    fireEvent.click(screen.getByRole('button', { name: /Voltar para Correção/i }));

    await waitFor(() => {
      const hypInput = screen.getByPlaceholderText(
        /Descreva a hipótese diagnóstica/i,
      ) as HTMLInputElement;
      expect(hypInput.value).toBe('Hipertensão refratária');
    });

    // Corrige hipótese e volta à revisão
    fireEvent.change(screen.getByPlaceholderText(/Descreva a hipótese diagnóstica/i), {
      target: { value: 'HAS refratária com dispneia aos esforços' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Revisar Solicitação/i }));

    await waitFor(() => {
      expect(screen.getByText(/HAS refratária com dispneia aos esforços/i)).toBeTruthy();
    });

    // Confirma e envia
    fireEvent.click(screen.getByRole('button', { name: /Confirmar e Abrir Episódio OCI/i }));

    await waitFor(() => {
      expect(ociService.createEpisode).toHaveBeenCalledWith(
        expect.objectContaining({
          patientId: 'pat-1',
          ociDefinitionId: 'def-cardio-1',
          cid10Primary: 'I10',
          cid10Secondary: 'E11',
          clinicalHypothesis: 'HAS refratária com dispneia aos esforços',
        }),
      );
      expect(screen.getByText(/Detalhes da OCI Criada/i)).toBeTruthy();
    });
  });
});

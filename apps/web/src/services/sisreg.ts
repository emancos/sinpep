import api from './api';

export interface SisregPatientData {
  nome: string;
  cns: string;
  cpf?: string;
  dataNascimento: string; // usually DD/MM/YYYY
  gender?: string;
  address?: {
    zipCode?: string;
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
  };
}

export const fetchPatientFromSisreg = async (cpf: string): Promise<SisregPatientData> => {
  const response = await api.get(`/sisreg/patients/${cpf}`);
  return response.data;
};

export const fetchProcedimentos = async (cns: string) => {
  const response = await api.get('/sisreg/procedimentos', {
    params: { cns },
  });
  return response.data;
};

export const fetchCentrais = async (pa: string) => {
  const response = await api.get('/sisreg/centrais', {
    params: { pa },
  });
  return response.data;
};

export const fetchItensGrupo = async (payload: any) => {
  const response = await api.post('/sisreg/itens-grupo', payload);
  return response.data;
};

export const verificarVagas = async (payload: any) => {
  const response = await api.post('/sisreg/verificar-vagas', payload);
  return response.data;
};

export const confirmarSolicitacao = async (payload: any) => {
  const response = await api.post('/sisreg/confirmar', payload);
  return response.data;
};

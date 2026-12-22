import api from './api';

export interface Cid10Data {
  code: string;
  description: string;
}

export const searchCids = async (term: string): Promise<Cid10Data[]> => {
  const response = await api.get('/cids', {
    params: { search: term },
  });
  return response.data;
};

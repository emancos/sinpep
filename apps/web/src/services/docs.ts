import api from './api';

export interface FlowDocSummary {
  slug: string;
  title: string;
  category: string;
  summary: string;
  slideCount: number;
}

export const docsService = {
  async listFlowDocs(): Promise<FlowDocSummary[]> {
    const { data } = await api.get('/docs');
    return data;
  },

  async getFlowDocHtml(slug: string): Promise<string> {
    const { data } = await api.get(`/docs/${encodeURIComponent(slug)}`, {
      responseType: 'text',
    });
    return data;
  },
};

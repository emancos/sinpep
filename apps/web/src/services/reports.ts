import api from './api';

const downloadBlob = (blob: Blob, defaultFilename: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 100);
};

export const reportsService = {
  getEpidemiological: async () => {
    const { data } = await api.get('/reports/epidemiological');
    return data;
  },
  getOperational: async () => {
    const { data } = await api.get('/reports/operational');
    return data;
  },
  getProcedures: async () => {
    const { data } = await api.get('/reports/procedures');
    return data;
  },
  getPharmacy: async () => {
    const { data } = await api.get('/reports/pharmacy');
    return data;
  },
  getRegulation: async (params?: any) => {
    const { data } = await api.get('/reports/regulation', { params });
    return data;
  },
  getSolicitor: async (params?: any) => {
    const { data } = await api.get('/reports/solicitor', { params });
    return data;
  },
  getUnitOperational: async (params?: any) => {
    const { data } = await api.get('/reports/unit-operational', { params });
    return data;
  },
  getDoctorProduction: async (params?: any) => {
    const { data } = await api.get('/reports/doctor-production', { params });
    return data;
  },
  getReceptionAttendance: async (params?: any) => {
    const { data } = await api.get('/reports/reception-attendance', { params });
    return data;
  },

  /**
   * Exporta o relatório oficial em PDF ou CSV com download direto
   */
  exportReport: async (reportType: string, params: Record<string, any> = {}, defaultFilename: string) => {
    const res = await api.get(`/reports/${reportType}/export`, {
      params,
      responseType: 'blob',
    });

    let filename = defaultFilename;
    const disposition = res.headers['content-disposition'];
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename="?([^"]+)"?/);
      if (match && match[1]) filename = match[1];
    }

    downloadBlob(new Blob([res.data]), filename);
  },
};

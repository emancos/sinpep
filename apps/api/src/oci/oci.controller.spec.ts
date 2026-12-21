import { OciController } from './oci.controller';

describe('OciController', () => {
  const createMockService = () => ({
    listDefinitions: jest.fn().mockResolvedValue([]),
    updateDefinitionScope: jest.fn().mockResolvedValue({ id: 'def-1' }),
    getKanbanBoard: jest.fn().mockResolvedValue({ columns: [], summary: {} }),
    listAvailableSlots: jest.fn().mockResolvedValue([]),
    getPmaeIndicators: jest.fn().mockResolvedValue({}),
    listParTargets: jest.fn().mockResolvedValue({ items: [] }),
    upsertParTarget: jest.fn().mockResolvedValue({ id: 't1' }),
    listApacNumbers: jest.fn().mockResolvedValue({ items: [] }),
    importApacRangeTxt: jest.fn().mockResolvedValue({ insertedCount: 1 }),
    listEpisodes: jest.fn().mockResolvedValue({ items: [], summary: {} }),
    getActiveEpisodesForPatient: jest.fn().mockResolvedValue([]),
    getEpisodeById: jest.fn().mockResolvedValue({ id: 'ep1' }),
    createEpisode: jest.fn().mockResolvedValue({ id: 'ep1' }),
    authorizeEpisode: jest.fn().mockResolvedValue({ id: 'ep1' }),
    updateEpisodeItem: jest.fn().mockResolvedValue({ id: 'ep1' }),
    scheduleEpisodeItem: jest.fn().mockResolvedValue({ id: 'ep1' }),
    recordItemAbsence: jest.fn().mockResolvedValue({ id: 'ep1' }),
    transitionEpisodeStatus: jest.fn().mockResolvedValue({ id: 'ep1' }),
    billEpisodeApac: jest.fn().mockResolvedValue({ id: 'ep1' }),
    concludeEpisode: jest.fn().mockResolvedValue({ id: 'ep1' }),
    updateEpisode: jest.fn().mockResolvedValue({ id: 'ep1' }),
    deleteEpisode: jest.fn().mockResolvedValue({ deleted: true }),
    assignEpisodeApacNumber: jest.fn().mockResolvedValue({ id: 'ep1' }),
    addEpisodeAuthorization: jest.fn().mockResolvedValue({ id: 'ep1' }),
    deleteEpisodeAuthorization: jest.fn().mockResolvedValue({ id: 'ep1' }),
    uploadEpisodeAttachment: jest.fn().mockResolvedValue({ id: 'att1' }),
    getEpisodeAttachmentFile: jest.fn().mockResolvedValue({
      stream: { pipe: jest.fn() },
      mimeType: 'application/pdf',
      fileName: 'laudo teste.pdf',
    }),
    deleteEpisodeAttachment: jest.fn().mockResolvedValue({ deleted: true }),
  });

  const req = { user: { id: 'u1', activeProfileName: 'Administrador' } } as any;

  it('should delegate catalog, kanban, slots, indicators, PAR targets, and APAC endpoints', async () => {
    const svc = createMockService();
    const ctrl = new OciController(svc as any);

    await ctrl.listDefinitions('CARDIOLOGIA', 'MUNICIPAL', 'cardio', 'true');
    expect(svc.listDefinitions).toHaveBeenCalledWith({
      specialtyArea: 'CARDIOLOGIA',
      scope: 'MUNICIPAL',
      search: 'cardio',
      onlyActive: false,
    });

    await ctrl.updateDefinitionScope(req, 'def-1', { defaultExecutionScope: 'MUNICIPAL' });
    expect(svc.updateDefinitionScope).toHaveBeenCalledWith(req.user, 'def-1', {
      defaultExecutionScope: 'MUNICIPAL',
    });

    await ctrl.getKanbanBoard('MUNICIPAL', 'CARDIOLOGIA', 'VERMELHO', 'joao');
    expect(svc.getKanbanBoard).toHaveBeenCalledWith({
      executionScope: 'MUNICIPAL',
      specialtyArea: 'CARDIOLOGIA',
      slaSemaphore: 'VERMELHO',
      search: 'joao',
    });

    await ctrl.listAvailableSlots('2026-12-01', '2026-12-31', 'hc1', 'dr', 'CARDIOLOGIA', '0201', 'ECG', 'EXAME', 'true');
    expect(svc.listAvailableSlots).toHaveBeenCalledWith(
      expect.objectContaining({ showAll: true, category: 'EXAME' }),
    );

    await ctrl.getPmaeIndicators('2026-12', 'MUNICIPAL', 'CARDIOLOGIA');
    expect(svc.getPmaeIndicators).toHaveBeenCalledWith({
      competency: '2026-12',
      executionScope: 'MUNICIPAL',
      specialtyArea: 'CARDIOLOGIA',
    });

    await ctrl.listParTargets('2026-12');
    expect(svc.listParTargets).toHaveBeenCalledWith('2026-12');

    await ctrl.upsertParTarget(req, { ociDefinitionId: 'd1', competency: '2026-12', plannedQuantity: 10, offeredSlots: 10 });
    expect(svc.upsertParTarget).toHaveBeenCalled();

    await ctrl.listApacNumbers(req, 'DISPONIVEL', '2526', '50');
    expect(svc.listApacNumbers).toHaveBeenCalledWith(req.user, {
      status: 'DISPONIVEL',
      search: '2526',
      limit: 50,
    });

    await ctrl.listApacNumbers(req);
    expect(svc.listApacNumbers).toHaveBeenCalledWith(req.user, {
      status: undefined,
      search: undefined,
      limit: undefined,
    });

    const mockFile = { originalname: 'faixa.txt' } as any;
    await ctrl.importApacRangeTxt(req, mockFile);
    expect(svc.importApacRangeTxt).toHaveBeenCalledWith(req.user, mockFile);
  });

  it('should delegate episode lifecycle, items, authorizations, and attachments endpoints', async () => {
    const svc = createMockService();
    const ctrl = new OciController(svc as any);

    await ctrl.listEpisodes('SOLICITADA', 'MUNICIPAL', 'CARDIOLOGIA', 'p1', 'abc');
    expect(svc.listEpisodes).toHaveBeenCalledWith({
      status: 'SOLICITADA',
      executionScope: 'MUNICIPAL',
      specialtyArea: 'CARDIOLOGIA',
      patientId: 'p1',
      search: 'abc',
    });

    await ctrl.getActiveForPatient('p1');
    expect(svc.getActiveEpisodesForPatient).toHaveBeenCalledWith('p1');

    await ctrl.getEpisodeById('ep1');
    expect(svc.getEpisodeById).toHaveBeenCalledWith('ep1');

    await ctrl.createEpisode(req, { patientId: 'p1' } as any);
    expect(svc.createEpisode).toHaveBeenCalledWith(req.user, { patientId: 'p1' });

    await ctrl.authorizeEpisode(req, 'ep1', {} as any);
    expect(svc.authorizeEpisode).toHaveBeenCalledWith(req.user, 'ep1', {});

    await ctrl.updateEpisodeItem('ep1', 'it1', { status: 'REALIZADO' } as any);
    expect(svc.updateEpisodeItem).toHaveBeenCalledWith('ep1', 'it1', { status: 'REALIZADO' });

    await ctrl.scheduleEpisodeItem(req, 'ep1', 'it1', { scheduledDate: '2026-12-20' } as any);
    expect(svc.scheduleEpisodeItem).toHaveBeenCalledWith(req.user, 'ep1', 'it1', {
      scheduledDate: '2026-12-20',
    });

    await ctrl.recordItemAbsence('ep1', 'it1', { reason: 'Faltou' });
    expect(svc.recordItemAbsence).toHaveBeenCalledWith('ep1', 'it1', { reason: 'Faltou' });

    await ctrl.transitionEpisodeStatus('ep1', { status: 'AUTORIZADA' } as any);
    expect(svc.transitionEpisodeStatus).toHaveBeenCalledWith('ep1', { status: 'AUTORIZADA' });

    await ctrl.billEpisodeApac(req, 'ep1', {});
    expect(svc.billEpisodeApac).toHaveBeenCalledWith(req.user, 'ep1', {});

    await ctrl.concludeEpisode(req, 'ep1', { outcomeType: 'ALTA_APS' } as any);
    expect(svc.concludeEpisode).toHaveBeenCalledWith(req.user, 'ep1', { outcomeType: 'ALTA_APS' });

    await ctrl.updateEpisode(req, 'ep1', { clinicalHypothesis: 'Nova' } as any);
    expect(svc.updateEpisode).toHaveBeenCalledWith(req.user, 'ep1', { clinicalHypothesis: 'Nova' });

    await ctrl.deleteEpisode(req, 'ep1');
    expect(svc.deleteEpisode).toHaveBeenCalledWith(req.user, 'ep1');

    await ctrl.assignEpisodeApacNumber(req, 'ep1', { apacNumber: '252670087701-9' });
    expect(svc.assignEpisodeApacNumber).toHaveBeenCalledWith(req.user, 'ep1', {
      apacNumber: '252670087701-9',
    });

    await ctrl.addEpisodeAuthorization(req, 'ep1', { sisregKey: '123' } as any);
    expect(svc.addEpisodeAuthorization).toHaveBeenCalledWith(req.user, 'ep1', { sisregKey: '123' });

    await ctrl.deleteEpisodeAuthorization(req, 'ep1', 'auth1');
    expect(svc.deleteEpisodeAuthorization).toHaveBeenCalledWith(req.user, 'ep1', 'auth1');

    const mockFile = { originalname: 'laudo.pdf' } as any;
    await ctrl.uploadEpisodeAttachment(req, 'ep1', mockFile, { category: 'OUTRO' });
    expect(svc.uploadEpisodeAttachment).toHaveBeenCalledWith(req.user, 'ep1', mockFile, {
      category: 'OUTRO',
    });

    const mockRes = { setHeader: jest.fn() } as any;
    await ctrl.getEpisodeAttachmentFile('ep1', 'att1', mockRes);
    expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
    expect(mockRes.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'inline; filename="laudo%20teste.pdf"',
    );
    expect(mockRes.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');

    await ctrl.deleteEpisodeAttachment(req, 'ep1', 'att1');
    expect(svc.deleteEpisodeAttachment).toHaveBeenCalledWith(req.user, 'ep1', 'att1');
  });
});

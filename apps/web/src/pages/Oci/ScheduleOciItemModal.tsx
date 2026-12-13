import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Clock, X, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ociService, type OciAvailableSlot, type OciEpisodeItem } from '../../services/oci';
import { formatDateShortBR } from '../../components/OciPrint/OciPrintUtils';

interface ScheduleOciItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  episodeId: string;
  item: OciEpisodeItem | null;
  specialtyArea?: string;
  defaultUnitName?: string;
  onScheduled: () => void;
}

export const ScheduleOciItemModal: React.FC<ScheduleOciItemModalProps> = ({
  isOpen,
  onClose,
  episodeId,
  item,
  specialtyArea,
  defaultUnitName,
  onScheduled,
}) => {
  const [mode, setMode] = useState<'SLOT' | 'MANUAL'>('SLOT');
  const [slots, setSlots] = useState<OciAvailableSlot[]>([]);
  const [slotSearch, setSlotSearch] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [manualDate, setManualDate] = useState('');
  const [manualTime, setManualTime] = useState('08:00');
  const [unitName, setUnitName] = useState('');
  const [preparationNotes, setPreparationNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !item) return;
    setError('');
    setSelectedSlotId(item.scheduleSlotId || '');
    setManualDate(item.scheduledDate || '');
    setManualTime(item.scheduledTime || '08:00');
    setUnitName(item.executingUnitName || defaultUnitName || '');
    setPreparationNotes(item.preparationNotes || '');

    setLoadingSlots(true);
    ociService
      .listAvailableSlots({
        search: slotSearch || undefined,
        specialtyArea: specialtyArea || undefined,
        procedureCode: item.sigtapCode,
        procedureName: item.procedureName,
        category: item.category,
      })
      .then((res) => {
        setSlots(res);
        setMode(res.length === 0 ? 'MANUAL' : 'SLOT');
      })
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [isOpen, item, specialtyArea, defaultUnitName]);

  const handleSearchSlots = async () => {
    if (!item) return;
    setLoadingSlots(true);
    try {
      const res = await ociService.listAvailableSlots({
        search: slotSearch || undefined,
        specialtyArea: specialtyArea || undefined,
        procedureCode: item.sigtapCode,
        procedureName: item.procedureName,
        category: item.category,
      });
      setSlots(res);
    } finally {
      setLoadingSlots(false);
    }
  };

  if (!isOpen || !item) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'SLOT' && !selectedSlotId) {
      setError('Selecione um horário disponível na agenda ou alterne para Agendamento Manual.');
      return;
    }
    if (mode === 'MANUAL' && !manualDate) {
      setError('Informe a data do agendamento.');
      return;
    }

    setSubmitting(true);
    try {
      await ociService.scheduleEpisodeItem(episodeId, item.id, {
        scheduleSlotId: mode === 'SLOT' ? selectedSlotId : undefined,
        scheduledDate: mode === 'MANUAL' ? manualDate : undefined,
        scheduledTime: mode === 'MANUAL' ? manualTime : undefined,
        executingUnitName: unitName || undefined,
        preparationNotes: preparationNotes || undefined,
      });
      onScheduled();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao agendar procedimento.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9998] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Agendamento Coordenado (Combo NGC)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {item.sigtapCode} — {item.procedureName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Seletor de Modo */}
          <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('SLOT')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition ${
                mode === 'SLOT'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Vaga nas Escalas SINPEP ({slots.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('MANUAL')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition ${
                mode === 'MANUAL'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Agendamento Manual / Externo
            </button>
          </div>

          {mode === 'SLOT' ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={slotSearch}
                    onChange={(e) => setSlotSearch(e.target.value)}
                    placeholder="Filtrar por unidade, médico, procedimento ou data..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSearchSlots}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100"
                >
                  Filtrar
                </button>
              </div>

              <div className="max-h-52 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {loadingSlots ? (
                  <p className="p-4 text-center text-xs text-slate-500">Buscando vagas disponíveis...</p>
                ) : slots.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-500">
                    Nenhuma vaga disponível nas escalas nos próximos 60 dias. Utilize a aba{' '}
                    <strong>Agendamento Manual / Externo</strong>.
                  </p>
                ) : (
                  slots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => {
                        setSelectedSlotId(slot.id);
                        setUnitName(slot.executingUnitName);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition ${
                        selectedSlotId === slot.id
                          ? 'bg-blue-50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{formatDateShortBR(slot.date)}</span>
                          <span className="inline-flex items-center gap-1 text-blue-600">
                            <Clock className="w-3 h-3" /> {slot.time}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px]">
                            {slot.slotType}
                          </span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                          {slot.executingUnitName} • {slot.doctorName} • {slot.procedureName}
                        </div>
                      </div>
                      {selectedSlotId === slot.id && (
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Data do Agendamento *
                </label>
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Horário
                </label>
                <input
                  type="time"
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Unidade / Clínica / Laboratório Executante
                </label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="Ex: Policlínica Municipal de São Bento ou Hospital Dia Frei Damião"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Orientações de Preparo (aparecerá no Cartão de Itinerário do Paciente)
            </label>
            <textarea
              rows={2}
              value={preparationNotes}
              onChange={(e) => setPreparationNotes(e.target.value)}
              placeholder="Ex: Jejum de 8 horas, trazer exames anteriores, usar roupa confortável..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white"
            >
              {submitting ? 'Agendando...' : 'Confirmar Agendamento'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, AlertTriangle, Lock, Loader2, Sparkles } from 'lucide-react';
import {
  ociService,
  formatOciStatus,
  type OciApacNumberItem,
  type OciEpisode,
  type OciExecutionScope,
} from '../../services/oci';
import { Cid10Autocomplete, type Cid10Option } from '../../components/Cid10Autocomplete';
import { useAuthStore } from '../../store/useAuthStore';

function canManageApacRole(profileName?: string, permissions?: string[]): boolean {
  if (permissions?.includes('admin:access')) return true;
  const norm = String(profileName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return (
    norm.includes('administrador') ||
    norm.includes('regulador') ||
    norm.includes('coordenador')
  );
}

export const EditOciEpisodePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfile, permissions } = useAuthStore();
  const canEditApac = canManageApacRole(activeProfile?.name, permissions);

  const [episode, setEpisode] = useState<OciEpisode | null>(null);
  const [availableApacs, setAvailableApacs] = useState<OciApacNumberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [executionScope, setExecutionScope] = useState<OciExecutionScope>('MUNICIPAL');
  const [cid10Primary, setCid10Primary] = useState<Cid10Option | null>(null);
  const [cid10Secondary, setCid10Secondary] = useState<Cid10Option | null>(null);
  const [cid10Associated, setCid10Associated] = useState<Cid10Option | null>(null);
  const [clinicalHypothesis, setClinicalHypothesis] = useState('');
  const [clinicalJustification, setClinicalJustification] = useState('');
  const [conservativeTreatmentNotes, setConservativeTreatmentNotes] = useState('');
  const [sisregKey, setSisregKey] = useState('');
  const [externalExecutingUnitName, setExternalExecutingUnitName] = useState('');
  const [externalExecutingUnitCnes, setExternalExecutingUnitCnes] = useState('');
  const [apacNumber, setApacNumber] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      ociService.getEpisodeById(id),
      canEditApac
        ? ociService.listApacNumbers({ status: 'DISPONIVEL', limit: 50 }).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([ep, apacRes]) => {
        if (!active) return;
        setEpisode(ep);
        setExecutionScope(ep.executionScope);
        setCid10Primary(ep.cid10Primary ? { code: ep.cid10Primary, description: '' } : null);
        setCid10Secondary(ep.cid10Secondary ? { code: ep.cid10Secondary, description: '' } : null);
        setCid10Associated(ep.cid10Associated ? { code: ep.cid10Associated, description: '' } : null);
        setClinicalHypothesis(ep.clinicalHypothesis || '');
        setClinicalJustification(ep.clinicalJustification || '');
        setConservativeTreatmentNotes(ep.conservativeTreatmentNotes || '');
        setSisregKey(ep.sisregKey || '');
        setExternalExecutingUnitName(ep.externalExecutingUnitName || '');
        setExternalExecutingUnitCnes(ep.externalExecutingUnitCnes || '');
        setApacNumber(ep.apacNumber || '');
        if (apacRes?.items) {
          setAvailableApacs(apacRes.items);
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.response?.data?.message || 'Erro ao carregar episódio OCI.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, canEditApac]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!episode) return;
    setError(null);

    if (!cid10Primary?.code?.trim() || clinicalHypothesis.trim().length < 3 || clinicalJustification.trim().length < 10) {
      setError('Preencha CID-10 Principal, Hipótese Diagnóstica e Justificativa Clínica (mín. 10 caracteres).');
      return;
    }

    setSaving(true);
    try {
      await ociService.updateEpisode(episode.id, {
        executionScope,
        cid10Primary: cid10Primary.code.trim(),
        cid10Secondary: cid10Secondary?.code?.trim() || '',
        cid10Associated: cid10Associated?.code?.trim() || '',
        clinicalHypothesis: clinicalHypothesis.trim(),
        clinicalJustification: clinicalJustification.trim(),
        conservativeTreatmentNotes: conservativeTreatmentNotes.trim(),
        sisregKey: sisregKey.trim(),
        externalExecutingUnitName: externalExecutingUnitName.trim(),
        externalExecutingUnitCnes: externalExecutingUnitCnes.trim(),
        ...(canEditApac ? { apacNumber: apacNumber.trim() } : {}),
      });
      navigate(`/oci/${episode.id}`, { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Não foi possível salvar as alterações da OCI.';
      setError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
        <span>Carregando dados da OCI...</span>
      </div>
    );
  }

  if (!episode) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-sm text-red-600 font-semibold">{error || 'Episódio OCI não encontrado.'}</p>
        <button
          type="button"
          onClick={() => navigate('/oci')}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white"
        >
          Voltar para OCIs
        </button>
      </div>
    );
  }

  const isLocked = Boolean(
    episode.isLocked || ['FATURADA', 'CANCELADA', 'EXPIRADA', 'NEGADA'].includes(episode.status),
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(`/oci/${episode.id}`)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Voltar para detalhes da OCI"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Editar Episódio OCI — {episode.protocolNumber}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {episode.definition?.formattedCode} · {episode.definition?.name} · Paciente:{' '}
              <strong>{episode.patient?.name}</strong>
            </p>
          </div>
        </div>
      </div>

      {isLocked && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 flex items-center gap-3 text-sm">
          <Lock className="w-5 h-5 shrink-0" />
          <span>
            Este episódio possui status <strong>{formatOciStatus(episode.status)}</strong> e está bloqueado para edição para preservar o histórico de auditoria.
          </span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-center gap-2.5 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Escopo de Execução
            </label>
            <select
              value={executionScope}
              onChange={(e) => setExecutionScope(e.target.value as OciExecutionScope)}
              disabled={isLocked}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="MUNICIPAL">Execução Municipal (Rede Própria)</option>
              <option value="REGIONAL_EXTERNA">Referência Regional (PAR / Externa)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Número da APAC {!canEditApac && <span className="font-normal text-slate-400">(Restrito a Regulador / Coord. / Admin)</span>}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={apacNumber}
                onChange={(e) => setApacNumber(e.target.value)}
                disabled={isLocked || !canEditApac}
                placeholder="Ex: 252670087701-9"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
              />
              {canEditApac && !isLocked && availableApacs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setApacNumber(availableApacs[0].apacNumber)}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1 whitespace-nowrap"
                  title={`Próximo livre: ${availableApacs[0].apacNumber}`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Usar Livre
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Cid10Autocomplete
            label="CID-10 Principal"
            value={cid10Primary}
            onChange={setCid10Primary}
            required
            placeholder="Buscar CID-10 principal..."
          />
          <Cid10Autocomplete
            label="CID-10 Secundário (Opcional)"
            value={cid10Secondary}
            onChange={setCid10Secondary}
            placeholder="Buscar CID-10 secundário..."
          />
          <Cid10Autocomplete
            label="CID-10 Associado (Opcional)"
            value={cid10Associated}
            onChange={setCid10Associated}
            placeholder="Buscar CID-10 associado..."
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Hipótese Diagnóstica *
          </label>
          <input
            type="text"
            value={clinicalHypothesis}
            onChange={(e) => setClinicalHypothesis(e.target.value)}
            disabled={isLocked}
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Justificativa Clínica *
          </label>
          <textarea
            rows={4}
            value={clinicalJustification}
            onChange={(e) => setClinicalJustification(e.target.value)}
            disabled={isLocked}
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Notas de Tratamento Conservador Prévio (Opcional)
          </label>
          <textarea
            rows={2}
            value={conservativeTreatmentNotes}
            onChange={(e) => setConservativeTreatmentNotes(e.target.value)}
            disabled={isLocked}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Chave / Protocolo SISREG
            </label>
            <input
              type="text"
              value={sisregKey}
              onChange={(e) => setSisregKey(e.target.value)}
              disabled={isLocked}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Unidade Executante Externa
            </label>
            <input
              type="text"
              value={externalExecutingUnitName}
              onChange={(e) => setExternalExecutingUnitName(e.target.value)}
              disabled={isLocked}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              CNES Executante
            </label>
            <input
              type="text"
              value={externalExecutingUnitCnes}
              onChange={(e) => setExternalExecutingUnitCnes(e.target.value)}
              disabled={isLocked}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigate(`/oci/${episode.id}`)}
            className="px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isLocked || saving}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white flex items-center gap-2 shadow-sm"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>
      </form>
    </div>
  );
};

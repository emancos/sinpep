import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Search,
  ShieldCheck,
  ClipboardCheck,
  Edit3,
  UserCheck,
  FileText,
} from 'lucide-react';
import api from '../../services/api';
import { ociService, type OciDefinition } from '../../services/oci';
import { formatCpf } from '../../components/OciPrint/OciPrintUtils';
import { Cid10Autocomplete, type Cid10Option } from '../../components/Cid10Autocomplete';

const SPECIALTIES = [
  'CARDIOLOGIA',
  'ORTOPEDIA',
  'ONCOLOGIA',
  'OFTALMOLOGIA',
  'OTORRINOLARINGOLOGIA',
  'GINECOLOGIA',
];

interface LocationState {
  preselectedPatient?: {
    id: string;
    name: string;
    cpf?: string | null;
    cns?: string | null;
    birthDate?: string;
    gender?: string;
  } | null;
  returnTo?: string;
}

export const CreateOciEpisodePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state || {}) as LocationState;

  const [step, setStep] = useState<'FORM' | 'REVIEW'>('FORM');
  const [definitions, setDefinitions] = useState<OciDefinition[]>([]);
  const [specialty, setSpecialty] = useState<string>('CARDIOLOGIA');
  const [selectedDefId, setSelectedDefId] = useState<string>('');
  const [patientSearch, setPatientSearch] = useState('');
  const [patientResults, setPatientResults] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>(state.preselectedPatient || null);
  const [cid10Primary, setCid10Primary] = useState<Cid10Option | null>(null);
  const [cid10Secondary, setCid10Secondary] = useState<Cid10Option | null>(null);
  const [clinicalHypothesis, setClinicalHypothesis] = useState('');
  const [clinicalJustification, setClinicalJustification] = useState('');
  const [conservativeTreatmentNotes, setConservativeTreatmentNotes] = useState('');
  const [sisregKey, setSisregKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    ociService
      .listDefinitions()
      .then((list) => {
        setDefinitions(list);
        const firstCardio = list.find((d) => d.specialtyArea === 'CARDIOLOGIA') || list[0];
        if (firstCardio) setSelectedDefId(firstCardio.id);
      })
      .catch(() => setError('Erro ao carregar catálogo de OCIs.'));
  }, []);

  useEffect(() => {
    if (!patientSearch.trim() || patientSearch.trim().length < 3) {
      setPatientResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/patients', {
          params: { search: patientSearch.trim(), limit: 8 },
        });
        const list = Array.isArray(data) ? data : data?.data || data?.patients || [];
        setPatientResults(list);
      } catch {
        setPatientResults([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [patientSearch]);

  const filteredDefs = definitions.filter((d) => d.specialtyArea === specialty);
  const selectedDef = definitions.find((d) => d.id === selectedDefId) || null;
  const cpfDigits = (selectedPatient?.cpf || '').replace(/\D/g, '');
  const hasValidCpf = cpfDigits.length === 11;

  const handleGoToReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedPatient) {
      setError('Selecione um paciente antes de prosseguir para a revisão.');
      return;
    }
    if (!hasValidCpf) {
      setError(
        'Paciente sem CPF válido. O CPF é obrigatório para abertura de OCI e faturamento APAC (Res. CIB-PB 266/2024).',
      );
      return;
    }
    if (!selectedDef) {
      setError('Selecione uma Oferta de Cuidados Integrados (OCI).');
      return;
    }
    if (!cid10Primary) {
      setError('Pesquise e selecione o CID-10 Principal na base de dados.');
      return;
    }
    if (clinicalHypothesis.trim().length < 3) {
      setError('Informe a Hipótese Diagnóstica (mínimo de 3 caracteres).');
      return;
    }
    if (clinicalJustification.trim().length < 10) {
      setError('Informe uma Justificativa Clínica detalhada (mínimo de 10 caracteres).');
      return;
    }

    setStep('REVIEW');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmSubmit = async () => {
    if (!selectedPatient || !selectedDef) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await ociService.createEpisode({
        patientId: selectedPatient.id,
        ociDefinitionId: selectedDef.id,
        cid10Primary: cid10Primary!.code.trim().toUpperCase(),
        cid10Secondary: cid10Secondary ? cid10Secondary.code.trim().toUpperCase() : undefined,
        clinicalHypothesis: clinicalHypothesis.trim(),
        clinicalJustification: clinicalJustification.trim(),
        conservativeTreatmentNotes: conservativeTreatmentNotes.trim() || undefined,
        sisregKey: sisregKey.trim() || undefined,
      });

      if (state.returnTo) {
        navigate(state.returnTo, { replace: true });
      } else {
        navigate('/oci', {
          replace: true,
          state: { createdEpisodeId: created.id },
        });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Erro ao abrir episódio OCI.';
      setError(Array.isArray(msg) ? msg.join('; ') : msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Cabeçalho da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(state.returnTo || '/oci')}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            title="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Nova Solicitação de OCI (PMAE / ATE)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Abertura qualificada de Oferta de Cuidados Integrados com validação de critérios clínicos, CPF e revisão final
            </p>
          </div>
        </div>
      </div>

      {/* Stepper de 2 Etapas */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                step === 'FORM'
                  ? 'bg-blue-600 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {step === 'REVIEW' ? '✓' : '1'}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                1. Dados da Solicitação
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Paciente, OCI (Grupo 09) e justificativa clínica
              </p>
            </div>
          </div>

          <div className="h-0.5 flex-1 bg-slate-200 dark:bg-slate-700 max-w-[100px]" />

          <div className="flex items-center gap-3 flex-1 justify-end sm:justify-start">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                step === 'REVIEW'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              2
            </div>
            <div>
              <p
                className={`text-xs font-bold ${
                  step === 'REVIEW'
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                2. Revisão e Confirmação
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Conferência antes da abertura oficial
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* ================= ETAPA 1: FORMULÁRIO ================= */}
      {step === 'FORM' ? (
        <form
          onSubmit={handleGoToReview}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm"
        >
          {/* Paciente */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Paciente *
            </label>
            {selectedPatient ? (
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">
                    {selectedPatient.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    CPF: {selectedPatient.cpf ? formatCpf(selectedPatient.cpf) : 'NÃO CADASTRADO'} • Sexo:{' '}
                    {selectedPatient.gender || '—'}
                  </p>
                  {!hasValidCpf && (
                    <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">
                      ⚠ CPF obrigatório para abertura de OCI e faturamento APAC (Res. CIB-PB 266/2024).
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPatient(null)}
                  className="text-xs font-semibold text-blue-600 hover:underline shrink-0"
                >
                  Trocar Paciente
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  placeholder="Digite nome, CPF ou CNS do paciente (mín. 3 letras)..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                {patientResults.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-56 overflow-y-auto">
                    {patientResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPatient(p);
                          setPatientResults([]);
                          setPatientSearch('');
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs border-b border-slate-100 dark:border-slate-700/50 last:border-none"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-slate-500 dark:text-slate-400">
                          CPF: {p.cpf || 'Sem CPF'} • CNS: {p.cns || '—'}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Especialidade e OCI */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Especialidade PMAE
              </label>
              <select
                value={specialty}
                onChange={(e) => {
                  setSpecialty(e.target.value);
                  const first = definitions.find((d) => d.specialtyArea === e.target.value);
                  setSelectedDefId(first?.id || '');
                }}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Oferta de Cuidados Integrados (Grupo 09 SIGTAP) *
              </label>
              <select
                value={selectedDefId}
                onChange={(e) => setSelectedDefId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {filteredDefs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.formattedCode} — {d.name} (
                    {d.defaultExecutionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Preview do protocolo e procedimentos */}
          {selectedDef && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Prazo SLA: {selectedDef.slaDays} dias • Faixa Etária: {selectedDef.minAge}–
                    {selectedDef.maxAge} anos
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    selectedDef.defaultExecutionScope === 'MUNICIPAL'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {selectedDef.defaultExecutionScope === 'MUNICIPAL'
                    ? 'Execução Municipal (São Bento)'
                    : 'Referência Regional (PAR)'}
                </span>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Composição do Pacote (Obrigatórios em destaque):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedDef.procedures.map((p) => (
                    <span
                      key={p.id}
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        p.isMandatory
                          ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200'
                          : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {p.isMandatory ? '★ ' : ''}
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>

              {selectedDef.clinicalCriteria?.length > 0 && (
                <ul className="text-xs text-slate-600 dark:text-slate-300 list-disc pl-4 space-y-0.5">
                  {selectedDef.clinicalCriteria.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Dados Clínicos — CID-10 com busca no banco */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Cid10Autocomplete
              label="CID-10 Principal"
              value={cid10Primary}
              onChange={setCid10Primary}
              required
              placeholder="Buscar CID-10 principal (ex: I10, M17, Hipertensão)..."
            />
            <Cid10Autocomplete
              label="CID-10 Secundário (Opcional)"
              value={cid10Secondary}
              onChange={setCid10Secondary}
              placeholder="Buscar CID-10 secundário (opcional)..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Hipótese Diagnóstica *
              </label>
              <input
                type="text"
                required
                value={clinicalHypothesis}
                onChange={(e) => setClinicalHypothesis(e.target.value)}
                placeholder="Descreva a hipótese diagnóstica ou segmento acometido..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Chave SISREG (se houver)
              </label>
              <input
                type="text"
                value={sisregKey}
                onChange={(e) => setSisregKey(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {specialty === 'ORTOPEDIA' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tratamento Conservador Já Realizado e Duração (Ortopedia)
              </label>
              <input
                type="text"
                value={conservativeTreatmentNotes}
                onChange={(e) => setConservativeTreatmentNotes(e.target.value)}
                placeholder="Ex: Analgesia + fisioterapia por 8 semanas sem melhora..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Justificativa Clínica da Solicitação *
            </label>
            <textarea
              required
              rows={4}
              value={clinicalJustification}
              onChange={(e) => setClinicalJustification(e.target.value)}
              placeholder="Sinais, sintomas, tempo de evolução, fatores de risco, medicações em uso e exames prévios..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex justify-between items-center pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => navigate(state.returnTo || '/oci')}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!selectedPatient || !hasValidCpf || !selectedDef}
              className="px-5 py-2.5 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white flex items-center gap-2 shadow-sm"
            >
              Revisar Solicitação
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      ) : (
        /* ================= ETAPA 2: REVISÃO E CONFIRMAÇÃO ================= */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6 shadow-sm">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-6 h-6 text-blue-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Revisão da Solicitação de OCI
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confira atentamente todos os dados antes de confirmar. Caso precise ajustar algo, clique em &ldquo;Voltar para Correção&rdquo;.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep('FORM')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-300 flex items-center gap-1.5 shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Editar Dados
            </button>
          </div>

          {/* Bloco 1: Paciente */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
            <h3 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              Dados do Paciente
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <span className="text-[11px] text-slate-500 block">Nome Completo</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {selectedPatient?.name}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">CPF (Obrigatório APAC)</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCpf(selectedPatient?.cpf)} ✓
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Sexo / CNS</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {selectedPatient?.gender || '—'} {selectedPatient?.cns ? `• ${selectedPatient.cns}` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Bloco 2: OCI Selecionada */}
          {selectedDef && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Oferta de Cuidados Integrados (Grupo 09)
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    selectedDef.defaultExecutionScope === 'MUNICIPAL'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {selectedDef.defaultExecutionScope === 'MUNICIPAL'
                    ? 'EXECUÇÃO MUNICIPAL – SÃO BENTO'
                    : 'REFERÊNCIA REGIONAL (PAR)'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-500 block">Procedimento Principal</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedDef.formattedCode} — {selectedDef.name}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Especialidade / Prazo SLA</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedDef.specialtyArea} • {selectedDef.slaDays} dias
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-500 block mb-1">
                  Procedimentos do Pacote (serão criados no checklist do episódio):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedDef.procedures.map((p) => (
                    <span
                      key={p.id}
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        p.isMandatory
                          ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200'
                          : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {p.isMandatory ? '★ Obrigatório: ' : 'Eventual: '}
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Bloco 3: Dados Clínicos */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
            <h3 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-amber-600" />
              Informações Clínicas e Regulatórias
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <span className="text-[11px] text-slate-500 block">CID-10 Principal</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {cid10Primary ? `${cid10Primary.code} — ${cid10Primary.description}` : '—'}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">CID-10 Secundário</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {cid10Secondary
                    ? `${cid10Secondary.code} — ${cid10Secondary.description}`
                    : 'Não informado'}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Chave SISREG</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {sisregKey || 'Não informada'}
                </span>
              </div>
            </div>

            <div className="text-sm">
              <span className="text-[11px] text-slate-500 block">Hipótese Diagnóstica</span>
              <p className="font-semibold text-slate-900 dark:text-white">{clinicalHypothesis}</p>
            </div>

            {conservativeTreatmentNotes.trim() && (
              <div className="text-sm">
                <span className="text-[11px] text-slate-500 block">
                  Tratamento Conservador Já Realizado (Ortopedia)
                </span>
                <p className="text-slate-800 dark:text-slate-200">{conservativeTreatmentNotes}</p>
              </div>
            )}

            <div className="text-sm">
              <span className="text-[11px] text-slate-500 block">Justificativa Clínica</span>
              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {clinicalJustification}
              </p>
            </div>
          </div>

          {/* Botões Finais da Etapa de Revisão */}
          <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStep('FORM')}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-sm font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar para Correção
            </button>

            <button
              type="button"
              onClick={handleConfirmSubmit}
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white flex items-center gap-2 shadow-sm transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Abrindo Episódio OCI...' : 'Confirmar e Abrir Episódio OCI'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

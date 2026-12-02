import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileCheck2, RotateCcw } from 'lucide-react';
import { resolveExecutingUnit } from '../utils/executingUnit';
import { formatDateBR } from '../utils/brazilianFormatters';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { useMunicipalityBranding } from '../hooks/useMunicipalityBranding';
import { RichTextEditor, type RichTextSnippet } from './RichTextEditor';

export type MedicalReportPurpose = 'APOSENTADORIA' | 'PERICIA' | 'GERAL';

export interface MedicalReportRecord {
  recordDate?: string;
  observation?: string;
  cid10?: string;
  cid10Secondary?: string;
  cid10AssociatedCauses?: string;
  selectedCids?: string[];
  medications?: { name: string; dosage?: string }[];
  executingUnitName?: string;
  executingUnitCnes?: string;
  doctor?: any;
}

export interface MedicalReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient?: any;
  record?: MedicalReportRecord | null;
  currentDoctor?: any;
  executingUnit?: {
    name?: string;
    cnes?: string;
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function extractCidsList(record?: MedicalReportRecord | null): string[] {
  if (!record) return [];
  if (record.selectedCids && record.selectedCids.length > 0) {
    return record.selectedCids;
  }
  return [record.cid10, record.cid10Secondary, record.cid10AssociatedCauses].filter(Boolean) as string[];
}

export function buildDefaultMedicalReportHtml(
  purpose: MedicalReportPurpose,
  patient: any,
  record: MedicalReportRecord | null | undefined,
  includeCid: boolean,
): string {
  const patientName = escapeHtml(patient?.name || 'Paciente não identificado');
  const patientCpf = escapeHtml(patient?.cpf || 'não informado');
  const patientCns = escapeHtml(patient?.cns || patient?.susCard || 'não informado');
  const cids = extractCidsList(record);

  const cidSection =
    includeCid && cids.length > 0
      ? `<p><strong>Classificação Internacional de Doenças (CID-10):</strong> ${cids.map(escapeHtml).join('; ')}.</p>`
      : '';

  const clinicalText = record?.observation?.trim()
    ? escapeHtml(record.observation.trim()).replace(/\n/g, '<br />')
    : 'Paciente em acompanhamento médico regular nesta unidade, apresentando quadro clínico compatível com a condição diagnosticada.';

  const clinicalSection = `<h3>Resumo do Quadro Clínico e Evolução</h3><p>${clinicalText}</p>`;

  const meds = (record?.medications || []).filter((m) => m?.name?.trim());
  const medsSection =
    meds.length > 0
      ? `<h3>Tratamento / Medicações em Uso</h3><ul>${meds
          .map(
            (m) =>
              `<li><strong>${escapeHtml(m.name)}</strong>${m.dosage ? ` — ${escapeHtml(m.dosage)}` : ''}</li>`,
          )
          .join('')}</ul>`
      : '';

  if (purpose === 'APOSENTADORIA') {
    return (
      `<p>Relato, para os devidos fins de instrução de processo de solicitação de <strong>aposentadoria / benefício previdenciário junto ao INSS</strong>, que o(a) paciente <strong>${patientName}</strong>, portador(a) do CPF <strong>${patientCpf}</strong> e CNS <strong>${patientCns}</strong>, encontra-se sob acompanhamento médico nesta unidade de saúde.</p>` +
      cidSection +
      clinicalSection +
      medsSection +
      `<h3>Conclusão</h3><p>Diante do quadro clínico descrito, recomenda-se avaliação pericial para fins de concessão do benefício previdenciário / aposentadoria solicitada pelo(a) paciente.</p>`
    );
  }

  if (purpose === 'PERICIA') {
    return (
      `<p>Relato, para fins de apresentação à <strong>Perícia Médica / Junta Médica Oficial</strong>, que o(a) paciente <strong>${patientName}</strong>, portador(a) do CPF <strong>${patientCpf}</strong> e CNS <strong>${patientCns}</strong>, foi atendido(a) e encontra-se em acompanhamento médico nesta unidade.</p>` +
      cidSection +
      clinicalSection +
      medsSection +
      `<h3>Conclusão</h3><p>Emito o presente relatório médico a pedido do(a) interessado(a) para subsidiar a avaliação pericial cabível.</p>`
    );
  }

  return (
    `<p>Relato, a pedido do(a) interessado(a), que o(a) paciente <strong>${patientName}</strong>, portador(a) do CPF <strong>${patientCpf}</strong> e CNS <strong>${patientCns}</strong>, encontra-se em acompanhamento médico regular nesta unidade de saúde.</p>` +
    cidSection +
    clinicalSection +
    medsSection +
    `<p>Permaneço à disposição para eventuais esclarecimentos adicionais.</p>`
  );
}

const CLINICAL_SNIPPETS: RichTextSnippet[] = [
  {
    label: 'Limitação Laboral',
    html: '<h3>Capacidade Laborativa</h3><p>O quadro clínico descrito impõe <strong>limitação funcional significativa</strong> para o exercício das atividades laborais habituais, necessitando de afastamento / avaliação pericial.</p>',
  },
  {
    label: 'Tratamento Contínuo',
    html: '<h3>Prognóstico e Seguimento</h3><p>Trata-se de condição de caráter crônico que demanda <strong>acompanhamento médico periódico e uso contínuo de medicação</strong>, sem previsão de alta definitiva a curto prazo.</p>',
  },
  {
    label: 'Exames Complementares',
    html: '<h3>Exames Complementares</h3><ul><li>Exame realizado em ___/___/_____: descrever achados relevantes.</li></ul>',
  },
];

export const MedicalReportModal: React.FC<MedicalReportModalProps> = ({
  isOpen,
  onClose,
  patient,
  record,
  currentDoctor,
  executingUnit,
}) => {
  const { branding } = useMunicipalityBranding();
  const [purpose, setPurpose] = useState<MedicalReportPurpose>('APOSENTADORIA');
  const [reportTitle, setReportTitle] = useState('RELATÓRIO MÉDICO');
  const [includeCid, setIncludeCid] = useState(true);
  const [reportHtml, setReportHtml] = useState('');

  useEffect(() => {
    if (isOpen && record) {
      setReportHtml(buildDefaultMedicalReportHtml(purpose, patient, record, includeCid));
    }
  }, [isOpen, purpose, includeCid, patient, record]);

  if (!isOpen || !record) return null;

  const resolvedUnit = resolveExecutingUnit([
    executingUnit,
    { name: record.executingUnitName, cnes: record.executingUnitCnes },
    patient?.healthCenter,
  ]);

  const recordDateObj = record.recordDate ? new Date(record.recordDate) : new Date();
  const dateLongFormatted = recordDateObj.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const recordDateFormatted = formatDateBR(recordDateObj);

  const doctorName =
    record.doctor?.name ||
    record.doctor?.user?.name ||
    currentDoctor?.user?.name ||
    currentDoctor?.name ||
    'Médico Responsável';

  const docData = record.doctor?.doctors?.[0] || record.doctor || currentDoctor;
  const doctorCrm = docData?.crm
    ? `${docData.crm}${docData.crmState ? '/' + docData.crmState : ''}`
    : '';

  const handleRestoreDefault = () => {
    setReportHtml(buildDefaultMedicalReportHtml(purpose, patient, record, includeCid));
  };

  const handlePrint = () => {
    window.print();
  };

  const safePreviewHtml = sanitizeHtml(reportHtml);

  const modalContent = (
    <div
      id="medical-report-modal-portal"
      className="fixed inset-0 z-[9999] bg-slate-900/75 backdrop-blur-xs flex flex-col items-center justify-start overflow-y-auto p-3 sm:p-6 print:p-0 print:static print:bg-white"
      role="dialog"
      aria-modal="true"
      aria-label="Relatório Médico"
    >
      {/* BARRA SUPERIOR + EDITOR AVANÇADO (OCULTA NA IMPRESSÃO) */}
      <div className="no-print w-full max-w-[210mm] bg-white dark:bg-slate-800 rounded-lg shadow-md border border-slate-200 dark:border-slate-700 px-4 py-3 mb-4 space-y-3 sticky top-2 z-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-slate-800 dark:text-white">
            <FileCheck2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <div>
              <h3 className="text-sm sm:text-base font-bold leading-tight">
                Relatório Médico
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Editor avançado com formatação clínica (aposentadoria, perícia, benefícios ou fins clínicos)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Relatório</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Controles de Modelo e Metadados */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-700 text-xs">
          <div>
            <label htmlFor="reportPurpose" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Finalidade / Modelo Padrão
            </label>
            <select
              id="reportPurpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as MedicalReportPurpose)}
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
            >
              <option value="APOSENTADORIA">Aposentadoria / Benefício (INSS)</option>
              <option value="PERICIA">Perícia Médica / Junta Oficial</option>
              <option value="GERAL">Relatório Clínico Geral</option>
            </select>
          </div>

          <div>
            <label htmlFor="reportTitle" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Título do Documento
            </label>
            <input
              id="reportTitle"
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-end justify-between gap-2 pb-1">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeCid}
                onChange={(e) => setIncludeCid(e.target.checked)}
                className="w-4 h-4 rounded text-teal-600"
              />
              <span>Incluir CID-10</span>
            </label>
            <button
              type="button"
              onClick={handleRestoreDefault}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 cursor-pointer"
              title="Restaurar texto padrão do modelo"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Padrão</span>
            </button>
          </div>
        </div>

        {/* Editor Avançado WYSIWYG */}
        <div className="text-xs">
          <label htmlFor="medicalReportEditor" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Conteúdo do Relatório (editável pelo médico)
          </label>
          <RichTextEditor
            id="medicalReportEditor"
            value={reportHtml}
            onChange={setReportHtml}
            ariaLabel="Conteúdo do Relatório (editável pelo médico)"
            snippets={CLINICAL_SNIPPETS}
          />
        </div>
      </div>

      {/* FOLHA A4 PARA IMPRESSÃO */}
      <div
        id="medical-report-print-document"
        className="w-full max-w-[210mm] min-h-[260mm] bg-white text-slate-900 shadow-2xl p-[14mm] rounded-sm border border-slate-200 flex flex-col justify-between box-border select-text"
      >
        <div className="space-y-6">
          {/* Cabeçalho Institucional com Brasão da Entidade */}
          <div className="border-b-2 border-slate-800 pb-4 flex items-center justify-between gap-4">
            <div className="w-16 h-16 shrink-0 flex items-center justify-center">
              <img
                src={branding?.coatOfArmsUrl || '/brasao.png'}
                alt="Brasão Oficial"
                className="max-h-16 max-w-16 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>

            <div className="flex-1 text-center space-y-0.5">
              <p className="text-xs font-black uppercase tracking-widest text-slate-800">
                {branding?.fullName || 'ESTADO DA PARAÍBA • PREFEITURA MUNICIPAL'}
              </p>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {branding?.department || 'SECRETARIA MUNICIPAL DE SAÚDE — SUS'}
              </p>
              <h1 className="text-sm font-extrabold uppercase text-slate-900 pt-0.5">
                {resolvedUnit.name || 'Unidade de Saúde Municipal'}
              </h1>
              {resolvedUnit.cnes && (
                <p className="text-[11px] font-mono text-slate-500">CNES: {resolvedUnit.cnes}</p>
              )}
            </div>

            <div className="w-16 shrink-0" aria-hidden="true" />
          </div>

          {/* Título do Relatório */}
          <div className="text-center py-2">
            <h2 className="text-xl font-black uppercase tracking-wider text-slate-900 underline underline-offset-4">
              {reportTitle || 'RELATÓRIO MÉDICO'}
            </h2>
          </div>

          {/* Identificação resumida */}
          <div className="p-3 rounded border border-slate-300 bg-slate-50 text-xs grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <span className="font-bold text-slate-600 block">Paciente:</span>
              <span className="font-semibold text-slate-900">{patient?.name || 'Não identificado'}</span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block">CPF / CNS:</span>
              <span className="font-mono text-slate-800">
                {patient?.cpf || 'N/I'} • {patient?.cns || patient?.susCard || 'N/I'}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block">Data do Atendimento:</span>
              <span className="text-slate-800">{recordDateFormatted}</span>
            </div>
          </div>

          {/* Corpo do Relatório Formatado e Sanitizado */}
          <div
            data-testid="medical-report-preview-body"
            className="text-sm leading-7 text-slate-800 text-justify py-2 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:uppercase [&_h3]:tracking-wide [&_h3]:text-slate-900 [&_h3]:mt-4 [&_h3]:mb-1.5 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_blockquote]:border-l-4 [&_blockquote]:border-slate-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:my-3 [&_hr]:my-4 [&_hr]:border-slate-300"
            dangerouslySetInnerHTML={{ __html: safePreviewHtml }}
          />
        </div>

        {/* Rodapé e Assinatura */}
        <div className="pt-12 space-y-8">
          <p className="text-right text-sm text-slate-700">
            Emitido em {dateLongFormatted}.
          </p>

          <div className="flex flex-col items-center pt-6">
            <div className="w-72 border-t border-slate-800 pt-2 text-center">
              <p className="font-bold text-sm text-slate-900">{doctorName}</p>
              {doctorCrm && <p className="text-xs text-slate-600">CRM: {doctorCrm}</p>}
              <p className="text-[11px] text-slate-500">Assinatura e Carimbo do Médico</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

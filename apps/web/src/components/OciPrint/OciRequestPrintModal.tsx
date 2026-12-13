import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, ClipboardList } from 'lucide-react';
import type { OciEpisode } from '../../services/oci';
import { useMunicipalityBranding } from '../../hooks/useMunicipalityBranding';
import {
  OCI_A4_COMMON_CSS,
  formatCpf,
  formatDateShortBR,
  printOciHtmlDocument,
} from './OciPrintUtils';
import { OciZoomControls, OciA4ZoomViewport } from './OciZoomControls';

interface OciRequestPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  episode: OciEpisode | null;
}

export const OciRequestPrintModal: React.FC<OciRequestPrintModalProps> = ({
  isOpen,
  onClose,
  episode,
}) => {
  const [blankMode, setBlankMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const printRef = useRef<HTMLDivElement>(null);
  const { branding } = useMunicipalityBranding();

  if (!isOpen || !episode) return null;

  const def = episode.definition;
  const patient = episode.patient;
  const reqHc = episode.requestingHealthCenter;
  const siblings = episode.siblingDefinitions?.length
    ? episode.siblingDefinitions
    : def
      ? [def]
      : [];
  const val = (v?: string | null) => (blankMode ? '' : v || '');
  const isFemale = (patient?.gender || '').toUpperCase().startsWith('F');
  const isMale = (patient?.gender || '').toUpperCase().startsWith('M');
  const scopeLabel =
    episode.executionScope === 'MUNICIPAL'
      ? `EXECUÇÃO MUNICIPAL – ${branding.name?.toUpperCase() || 'MUNICÍPIO'}`
      : 'REFERÊNCIA REGIONAL (PAR)';

  const handlePrint = () => {
    if (!printRef.current) return;
    printOciHtmlDocument(
      `Ficha de Solicitação OCI - ${episode.protocolNumber}`,
      printRef.current.innerHTML,
      OCI_A4_COMMON_CSS,
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex flex-col">
      <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-5 h-5 text-amber-400" />
          <div>
            <h3 className="font-bold text-sm">Ficha de Solicitação – OCI</h3>
            <p className="text-xs text-slate-400">
              {def?.specialtyArea} • {def?.formattedCode} • {episode.protocolNumber}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <OciZoomControls zoom={zoom} onChange={setZoom} />
          <button
            type="button"
            onClick={() => setBlankMode((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-600 bg-slate-800 hover:bg-slate-700 transition"
          >
            {blankMode ? 'Modo: Em Branco (Manual)' : 'Modo: Preenchido (SINPEP)'}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition"
          >
            <Printer className="w-4 h-4" />
            Imprimir / PDF (A4)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <OciA4ZoomViewport zoom={zoom} onZoomChange={setZoom} css={OCI_A4_COMMON_CSS}>
        <div
          ref={printRef}
          className="bg-white text-black shadow-2xl p-6"
          style={{ width: '210mm', minHeight: '297mm' }}
        >
          <div className="sb-header">
            <div className="sb-header-left">
              {branding.coatOfArmsUrl ? (
                <img
                  src={branding.coatOfArmsUrl}
                  alt="Brasão do Município"
                  className="sb-crest-img"
                />
              ) : (
                <div className="sb-crest-fallback">BRASÃO</div>
              )}
              <div>
                <div className="sb-mun-top">Prefeitura Municipal de</div>
                <div className="sb-mun-name">{branding.name || 'São Bento – PB'}</div>
                <div className="sb-mun-dept">
                  {branding.department || 'SECRETARIA MUNICIPAL DE SAÚDE'}
                </div>
              </div>
            </div>
            <div className="sb-header-right">
              <div className="sb-doc-title">FICHA DE SOLICITAÇÃO</div>
              <div className="sb-doc-subtitle">
                OFERTAS DE CUIDADOS INTEGRADOS – {def?.specialtyArea}
              </div>
              <div className="sb-doc-program">Programa Agora Tem Especialistas – OCI</div>
            </div>
          </div>

          <div className="sb-section-bar">
            <span>Dados do Paciente</span>
            <span className="sb-scope-pill">{scopeLabel}</span>
          </div>
          <table className="sb-table">
            <tbody>
              <tr>
                <td colSpan={4}>
                  <span className="field-label">Nome Completo</span>
                  <div className="field-val">{val(patient?.name)}</div>
                </td>
              </tr>
              <tr>
                <td style={{ width: '28%' }}>
                  <span className="field-label">CPF (obrigatório)</span>
                  <div className="field-val">{val(formatCpf(patient?.cpf))}</div>
                </td>
                <td style={{ width: '30%' }}>
                  <span className="field-label">CNS</span>
                  <div className="field-val">{val(patient?.cns)}</div>
                </td>
                <td style={{ width: '24%' }}>
                  <span className="field-label">Data de Nascimento</span>
                  <div className="field-val">{val(formatDateShortBR(patient?.birthDate))}</div>
                </td>
                <td style={{ width: '18%' }}>
                  <span className="field-label">Sexo</span>
                  <div style={{ fontSize: '8.5px', display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className={`chk ${!blankMode && isMale ? 'checked' : ''}`}>{!blankMode && isMale ? 'X' : ''}</span> M
                    <span className={`chk ${!blankMode && isFemale ? 'checked' : ''}`}>{!blankMode && isFemale ? 'X' : ''}</span> F
                  </div>
                </td>
              </tr>
              <tr>
                <td colSpan={2}>
                  <span className="field-label">Endereço</span>
                  <div className="field-val">{val(patient?.address)}</div>
                </td>
                <td colSpan={2}>
                  <span className="field-label">Telefone / WhatsApp</span>
                  <div className="field-val">{val(patient?.phone)}</div>
                </td>
              </tr>
              <tr>
                <td colSpan={3}>
                  <span className="field-label">Unidade Solicitante (UBS)</span>
                  <div className="field-val">{val(reqHc?.name)}</div>
                </td>
                <td>
                  <span className="field-label">CNES</span>
                  <div className="field-val">{val(reqHc?.cnes)}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sb-section-bar">
            <span>Código de Solicitação no SISREG: Grupo 09 – Ofertas de Cuidados Integrados</span>
          </div>
          <div
            style={{
              border: '0.8px solid #64748b',
              borderTop: 'none',
              padding: '4px 8px',
              fontSize: '7.8px',
              fontStyle: 'italic',
              background: '#f8fafc',
            }}
          >
            Marque qual OCI será solicitada. Os itens marcados com <strong>[X]</strong> são de realização{' '}
            <strong>OBRIGATÓRIA</strong> na OCI.
          </div>

          <div className="oci-grid">
            {siblings.map((sib) => {
              const isSel = sib.id === def?.id;
              return (
                <div key={sib.id} className={`oci-card ${!blankMode && isSel ? 'selected' : ''}`}>
                  <div className="oci-card-head">
                    <span className={`chk ${!blankMode && isSel ? 'checked' : ''}`}>
                      {!blankMode && isSel ? 'X' : ''}
                    </span>
                    <span>
                      {sib.name} ({sib.sigtapCode})
                    </span>
                    <span className={sib.defaultExecutionScope === 'MUNICIPAL' ? 'local-tag' : 'regional-tag'}>
                      {sib.defaultExecutionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'}
                    </span>
                  </div>
                  {(sib.procedures || []).map((proc) => (
                    <div key={proc.id} className={`oci-card-row ${proc.isMandatory ? 'mandatory' : ''}`}>
                      <span className="chk">{proc.isMandatory ? 'X' : ''}</span>
                      <span>{proc.name}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {def?.attentionNotes && def.attentionNotes.length > 0 && (
            <div className="attention-box">
              <h4>Atenção — Critérios do Protocolo ({def.specialtyArea})</h4>
              <ul>
                {def.attentionNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <table className="sb-table" style={{ marginTop: 6 }}>
            <tbody>
              <tr>
                <td style={{ width: '76%' }}>
                  <span className="field-label">
                    {def?.specialtyArea === 'ORTOPEDIA'
                      ? 'Hipótese Diagnóstica / Segmento Acometido'
                      : 'Hipótese Diagnóstica'}
                  </span>
                  <div className="field-val">{val(episode.clinicalHypothesis)}</div>
                </td>
                <td style={{ width: '24%' }}>
                  <span className="field-label">CID-10</span>
                  <div className="field-val">{val(episode.cid10Primary)}</div>
                </td>
              </tr>
              {(def?.specialtyArea === 'ORTOPEDIA' || episode.conservativeTreatmentNotes) && (
                <tr>
                  <td colSpan={2}>
                    <span className="field-label">
                      Tratamento Conservador Já Realizado (Medicação, Fisioterapia, Repouso) e Duração
                    </span>
                    <div className="field-val">{val(episode.conservativeTreatmentNotes)}</div>
                  </td>
                </tr>
              )}
              <tr>
                <td colSpan={2} style={{ height: 70 }}>
                  <span className="field-label">
                    Justificativa da Solicitação (Sinais, Sintomas, Fatores de Risco e Exames Prévios)
                  </span>
                  <div className="field-val" style={{ fontWeight: 500, lineHeight: 1.35 }}>
                    {val(episode.clinicalJustification)}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <div style={{ textAlign: 'center', fontSize: '7.5px', fontWeight: 700, color: '#991b1b', padding: '3px 0' }}>
            Justificativas vagas ou ausentes comprometem a priorização e podem gerar devolução da solicitação.
          </div>

          <div className="sig-row">
            <div className="sig-cell">
              <div className="field-val" style={{ marginBottom: 4 }}>
                {val(formatDateShortBR(episode.createdAt))}
              </div>
              <div className="sig-line">DATA</div>
            </div>
            <div className="sig-cell">
              <div className="field-val" style={{ marginBottom: 4, fontSize: '8px', color: '#475569' }}>
                {val(episode.requestedByUser?.name)}
              </div>
              <div className="sig-line">ASSINATURA E CARIMBO DO PROFISSIONAL SOLICITANTE (Nº CRM / CNS)</div>
            </div>
          </div>

          <div className="footer-note">
            NO DIA DO ATENDIMENTO O PACIENTE DEVE LEVAR: esta ficha, a autorização do SISREG/SINPEP, cópias do CPF, RG, Cartão SUS e comprovante de residência.
          </div>
        </div>
      </OciA4ZoomViewport>
    </div>,
    document.body,
  );
};

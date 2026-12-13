import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileText } from 'lucide-react';
import type { OciEpisode } from '../../services/oci';
import { useMunicipalityBranding } from '../../hooks/useMunicipalityBranding';
import {
  OCI_A4_COMMON_CSS,
  formatCpf,
  formatDateShortBR,
  printOciHtmlDocument,
} from './OciPrintUtils';
import { OciZoomControls, OciA4ZoomViewport } from './OciZoomControls';

interface OciCounterReferralPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  episode: OciEpisode | null;
}

export const OciCounterReferralPrintModal: React.FC<OciCounterReferralPrintModalProps> = ({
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
  const execName =
    episode.executingHealthCenter?.name || episode.externalExecutingUnitName || '';
  const execCnes =
    episode.executingHealthCenter?.cnes || episode.externalExecutingUnitCnes || '';
  const siblings = episode.siblingDefinitions?.length
    ? episode.siblingDefinitions
    : def
      ? [def]
      : [];
  const items = episode.items || [];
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
      `Ficha de Contrarreferência OCI - ${episode.protocolNumber}`,
      printRef.current.innerHTML,
      OCI_A4_COMMON_CSS,
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex flex-col">
      <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <FileText className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="font-bold text-sm">Ficha de Contrarreferência – OCI</h3>
            <p className="text-xs text-slate-400">
              1ª via: paciente · 2ª via: prontuário • {def?.formattedCode}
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
              <div className="sb-doc-title">FICHA DE CONTRARREFERÊNCIA</div>
              <div className="sb-doc-subtitle">
                OCI – {def?.specialtyArea} | 1ª via: paciente · 2ª via: prontuário
              </div>
              <div className="sb-doc-program">Programa Agora Tem Especialistas – OCI (PMAE)</div>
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
                  <span className="field-label">CNES Solicitante</span>
                  <div className="field-val">{val(reqHc?.cnes)}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sb-section-bar">
            <span>Dados do Atendimento Especializado</span>
          </div>
          <table className="sb-table">
            <tbody>
              <tr>
                <td style={{ width: '50%' }}>
                  <span className="field-label">Unidade Executante</span>
                  <div className="field-val">{val(execName)}</div>
                </td>
                <td style={{ width: '20%' }}>
                  <span className="field-label">CNES Executante</span>
                  <div className="field-val">{val(execCnes)}</div>
                </td>
                <td style={{ width: '30%' }}>
                  <span className="field-label">Nº APAC / Protocolo</span>
                  <div className="field-val">
                    {val(
                      `${episode.apacNumber ? `${episode.apacNumber} • ` : ''}${episode.protocolNumber}`,
                    )}
                  </div>
                </td>
              </tr>
              <tr>
                <td colSpan={3} style={{ padding: 6 }}>
                  <span className="field-label" style={{ marginBottom: 4 }}>
                    Tipo de OCI Realizada ({def?.specialtyArea})
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 10px', fontSize: '8px' }}>
                    {siblings.map((sib) => {
                      const isSel = sib.id === def?.id;
                      return (
                        <div key={sib.id} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                          <span className={`chk ${!blankMode && isSel ? 'checked' : ''}`}>
                            {!blankMode && isSel ? 'X' : ''}
                          </span>
                          <span style={{ fontWeight: isSel ? 700 : 400 }}>
                            {sib.formattedCode} – {sib.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </td>
              </tr>
              <tr>
                <td>
                  <span className="field-label">Data da 1ª Consulta</span>
                  <div className="field-val">{val(formatDateShortBR(episode.firstConsultationDate))}</div>
                </td>
                <td>
                  <span className="field-label">Data do Retorno</span>
                  <div className="field-val">{val(formatDateShortBR(episode.returnConsultationDate))}</div>
                </td>
                <td>
                  <span className="field-label">Tempo de Execução (SLA)</span>
                  <div className="field-val">
                    {val(`${episode.sla.daysElapsed} dias (Teto: ${def?.slaDays || 60} dias)`)}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sb-section-bar">
            <span>Exames Realizados na OCI e Resultados / Laudos Resumidos</span>
          </div>
          <table className="sb-table">
            <thead>
              <tr>
                <th style={{ width: '34%' }}>Procedimento / Exame (SIGTAP)</th>
                <th style={{ width: '14%' }}>Data</th>
                <th style={{ width: '52%' }}>Resultado / Laudo Resumido</th>
              </tr>
            </thead>
            <tbody>
              {(items.length > 0 ? items : [null, null, null]).map((item, idx) => (
                <tr key={idx}>
                  <td style={{ height: 22 }}>
                    <div className="field-val" style={{ fontSize: '8.2px' }}>
                      {item ? val(`${item.sigtapCode} • ${item.procedureName}`) : ''}
                    </div>
                  </td>
                  <td>
                    <div className="field-val" style={{ fontSize: '8.2px', textAlign: 'center' }}>
                      {item?.performedAt ? val(formatDateShortBR(item.performedAt)) : ''}
                    </div>
                  </td>
                  <td>
                    <div className="field-val" style={{ fontSize: '8.2px', fontWeight: 500 }}>
                      {item ? val(item.resultSummary || (item.status === 'REALIZADO' ? 'Realizado' : '')) : ''}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="sb-table" style={{ marginTop: 6 }}>
            <tbody>
              <tr>
                <td style={{ width: '78%' }}>
                  <span className="field-label">Diagnóstico Final</span>
                  <div className="field-val">{val(episode.clinicalHypothesis)}</div>
                </td>
                <td style={{ width: '22%' }}>
                  <span className="field-label">CID-10</span>
                  <div className="field-val">{val(episode.cid10Primary)}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sb-section-bar">
            <span>Conduta / Desfecho da OCI</span>
          </div>
          <table className="sb-table">
            <tbody>
              <tr>
                <td style={{ width: '50%', padding: 6 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '8.3px' }}>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className={`chk ${!blankMode && episode.outcomeType === 'ALTA_APS' ? 'checked' : ''}`}>
                        {!blankMode && episode.outcomeType === 'ALTA_APS' ? 'X' : ''}
                      </span>
                      <span>Alta com retorno à Atenção Primária (APS)</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className={`chk ${!blankMode && episode.outcomeType === 'PROGRESSAO_OCI' ? 'checked' : ''}`}>
                        {!blankMode && episode.outcomeType === 'PROGRESSAO_OCI' ? 'X' : ''}
                      </span>
                      <span>Progressão para outra OCI</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className={`chk ${!blankMode && episode.outcomeType === 'CIRURGICO' ? 'checked' : ''}`}>
                        {!blankMode && episode.outcomeType === 'CIRURGICO' ? 'X' : ''}
                      </span>
                      <span>Encaminhamento cirúrgico (Opera Paraíba)</span>
                    </div>
                  </div>
                </td>
                <td style={{ width: '50%', padding: 6 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '8.3px' }}>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className={`chk ${!blankMode && episode.outcomeType === 'AMBULATORIO_ESPECIALIZADO' ? 'checked' : ''}`}>
                        {!blankMode && episode.outcomeType === 'AMBULATORIO_ESPECIALIZADO' ? 'X' : ''}
                      </span>
                      <span>Acompanhamento em ambulatório especializado</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className={`chk ${!blankMode && episode.outcomeType === 'PARAIBA_CONTRA_CANCER' ? 'checked' : ''}`}>
                        {!blankMode && episode.outcomeType === 'PARAIBA_CONTRA_CANCER' ? 'X' : ''}
                      </span>
                      <span>Programa Paraíba Contra o Câncer</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className={`chk ${!blankMode && episode.outcomeType === 'OUTRO' ? 'checked' : ''}`}>
                        {!blankMode && episode.outcomeType === 'OUTRO' ? 'X' : ''}
                      </span>
                      <span>Outro: {val(episode.outcomeDetails)}</span>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sb-section-bar">
            <span>Orientações para a Equipe da UBS (Medicações, Metas, Sinais de Alerta e Quando Reencaminhar)</span>
          </div>
          <table className="sb-table">
            <tbody>
              <tr>
                <td style={{ height: 78, padding: 6 }}>
                  <div className="field-val" style={{ fontWeight: 500, lineHeight: 1.4 }}>
                    {val(episode.counterReferralOrientations)}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sig-row" style={{ borderTop: 'none' }}>
            <div className="sig-cell">
              <div className="field-val" style={{ marginBottom: 4 }}>
                {val(formatDateShortBR(episode.concludedAt || episode.returnConsultationDate))}
              </div>
              <div className="sig-line">DATA</div>
            </div>
            <div className="sig-cell">
              <div className="field-val" style={{ marginBottom: 4, fontSize: '8px', color: '#475569' }}>
                {val(episode.concludedByUser?.name)}
              </div>
              <div className="sig-line">ASSINATURA E CARIMBO DO MÉDICO ESPECIALISTA (Nº CRM / CNS)</div>
            </div>
          </div>

          <div className="footer-note">
            1ª VIA PARA O PACIENTE E 2ª VIA PARA O PRONTUÁRIO • Modelo integrado SINPEP (SES/PB e São Bento)
          </div>
        </div>
      </OciA4ZoomViewport>
    </div>,
    document.body,
  );
};

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileCheck } from 'lucide-react';
import type { OciEpisode } from '../../services/oci';
import {
  OCI_A4_COMMON_CSS,
  formatCompetencyBR,
  formatCpf,
  formatDateShortBR,
  printOciHtmlDocument,
} from './OciPrintUtils';
import { OciZoomControls, OciA4ZoomViewport } from './OciZoomControls';

interface OciApacPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  episode: OciEpisode | null;
}

function renderDigitBoxes(code?: string | null) {
  const padded = (code || '').replace(/\D/g, '').padEnd(10, ' ').slice(0, 10);
  return (
    <div className="digit-boxes">
      {padded.split('').map((ch, idx) => (
        <span key={idx} className="digit-box">
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
    </div>
  );
}

export const OciApacPrintModal: React.FC<OciApacPrintModalProps> = ({
  isOpen,
  onClose,
  episode,
}) => {
  const [blankMode, setBlankMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const printRef = useRef<HTMLDivElement>(null);
  const susLogoUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/logo_sus_preto.png`
      : '/logo_sus_preto.png';

  if (!isOpen || !episode) return null;

  const def = episode.definition;
  const patient = episode.patient;
  const reqHc = episode.requestingHealthCenter;
  const execName =
    episode.executingHealthCenter?.name ||
    episode.externalExecutingUnitName ||
    'UNIDADE EXECUTANTE PACTUADA NO PAR (HAB. 38.01)';
  const execCnes =
    episode.executingHealthCenter?.cnes || episode.externalExecutingUnitCnes || '';

  const allItems = episode.items || [];
  const performedOrMandatory = allItems.filter(
    (i) => i.status === 'REALIZADO' || i.isMandatory,
  );
  const secondarySlots = Array.from({ length: 5 }, (_, i) => performedOrMandatory[i] || null);

  const isFemale = (patient?.gender || '').toUpperCase().startsWith('F');
  const isMale = (patient?.gender || '').toUpperCase().startsWith('M');
  const val = (v?: string | null) => (blankMode ? '' : v || '');

  const handlePrint = () => {
    if (!printRef.current) return;
    printOciHtmlDocument(
      `Laudo APAC OCI - ${def?.formattedCode || ''}`,
      printRef.current.innerHTML,
      OCI_A4_COMMON_CSS,
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex flex-col">
      <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <FileCheck className="w-5 h-5 text-sky-400" />
          <div>
            <h3 className="font-bold text-sm">Laudo APAC – OCI (Padrão SUS / SES-PB)</h3>
            <p className="text-xs text-slate-400">
              {def?.formattedCode} • {def?.name} • Protocolo {episode.protocolNumber}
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
          <div className="apac-frame">
            <div className="apac-header">
              <div className="apac-sus-box">
                <img src={susLogoUrl} alt="Logo SUS" className="sus-logo-img" />
                <div className="ms-text">
                  Sistema Único de Saúde
                  <br />
                  Ministério da Saúde
                </div>
              </div>
              <div className="apac-title">
                LAUDO PARA SOLICITAÇÃO/AUTORIZAÇÃO DE
                <br />
                PROCEDIMENTO AMBULATORIAL
              </div>
              <div className="apac-fls">fls. 1/2</div>
            </div>

            <div className="apac-bar">IDENTIFICAÇÃO DO ESTABELECIMENTO DE SAÚDE (SOLICITANTE)</div>
            <div className="apac-section">
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 3.2 }}>
                  <span className="apac-lbl">1 - NOME DO ESTABELECIMENTO DE SAÚDE SOLICITANTE</span>
                  <div className="apac-val">{val(reqHc?.name)}</div>
                </div>
                <div className="apac-field" style={{ flex: 1 }}>
                  <span className="apac-lbl">2 - CNES</span>
                  <div className="apac-val">{val(reqHc?.cnes)}</div>
                </div>
              </div>
            </div>

            <div className="apac-bar">IDENTIFICAÇÃO DO PACIENTE</div>
            <div className="apac-section">
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2.8 }}>
                  <span className="apac-lbl">3 - NOME DO PACIENTE</span>
                  <div className="apac-val">{val(patient?.name)}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.9 }}>
                  <span className="apac-lbl">4 - SEXO</span>
                  <div className="apac-val" style={{ fontSize: '7.5px', display: 'flex', gap: 6, alignItems: 'center' }}>
                    Mas. <span className={`chk ${!blankMode && isMale ? 'checked' : ''}`}>{!blankMode && isMale ? 'X' : ''}</span>
                    Fem. <span className={`chk ${!blankMode && isFemale ? 'checked' : ''}`}>{!blankMode && isFemale ? 'X' : ''}</span>
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 1 }}>
                  <span className="apac-lbl">5 - Nº DO PRONTUÁRIO</span>
                  <div className="apac-val">{val(episode.protocolNumber)}</div>
                </div>
              </div>

              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2.2 }}>
                  <span className="apac-lbl">
                    6 - CARTÃO NACIONAL DE SAÚDE (CNS) —{' '}
                    <span style={{ color: '#b91c1c' }}>INSERIR O CPF (OBRIGATÓRIO)</span>
                  </span>
                  <div className="apac-val">
                    {val(
                      patient?.cpf
                        ? `CPF: ${formatCpf(patient.cpf)}${patient.cns ? ` | CNS: ${patient.cns}` : ''}`
                        : patient?.cns || '',
                    )}
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 1 }}>
                  <span className="apac-lbl">7 - DATA DE NASCIMENTO</span>
                  <div className="apac-val">{val(formatDateShortBR(patient?.birthDate))}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.7 }}>
                  <span className="apac-lbl">8 - RAÇA/COR</span>
                  <div className="apac-val">{val('PARDA')}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.6 }}>
                  <span className="apac-lbl">8.1 - ETNIA</span>
                  <div className="apac-val">{val('—')}</div>
                </div>
              </div>

              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2.4 }}>
                  <span className="apac-lbl">9 - NOME DA MÃE</span>
                  <div className="apac-val">{val('')}</div>
                </div>
                <div className="apac-field" style={{ flex: 1.2 }}>
                  <span className="apac-lbl">10 - TELEFONE DE CONTATO</span>
                  <div className="apac-val">{val(patient?.phone)}</div>
                </div>
              </div>

              <div className="apac-row">
                <div className="apac-field">
                  <span className="apac-lbl">13 - ENDEREÇO (RUA, Nº, BAIRRO)</span>
                  <div className="apac-val">{val(patient?.address)}</div>
                </div>
              </div>

              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2 }}>
                  <span className="apac-lbl">14 - MUNICÍPIO DE RESIDÊNCIA</span>
                  <div className="apac-val">{val(reqHc?.noMunicipio || 'SÃO BENTO')}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.9 }}>
                  <span className="apac-lbl">15 - CÓD. IBGE</span>
                  <div className="apac-val">{val(reqHc?.coMunicipioIbge || '2513901')}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.45 }}>
                  <span className="apac-lbl">16 - UF</span>
                  <div className="apac-val">{val(reqHc?.sgUf || 'PB')}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.85 }}>
                  <span className="apac-lbl">17 - CEP</span>
                  <div className="apac-val">{val(reqHc?.coCep || '58865-000')}</div>
                </div>
              </div>
            </div>

            <div className="apac-bar">PROCEDIMENTO SOLICITADO</div>
            <div className="apac-section">
              <div className="apac-proc-row">
                <div className="apac-field">
                  <span className="apac-lbl">18 - CÓDIGO DO PROCEDIMENTO PRINCIPAL</span>
                  {renderDigitBoxes(def?.sigtapCode)}
                </div>
                <div className="apac-field">
                  <span className="apac-lbl">19 - NOME DO PROCEDIMENTO PRINCIPAL</span>
                  <div className="apac-val" style={{ textAlign: 'center', paddingTop: 2 }}>
                    {def?.name}
                  </div>
                </div>
                <div className="apac-field">
                  <span className="apac-lbl">20 - QTDE.</span>
                  <div className="apac-val" style={{ textAlign: 'center', paddingTop: 2 }}>
                    01
                  </div>
                </div>
              </div>
            </div>

            <div className="apac-bar">PROCEDIMENTO(S) SECUNDÁRIO(S)</div>
            <div className="apac-section">
              {secondarySlots.map((item, idx) => {
                const base = 21 + idx * 3;
                return (
                  <div key={idx} className="apac-proc-row">
                    <div className="apac-field">
                      <span className="apac-lbl">{base} - CÓDIGO DO PROCEDIMENTO SECUNDÁRIO</span>
                      {renderDigitBoxes(item?.sigtapCode)}
                    </div>
                    <div className="apac-field">
                      <span className="apac-lbl">{base + 1} - NOME DO PROCEDIMENTO SECUNDÁRIO</span>
                      <div className="apac-val" style={{ textAlign: 'center', paddingTop: 2 }}>
                        {item?.procedureName || ''}
                      </div>
                    </div>
                    <div className="apac-field">
                      <span className="apac-lbl">{base + 2} - QTDE.</span>
                      <div className="apac-val" style={{ textAlign: 'center', paddingTop: 2 }}>
                        {item ? String(item.quantity || 1).padStart(2, '0') : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="apac-bar">JUSTIFICATIVA DO(S) PROCEDIMENTO(S) SOLICITADO(S)</div>
            <div className="apac-section">
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2.6 }}>
                  <span className="apac-lbl">36 - DESCRIÇÃO DO DIAGNÓSTICO</span>
                  <div className="apac-val">{val(episode.clinicalHypothesis)}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.8 }}>
                  <span className="apac-lbl">37 - CID10 PRINCIPAL</span>
                  <div className="apac-val" style={{ textAlign: 'center' }}>
                    {val(episode.cid10Primary)}
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 0.8 }}>
                  <span className="apac-lbl">38 - CID10 SECUNDÁRIO</span>
                  <div className="apac-val" style={{ textAlign: 'center' }}>
                    {val(episode.cid10Secondary)}
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 0.8 }}>
                  <span className="apac-lbl">39 - CAUSAS ASSOC.</span>
                  <div className="apac-val" style={{ textAlign: 'center' }}>
                    {val(episode.cid10Associated)}
                  </div>
                </div>
              </div>
              <div className="apac-row">
                <div className="apac-field">
                  <span className="apac-lbl">40 - OBSERVAÇÕES</span>
                  <div style={{ minHeight: 50, fontSize: '7.8px', fontWeight: 700, lineHeight: 1.35 }}>
                    {!blankMode && (
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>
                        1ª Consulta: {formatDateShortBR(episode.firstConsultationDate)} • Retorno:{' '}
                        {formatDateShortBR(episode.returnConsultationDate)} • SLA: {def?.slaDays || 60} dias
                      </div>
                    )}
                    <div>{def?.attachNotes}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="apac-bar">SOLICITAÇÃO</div>
            <div className="apac-section">
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2.2 }}>
                  <span className="apac-lbl">41 - NOME DO PROFISSIONAL SOLICITANTE</span>
                  <div className="apac-val">{val(episode.requestedByUser?.name)}</div>
                </div>
                <div className="apac-field" style={{ flex: 0.9 }}>
                  <span className="apac-lbl">42 - DATA DA SOLICITAÇÃO</span>
                  <div className="apac-val" style={{ textAlign: 'center' }}>
                    {val(formatDateShortBR(episode.createdAt))}
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 1.8 }}>
                  <span className="apac-lbl">45 - ASSINATURA E CARIMBO (Nº REGISTRO)</span>
                  <div className="apac-val" style={{ fontSize: '7px', textAlign: 'center', paddingTop: 6 }}>
                    {val('Assinado via SINPEP')}
                  </div>
                </div>
              </div>
            </div>

            <div className="apac-bar">AUTORIZAÇÃO</div>
            <div className="apac-section">
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2 }}>
                  <span className="apac-lbl">46 - NOME DO PROFISSIONAL AUTORIZADOR</span>
                  <div className="apac-val">{val(episode.authorizedByUser?.name)}</div>
                </div>
                <div className="apac-field" style={{ flex: 1 }}>
                  <span className="apac-lbl">50 - DATA AUTORIZAÇÃO</span>
                  <div className="apac-val" style={{ textAlign: 'center' }}>
                    {val(formatDateShortBR(episode.authorizedAt))}
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 1.5 }}>
                  <span className="apac-lbl">52 - Nº DA AUTORIZAÇÃO (APAC)</span>
                  <div className="apac-val" style={{ textAlign: 'center', fontFamily: 'monospace' }}>
                    {val(episode.apacNumber)}
                  </div>
                </div>
              </div>
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 2 }}>
                  <span className="apac-lbl">51 - ASSINATURA E CARIMBO DO AUTORIZADOR</span>
                  <div className="apac-val" style={{ fontSize: '7px', textAlign: 'center', paddingTop: 4 }}>
                    {val(episode.authorizedByUser ? 'Central de Regulação (NGR)' : '')}
                  </div>
                </div>
                <div className="apac-field" style={{ flex: 1.5 }}>
                  <span className="apac-lbl">53 - PERÍODO DE VALIDADE DA APAC (2 COMPETÊNCIAS)</span>
                  <div className="apac-val" style={{ textAlign: 'center' }}>
                    {val(
                      episode.apacStartCompetency && episode.apacEndCompetency
                        ? `${formatCompetencyBR(episode.apacStartCompetency)} a ${formatCompetencyBR(episode.apacEndCompetency)}`
                        : '',
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="apac-bar">IDENTIFICAÇÃO DO ESTABELECIMENTO DE SAÚDE (EXECUTANTE)</div>
            <div className="apac-section">
              <div className="apac-row">
                <div className="apac-field" style={{ flex: 3.2 }}>
                  <span className="apac-lbl">54 - NOME FANTASIA DO ESTABELECIMENTO EXECUTANTE (HAB. 38.01)</span>
                  <div className="apac-val">{val(execName)}</div>
                </div>
                <div className="apac-field" style={{ flex: 1 }}>
                  <span className="apac-lbl">55 - CNES</span>
                  <div className="apac-val">{val(execCnes)}</div>
                </div>
              </div>
            </div>

            <div className="apac-footer-code">
              <span>01-Laudo Solic. Proc. Amb • Padrão SUS / PMAE (Res. CIB-PB 266/2024)</span>
              <span>Trava Anti-Glosa SINPEP: Secundários excluídos do BPA-I</span>
            </div>
          </div>
        </div>
      </OciA4ZoomViewport>
    </div>,
    document.body,
  );
};

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, MapPin } from 'lucide-react';
import type { OciEpisode } from '../../services/oci';
import { useMunicipalityBranding } from '../../hooks/useMunicipalityBranding';
import {
  OCI_A4_COMMON_CSS,
  formatCpf,
  formatDateShortBR,
  printOciHtmlDocument,
} from './OciPrintUtils';
import { OciZoomControls, OciA4ZoomViewport } from './OciZoomControls';

interface OciItineraryPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  episode: OciEpisode | null;
}

export const OciItineraryPrintModal: React.FC<OciItineraryPrintModalProps> = ({
  isOpen,
  onClose,
  episode,
}) => {
  const [zoom, setZoom] = useState(1);
  const printRef = useRef<HTMLDivElement>(null);
  const { branding } = useMunicipalityBranding();

  if (!isOpen || !episode) return null;

  const def = episode.definition;
  const patient = episode.patient;
  const items = [...(episode.items || [])].sort((a, b) => {
    const da = a.scheduledDate || '9999-99-99';
    const db = b.scheduledDate || '9999-99-99';
    if (da !== db) return da.localeCompare(db);
    return (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99');
  });

  const handlePrint = () => {
    if (!printRef.current) return;
    printOciHtmlDocument(
      `Cartão de Itinerário OCI - ${episode.protocolNumber}`,
      printRef.current.innerHTML,
      OCI_A4_COMMON_CSS,
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex flex-col">
      <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <MapPin className="w-5 h-5 text-violet-400" />
          <div>
            <h3 className="font-bold text-sm">Cartão de Itinerário do Paciente – OCI</h3>
            <p className="text-xs text-slate-400">
              Agenda integrada de consultas, exames obrigatórios e preparos • {episode.protocolNumber}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <OciZoomControls zoom={zoom} onChange={setZoom} />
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
              <div className="sb-doc-title">CARTÃO DE ITINERÁRIO DO CUIDADO</div>
              <div className="sb-doc-subtitle">
                Núcleo de Gestão do Cuidado (NGC) • {def?.specialtyArea}
              </div>
              <div className="sb-doc-program">
                Protocolo {episode.protocolNumber} • Prazo SLA: até {formatDateShortBR(episode.slaDeadlineDate)}
              </div>
            </div>
          </div>

          <div className="sb-section-bar">
            <span>Identificação do Paciente e da Oferta de Cuidados Integrados</span>
          </div>
          <table className="sb-table">
            <tbody>
              <tr>
                <td colSpan={2}>
                  <span className="field-label">Paciente</span>
                  <div className="field-val">{patient?.name}</div>
                </td>
                <td>
                  <span className="field-label">CPF</span>
                  <div className="field-val">{formatCpf(patient?.cpf)}</div>
                </td>
                <td>
                  <span className="field-label">Telefone</span>
                  <div className="field-val">{patient?.phone || '—'}</div>
                </td>
              </tr>
              <tr>
                <td colSpan={3}>
                  <span className="field-label">Oferta de Cuidados Integrados (OCI)</span>
                  <div className="field-val">
                    {def?.formattedCode} — {def?.name}
                  </div>
                </td>
                <td>
                  <span className="field-label">Nº APAC / SISREG</span>
                  <div className="field-val">{episode.apacNumber || episode.sisregKey || 'Em regulação'}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="sb-section-bar">
            <span>Cronograma de Consultas, Exames e Preparos Específicos</span>
          </div>
          <table className="sb-table">
            <thead>
              <tr>
                <th style={{ width: '13%' }}>Data / Hora</th>
                <th style={{ width: '31%' }}>Procedimento</th>
                <th style={{ width: '24%' }}>Local / Unidade</th>
                <th style={{ width: '20%' }}>Preparo / Orientações</th>
                <th style={{ width: '12%' }}>Situação</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="field-val" style={{ fontSize: '8.5px' }}>
                      {item.scheduledDate ? formatDateShortBR(item.scheduledDate) : 'A agendar'}
                    </div>
                    {item.scheduledTime && (
                      <div style={{ fontSize: '8px', color: '#334155', fontWeight: 700 }}>
                        {item.scheduledTime}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="field-val" style={{ fontSize: '8.5px' }}>
                      {item.procedureName}
                    </div>
                    <div style={{ fontSize: '7.5px', color: '#475569' }}>
                      {item.sigtapCode} • {item.isMandatory ? 'OBRIGATÓRIO' : 'Eventual'}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '8.2px', fontWeight: 600 }}>
                      {item.executingUnitName ||
                        episode.executingHealthCenter?.name ||
                        episode.externalExecutingUnitName ||
                        'Definido pelo NGC'}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '8px', color: '#1e293b' }}>
                      {item.preparationNotes || 'Sem preparo específico informado.'}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '8px', fontWeight: 800, textAlign: 'center' }}>
                      {item.status}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="attention-box" style={{ marginTop: 10 }}>
            <h4>Orientações Importantes ao Paciente</h4>
            <ul>
              <li>
                <strong>Documentos obrigatórios no dia de cada atendimento:</strong> este Cartão de Itinerário, Ficha de Solicitação/Autorização, cópias de <strong>CPF, RG, Cartão SUS (CNS)</strong> e comprovante de residência.
              </li>
              <li>
                <strong>Em caso de impossibilidade de comparecimento:</strong> avise sua UBS ou o Núcleo de Gestão do Cuidado (NGC) com antecedência mínima de 24h para remarcação sem perda da vaga.
              </li>
              <li>
                <strong>Retorno à UBS:</strong> após concluir todos os exames e a consulta de retorno, entregue a 1ª via da <em>Ficha de Contrarreferência</em> na sua Unidade Básica de Saúde para continuidade do cuidado.
              </li>
            </ul>
          </div>

          <div className="footer-note" style={{ marginTop: 14 }}>
            SINPEP • Gestão Integrada do Cuidado (PMAE / Agora Tem Especialistas)
          </div>
        </div>
      </OciA4ZoomViewport>
    </div>,
    document.body,
  );
};

import React from 'react';
import { Paperclip, Upload, Eye, Download, Trash2, X } from 'lucide-react';
import type { OciAttachment, OciAttachmentCategory } from '../../../services/oci';
import { formatDateBR } from '../../../utils/brazilianFormatters';

interface OciAttachmentsSectionProps {
  attachments?: OciAttachment[];
  isLocked: boolean;
  attachmentCategory: OciAttachmentCategory;
  setAttachmentCategory: (cat: OciAttachmentCategory) => void;
  attachmentDesc: string;
  setAttachmentDesc: (desc: string) => void;
  uploadingAttachment: boolean;
  onUploadAttachment: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onViewAttachment: (att: OciAttachment, downloadOnly: boolean) => void;
  onDeleteAttachment: (attachmentId: string) => void;
  previewAttachment: { att: OciAttachment; url: string } | null;
  onClosePreview: () => void;
}

export const OciAttachmentsSection: React.FC<OciAttachmentsSectionProps> = ({
  attachments,
  isLocked,
  attachmentCategory,
  setAttachmentCategory,
  attachmentDesc,
  setAttachmentDesc,
  uploadingAttachment,
  onUploadAttachment,
  onViewAttachment,
  onDeleteAttachment,
  previewAttachment,
  onClosePreview,
}) => (
  <>
    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Paperclip className="w-4 h-4 text-blue-600" />
            Anexos da OCI ({attachments?.length ?? 0})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Envie laudos de exames, fichas assinadas, autorizações SISREG ou documentos do paciente (PDF, JPG, PNG ou WebP até 15 MB).
          </p>
        </div>
      </div>

      {!isLocked && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 items-center p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <select
            value={attachmentCategory}
            onChange={(e) => setAttachmentCategory(e.target.value as OciAttachmentCategory)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            <option value="LAUDO_EXAME">Laudo de Exame</option>
            <option value="SOLICITACAO">Ficha de Solicitação</option>
            <option value="APAC_ASSINADA">APAC / SISREG Assinada</option>
            <option value="CONTRARREFERENCIA">Contrarreferência</option>
            <option value="DOCUMENTO_PACIENTE">Documento do Paciente</option>
            <option value="OUTRO">Outro Anexo</option>
          </select>
          <input
            type="text"
            value={attachmentDesc}
            onChange={(e) => setAttachmentDesc(e.target.value)}
            placeholder="Descrição / observação do anexo (opcional)"
            className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          />
          <label className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-1.5 cursor-pointer transition">
            <Upload className="w-3.5 h-3.5" />
            {uploadingAttachment ? 'Enviando...' : 'Anexar Arquivo'}
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={onUploadAttachment}
              disabled={uploadingAttachment}
              className="hidden"
            />
          </label>
        </div>
      )}

      {!attachments || attachments.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-4">
          Nenhum anexo enviado para esta OCI até o momento.
        </p>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    {att.category.replace(/_/g, ' ')}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {att.fileName}
                  </span>
                  <span className="text-slate-400">
                    ({Math.max(1, Math.round(att.fileSize / 1024))} KB)
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  Enviado em {formatDateBR(att.createdAt)}
                  {att.uploadedByUser?.name ? ` por ${att.uploadedByUser.name}` : ''}
                  {att.description ? ` — ${att.description}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onViewAttachment(att, false)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Visualizar
                </button>
                <button
                  type="button"
                  onClick={() => onViewAttachment(att, true)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar
                </button>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => onDeleteAttachment(att.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    title="Excluir anexo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>

    {previewAttachment && (
      <div
        className="fixed inset-0 z-50 !mt-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClosePreview}
      >
        <div
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {previewAttachment.att.fileName}
              </p>
              {previewAttachment.att.description && (
                <p className="text-xs text-slate-500 truncate">{previewAttachment.att.description}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <a
                href={previewAttachment.url}
                download={previewAttachment.att.fileName}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar
              </a>
              <button
                type="button"
                onClick={onClosePreview}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-auto p-2">
            {previewAttachment.att.mimeType.startsWith('image/') ? (
              <img
                src={previewAttachment.url}
                alt={previewAttachment.att.fileName}
                className="max-w-full max-h-full object-contain rounded-lg shadow-sm"
              />
            ) : (
              <iframe
                title={previewAttachment.att.fileName}
                src={previewAttachment.url}
                className="w-full h-full border-0 rounded-lg bg-white"
              />
            )}
          </div>
        </div>
      </div>
    )}
  </>
);

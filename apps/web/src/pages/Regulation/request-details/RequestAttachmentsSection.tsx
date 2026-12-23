import React from 'react';
import {
  Paperclip,
  FileText,
  ZoomIn,
  Download,
  Eye,
  ExternalLink,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { RegulationAttachment } from '../../../services/regulation';
import {
  AuthenticatedAttachmentImage,
  isRegulationAttachmentImage,
  isRegulationAttachmentPdf,
} from '../components/RegulationAttachmentPreview';

interface PreviewAttachmentState {
  url: string;
  type: string;
  name: string;
}

interface RequestAttachmentsSectionProps {
  attachments?: RegulationAttachment[];
  canEditAttachments: boolean;
  fieldBadge: React.ReactNode;
  removeAttachmentIds: string[];
  newFiles: File[];
  onPreviewAttachment: (attachment: PreviewAttachmentState) => void;
  onAttachmentAction: (att: RegulationAttachment, mode: 'view' | 'download') => void;
  onToggleRemoveAttachment: (attId: string) => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveNewFile: (index: number) => void;
}

export const RequestAttachmentsSection: React.FC<RequestAttachmentsSectionProps> = ({
  attachments,
  canEditAttachments,
  fieldBadge,
  removeAttachmentIds,
  newFiles,
  onPreviewAttachment,
  onAttachmentAction,
  onToggleRemoveAttachment,
  onFileChange,
  onRemoveNewFile,
}) => {
  return (
    <div
      className={`bg-white dark:bg-slate-900 border rounded-xl p-5 shadow-xs space-y-4 ${
        canEditAttachments
          ? 'border-orange-300 dark:border-orange-700 ring-1 ring-orange-200 dark:ring-orange-900/40'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Paperclip className="w-5 h-5 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            Documentos & Exames Anexados
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {fieldBadge}
          <span className="text-xs text-slate-500 font-semibold">
            {attachments?.length || 0} anexo(s)
          </span>
        </div>
      </div>

      {!attachments || attachments.length === 0 ? (
        <div className="py-6 text-center text-slate-400 dark:text-slate-500 space-y-1">
          <FileText className="w-8 h-8 mx-auto stroke-1" />
          <p className="text-xs">Nenhum exame ou documento foi anexado a esta solicitação.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {attachments.map((att) => {
            const isImg = isRegulationAttachmentImage(att);
            const isPdf = isRegulationAttachmentPdf(att);
            const markedForRemoval = removeAttachmentIds.includes(att.id);

            return (
              <div
                key={att.id}
                className={`border rounded-lg overflow-hidden flex flex-col justify-between transition ${
                  markedForRemoval
                    ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20 opacity-65'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-blue-400'
                }`}
              >
                {isImg ? (
                  <div className="relative group bg-slate-100 dark:bg-slate-950 flex items-center justify-center h-44 overflow-hidden">
                    <AuthenticatedAttachmentImage fileUrl={att.fileUrl} alt={att.fileName} />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewAttachment({
                            url: att.fileUrl,
                            type: att.fileType || 'image/*',
                            name: att.fileName,
                          })
                        }
                        className="px-3 py-1.5 bg-white/90 hover:bg-white text-slate-900 rounded-md text-xs font-bold flex items-center gap-1 shadow-md cursor-pointer transition active:scale-95"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>Ampliar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAttachmentAction(att, 'download')}
                        className="p-1.5 bg-white/90 hover:bg-white text-slate-900 rounded-md shadow-md cursor-pointer transition active:scale-95"
                        title="Baixar imagem"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : isPdf ? (
                  <div className="p-4 flex items-center gap-3 bg-red-50/50 dark:bg-red-950/20 border-b border-red-100 dark:border-red-900/30">
                    <div className="w-10 h-10 rounded-lg bg-red-100 dark:bg-red-900/40 flex items-center justify-center text-red-600 shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 block">
                        Documento PDF
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white truncate block text-xs">
                        {att.fileName}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 flex items-center gap-3 border-b border-slate-200 dark:border-slate-700">
                    <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 shrink-0">
                      <Paperclip className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-900 dark:text-white truncate block text-xs">
                        {att.fileName}
                      </span>
                    </div>
                  </div>
                )}

                <div className="p-3 flex items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900">
                  <div className="min-w-0">
                    <span
                      className={`font-medium truncate block text-[11px] ${
                        markedForRemoval
                          ? 'line-through text-red-600 dark:text-red-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {att.fileName}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {markedForRemoval
                        ? 'Será removido ao reenviar'
                        : att.fileSize
                        ? `${Math.round(att.fileSize / 1024)} KB`
                        : 'Arquivo anexado'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {(isImg || isPdf) && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewAttachment({
                            url: att.fileUrl,
                            type: att.fileType || (isPdf ? 'application/pdf' : 'image/*'),
                            name: att.fileName,
                          })
                        }
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                        title="Visualizar anexo"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAttachmentAction(att, 'view')}
                      className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                      title="Visualizar em nova aba"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAttachmentAction(att, 'download')}
                      className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                      title="Baixar arquivo"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {canEditAttachments && (
                      <button
                        type="button"
                        onClick={() => onToggleRemoveAttachment(att.id)}
                        className={`p-1.5 rounded-md transition cursor-pointer ${
                          markedForRemoval
                            ? 'text-amber-600 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40'
                            : 'text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30'
                        }`}
                        title={markedForRemoval ? 'Desfazer remoção' : 'Remover anexo'}
                      >
                        {markedForRemoval ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canEditAttachments && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <label className="flex items-center justify-center w-full h-24 px-4 border-2 border-dashed border-orange-300 dark:border-orange-700 rounded-lg cursor-pointer hover:bg-orange-50/40 dark:hover:bg-orange-950/20 transition">
            <div className="flex flex-col items-center space-y-1 text-center">
              <Upload className="w-5 h-5 text-orange-600" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Adicionar novos documentos / exames (PDF ou Imagem)
              </span>
            </div>
            <input
              type="file"
              multiple
              accept=".pdf,image/png,image/jpeg,image/jpg"
              className="hidden"
              onChange={onFileChange}
            />
          </label>

          {newFiles.length > 0 && (
            <div className="space-y-1.5">
              {newFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between p-2 rounded bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 text-xs"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {file.name} ({Math.round(file.size / 1024)} KB)
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveNewFile(idx)}
                    className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

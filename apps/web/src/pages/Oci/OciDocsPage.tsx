import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Presentation,
  AlertCircle,
  Loader2,
  Layers,
} from 'lucide-react';
import { ociService } from '../../services/oci';

interface FlowDocItem {
  slug: string;
  title: string;
  category: string;
  summary: string;
  slideCount: number;
}

export const OciDocsPage: React.FC = () => {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug?: string }>();

  const [docs, setDocs] = useState<FlowDocItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [html, setHtml] = useState<string | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    setListError(null);
    ociService
      .listFlowDocs()
      .then((items) => {
        if (!active) return;
        setDocs(items);
      })
      .catch((err: any) => {
        if (!active) return;
        const msg =
          err?.response?.data?.message ||
          'Não foi possível carregar a lista de documentações disponíveis.';
        setListError(Array.isArray(msg) ? msg.join(', ') : msg);
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!slug) {
      setHtml(null);
      setDocError(null);
      setLoadingDoc(false);
      return;
    }

    let active = true;
    setLoadingDoc(true);
    setDocError(null);
    setHtml(null);

    ociService
      .getFlowDocHtml(slug)
      .then((content) => {
        if (!active) return;
        setHtml(content);
      })
      .catch((err: any) => {
        if (!active) return;
        const msg =
          err?.response?.data?.message ||
          'Não foi possível abrir esta apresentação. Verifique suas permissões de acesso.';
        setDocError(Array.isArray(msg) ? msg.join(', ') : msg);
      })
      .finally(() => {
        if (active) setLoadingDoc(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const activeDoc = docs.find((d) => d.slug === slug);

  const handleOpenNewTab = () => {
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  // Visualizador da apresentação selecionada
  if (slug) {
    return (
      <div className="flex flex-col h-[calc(100vh-5.5rem)] gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/docs')}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
              title="Voltar para Documentação de Fluxos"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Presentation className="w-5 h-5 text-blue-600" />
                {activeDoc?.title || 'Apresentação de Fluxo'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeDoc
                  ? `${activeDoc.category} · ${activeDoc.slideCount} slides`
                  : 'Documentação operacional de fluxos do sistema'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenNewTab}
            disabled={!html}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white flex items-center gap-1.5 shadow-sm transition"
          >
            <ExternalLink className="w-4 h-4" />
            Abrir em Nova Aba
          </button>
        </div>

        <div className="flex-1 min-h-0 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-sm relative">
          {loadingDoc && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300 bg-slate-950/90">
              <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
              <span className="text-sm font-medium">Carregando apresentação...</span>
            </div>
          )}

          {docError && !loadingDoc && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-white dark:bg-slate-900">
              <AlertCircle className="w-10 h-10 text-red-500" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 max-w-md">{docError}</p>
              <button
                type="button"
                onClick={() => navigate('/docs')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                Voltar à Documentação
              </button>
            </div>
          )}

          {html && !loadingDoc && (
            <iframe
              title={activeDoc?.title || 'Apresentação de Fluxo — SINPEP'}
              srcDoc={html}
              className="w-full h-full border-0"
              allowFullScreen
            />
          )}
        </div>
      </div>
    );
  }

  // Catálogo da Central de Documentação de Fluxos
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-blue-600" />
            Documentação de Fluxos do Sistema
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Apresentações operacionais dos fluxos assistenciais e administrativos disponíveis para o seu perfil.
          </p>
        </div>
      </div>

      {loadingList && (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span className="text-sm font-medium">Carregando apresentações disponíveis...</span>
        </div>
      )}

      {listError && !loadingList && (
        <div className="p-6 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-center gap-3 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{listError}</span>
        </div>
      )}

      {!loadingList && !listError && docs.length === 0 && (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <Layers className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhuma apresentação de fluxo disponível para o seu perfil atual.
          </p>
        </div>
      )}

      {!loadingList && !listError && docs.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {docs.map((doc) => (
            <div
              key={doc.slug}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-blue-300 dark:hover:border-blue-700 transition"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    {doc.category}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {doc.slideCount} slides
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {doc.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {doc.summary}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => navigate(`/docs/${doc.slug}`)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition"
                >
                  <Presentation className="w-4 h-4" />
                  Abrir Apresentação
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

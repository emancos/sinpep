import React, { useEffect, useRef } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Heading2,
  Heading3,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Quote,
  Minus,
  Undo2,
  Redo2,
  Eraser,
} from 'lucide-react';
import { sanitizeHtml } from '../utils/sanitizeHtml';

export interface RichTextSnippet {
  label: string;
  html: string;
}

export interface RichTextEditorProps {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  ariaLabel?: string;
  minHeightClass?: string;
  snippets?: RichTextSnippet[];
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  id,
  value,
  onChange,
  ariaLabel = 'Editor de texto avançado',
  minHeightClass = 'min-h-[180px] max-h-[280px]',
  snippets = [],
}) => {
  const editorRef = useRef<HTMLDivElement>(null);

  // Sincroniza alterações externas (troca de modelo, restaurar padrão, toggle de CID)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value;
    }
  }, [value]);

  const emitChange = () => {
    if (!editorRef.current) return;
    onChange(sanitizeHtml(editorRef.current.innerHTML));
  };

  const execCmd = (command: string, commandValue?: string) => {
    editorRef.current?.focus();
    if (typeof document.execCommand === 'function') {
      document.execCommand(command, false, commandValue);
    }
    emitChange();
  };

  const insertSnippet = (html: string) => {
    editorRef.current?.focus();
    if (typeof document.execCommand === 'function') {
      const ok = document.execCommand('insertHTML', false, html);
      if (!ok && editorRef.current) {
        editorRef.current.innerHTML += html;
      }
    } else if (editorRef.current) {
      editorRef.current.innerHTML += html;
    }
    emitChange();
  };

  const plainText = value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = plainText ? plainText.split(' ').length : 0;

  const toolbarButtons = [
    { icon: Undo2, title: 'Desfazer', cmd: 'undo' },
    { icon: Redo2, title: 'Refazer', cmd: 'redo' },
    { divider: true },
    { icon: Bold, title: 'Negrito (Ctrl+B)', cmd: 'bold' },
    { icon: Italic, title: 'Itálico (Ctrl+I)', cmd: 'italic' },
    { icon: Underline, title: 'Sublinhado (Ctrl+U)', cmd: 'underline' },
    { icon: Strikethrough, title: 'Tachado', cmd: 'strikeThrough' },
    { divider: true },
    { icon: Heading2, title: 'Título de Seção', cmd: 'formatBlock', val: 'H3' },
    { icon: Heading3, title: 'Parágrafo Normal', cmd: 'formatBlock', val: 'P' },
    { divider: true },
    { icon: List, title: 'Lista com Marcadores', cmd: 'insertUnorderedList' },
    { icon: ListOrdered, title: 'Lista Numerada', cmd: 'insertOrderedList' },
    { icon: Quote, title: 'Citação / Destaque', cmd: 'formatBlock', val: 'BLOCKQUOTE' },
    { icon: Minus, title: 'Linha Separadora', cmd: 'insertHorizontalRule' },
    { divider: true },
    { icon: AlignLeft, title: 'Alinhar à Esquerda', cmd: 'justifyLeft' },
    { icon: AlignCenter, title: 'Centralizar', cmd: 'justifyCenter' },
    { icon: AlignRight, title: 'Alinhar à Direita', cmd: 'justifyRight' },
    { icon: AlignJustify, title: 'Justificar', cmd: 'justifyFull' },
    { divider: true },
    { icon: Eraser, title: 'Limpar Formatação', cmd: 'removeFormat' },
  ];

  return (
    <div className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden shadow-xs focus-within:ring-2 focus-within:ring-teal-500">
      {/* Toolbar Principal */}
      <div
        className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700"
        role="toolbar"
        aria-label="Ferramentas de formatação do relatório"
      >
        {toolbarButtons.map((btn, idx) => {
          if ('divider' in btn) {
            return (
              <span
                key={`div-${idx}`}
                className="w-px h-5 bg-slate-300 dark:bg-slate-600 mx-1"
                aria-hidden="true"
              />
            );
          }
          const Icon = btn.icon;
          return (
            <button
              key={btn.title}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCmd(btn.cmd, btn.val)}
              title={btn.title}
              aria-label={btn.title}
              className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-teal-700 dark:hover:text-teal-300 transition-colors cursor-pointer"
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>

      {/* Blocos Clínicos Rápidos */}
      {snippets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-[11px]">
          <span className="font-bold text-slate-500 dark:text-slate-400 mr-1">
            Inserir bloco:
          </span>
          {snippets.map((snippet) => (
            <button
              key={snippet.label}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertSnippet(snippet.html)}
              className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-semibold transition-colors cursor-pointer"
            >
              + {snippet.label}
            </button>
          ))}
        </div>
      )}

      {/* Área Editável WYSIWYG */}
      <div
        id={id}
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        onInput={emitChange}
        onBlur={emitChange}
        className={`${minHeightClass} overflow-y-auto p-3 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-100 focus:outline-none [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2 [&_blockquote]:border-l-4 [&_blockquote]:border-teal-500 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-300 [&_blockquote]:my-2 [&_hr]:my-3 [&_hr]:border-slate-300`}
      />

      {/* Rodapé com estatísticas */}
      <div className="px-3 py-1 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span>Use a barra superior para formatar negrito, títulos, listas e blocos clínicos</span>
        <span className="font-mono">{wordCount} {wordCount === 1 ? 'palavra' : 'palavras'}</span>
      </div>
    </div>
  );
};

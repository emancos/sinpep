export function formatDateShortBR(dateStr?: string | null): string {
  if (!dateStr) return '___/___/_____';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-BR');
}

export function formatCompetencyBR(comp?: string | null): string {
  if (!comp) return '___/_____';
  const parts = comp.split('-');
  if (parts.length === 2) return `${parts[1]}/${parts[0]}`;
  return comp;
}

export function formatCpf(cpf?: string | null): string {
  const digits = (cpf || '').replace(/\D/g, '');
  if (digits.length !== 11) return cpf || '';
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function printOciHtmlDocument(title: string, htmlBody: string, extraCss = '') {
  const win = window.open('', '_blank', 'width=920,height=1080');
  if (!win) {
    window.print();
    return;
  }

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: A4 portrait; margin: 8mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; background: #fff; line-height: 1.25; }
    ${extraCss}
  </style>
</head>
<body>
  ${htmlBody}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  win.document.close();
}

export const OCI_A4_COMMON_CSS = `
  .sb-header { display: grid; grid-template-columns: 1.15fr 1fr; border: 1.2px solid #1b365d; margin-bottom: 8px; }
  .sb-header-left { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-right: 1.2px solid #1b365d; }
  .sb-crest-img { width: 46px; height: 48px; object-fit: contain; flex-shrink: 0; }
  .sb-crest-fallback { width: 44px; height: 48px; border: 1.5px solid #1b365d; border-radius: 6px; background: #1b365d; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 9px; text-align: center; flex-shrink: 0; }
  .sb-mun-top { font-size: 8px; color: #475569; text-transform: uppercase; }
  .sb-mun-name { font-size: 14px; font-weight: 900; color: #0284c7; line-height: 1.1; }
  .sb-mun-dept { font-size: 9px; font-weight: 700; color: #1b365d; margin-top: 2px; border-top: 1px solid #cbd5e1; padding-top: 2px; }
  .sb-header-right { background: #f0f6fc; padding: 7px 10px; display: flex; flex-direction: column; justify-content: center; text-align: center; }
  .sb-doc-title { font-size: 12px; font-weight: 800; color: #1b365d; }
  .sb-doc-subtitle { font-size: 9px; font-weight: 700; color: #1e293b; margin-top: 2px; }
  .sb-doc-program { font-size: 8px; color: #475569; margin-top: 2px; }
  .sb-section-bar { background: #1b365d; color: #fff; font-size: 9px; font-weight: 700; padding: 4px 8px; text-transform: uppercase; margin-top: 7px; display: flex; justify-content: space-between; align-items: center; }
  .sb-scope-pill { background: #facc15; color: #1e293b; font-size: 7.5px; padding: 1px 6px; border-radius: 3px; font-weight: 800; }
  .sb-table { width: 100%; border-collapse: collapse; font-size: 9px; }
  .sb-table td, .sb-table th { border: 0.8px solid #64748b; padding: 4px 6px; vertical-align: top; }
  .sb-table th { background: #e2e8f0; font-weight: 700; text-align: left; font-size: 8px; }
  .field-label { font-size: 7px; font-weight: 700; color: #334155; text-transform: uppercase; display: block; margin-bottom: 1px; }
  .field-val { font-size: 9px; font-weight: 600; color: #0f172a; min-height: 12px; }
  .chk { display: inline-flex; align-items: center; justify-content: center; width: 11px; height: 11px; border: 1px solid #1e293b; font-size: 8px; font-weight: 900; line-height: 1; flex-shrink: 0; background: #fff; color: #0f172a; }
  .chk.checked { background: #1b365d; color: #fff; border-color: #1b365d; }
  .oci-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 6px; border: 0.8px solid #64748b; border-top: none; }
  .oci-card { border: 0.9px solid #64748b; font-size: 8px; break-inside: avoid; }
  .oci-card.selected { border: 1.6px solid #1b365d; }
  .oci-card-head { background: #fef6d8; border-bottom: 0.8px solid #64748b; padding: 4px 6px; font-weight: 800; display: flex; align-items: flex-start; gap: 5px; }
  .oci-card.selected .oci-card-head { background: #fde68a; }
  .oci-card-row { display: flex; align-items: flex-start; gap: 5px; padding: 2.5px 6px; border-bottom: 0.5px solid #cbd5e1; }
  .oci-card-row:last-child { border-bottom: none; }
  .oci-card-row.mandatory { font-weight: 700; background: #f8fafc; }
  .local-tag { font-size: 6.5px; background: #15803d; color: #fff; padding: 1px 4px; border-radius: 2px; margin-left: auto; white-space: nowrap; }
  .regional-tag { font-size: 6.5px; background: #64748b; color: #fff; padding: 1px 4px; border-radius: 2px; margin-left: auto; white-space: nowrap; }
  .attention-box { border: 0.9px solid #64748b; background: #f8fafc; padding: 6px 8px; font-size: 8px; margin-top: 6px; }
  .attention-box h4 { font-size: 8.2px; font-weight: 800; color: #1b365d; margin-bottom: 3px; text-transform: uppercase; }
  .attention-box ul { padding-left: 14px; }
  .attention-box li { margin-bottom: 2px; }
  .sig-row { display: grid; grid-template-columns: 1fr 2fr; border: 0.8px solid #64748b; }
  .sig-cell { padding: 14px 10px 6px; text-align: center; font-size: 8px; border-right: 0.8px solid #64748b; }
  .sig-cell:last-child { border-right: none; }
  .sig-line { border-top: 0.8px solid #334155; padding-top: 3px; font-weight: 700; color: #334155; }
  .footer-note { text-align: center; font-size: 7.5px; font-weight: 700; color: #1e293b; margin-top: 5px; }
  /* APAC SUS */
  .apac-frame { border: 1.5px solid #000; padding: 4px; }
  .apac-header { display: grid; grid-template-columns: 60mm 1fr 14mm; align-items: center; border: 1px solid #000; padding: 4px 6px; margin-bottom: 4px; }
  .apac-sus-box { display: flex; align-items: center; gap: 6px; }
  .sus-cross { width: 26px; height: 26px; border: 1.5px solid #000; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 15px; }
  .sus-text { font-size: 13px; font-weight: 900; }
  .ms-text { font-size: 7px; line-height: 1.15; border-left: 1px solid #000; padding-left: 5px; font-weight: 700; }
  .apac-title { text-align: center; font-size: 11px; font-weight: 900; font-style: italic; line-height: 1.15; }
  .apac-fls { text-align: right; font-size: 8px; font-weight: 700; font-style: italic; align-self: flex-start; }
  .apac-bar { background: #000; color: #fff; text-align: center; font-size: 7.8px; font-weight: 700; padding: 2px 4px; margin-top: 3px; }
  .apac-section { border: 1px solid #000; border-top: none; padding: 3px 4px; }
  .apac-row { display: flex; gap: 4px; margin-bottom: 3px; }
  .apac-row:last-child { margin-bottom: 0; }
  .apac-field { border: 0.8px solid #334155; padding: 1.5px 4px 2.5px; flex: 1; min-height: 23px; }
  .apac-lbl { font-size: 6px; font-weight: 700; text-transform: uppercase; color: #111; display: block; margin-bottom: 1px; }
  .apac-val { font-size: 8.5px; font-weight: 700; color: #000; min-height: 11px; }
  .digit-boxes { display: inline-flex; gap: 1px; margin-top: 1px; }
  .digit-box { width: 12px; height: 13px; border: 0.7px solid #475569; display: inline-flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 800; font-family: "Courier New", monospace; }
  .apac-proc-row { display: grid; grid-template-columns: 42mm 1fr 15mm; gap: 4px; margin-bottom: 2.5px; }
  .apac-proc-row:last-child { margin-bottom: 0; }
  .apac-footer-code { font-size: 6.5px; color: #334155; margin-top: 3px; display: flex; justify-content: space-between; }
`;

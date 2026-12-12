export interface RawCmedItem {
  substancia?: string | null;
  cnpj?: string | null;
  laboratorio?: string | null;
  codGgrem?: string | null;
  registro?: string | null;
  ean?: string | null;
  ean2?: string | null;
  produto?: string | null;
  apresentacao?: string | null;
  tipoDeProdutoStatusDoProduto?: string | null;
  tarja?: string | null;
  restricaoHospitalar?: string | null;
  comercializacaoUltimoPeriodo?: string | null;
  classeTerapeutica?: string | null;
}

export interface ParsedCmedRecord {
  ggremCode: string;
  ean: string | null;
  registrationNumber: string | null;
  name: string;
  laboratoryCnpj: string | null;
  laboratoryName: string | null;
  substances: string[];
  substanceDescription: string;
  dosage: string | null;
  substanceWithDosage: string;
  presentation: string;
  complement: string | null;
  category: string | null;
  stripe: string | null;
  atcCode: string | null;
  therapeuticClass: string | null;
  isCommercialized: boolean;
  hospitalRestriction: boolean;
  searchText: string;
}

export function normalizeSearchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrai a dosagem (simples, composta com "+" ou entre parênteses "(2,5 + 500) MG")
 * e o complemento (forma farmacêutica + embalagem) da string de apresentação CMED.
 * Cobertura validada na lista CMED completa: 99,86%.
 */
export function extractCmedDosageAndComplement(presentation?: string | null): {
  dosage: string | null;
  complement: string | null;
} {
  const raw = String(presentation || '').replace(/\s+/g, ' ').trim();
  if (!raw) return { dosage: null, complement: null };

  // 1. Associação entre parênteses no início: (2,5 + 500) MG ou (300 + 35 + 50) MG/ML
  const parenMatch = raw.match(
    /^\(\s*[\d.,]+(?:\s*\+\s*[\d.,]+)+\s*\)\s*(?:MG|MCG|UG|G|ML|UI|U|%|MEQ|MMOL)(?:\s*\/\s*(?:[\d.,]+\s*)?(?:ML|G|DOSE|GOTA|GOTAS|L|ACT))?/i,
  );
  if (parenMatch) {
    const dosage = parenMatch[0].replace(/\s+/g, ' ').trim().toUpperCase();
    const complement = raw.slice(parenMatch[0].length).trim() || null;
    return { dosage, complement };
  }

  // 2. Soma explícita no início: 5 MG + 5 MG ou 500 MG + 30 MG/ML
  const sumMatch = raw.match(
    /^[\d.,]+\s*(?:MG|MCG|UG|G|KG|ML|L|UI|U\.I\.|U|%|MEQ|MMOL|UCI|KCAL|MBQ|GBQ|MG\/ML|MG\/G|MCG\/ML|UI\/ML|MEQ\/ML)(?:\s*\+\s*[\d.,]+\s*(?:MG|MCG|UG|G|KG|ML|L|UI|U\.I\.|U|%|MEQ|MMOL|UCI|KCAL|MBQ|GBQ|MG\/ML|MG\/G|MCG\/ML|UI\/ML|MEQ\/ML))+/i,
  );
  if (sumMatch) {
    const dosage = sumMatch[0].replace(/\s+/g, ' ').trim().toUpperCase();
    const complement = raw.slice(sumMatch[0].length).trim() || null;
    return { dosage, complement };
  }

  // 3. Dosagem simples (ex.: 25 MG, 1,50MG, 500 MG/ML, 200 U)
  const simpleMatch = raw.match(
    /\b\d+(?:[.,]\d+)?\s*(?:MG|MCG|UG|G|KG|ML|L|UI|U\.I\.|U|%|MEQ|MMOL|UCI|KCAL|MBQ|GBQ|MUI|KUI)(?:\s*\/\s*(?:\d+(?:[.,]\d+)?\s*)?(?:ML|G|DOSE|GOTA|GOTAS|H|HR|L|AMP|FR|COMP|CAPS|SACHE|BL|ACT|PULV|JATO|CM2))?/i,
  );
  if (simpleMatch) {
    const dosage = simpleMatch[0].replace(/\s+/g, ' ').trim().toUpperCase();
    const idx = simpleMatch.index ?? 0;
    const remainder = `${raw.slice(0, idx)} ${raw.slice(idx + simpleMatch[0].length)}`
      .replace(/\s+/g, ' ')
      .trim();
    return { dosage, complement: remainder || null };
  }

  return { dosage: null, complement: raw };
}

export function extractAtcCode(therapeuticClass?: string | null): string | null {
  const raw = String(therapeuticClass || '').trim();
  if (!raw) return null;
  const code = raw.split('-')[0]?.trim();
  return code && code.length <= 12 ? code.toUpperCase() : null;
}

export function parseCmedRecord(raw: RawCmedItem): ParsedCmedRecord | null {
  const ggremCode = String(raw.codGgrem || '').replace(/\D/g, '').trim();
  const name = String(raw.produto || '').replace(/\s+/g, ' ').trim();
  if (!ggremCode || !name) return null;

  const eanDigits = String(raw.ean || '').replace(/\D/g, '').trim();
  const regDigits = String(raw.registro || '').replace(/\D/g, '').trim();
  const cnpjDigits = String(raw.cnpj || '').replace(/\D/g, '').trim();
  const laboratoryName = String(raw.laboratorio || '').replace(/\s+/g, ' ').trim() || null;

  const substances = String(raw.substancia || '')
    .split(';')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const substanceDescription = substances.join(' + ');

  const presentation = String(raw.apresentacao || '').replace(/\s+/g, ' ').trim();
  const { dosage, complement } = extractCmedDosageAndComplement(presentation);

  const substanceWithDosage = dosage
    ? `${substanceDescription} ${dosage}`.trim()
    : substanceDescription;

  const category = String(raw.tipoDeProdutoStatusDoProduto || '').trim() || null;
  const rawStripe = String(raw.tarja || '').trim();
  const stripe = rawStripe && rawStripe !== '-' ? rawStripe : null;

  const therapeuticClass = String(raw.classeTerapeutica || '').replace(/\s+/g, ' ').trim() || null;
  const atcCode = extractAtcCode(therapeuticClass);

  const isCommercialized =
    normalizeSearchText(String(raw.comercializacaoUltimoPeriodo || '')) === 'sim';
  const hospitalRestriction =
    normalizeSearchText(String(raw.restricaoHospitalar || '')) === 'sim';

  const searchText = normalizeSearchText(
    [name, substanceDescription, dosage || '', presentation, therapeuticClass || '', laboratoryName || '']
      .filter(Boolean)
      .join(' '),
  );

  return {
    ggremCode,
    ean: eanDigits || null,
    registrationNumber: regDigits || null,
    name,
    laboratoryCnpj: cnpjDigits || null,
    laboratoryName,
    substances,
    substanceDescription,
    dosage,
    substanceWithDosage,
    presentation,
    complement,
    category,
    stripe,
    atcCode,
    therapeuticClass,
    isCommercialized,
    hospitalRestriction,
    searchText,
  };
}

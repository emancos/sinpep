export function removeAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function parseCSVLine(text: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ';' && !inQuotes) {
      result.push(cur);
      cur = '';
    } else {
      cur += char;
    }
  }
  result.push(cur);
  return result;
}

export const dosageRegex = /\b(\d+(?:[.,]\d+)?\s*(?:mg(?:\/ml|\/g)?|mcg(?:\/ml)?|g(?:\/env)?|ui(?:\/ml)?|ml|%))\b/i;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  deg: '°',
  ordm: 'º',
  ordf: 'ª',
  Aacute: 'Á', á: 'á',
  Agrave: 'À', agrave: 'à',
  Acirc: 'Â', acirc: 'â',
  Atilde: 'Ã', atilde: 'ã',
  Eacute: 'É', eacute: 'é',
  Ecirc: 'Ê', ecirc: 'ê',
  Iacute: 'Í', iacute: 'í',
  Oacute: 'Ó', oacute: 'ó',
  Ocirc: 'Ô', ocirc: 'ô',
  Otilde: 'Õ', otilde: 'õ',
  Uacute: 'Ú', uacute: 'ú',
  Uuml: 'Ü', uuml: 'ü',
  Ccedil: 'Ç', ccedil: 'ç',
};

function decodePass(str: string): string {
  return str
    .replace(/&#(\d+);/g, (match, dec) => {
      const code = parseInt(dec, 10);
      return !isNaN(code) ? String.fromCharCode(code) : match;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex) => {
      const code = parseInt(hex, 16);
      return !isNaN(code) ? String.fromCharCode(code) : match;
    })
    .replace(/&([a-zA-Z]+);/g, (match, entity) => NAMED_ENTITIES[entity] ?? match);
}

export function decodeHtmlEntities(str?: string | null): string {
  if (!str) return '';
  let decoded = decodePass(str);
  if (decoded.includes('&#') || decoded.includes('&amp;')) {
    decoded = decodePass(decoded);
  }
  return decoded;
}

export interface EsusPatientAddressSource {
  pacienteEndereco?: string | null;
  pacienteNuLogradouro?: string | null;
  pacienteEnderecoComplemento?: string | null;
  pacienteBairro?: string | null;
  pacienteNoMunicipioResidencia?: string | null;
  pacienteUfResidencia?: string | null;
  sgUfCentralSolicitante?: string | null;
  pacienteCep?: string | null;
}

const cleanText = (value?: string | null): string => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'undefined' || trimmed.toLowerCase() === 'null') {
    return '';
  }
  return trimmed;
};

export function formatEsusCep(cep?: string | null): string {
  const digits = cleanText(cep).replace(/\D/g, '');
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return cleanText(cep);
}

export function normalizeEsusGender(raw?: string | null): 'MASCULINO' | 'FEMININO' | 'OUTRO' {
  const normalized = cleanText(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (normalized === 'M' || normalized === 'MASCULINO' || normalized === 'MASC' || normalized === '1') {
    return 'MASCULINO';
  }
  if (normalized === 'F' || normalized === 'FEMININO' || normalized === 'FEM' || normalized === '2') {
    return 'FEMININO';
  }
  return 'OUTRO';
}

export function parseEsusBirthDate(
  raw?: string | null,
  fallbackIso = '1980-01-01T00:00:00.000Z',
): string {
  const text = cleanText(raw);
  if (!text) return fallbackIso;

  // Formato ISO / YYYY-MM-DD (com ou sem hora)
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  // Formato brasileiro DD/MM/YYYY
  const brMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const [, day, month, year] = brMatch;
    const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return fallbackIso;
}

/**
 * Monta o endereço no formato canônico esperado pelo PatientForm:
 * "{Logradouro}, {Número} ({Complemento}) - {Bairro} - {Cidade}/{UF} - CEP: {XXXXX-XXX}"
 */
export function formatEsusAddress(src?: EsusPatientAddressSource | null): string | null {
  if (!src) return null;

  let street = cleanText(src.pacienteEndereco);
  let number = cleanText(src.pacienteNuLogradouro).replace(/^n[º°o.]*\s*/i, '').trim();
  const complement = cleanText(src.pacienteEnderecoComplemento);
  const neighborhood = cleanText(src.pacienteBairro);
  const city = cleanText(src.pacienteNoMunicipioResidencia);
  const rawUf = cleanText(src.pacienteUfResidencia) || cleanText(src.sgUfCentralSolicitante) || 'PB';
  const state = rawUf.slice(0, 2).toUpperCase();
  const cep = formatEsusCep(src.pacienteCep);

  // Se o logradouro já vier com ", nº ..." ou ", 123" embutido e número estiver vazio, separa
  if (street && !number) {
    const embeddedNumberMatch = street.match(/^(.+?),\s*(?:n[º°o.]*\s*)?([A-Za-z0-9/-]+)$/i);
    if (embeddedNumberMatch) {
      const candidateNum = embeddedNumberMatch[2].trim();
      if (/^(S\/?N|\d+[A-Za-z0-9/-]*)$/i.test(candidateNum)) {
        street = embeddedNumberMatch[1].trim();
        number = candidateNum;
      }
    }
  }

  const parts: string[] = [];

  if (street) {
    let streetPart = street;
    if (number) streetPart += `, ${number}`;
    if (complement) streetPart += ` (${complement})`;
    parts.push(streetPart);
  }

  if (neighborhood) {
    parts.push(neighborhood);
  }

  if (city) {
    parts.push(state ? `${city}/${state}` : city);
  }

  if (cep) {
    parts.push(`CEP: ${cep}`);
  }

  return parts.length > 0 ? parts.join(' - ') : null;
}

/**
 * Converte endereços legados salvos anteriormente pelo importador e-SUS
 * (ex.: "PROJETADA, nº S/N, BELARMINO LUCIO, SÃO BENTO, CEP 58865000")
 * para o formato canônico do SINPeP.
 */
export function normalizeLegacyEsusAddress(address?: string | null): string | null {
  const raw = cleanText(address);
  if (!raw) return null;

  // Caso 1: Formato legado do esus-import separado por vírgula (sem " - ")
  if (!raw.includes(' - ') && (/\bCEP\s+\d{5}-?\d{3}\b/i.test(raw) || /,\s*n[º°]\s*/i.test(raw))) {
    const tokens = raw.split(',').map((t) => t.trim()).filter(Boolean);
    let cep = '';

    if (tokens.length > 0 && /^CEP[:\s]+/i.test(tokens[tokens.length - 1])) {
      cep = tokens.pop()!.replace(/^CEP[:\s]+/i, '').trim();
    }

    let street = '';
    let number = '';
    let neighborhood = '';
    let city = '';

    if (tokens.length > 0) {
      street = tokens.shift()!;
    }

    if (tokens.length > 0 && /^n[º°]\s*/i.test(tokens[0])) {
      number = tokens.shift()!.replace(/^n[º°]\s*/i, '').trim();
    }

    if (tokens.length >= 2) {
      city = tokens.pop()!;
      neighborhood = tokens.join(', ');
    } else if (tokens.length === 1) {
      neighborhood = tokens[0];
    }

    return formatEsusAddress({
      pacienteEndereco: street,
      pacienteNuLogradouro: number,
      pacienteBairro: neighborhood,
      pacienteNoMunicipioResidencia: city,
      pacienteUfResidencia: 'PB',
      pacienteCep: cep,
    });
  }

  // Caso 2: Formato legado da recepção com "undefined" literal ou CEP sem máscara
  if (raw.includes('undefined') || /CEP:\s*\d{8}\b/.test(raw)) {
    const cleanedParts = raw
      .split(' - ')
      .map((part) => part.trim())
      .filter((part) => part && part.toLowerCase() !== 'undefined' && part !== 'CEP: undefined')
      .map((part) => {
        if (/^CEP:\s*\d{8}$/i.test(part)) {
          const digits = part.replace(/\D/g, '');
          return `CEP: ${digits.slice(0, 5)}-${digits.slice(5)}`;
        }
        return part;
      });
    return cleanedParts.length > 0 ? cleanedParts.join(' - ') : null;
  }

  return raw;
}

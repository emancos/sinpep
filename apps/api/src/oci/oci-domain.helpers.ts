import { BadRequestException } from '@nestjs/common';

export type SlaSemaphore = 'VERDE' | 'AMARELO' | 'VERMELHO';

export function computeEndCompetency(startCompetency: string, validityCompetencies = 2): string {
  const match = /^(\d{4})-(\d{2})$/.exec((startCompetency || '').trim());
  if (!match) {
    throw new BadRequestException('Competência inicial inválida. Utilize o formato AAAA-MM.');
  }
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) {
    throw new BadRequestException('Mês da competência inválido.');
  }
  const totalMonths = year * 12 + (month - 1) + Math.max(1, validityCompetencies) - 1;
  const endYear = Math.floor(totalMonths / 12);
  const endMonth = (totalMonths % 12) + 1;
  return `${endYear}-${String(endMonth).padStart(2, '0')}`;
}

export function calculateAgeYears(birthDateStr: string, refDate = new Date()): number {
  const birth = new Date(birthDateStr);
  if (Number.isNaN(birth.getTime())) return 0;
  let age = refDate.getFullYear() - birth.getFullYear();
  const monthDiff = refDate.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && refDate.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function computeSlaInfo(
  createdAtStr: string,
  slaDeadlineDateStr: string,
  slaDays: number,
  status: string,
  now = new Date(),
): { daysElapsed: number; daysRemaining: number; semaphore: SlaSemaphore } {
  const created = new Date(createdAtStr);
  const deadline = new Date(`${slaDeadlineDateStr}T23:59:59`);
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysElapsed = Math.max(0, Math.floor((now.getTime() - created.getTime()) / msPerDay));
  const daysRemaining = Math.ceil((deadline.getTime() - now.getTime()) / msPerDay);

  if (['CONCLUIDA', 'PRONTA_FATURAMENTO', 'FATURADA', 'CANCELADA', 'NEGADA'].includes(status)) {
    return { daysElapsed, daysRemaining, semaphore: 'VERDE' };
  }
  if (daysRemaining < 0) {
    return { daysElapsed, daysRemaining, semaphore: 'VERMELHO' };
  }
  const ratio = slaDays > 0 ? daysElapsed / slaDays : 0;
  if (ratio >= 0.6 || daysRemaining <= 10) {
    return { daysElapsed, daysRemaining, semaphore: 'AMARELO' };
  }
  return { daysElapsed, daysRemaining, semaphore: 'VERDE' };
}

function normalizeText(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

const SPECIALTY_KEYWORDS: Record<string, string[]> = {
  CARDIOLOGIA: ['CARDIOL', '225120'],
  ORTOPEDIA: ['ORTOPED', 'TRAUMATOL', '225270'],
  ONCOLOGIA: ['ONCOL', 'MASTOL', 'UROLOG', 'GASTRO', 'PROCTO', 'GINEC', 'CANCER', '225121'],
  OFTALMOLOGIA: ['OFTALM', '225265'],
  OTORRINOLARINGOLOGIA: ['OTORRIN', '225275'],
  GINECOLOGIA: ['GINEC', 'OBSTETR', '225250'],
};

const EXAM_KEYWORDS_STOPWORDS = new Set([
  'DE', 'DA', 'DO', 'DAS', 'DOS', 'EM', 'NO', 'NA', 'COM', 'SEM', 'POR', 'PARA', 'E', 'OU',
  'COMPATIVEL', 'CID', 'TIPO', 'VIA', 'PELO', 'SISTEMA', 'EXAME', 'EXAMES', 'RECURSOS', 'AVALIACAO',
]);

export function doesSlotMatchOciProcedure(
  slotInfo: {
    procedureCode?: string | null;
    procedureName?: string | null;
    procedureGroupName?: string | null;
    doctorSpecialtyNames?: string[];
    scheduleCbo?: string | null;
    scheduleType?: string | null;
  },
  filter: {
    specialtyArea?: string;
    procedureCode?: string;
    procedureName?: string;
    category?: string;
  },
): boolean {
  const category = (filter.category || '').toUpperCase();
  const specialty = (filter.specialtyArea || '').toUpperCase();
  const haystack = normalizeText(
    [
      slotInfo.procedureName,
      slotInfo.procedureGroupName,
      ...(slotInfo.doctorSpecialtyNames || []),
      slotInfo.scheduleCbo,
    ]
      .filter(Boolean)
      .join(' '),
  );

  // 1. Consultas / Retornos / Teleconsultas: exige correspondência com a especialidade da OCI
  if (['CONSULTA', 'RETORNO', 'TELECONSULTA'].includes(category)) {
    const keywords = SPECIALTY_KEYWORDS[specialty] || (specialty ? [normalizeText(specialty)] : []);
    if (keywords.length === 0) return true;
    return keywords.some((kw) => haystack.includes(kw));
  }

  // 2. Exames: casa por código SIGTAP exato OU por palavras-chave semânticas do exame
  if (category === 'EXAME') {
    const targetCode = (filter.procedureCode || '').replace(/\D/g, '');
    const slotCode = (slotInfo.procedureCode || '').replace(/\D/g, '');
    if (targetCode && slotCode && targetCode === slotCode) {
      return true;
    }

    const procWords = normalizeText(filter.procedureName)
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !EXAM_KEYWORDS_STOPWORDS.has(w));

    if (procWords.length > 0) {
      // Mapeia abreviações comuns (ex: RADIOGRAFIA -> RX, ULTRASSONOGRAFIA -> USG, ELETROCARDIOGRAMA -> ECG)
      const expanded = new Set(procWords);
      if (procWords.some((w) => w.startsWith('RADIOGRAF'))) expanded.add('RAIO');
      if (procWords.some((w) => w.startsWith('ULTRASSON'))) expanded.add('USG');
      if (procWords.some((w) => w.startsWith('ELETROCARD'))) expanded.add('ECG');
      if (procWords.some((w) => w.startsWith('ECOCARD'))) expanded.add('ECO');
      if (procWords.some((w) => w.startsWith('TOMOGRAF'))) expanded.add('TOMO');
      if (procWords.some((w) => w.startsWith('RESSONANC'))) expanded.add('RESSON');

      return Array.from(expanded).some((kw) => haystack.includes(kw));
    }
  }

  return true;
}

export function calculatePmaeIndicators(input: {
  totalRequested: number;
  totalScheduled: number;
  totalAbsences: number;
  totalCompleted: number;
  totalParPlanned: number;
  totalOfferedSlots: number;
}) {
  const round1 = (n: number) => Math.round(n * 10) / 10;

  // Indicador 1: Taxa de usuários com consultas agendadas a partir das solicitações (%) — Meta > 85%
  const schedulingRate =
    input.totalRequested > 0 ? round1((input.totalScheduled / input.totalRequested) * 100) : 0;

  // Indicador 2: Taxa de absenteísmo nas consultas/procedimentos OCI (%) — Meta < 20%
  const scheduledPlusAbsences = input.totalScheduled + input.totalAbsences;
  const absenteeismRate =
    scheduledPlusAbsences > 0 ? round1((input.totalAbsences / scheduledPlusAbsences) * 100) : 0;

  // Indicador 3: Taxa de sobrecarga / agendamentos acima da capacidade instalada (%) — Meta < 20%
  const overloadExcess = Math.max(0, input.totalScheduled - input.totalOfferedSlots);
  const overloadRate =
    input.totalOfferedSlots > 0
      ? round1((overloadExcess / input.totalOfferedSlots) * 100)
      : 0;

  // Indicador 4: Taxa de alcance da meta de produção PAR (%) — Meta > 85%
  const parAchievementRate =
    input.totalParPlanned > 0 ? round1((input.totalCompleted / input.totalParPlanned) * 100) : 0;

  return {
    schedulingRate: {
      code: 'IND_1',
      title: 'Taxa de Agendamento OCI',
      value: schedulingRate,
      targetText: '> 85%',
      isWithinTarget: input.totalRequested === 0 ? true : schedulingRate >= 85,
      numerator: input.totalScheduled,
      denominator: input.totalRequested,
      periodicity: 'Mensal',
    },
    absenteeismRate: {
      code: 'IND_2',
      title: 'Taxa de Absenteísmo OCI',
      value: absenteeismRate,
      targetText: '< 20%',
      isWithinTarget: scheduledPlusAbsences === 0 ? true : absenteeismRate < 20,
      numerator: input.totalAbsences,
      denominator: scheduledPlusAbsences,
      periodicity: 'Mensal',
    },
    overloadRate: {
      code: 'IND_3',
      title: 'Taxa de Sobrecarga (Acima da Capacidade)',
      value: overloadRate,
      targetText: '< 20%',
      isWithinTarget: input.totalOfferedSlots === 0 ? true : overloadRate < 20,
      numerator: overloadExcess,
      denominator: input.totalOfferedSlots,
      periodicity: 'Mensal',
    },
    parAchievementRate: {
      code: 'IND_4',
      title: 'Alcance da Meta de Produção PAR',
      value: parAchievementRate,
      targetText: '> 85%',
      isWithinTarget: input.totalParPlanned === 0 ? true : parAchievementRate >= 85,
      numerator: input.totalCompleted,
      denominator: input.totalParPlanned,
      periodicity: 'Trimestral / Mensal',
    },
  };
}

export function isEpisodeLocked(status: string): boolean {
  return ['FATURADA', 'CANCELADA', 'EXPIRADA', 'NEGADA'].includes(String(status || '').toUpperCase());
}

export function canManageApacNumber(user: any): boolean {
  const rawProfile = String(user?.activeProfileName || user?.profileName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const permissions: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
  return (
    permissions.includes('admin:access') ||
    rawProfile.includes('administrador') ||
    rawProfile.includes('regulador') ||
    rawProfile.includes('coordenador')
  );
}

export interface ParsedApacRangeTxt {
  unitName: string | null;
  officeNumber: string | null;
  sequenceName: string | null;
  rangeStart: string | null;
  rangeEnd: string | null;
  numbers: Array<{ apacNumber: string; numericSequence: string }>;
}

/**
 * Faz o parse do arquivo .txt oficial da NUPRO/SES-PB de distribuição de numeração APAC-OCI.
 * Extrai metadados do cabeçalho e todos os números (XXXXXXXXXXXX-D) abaixo da linha "faixa de X ate Y".
 */
export function parseApacRangeTxt(content: string): ParsedApacRangeTxt {
  const lines = String(content || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim());

  let unitName: string | null = null;
  let officeNumber: string | null = null;
  let sequenceName: string | null = null;
  let rangeStart: string | null = null;
  let rangeEnd: string | null = null;
  let rangeLineIndex = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const norm = line
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    if (!unitName && norm.startsWith('unidade:')) {
      unitName = line.slice(line.indexOf(':') + 1).trim() || null;
    } else if (!officeNumber && (norm.startsWith('no oficio:') || norm.startsWith('n° oficio:') || norm.startsWith('nº oficio:') || norm.includes('oficio:'))) {
      officeNumber = line.slice(line.indexOf(':') + 1).trim() || null;
    } else if (!sequenceName && norm.includes('sequencia distribuida:')) {
      sequenceName = line.slice(line.indexOf(':') + 1).trim() || null;
    }

    const faixaMatch = norm.match(/faixa\s+de\s+(\d{8,15})\s+ate\s+(\d{8,15})/);
    if (faixaMatch) {
      rangeStart = faixaMatch[1];
      rangeEnd = faixaMatch[2];
      rangeLineIndex = i;
      break;
    }
  }

  const startIdx = rangeLineIndex >= 0 ? rangeLineIndex + 1 : 0;
  const seen = new Set<string>();
  const numbers: Array<{ apacNumber: string; numericSequence: string }> = [];

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^(\d{12})-(\d)$/);
    if (!match) continue;
    const apacNumber = `${match[1]}-${match[2]}`;
    if (seen.has(apacNumber)) continue;
    seen.add(apacNumber);
    numbers.push({
      apacNumber,
      numericSequence: match[1].padStart(12, '0'),
    });
  }

  if (!rangeStart && numbers.length > 0) {
    rangeStart = numbers[0].numericSequence;
    rangeEnd = numbers[numbers.length - 1].numericSequence;
  }

  return {
    unitName,
    officeNumber,
    sequenceName,
    rangeStart,
    rangeEnd,
    numbers,
  };
}

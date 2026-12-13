export type OciSpecialtyArea =
  | 'CARDIOLOGIA'
  | 'ORTOPEDIA'
  | 'ONCOLOGIA'
  | 'OFTALMOLOGIA'
  | 'OTORRINOLARINGOLOGIA'
  | 'GINECOLOGIA';

export type OciExecutionScope = 'MUNICIPAL' | 'REGIONAL_EXTERNA';

const SPECIALTY_CONSULTATION_LABELS: Record<string, string> = {
  CARDIOLOGIA: 'CARDIOLOGIA',
  ORTOPEDIA: 'ORTOPEDIA',
  ONCOLOGIA: 'ONCOLOGIA',
  OFTALMOLOGIA: 'OFTALMOLOGIA',
  OTORRINOLARINGOLOGIA: 'OTORRINOLARINGOLOGIA',
  GINECOLOGIA: 'GINECOLOGIA',
};

/**
 * Converte nomes genéricos SIGTAP (0301010072 / 0301010307) em nomes semânticos por especialidade da OCI.
 * Ex: "CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA" -> "CONSULTA EM ORTOPEDIA".
 */
export function formatSemanticOciProcedureName(
  rawName: string,
  specialtyArea?: string | null,
  category?: string | null,
): string {
  const name = (rawName || '').trim();
  const area = (specialtyArea || '').trim().toUpperCase();
  const label = SPECIALTY_CONSULTATION_LABELS[area] || area;
  if (!label) return name;

  const upper = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (
    category === 'TELECONSULTA' ||
    upper.includes('TELECONSULTA MEDICA NA ATENCAO ESPECIALIZADA')
  ) {
    return `TELECONSULTA EM ${label}`;
  }

  if (
    category === 'CONSULTA' ||
    upper.includes('CONSULTA MEDICA NA ATENCAO ESPECIALIZADA') ||
    upper.includes('CONSULTA MEDICA EM ATENCAO ESPECIALIZADA')
  ) {
    return `CONSULTA EM ${label}`;
  }

  return name;
}

export interface OciCatalogProcedure {
  sigtapCode: string;
  name: string;
  category: 'CONSULTA' | 'EXAME' | 'RETORNO' | 'TELECONSULTA';
  isMandatory: boolean;
  maxQuantity?: number;
}

export interface OciCatalogItem {
  sigtapCode: string;
  formattedCode: string;
  name: string;
  specialtyArea: OciSpecialtyArea;
  defaultExecutionScope: OciExecutionScope;
  slaDays: number;
  minAge: number;
  maxAge: number;
  genderAllowed: 'AMBOS' | 'F' | 'M';
  allowedRequestingCbos: string[];
  parentOciCodes: string[];
  sigtapValue: string;
  clinicalCriteria: string[];
  attentionNotes: string[];
  attachNotes: string;
  procedures: OciCatalogProcedure[];
}

const DEFAULT_ATTACH =
  '* ANEXAR FICHA DE AUTORIZAÇÃO DO SISREG, LAUDOS DOS EXAMES REALIZADOS, FICHA DE CONTRARREFERÊNCIA, XEROX DOS DOCUMENTOS PESSOAIS (CPF, CNS, RG) E COMPROVANTE DE RESIDÊNCIA.';

const CARDIO_ATTENTION = [
  'Estas OCIs são destinadas a PACIENTES MAIORES DE 18 ANOS.',
  'Para as OCIs de PROGRESSÃO da Síndrome Coronariana Crônica, o paciente deve ter passado, obrigatoriamente, pela OCI de Avaliação Cardiológica ou pela OCI de Avaliação Diagnóstica Inicial de SCC.',
  'Dor torácica em repouso, síncope aguda, arritmia instável ou sinais de infarto NÃO são OCI: encaminhar à urgência/SAMU.',
];

const ORTO_ATTENTION = [
  'Critério clínico: sinais e/ou sintomas osteoarticulares e exame físico locomotor com alterações, SEM MELHORA após 6 semanas de tratamento conservador.',
  'Fratura ou trauma recente, sinais de infecção e déficit neurológico agudo NÃO são OCI: encaminhar à urgência.',
  'CBO encaminhadores autorizados: Médicos e Fisioterapeutas.',
];

const ONCO_ATTENTION = [
  'Prazo prioritário (Lei dos 30 dias): investigação diagnóstica oncológica deve ser concluída em até 30 dias.',
  'Regulação via SISREG / Programa Paraíba Contra o Câncer (Referência Regional PAR Macro III).',
];

const OFTALMO_ATTENTION = [
  'Observar rigorosamente a faixa etária da OCI (0 a 8 anos vs. a partir de 9 anos).',
  'CBO encaminhadores autorizados: Médicos e Enfermeiros.',
];

const OTORRINO_ATTENTION = [
  'OCI de Progressão do Déficit Auditivo exige passagem prévia pela Avaliação Diagnóstica Inicial.',
  'CBO encaminhadores autorizados: Médicos e Fonoaudiólogos.',
];

const GINECO_ATTENTION = [
  'Destinada a pacientes do sexo feminino conforme Portaria SAES/MS nº 7.273/2025.',
  'OCIs GIN2 e GIN3 destinam-se à progressão diagnóstica e casos complexos/programação cirúrgica.',
];

export const OCI_CATALOG_35: OciCatalogItem[] = [
  // =========================================================================
  // 1. CARDIOLOGIA (6 OCIs — 2 Municipais em São Bento + 4 Regionais)
  // =========================================================================
  {
    sigtapCode: '0902010018',
    formattedCode: '09.02.01.001-8',
    name: 'OCI AVALIAÇÃO DE RISCO CIRÚRGICO',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'MUNICIPAL',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '130.00',
    clinicalCriteria: [
      'Pacientes a partir de 18 anos com indicação de cirurgias de alto ou intermediário risco.',
      'Sintomas cardiovasculares (dor torácica, dispneia, edema, síncope, sopros) ou fatores de risco (DM, HAS, obesidade, tabagismo).',
      'Idade > 70 anos associada a comorbidades submetidos a cirurgias eletivas.',
    ],
    attentionNotes: CARDIO_ATTENTION,
    attachNotes:
      '* ANEXAR FICHA DE AUTORIZAÇÃO DO SISREG, CÓPIA DO ELETROCARDIOGRAMA, LAUDO DE EXAMES REALIZADOS, FICHA DE CONTRARREFERÊNCIA, XEROX DOS DOCUMENTOS PESSOAIS (CPF, CNS, RG) E COMPROVANTE DE RESIDÊNCIA.',
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211020036', name: 'ELETROCARDIOGRAMA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0204030153', name: 'RADIOGRAFIA DE TÓRAX (PA E PERFIL)', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
      { sigtapCode: '0202020380', name: 'EXAMES LABORATORIAIS PARA RISCO CIRÚRGICO', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
      { sigtapCode: '0301010307', name: 'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'TELECONSULTA', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0902010026',
    formattedCode: '09.02.01.002-6',
    name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'MUNICIPAL',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '200.00',
    clinicalCriteria: [
      'Pacientes a partir de 18 anos com sinais/sintomas cardiovasculares (dor torácica, dispneia, edema periférico, síncope, sopro ou ritmo irregular).',
      'Fatores de risco (DM, HAS, obesidade, dislipidemia, tabagismo) somados a sintomas.',
      'Pressão arterial refratária ao tratamento medicamentoso (informar 2 medidas em dias diferentes).',
    ],
    attentionNotes: CARDIO_ATTENTION,
    attachNotes:
      '* ANEXAR FICHA DE AUTORIZAÇÃO DO SISREG, CÓPIA DO ELETROCARDIOGRAMA, LAUDO DE EXAMES REALIZADOS, FICHA DE CONTRARREFERÊNCIA, XEROX DOS DOCUMENTOS PESSOAIS (CPF, CNS, RG) E COMPROVANTE DE RESIDÊNCIA.',
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211020036', name: 'ELETROCARDIOGRAMA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0205010032', name: 'ECOCARDIOGRAFIA TRANSTORÁCICA', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
      { sigtapCode: '0204030153', name: 'RADIOGRAFIA DE TÓRAX (PA E PERFIL)', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
      { sigtapCode: '0202010295', name: 'EXAMES LABORATORIAIS ESPECÍFICOS', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
      { sigtapCode: '0301010307', name: 'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'TELECONSULTA', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0902010034',
    formattedCode: '09.02.01.003-4',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA INICIAL – SÍNDROME CORONARIANA CRÔNICA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '270.00',
    clinicalCriteria: [
      'Presença de sinais e/ou sintomas de Síndrome Coronariana Crônica associados a fatores de risco em pacientes ≥ 18 anos.',
    ],
    attentionNotes: CARDIO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211020036', name: 'ELETROCARDIOGRAMA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211020060', name: 'TESTE DE ESFORÇO / TESTE ERGOMÉTRICO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0205010032', name: 'ECOCARDIOGRAFIA TRANSTORÁCICA', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
      { sigtapCode: '0301010307', name: 'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'TELECONSULTA', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0902010042',
    formattedCode: '09.02.01.004-2',
    name: 'OCI PROGRESSÃO DA AVALIAÇÃO DIAGNÓSTICA I – SÍNDROME CORONARIANA CRÔNICA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0902010026', '0902010034'],
    sigtapValue: '350.00',
    clinicalCriteria: [
      'Pacientes que passaram pela OCI de Avaliação Cardiológica ou Avaliação Diagnóstica Inicial de SCC e necessitam de estratificação com Ecocardiografia de Estresse.',
    ],
    attentionNotes: CARDIO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0205010016', name: 'ECOCARDIOGRAFIA DE ESTRESSE', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0301010307', name: 'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'TELECONSULTA', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0902010050',
    formattedCode: '09.02.01.005-0',
    name: 'OCI PROGRESSÃO DA AVALIAÇÃO DIAGNÓSTICA II – SÍNDROME CORONARIANA CRÔNICA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0902010026', '0902010034'],
    sigtapValue: '790.00',
    clinicalCriteria: [
      'Pacientes que passaram pela OCI de Avaliação Cardiológica ou Avaliação Diagnóstica Inicial de SCC e necessitam de Cintilografia de Miocárdio.',
    ],
    attentionNotes: CARDIO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0208010025', name: 'CINTILOGRAFIA DE MIOCÁRDIO – ESTRESSE (MÍN. 3 PROJEÇÕES)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0208010033', name: 'CINTILOGRAFIA DE MIOCÁRDIO – REPOUSO (MÍN. 3 PROJEÇÕES)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0301010307', name: 'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'TELECONSULTA', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0902010069',
    formattedCode: '09.02.01.006-9',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA – INSUFICIÊNCIA CARDÍACA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '420.00',
    clinicalCriteria: [
      'Pacientes ≥ 18 anos com sinais/sintomas sugestivos de Insuficiência Cardíaca ou internação no último ano por IC descompensada.',
      'IC com piora de classe funcional ou FE reduzida (≤ 40%) persistente em classe III/IV.',
    ],
    attentionNotes: CARDIO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211020036', name: 'ELETROCARDIOGRAMA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211020060', name: 'TESTE DE ESFORÇO / TESTE ERGOMÉTRICO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211020044', name: 'MONITORAMENTO PELO SISTEMA HOLTER 24 HS (3 CANAIS)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0202010791', name: 'DOSAGEM DE PEPTÍDEOS NATRIURÉTICOS TIPO B (BNP E NT-PROBNP)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0205010032', name: 'ECOCARDIOGRAFIA TRANSTORÁCICA', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },

  // =========================================================================
  // 2. ORTOPEDIA (4 OCIs — 1 Municipal em São Bento + 3 Regionais)
  // =========================================================================
  {
    sigtapCode: '0903010011',
    formattedCode: '09.03.01.001-1',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA EM ORTOPEDIA COM RECURSOS DE RADIOLOGIA',
    specialtyArea: 'ORTOPEDIA',
    defaultExecutionScope: 'MUNICIPAL',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'FISIOTERAPEUTA'],
    parentOciCodes: [],
    sigtapValue: '150.00',
    clinicalCriteria: [
      'Sinais/sintomas osteoarticulares e exame físico locomotor com alterações, sem melhora após 6 semanas de tratamento conservador.',
      'Suspeita de cervicalgia, lombalgia, osteoartrite (coluna/quadril/joelho) ou tendinopatias (ombro/cotovelo/quadril/joelho).',
    ],
    attentionNotes: ORTO_ATTENTION,
    attachNotes:
      '* ANEXAR FICHA DE AUTORIZAÇÃO DO SISREG, LAUDO DE RADIOGRAFIA COMPATÍVEL COM O CID, FICHA DE CONTRARREFERÊNCIA, XEROX DOS DOCUMENTOS PESSOAIS (CPF, CNS, RG) E COMPROVANTE DE RESIDÊNCIA.',
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0204060125', name: 'RADIOGRAFIA COMPATÍVEL COM O CID', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0301010307', name: 'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'TELECONSULTA', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0903010020',
    formattedCode: '09.03.01.002-0',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA EM ORTOPEDIA COM RECURSOS DE RADIOLOGIA E ULTRASSONOGRAFIA',
    specialtyArea: 'ORTOPEDIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'FISIOTERAPEUTA'],
    parentOciCodes: [],
    sigtapValue: '220.00',
    clinicalCriteria: [
      'Alterações osteoarticulares e de partes moles/tendões sem melhora após 6 semanas de tratamento conservador.',
    ],
    attentionNotes: ORTO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0205020062', name: 'ULTRASSONOGRAFIA DE ARTICULAÇÃO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0204060125', name: 'RADIOGRAFIA COMPATÍVEL COM O CID', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0903010038',
    formattedCode: '09.03.01.003-8',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA EM ORTOPEDIA COM RECURSOS DE RADIOLOGIA E TOMOGRAFIA COMPUTADORIZADA',
    specialtyArea: 'ORTOPEDIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'FISIOTERAPEUTA'],
    parentOciCodes: [],
    sigtapValue: '340.00',
    clinicalCriteria: [
      'Alterações osteoarticulares complexas com indicação de Tomografia Computadorizada após falha do manejo conservador (≥ 6 semanas).',
    ],
    attentionNotes: ORTO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0206020023', name: 'TOMOGRAFIA COMPUTADORIZADA COMPATÍVEL COM O CID', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0204060125', name: 'RADIOGRAFIA COMPATÍVEL COM O CID', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0903010046',
    formattedCode: '09.03.01.004-6',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA EM ORTOPEDIA COM RECURSOS DE RESSONÂNCIA MAGNÉTICA',
    specialtyArea: 'ORTOPEDIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'FISIOTERAPEUTA'],
    parentOciCodes: [],
    sigtapValue: '490.00',
    clinicalCriteria: [
      'Alterações osteoarticulares/ligamentares ou radiculopatias com indicação de Ressonância Magnética após falha de tratamento conservador.',
    ],
    attentionNotes: ORTO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0207030030', name: 'RESSONÂNCIA MAGNÉTICA COMPATÍVEL COM O CID', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0204060125', name: 'RADIOGRAFIA COMPATÍVEL COM O CID', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },

  // =========================================================================
  // 3. ONCOLOGIA (10 OCIs — Prazo 30 dias — Referência Regional)
  // =========================================================================
  {
    sigtapCode: '0901010014',
    formattedCode: '09.01.01.001-4',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA INICIAL DE CÂNCER DE MAMA',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '210.00',
    clinicalCriteria: ['Presença de sinais e/ou sintomas suspeitos de câncer de mama (nódulo palpável, descarga papilar sanguinolenta, retração cutânea).'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0204030030', name: 'MAMOGRAFIA DIAGNÓSTICA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0205020097', name: 'ULTRASSONOGRAFIA MAMÁRIA BILATERAL', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010090',
    formattedCode: '09.01.01.009-0',
    name: 'OCI PROGRESSÃO DA AVALIAÇÃO DIAGNÓSTICA DE CÂNCER DE MAMA I',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0901010014'],
    sigtapValue: '280.00',
    clinicalCriteria: ['Paciente com mamografia alterada BI-RADS 4 ou 5 com indicação de PAAF.'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0201010585', name: 'PUNÇÃO ASPIRATIVA DE MAMA POR AGULHA FINA (PAAF)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203010043', name: 'EXAME CITOPATOLÓGICO DE MAMA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010103',
    formattedCode: '09.01.01.010-3',
    name: 'OCI PROGRESSÃO DA AVALIAÇÃO DIAGNÓSTICA DE CÂNCER DE MAMA II',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0901010014'],
    sigtapValue: '360.00',
    clinicalCriteria: ['Paciente com mamografia alterada BI-RADS 4 ou 5 com indicação de Core Biopsy.'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0201010607', name: 'PUNÇÃO DE MAMA POR AGULHA GROSSA (CORE BIOPSY)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020065', name: 'EXAME ANATOMOPATOLÓGICO DE MAMA – BIÓPSIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010138',
    formattedCode: '09.01.01.013-8',
    name: 'OCI DE IMUNOHISTOQUÍMICA DE NEOPLASIA MALIGNA DE MAMA',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0901010103'],
    sigtapValue: '420.00',
    clinicalCriteria: ['Neoplasia maligna de mama confirmada em biópsia necessitando painel imuno-histoquímico (RE, RP, HER2, Ki67).'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020049', name: 'IMUNOHISTOQUÍMICA DE NEOPLASIAS MALIGNAS', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010057',
    formattedCode: '09.01.01.005-7',
    name: 'OCI INVESTIGAÇÃO DIAGNÓSTICA INICIAL DE CÂNCER DE COLO DO ÚTERO',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '240.00',
    clinicalCriteria: ['Alterações do citopatológico do colo uterino e/ou anormalidades no exame ginecológico suspeitas de neoplasia.'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211040029', name: 'COLPOSCOPIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0201010666', name: 'BIÓPSIA DO COLO UTERINO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020081', name: 'ANATOMOPATOLÓGICO DO COLO UTERINO – BIÓPSIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010111',
    formattedCode: '09.01.01.011-1',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA E TERAPÊUTICA DE CÂNCER DE COLO DO ÚTERO I',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0901010057'],
    sigtapValue: '350.00',
    clinicalCriteria: ['Anatomopatológico do colo uterino alterado (NIC II ou NIC III) com indicação de Excisão Tipo I (CAF I).'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211040029', name: 'COLPOSCOPIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0409060089', name: 'EXCISÃO TIPO I DO COLO UTERINO (CAF I)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020081', name: 'ANATOMOPATOLÓGICO DO COLO UTERINO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010120',
    formattedCode: '09.01.01.012-0',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA E TERAPÊUTICA DE CÂNCER DE COLO DO ÚTERO II',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0901010057'],
    sigtapValue: '390.00',
    clinicalCriteria: ['Anatomopatológico do colo uterino alterado (NIC II ou NIC III) com indicação de Excisão Tipo II (CAF II).'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211040029', name: 'COLPOSCOPIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0409060305', name: 'EXCISÃO TIPO II DO COLO UTERINO (CAF II)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020081', name: 'ANATOMOPATOLÓGICO DO COLO UTERINO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010049',
    formattedCode: '09.01.01.004-9',
    name: 'OCI PROGRESSÃO DA AVALIAÇÃO DIAGNÓSTICA DE CÂNCER DE PRÓSTATA',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 40,
    maxAge: 130,
    genderAllowed: 'M',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '410.00',
    clinicalCriteria: ['PSA total > 4,0 ng/mL e/ou toque retal anormal suspeito de neoplasia prostática.'],
    attentionNotes: [
      ...ONCO_ATTENTION,
      'ATENÇÃO AO PREPARO: Ciprofloxacino 500mg 12/12h no dia anterior + laxante retal + profilaxia no dia do procedimento.',
    ],
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0205020119', name: 'ULTRASSONOGRAFIA DE PRÓSTATA (VIA TRANSRETAL)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0201010410', name: 'BIÓPSIA DE PRÓSTATA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020030', name: 'EXAME ANATOMOPATOLÓGICO DA BIÓPSIA DE PRÓSTATA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010073',
    formattedCode: '09.01.01.007-3',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA DE CÂNCER GÁSTRICO',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '310.00',
    clinicalCriteria: ['Presença de sinais/sintomas de alarme suspeitos de câncer gástrico (disfagia, perda ponderal, anemia ferropriva, vômitos persistentes).'],
    attentionNotes: ONCO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0209010037', name: 'ESOFAGOGASTRODUODENOSCOPIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020030', name: 'EXAME ANATOMOPATOLÓGICO DE BIÓPSIA', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0901010081',
    formattedCode: '09.01.01.008-1',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA DE CÂNCER COLORRETAL',
    specialtyArea: 'ONCOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '380.00',
    clinicalCriteria: ['Sinais/sintomas suspeitos de câncer colorretal (hematoquezia, alteração recente do hábito intestinal, massa abdominal, anemia inexplicada).'],
    attentionNotes: [...ONCO_ATTENTION, 'ATENÇÃO: Entregar protocolo de preparo intestinal para colonoscopia.'],
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0209010029', name: 'COLONOSCOPIA (COLOSCOPIA)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020030', name: 'EXAME ANATOMOPATOLÓGICO DE BIÓPSIA', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },

  // =========================================================================
  // 4. OTORRINOLARINGOLOGIA (3 OCIs — Referência Regional)
  // =========================================================================
  {
    sigtapCode: '0904010015',
    formattedCode: '09.04.01.001-5',
    name: 'OCI AVALIAÇÃO INICIAL DIAGNÓSTICA DE DÉFICIT AUDITIVO',
    specialtyArea: 'OTORRINOLARINGOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 8,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'FONOAUDIOLOGO'],
    parentOciCodes: [],
    sigtapValue: '160.00',
    clinicalCriteria: ['Pacientes ≥ 8 anos com suspeita de déficit auditivo, hipoacusia progressiva, zumbido ou exposição ocupacional a ruído.'],
    attentionNotes: OTORRINO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211070041', name: 'AUDIOMETRIA TONAL LIMIAR E VOCAL', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211070203', name: 'IMITANCIOMETRIA', category: 'EXAME', isMandatory: false, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0904010023',
    formattedCode: '09.04.01.002-3',
    name: 'OCI PROGRESSÃO DA AVALIAÇÃO DIAGNÓSTICA DE DÉFICIT AUDITIVO',
    specialtyArea: 'OTORRINOLARINGOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'FONOAUDIOLOGO'],
    parentOciCodes: ['0904010015'],
    sigtapValue: '290.00',
    clinicalCriteria: ['Pacientes que já passaram pela avaliação diagnóstica inicial de déficit auditivo e necessitam de Potencial Evocado Auditivo (BERA).'],
    attentionNotes: OTORRINO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211070041', name: 'AUDIOMETRIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211070262', name: 'POTENCIAL EVOCADO AUDITIVO (BERA)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0904010031',
    formattedCode: '09.04.01.003-1',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA DE NASOFARINGE E DE OROFARINGE',
    specialtyArea: 'OTORRINOLARINGOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '230.00',
    clinicalCriteria: ['Sinais/sintomas em nasofaringe ou orofaringe (disfonia persistente > 15 dias, obstrução nasal refratária, lesão suspeita).'],
    attentionNotes: OTORRINO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0209040041', name: 'VIDEOLARINGOSCOPIA / LARINGOSCOPIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },

  // =========================================================================
  // 5. OFTALMOLOGIA (7 OCIs — Referência Regional)
  // =========================================================================
  {
    sigtapCode: '0905010019',
    formattedCode: '09.05.01.001-9',
    name: 'OCI AVALIAÇÃO INICIAL EM OFTALMOLOGIA – 0 A 8 ANOS',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 8,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '190.00',
    clinicalCriteria: ['Crianças de 0 a 8 anos em 1ª consulta oftalmológica, teste do olhinho alterado, prematuridade, síndrome de Down ou queixas visuais.'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211060259', name: 'TESTE ORTÓPTICO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060020', name: 'BIOMICROSCOPIA DE FUNDO DE OLHO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0905010027',
    formattedCode: '09.05.01.002-7',
    name: 'OCI AVALIAÇÃO DE ESTRABISMO',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '210.00',
    clinicalCriteria: ['Suspeita ou diagnóstico de estrabismo (crianças 0 a 8 anos prioritárias, diplopia, estrabismo residual ou de surgimento agudo).'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211060259', name: 'TESTE ORTÓPTICO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060020', name: 'BIOMICROSCOPIA DE FUNDO DE OLHO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060232', name: 'TONOMETRIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0905010035',
    formattedCode: '09.05.01.003-5',
    name: 'OCI AVALIAÇÃO INICIAL EM OFTALMOLOGIA – A PARTIR DE 9 ANOS',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 9,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '185.00',
    clinicalCriteria: ['Pacientes a partir de 9 anos com redução de acuidade visual, catarata, glaucoma, DMRI ou queixas oculares gerais.'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211060020', name: 'BIOMICROSCOPIA DE FUNDO DE OLHO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060232', name: 'TONOMETRIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0905010043',
    formattedCode: '09.05.01.004-3',
    name: 'OCI AVALIAÇÃO DE RETINOPATIA DIABÉTICA',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '240.00',
    clinicalCriteria: ['Diabéticos tipo I, diabéticos tipo II em uso de insulina, gestantes diabéticas ou história de retinopatia diabética.'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211060020', name: 'BIOMICROSCOPIA DE FUNDO DE OLHO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060232', name: 'TONOMETRIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060178', name: 'RETINOGRAFIA COLORIDA BINOCULAR', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0905010051',
    formattedCode: '09.05.01.005-1',
    name: 'OCI AVALIAÇÃO INICIAL PARA ONCOLOGIA OFTALMOLÓGICA',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '290.00',
    clinicalCriteria: ['Pacientes com suspeita de tumores oculares, orbitários, de vias lacrimais ou palpebrais.'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211060020', name: 'BIOMICROSCOPIA DE FUNDO DE OLHO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060232', name: 'TONOMETRIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0205020089', name: 'ULTRASSONOGRAFIA DE GLOBO OCULAR', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0905010060',
    formattedCode: '09.05.01.006-0',
    name: 'OCI AVALIAÇÃO DIAGNÓSTICA EM NEURO OFTALMOLOGIA',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '310.00',
    clinicalCriteria: ['Pacientes com suspeita de comprometimento do nervo óptico ou vias ópticas.'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0211060020', name: 'BIOMICROSCOPIA DE FUNDO DE OLHO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060232', name: 'TONOMETRIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060038', name: 'CAMPIMETRIA COMPUTADORIZADA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0905010078',
    formattedCode: '09.05.01.007-8',
    name: 'OCI EXAMES OFTALMOLÓGICOS SOB SEDAÇÃO',
    specialtyArea: 'OFTALMOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: [],
    sigtapValue: '420.00',
    clinicalCriteria: ['Crianças e/ou adultos não colaborativos em avaliação oftalmológica ambulatorial prévia.'],
    attentionNotes: OFTALMO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0417010060', name: 'SEDAÇÃO PARA EXAMES OFTALMOLÓGICOS', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0211060127', name: 'MAPEAMENTO DE RETINA / TONOMETRIA SOB SEDAÇÃO', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },

  // =========================================================================
  // 6. GINECOLOGIA (5 OCIs — Portaria SAES/MS 7.273/2025 — Referência Regional)
  // =========================================================================
  {
    sigtapCode: '0906010012',
    formattedCode: '09.06.01.001-2',
    name: 'OCI GIN1 – AVALIAÇÃO DIAGNÓSTICA INICIAL DE SAÚDE DA MULHER (GINECOLOGIA) I',
    specialtyArea: 'GINECOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '190.00',
    clinicalCriteria: ['Presença de sinais e/ou sintomas pélvicos e alterações menstruais com indicação de ultrassonografia transvaginal.'],
    attentionNotes: GINECO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0205020186', name: 'ULTRASSONOGRAFIA TRANSVAGINAL', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0906010020',
    formattedCode: '09.06.01.002-0',
    name: 'OCI GIN1 – AVALIAÇÃO DIAGNÓSTICA INICIAL DE SAÚDE DA MULHER (GINECOLOGIA) II',
    specialtyArea: 'GINECOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO', 'ENFERMEIRO'],
    parentOciCodes: [],
    sigtapValue: '190.00',
    clinicalCriteria: ['Sinais/sintomas pélvicos e alterações menstruais quando a via transvaginal é contraindicada ou não aceita pela paciente.'],
    attentionNotes: GINECO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0205020160', name: 'ULTRASSONOGRAFIA PÉLVICA (GINECOLÓGICA)', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0906010039',
    formattedCode: '09.06.01.003-9',
    name: 'OCI GIN2 – PROGRESSÃO SANGRAMENTO UTERINO ANORMAL I (HISTEROSCOPIA)',
    specialtyArea: 'GINECOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0906010012', '0906010020'],
    sigtapValue: '420.00',
    clinicalCriteria: ['Alterações da cavidade uterina com necessidade de avaliação complementar por histeroscopia cirúrgica + biópsia.'],
    attentionNotes: GINECO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0409060160', name: 'HISTEROSCOPIA CIRÚRGICA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020030', name: 'ANATOMOPATOLÓGICO DA BIÓPSIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0906010047',
    formattedCode: '09.06.01.004-7',
    name: 'OCI GIN2 – PROGRESSÃO SANGRAMENTO UTERINO ANORMAL II (AMIU)',
    specialtyArea: 'GINECOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0906010012', '0906010020'],
    sigtapValue: '340.00',
    clinicalCriteria: ['Alterações da cavidade uterina com indicação de biópsia de endométrio por aspiração manual intrauterina (AMIU).'],
    attentionNotes: GINECO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0201010208', name: 'BIÓPSIA DE ENDOMÉTRIO POR ASPIRAÇÃO MANUAL INTRAUTERINA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
      { sigtapCode: '0203020030', name: 'ANATOMOPATOLÓGICO DA BIÓPSIA', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
  {
    sigtapCode: '0906010055',
    formattedCode: '09.06.01.005-5',
    name: 'OCI GIN3 – ENDOMETRIOSE PROFUNDA – CASOS COMPLEXOS E PROGRAMAÇÃO CIRÚRGICA',
    specialtyArea: 'GINECOLOGIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 60,
    minAge: 0,
    maxAge: 130,
    genderAllowed: 'F',
    allowedRequestingCbos: ['MEDICO'],
    parentOciCodes: ['0906010012', '0906010020'],
    sigtapValue: '510.00',
    clinicalCriteria: ['Pacientes com suspeita ou diagnóstico de Endometriose Profunda em programação cirúrgica.'],
    attentionNotes: GINECO_ATTENTION,
    attachNotes: DEFAULT_ATTACH,
    procedures: [
      { sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, maxQuantity: 2 },
      { sigtapCode: '0207030022', name: 'RESSONÂNCIA MAGNÉTICA DE BACIA / PELVE / ABDÔMEN INFERIOR', category: 'EXAME', isMandatory: true, maxQuantity: 1 },
    ],
  },
];

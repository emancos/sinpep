import {
  formatEsusAddress,
  formatEsusCep,
  normalizeEsusGender,
  normalizeLegacyEsusAddress,
  parseEsusBirthDate,
} from './esus-patient-normalizer.util';

describe('esus-patient-normalizer.util', () => {
  it('formats e-SUS address into canonical SINPeP format matching PatientForm', () => {
    expect(
      formatEsusAddress({
        pacienteEndereco: 'PROJETADA',
        pacienteNuLogradouro: 'nº S/N',
        pacienteBairro: 'BELARMINO LUCIO',
        pacienteNoMunicipioResidencia: 'SÃO BENTO',
        pacienteUfResidencia: 'pb',
        pacienteCep: '58865000',
      }),
    ).toBe('PROJETADA, S/N - BELARMINO LUCIO - SÃO BENTO/PB - CEP: 58865-000');

    expect(
      formatEsusAddress({
        pacienteEndereco: 'RUA DAS FLORES, 120',
        pacienteEnderecoComplemento: 'CASA B',
        pacienteBairro: 'CENTRO',
        pacienteNoMunicipioResidencia: 'SÃO BENTO',
        sgUfCentralSolicitante: 'PB',
        pacienteCep: '58865-000',
      }),
    ).toBe('RUA DAS FLORES, 120 (CASA B) - CENTRO - SÃO BENTO/PB - CEP: 58865-000');
  });

  it('normalizes legacy comma-separated e-SUS addresses and reception undefined artifacts', () => {
    expect(
      normalizeLegacyEsusAddress('PROJETADA, nº S/N, BELARMINO LUCIO, SÃO BENTO, CEP 58865000'),
    ).toBe('PROJETADA, S/N - BELARMINO LUCIO - SÃO BENTO/PB - CEP: 58865-000');

    expect(
      normalizeLegacyEsusAddress('RUA NOVA, 100 - undefined - CEP: 58865000'),
    ).toBe('RUA NOVA, 100 - CEP: 58865-000');

    expect(
      normalizeLegacyEsusAddress('RUA A, 10 - CENTRO - SÃO BENTO/PB - CEP: 58865-000'),
    ).toBe('RUA A, 10 - CENTRO - SÃO BENTO/PB - CEP: 58865-000');
  });

  it('normalizes e-SUS gender codes to canonical uppercase values', () => {
    expect(normalizeEsusGender('M')).toBe('MASCULINO');
    expect(normalizeEsusGender('Masculino')).toBe('MASCULINO');
    expect(normalizeEsusGender('1')).toBe('MASCULINO');
    expect(normalizeEsusGender('F')).toBe('FEMININO');
    expect(normalizeEsusGender('feminino')).toBe('FEMININO');
    expect(normalizeEsusGender('2')).toBe('FEMININO');
    expect(normalizeEsusGender('I')).toBe('OUTRO');
    expect(normalizeEsusGender(undefined)).toBe('OUTRO');
  });

  it('parses ISO, Postgres timestamp-with-space, and Brazilian DD/MM/YYYY birth dates', () => {
    expect(parseEsusBirthDate('1985-03-15')).toBe('1985-03-15T00:00:00.000Z');
    expect(parseEsusBirthDate('1985-03-15 00:00:00')).toBe('1985-03-15T00:00:00.000Z');
    expect(parseEsusBirthDate('15/03/1985')).toBe('1985-03-15T00:00:00.000Z');
    expect(parseEsusBirthDate('invalid-date', '1980-01-01T00:00:00.000Z')).toBe(
      '1980-01-01T00:00:00.000Z',
    );
  });

  it('formats 8-digit CEPs with hyphen', () => {
    expect(formatEsusCep('58865000')).toBe('58865-000');
    expect(formatEsusCep('58865-000')).toBe('58865-000');
    expect(formatEsusCep(undefined)).toBe('');
  });
});

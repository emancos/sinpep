import {
  extractLogradouro,
  generateBpaITxt,
  padLeft,
  padRight,
  removeAccents,
} from './bpa-formatter.util';
import { BpaHeaderDto, BpaRecordDto } from './dto/bpa.dto';

describe('bpa-formatter.util (Layout Posicional Oficial DATASUS BPA-I)', () => {
  const sampleHeader: BpaHeaderDto = {
    competencia: '202611',
    orgaoNome: 'SECRETARIA MUNICIPAL DE SAÚDE',
    orgaoSigla: 'SMS',
    orgaoCnpj: '12.345.678/0001-90',
    orgaoDestinoNome: 'SECRETARIA ESTADUAL DE SAÚDE',
    indicadorDestino: 'M',
    versaoSistema: 'SINPEP1.71',
  };

  const makeRecord = (overrides: Partial<BpaRecordDto> = {}): BpaRecordDto => ({
    cnes: '2606712',
    competencia: '202611',
    cnsProfissional: '700000000000009',
    cboProfissional: '225135',
    dataAtendimento: '2026-11-25',
    procedimento: '0301010072',
    cnsPaciente: '700000000000001',
    cpfPaciente: '111.222.333-44',
    sexo: 'F',
    ibge: '251390',
    cid: 'L20.9',
    idade: '035',
    quantidade: '000001',
    caraterAtendimento: '01',
    numeroAutorizacao: '',
    origem: 'BPA',
    nomePaciente: 'MARIA JOSÉ DA CONCEIÇÃO',
    dataNascimento: '1991-05-10',
    racaCor: '03',
    etnia: '',
    nacionalidade: '010',
    cep: '58865-000',
    logradouro: '081',
    endereco: 'RUA SÃO JOSÉ',
    complemento: 'CASA',
    numero: '120',
    bairro: 'CENTRO',
    telefone: '(83) 98888-0001',
    email: 'paciente@modelo.local',
    ine: '',
    situacaoRua: false,
    semCpf: false,
    ...overrides,
  });

  it('removeAccents normaliza acentos, símbolos e converte para maiúsculas', () => {
    expect(removeAccents('Atenção Básica — São José (Nº 10)')).toBe('ATENCAO BASICA  SAO JOSE N 10');
    expect(removeAccents(null)).toBe('');
  });

  it('padLeft e padRight respeitam exatamente o comprimento alvo', () => {
    expect(padLeft('42', 5)).toBe('00042');
    expect(padRight('ABC', 6)).toBe('ABC   ');
    expect(padRight('ABCDEFGH', 4)).toBe('ABCD');
  });

  it('extractLogradouro identifica códigos oficiais de logradouro (Avenida, Praça, Rua)', () => {
    expect(extractLogradouro('Avenida Brasil, 100')).toEqual({ logCode: '006', logName: 'Brasil, 100' });
    expect(extractLogradouro('Praça Central')).toEqual({ logCode: '071', logName: 'Central' });
    expect(extractLogradouro('Logradouro Desconhecido 50')).toEqual({
      logCode: '081',
      logName: 'Logradouro Desconhecido 50',
    });
  });

  it('gera header de exatamente 130 caracteres e registros BPA-I de exatamente 351 caracteres (CRLF)', () => {
    const output = generateBpaITxt(sampleHeader, [makeRecord()]);
    const lines = output.split('\r\n').filter((l) => l.length > 0);

    expect(lines).toHaveLength(2);
    expect(lines[0].startsWith('01#BPA#202611')).toBe(true);
    expect(lines[0]).toHaveLength(130);

    expect(lines[1].startsWith('032606712202611')).toBe(true);
    expect(lines[1]).toHaveLength(351);

    // Quando CPF é informado, campo CNS (pos 60-74, idx 59..74) deve vir com 15 espaços e CPF preenchido (idx 338..349)
    expect(lines[1].substring(59, 74)).toBe(' '.repeat(15));
    expect(lines[1].substring(338, 349)).toBe('11122233344');
  });

  it('preenche CNS e deixa CPF em branco quando paciente não possui CPF', () => {
    const output = generateBpaITxt(sampleHeader, [
      makeRecord({ cpfPaciente: '', cnsPaciente: '700000000000001', semCpf: true }),
    ]);
    const recordLine = output.split('\r\n')[1];

    expect(recordLine.substring(59, 74)).toBe('700000000000001');
    expect(recordLine.substring(338, 349)).toBe(' '.repeat(11));
    expect(recordLine.substring(350, 351)).toBe('S');
  });

  it('incrementa número da folha automaticamente após 99 registros', () => {
    const records = Array.from({ length: 100 }, () => makeRecord());
    const output = generateBpaITxt(sampleHeader, records);
    const lines = output.split('\r\n').filter((l) => l.length > 0);

    // Header: quantidade de folhas = 000002 (idx 19..25)
    expect(lines[0].substring(13, 19)).toBe('000100');
    expect(lines[0].substring(19, 25)).toBe('000002');
    // 99º registro -> folha 001, linha 99
    expect(lines[99].substring(44, 49)).toBe('00199');
    // 100º registro -> folha 002, linha 01
    expect(lines[100].substring(44, 49)).toBe('00201');
  });
});

import {
  extractCmedDosageAndComplement,
  extractAtcCode,
  parseCmedRecord,
} from './cmed-parser.util';

describe('cmed-parser.util', () => {
  describe('extractCmedDosageAndComplement', () => {
    it('extracts parenthesized multi-substance dosages', () => {
      const res = extractCmedDosageAndComplement('(2,5 + 500) MG COM REV CT BL AL AL X 20');
      expect(res.dosage).toBe('(2,5 + 500) MG');
      expect(res.complement).toBe('COM REV CT BL AL AL X 20');
    });

    it('extracts explicit sum dosages', () => {
      const res = extractCmedDosageAndComplement('5 MG + 5 MG CAP GEL DURA CT FR PLAS X 10');
      expect(res.dosage).toBe('5 MG + 5 MG');
      expect(res.complement).toBe('CAP GEL DURA CT FR PLAS X 10');
    });

    it('extracts simple and concentration dosages', () => {
      expect(extractCmedDosageAndComplement('25 MG COM CT BL AL PLAS OPC X 60')).toEqual({
        dosage: '25 MG',
        complement: 'COM CT BL AL PLAS OPC X 60',
      });
      expect(extractCmedDosageAndComplement('500 MG/ML SOL INJ IV CX 10 AMP')).toEqual({
        dosage: '500 MG/ML',
        complement: 'SOL INJ IV CX 10 AMP',
      });
      expect(extractCmedDosageAndComplement('200 U PÓ LIOF INJ CX 100 FA')).toEqual({
        dosage: '200 U',
        complement: 'PÓ LIOF INJ CX 100 FA',
      });
    });

    it('returns null dosage and full complement when presentation has no dosage unit', () => {
      expect(extractCmedDosageAndComplement('DRG CT FR VD AMB X 20')).toEqual({
        dosage: null,
        complement: 'DRG CT FR VD AMB X 20',
      });
    });
  });

  describe('extractAtcCode', () => {
    it('extracts prefix ATC code from therapeuticClass', () => {
      expect(extractAtcCode('C7A0 - BETABLOQUEADORES PUROS')).toBe('C7A0');
      expect(extractAtcCode('A10N3 - ASSOCIAÇÕES DE INIBIDORES DPP-IV')).toBe('A10N3');
      expect(extractAtcCode(null)).toBeNull();
    });
  });

  describe('parseCmedRecord', () => {
    it('maps all CMED fields cleanly including flags and searchText', () => {
      const parsed = parseCmedRecord({
        substancia: 'CLORIDRATO DE METFORMINA;LINAGLIPTINA',
        cnpj: '57507378000365',
        laboratorio: 'EMS S/A',
        codGgrem: '541823070197904',
        registro: '1023513890011',
        ean: '7894916518475',
        produto: 'LINADIB DUO',
        apresentacao: '(2,5 + 500) MG COM REV CT BL AL AL X 20',
        tipoDeProdutoStatusDoProduto: 'Similar',
        tarja: 'Vermelha',
        restricaoHospitalar: 'Não',
        comercializacaoUltimoPeriodo: 'Sim',
        classeTerapeutica: 'A10N3 - ASSOCIAÇÕES DE INIBIDORES DPP-IV COM BIGUANIDAS',
      });

      expect(parsed).not.toBeNull();
      expect(parsed?.ggremCode).toBe('541823070197904');
      expect(parsed?.ean).toBe('7894916518475');
      expect(parsed?.dosage).toBe('(2,5 + 500) MG');
      expect(parsed?.substances).toEqual(['CLORIDRATO DE METFORMINA', 'LINAGLIPTINA']);
      expect(parsed?.substanceWithDosage).toBe('CLORIDRATO DE METFORMINA + LINAGLIPTINA (2,5 + 500) MG');
      expect(parsed?.atcCode).toBe('A10N3');
      expect(parsed?.isCommercialized).toBe(true);
      expect(parsed?.hospitalRestriction).toBe(false);
      expect(parsed?.searchText).toContain('linadib duo');
      expect(parsed?.searchText).toContain('metformina');
    });
  });
});

import {
  removeAccents,
  parseCSVLine,
  dosageRegex,
  decodeHtmlEntities,
} from './medication-text.util';

describe('medication-text.util', () => {
  describe('removeAccents', () => {
    it('should strip diacritics and lowercase text', () => {
      expect(removeAccents('Dipirona Sódica')).toBe('dipirona sodica');
      expect(removeAccents('ÁÉÍÓÚÇÃÕÀÊÔÜ')).toBe('aeioucaoaeou');
      expect(removeAccents('Paracetamol 500mg')).toBe('paracetamol 500mg');
    });
  });

  describe('parseCSVLine', () => {
    it('should split simple semicolon-delimited lines', () => {
      expect(parseCSVLine('A;B;C')).toEqual(['A', 'B', 'C']);
      expect(parseCSVLine('A;;C;')).toEqual(['A', '', 'C', '']);
    });

    it('should handle quoted fields containing semicolons and escaped quotes', () => {
      expect(parseCSVLine('"DIPIRONA; 500MG";"LAB ""A""";ATIVO')).toEqual([
        'DIPIRONA; 500MG',
        'LAB "A"',
        'ATIVO',
      ]);
    });
  });

  describe('dosageRegex', () => {
    it.each([
      ['DIPIRONA 500 mg COMPRIMIDO', '500 mg'],
      ['SOLUCAO 10mg/ml GOTAS', '10mg/ml'],
      ['POMADA 5 mg/g BISNAGA', '5 mg/g'],
      ['SPRAY 25 mcg NASAL', '25 mcg'],
      ['AMPOLA 100 mcg/ml', '100 mcg/ml'],
      ['PO 1,5 g ENVELOPE', '1,5 g'],
      ['SACHE 2.5 g/env', '2.5 g/env'],
      ['VITAMINA D 1000 ui', '1000 ui'],
      ['INSULINA 100 ui/ml', '100 ui/ml'],
      ['XAROPE 10 ml', '10 ml'],
    ])('should extract dosage from %s', (input, expected) => {
      const match = input.match(dosageRegex);
      expect(match?.[1]).toBe(expected);
    });

    it('should return null when no dosage is present', () => {
      expect('PARACETAMOL COMPRIMIDO REVESTIDO'.match(dosageRegex)).toBeNull();
    });
  });

  describe('decodeHtmlEntities', () => {
    it('should return empty string for null, undefined, or empty input', () => {
      expect(decodeHtmlEntities(null)).toBe('');
      expect(decodeHtmlEntities(undefined)).toBe('');
      expect(decodeHtmlEntities('')).toBe('');
    });

    it('should decode decimal, hexadecimal, and named HTML entities', () => {
      expect(decodeHtmlEntities('S&#243;dio &amp; Pot&#xE1;ssio')).toBe('Sódio & Potássio');
      expect(decodeHtmlEntities('&quot;A&apos; &lt;B&gt;&nbsp;10&deg;&ordm;&ordf;')).toBe(
        '"A\' <B> 10°ºª',
      );
      expect(decodeHtmlEntities('&Ccedil;&ccedil;&Aacute;&Eacute;&Iacute;&Oacute;&Uacute;')).toBe(
        'ÇçÁÉÍÓÚ',
      );
    });

    it('should leave unknown named entities intact', () => {
      expect(decodeHtmlEntities('Test &unknown; entity')).toBe('Test &unknown; entity');
    });

    it('should perform a second pass for double-encoded entities', () => {
      expect(decodeHtmlEntities('&amp;amp;TEST')).toBe('&TEST');
      expect(decodeHtmlEntities('&#38;#193;cido')).toBe('Ácido');
    });
  });
});

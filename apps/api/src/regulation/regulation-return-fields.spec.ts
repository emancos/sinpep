import {
  RETURN_EDITABLE_FIELDS,
  LEGACY_DEVOLVIDA_FALLBACK_FIELDS,
  RETURN_EDITABLE_FIELD_LABELS,
  normalizeReturnEditableFields,
  getEffectiveReturnEditableFields,
} from './regulation-return-fields';

describe('regulation-return-fields', () => {
  describe('normalizeReturnEditableFields', () => {
    it('deve normalizar e deduplicar um array de campos válidos ignorando inválidos', () => {
      const result = normalizeReturnEditableFields([
        'PROCEDURE',
        'INVALID_FIELD',
        'CID10',
        'PROCEDURE',
        123,
        null,
        'ATTACHMENTS',
      ]);
      expect(result).toEqual(['PROCEDURE', 'CID10', 'ATTACHMENTS']);
    });

    it('deve fazer parse de string JSON contendo array', () => {
      const result = normalizeReturnEditableFields('["PRIORITY", "ANAMNESIS", "PRIORITY"]');
      expect(result).toEqual(['PRIORITY', 'ANAMNESIS']);
    });

    it('deve fazer split por vírgula quando string não for JSON válido', () => {
      const result = normalizeReturnEditableFields(' CLINICAL_JUSTIFICATION , CLINICAL_HISTORY , UNKNOWN ');
      expect(result).toEqual(['CLINICAL_JUSTIFICATION', 'CLINICAL_HISTORY']);
    });

    it('deve retornar array vazio para string vazia ou apenas espaços', () => {
      expect(normalizeReturnEditableFields('')).toEqual([]);
      expect(normalizeReturnEditableFields('   ')).toEqual([]);
    });

    it('deve retornar array vazio para string JSON que não é array', () => {
      expect(normalizeReturnEditableFields('{"field":"PROCEDURE"}')).toEqual([]);
      expect(normalizeReturnEditableFields('123')).toEqual([]);
    });

    it('deve retornar array vazio para valores não array e não string', () => {
      expect(normalizeReturnEditableFields(null)).toEqual([]);
      expect(normalizeReturnEditableFields(undefined)).toEqual([]);
      expect(normalizeReturnEditableFields(42)).toEqual([]);
      expect(normalizeReturnEditableFields({ a: 1 })).toEqual([]);
    });
  });

  describe('getEffectiveReturnEditableFields', () => {
    it('deve retornar os campos normalizados quando houver pelo menos um campo válido', () => {
      expect(getEffectiveReturnEditableFields(['CID10', 'ANAMNESIS'])).toEqual(['CID10', 'ANAMNESIS']);
    });

    it('deve retornar cópia do fallback legado quando não houver campos válidos', () => {
      const res = getEffectiveReturnEditableFields([]);
      expect(res).toEqual(LEGACY_DEVOLVIDA_FALLBACK_FIELDS);
      expect(res).not.toBe(LEGACY_DEVOLVIDA_FALLBACK_FIELDS);
      expect(getEffectiveReturnEditableFields(null)).toEqual(LEGACY_DEVOLVIDA_FALLBACK_FIELDS);
    });

    it('deve manter labels definidos para todos os campos editáveis', () => {
      for (const field of RETURN_EDITABLE_FIELDS) {
        expect(RETURN_EDITABLE_FIELD_LABELS[field]).toBeTruthy();
      }
    });
  });
});

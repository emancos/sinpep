import { describe, it, expect } from 'vitest';
import { decodeHtmlEntities } from '../text';

describe('text - decodeHtmlEntities', () => {
  it('returns empty string for null, undefined, or empty string', () => {
    expect(decodeHtmlEntities()).toBe('');
    expect(decodeHtmlEntities(null)).toBe('');
    expect(decodeHtmlEntities('')).toBe('');
  });

  it('decodes named HTML entities including Portuguese accents and symbols', () => {
    expect(decodeHtmlEntities('Aten&ccedil;&atilde;o &amp; Regula&ccedil;&atilde;o')).toBe(
      'Atenção & Regulação',
    );
    expect(decodeHtmlEntities('&lt;tag&gt; &quot;quoted&quot; &apos;single&apos; 1&ordm; 2&ordf; 37&deg;C')).toBe(
      '<tag> "quoted" \'single\' 1º 2ª 37°C',
    );
    expect(decodeHtmlEntities('A&nbsp;B &unknownEntity;')).toBe('A B &unknownEntity;');
  });

  it('decodes numeric decimal and hexadecimal entities', () => {
    expect(decodeHtmlEntities('&#65;&#66;&#x43;&#x44;')).toBe('ABCD');
  });

  it('performs second pass for double-encoded entities', () => {
    expect(decodeHtmlEntities('&amp;amp; &amp;#65; &amp;#x42; &amp;ccedil; &amp;unknown;')).toBe(
      '& A B ç &unknown;',
    );
  });
});

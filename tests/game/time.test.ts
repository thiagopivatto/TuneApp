import { formatMs, formatMsShort } from '../../src/game/time';

describe('formatMs', () => {
  it('formata como SS.mmm com zeros a esquerda', () => {
    expect(formatMs(3482)).toBe('03.482');
    expect(formatMs(0)).toBe('00.000');
    expect(formatMs(7)).toBe('00.007');
    expect(formatMs(65000)).toBe('65.000');
  });

  it('arredonda para o milissegundo mais proximo', () => {
    expect(formatMs(1234.6)).toBe('01.235');
    expect(formatMs(1234.4)).toBe('01.234');
  });

  it('nunca retorna valores negativos', () => {
    expect(formatMs(-500)).toBe('00.000');
  });
});

describe('formatMsShort', () => {
  it('formata em segundos com 3 casas sem zero a esquerda', () => {
    expect(formatMsShort(3482)).toBe('3.482');
    expect(formatMsShort(0)).toBe('0.000');
    expect(formatMsShort(12000)).toBe('12.000');
  });

  it('nunca retorna valores negativos', () => {
    expect(formatMsShort(-1)).toBe('0.000');
  });
});

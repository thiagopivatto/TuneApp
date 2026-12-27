import { COUNTRIES, countryEnglish, countryFlag, countryName } from '../../src/data/countries';

describe('paises', () => {
  it('monta a bandeira a partir do codigo ISO', () => {
    expect(countryFlag('br')).toBe('🇧🇷');
    expect(countryFlag('US')).toBe('🇺🇸');
  });

  it('mostra o nome em portugues e cai no codigo quando o Intl nao conhece', () => {
    expect(countryName('BR')).toMatch(/Brasil/i);
    const spy = vi.spyOn(Intl.DisplayNames.prototype, 'of').mockReturnValue(undefined);
    expect(countryName('ZZ')).toBe('ZZ');
    spy.mockRestore();
  });

  it('resolve o nome em ingles com ou sem prefixo geo:', () => {
    expect(countryEnglish('geo:br')).toBe('Brazil');
    expect(countryEnglish('US')).toBe('United States');
    expect(countryEnglish('geo:zz')).toBeNull();
  });

  it('lista os ranqueados primeiro e o restante em portugues', () => {
    expect(COUNTRIES[0].code).toBe('US');
    expect(COUNTRIES.some((country) => country.code === 'BR')).toBe(true);
    expect(new Set(COUNTRIES.map((country) => country.code)).size).toBe(COUNTRIES.length);
  });
});

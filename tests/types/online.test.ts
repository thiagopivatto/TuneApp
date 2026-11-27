import {
  MUSIC_PLATFORMS,
  RANKED_PLAYLISTS,
  REGIONS,
  detectDefaultRegion,
} from '../../src/types/online';

function mockTimeZone(timeZone: string | undefined): void {
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    () => ({ resolvedOptions: () => ({ timeZone }) }) as unknown as Intl.DateTimeFormat
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('constantes de tipos online', () => {
  it('expoe regioes, playlists ranqueadas e plataformas', () => {
    expect(REGIONS).toEqual(['SA', 'NA', 'EU', 'ASIA']);
    expect(RANKED_PLAYLISTS).toEqual(['duel_1v1', 'doubles_2v2', 'arena_ffa']);
    expect(MUSIC_PLATFORMS).toEqual(['spotify', 'youtube', 'deezer', 'tidal']);
  });
});

describe('detectDefaultRegion', () => {
  it.each([
    'America/Sao_Paulo',
    'America/Buenos_Aires',
    'America/Argentina/Cordoba',
    'America/Santiago',
    'America/Bogota',
    'America/Lima',
    'America/Montevideo',
    'America/Recife',
    'America/Fortaleza',
    'America/Manaus',
  ])('%s => SA', (tz) => {
    mockTimeZone(tz);
    expect(detectDefaultRegion()).toBe('SA');
  });

  it.each(['America/New_York', 'America/Los_Angeles', 'America/Mexico_City', 'America/Toronto'])(
    '%s => NA (demais fusos das Americas)',
    (tz) => {
      mockTimeZone(tz);
      expect(detectDefaultRegion()).toBe('NA');
    }
  );

  it.each(['Asia/Tokyo', 'Asia/Kolkata', 'Australia/Sydney', 'Pacific/Auckland'])('%s => ASIA', (tz) => {
    mockTimeZone(tz);
    expect(detectDefaultRegion()).toBe('ASIA');
  });

  it.each(['Europe/Berlin', 'Europe/London', 'Africa/Cairo', 'Africa/Johannesburg'])('%s => EU', (tz) => {
    mockTimeZone(tz);
    expect(detectDefaultRegion()).toBe('EU');
  });

  it.each(['UTC', 'Atlantic/Reykjavik', 'Antarctica/Troll', 'Etc/GMT'])('%s desconhecido => fallback SA', (tz) => {
    mockTimeZone(tz);
    expect(detectDefaultRegion()).toBe('SA');
  });

  it('fuso vazio ou indefinido => fallback SA', () => {
    mockTimeZone('');
    expect(detectDefaultRegion()).toBe('SA');
    mockTimeZone(undefined);
    expect(detectDefaultRegion()).toBe('SA');
  });

  it('erro na deteccao => fallback SA', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('Intl indisponivel');
    });
    expect(detectDefaultRegion()).toBe('SA');
  });

  it('sempre retorna uma regiao valida no ambiente real', () => {
    vi.restoreAllMocks();
    expect(REGIONS).toContain(detectDefaultRegion());
  });
});

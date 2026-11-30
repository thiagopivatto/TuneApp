import { AVATAR_GROUPS, AVATAR_PRESETS } from '../../src/services/profile';
import { canOpenAdmin } from '../../src/services/admin';

describe('admin e avatares', () => {
  it('so abre o admin quando o perfil esta marcado', () => {
    expect(canOpenAdmin(null)).toBe(false);
    expect(canOpenAdmin({ isAdmin: false })).toBe(false);
    expect(canOpenAdmin({ isAdmin: true })).toBe(true);
  });

  it('oferece 100 avatares unicos em tres grupos', () => {
    const all = [...AVATAR_GROUPS.music, ...AVATAR_GROUPS.animals, ...AVATAR_GROUPS.faces];
    expect(all).toHaveLength(100);
    expect(new Set(all).size).toBe(100);
    expect(AVATAR_PRESETS).toEqual(all);
  });
});

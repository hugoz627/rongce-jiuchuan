import { sprite, HERO_DIMS, SOLDIER_DIMS, weaponForHero, WeaponKind } from '../src/ui/sprites';
(window as any).__sp = {
  sheet(): string {
    const cell = 150; const cols = 9; const rows = 5;
    const c = document.createElement('canvas'); c.width = cols * cell; c.height = rows * cell + 10;
    const g = c.getContext('2d')!; g.fillStyle = '#4a5a3a'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#556a42'; g.fillRect(0, 0, c.width, 8);
    const S = 1.7;
    const put = (img: HTMLCanvasElement, col: number, row: number, d: { W: number; H: number; FOOT: number }) => g.drawImage(img, col * cell + cell / 2 - d.W * S / 2, row * cell + 125 - d.FOOT * S, d.W * S, d.H * S);
    for (let u = 0; u < 9; u++) {
      put(sprite(u, '#3f8f5a', { kind: 'walk', frame: u % 2 }, 1, false, null), u, 0, SOLDIER_DIMS);
      put(sprite(u, '#3f8f5a', { kind: 'attack', frame: 1 }, 1, false, null), u, 1, SOLDIER_DIMS);
      put(sprite(u, '#c0443a', { kind: 'walk', frame: 2 }, -1, false, null), u, 2, SOLDIER_DIMS);
    }
    const heroes: Array<[number, string, string, WeaponKind, boolean]> = [[0, '#3f8f5a', '岑', 'glaive', true], [5, '#d8483a', '烈', 'axe', true], [1, '#6a8fd8', '阙', 'halberd', false], [3, '#8a4fc0', '隗', 'staff', false], [3, '#2ab0b8', '邬', 'bow', false], [5, '#e0b43a', '庾', 'sword', true], [6, '#e87ab0', '宓', 'spear', true], [2, '#a8794a', '屠', 'axe', false], [8, '#9aab7a', '谷', 'staff', false]];
    heroes.forEach(([u, col, ch, w, m], i) => put(sprite(u, col, { kind: i % 2 ? 'attack' : 'walk', frame: i % 3 }, i % 2 ? -1 : 1, false, { id: i, ch, weapon: w, mounted: m, cape: col }), i, 3 + 0, HERO_DIMS));
    void weaponForHero;
    return c.toDataURL('image/png');
  },
};

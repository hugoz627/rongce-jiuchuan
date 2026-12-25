import { sprite, WeaponKind, PoseKind, FRAMES } from '../src/ui/sprites';
(window as any).__sp = {
  /** 精灵合集：每兵种一行，依次为 站、行×3、攻击×4、受击、倒下×3、溃逃×2；末两行为武将 */
  sheet(S = 2): string {
    const poses: Array<[PoseKind, number]> = [['idle', 0], ['walk', 0], ['walk', 2], ['walk', 4], ['attack', 0], ['attack', 1], ['attack', 2], ['attack', 3], ['hit', 0], ['fall', 0], ['fall', 1], ['fall', 2], ['flee', 1], ['flee', 4]];
    const cw = 84 * S; const ch = 92 * S; const heroH = 150 * S;
    const c = document.createElement('canvas'); c.width = cw * poses.length; c.height = ch * 9 + heroH * 2; const g = c.getContext('2d')!;
    g.fillStyle = '#6f7258'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#666a50'; for (let r = 0; r < 9; r += 2) g.fillRect(0, r * ch, c.width, ch);
    for (let u = 0; u < 9; u++) poses.forEach(([k, f], i) => { const im = sprite(u, u % 2 ? '#c0443a' : '#3f8f5a', { kind: k, frame: f }, 1, null, (i + u) % 3, S); g.drawImage(im.c, i * cw + cw / 2 + im.x, (u + 1) * ch - 10 * S + im.y); });
    const heroes: Array<[string, string, WeaponKind, boolean, boolean, boolean]> = [['#3f8f5a', '岑', 'glaive', true, false, false], ['#d8483a', '烈', 'axe', false, false, false], ['#6a8fd8', '阙', 'halberd', true, false, false], ['#8a4fb0', '柏', 'staff', false, true, true], ['#c8a13a', '庾', 'sword', true, false, false], ['#2f8fa8', '窦', 'bow', false, true, false], ['#d8743a', '宓', 'spear', true, true, false], ['#5a5a6a', '隗', 'staff', false, false, true]];
    for (let r = 0; r < 2; r++) heroes.forEach(([col, chr, w, m, fem, sch], i) => { const k: PoseKind = r ? (i % 3 === 0 ? 'attack' : i % 3 === 1 ? 'fall' : 'walk') : 'idle'; const im = sprite(0, col, { kind: k, frame: k === 'fall' ? 2 : Math.min(2, FRAMES[k] - 1) }, i % 2 ? -1 : 1, { id: i, ch: chr, weapon: w, mounted: m, cape: col, female: fem, scholar: sch }, 0, S); const w8 = c.width / 8; g.drawImage(im.c, i * w8 + w8 / 2 + im.x, ch * 9 + (r + 1) * heroH - 14 * S + im.y); });
    return c.toDataURL('image/png');
  },
};

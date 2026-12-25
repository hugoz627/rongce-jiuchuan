import { Battle, BGeneral } from '../src/core/battle';
const gen = (id: number, unit: number, troops: number): BGeneral => ({ id, name: 'g' + id, wu: 80, zhi: 60, lv: 8, maxHp: 120, maxMp: 100, unit, troops, formation: 0, skills: [], spdBonus: 0 });
const b = new Battle({ seed: 3, kind: 'siege', terrain: 'plain', title: '', sides: [{ faction: 0, generals: [gen(1, 0, 700), gen(2, 3, 700)], player: true }, { faction: 1, generals: [gen(4, 0, 1200), gen(5, 3, 800)], player: false }], siege: { defenderSide: 0, wall: 400, cityName: 'x' } });
const stat = () => { for (const s of [0, 1] as const) { const xs = b.alive[s].map((e) => e.x); console.log('side', s, 'n', xs.length, 'x', Math.min(...xs).toFixed(0), Math.max(...xs).toFixed(0)); } };
stat(); for (let i = 0; i < 150; i++) b.step(0.1); console.log('t=15'); stat(); console.log(b.groups.map((g) => g.order));

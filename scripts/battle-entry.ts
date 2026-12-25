/** 战斗画面实验室入口：不经过整局游戏，直接摆出指定战场（供 scripts/battle-lab.ts 截图与测帧率） */
import { Battle, BattleSetup, BGeneral } from '../src/core/battle';
import { bothAI } from '../src/core/battleAI';
import { BattleView } from '../src/ui/battleview';
import { GENERALS } from '../src/data/generals';
import '../src/ui/style.css';

const gen = (id: number, unit: number, troops: number, formation: number): BGeneral => { const d = GENERALS[id]!; return { id, name: d.name, wu: d.wu, zhi: d.zhi, lv: 12, maxHp: 140, maxMp: 110, unit, troops, formation, skills: d.skills.slice(0, 2), spdBonus: 0, female: d.female }; };
let view: BattleView | null = null;
(window as any).__lab = {
  open(o: { look: BattleSetup['look']; terrain?: BattleSetup['terrain']; siege?: 0 | 1; a: number[][]; b: number[][]; fa: number; fb: number; t: number; seed?: number; quality?: 'low' | 'medium' | 'high'; ai?: boolean; showFps?: boolean; maxDpr?: number }) {
    view?.destroy(); document.body.innerHTML = '<div id="app"></div>'; const root = document.getElementById('app')!;
    const setup: BattleSetup = { seed: o.seed ?? 5, kind: o.siege !== undefined ? 'siege' : 'field', terrain: o.terrain ?? 'plain', title: o.siege !== undefined ? '攻城' : '野战', look: o.look, sides: [{ faction: o.fa, generals: o.a.map((x) => gen(x[0]!, x[1]!, x[2]!, x[3]!)), player: true }, { faction: o.fb, generals: o.b.map((x) => gen(x[0]!, x[1]!, x[2]!, x[3]!)), player: false }] };
    if (o.siege !== undefined) setup.siege = { defenderSide: o.siege, wall: 420, cityName: '测试城' };
    const b = new Battle(setup); for (let i = 0; i < o.t * 30 && !b.result; i++) { if (o.ai !== false && i % 30 === 0) bothAI(b); b.step(1 / 30); }
    b.speeches.length = 0; b.events.length = 0;
    BattleView.maxDpr = o.maxDpr ?? 2;
    view = new BattleView(root, b, { quality: o.quality ?? 'high', showFps: !!o.showFps, speed: 1, onDone: () => {}, allowAuto: true }); view.auto = o.ai !== false;
  },
  lock() { (view as any).adapt = () => {}; },
  pause() { view!.setSpeed(0); view!.paused = false; view!.speed = 0; },
  stats() { const b = view!.battle; return { n: b.alive[0].length + b.alive[1].length, fps: (window as any).__battleFps, cost: (window as any).__battleCost, dpr: view!.dpr, time: b.time }; },
};

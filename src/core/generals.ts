import { GameState, GeneralState } from './types';
import { addLog, expNeed } from './world';
import { SKILLS } from '../data/skills';
import { FORMATIONS } from '../data/formations';

export const MAX_LEVEL = 30;
export const MAX_SKILLS = 4;

/** 获得经验，自动升级；返回升了几级 */
export function gainExp(s: GameState, g: GeneralState, amount: number, quiet = false): number {
  if (g.status === 'dead' || amount <= 0) return 0;
  g.exp += Math.round(amount);
  let ups = 0;
  while (g.lv < MAX_LEVEL && g.exp >= expNeed(g.lv)) {
    g.exp -= expNeed(g.lv);
    g.lv++;
    ups++;
    g.wuF += g.grow[0];
    g.zhiF += g.grow[1];
    const dw = Math.floor(g.wuF);
    const dz = Math.floor(g.zhiF);
    g.wuF -= dw;
    g.zhiF -= dz;
    g.wu = Math.min(99, g.wu + dw);
    g.zhi = Math.min(99, g.zhi + dz);
    g.maxHp += 3;
    g.maxMp += 2;
  }
  if (g.lv >= MAX_LEVEL) g.exp = 0;
  if (ups && !quiet && g.faction === s.player) addLog(s, `${g.name}升到了 ${g.lv} 级。`, 'good', g.faction);
  return ups;
}

export function canLearn(g: GeneralState, skillId: number, ignoreReq = false): { ok: boolean; why: string } {
  const sk = SKILLS[skillId];
  if (!sk) return { ok: false, why: '技能不存在' };
  if (g.skills.includes(skillId)) return { ok: false, why: '已学会' };
  if (g.skills.length >= MAX_SKILLS) return { ok: false, why: `最多学会 ${MAX_SKILLS} 个武将技` };
  if (ignoreReq) return { ok: true, why: '' };
  if (g.lv < sk.req.lv) return { ok: false, why: `需要等级 ${sk.req.lv}` };
  if (sk.req.wu && g.wu < sk.req.wu) return { ok: false, why: `需要武力 ${sk.req.wu}` };
  if (sk.req.zhi && g.zhi < sk.req.zhi) return { ok: false, why: `需要智力 ${sk.req.zhi}` };
  return { ok: true, why: '' };
}
export const skillLearnCost = (skillId: number) => 200 + SKILLS[skillId]!.req.lv * 60;

export function formationAvailable(g: GeneralState, f: number): boolean {
  const d = FORMATIONS[f];
  if (!d) return false;
  return g.lv >= (d.req.lv ?? 0) && g.zhi >= (d.req.zhi ?? 0) || (d.req.zhi !== undefined && g.zhi >= d.req.zhi);
}

/** 武将在某等级时的 武力/智力/体力/技力：与逐级升级（gainExp）同一套成长规则，供“直接开战”等处按指定等级取值 */
export function statsAtLevel(d: { lv: number; wu: number; zhi: number; maxHp: number; maxMp: number; grow: [number, number] }, level: number): { lv: number; wu: number; zhi: number; maxHp: number; maxMp: number } {
  let { wu, zhi, maxHp, maxMp } = d;
  let wuF = 0;
  let zhiF = 0;
  let lv = d.lv;
  const target = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
  while (lv < target) {
    lv++;
    wuF += d.grow[0];
    zhiF += d.grow[1];
    const dw = Math.floor(wuF);
    const dz = Math.floor(zhiF);
    wuF -= dw;
    zhiF -= dz;
    wu = Math.min(99, wu + dw);
    zhi = Math.min(99, zhi + dz);
    maxHp += 3;
    maxMp += 2;
  }
  return { lv: Math.max(lv, Math.min(d.lv, target)), wu, zhi, maxHp, maxMp };
}

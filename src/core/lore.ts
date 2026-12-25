/** 人物性格、关系、志向对玩法的影响。纯逻辑。 */
import { GameState, GeneralState } from './types';
import { addLog, ownerCities } from './world';
import { RelKind, Trait, Relation, loreOf } from '../data/lore';
import { FACTIONS } from '../data/factions';
import { SKILLS } from '../data/skills';
import { MAX_SKILLS } from './generals';

export interface TraitMods { atk: number; def: number; morale: number; mpRegen: number; exp: number; reward: number; recruit: number; bond: number }

export function traitMods(id: number): TraitMods {
  const t = loreOf(id).traits;
  const has = (x: Trait) => t.includes(x);
  return {
    atk: has('勇烈') ? 0.04 : 0, def: has('谨慎') ? 0.03 : 0, morale: has('仁厚') ? 4 : 0, mpRegen: has('狡黠') ? 0.1 : 0, exp: has('好名') ? 0.1 : 0,
    reward: has('贪利') ? 1.5 : 1,
    recruit: (has('忠直') ? -0.25 : 0) + (has('多疑') ? -0.1 : 0) + (has('勇烈') ? -0.1 : 0) + (has('贪利') ? 0.1 : 0) + (has('狡黠') ? 0.1 : 0) + (has('孤傲') ? -0.15 : 0),
    bond: has('重义') ? 2 : has('孤傲') ? 0.5 : 1,
  };
}

/** a 对 b 的关系（任一方的设定都算）；无则 null */
export function relation(a: number, b: number): Relation | null {
  const x = loreOf(a).relations.find((r) => r.with === b);
  if (x) return x;
  const y = loreOf(b).relations.find((r) => r.with === a);
  return y ? { with: a, kind: y.kind, note: y.note } : null;
}
export const isBond = (k: RelKind | undefined) => k === 'kin' || k === 'mentor' || k === 'comrade';

/** 同阵羁绊：每有一位亲族/师徒/同袍同在阵中，攻防各 +3%（至多 +9%），性格影响倍率 */
export function bondBonus(id: number, mates: number[]): number {
  let n = 0;
  for (const m of mates) if (m !== id && isBond(relation(id, m)?.kind)) n++;
  return Math.min(0.09, n * 0.03 * traitMods(id).bond);
}

/** 招降修正：性格 + 与俘获方的关系 */
export function recruitMod(s: GameState, captive: GeneralState, captor: number): number {
  let mod = traitMods(captive.id).recruit;
  const ruler = s.factions[captor]!.ruler;
  let bond = 0;
  for (const g of s.generals) {
    if (g.status !== 'active' || g.faction !== captor) continue;
    const r = relation(captive.id, g.id);
    if (!r) continue;
    if (isBond(r.kind)) bond += 0.12 * (loreOf(captive.id).traits.includes('重义') ? 1.5 : 1);
    else if (r.kind === 'feud') mod -= g.id === ruler ? 0.3 : 0.1;
  }
  mod += Math.min(0.3, bond);
  if (loreOf(captive.id).traits.includes('好名')) mod += ownerCities(s, captor).length >= 8 ? 0.1 : 0;
  return mod;
}

/** 每月：旧怨者同城，忠诚下降 */
export function applyFeuds(s: GameState): void {
  const byCity = new Map<number, GeneralState[]>();
  for (const g of s.generals) if (g.status === 'active' && g.loc >= 0 && g.armyId < 0) { const a = byCity.get(g.loc) ?? []; a.push(g); byCity.set(g.loc, a); }
  for (const [, gs] of byCity) {
    if (gs.length < 2) continue;
    const hit = new Set<number>();
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      if (gs[i]!.faction !== gs[j]!.faction) continue;
      if (relation(gs[i]!.id, gs[j]!.id)?.kind === 'feud') { hit.add(gs[i]!.id); hit.add(gs[j]!.id); }
    }
    for (const id of hit) {
      const g = s.generals[id]!;
      if (s.factions[g.faction]?.ruler === id) continue;
      const k = loreOf(id).traits.includes('多疑') ? 1.5 : 1;
      g.loyalty = Math.max(0, g.loyalty - 1.5 * k);
      if (g.faction === s.player && s.absDay % 90 < 30) addLog(s, `${g.name}与旧怨者同处一城，心有芥蒂（忠诚下降）。`, 'bad', g.faction, g.loc);
    }
  }
}

export function ambitionProgress(s: GameState, g: GeneralState): { cur: number; need: number } {
  const a = loreOf(g.id).ambition;
  switch (a.kind) {
    case 'cities': return { cur: g.faction >= 0 ? ownerCities(s, g.faction).length : 0, need: a.value };
    case 'level': return { cur: g.lv, need: a.value };
    case 'kills': return { cur: g.kills, need: a.value };
    case 'recruit': { const t = s.generals[a.value]; return { cur: t && t.status === 'active' && t.faction === g.faction ? 1 : 0, need: 1 }; }
  }
}

/** 每月检查志向：达成则忠诚 +20 并解锁专属技 */
export function checkAmbitions(s: GameState): void {
  for (const g of s.generals) {
    if (g.status !== 'active' || g.ambitionDone || g.faction < 0) continue;
    const p = ambitionProgress(s, g);
    if (p.cur < p.need) continue;
    g.ambitionDone = true;
    g.loyalty = Math.min(100, g.loyalty + 20);
    const lore = loreOf(g.id);
    const sk = lore.exclusiveSkill;
    let note = '';
    if (sk !== undefined && !g.skills.includes(sk)) {
      if (g.skills.length >= MAX_SKILLS) g.skills[MAX_SKILLS - 1] = sk; else g.skills.push(sk);
      note = `，领悟专属武将技「${SKILLS[sk]!.name}」`;
    }
    addLog(s, `${g.name}的志向达成：${lore.ambition.text}。忠诚上升${note}。`, 'good', g.faction, g.loc);
  }
  void FACTIONS;
}

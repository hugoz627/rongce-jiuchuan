/** 势力存亡、君主继承、俘虏、统一判定。 */
import { Ending, GameState, GeneralState } from './types';
import { addLog, absMonth, ownerCities, factionGenerals, rngOf, saveRng, cityDistance } from './world';
import { FACTIONS } from '../data/factions';
import { NEIGHBORS } from '../data/map';
import { loreOf } from '../data/lore';
import { noLoss } from './sandbox';
import { onJoined } from './cheats';

export function handleGeneralDeath(s: GameState, g: GeneralState, reason: string): void {
  if (g.status === 'active' && noLoss(s, g.faction)) return; // 体验模式：我方武将不会阵亡
  const f = g.faction;
  g.status = 'dead';
  g.troops = 0;
  const a = s.armies.find((x) => x.id === g.armyId);
  if (a) a.generals = a.generals.filter((id) => id !== g.id);
  g.armyId = -1;
  for (let i = 0; i < 3; i++) {
    const it = g.items[i]!;
    if (it >= 0) {
      g.items[i] = -1;
      if (f >= 0 && s.factions[f]!.alive) { s.factions[f]!.stash.push(it); s.itemLoc[it] = { t: 's', id: f }; }
      else s.itemLoc[it] = { t: 'c', id: Math.max(0, g.loc) };
    }
  }
  s.cities.forEach((c) => { if (c.governor === g.id) c.governor = -1; });
  addLog(s, `${g.name}${reason}。「${loreOf(g.id).lines.fall}」`, 'bad', f);
  if (f >= 0) ensureRuler(s, f);
}

/** 保证势力有可用君主；否则继承或灭亡 */
export function ensureRuler(s: GameState, f: number): void {
  const fs = s.factions[f]!;
  if (!fs.alive) return;
  const ruler = s.generals[fs.ruler]!;
  if (ruler.status === 'active' && ruler.faction === f) return;
  const heirs = factionGenerals(s, f).filter((g) => g.id !== ruler.id);
  if (heirs.length === 0) {
    // 无人可继：若仍有城池则拥立在野者，否则灭亡
    const cs = ownerCities(s, f);
    const volunteer = s.generals.find((g) => (g.status === 'free') && cs.some((c) => c.id === g.loc));
    if (volunteer) {
      volunteer.faction = f; volunteer.status = 'active'; volunteer.loyalty = 90; onJoined(s, volunteer);
      heirs.push(volunteer);
    } else return;
  }
  heirs.sort((a, b) => b.loyalty * 0.5 + b.lv * 3 + b.zhi * 0.4 + b.wu * 0.3 - (a.loyalty * 0.5 + a.lv * 3 + a.zhi * 0.4 + a.wu * 0.3));
  const heir = heirs[0]!;
  const old = ruler.name;
  fs.ruler = heir.id;
  heir.loyalty = 100;
  const rng = rngOf(s);
  for (const g of factionGenerals(s, f)) if (g.id !== heir.id) g.loyalty = Math.max(30, g.loyalty - rng.int(2, 10));
  saveRng(s, rng);
  addLog(s, `${FACTIONS[f]!.name}君主${old}失位，${heir.name}继任为新的主君。`, 'event', f);
  s.flags['succession_' + f] = (s.flags['succession_' + f] ?? 0) + 1;
}

/** 武将被俘：移到俘获者的据点 */
export function captureGeneral(s: GameState, g: GeneralState, captor: number, atCity: number): void {
  if (g.status !== 'active') return;
  if (noLoss(s, g.faction)) return; // 体验模式：我方武将不会被俘
  const old = g.faction;
  const a = s.armies.find((x) => x.id === g.armyId);
  if (a) a.generals = a.generals.filter((id) => id !== g.id);
  g.armyId = -1;
  g.status = 'captive';
  g.captor = captor;
  g.loc = atCity;
  g.troops = 0;
  s.cities.forEach((c) => { if (c.governor === g.id) c.governor = -1; });
  for (let i = 0; i < 3; i++) {
    const it = g.items[i]!;
    if (it >= 0) {
      g.items[i] = -1;
      s.factions[captor]!.stash.push(it);
      s.itemLoc[it] = { t: 's', id: captor };
    }
  }
  addLog(s, `${g.name}被${FACTIONS[captor]!.name}俘获。「${loreOf(g.id).lines.captured}」`, 'war', captor, atCity);
  if (old >= 0) ensureRuler(s, old);
}

/** 检查势力灭亡、统一与失败 */
export function checkFactions(s: GameState): void {
  for (const fs of s.factions) {
    if (!fs.alive) continue;
    const cs = ownerCities(s, fs.id);
    const marching = s.armies.some((a) => a.faction === fs.id && a.kind !== 'transport');
    if (cs.length === 0 && !marching) {
      fs.alive = false;
      fs.treasury = 0; // 国库随城而去（失去最后一城时的分成已在城破时结算）
      s.armies = s.armies.filter((a) => !(a.faction === fs.id && a.kind === 'transport'));
      addLog(s, `${FACTIONS[fs.id]!.name}失去最后一座城池，宣告灭亡。`, 'event', fs.id);
      for (const g of s.generals) {
        if (g.faction === fs.id && g.status === 'active') {
          g.faction = -1; g.status = 'free'; g.troops = 0;
        }
        if (g.status === 'captive' && g.captor === fs.id) { g.status = 'free'; g.captor = -1; g.faction = -1; }
      }
      fs.stash.forEach((it) => { s.itemLoc[it] = { t: 'x', id: -1 }; });
      fs.stash = [];
    }
  }
  if (s.ending) return;
  const alive = s.factions.filter((f) => f.alive);
  const player = s.factions[s.player]!;
  const uni = alive.length === 1 ? alive[0]! : s.factions.find((f) => f.alive && ownerCities(s, f.id).length === s.cities.length);
  if (!player.alive && !s.ending) {
    end(s, { kind: 'defeat', winner: uni ? uni.id : -1, year: s.year, month: s.month, text: `${FACTIONS[s.player]!.name}已经覆灭。九川之上，再无你的旗帜。` });
  } else if (uni) {
    if (uni.id === s.player) end(s, { kind: 'victory', winner: uni.id, year: s.year, month: s.month, text: `${FACTIONS[uni.id]!.name}一统九川，天下归于一旗。` });
    else end(s, { kind: 'unified-by-other', winner: uni.id, year: s.year, month: s.month, text: `${FACTIONS[uni.id]!.name}一统九川，而你的道路在此终结。` });
  } else if (s.year - s.startYear >= s.yearLimit) {
    end(s, { kind: 'timeup', winner: -1, year: s.year, month: s.month, text: `${s.yearLimit}年过去，九川依旧分裂，天下未定。` });
  }
}

function end(s: GameState, e: Ending): void {
  s.ending = e;
  addLog(s, e.text, 'event');
}

/** 某势力是否与某城相邻（用于 AI 查询） */
export function bordersEnemy(s: GameState, cityId: number): boolean {
  const c = s.cities[cityId]!;
  return NEIGHBORS[cityId]!.some((n) => s.cities[n]!.owner !== c.owner);
}

export function truceActive(s: GameState, a: number, b: number): boolean {
  const t = s.factions[a]!.truce[b];
  return t !== undefined && t > absMonth(s);
}

/** 和平易主（赎买、归附）：守将撤往最近的本势力城池，城中设施与物资保留。会记入夺城记录并检查势力存亡。 */
export function handleOwnerChange(s: GameState, cityId: number, to: number): void {
  const c = s.cities[cityId]!;
  const from = c.owner;
  if (from === to) return;
  const away = s.cities.filter((x) => x.owner === from && x.id !== cityId).sort((a, b) => cityDistance(a.id, cityId) - cityDistance(b.id, cityId))[0];
  for (const g of s.generals) {
    if (g.loc !== cityId || g.armyId >= 0) continue;
    if (g.status === 'active' && g.faction === from) { if (away) g.loc = away.id; else { g.status = 'free'; g.faction = -1; g.troops = 0; } }
    else if (g.status === 'captive' && g.captor === from) { if (g.faction === to) { g.status = 'active'; g.captor = -1; } else g.captor = to; }
  }
  c.owner = to;
  c.governor = -1;
  c.remit = []; c.hist = []; c.mode = 'self';
  c.loyalty = Math.max(50, c.loyalty);
  s.captureLog.push({ by: to, from, city: cityId, abs: s.absDay });
  checkFactions(s);
}

/** 纳土归附：一家已据有半数城池时，与其接壤、只剩三城以内且兵力悬殊的 AI 势力，每月有一成半机会举国归降。
 *  玩家的势力永不会被动归附；玩家自己成为霸主时同样能受降。 */
export function submitRemnants(s: GameState): void {
  const n = new Array<number>(s.factions.length).fill(0); const might = new Array<number>(s.factions.length).fill(0);
  for (const c of s.cities) if (c.owner >= 0) { n[c.owner]!++; might[c.owner]! += c.reserve; }
  const h = n.indexOf(Math.max(...n));
  if (n[h]! < s.cities.length * 0.5) return;
  for (const g of s.generals) if (g.status === 'active' && g.faction >= 0) might[g.faction]! += g.troops;
  for (const f of s.factions) {
    if (!f.alive || f.id === h || f.id === s.player || n[f.id]! === 0 || n[f.id]! > 3 || might[h]! < might[f.id]! * 4) continue;
    const mine = s.cities.filter((c) => c.owner === f.id);
    if (!mine.some((c) => NEIGHBORS[c.id]!.some((x) => s.cities[x]!.owner === h))) continue;
    const rng = rngOf(s); const yes = rng.chance(0.15); saveRng(s, rng);
    if (!yes) continue;
    addLog(s, `${FACTIONS[f.id]!.name}自知大势已去，向${FACTIONS[h]!.name}纳土归附。`, 'event', h, mine[0]!.id);
    s.armies = s.armies.filter((a) => a.faction !== f.id);
    for (const g of s.generals) {
      if (g.status !== 'active' || g.faction !== f.id) continue;
      const at = g.loc >= 0 && g.armyId < 0 ? g.loc : mine[0]!.id;
      g.armyId = -1; g.loc = at;
      if (g.id === f.ruler) { g.faction = -1; g.status = 'free'; g.troops = 0; } // 旧主归隐
      else { g.faction = h; g.loyalty = Math.max(50, Math.min(65, g.loyalty)); onJoined(s, g); }
    }
    // 纳土归附：整个国库一并归入霸主（和平易主，不按城破结算）
    s.factions[h]!.treasury += s.factions[f.id]!.treasury;
    s.factions[f.id]!.treasury = 0;
    for (const c of mine) handleOwnerChange(s, c.id, h);
    if (s.ending) return;
  }
}

import { Effect, EVENTS, EventDef } from '../data/events';
import { CityState, GameState } from './types';
import { addLog, absMonth, generalsInCity, ownerCities, rngOf, saveRng, equipItem } from './world';
import { FACTIONS } from '../data/factions';
import { CITIES } from '../data/map';
import { ITEMS } from '../data/items';
import { gainExp } from './generals';
import { Rng } from './rng';
import { joinFaction } from './economy';
import { infRes } from './sandbox';

function fmt(text: string, c: CityState | null, f: number): string {
  return text.replace('{city}', c ? CITIES[c.id]!.name : '某地').replace('{faction}', f >= 0 ? FACTIONS[f]!.name : '各方');
}

export function applyEffects(s: GameState, effs: Effect[], c: CityState | null, f: number, rng: Rng): string[] {
  const notes: string[] = [];
  for (const e of effs) {
    switch (e.k) {
      case 'gold': case 'food': case 'pop': case 'reserve': case 'farm': case 'commerce': case 'wall': {
        if (!c) break;
        const v = rng.int(e.v[0], e.v[1]);
        if (e.k === 'gold') { const fs = s.factions[c.owner]; if (fs && !(v < 0 && infRes(s, c.owner))) fs.treasury = Math.max(0, Math.round(fs.treasury + v)); } // 金钱进出国库
        else (c as any)[e.k] = Math.max(0, Math.round((c as any)[e.k] + v));
        notes.push(`${{ gold: '金钱', food: '粮草', pop: '人口', reserve: '预备兵', farm: '农业', commerce: '商业', wall: '城防' }[e.k]}${v >= 0 ? '+' : ''}${v}`);
        break;
      }
      case 'cityLoyalty': if (c) { c.loyalty = Math.max(5, Math.min(100, c.loyalty + e.v)); notes.push(`民忠${e.v >= 0 ? '+' : ''}${e.v}`); } break;
      case 'troopsPct': if (c) for (const g of generalsInCity(s, c.id, c.owner)) g.troops = Math.max(0, Math.round(g.troops * (1 + e.v))); break;
      case 'item': {
        const pool = s.itemLoc.map((l, i) => ({ l, i })).filter((x) => x.l.t === 'x' || x.l.t === 'c');
        if (pool.length && f >= 0) {
          const it = rng.pick(pool);
          s.factions[f]!.stash.push(it.i);
          s.itemLoc[it.i] = { t: 's', id: f };
          notes.push(`获得「${ITEMS[it.i]!.name}」`);
        }
        break;
      }
      case 'freeGeneral': {
        if (!c) break;
        const h = s.generals.filter((g) => g.status === 'hidden');
        if (h.length) {
          const g = rng.pick(h);
          g.status = 'free'; g.loc = c.id;
          notes.push(`${g.name}现身`);
        }
        break;
      }
      case 'genLoyalty': {
        for (const g of s.generals) if (g.status === 'active' && (f < 0 || g.faction === f) && s.factions[g.faction]?.ruler !== g.id) g.loyalty = Math.max(0, Math.min(100, g.loyalty + e.v));
        break;
      }
      case 'exp': for (const g of s.generals) if (g.status === 'active' && (f < 0 || g.faction === f)) gainExp(s, g, e.v, true); break;
      case 'truceAll': {
        const until = absMonth(s) + e.months;
        for (const a of s.factions) for (const b of s.factions) if (a.id !== b.id) a.truce[b.id] = until;
        break;
      }
      case 'hireOffer': {
        const pool = s.generals.filter((g) => g.status === 'active' && g.faction !== f && g.faction >= 0 && g.loyalty < 62 && s.factions[g.faction]!.ruler !== g.id && g.armyId < 0 && g.loc >= 0);
        const cap = ownerCities(s, f)[0];
        if (pool.length && cap) {
          const g = rng.pick(pool);
          joinFaction(s, g, f, cap.id);
          notes.push(`${g.name}来投`);
        }
        break;
      }
      case 'revealItem': {
        const loc = s.itemLoc[e.id]!;
        if ((loc.t === 'x' || loc.t === 'c') && f >= 0) {
          s.factions[f]!.stash.push(e.id);
          s.itemLoc[e.id] = { t: 's', id: f };
          notes.push(`获得「${ITEMS[e.id]!.name}」`);
        }
        break;
      }
      case 'flag': s.flags[e.name] = 1; break;
    }
  }
  return notes;
}

function pickCity(s: GameState, ev: EventDef, rng: Rng): CityState | null {
  let pool = s.cities.filter((c) => s.factions[c.owner]?.alive);
  if (ev.terrain) pool = pool.filter((c) => CITIES[c.id]!.terrain === ev.terrain);
  return pool.length ? rng.pick(pool) : null;
}

export function resolveChoice(s: GameState, eventId: string, choiceId: string, ctx: Record<string, number>): string {
  const ev = EVENTS.find((e) => e.id === eventId)!;
  const ch = ev.choices?.find((c) => c.id === choiceId);
  const rng = rngOf(s);
  const city = ctx.city !== undefined && ctx.city >= 0 ? s.cities[ctx.city]! : null;
  const notes = ch ? applyEffects(s, ch.effects, city, ctx.faction ?? -1, rng) : [];
  saveRng(s, rng);
  const msg = `${ev.title}：${ch ? ch.label : ''}${notes.length ? '（' + notes.join('，') + '）' : ''}`;
  addLog(s, msg, 'event', ctx.faction, city?.id);
  return msg;
}

/** 每月调用一次 */
export function processEvents(s: GameState): void {
  const rng = rngOf(s);
  const yearOff = s.year - s.startYear;
  for (const ev of EVENTS) {
    if (ev.once && s.firedEvents.includes(ev.id)) continue;
    if (ev.requires && !ev.requires.every((r) => s.firedEvents.includes(r))) continue;
    if (ev.minYear !== undefined && yearOff < ev.minYear) continue;
    if (ev.at) {
      if (yearOff !== ev.at.year || s.month !== ev.at.month) continue;
    } else if (!rng.chance(ev.weight)) continue;
    let city: CityState | null = null;
    let f = -1;
    if (ev.target === 'city') {
      city = pickCity(s, ev, rng);
      if (!city) continue;
      f = city.owner;
    } else if (ev.target === 'faction') {
      const alive = s.factions.filter((x) => x.alive);
      if (!alive.length) continue;
      f = rng.pick(alive).id;
      city = rng.pick(ownerCities(s, f));
      if (!city && ev.id !== 'tianheng3') continue;
      if (!city) continue;
    }
    if (ev.once) s.firedEvents.push(ev.id);
    const text = fmt(ev.text, city, f);
    const isPlayerTarget = f === s.player;
    const global = ev.target === 'global';
    // 通知玩家：与玩家相关或全局
    if (ev.choices && isPlayerTarget) {
      addLog(s, `【${ev.title}】${text}`, 'event', f, city?.id);
      applyEffects(s, ev.effects, city, f, rng);
      s.pendingChoices.push({ eventId: ev.id, title: ev.title, text, options: ev.choices.map((c) => ({ label: c.label, id: c.id })), ctx: { city: city?.id ?? -1, faction: f } });
      continue;
    }
    const notes = applyEffects(s, ev.effects, city, f, rng);
    let chosen = '';
    if (ev.choices) {
      const cid = ev.defaultChoice ?? ev.choices[0]!.id;
      const ch = ev.choices.find((c) => c.id === cid)!;
      notes.push(...applyEffects(s, ch.effects, city, f, rng));
      chosen = ch.label;
    }
    if (isPlayerTarget || global || ev.at) {
      addLog(s, `【${ev.title}】${text}${notes.length ? '（' + notes.join('，') + '）' : ''}${chosen ? '——' + chosen : ''}`, ev.tone === 'bad' ? 'bad' : ev.tone === 'good' ? 'good' : 'event', f, city?.id);
    }
  }
  saveRng(s, rng);
  void equipItem;
}

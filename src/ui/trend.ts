/** 选中他国城池时，显示其兵力与城防近几个月的变化，让玩家知道对方在变强还是变弱。 */
import { CityState, GameState } from '../core/types';
import { generalsInCity } from '../core/world';
import { fmt, h } from './dom';

const BARS = '▁▂▃▄▅▆▇█';
export function spark(vals: number[]): string {
  if (vals.length < 2) return '';
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return vals.map((v) => BARS[hi === lo ? 3 : Math.round(((v - lo) / (hi - lo)) * 7)]!).join('');
}

export interface Trend { now: number; series: number[]; delta: number; pct: number; months: number }
function make(series: number[]): Trend {
  const now = series[series.length - 1]!;
  const first = series[0]!;
  return { now, series, delta: now - first, pct: first > 0 ? (now - first) / first : 0, months: series.length - 1 };
}

/** 兵力、城防的近月变化（含当前值）；记录不足两个点时 months 为 0 */
export function cityTrends(s: GameState, c: CityState): { troops: Trend; wall: Trend } {
  const troopsNow = c.reserve + generalsInCity(s, c.id, c.owner).reduce((a, g) => a + g.troops, 0);
  return { troops: make([...c.hist.map((x) => x[0]), troopsNow]), wall: make([...c.hist.map((x) => x[1]), Math.round(c.wall)]) };
}

function line(label: string, t: Trend): HTMLElement {
  if (t.months < 1) return h('div', { class: 'row' }, h('span', { class: 'k dim', style: { width: '40px' } }, label), h('span', {}, fmt(t.now)), h('span', { class: 'dim' }, '（暂无记录）'));
  const up = t.delta > 0;
  const hot = t.pct >= 0.25;
  return h('div', { class: 'row', style: { flexWrap: 'wrap' } }, h('span', { class: 'k dim', style: { width: '40px' } }, label), h('b', {}, fmt(t.now)),
    h('span', { class: 'mini-spark ' + (up ? 'bad' : 'good'), title: `近 ${t.months} 个月：${t.series.map(fmt).join(' → ')}` }, spark(t.series)),
    h('span', { class: up ? 'bad' : t.delta < 0 ? 'good' : 'dim' }, `${t.delta >= 0 ? '+' : ''}${fmt(t.delta)}（${(t.pct * 100).toFixed(0)}%）${hot ? ' 增强迅速' : ''}`));
}

export function trendBlock(s: GameState, c: CityState): HTMLElement {
  const t = cityTrends(s, c);
  const n = Math.max(t.troops.months, t.wall.months);
  return h('div', { class: 'card col', id: 'foe-trend' }, h('b', {}, n ? `对方近 ${n} 个月的变化` : '对方的兵力与城防'), line('兵力', t.troops), line('城防', t.wall));
}

export function trendTip(s: GameState, c: CityState): string {
  const t = cityTrends(s, c);
  const arrow = (x: Trend) => (x.months < 1 ? '' : `${x.delta > 0 ? '▲' : x.delta < 0 ? '▼' : '＝'}${fmt(Math.abs(x.delta))}`);
  return `兵 ${fmt(t.troops.now)} ${arrow(t.troops)} · 防 ${fmt(t.wall.now)} ${arrow(t.wall)}（近${Math.max(t.troops.months, t.wall.months) || 0}月）`;
}

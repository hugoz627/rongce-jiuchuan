/** 九川大陆：40 座城池与道路网（原创地名）。 */
import { hash32 } from '../core/rng';

export type CitySize = 'S' | 'M' | 'L';
export type Terrain = 'plain' | 'forest' | 'hill' | 'river';

export interface CityDef {
  id: number;
  name: string;
  x: number;
  y: number;
  size: CitySize;
  terrain: Terrain;
  region: string;
}

export const WORLD_W = 2500;
export const WORLD_H = 1560;

const NAMES = [
  '霜陨关', '北辰城', '落雁城', '寒川府', '玉屏关', '雪松坞', '冰河堡', '极昼城',
  '苍岚城', '青霭镇', '松涛郡', '澜安城', '明河渡', '镜湖城', '临渊城', '东极港',
  '云崖寨', '栖霞观', '九曲城', '天衡京', '金曜城', '烟波镇', '碧潮港', '望海城',
  '铁砧城', '赭岩堡', '赤岭关', '烽陵城', '曜阳城', '墨渊府', '沧浪港', '蜃楼城',
  '岩骨寨', '荒原镇', '焚风关', '赤燧城', '南炽城', '绛霞城', '琉璃港', '珊瑚城',
];
const LARGE = new Set([1, 8, 19, 20, 22, 29, 35, 7, 37]);
const SMALL = new Set([0, 2, 5, 6, 9, 10, 15, 16, 17, 21, 24, 25, 31, 32, 33, 34, 36]);
export const REGION_NAMES = [
  ['霜川', '澜川', '曜川'],
  ['岚川', '衡川', '碧川'],
  ['赤川', '岩川', '玄川'],
];

function terrainOf(name: string): Terrain {
  if (/[关寨堡岭岩崖砧]/.test(name)) return 'hill';
  if (/[松林霭坞观]/.test(name)) return 'forest';
  if (/[港渡湖浪渊波川]/.test(name)) return 'river';
  return 'plain';
}

export const CITIES: CityDef[] = NAMES.map((name, id) => {
  const c = id % 8;
  const r = Math.floor(id / 8);
  const jx = (hash32('x' + id) % 110) - 55;
  const jy = (hash32('y' + id) % 120) - 60;
  const rc = c < 3 ? 0 : c < 6 ? 1 : 2;
  const rr = r < 2 ? 0 : r < 4 ? 1 : 2;
  return {
    id,
    name,
    x: 190 + c * 303 + jx,
    y: 160 + r * 310 + jy,
    size: LARGE.has(id) ? 'L' : SMALL.has(id) ? 'S' : 'M',
    terrain: terrainOf(name),
    region: REGION_NAMES[rr]![rc]!,
  };
});

const REMOVED = new Set(['3-4', '13-14', '21-22', '28-29', '35-36', '1-9', '5-13', '16-24', '2-10', '7-15', '17-25', '22-30', '27-35', '19-27']);
const EXTRA: Array<[number, number]> = [[9, 18], [12, 19], [21, 28], [26, 35], [14, 23], [11, 20], [25, 34], [30, 39]];

function buildEdges(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let id = 0; id < 40; id++) {
    const c = id % 8;
    if (c < 7 && !REMOVED.has(`${id}-${id + 1}`)) out.push([id, id + 1]);
    if (id + 8 < 40 && !REMOVED.has(`${id}-${id + 8}`)) out.push([id, id + 8]);
  }
  return out.concat(EXTRA);
}

export const ROADS: Array<[number, number]> = buildEdges();

export const NEIGHBORS: number[][] = (() => {
  const n: number[][] = CITIES.map(() => []);
  for (const [a, b] of ROADS) {
    n[a]!.push(b);
    n[b]!.push(a);
  }
  return n;
})();

export function roadLength(a: number, b: number): number {
  const ca = CITIES[a]!;
  const cb = CITIES[b]!;
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

/** 最短路（按道路长度）。返回包含起点终点的城池序列，不可达返回 null。 */
export function shortestPath(from: number, to: number, blocked?: (id: number) => boolean): number[] | null {
  if (from === to) return [from];
  const dist = new Array<number>(CITIES.length).fill(Infinity);
  const prev = new Array<number>(CITIES.length).fill(-1);
  const done = new Array<boolean>(CITIES.length).fill(false);
  dist[from] = 0;
  for (let it = 0; it < CITIES.length; it++) {
    let u = -1;
    for (let i = 0; i < dist.length; i++) if (!done[i] && (u < 0 || dist[i]! < dist[u]!)) u = i;
    if (u < 0 || dist[u] === Infinity) break;
    done[u] = true;
    if (u === to) break;
    for (const v of NEIGHBORS[u]!) {
      if (blocked && v !== to && blocked(v)) continue;
      const nd = dist[u]! + roadLength(u, v);
      if (nd < dist[v]!) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }
  if (dist[to] === Infinity) return null;
  const path: number[] = [];
  for (let v = to; v >= 0; v = prev[v]!) path.unshift(v);
  return path;
}

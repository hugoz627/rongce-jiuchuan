/** 武将（全部原创人物）。属性由名字哈希与类型确定，保证每次一致。 */
import { hash32 } from '../core/rng';
import { SKILLS } from './skills';

export type Arch = 'W' | 'Z' | 'B' | 'C' | 'A' | 'M' | 'L';

export interface GeneralDef {
  id: number;
  name: string;
  arch: Arch;
  female: boolean;
  home: number; // 出身城池
  age: number; // 开局年龄
  wu: number;
  zhi: number;
  maxHp: number;
  maxMp: number;
  lv: number;
  grow: [number, number]; // 每级武力/智力成长
  unit: number; // 擅长兵种
  skills: number[];
  loyaltyBase: number;
  debut: number; // 登场年份偏移（0 表示开局即在）
}

// 前 10 位为各势力君主，对应 FACTIONS[i].ruler；其后 6 位（ids 10~15）为苍岚国样板人物
const RAW: Array<[string, Arch]> = [
  ['阙霜临', 'L'], ['烈昭野', 'W'], ['岑远岚', 'L'], ['柏素心*', 'Z'], ['庾千钧', 'B'],
  ['邬沧澜', 'L'], ['隗渊', 'Z'], ['宓红绡*', 'C'], ['屠磐', 'W'], ['谷无咎', 'M'],
  ['祝承烈', 'L'], ['牧野风', 'W'], ['窦映雪*', 'A'], ['阮清规', 'Z'], ['祝云岫', 'C'], ['盖仲谦', 'B'],
  // 勇将
  ['戚镇岳', 'W'], ['骆承钧', 'W'], ['屠重山', 'W'], ['巴焕', 'W'], ['钮长戈', 'W'], ['干承业', 'W'], ['车破虏', 'W'], ['弓昌', 'W'],
  ['巫峻', 'W'], ['查弘毅', 'W'], ['瞿烈', 'W'], ['柴靖', 'W'], ['邬衡', 'W'], ['臧烈', 'W'], ['郦冲', 'W'], ['奚冲', 'W'],
  ['宗岳', 'W'], ['涂靖', 'W'], ['汲烈', 'W'], ['禹崇', 'W'], ['蒲重', 'W'], ['逯惊', 'W'], ['厉峥', 'W'], ['殷骁', 'W'],
  ['靳锋', 'W'], ['钟离烬', 'W'],
  // 智者与术士
  ['谭守拙', 'Z'], ['祁知远', 'Z'], ['蔺如玉', 'Z'], ['丘守静', 'Z'], ['滕观澜', 'Z'], ['宣景明', 'Z'], ['应怀瑾', 'Z'], ['荆照', 'Z'],
  ['言思齐', 'Z'], ['洪源', 'Z'], ['虞怀山', 'Z'], ['聂恕', 'Z'], ['傅敬之', 'Z'], ['冉清晖', 'Z'], ['葛守一', 'Z'], ['童静姝*', 'Z'],
  ['季青禾*', 'Z'], ['薛辰', 'Z'],
  ['宫鹤龄', 'M'], ['燕栖云', 'M'], ['简泽', 'M'], ['訾玉衡*', 'M'], ['羊舌玄', 'M'], ['卜知微', 'M'], ['夔衡', 'M'], ['谯素*', 'M'],
  // 均衡
  ['岳承风', 'B'], ['乔松年', 'B'], ['龙翊', 'B'], ['云平川', 'B'], ['段青崖', 'B'], ['颜朔', 'B'], ['景行止', 'B'], ['严清霜*', 'B'],
  ['莫怀远', 'B'], ['秦照野', 'B'], ['江临渊', 'B'], ['温成玉', 'B'], ['花静漪*', 'B'], ['鲁守诚', 'B'], ['方子敬', 'B'], ['贺承安', 'B'],
  ['柯望', 'B'], ['毕承轩', 'B'], ['俞知礼', 'B'], ['狄怀仁', 'B'], ['储伯安', 'B'], ['尹守业', 'B'],
  // 骑将
  ['云驰', 'C'], ['罗骏', 'C'], ['邢烈风', 'C'], ['巩翎', 'C'], ['燕回', 'C'], ['覃野', 'C'], ['戴晓', 'C'], ['赫连霜*', 'C'],
  ['鄂云策', 'C'], ['乌延烈', 'C'], ['达奚昂', 'C'], ['迟越', 'C'], ['殳迅', 'C'], ['佟烈', 'C'],
  // 弓将
  ['羿衡', 'A'], ['蓝既明', 'A'], ['宁雁翎*', 'A'], ['闻人羽', 'A'], ['井观澜', 'A'], ['楚照', 'A'], ['池镝', 'A'], ['钜平', 'A'],
  ['台砚', 'A'], ['湛清弦*', 'A'], ['墨惊', 'A'], ['辛无痕', 'A'],
  // 统领
  ['纪承平', 'L'], ['萧元衡', 'L'], ['尉然', 'L'], ['昌秉文', 'L'], ['裘镇岳', 'L'], ['郜平川', 'L'], ['濮阳策', 'L'], ['单怀义', 'L'],
  ['沙承远', 'L'], ['安守信', 'L'], ['戎百里', 'L'], ['葛远', 'L'], ['阚承泽', 'L'], ['皮敬宗', 'L'],
  // 后起之秀：随岁月陆续登场
  ['寒枫', 'W'], ['苏晚汀*', 'Z'], ['阚惊澜', 'W'], ['路承宇', 'C'], ['璩明远', 'Z'], ['訾若水*', 'M'], ['危峻', 'A'], ['郎世安', 'B'],
  ['覃知秋', 'Z'], ['卜定远', 'C'], ['苍野', 'W'], ['符青鸾*', 'A'], ['逢时', 'B'], ['鄢长庚', 'L'], ['尚青岩', 'W'], ['岑守仁', 'B'],
  ['夔烈', 'W'], ['米怀远', 'A'], ['郝清和', 'Z'], ['羊舌岫', 'M'], ['耿翊', 'W'], ['贲无涯', 'Z'], ['谯守明', 'B'], ['樊若虚', 'M'],
  ['阮惊鸿*', 'C'], ['宿星野', 'L'], ['吉承光', 'B'], ['卓拔', 'W'], ['施南风', 'C'], ['褚怀远', 'L'], ['左丘敬', 'Z'], ['越凌霄', 'A'],
  ['戈静', 'W'], ['闾丘朔', 'B'], ['堵靖', 'W'], ['权度', 'Z'], ['习雷', 'W'], ['牛守成', 'B'], ['盛昌年', 'L'], ['麦映禾*', 'A'],
];

/** 手工设定的人物（君主与样板武将）：年龄、出身、等级等覆盖自动生成的值 */
const OVERRIDE: Record<number, Partial<Pick<GeneralDef, 'age' | 'home' | 'lv' | 'unit' | 'wu' | 'zhi' | 'skills'>>> = {
  0: { age: 55, unit: 1 }, 1: { age: 38, unit: 5 }, 2: { age: 36, unit: 2, wu: 88, zhi: 92 }, 3: { age: 42, unit: 8 }, 4: { age: 50, unit: 4 },
  5: { age: 45, unit: 3 }, 6: { age: 47, unit: 8 }, 7: { age: 34, unit: 5 }, 8: { age: 52, unit: 6 }, 9: { age: 68, unit: 8 },
  10: { age: 58, home: 8, lv: 10, unit: 1, wu: 82, zhi: 80 }, 11: { age: 31, home: 8, lv: 7, unit: 2, wu: 91, zhi: 42 },
  12: { age: 28, home: 8, lv: 6, unit: 3, wu: 84, zhi: 66 }, 13: { age: 45, home: 9, lv: 6, unit: 3, wu: 40, zhi: 90 },
  14: { age: 24, home: 8, lv: 4, unit: 5, wu: 82, zhi: 58 }, 15: { age: 40, home: 16, lv: 6, unit: 0, wu: 74, zhi: 70 },
  // 各势力主线班底：籍贯与年龄须与剧情相符（见 docs/story-bible.md）
  17: { home: 2 }, 45: { home: 0 }, 100: { home: 1 }, 75: { home: 0 }, 115: { home: 2 }, 18: { age: 44, home: 1 },
  24: { age: 62, home: 34 }, 80: { home: 35 }, 103: { home: 35 }, 27: { home: 34 }, 59: { home: 36 },
  57: { home: 11 }, 67: { home: 11 }, 116: { home: 4 }, 113: { home: 5 }, 68: { home: 3 }, 109: { age: 57 },
  50: { age: 58, home: 20 }, 31: { home: 20 }, 20: { home: 21 }, 90: { home: 13 }, 111: { home: 20 },
  97: { home: 22 }, 121: { home: 7 }, 63: { home: 14 }, 112: { home: 15 }, 123: { home: 15 },
  54: { age: 61, home: 29 }, 65: { home: 29 }, 106: { home: 30 }, 46: { home: 29 }, 126: { home: 30 },
  32: { home: 37 }, 101: { home: 37 }, 49: { home: 38 }, 124: { home: 38 }, 94: { home: 39 },
  35: { home: 32 }, 38: { home: 24 }, 47: { home: 32 }, 104: { home: 33 }, 72: { home: 25 },
  48: { age: 45, home: 17 }, 105: { home: 17 }, 55: { home: 18 }, 120: { home: 17 }, 96: { age: 19, home: 17 },
};

export const FIRST_DEBUT_INDEX = 130;


const ARCH_RANGE: Record<Arch, { wu: [number, number]; zhi: [number, number]; unit: number[]; pool: number[] }> = {
  W: { wu: [76, 96], zhi: [28, 60], unit: [2, 1, 0, 6], pool: [0, 1, 2, 3, 4, 5, 6, 11, 13, 14, 12, 15] },
  Z: { wu: [30, 58], zhi: [76, 97], unit: [3, 4, 0], pool: [16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 28, 32, 34] },
  B: { wu: [64, 82], zhi: [62, 80], unit: [0, 1, 3, 2], pool: [0, 2, 7, 12, 25, 26, 27, 28, 30, 31, 16] },
  C: { wu: [74, 94], zhi: [38, 66], unit: [5, 6, 5], pool: [3, 10, 5, 12, 14, 27, 4, 6] },
  A: { wu: [68, 88], zhi: [48, 74], unit: [3, 4, 3], pool: [8, 9, 10, 30, 26, 27, 1] },
  M: { wu: [34, 62], zhi: [74, 95], unit: [8, 3, 8], pool: [16, 17, 18, 21, 22, 23, 24, 20, 25, 29, 34] },
  L: { wu: [74, 90], zhi: [72, 90], unit: [0, 6, 1, 2], pool: [4, 7, 26, 28, 12, 16, 25, 30, 15] },
};

function build(i: number, raw: [string, Arch]): GeneralDef {
  const isFemale = raw[0].endsWith('*');
  const name = raw[0].replace('*', '');
  const arch = raw[1];
  const h = hash32(name + '#' + i);
  const rr = ARCH_RANGE[arch];
  const rnd = (k: number) => hash32(h + ':' + k) / 4294967296;
  const ruler = i < 10;
  const ov = OVERRIDE[i] ?? {};
  const bump = ruler ? 6 : 0;
  const wu = ov.wu ?? Math.min(99, Math.round(rr.wu[0] + rnd(1) * (rr.wu[1] - rr.wu[0]) + bump));
  const zhi = ov.zhi ?? Math.min(99, Math.round(rr.zhi[0] + rnd(2) * (rr.zhi[1] - rr.zhi[0]) + bump));
  const young = i >= FIRST_DEBUT_INDEX;
  const lv = ov.lv ?? (young ? 1 : ruler ? 9 + Math.floor(rnd(3) * 4) : Math.max(1, Math.min(12, Math.round((wu + zhi - 100) / 13 + rnd(3) * 3))));
  const unit = ov.unit ?? rr.unit[Math.floor(rnd(4) * rr.unit.length)]!;
  const skills: number[] = [];
  const cand = rr.pool.filter((sid) => {
    const q = SKILLS[sid]!.req;
    return q.lv <= lv && (q.wu ?? 0) <= wu && (q.zhi ?? 0) <= zhi;
  });
  const want = ruler ? 3 : lv >= 5 ? 2 : 1;
  for (let k = 0; k < want && cand.length; k++) {
    const idx = Math.floor(rnd(10 + k) * cand.length);
    skills.push(cand.splice(idx, 1)[0]!);
  }
  const wuGrow = arch === 'W' || arch === 'C' ? 0.9 : arch === 'Z' || arch === 'M' ? 0.3 : 0.6;
  const zhiGrow = arch === 'Z' || arch === 'M' ? 0.9 : arch === 'W' || arch === 'C' ? 0.3 : 0.6;
  return {
    id: i,
    name,
    arch,
    female: isFemale,
    home: ov.home ?? (i < 10 ? -1 : Math.floor(rnd(5) * 40)),
    age: ov.age ?? (i >= FIRST_DEBUT_INDEX ? 17 + Math.floor(rnd(6) * 5) : 20 + Math.floor(rnd(6) * 34)),
    wu,
    zhi,
    maxHp: Math.round(70 + wu * 0.7 + rnd(7) * 20),
    maxMp: Math.round(50 + zhi * 0.8 + rnd(8) * 20),
    lv,
    grow: [wuGrow * (0.8 + rnd(9) * 0.4), zhiGrow * (0.8 + rnd(11) * 0.4)],
    unit,
    skills,
    loyaltyBase: 55 + Math.floor(rnd(12) * 40),
    debut: i >= FIRST_DEBUT_INDEX ? 3 + Math.floor(((i - FIRST_DEBUT_INDEX) / 40) * 36) : 0,
  };
}

export const GENERALS: GeneralDef[] = RAW.map((r, i) => build(i, r));

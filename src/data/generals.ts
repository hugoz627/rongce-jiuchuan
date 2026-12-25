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

// 前 10 位为各势力君主，对应 FACTIONS[i].ruler
const RAW: Array<[string, Arch]> = [
  ['阙霜临', 'L'], ['烈昭野', 'W'], ['岑远岚', 'L'], ['柏素心*', 'Z'], ['庾千钧', 'B'],
  ['邬沧澜', 'L'], ['隗渊', 'Z'], ['宓红绡*', 'C'], ['屠磐', 'W'], ['谷无咎', 'M'],
  // 勇将
  ['戚雷', 'W'], ['骆铁山', 'W'], ['屠烈', 'W'], ['巴鸣', 'W'], ['钮破阵', 'W'], ['干戈', 'W'], ['车厉', 'W'], ['牧野风', 'W'],
  ['弓长空', 'A'], ['巫山河', 'W'], ['查猛', 'W'], ['瞿霆', 'W'], ['解牛', 'W'], ['滑刀', 'W'], ['柴焰', 'W'], ['邬铁衣', 'W'],
  ['臧鹰', 'A'], ['郦戎', 'W'], ['奚横', 'W'], ['宗岳', 'W'], ['涂山', 'W'], ['汲风', 'C'], ['禹烈', 'W'], ['蒲重山', 'W'],
  ['逯破军', 'W'], ['厉锋', 'W'], ['殷雷鸣', 'W'], ['靳铁', 'W'],
  // 智者
  ['谭微言', 'Z'], ['祁知远', 'Z'], ['蔺如玉', 'Z'], ['阮清规', 'Z'], ['丘无忌', 'Z'], ['滕观澜', 'Z'], ['宣明镜', 'Z'], ['应天机', 'Z'],
  ['荆问道', 'Z'], ['言思齐', 'Z'], ['季若水*', 'Z'], ['洪源', 'Z'], ['虞山客', 'Z'], ['容若*', 'Z'], ['聂无声', 'Z'], ['傅百川', 'Z'],
  ['宫商羽', 'M'], ['冉清晖', 'Z'], ['薛玄', 'M'], ['童晓月*', 'M'], ['燕归尘', 'M'], ['简溪', 'M'],
  // 均衡
  ['岳承风', 'B'], ['乔松', 'B'], ['龙翊', 'B'], ['云海平', 'B'], ['段青崖', 'B'], ['颜朔', 'B'], ['景行止', 'B'], ['严霜*', 'B'],
  ['莫问', 'B'], ['凌越', 'B'], ['秦照野', 'B'], ['江临渊', 'B'], ['温如言', 'B'], ['花朝*', 'B'], ['鲁归', 'B'], ['方正', 'B'],
  ['贺远', 'B'], ['柯青', 'B'], ['毕方', 'B'], ['俞和', 'B'], ['狄鸣', 'B'], ['苗峻', 'B'], ['盖亭', 'B'], ['诸怀瑾', 'B'],
  // 骑将
  ['云蹄', 'C'], ['罗飞', 'C'], ['邢追风', 'C'], ['巩云霄', 'C'], ['燕回', 'C'], ['覃野', 'C'], ['戴星', 'C'], ['赫连霜*', 'C'],
  ['夏侯朔', 'C'], ['鄂追云', 'C'], ['狼烟', 'C'], ['乌恒', 'C'], ['阿古拉', 'C'], ['迟骁', 'C'], ['殳疾', 'C'],
  // 弓将
  ['羿川', 'A'], ['蓝穿杨', 'A'], ['雁翎*', 'A'], ['皇甫箭', 'A'], ['闻人羽', 'A'], ['井观星', 'A'], ['楚逐月', 'A'], ['贾中的', 'A'],
  ['巨灵', 'A'], ['台望', 'A'], ['湛清弦*', 'A'], ['墨点', 'A'],
  // 统领
  ['纪长风', 'L'], ['祝承烈', 'L'], ['萧衡', 'L'], ['魏然', 'L'], ['昌盛', 'L'], ['裘镇岳', 'L'], ['郜平川', 'L'],
  ['濮阳策', 'L'], ['单威', 'L'], ['沙千里', 'L'], ['安世', 'L'],
  ['尹长歌', 'B'], ['戎百里', 'W'], ['钟离烬', 'W'], ['葛清泉', 'Z'], ['辛无痕', 'A'], ['佟烈风', 'C'], ['乜行', 'B'], ['那木罕', 'C'],
  // 后起之秀：随岁月陆续登场
  ['寒松', 'W'], ['苏晚晴*', 'Z'], ['阚惊澜', 'W'], ['路飞鸿', 'C'], ['璩明远', 'Z'], ['訾千寻*', 'M'], ['危楼', 'A'], ['郎朗', 'B'],
  ['覃知秋', 'Z'], ['卜云天', 'C'], ['苍野', 'W'], ['符青鸾*', 'A'], ['逢春', 'B'], ['鄢长庚', 'L'], ['庞青岩', 'W'], ['岑小楼', 'B'],
  ['夔龙', 'W'], ['米归鸿', 'A'], ['郝清和', 'Z'], ['羊舌砚', 'M'], ['耿烈', 'W'], ['蒯无涯', 'Z'], ['谯明', 'B'], ['甄若虚', 'M'],
  ['阮惊鸿*', 'C'], ['宿星河', 'L'], ['吉光', 'B'], ['卓不群', 'W'], ['施南风', 'C'], ['褚怀远', 'L'], ['左丘明月', 'Z'], ['越长歌', 'A'],
  ['戈止', 'W'], ['闾丘野', 'B'], ['堵川', 'W'], ['权衡', 'Z'], ['习惊雷', 'W'], ['牛百岁', 'B'], ['盛世昌', 'L'], ['麦穗*', 'A'],
];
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
  const bump = ruler ? 6 : 0;
  const wu = Math.min(99, Math.round(rr.wu[0] + rnd(1) * (rr.wu[1] - rr.wu[0]) + bump));
  const zhi = Math.min(99, Math.round(rr.zhi[0] + rnd(2) * (rr.zhi[1] - rr.zhi[0]) + bump));
  const young = i >= FIRST_DEBUT_INDEX;
  const lv = young ? 1 : ruler ? 9 + Math.floor(rnd(3) * 4) : Math.max(1, Math.min(12, Math.round((wu + zhi - 100) / 13 + rnd(3) * 3)));
  const unit = rr.unit[Math.floor(rnd(4) * rr.unit.length)]!;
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
    home: i < 10 ? -1 : Math.floor(rnd(5) * 40),
    age: i >= FIRST_DEBUT_INDEX ? 17 + Math.floor(rnd(6) * 5) : 20 + Math.floor(rnd(6) * 34) + (ruler ? 8 : 0),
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

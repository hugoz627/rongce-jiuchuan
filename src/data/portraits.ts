/** 立绘设计数据。君主与样板武将为逐人手工设计；其余武将由 autoDesign 按性别、年龄、类型生成（规则见 docs/art.md）。 */
import { hash32 } from '../core/rng';
import { GENERALS, GeneralDef } from './generals';

export type Jaw = 'narrow' | 'oval' | 'square' | 'strong' | 'round';
export type HairStyle = 'topknot' | 'bun' | 'long' | 'short' | 'braids' | 'bald' | 'ponytail' | 'wrapped' | 'crop';
export type HairColor = 'black' | 'brown' | 'salt' | 'grey' | 'white';
export type BeardStyle = 'none' | 'stubble' | 'mustache' | 'goatee' | 'full' | 'long' | 'forked';
export type HeadKind = 'none' | 'crown' | 'guan' | 'helm' | 'plumehelm' | 'furcap' | 'headband' | 'feather' | 'hood' | 'scarf' | 'taoist' | 'scholar' | 'hairpin' | 'moon';
export type AttireKind = 'robe' | 'lamellar' | 'fur' | 'silk' | 'tribal' | 'scale' | 'leather';
export type BgKind = 'snow' | 'volcano' | 'valley' | 'moon' | 'market' | 'harbor' | 'study' | 'bloom' | 'rock' | 'cloud' | 'camp' | 'plain';
export type Mood = 'stern' | 'calm' | 'fierce' | 'kind' | 'sly' | 'weary';
export type Accessory = 'scar' | 'facepaint' | 'earring' | 'bonebead' | 'cape' | 'necklace' | 'tattoo' | 'redtassel' | 'shouldersk';

export interface PortraitDesign {
  female: boolean;
  age: number;
  yaw: number; // -1 左四分之三 .. 0 正面 .. 1 右四分之三
  skin: number; // 0~5
  faceW: number; // 0.85~1.15
  faceLen: number; // 0.92~1.1
  jaw: Jaw;
  cheek: number; // 0 清瘦 ~ 1 丰腴
  eyeSize: number; // 0.8~1.15
  eyeTilt: number; // -1 下垂 ~ 1 上扬
  lid: number; // 0~1 眼睑厚重
  browThick: number; // 0~1
  browAngle: number; // -1 ~ 1
  noseLen: number; // 0.85~1.2
  noseW: number; // 0.85~1.2
  mouthW: number; // 0.85~1.15
  lip: number; // 0.2~1
  mood: Mood;
  hair: HairStyle;
  hairColor: HairColor;
  beard: BeardStyle;
  head: HeadKind;
  headColor: string;
  attire: AttireKind;
  main: string;
  trim: string;
  collar: 'cross' | 'round' | 'high' | 'open';
  acc: Accessory[];
  bg: BgKind;
  bgHue: string;
  seed: number;
}

const base = (o: Partial<PortraitDesign> & Pick<PortraitDesign, 'female' | 'age' | 'main' | 'trim' | 'bg' | 'bgHue'>): PortraitDesign => ({
  yaw: 0, skin: 1, faceW: 1, faceLen: 1, jaw: 'oval', cheek: 0.5, eyeSize: 1, eyeTilt: 0, lid: 0.4, browThick: 0.5, browAngle: 0, noseLen: 1, noseW: 1, mouthW: 1, lip: 0.5,
  mood: 'calm', hair: 'short', hairColor: 'black', beard: 'none', head: 'none', headColor: '#8a8f98', attire: 'robe', collar: 'cross', acc: [], seed: 1, ...o,
});

/** 10 位君主：每人单独设计 */
export const RULER_DESIGNS: Record<number, PortraitDesign> = {
  // 阙霜临：北境盟主，沉稳持重的老将。灰白短须，毛皮披领与铁甲。
  0: base({ female: false, age: 55, yaw: 0, skin: 0, faceW: 1.08, faceLen: 1.04, jaw: 'strong', cheek: 0.35, eyeSize: 0.92, eyeTilt: -0.1, lid: 0.7, browThick: 0.8, browAngle: 0.2, noseLen: 1.08, noseW: 1.05, mouthW: 1.05, lip: 0.3, mood: 'stern',
    hair: 'short', hairColor: 'grey', beard: 'full', head: 'furcap', headColor: '#6d6a66', attire: 'fur', main: '#4a5668', trim: '#c8ccd4', collar: 'high', acc: ['scar'], bg: 'snow', bgHue: '#7f93ad', seed: 11 }),
  // 烈昭野：赤燧部酋长，盛年而好战。面绘火纹，披发，羽冠。
  1: base({ female: false, age: 38, yaw: -0.6, skin: 3, faceW: 1.0, faceLen: 1.0, jaw: 'square', cheek: 0.4, eyeSize: 1.0, eyeTilt: 0.5, lid: 0.3, browThick: 0.95, browAngle: 0.6, noseLen: 1.0, noseW: 1.1, mouthW: 1.0, lip: 0.5, mood: 'fierce',
    hair: 'long', hairColor: 'black', beard: 'mustache', head: 'feather', headColor: '#b23a22', attire: 'tribal', main: '#7a2a1e', trim: '#d9a24a', collar: 'open', acc: ['facepaint', 'bonebead', 'earring'], bg: 'volcano', bgHue: '#a8431f', seed: 12 }),
  // 岑远岚：苍岚国君，清瘦儒雅的守成之主。青袍软甲，束发小冠。
  2: base({ female: false, age: 36, yaw: 0.35, skin: 1, faceW: 0.94, faceLen: 1.06, jaw: 'oval', cheek: 0.3, eyeSize: 0.98, eyeTilt: 0.1, lid: 0.35, browThick: 0.55, browAngle: 0.05, noseLen: 1.05, noseW: 0.95, mouthW: 0.95, lip: 0.45, mood: 'calm',
    hair: 'topknot', hairColor: 'black', beard: 'mustache', head: 'guan', headColor: '#c9a85a', attire: 'robe', main: '#3f6a52', trim: '#b9c7a8', collar: 'cross', acc: [], bg: 'valley', bgHue: '#6c8c6a', seed: 13 }),
  // 柏素心：素月宫主，端庄仁厚。素白祭袍，银月冠，垂目低眉。
  3: base({ female: true, age: 42, yaw: 0.0, skin: 0, faceW: 0.92, faceLen: 1.05, jaw: 'oval', cheek: 0.45, eyeSize: 0.95, eyeTilt: -0.15, lid: 0.5, browThick: 0.3, browAngle: -0.1, noseLen: 0.98, noseW: 0.9, mouthW: 0.92, lip: 0.6, mood: 'kind',
    hair: 'bun', hairColor: 'black', beard: 'none', head: 'moon', headColor: '#d8dce8', attire: 'silk', main: '#dfe3ee', trim: '#9aa6c4', collar: 'cross', acc: ['necklace'], bg: 'moon', bgHue: '#46507a', seed: 14 }),
  // 庾千钧：金曜商会会长，富态而精明。锦袍金边，小冠，山羊须。
  4: base({ female: false, age: 50, yaw: -0.3, skin: 1, faceW: 1.12, faceLen: 0.98, jaw: 'round', cheek: 0.9, eyeSize: 0.88, eyeTilt: 0.25, lid: 0.6, browThick: 0.45, browAngle: 0.1, noseLen: 0.95, noseW: 1.15, mouthW: 1.0, lip: 0.55, mood: 'sly',
    hair: 'topknot', hairColor: 'salt', beard: 'goatee', head: 'scholar', headColor: '#1e1a16', attire: 'silk', main: '#8a6a24', trim: '#e0c070', collar: 'round', acc: ['necklace'], bg: 'market', bgHue: '#8a6a30', seed: 15 }),
  // 邬沧澜：碧潮盟水师统帅，海风吹黑的脸，络腮胡，青巾披风。
  5: base({ female: false, age: 45, yaw: 0.55, skin: 4, faceW: 1.08, faceLen: 1.0, jaw: 'square', cheek: 0.4, eyeSize: 0.9, eyeTilt: -0.05, lid: 0.55, browThick: 0.85, browAngle: 0.15, noseLen: 1.05, noseW: 1.1, mouthW: 1.05, lip: 0.35, mood: 'stern',
    hair: 'wrapped', hairColor: 'black', beard: 'full', head: 'scarf', headColor: '#2c6a78', attire: 'leather', main: '#2a5560', trim: '#8ab4bc', collar: 'high', acc: ['cape', 'earring'], bg: 'harbor', bgHue: '#3a7a8c', seed: 16 }),
  // 隗渊：墨渊府主，清癯阴鸷。墨紫长袍，高冠，细眼薄唇，稀疏长须。
  6: base({ female: false, age: 47, yaw: -0.25, skin: 0, faceW: 0.88, faceLen: 1.1, jaw: 'narrow', cheek: 0.1, eyeSize: 0.82, eyeTilt: 0.45, lid: 0.8, browThick: 0.35, browAngle: 0.5, noseLen: 1.15, noseW: 0.85, mouthW: 0.88, lip: 0.2, mood: 'sly',
    hair: 'topknot', hairColor: 'black', beard: 'long', head: 'taoist', headColor: '#2a2038', attire: 'robe', main: '#3a2c52', trim: '#8a6ab8', collar: 'cross', acc: [], bg: 'study', bgHue: '#3a2a4a', seed: 17 }),
  // 宓红绡：霞照国主，英气的骑将。高马尾，红缨轻甲。
  7: base({ female: true, age: 34, yaw: 0.45, skin: 1, faceW: 0.94, faceLen: 1.02, jaw: 'oval', cheek: 0.3, eyeSize: 1.0, eyeTilt: 0.5, lid: 0.25, browThick: 0.5, browAngle: 0.45, noseLen: 1.0, noseW: 0.92, mouthW: 0.95, lip: 0.6, mood: 'fierce',
    hair: 'ponytail', hairColor: 'black', beard: 'none', head: 'headband', headColor: '#b8342a', attire: 'scale', main: '#9a3430', trim: '#e0b27a', collar: 'high', acc: ['redtassel', 'shouldersk'], bg: 'bloom', bgHue: '#c8704c', seed: 18 }),
  // 屠磐：岩骨部酋长，魁梧方脸，辫发，疤痕，兽颅肩甲。
  8: base({ female: false, age: 52, yaw: 0.0, skin: 4, faceW: 1.14, faceLen: 0.97, jaw: 'strong', cheek: 0.5, eyeSize: 0.85, eyeTilt: -0.2, lid: 0.75, browThick: 1.0, browAngle: 0.3, noseLen: 0.98, noseW: 1.2, mouthW: 1.1, lip: 0.3, mood: 'fierce',
    hair: 'braids', hairColor: 'salt', beard: 'full', head: 'none', headColor: '#a89878', attire: 'tribal', main: '#5a4430', trim: '#a8a090', collar: 'open', acc: ['scar', 'bonebead', 'shouldersk', 'tattoo'], bg: 'rock', bgHue: '#7a5a3c', seed: 19 }),
  // 谷无咎：栖云观主，白眉长须的老者。灰袍道冠。
  9: base({ female: false, age: 68, yaw: 0.2, skin: 0, faceW: 0.9, faceLen: 1.1, jaw: 'narrow', cheek: 0.1, eyeSize: 0.85, eyeTilt: -0.3, lid: 0.9, browThick: 0.75, browAngle: -0.25, noseLen: 1.1, noseW: 0.9, mouthW: 0.9, lip: 0.2, mood: 'weary',
    hair: 'topknot', hairColor: 'white', beard: 'long', head: 'taoist', headColor: '#6a7060', attire: 'robe', main: '#6a7260', trim: '#bcc4a8', collar: 'cross', acc: [], bg: 'cloud', bgHue: '#8a9a88', seed: 20 }),
};

/** 6 名样板武将：使用通用生成器，仅以少量提示统一苍岚国的色调与场景（验证生成器能达到同样的风格）。 */
export const GENERAL_HINTS: Record<number, Partial<PortraitDesign>> = {
  10: { yaw: -0.5, main: '#4c6a58', trim: '#a9b49a', bg: 'camp', bgHue: '#5c7058', head: 'plumehelm', attire: 'lamellar', beard: 'mustache', acc: ['scar', 'cape'] },
  11: { yaw: 0.6, main: '#6a5238', trim: '#b89a6a', bg: 'rock', bgHue: '#6a5a44', beard: 'stubble', head: 'headband', attire: 'leather', hair: 'ponytail' },
  12: { yaw: -0.5, main: '#4a5c48', trim: '#c4b48a', bg: 'valley', bgHue: '#5a7a68', head: 'hood', attire: 'leather', hair: 'ponytail', acc: ['cape'] },
  13: { yaw: 0.4, main: '#59666a', trim: '#aab4b0', bg: 'study', bgHue: '#4a5658', head: 'scholar', attire: 'robe', beard: 'goatee', hair: 'topknot', collar: 'cross' },
  14: { yaw: -0.4, main: '#4f7a60', trim: '#d4c490', bg: 'plain', bgHue: '#7a9a74', head: 'hairpin', attire: 'scale', beard: 'none', hair: 'topknot', acc: ['redtassel'] },
  15: { yaw: 0, main: '#506a5c', trim: '#a8b4a0', bg: 'camp', bgHue: '#566a52', head: 'helm', attire: 'lamellar', beard: 'full', hair: 'crop' },
};

const SKIN_BY_REGION = [0, 1, 1, 2, 3];

function pick<T>(arr: readonly T[], h: number): T {
  return arr[h % arr.length]!;
}

export const MAIN_COLORS = ['#4f6a8a', '#8a4a40', '#4e7a5c', '#6a5a86', '#8a7236', '#3f707a', '#7a4a68', '#5e5e68', '#6e5a40', '#4a5a4a'];
export const TRIMS = ['#c8ccd4', '#d4b070', '#b8c4a0', '#c8a8a0', '#a0b4c4'];

/** 通用生成器：性别、年龄、类型决定合理的发色、胡须与装束。 */
export function autoDesign(def: GeneralDef, variant = 0): PortraitDesign {
  const h = (k: string) => hash32(`pd:${def.id}:${k}:${variant}`);
  const r01 = (k: string) => (h(k) % 1000) / 1000;
  const age = def.age;
  const female = def.female;
  const arch = def.arch;
  const yawPick = [-0.55, -0.3, 0, 0, 0.3, 0.55][h('yaw') % 6]!;
  const hairColor: HairColor = age < 36 ? (r01('hc') < 0.85 ? 'black' : 'brown') : age < 48 ? (r01('hc') < 0.55 ? 'black' : r01('hc') < 0.8 ? 'brown' : 'salt') : age < 60 ? (r01('hc') < 0.6 ? 'salt' : 'grey') : r01('hc') < 0.5 ? 'grey' : 'white';
  const jawOpts: Jaw[] = arch === 'W' || arch === 'L' ? ['square', 'strong', 'square', 'oval'] : arch === 'Z' || arch === 'M' ? ['narrow', 'oval', 'narrow', 'oval'] : arch === 'C' || arch === 'A' ? ['oval', 'narrow', 'square', 'oval'] : ['oval', 'round', 'square', 'oval'];
  const jaw = female ? pick<Jaw>(['oval', 'narrow', 'oval', 'round'], h('jaw')) : pick(jawOpts, h('jaw'));
  const hairOpts: HairStyle[] = female ? ['bun', 'ponytail', 'long', 'bun', 'braids'] : arch === 'Z' || arch === 'M' ? ['topknot', 'topknot', 'long', 'short'] : arch === 'W' ? ['short', 'braids', 'topknot', 'crop', 'ponytail'] : arch === 'C' ? ['ponytail', 'topknot', 'short', 'long'] : ['topknot', 'short', 'crop', 'ponytail'];
  const hair = pick(hairOpts, h('hair'));
  let beard: BeardStyle = 'none';
  if (!female) {
    const b = r01('beard');
    if (age >= 28) {
      const opts: BeardStyle[] = arch === 'Z' || arch === 'M' ? ['none', 'goatee', 'long', 'mustache', 'none'] : arch === 'W' || arch === 'L' ? ['full', 'mustache', 'stubble', 'forked', 'none'] : ['mustache', 'none', 'stubble', 'goatee', 'full'];
      beard = pick(opts, h('beardstyle'));
      if (b < 0.2) beard = 'none';
    } else if (age >= 22 && b > 0.7) beard = 'stubble';
    if (age < 22) beard = 'none';
    if (beard === 'long' && age < 40) beard = 'goatee';
  }
  const headOpts: HeadKind[] = female ? ['hairpin', 'none', 'hood', 'headband', 'scarf'] : arch === 'W' ? ['headband', 'helm', 'none', 'furcap', 'helm'] : arch === 'Z' || arch === 'M' ? ['scholar', 'guan', 'taoist', 'hood', 'none'] : arch === 'L' ? ['plumehelm', 'helm', 'guan', 'plumehelm'] : arch === 'C' ? ['headband', 'helm', 'none', 'scarf'] : arch === 'A' ? ['hood', 'headband', 'scarf', 'none'] : ['helm', 'headband', 'none', 'guan', 'scarf'];
  const head = pick(headOpts, h('head'));
  const attireOpts: AttireKind[] = arch === 'Z' || arch === 'M' ? ['robe', 'robe', 'silk'] : arch === 'W' || arch === 'L' ? ['lamellar', 'lamellar', 'fur', 'scale'] : arch === 'C' ? ['scale', 'leather', 'lamellar'] : arch === 'A' ? ['leather', 'leather', 'scale'] : ['lamellar', 'leather', 'robe', 'scale'];
  const attire = pick(attireOpts, h('attire'));
  const acc: Accessory[] = [];
  if (!female && (arch === 'W' || arch === 'C') && r01('scar') < 0.3 && age > 26) acc.push('scar');
  if (r01('cape') < (arch === 'L' ? 0.8 : 0.3)) acc.push('cape');
  if (r01('earr') < 0.15) acc.push('earring');
  if (arch === 'C' && r01('tas') < 0.5) acc.push('redtassel');
  if (female && r01('neck') < 0.4) acc.push('necklace');
  const moods: Mood[] = arch === 'W' || arch === 'C' ? ['fierce', 'stern', 'calm'] : arch === 'Z' || arch === 'M' ? ['calm', 'sly', 'weary', 'kind'] : arch === 'L' ? ['stern', 'calm', 'kind'] : ['calm', 'stern', 'kind', 'weary'];
  const mood = female && r01('md') < 0.3 ? 'stern' : pick(moods, h('mood'));
  let attireFix = attire;
  if ((head === 'helm' || head === 'plumehelm') && (attire === 'robe' || attire === 'silk')) attireFix = 'lamellar';
  const bgs: BgKind[] = ['valley', 'plain', 'camp', 'cloud', 'rock', 'snow', 'harbor', 'study', 'market'];
  return {
    female, age, yaw: yawPick, skin: pick(SKIN_BY_REGION, h('skin')) + (r01('skin2') < 0.2 ? 1 : 0), faceW: 0.9 + r01('fw') * 0.22, faceLen: 0.94 + r01('fl') * 0.14, jaw,
    cheek: Math.min(1, Math.max(0, (female ? 0.35 : 0.3) + r01('ch') * 0.5 + (arch === 'Z' ? -0.15 : 0))), eyeSize: 0.84 + r01('es') * 0.26, eyeTilt: -0.3 + r01('et') * 0.9, lid: 0.2 + r01('ld') * 0.6 + (age > 50 ? 0.15 : 0),
    browThick: Math.min(1, (female ? 0.25 : 0.45) + r01('bt') * 0.45), browAngle: -0.2 + r01('ba') * 0.7 + (mood === 'fierce' ? 0.2 : 0), noseLen: 0.9 + r01('nl') * 0.25, noseW: 0.86 + r01('nw') * 0.3,
    mouthW: 0.88 + r01('mw') * 0.25, lip: female ? 0.5 + r01('lp') * 0.4 : 0.2 + r01('lp') * 0.5, mood, hair, hairColor, beard, head, headColor: pick(['#7c828c', '#2a2622', '#6a4a30', '#8a7a52', '#4a5a6a', '#6a6a70'], h('hcol')),
    attire: attireFix, main: pick(MAIN_COLORS, h('main')), trim: pick(TRIMS, h('trim')), collar: pick<'cross' | 'round' | 'high' | 'open'>(attireFix === 'robe' || attireFix === 'silk' ? ['cross', 'cross', 'round'] : ['high', 'high', 'open'], h('col')),
    acc, bg: pick(bgs, h('bg')), bgHue: pick(['#5c7a68', '#6a7a94', '#8a7a58', '#7a5a5a', '#5a6a7a', '#6a8070'], h('bgh')), seed: h('seed'),
  };
}

const cache = new Map<number, PortraitDesign>();
const used = new Set<string>();

export function signatureOf(d: PortraitDesign): string {
  return [d.jaw, d.hair, d.hairColor, d.beard, d.head, d.attire, d.main, d.trim, d.bg, d.yaw, d.eyeTilt.toFixed(1), d.browThick.toFixed(1), d.noseLen.toFixed(2), d.faceW.toFixed(2), d.acc.join('+')].join('|');
}

export function designOf(id: number): PortraitDesign {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = GENERALS[id];
  let d: PortraitDesign;
  if (RULER_DESIGNS[id]) d = RULER_DESIGNS[id]!;
  else if (!def) d = autoDesign({ id, name: '', arch: 'B', female: false, home: 0, age: 40, wu: 60, zhi: 60, maxHp: 100, maxMp: 100, lv: 1, grow: [0, 0], unit: 0, skills: [], loyaltyBase: 60, debut: 0 }, 0);
  else {
    const hint = GENERAL_HINTS[id] ?? {};
    d = { ...autoDesign(def, 0), ...hint };
    for (let v = 1; used.has(signatureOf(d)) && v < 60; v++) d = { ...autoDesign(def, v), ...hint };
  }
  used.add(signatureOf(d));
  cache.set(id, d);
  return d;
}

/** 校验设计是否合理（供测试与生成器自检）：返回问题列表 */
export function validateDesign(d: PortraitDesign): string[] {
  const out: string[] = [];
  if (d.female && d.beard !== 'none') out.push('女性不应有胡须');
  if (d.female && d.acc.includes('facepaint') && d.age > 60) out.push('不合理的装饰');
  if (d.age < 22 && d.beard !== 'none') out.push('未成年人不应留须');
  if (d.age < 30 && d.beard === 'long') out.push('年轻人不应有长须');
  if (d.age < 35 && (d.hairColor === 'grey' || d.hairColor === 'white' || d.hairColor === 'salt')) out.push('年轻人不应满头白发');
  if (d.age >= 60 && (d.hairColor === 'black' || d.hairColor === 'brown')) out.push('老年人不应乌发');
  if (d.age >= 70 && d.hair !== 'bald' && d.hairColor !== 'white' && d.hairColor !== 'grey') out.push('高龄应白发');
  if (d.beard !== 'none' && d.beard !== 'stubble' && (d.hairColor === 'black' || d.hairColor === 'brown') && d.age >= 60) out.push('须发颜色与年龄不符');
  if (d.female && (d.head === 'helm' || d.head === 'plumehelm' || d.head === 'furcap' || d.head === 'taoist' || d.head === 'scholar')) out.push('女性头饰与设计规则不符');
  if (!d.female && d.head === 'moon') out.push('男性不应戴女式发饰');
  if ((d.head === 'helm' || d.head === 'plumehelm') && (d.attire === 'robe' || d.attire === 'silk')) out.push('盔与文袍不搭');
  if (d.yaw < -1 || d.yaw > 1) out.push('角度越界');
  return out;
}

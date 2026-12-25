/** 武器 / 坐骑 / 宝物（全部原创） */
export type Slot = 'weapon' | 'mount' | 'treasure';
export interface ItemDef {
  id: number;
  name: string;
  slot: Slot;
  desc: string;
  wu: number;
  zhi: number;
  hp: number;
  mp: number;
  spd: number; // 部队移动速度加成（百分比）
  rarity: 1 | 2 | 3;
}

const W = (id: number, name: string, wu: number, desc: string, rarity: 1 | 2 | 3 = 1, hp = 0): ItemDef => ({ id, name, slot: 'weapon', desc, wu, zhi: 0, hp, mp: 0, spd: 0, rarity });
const M = (id: number, name: string, wu: number, spd: number, desc: string, rarity: 1 | 2 | 3 = 1): ItemDef => ({ id, name, slot: 'mount', desc, wu, zhi: 0, hp: 0, mp: 0, spd, rarity });
const T = (id: number, name: string, zhi: number, mp: number, hp: number, desc: string, rarity: 1 | 2 | 3 = 1): ItemDef => ({ id, name, slot: 'treasure', desc, wu: 0, zhi, hp, mp, spd: 0, rarity });

export const ITEMS: ItemDef[] = [
  W(0, '裂风戟', 6, '戟刃开有风槽，挥动时啸声如裂帛。'),
  W(1, '寒蛟长枪', 8, '枪身以北海蛟骨磨成，触手生寒。', 2),
  W(2, '赤焰断刀', 9, '刀脊淬以火砂，斩处微红。', 2),
  W(3, '曜金巨斧', 11, '商会匠人以曜金铸成的斧，沉重华贵。', 3),
  W(4, '听雪剑', 5, '剑身极薄，出鞘时如落雪无声。'),
  W(5, '镇岳锤', 10, '岩骨部祖传战锤，据说一锤可裂山门。', 3),
  W(6, '流星鞭', 5, '九节钢鞭，端缀星铁。', 1),
  W(7, '苍岚长弓', 6, '以苍岚杉木为胎，射程极远。', 2),
  W(8, '碎月双钩', 7, '双钩合璧如满月，分开则似残月。', 2),
  W(9, '断潮刀', 8, '碧潮盟水师所用，刃口细密如鱼鳞。', 2),
  W(10, '烈阳枪', 12, '赤燧部圣物，枪尖常温不冷。', 3),
  W(11, '玄冰长刀', 9, '玄霜盟寒铁所铸，越冷越锋利。', 2, 10),
  M(12, '踏雪驹', 3, 8, '雪原良驹，四蹄生风。'),
  M(13, '赤电骝', 5, 12, '通体赤红，奔行如电。', 2),
  M(14, '铁蹄骢', 4, 6, '蹄钉精铁，负重而不疲。'),
  M(15, '流云骓', 6, 14, '白驹如云，日行千里。', 3),
  M(16, '岩角兽', 5, 4, '岩骨部驯养的角兽，冲撞时势不可挡。', 2),
  M(17, '碧波驹', 3, 10, '海边长大的骏马，不惧泥泞。'),
  M(18, '墨羽騑', 6, 10, '墨渊府秘育良驹，黑如夜色。', 2),
  M(19, '霞光驰', 4, 9, '霞照国贡马，毛色随日光变幻。'),
  T(20, '九川舆图', 8, 5, 0, '绘有九川全境的古图，持之知地势。', 2),
  T(21, '兵策残卷', 6, 5, 0, '前朝兵书残卷，字迹斑驳。'),
  T(22, '听风铃', 4, 15, 0, '悬于腰间，风过则心神清明。'),
  T(23, '养元丹', 0, 0, 30, '服之体魄强健。'),
  T(24, '星砂罗盘', 9, 10, 0, '以陨星砂制成，指引方位。', 3),
  T(25, '护心镜', 0, 0, 40, '铜镜护胸，数度救主。'),
  T(26, '凝神玉佩', 3, 20, 0, '温润玉佩，凝神聚气。', 2),
  T(27, '天衡令', 10, 12, 10, '前朝天衡王朝遗留的调兵令符。', 3),
  T(28, '百草囊', 2, 8, 20, '内藏奇药，疗伤止血。'),
  T(29, '玄机匣', 7, 8, 0, '栖云观机关匣，据说内藏秘策。', 2),
  T(30, '龙脉晶', 5, 18, 15, '龙脉异动所结之晶，蕴含灵气。', 3),
  T(31, '破阵鼓', 2, 10, 10, '一击而三军奋起。', 2),
];

export const WEAPONS = ITEMS.filter((i) => i.slot === 'weapon');
export const MOUNTS = ITEMS.filter((i) => i.slot === 'mount');
export const TREASURES = ITEMS.filter((i) => i.slot === 'treasure');

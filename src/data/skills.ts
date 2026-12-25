/** 武将技（全部原创）。战斗模块按字段通用地结算，vfx 决定特效绘制。 */
export type SkillShape = 'self' | 'circle' | 'line' | 'cone' | 'screen';
export type SkillKind = 'wu' | 'zhi' | 'aid';
export type VfxKind =
  | 'quake' | 'slash' | 'spin' | 'dash' | 'bolt' | 'roar' | 'aura' | 'shield' | 'arrows' | 'beam' | 'meteor'
  | 'wave' | 'shock' | 'blood' | 'blades' | 'fire' | 'frost' | 'lightning' | 'fog' | 'curse' | 'poison'
  | 'tide' | 'heal' | 'banner' | 'wind' | 'ward' | 'light' | 'focus' | 'summon' | 'break' | 'ultimate' | 'bind' | 'fireline';

export interface SkillDef {
  id: number;
  name: string;
  desc: string;
  kind: SkillKind;
  cost: number;
  cd: number;
  shape: SkillShape;
  reach: number; // 施放点距英雄的最大距离（circle）/ 线、扇形长度
  radius: number; // 圆半径 / 线宽 / 扇形半宽
  power: number; // 对敌伤害 = 武将攻击 × power
  hits?: number; // 多段
  delay?: number; // 起效延迟（秒）
  stun?: number;
  slow?: number; // 比例 0~1
  slowDur?: number;
  atkDown?: number;
  defDown?: number;
  debuffDur?: number;
  dot?: number; // 每秒 power
  dotDur?: number;
  knock?: number;
  heal?: number; // 友军最大生命比例
  atkUp?: number;
  defUp?: number;
  spdUp?: number;
  buffDur?: number;
  lifesteal?: number;
  dash?: number;
  summon?: number;
  mpGain?: number;
  morale?: number;
  vfx: VfxKind;
  color: string;
  req: { lv: number; wu?: number; zhi?: number };
}

const S = (id: number, name: string, kind: SkillKind, desc: string, p: Partial<SkillDef> & Pick<SkillDef, 'cost' | 'cd' | 'shape' | 'vfx' | 'color'>): SkillDef => ({
  id, name, kind, desc, reach: 0, radius: 60, power: 0, req: { lv: 1 }, ...p,
});

export const SKILLS: SkillDef[] = [
  S(0, '裂地击', 'wu', '重击地面，震裂前方一片敌阵并短暂震慑。', { cost: 20, cd: 10, shape: 'circle', reach: 70, radius: 62, power: 2.2, stun: 0.8, vfx: 'quake', color: '#c9a36b', req: { lv: 1, wu: 60 } }),
  S(1, '断岳斩', 'wu', '蓄力一斩，贯穿身前一线敌军。', { cost: 28, cd: 12, shape: 'line', reach: 230, radius: 30, power: 3.0, vfx: 'slash', color: '#e8e8f0', req: { lv: 3, wu: 70 } }),
  S(2, '回风旋刃', 'wu', '原地疾旋，周身数尺内尽受刃风切割。', { cost: 24, cd: 11, shape: 'self', radius: 82, power: 2.0, hits: 2, vfx: 'spin', color: '#9fd8c8', req: { lv: 2, wu: 65 } }),
  S(3, '破军冲', 'wu', '纵马突进，撞开前路敌军。', { cost: 26, cd: 13, shape: 'line', reach: 260, radius: 34, power: 2.4, knock: 40, dash: 200, vfx: 'dash', color: '#f2b36b', req: { lv: 5, wu: 72 } }),
  S(4, '雷霆一击', 'wu', '凝力于一点，向前方砸下雷霆般一击。', { cost: 34, cd: 14, shape: 'circle', reach: 110, radius: 46, power: 3.6, stun: 0.6, vfx: 'bolt', color: '#fff2a8', req: { lv: 6, wu: 78 } }),
  S(5, '虎啸', 'wu', '一声长啸，近处敌军胆寒，攻击力下降。', { cost: 22, cd: 16, shape: 'self', radius: 140, power: 0.4, atkDown: 0.25, debuffDur: 6, stun: 0.5, vfx: 'roar', color: '#ffb35c', req: { lv: 4, wu: 68 } }),
  S(6, '燃血', 'wu', '燃烧气血，短时间内攻击大幅提升。', { cost: 18, cd: 20, shape: 'self', radius: 70, atkUp: 0.4, buffDur: 9, vfx: 'aura', color: '#ff6a5a', req: { lv: 3, wu: 70 } }),
  S(7, '铁壁诀', 'wu', '以武力结阵护身，附近友军防御提升。', { cost: 22, cd: 18, shape: 'self', radius: 95, defUp: 0.5, buffDur: 8, vfx: 'shield', color: '#7fb0d8', req: { lv: 4, wu: 65 } }),
  S(8, '万箭齐发', 'wu', '号令弓手漫天抛射，覆盖远处敌阵。', { cost: 30, cd: 15, shape: 'circle', reach: 280, radius: 95, power: 1.6, hits: 3, vfx: 'arrows', color: '#d8d0b0', req: { lv: 5, wu: 66 } }),
  S(9, '贯日一矢', 'wu', '一箭射出，穿透远方一线。', { cost: 32, cd: 14, shape: 'line', reach: 440, radius: 16, power: 3.3, vfx: 'beam', color: '#ffe27a', req: { lv: 7, wu: 80 } }),
  S(10, '疾风突袭', 'wu', '瞬息掠过敌阵，自身加速。', { cost: 20, cd: 12, shape: 'line', reach: 200, radius: 26, power: 1.8, dash: 180, spdUp: 0.4, buffDur: 5, vfx: 'dash', color: '#a8f0e0', req: { lv: 3, wu: 68 } }),
  S(11, '落星斩', 'wu', '跃起下劈，星芒坠落一片。', { cost: 38, cd: 16, shape: 'circle', reach: 170, radius: 72, power: 2.9, delay: 0.5, vfx: 'meteor', color: '#ffd1f0', req: { lv: 9, wu: 85 } }),
  S(12, '狂澜刀', 'wu', '刀势如狂涛，扇形击退前排。', { cost: 27, cd: 13, shape: 'cone', reach: 150, radius: 80, power: 2.3, knock: 50, vfx: 'wave', color: '#7fd0ff', req: { lv: 5, wu: 74 } }),
  S(13, '镇岳盾击', 'wu', '举盾猛击，震晕正面敌兵。', { cost: 20, cd: 14, shape: 'cone', reach: 100, radius: 60, power: 1.2, stun: 1.3, vfx: 'shock', color: '#cfd6e0', req: { lv: 2, wu: 62 } }),
  S(14, '残阳血影', 'wu', '以血影斩击一线，并吸取生命。', { cost: 30, cd: 15, shape: 'line', reach: 210, radius: 30, power: 2.2, lifesteal: 0.35, vfx: 'blood', color: '#d8283c', req: { lv: 8, wu: 82 } }),
  S(15, '巡天乱舞', 'wu', '刀光如网，数息之内周身乱斩。', { cost: 42, cd: 20, shape: 'self', radius: 105, power: 1.5, hits: 4, vfx: 'blades', color: '#e6f2ff', req: { lv: 12, wu: 88 } }),
  S(16, '烈焰焚阵', 'zhi', '召地火焚烧敌阵，灼烧持续。', { cost: 34, cd: 14, shape: 'circle', reach: 190, radius: 86, power: 2.2, dot: 0.5, dotDur: 4, vfx: 'fire', color: '#ff7a2a', req: { lv: 4, zhi: 70 } }),
  S(17, '寒霜冻域', 'zhi', '大片冰霜蔓延，敌军行动迟缓。', { cost: 30, cd: 14, shape: 'circle', reach: 170, radius: 100, power: 0.8, slow: 0.6, slowDur: 6, vfx: 'frost', color: '#9fd8ff', req: { lv: 3, zhi: 66 } }),
  S(18, '惊雷召引', 'zhi', '引雷连劈三处，雷鸣震耳。', { cost: 40, cd: 17, shape: 'circle', reach: 250, radius: 130, power: 2.4, hits: 3, stun: 0.4, vfx: 'lightning', color: '#d8d0ff', req: { lv: 8, zhi: 80 } }),
  S(19, '迷雾幻阵', 'zhi', '大雾骤起，敌军攻击与防御双双下降。', { cost: 28, cd: 18, shape: 'circle', reach: 150, radius: 125, atkDown: 0.35, defDown: 0.2, debuffDur: 7, vfx: 'fog', color: '#b0b8c8', req: { lv: 5, zhi: 72 } }),
  S(20, '乱心咒', 'zhi', '低诵咒言，使周围敌军失神呆立。', { cost: 32, cd: 20, shape: 'self', radius: 115, stun: 1.8, vfx: 'curse', color: '#b070e0', req: { lv: 6, zhi: 76 } }),
  S(21, '蚀骨毒瘴', 'zhi', '洒下毒瘴，敌军持续失血。', { cost: 26, cd: 15, shape: 'circle', reach: 160, radius: 92, power: 0.5, dot: 0.7, dotDur: 6, vfx: 'poison', color: '#7ad04a', req: { lv: 4, zhi: 68 } }),
  S(22, '星陨术', 'zhi', '召唤陨星砸向远处，威力惊人。', { cost: 50, cd: 22, shape: 'circle', reach: 320, radius: 112, power: 3.4, delay: 1.0, stun: 0.6, vfx: 'meteor', color: '#ffb0ff', req: { lv: 11, zhi: 86 } }),
  S(23, '引火连营', 'zhi', '一线火墙推进，焚尽路径之敌。', { cost: 33, cd: 15, shape: 'line', reach: 320, radius: 52, power: 1.9, dot: 0.4, dotDur: 3, vfx: 'fireline', color: '#ff9a3a', req: { lv: 7, zhi: 74 } }),
  S(24, '水龙牵引', 'zhi', '水龙翻涌，将正面敌军冲退。', { cost: 28, cd: 13, shape: 'cone', reach: 190, radius: 76, power: 1.4, knock: 90, vfx: 'tide', color: '#58b8e8', req: { lv: 5, zhi: 70 } }),
  S(25, '回春术', 'aid', '春风拂过，附近友军恢复生命。', { cost: 28, cd: 14, shape: 'self', radius: 125, heal: 0.18, vfx: 'heal', color: '#8af0a0', req: { lv: 2, zhi: 60 } }),
  S(26, '鼓舞军心', 'aid', '战鼓擂动，全军攻击提升、士气回升。', { cost: 30, cd: 22, shape: 'screen', radius: 600, atkUp: 0.25, buffDur: 10, morale: 12, vfx: 'banner', color: '#ffd35a', req: { lv: 4, zhi: 62 } }),
  S(27, '疾行令', 'aid', '令旗翻动，友军行军速度大增。', { cost: 22, cd: 18, shape: 'screen', radius: 600, spdUp: 0.4, buffDur: 8, vfx: 'wind', color: '#a8f0d8', req: { lv: 3, zhi: 60 } }),
  S(28, '固守号令', 'aid', '号令固守，友军防御提升。', { cost: 24, cd: 20, shape: 'screen', radius: 600, defUp: 0.35, buffDur: 10, vfx: 'ward', color: '#9ab8e8', req: { lv: 4, zhi: 64 } }),
  S(29, '复苏之光', 'aid', '圣光普照，全军恢复少许生命。', { cost: 45, cd: 26, shape: 'screen', radius: 600, heal: 0.1, morale: 8, vfx: 'light', color: '#fff0c0', req: { lv: 8, zhi: 78 } }),
  S(30, '聚焦令', 'aid', '近处友军专注攻击，攻击大幅提升。', { cost: 26, cd: 18, shape: 'self', radius: 135, atkUp: 0.5, buffDur: 7, vfx: 'focus', color: '#ffa0a0', req: { lv: 5, zhi: 66 } }),
  S(31, '召集预备', 'aid', '号角长鸣，召来预备士兵助战。', { cost: 36, cd: 24, shape: 'self', radius: 80, summon: 8, buffDur: 20, vfx: 'summon', color: '#d0c090', req: { lv: 6, zhi: 68 } }),
  S(32, '破阵令', 'zhi', '洞悉阵脚，敌军防御大降。', { cost: 28, cd: 16, shape: 'circle', reach: 160, radius: 110, defDown: 0.3, debuffDur: 8, power: 0.6, vfx: 'break', color: '#f0a060', req: { lv: 5, zhi: 70 } }),
  S(33, '终焉·绝杀', 'wu', '压上全部气力，对前方战场整片打击。', { cost: 70, cd: 40, shape: 'screen', radius: 420, power: 2.0, stun: 0.8, vfx: 'ultimate', color: '#ff3a5a', req: { lv: 15, wu: 90 } }),
  S(34, '影缚', 'zhi', '暗影缠身，令范围内敌军动弹不得。', { cost: 36, cd: 18, shape: 'circle', reach: 150, radius: 70, stun: 2.2, vfx: 'bind', color: '#6a5a9a', req: { lv: 7, zhi: 78 } }),
  S(35, '九川归一', 'zhi', '集天地灵气，降下覆盖全场的光雨。', { cost: 80, cd: 45, shape: 'screen', radius: 460, power: 1.6, slow: 0.4, slowDur: 5, vfx: 'ultimate', color: '#8ad8ff', req: { lv: 16, zhi: 92 } }),
];

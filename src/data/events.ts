/** 随机与剧情事件（自创）。声明式：由 core/events.ts 解释执行。 */
export type Effect =
  | { k: 'gold' | 'food' | 'pop' | 'reserve' | 'farm' | 'commerce' | 'wall'; v: [number, number] }
  | { k: 'cityLoyalty'; v: number }
  | { k: 'troopsPct'; v: number } // 城中武将兵力变化比例
  | { k: 'item'; rarity?: number }
  | { k: 'freeGeneral' }
  | { k: 'genLoyalty'; v: number } // 该势力全体武将
  | { k: 'exp'; v: number } // 该势力武将
  | { k: 'truceAll'; months: number }
  | { k: 'hireOffer' } // 邻国武将来投
  | { k: 'revealItem'; id: number }
  | { k: 'flag'; name: string };

export interface EventChoice { id: string; label: string; effects: Effect[]; note?: string }

export interface EventDef {
  id: string;
  title: string;
  text: string; // {city} {faction} {general}
  weight: number; // 每月触发概率（0~1），固定日期事件为 1
  target: 'city' | 'faction' | 'global';
  terrain?: 'plain' | 'forest' | 'hill' | 'river';
  once?: boolean;
  at?: { year: number; month: number }; // 相对开局的年份偏移
  minYear?: number;
  requires?: string[]; // 需要已发生的事件
  effects: Effect[];
  choices?: EventChoice[]; // 若目标为玩家，则弹出选择；AI 取 defaultChoice
  defaultChoice?: string;
  tone: 'good' | 'bad' | 'event';
}

export const EVENTS: EventDef[] = [
  { id: 'harvest', title: '大有之年', text: '{city}风调雨顺，粮仓满溢。', weight: 0.05, target: 'city', effects: [{ k: 'food', v: [1500, 3500] }, { k: 'cityLoyalty', v: 4 }], tone: 'good' },
  { id: 'drought', title: '旱灾', text: '{city}久旱不雨，田野龟裂。', weight: 0.04, target: 'city', effects: [{ k: 'food', v: [-2500, -900] }, { k: 'farm', v: [-30, -10] }, { k: 'cityLoyalty', v: -5 }], choices: [{ id: 'relief', label: '开仓赈济（耗粮）', effects: [{ k: 'food', v: [-1200, -800] }, { k: 'cityLoyalty', v: 6 }] }, { id: 'ignore', label: '听之任之', effects: [{ k: 'cityLoyalty', v: -4 }] }], defaultChoice: 'relief', tone: 'bad' },
  { id: 'locust', title: '蝗灾', text: '蝗云蔽日，{city}的秋禾被啃食殆尽。', weight: 0.03, target: 'city', effects: [{ k: 'food', v: [-2000, -800] }, { k: 'farm', v: [-25, -8] }], tone: 'bad' },
  { id: 'flood', title: '河水泛滥', text: '大河涨水，{city}沿岸一片汪洋。', weight: 0.05, target: 'city', terrain: 'river', effects: [{ k: 'pop', v: [-3500, -1200] }, { k: 'wall', v: [-40, -15] }, { k: 'cityLoyalty', v: -4 }], tone: 'bad' },
  { id: 'plague', title: '瘟疫', text: '疫病在{city}蔓延，军民病倒者众。', weight: 0.03, target: 'city', effects: [{ k: 'pop', v: [-4500, -2000] }, { k: 'troopsPct', v: -0.08 }, { k: 'cityLoyalty', v: -5 }], choices: [{ id: 'medic', label: '重金延医（耗金）', effects: [{ k: 'gold', v: [-600, -400] }, { k: 'pop', v: [1500, 2500] }] }, { id: 'quarantine', label: '封城隔离', effects: [{ k: 'cityLoyalty', v: -3 }] }], defaultChoice: 'medic', tone: 'bad' },
  { id: 'quake', title: '地动山摇', text: '大地震颤，{city}城墙崩裂数处。', weight: 0.025, target: 'city', terrain: 'hill', effects: [{ k: 'wall', v: [-70, -30] }, { k: 'pop', v: [-2000, -800] }], tone: 'bad' },
  { id: 'caravan', title: '商队来访', text: '远道而来的商队抵达{city}，带来了稀罕货物。', weight: 0.06, target: 'city', effects: [{ k: 'gold', v: [500, 1400] }], choices: [{ id: 'tax', label: '课以重税', effects: [{ k: 'gold', v: [800, 1600] }, { k: 'cityLoyalty', v: -3 }] }, { id: 'friend', label: '结好通商', effects: [{ k: 'gold', v: [300, 700] }, { k: 'commerce', v: [15, 40] }] }], defaultChoice: 'friend', tone: 'good' },
  { id: 'scholar', title: '名士自荐', text: '一位隐居的名士来到{city}，愿一展所长。', weight: 0.05, target: 'city', effects: [{ k: 'freeGeneral' }], tone: 'good' },
  { id: 'bandits', title: '流寇作乱', text: '一伙流寇在{city}周边劫掠，百姓惶惶。', weight: 0.05, target: 'city', effects: [{ k: 'reserve', v: [-300, -80] }, { k: 'cityLoyalty', v: -4 }], choices: [{ id: 'crush', label: '出兵剿灭（损兵）', effects: [{ k: 'troopsPct', v: -0.04 }, { k: 'cityLoyalty', v: 5 }, { k: 'gold', v: [200, 500] }] }, { id: 'pay', label: '出钱安抚', effects: [{ k: 'gold', v: [-500, -300] }] }], defaultChoice: 'crush', tone: 'bad' },
  { id: 'smith', title: '神匠赠宝', text: '游历的神匠感念{faction}仁德，将一件宝物留在了{city}。', weight: 0.025, target: 'faction', effects: [{ k: 'item' }], tone: 'good' },
  { id: 'tomb', title: '古墓遗宝', text: '{city}近郊发现一座前朝古墓。', weight: 0.03, target: 'city', effects: [], choices: [{ id: 'dig', label: '发掘（可能得宝，亦有风险）', effects: [{ k: 'item' }, { k: 'troopsPct', v: -0.03 }] }, { id: 'seal', label: '封存祭祀', effects: [{ k: 'cityLoyalty', v: 6 }] }], defaultChoice: 'dig', tone: 'event' },
  { id: 'dragon', title: '龙脉异动', text: '{city}地下灵气喷涌，凝成一枚奇晶。', weight: 0.012, target: 'city', once: true, effects: [{ k: 'revealItem', id: 30 }], tone: 'event' },
  { id: 'comet', title: '彗星现世', text: '一道赤色彗星划过夜空，军心浮动。', weight: 0.02, target: 'global', effects: [{ k: 'genLoyalty', v: -2 }], tone: 'event' },
  { id: 'meteor', title: '星陨', text: '流星坠于{city}郊外，陨石中似有异光。', weight: 0.012, target: 'city', once: true, effects: [{ k: 'revealItem', id: 24 }], tone: 'event' },
  { id: 'migrants', title: '饥民来投', text: '北方饥民携老扶幼涌入{city}。', weight: 0.04, target: 'city', effects: [{ k: 'pop', v: [3000, 6500] }, { k: 'food', v: [-900, -300] }], tone: 'good' },
  { id: 'militia', title: '乡勇投军', text: '{city}的青壮自发组成乡勇，请求入伍。', weight: 0.05, target: 'city', effects: [{ k: 'reserve', v: [250, 650] }], tone: 'good' },
  { id: 'salt', title: '盐铁之利', text: '{city}发现新的盐井，商路兴旺。', weight: 0.03, target: 'city', effects: [{ k: 'commerce', v: [25, 60] }, { k: 'gold', v: [300, 800] }], tone: 'good' },
  { id: 'academy', title: '学宫开讲', text: '{faction}在{city}开设学宫，诸将受益。', weight: 0.03, target: 'faction', effects: [{ k: 'exp', v: 40 }], tone: 'good' },
  { id: 'healer', title: '神医游方', text: '一位神医途经{city}，救治了不少伤病之人。', weight: 0.03, target: 'city', effects: [{ k: 'reserve', v: [150, 400] }, { k: 'cityLoyalty', v: 4 }], tone: 'good' },
  { id: 'rebelspy', title: '内应来书', text: '邻国一位心怀不满的武将暗中送信，愿投奔{faction}。', weight: 0.03, target: 'faction', effects: [], choices: [{ id: 'accept', label: '接纳', effects: [{ k: 'hireOffer' }] }, { id: 'refuse', label: '婉拒', effects: [{ k: 'genLoyalty', v: 1 }] }], defaultChoice: 'accept', tone: 'event' },
  { id: 'firenight', title: '天火之夜', text: '一场大火吞没了{city}的市集。', weight: 0.03, target: 'city', effects: [{ k: 'commerce', v: [-50, -20] }, { k: 'gold', v: [-600, -200] }, { k: 'cityLoyalty', v: -3 }], tone: 'bad' },
  { id: 'snowice', title: '霜河冰封', text: '极寒来袭，大河封冻，{city}一带行军艰难、粮价腾贵。', weight: 0.03, target: 'city', terrain: 'hill', effects: [{ k: 'food', v: [-900, -300] }, { k: 'cityLoyalty', v: -2 }], tone: 'bad' },
  { id: 'council', title: '九川会盟', text: '栖云观主谷无咎发出请帖，诸侯遣使齐聚九曲城，喝了三道茶，约定休兵半年。', weight: 1, target: 'global', at: { year: 3, month: 4 }, once: true, effects: [{ k: 'truceAll', months: 6 }, { k: 'flag', name: 'council' }], tone: 'event' },
  { id: 'tianheng1', title: '天衡遗令（一）', text: '传闻天衡末帝在崩解之夜留有一道遗令，藏于九曲城旧库，得之者可号令九川。各势力的探子纷纷出动。', weight: 1, target: 'global', at: { year: 2, month: 6 }, once: true, effects: [{ k: 'flag', name: 'tianheng1' }], tone: 'event' },
  { id: 'tianheng2', title: '天衡遗令（二）', text: '遗令原是一块石碑，拓文传遍渡口：“凡统一九川者，当与民休息，三十年不征重税。”消息传出，民心有所向背。', weight: 1, target: 'global', at: { year: 6, month: 9 }, once: true, requires: ['tianheng1'], effects: [{ k: 'genLoyalty', v: 2 }, { k: 'flag', name: 'tianheng2' }], tone: 'event' },
  { id: 'tianheng3', title: '天衡遗令（三）', text: '石碑底座下起出一枚天衡令，辗转为{faction}所得。', weight: 1, target: 'faction', at: { year: 9, month: 2 }, once: true, requires: ['tianheng2'], effects: [{ k: 'revealItem', id: 27 }, { k: 'exp', v: 60 }], tone: 'event' },
  { id: 'rivercult', title: '河神祭典', text: '九川沿岸举行盛大的河神祭典，{city}万民同庆。', weight: 0.04, target: 'city', terrain: 'river', effects: [{ k: 'cityLoyalty', v: 7 }, { k: 'gold', v: [-300, -100] }], tone: 'good' },
  { id: 'duel', title: '武林来客', text: '一位自称“无名”的剑客途经{city}，愿与将士切磋。', weight: 0.03, target: 'city', effects: [{ k: 'exp', v: 25 }], tone: 'good' },
];

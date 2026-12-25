/** 人物生平、性格、志向、关系与台词。16 位样板人物为手写；其余人物由 loreOf() 按类型与性格模板生成（结构相同，可逐步替换为手写）。 */
import { GENERALS } from './generals';

export type Trait = '忠直' | '多疑' | '重义' | '好名' | '贪利' | '勇烈' | '谨慎' | '仁厚' | '狡黠' | '孤傲';
export type RelKind = 'kin' | 'mentor' | 'comrade' | 'feud';
export interface Relation { with: number; kind: RelKind; note: string }
export type AmbitionKind = 'cities' | 'level' | 'kills' | 'recruit';
export interface Ambition { kind: AmbitionKind; value: number; text: string }
export interface Lines { enter: string; sortie: string; skill: string; captured: string; fall: string }
export interface Lore { bio: string; traits: Trait[]; ambition: Ambition; relations: Relation[]; lines: Lines; exclusiveSkill?: number }

export const TRAIT_DESC: Record<Trait, string> = {
  忠直: '宁折不弯。被俘后极难招降（-25%），忠诚很稳。',
  多疑: '不轻信人。招降略难（-10%），与旧怨者同城时怨气加倍。',
  重义: '重情分。有亲族/师徒/同袍在对方阵中时更易招降（+25%），并肩作战时羁绊加成加倍。',
  好名: '爱惜名声。战斗获得经验 +10%，更愿归附城池众多的势力。',
  贪利: '重赏之下。赏金提升忠诚的效果 ×1.5，招降略易（+10%）。',
  勇烈: '临阵不退。战斗中攻击 +4%，但招降略难（-10%）。',
  谨慎: '守势见长。战斗中防御 +3%。',
  仁厚: '得人心。出阵时部队初始士气 +4。',
  狡黠: '善谋人心。招降略易（+10%），技力恢复 +10%。',
  孤傲: '不合群。羁绊加成减半，被招降难（-15%）。',
};

const L = (enter: string, sortie: string, skill: string, captured: string, fall: string): Lines => ({ enter, sortie, skill, captured, fall });

export const LORE: Record<number, Lore> = {
  0: {
    bio: '阙霜临生于霜川寒户，少年随父在冰河上守边，二十岁便独领一部。天衡崩解那年，北境十七部为争牧场互相攻杀，他不趁乱吞并，反而逐家登门，立下“冬不相攻、春不相掠”的约，才有了今日的玄霜盟。他寡言，处事如冰面行路，每一步都先探实。人说他无情，其实他只是见过太多冻死的人，不肯再赌。',
    traits: ['谨慎', '重义'],
    ambition: { kind: 'cities', value: 7, text: '让北境七城同守一约，不再有一家因争牧场而灭族' },
    relations: [{ with: 8, kind: 'feud', note: '十二年前，屠磐劫走了玄霜过冬的粮队，冻死三百人。' }, { with: 9, kind: 'mentor', note: '少年时曾在栖云观听谷无咎讲过三个月阵图。' }],
    lines: L('风雪已至，各守其位。', '不求速胜，但求不退。', '且看风雪。', '胜负而已，不必多言。', '盟约……不可废。'),
    exclusiveSkill: 36,
  },
  1: {
    bio: '烈昭野是赤燧部第十七代酋长，十五岁在火山口行成年礼，背着祖父的骨灰走了三天三夜。他相信火能烧尽一切腐朽，也因此看不惯“缓缓图之”的人。每逢大战，他必披发立于阵前，面上以朱砂绘火纹。部众畏他，也肯为他死；只是他的粮仓，总比他的刀空得更快。',
    traits: ['勇烈', '好名'],
    ambition: { kind: 'kills', value: 3000, text: '以三千敌首祭祖，让赤燧的火再亮一代' },
    relations: [{ with: 0, kind: 'feud', note: '赤燧与玄霜为争一座火山温泉，世代相攻。' }, { with: 7, kind: 'comrade', note: '曾与宓红绡合兵击退过一次山民叛乱。' }],
    lines: L('让他们看看火！', '一把火，烧干净。', '燎原！', '杀了我，赤燧也不会熄。', '火……还在烧。'),
    exclusiveSkill: 37,
  },
  2: {
    bio: '岑远岚的父亲死于天衡崩解后的第一个冬天，留给他一座粮仓和三千戍卒。他自幼习农书，也读兵书，常说仓满则心定。身边人多劝他北上争雄，他总是先问粮能支几月、民能耐几征。他并非不想天下，只是见过太多人拿百姓的命换一个名号，所以每走一步都要先算清代价。',
    traits: ['谨慎', '仁厚'],
    ambition: { kind: 'cities', value: 12, text: '使九川半数郡县免于饥馑与兵火' },
    relations: [{ with: 10, kind: 'kin', note: '祝承烈是他的舅父，也是他的启蒙之师。' }, { with: 11, kind: 'comrade', note: '牧野风投奔时一无所有，他没有多问一句。' }, { with: 13, kind: 'comrade', note: '阮清规是他亲自去请出山的。' }],
    lines: L('粮已备下，诸君放心。', '算清了再动，动了就不回头。', '仓廪为盾。', '我败了，请善待百姓。', '粮……还够么。'),
    exclusiveSkill: 38,
  },
  3: {
    bio: '素月宫世代供奉月神，宫主不得持兵。柏素心二十岁继任，三十岁时第一次破了这条规矩——为了替饥民开宫中的粮仓，她亲自写下檄文，与郡守对峙了七日。此后素月宫收容的流民越来越多，却不再只靠祈祷。她说话很轻，却少有人能当面驳她。',
    traits: ['仁厚', '忠直'],
    ambition: { kind: 'recruit', value: 9, text: '请谷无咎出山，把栖云观的阵图用在护民之上' },
    relations: [{ with: 9, kind: 'mentor', note: '少时随谷无咎学过阵图与星象。' }, { with: 6, kind: 'feud', note: '隗渊曾买通宫中仓吏，素月宫至今记着。' }],
    lines: L('月光所及，皆是我民。', '兵者不祥，然不得不用。', '月华普照。', '我一人之身，换他们平安，可否？', '愿月……照着他们。'),
    exclusiveSkill: 39,
  },
  4: {
    bio: '庾千钧起家于一支只有七头骡子的商队，如今金曜商会的车辙遍及九川。他相信天下没有买不到的事，也没有买不起的人，只是价码未到。可他至今记得，当年山匪劫了他的第一批盐，是岑家的戍卒替他追回了半数。这点旧账，他没有折成银子。',
    traits: ['贪利', '重义'],
    ambition: { kind: 'level', value: 14, text: '亲眼看着金曜的旗，插在每一座通商的城头' },
    relations: [{ with: 2, kind: 'comrade', note: '岑家戍卒替他追回过第一批盐，这份恩他记着。' }, { with: 5, kind: 'comrade', note: '碧潮盟的水师常替他护送海路商船。' }],
    lines: L('银钱已备，诸君尽管放手。', '花得值，才叫打得值。', '千金买命。', '价码……你开。', '账，还没算完。'),
    exclusiveSkill: 40,
  },
  5: {
    bio: '邬沧澜出身渔户，十二岁随船出海，三十岁已是碧潮港最年轻的舵主。他统带水师时不爱列阵，更爱借潮汐之势。碧潮盟诸港各怀心思，全靠他一人在中间斡旋。他常说海上的规矩只有一条：同船者不弃。',
    traits: ['重义', '勇烈'],
    ambition: { kind: 'cities', value: 9, text: '让碧潮盟九港连成一线，潮起则共进，潮落则共守' },
    relations: [{ with: 4, kind: 'comrade', note: '多年为庾千钧护航，彼此信得过。' }, { with: 7, kind: 'comrade', note: '霞照国与碧潮盟素有通婚往来。' }],
    lines: L('起锚，今日有潮。', '同船者，不弃。', '潮涌天倾！', '要杀便杀，别动我的水手。', '我的船……靠岸了。'),
    exclusiveSkill: 41,
  },
  6: {
    bio: '隗渊的书房里没有窗。墨渊府门客遍布九川，每月都有人将各国的粮价、将帅的喜恶、关隘的轮值写成纸条送到他案上。他从不亲自出阵，却总能在对手最松懈的一夜动手。有人说他阴狠，他只答：“我不过是比别人多读了几页。”',
    traits: ['狡黠', '多疑'],
    ambition: { kind: 'recruit', value: 13, text: '把那个揭了墨渊旧账的账房先生收进门下，或者让他闭嘴' },
    relations: [{ with: 3, kind: 'feud', note: '收买仓吏之事败露，被柏素心当众揭穿。' }, { with: 13, kind: 'feud', note: '阮清规曾查出墨渊门客盗卖官仓。' }],
    lines: L('灯，不必点了。', '该动手的时候，自然会有人告诉我。', '暗渊缚魂。', '成王败寇，何必问我。', '纸条……烧了。'),
    exclusiveSkill: 42,
  },
  7: {
    bio: '宓红绡的父亲是霞照国的旧君，死在一场不该打的仗里。她十九岁披甲，二十二岁收回被夺的三座城，此后霞照国的军令只出自她一人之口。她善用轻骑奇袭，却讨厌被人称作“女将军”——她说，旗上写的是国名，不是性别。',
    traits: ['勇烈', '孤傲'],
    ambition: { kind: 'kills', value: 2500, text: '为父亲讨回那一仗的全部血债' },
    relations: [{ with: 1, kind: 'comrade', note: '曾与烈昭野合兵平过一次山民之乱。' }, { with: 5, kind: 'comrade', note: '霞照与碧潮世代通婚，往来最密。' }],
    lines: L('上马。', '轻骑所至，一线而破。', '霞飞千骑！', '不必劝降。', '这面旗……别让它倒。'),
    exclusiveSkill: 43,
  },
  8: {
    bio: '屠磐脸上那道疤，是二十年前被熊爪撕开的。他赤手拧断了那头熊的脖子，岩骨部从此认他为长。他不识字，却记得住每一个战死族人的名字。岩骨部缺粮，他便去抢；抢来的东西，他先分给孤寡，自己最后一个吃。',
    traits: ['勇烈', '重义'],
    ambition: { kind: 'level', value: 16, text: '让岩骨部的孩子，不必再靠抢才能吃上一顿饱饭' },
    relations: [{ with: 0, kind: 'feud', note: '他劫过玄霜的冬粮，也因此被北境所有部族记恨。' }, { with: 11, kind: 'feud', note: '牧野风出身岩骨边境，曾翻山而逃，他至今视为背叛。' }],
    lines: L('都给我站稳了！', '山不退，我不退。', '磐石崩山！', '我族人的名字，我都记得。你们记得几个？', '骨……可断。'),
    exclusiveSkill: 44,
  },
  9: {
    bio: '栖云观建在云海之上，观主谷无咎已在其中住了五十年。他通晓阵图与星象，天衡王朝崩解前夜，曾有人向他问卦，他沉默良久，只说了一个字：“散”。此后他便不再下山。年事已高，他最放不下的是几个不成器的弟子。',
    traits: ['谨慎', '仁厚'],
    ambition: { kind: 'cities', value: 6, text: '守住观下六城，让这一方云海不再被兵火熏黑' },
    relations: [{ with: 12, kind: 'mentor', note: '窦映雪是他最后收的弟子。' }, { with: 3, kind: 'mentor', note: '柏素心少年时曾随他学阵图。' }],
    lines: L('云在，阵就在。', '老朽不好杀伐，只好守。', '九川归云。', '成败有数，不必挂怀。', '云散……了。'),
    exclusiveSkill: 45,
  },
  10: {
    bio: '祝承烈三十年前随岑远岚之父守过西岭隘口，一仗下来，三百戍卒只剩四十。自那以后他练兵格外严，也格外吝惜兵士性命。岑远岚幼时的骑射皆是他所授，府中称他“老太傅”。他的右肩有旧伤，阴雨天抬不起臂，却从不肯让人替他背甲。',
    traits: ['忠直', '谨慎'],
    ambition: { kind: 'cities', value: 6, text: '看到西岭隘口之外再无敌军，让后辈不必再守夜' },
    relations: [{ with: 2, kind: 'kin', note: '岑远岚的舅父。' }, { with: 14, kind: 'kin', note: '独子祝云岫，他既期许又不放心。' }, { with: 1, kind: 'feud', note: '当年隘口一战，败在烈昭野之父手下。' }],
    lines: L('老夫在，隘口就在。', '守，是为了不必再守。', '稳住阵脚！', '老夫的命不值钱，放了年轻人。', '云岫……替我……看着。'),
    exclusiveSkill: 46,
  },
  11: {
    bio: '牧野风生在岩骨部边境的猎户之家，十六岁因不愿被征入屠磐麾下，翻过三道山岭投了苍岚。岑远岚收下了他，也没问他的出身。他此后在每一仗中都冲在最前面，不是不惜命，而是总觉得欠着一笔账。',
    traits: ['勇烈', '重义'],
    ambition: { kind: 'kills', value: 2500, text: '还清欠主公的那一笔账' },
    relations: [{ with: 8, kind: 'feud', note: '屠磐视他为叛逃者。' }, { with: 2, kind: 'comrade', note: '岑远岚收留了他，从未问过出身。' }, { with: 15, kind: 'comrade', note: '与盖仲谦并肩多年，同帐而眠。' }],
    lines: L('我来开路。', '这条命，早就押给苍岚了。', '断崖一掷！', '要杀就快些。别提我的出身。', '账……还清了么。'),
    exclusiveSkill: 47,
  },
  12: {
    bio: '窦映雪幼时随谷无咎在栖云观习箭，十八岁下山，说是要看看观外的世道。她箭法极准，话却极少，行军时常独坐帐外校弓。她曾在一次守城战里连射三日，右手虎口裂了三次，缠上布条继续射。至今仍会写信给观中的师父，信上只有四个字：“一切如常。”',
    traits: ['孤傲', '谨慎'],
    ambition: { kind: 'level', value: 12, text: '有一天回观中，让师父亲眼看她射一箭' },
    relations: [{ with: 9, kind: 'mentor', note: '栖云观主谷无咎是她的师父。' }, { with: 14, kind: 'comrade', note: '祝云岫总爱缠着她比箭，她嘴上嫌烦。' }],
    lines: L('风向已记下。', '一箭，不必两箭。', '映雪连珠。', '弓可以拿走，手别动。', '告诉师父……如常。'),
    exclusiveSkill: 48,
  },
  13: {
    bio: '阮清规原是郡里的度支小吏，管了十年仓账，对一城的粮草盈亏了如指掌。岑远岚请他出山时，他说自己不会打仗。岑远岚说，不会打仗的人最知道仗打不起。他于是留了下来，此后苍岚国每一次出兵，都先要他批一句“粮可支”。',
    traits: ['谨慎', '多疑'],
    ambition: { kind: 'level', value: 10, text: '亲手编成一部九川粮道图，让后来者不再饿着肚子打仗' },
    relations: [{ with: 2, kind: 'comrade', note: '被岑远岚亲自请出山。' }, { with: 6, kind: 'feud', note: '曾查出隗渊门客盗卖官仓，结下怨。' }],
    lines: L('账已核过。', '粮可支，方可动。', '粮草为凭。', '我不会降。账还没算完。', '粮道图……在案上。'),
    exclusiveSkill: 49,
  },
  14: {
    bio: '祝云岫是祝承烈晚年得的独子，自小在马背上长大，十六岁便跟着父亲巡边。他嫌父亲用兵太慢，几次请命夜袭，皆被压下。这一年他二十四岁，第一次独领一队轻骑，心里憋着一口气，想让父亲看一看。',
    traits: ['勇烈', '好名'],
    ambition: { kind: 'kills', value: 1500, text: '让父亲在军报里读到他的名字，而不是读到他的鲁莽' },
    relations: [{ with: 10, kind: 'kin', note: '父亲祝承烈。' }, { with: 12, kind: 'comrade', note: '窦映雪是他最服气的人，虽然从不肯说。' }, { with: 11, kind: 'comrade', note: '牧野风教过他怎样在乱军里不丢命。' }],
    lines: L('父亲，且看我。', '快，再快一些！', '云岫突骑！', '别告诉我父亲……', '我……没丢人吧。'),
    exclusiveSkill: 50,
  },
  15: {
    bio: '盖仲谦做事极稳，行军安营、点卯分粮，不出一丝差错。他本是苍岚城的一名兵曹，因为在一场火灾里护住了粮仓而被岑远岚记住。他话少，爱吃面，随身带着一只用了十年的旧水囊。军中人说，有盖仲谦在中军，睡觉可以不拴马。',
    traits: ['忠直', '仁厚'],
    ambition: { kind: 'cities', value: 8, text: '让每一座城的粮仓都有人守，让每个兵士都吃上热饭' },
    relations: [{ with: 11, kind: 'comrade', note: '与牧野风同帐多年。' }, { with: 2, kind: 'comrade', note: '岑远岚的老部下。' }],
    lines: L('中军已稳。', '各营听令，不得擅动。', '中军不动。', '降不得。粮仓的钥匙，我不能交。', '水囊……给后面的兄弟。'),
    exclusiveSkill: 51,
  },
};

const ARCH_BIO: Record<string, string> = {
  W: '自幼力大，投军后几场恶战都冲在最前，以勇悍闻名，但不爱读兵书，常因莽撞吃亏。',
  Z: '出身书香，通晓农书与兵策，临阵不如谋划时从容，常被主君留在帐中参赞。',
  B: '行事稳妥，不求奇功，粮草军纪皆能兼顾，是上下都信得过的中间人物。',
  C: '自幼养马驭马，善于奔袭，带兵讲究一个“快”字，常在敌军未阵之时已至。',
  A: '少年习射，目力极佳，能在百步之外点灭灯火，行军时总被安排在侧翼与高处。',
  M: '修习方术与阵图，对天时地利有些异于常人的执着，军中人对他敬而远之。',
  L: '资历深厚，带兵多年，既懂军令也懂人心，常被委以一路之责。',
};
const TRAIT_SETS: Trait[][] = [['忠直', '谨慎'], ['勇烈', '好名'], ['重义', '仁厚'], ['狡黠', '多疑'], ['贪利', '谨慎'], ['孤傲', '勇烈'], ['仁厚', '谨慎'], ['好名', '重义']];
const FALLBACK_LINES: Record<Trait, Lines> = {
  忠直: L('受命而来。', '军令如山。', '看招！', '士可杀，不可辱。', '主公……保重。'),
  多疑: L('此事须再核。', '谨防有诈。', '看好了！', '你想让我说什么？', '早该……防着。'),
  重义: L('同袍在此，何惧之有。', '兄弟们，跟上。', '来吧！', '放了我的人，我随你处置。', '对不住……兄弟们。'),
  好名: L('今日当留一个名字。', '此战，我当先。', '让天下看看！', '败给你，倒也不冤。', '千载之后……可有人记得。'),
  贪利: L('先说好，战利如何分？', '赏格已定，诸位努力。', '值了！', '价钱好商量。', '银两……还没数完。'),
  勇烈: L('杀！', '死战不退！', '受死！', '痛快！杀了我。', '来世……再战。'),
  谨慎: L('先看地形。', '稳扎稳打。', '小心了！', '败也无妨，留得人在。', '后事……拜托。'),
  仁厚: L('请诸位务必保重。', '少伤人命。', '得罪了！', '莫伤我麾下士卒。', '愿天下……太平。'),
  狡黠: L('恰好有一计。', '依计行事。', '中计了！', '这一局，是我输了。', '棋差……一着。'),
  孤傲: L('不必多言。', '各自为战便是。', '让开。', '要杀便杀。', '无趣。'),
};

const cache = new Map<number, Lore>();
/** 取人物设定；未手写者按类型/性别/年龄/出身生成（保持稳定）。 */
export function loreOf(id: number): Lore {
  const hit = cache.get(id);
  if (hit) return hit;
  let r = LORE[id];
  if (!r) {
    const g = GENERALS[id]!;
    const traits = TRAIT_SETS[(id * 7 + g.age) % TRAIT_SETS.length]!;
    const homeNames = ['霜川', '澜川', '曜川', '岚川', '衡川', '碧川', '赤川', '岩川', '玄川'];
    const region = homeNames[(g.home >= 0 ? g.home : id) % 9]!;
    r = {
      bio: `${g.name}，${g.age}岁，${region}人。${ARCH_BIO[g.arch]!}${g.female ? '她' : '他'}${traits[0] === '忠直' ? '认定的主君，便不会轻易更换' : traits[0] === '贪利' ? '做事先问利害，倒也从不失信' : '平日少言，临事却肯担责'}。`,
      traits: [...traits],
      ambition: g.arch === 'W' || g.arch === 'C' ? { kind: 'kills', value: 1200 + (id % 5) * 300, text: '建几场像样的战功，让乡里人提起名字时不再摇头' } : { kind: 'level', value: 10 + (id % 4), text: '把毕生所学，用在一件值得的事上' },
      relations: [],
      lines: FALLBACK_LINES[traits[0]!],
    };
  }
  cache.set(id, r);
  return r;
}

export function hasHandwritten(id: number): boolean { return !!LORE[id]; }
export const SAMPLE_IDS = Object.keys(LORE).map(Number);

/** 势力核心班底：开局固定归属该势力（若该势力在剧本中存在）。 */
export const CAST: Record<number, number[]> = { 2: [10, 11, 12, 13, 14, 15] };

/** 任务与剧情数据。苍岚国样板：主线《天衡遗令》五章（含两处抉择、两个结局）、四条个人任务；军情任务模板见 core/quests.ts。 */

export type CityRef = number; // >=0 城池 id；-1 表示任务参数 params.city
export type Cond =
  | { t: 'own'; city: CityRef }
  | { t: 'cities'; n: number }
  | { t: 'citiesGain'; n: number }
  | { t: 'food' | 'gold'; v: number }
  | { t: 'stat'; city: CityRef; key: 'farm' | 'commerce' | 'wall' | 'loyalty'; v: number }
  | { t: 'citiesStat'; key: 'farm' | 'commerce' | 'wall'; v: number; n: number }
  | { t: 'allLoyalty'; v: number }
  | { t: 'troopsAt'; city: CityRef; v: number }
  | { t: 'recruited'; gen: number }
  | { t: 'kills'; gen: number; n: number }
  | { t: 'captured'; from: number; n: number }
  | { t: 'truceWith'; faction: number } // -2 = 该任务 params.city 的现任城主
  | { t: 'govStat'; gen: number; key: 'wall' | 'farm' | 'commerce'; v: number }
  | { t: 'delivered'; city: CityRef; food?: number; gold?: number }
  | { t: 'noThreat'; city: CityRef; afterDays: number }
  | { t: 'armyGone' };

export type Eff =
  | { k: 'gold' | 'food'; v: number }
  | { k: 'exp'; gen: number; v: number }
  | { k: 'loyalty'; gen: number; v: number }
  | { k: 'allLoyalty'; v: number } // 全体武将
  | { k: 'cityLoyalty'; v: number } // 全部己方城池民忠
  | { k: 'item'; id: number }
  | { k: 'flag'; name: string; v?: number }
  | { k: 'start'; quest: string }
  | { k: 'scene'; id: string }
  | { k: 'leaveIf'; gen: number; below: number; else: number }
  | { k: 'truce'; faction: number; months: number }
  | { k: 'warparty'; from: number }
  | { k: 'ending'; id: string };

export interface QuestDef {
  id: string;
  layer: 'main' | 'personal';
  faction: number;
  title: string;
  desc: string;
  objectives: Cond[]; // 全部满足
  alt?: Cond[]; // 满足任一也算完成
  failIf?: Cond[]; // 任一满足即失败（仅支持 own 的反向：lost）
  city?: number; // 默认目标城池（写入任务参数 city）
  holdCity?: boolean; // 守城型：到期且仍持有为成功；敌军撤离且过 afterDays 可提前成功
  days: number;
  startAfterDays?: number; // 个人任务：开局后第几天自动开始
  requires?: number; // 需要该武将在我方
  requiresFaction?: number; // 需要该势力存活
  onStart?: Eff[];
  onDone: Eff[];
  onFail: Eff[];
  doneText: string;
  failText: string;
}

export interface SceneChoice { id: string; label: string; hint: string; effects: Eff[] }
export interface SceneDef { id: string; title: string; lines: Array<{ who: number; text: string }>; choices?: SceneChoice[]; effects?: Eff[]; banner?: string }

const N = -1; // 旁白
export const SCENES: Record<string, SceneDef> = {
  prologue: {
    id: 'prologue', title: '序 · 苍岚城议事', banner: '主线《天衡遗令》',
    lines: [
      { who: N, text: '天衡崩解已久，九川无主。西岭之下，苍岚国守着一座粮仓和几处隘口，在诸侯之间沉默地活着。' },
      { who: 2, text: '祝公，西岭的粮仓，今年还能撑多久？' },
      { who: 10, text: '照眼下的存数，到明年夏收还差一口气。隘口的兵，不能再减了。' },
      { who: 13, text: '仓里的账，下官核过三遍。若能在期限之内把存粮提到两万六千石，这个冬天便稳了。可开荒、课农、省军费，也可从别处调粮。' },
      { who: 2, text: '那便先做这件事。仓满了，才有资格去想别的。' },
    ],
    effects: [{ k: 'start', quest: 'm1' }],
  },
  m1_done: {
    id: 'm1_done', title: '仓廪既实', lines: [
      { who: 13, text: '仓已满了。下官这笔账，总算做平了。' },
      { who: 2, text: '辛苦。往后怕是要来客了——而且不会是来道贺的。' },
      { who: 10, text: '老夫去查查隘口。' },
    ], effects: [{ k: 'scene', id: 'm2' }],
  },
  m1_fail: {
    id: 'm1_fail', title: '仓中不足', lines: [
      { who: 13, text: '是下官算得太紧。存粮不足，今冬须缩减军费。' },
      { who: 2, text: '不是你的过错。有多少粮，便做多少事。' },
      { who: 10, text: '粮少，兵就得更精。老夫去把新兵再练一遍。' },
    ], effects: [{ k: 'scene', id: 'm2' }],
  },
  m2: {
    id: 'm2', title: '霜使入城', banner: '第二章 · 霜使',
    lines: [
      { who: N, text: '腊月，玄霜盟遣使入苍岚城。使者带来一封盟主亲笔，言辞客气，意思却只有一个：借道西岭，须纳粮三千石，作为“过路之资”。' },
      { who: 2, text: '诸位怎么看？' },
      { who: 11, text: '给他一石都是耻辱。北人的粮是粮，咱们的粮就不是粮了？' },
      { who: 13, text: '主公，若战，三千石远不够今冬军费；若和，三千石买一个冬天。下官只算账，不决断。' },
      { who: 10, text: '阙霜临不是烈昭野。他要的是路，不是血。可一旦低头，往后年年有此一问，老夫也知道。' },
    ],
    choices: [
      { id: 'refuse', label: '拒绝：苍岚不纳过路粮', hint: '玄霜盟将发兵来犯，需守住边城四个月。守住可得战功与士气；失守则损失惨重。', effects: [{ k: 'flag', name: 'm2', v: 1 }, { k: 'loyalty', gen: 11, v: 8 }, { k: 'loyalty', gen: 10, v: 3 }, { k: 'warparty', from: 0 }, { k: 'start', quest: 'm2a' }] },
      { id: 'pay', label: '纳粮：以三千石换一个冬天', hint: '损失 3000 粮，与玄霜停战两年。主战的牧野风可能因此离去。', effects: [{ k: 'flag', name: 'm2', v: 2 }, { k: 'food', v: -3000 }, { k: 'truce', faction: 0, months: 24 }, { k: 'leaveIf', gen: 11, below: 85, else: -20 }, { k: 'start', quest: 'm2b' }] },
    ],
  },
  m2a_done: {
    id: 'm2a_done', title: '霜退', lines: [
      { who: 10, text: '老夫守了一辈子隘口，今日才算明白：守得住，是因为有人肯与你一同守。' },
      { who: 11, text: '那帮北人退了。我就说，他们的刀未必比咱们的锋。' },
      { who: 2, text: '胜了一阵而已。玄霜盟不会忘记今日。' },
    ], effects: [{ k: 'scene', id: 'm3' }],
  },
  m2a_fail: {
    id: 'm2a_fail', title: '关隘失守', lines: [
      { who: 10, text: '是老夫之过。隘口丢了，该由老夫领罪。' },
      { who: 2, text: '胜败常事，祝公不必自责。可关山既失，便须另想办法了。' },
      { who: 13, text: '军费、粮道与民心，都要重新核一遍。' },
    ], effects: [{ k: 'scene', id: 'm3' }],
  },
  m2b_done: {
    id: 'm2b_done', title: '补亏', lines: [
      { who: 13, text: '商路通了，库里的亏空补上了。主公纳粮之事，外间如今只当是“从容”。' },
      { who: 2, text: '从容也好，隐忍也罢，只要苍岚还在，便不算输。' },
    ], effects: [{ k: 'scene', id: 'm3' }],
  },
  m2b_fail: {
    id: 'm2b_fail', title: '亏空难补', lines: [
      { who: 13, text: '商路迟迟未起色，亏空未补。下官失职。' },
      { who: 2, text: '先把眼前的事做好，再谈补亏。' },
    ], effects: [{ k: 'scene', id: 'm3' }],
  },
  m3: {
    id: 'm3', title: '栖云来信', banner: '第三章 · 遗令',
    lines: [
      { who: N, text: '开春，栖云观遣人送来一封信。信是写给窦映雪的，落款却是观主谷无咎。' },
      { who: 12, text: '师父说，天衡崩解那夜留下一道遗令，封在九曲城旧库。他不愿见它落入好战者手中，问苍岚愿不愿与他一同去看一看。' },
      { who: 13, text: '遗令若真，便是名分；若假，也可借它安内。只是九曲城不在我们手里。' },
      { who: 2, text: '诸位以为，是求，还是取？' },
    ],
    choices: [
      { id: 'peace', label: '修好：与九曲城之主缔约，共探旧库', hint: '与九曲城现任城主缔结停战（城中“人才与外交”页赠礼求和）。成功可得遗令抄本；若城已归我，立即完成。', effects: [{ k: 'flag', name: 'm3', v: 1 }, { k: 'start', quest: 'm3a' }] },
      { id: 'seize', label: '夺取：兵出九曲城，亲掌旧库', hint: '攻占九曲城，得天衡令原件；将与其原主结怨。', effects: [{ k: 'flag', name: 'm3', v: 2 }, { k: 'start', quest: 'm3b' }] },
    ],
  },
  m3_done: {
    id: 'm3_done', title: '旧库开启', lines: [
      { who: 12, text: '师父那边，我会亲自去信说明。他向来只回一个字——“如”，大约是“一切如常”之意。' },
      { who: 13, text: '拓文在此。内容很短，却比任何兵符都重。' },
    ], effects: [{ k: 'scene', id: 'm4' }],
  },
  m3_fail: {
    id: 'm3_fail', title: '错失旧库', lines: [
      { who: 13, text: '旧库之事，已让别人抢了先机。好在拓文传闻尚在，可设法抄录。' },
      { who: 10, text: '错过便错过了。接着往下走吧。' },
    ], effects: [{ k: 'scene', id: 'm4' }],
  },
  m4: {
    id: 'm4', title: '石碑拓文', banner: '第四章 · 石碑',
    lines: [
      { who: N, text: '旧库之中没有兵符，只有一块石碑的拓文。祝承烈借着灯火看了许久。' },
      { who: 10, text: '“凡统一九川者，当与民休息，三十年不征重税。”……只此一句。' },
      { who: 13, text: '此令若颁行天下，诸侯皆须守之；若秘而不宣，则只有持令者能借它之名行事。' },
      { who: 2, text: '颁行，则苍岚先自缚手脚；不宣，则这块石头只是一件兵器。诸位以为呢？' },
    ],
    choices: [
      { id: 'proclaim', label: '颁行遗令：先自守其约', hint: '耗金 2000，全国民忠 +10，祝承烈、阮清规更加忠心。须在期限内让所有城池民忠保持 75 以上。', effects: [{ k: 'flag', name: 'm4', v: 1 }, { k: 'gold', v: -2000 }, { k: 'cityLoyalty', v: 10 }, { k: 'loyalty', gen: 10, v: 12 }, { k: 'loyalty', gen: 13, v: 8 }, { k: 'start', quest: 'm4a' }] },
      { id: 'conceal', label: '秘而不宣：持令号召诸侯', hint: '得金 3000 与天衡令，但民忠 -8；祝承烈不认同此举，多半会离去。须扩张领土。', effects: [{ k: 'flag', name: 'm4', v: 2 }, { k: 'gold', v: 3000 }, { k: 'item', id: 27 }, { k: 'cityLoyalty', v: -8 }, { k: 'leaveIf', gen: 10, below: 96, else: -30 }, { k: 'start', quest: 'm4b' }] },
    ],
  },
  m4a_done: {
    id: 'm4a_done', title: '民心可用', lines: [
      { who: 10, text: '百姓肯在城头为我们点灯，比十座隘口都稳。' },
      { who: 2, text: '那么，是时候让更多的人也听到这句话了。' },
    ], effects: [{ k: 'start', quest: 'm5a' }],
  },
  m4a_fail: {
    id: 'm4a_fail', title: '政令不达', lines: [
      { who: 13, text: '遗令颁行已久，民忠却未升起来。是下官督办不力，各城仍有积弊。' },
      { who: 2, text: '继续做吧。路还在。' },
    ], effects: [{ k: 'start', quest: 'm5a' }],
  },
  m4b_done: {
    id: 'm4b_done', title: '威加诸侯', lines: [
      { who: 2, text: '诸侯见令而至，苍岚的旗，已不再只守着山谷。' },
      { who: 13, text: '主公，名分好用，只是记得它是借来的。' },
    ], effects: [{ k: 'start', quest: 'm5b' }],
  },
  m4b_fail: {
    id: 'm4b_fail', title: '号令不行', lines: [
      { who: 13, text: '遗令之名，终究压不住刀兵。诸侯并未响应。' },
      { who: 2, text: '那便凭自己的兵马说话。' },
    ], effects: [{ k: 'start', quest: 'm5b' }],
  },
  end_people: {
    id: 'end_people', title: '终章 · 与民休息', banner: '结局：与民休息',
    lines: [
      { who: N, text: '苍岚国的旗插上了九川半数城头。每到一城，岑远岚先做的第一件事，是开仓。' },
      { who: 2, text: '遗令说，三十年不征重税。我不敢保证三十年，但今日起，先从十年做起。' },
      { who: 10, text: '老夫守了半辈子隘口，今日才觉得，那些年没白站。' },
      { who: N, text: '史官后来写道：天衡之后，唯苍岚得其遗意。' },
    ],
    effects: [{ k: 'ending', id: 'people' }, { k: 'gold', v: 5000 }, { k: 'allLoyalty', v: 10 }],
  },
  end_power: {
    id: 'end_power', title: '终章 · 霸业', banner: '结局：霸业',
    lines: [
      { who: N, text: '苍岚的旗插上了九川半数以上的城头。无人再敢提起“过路粮”三个字。' },
      { who: 2, text: '我借遗令之名，成了天下的主人。只是夜里翻看拓文，总觉得那一句话，是写给我的。' },
      { who: 13, text: '主公，日后的账，由后人去算吧。' },
      { who: N, text: '史官后来写道：苍岚得其势，而失其意。' },
    ],
    effects: [{ k: 'ending', id: 'power' }, { k: 'gold', v: 8000 }, { k: 'item', id: 20 }],
  },
  end_fail: {
    id: 'end_fail', title: '终章 · 遗令成空', banner: '结局：遗令成空',
    lines: [
      { who: N, text: '期限已过，苍岚未能凭遗令成事。石碑的拓文被收入库中，渐渐落了灰。' },
      { who: 2, text: '事未竟，不等于路已绝。仓还满着，旗还立着。' },
      { who: 13, text: '下官去把账本重新誊一遍。' },
    ],
    effects: [{ k: 'ending', id: 'unfulfilled' }],
  },
  // —— 个人任务 ——
  p1_start: {
    id: 'p1_start', title: '请缨', banner: '个人任务 · 祝云岫《请缨》',
    lines: [
      { who: 14, text: '父亲，给我三百骑。一支就够，我去把北面那些探马，一个个钉死在草里。' },
      { who: 10, text: '……去吧。一季之内，让我在军报里读到你的名字。别让我读到你的鲁莽。' },
    ], effects: [],
  },
  p1_done: { id: 'p1_done', title: '军报', lines: [{ who: 10, text: '军报我读了三遍。写得……不错。' }, { who: 14, text: '父亲，您就不能说一句“好”么？' }, { who: 10, text: '……好。' }], effects: [] },
  p1_fail: { id: 'p1_fail', title: '折戟', lines: [{ who: 14, text: '是我急了。' }, { who: 10, text: '急，是少年人的本钱。只是别拿别人的命来押。' }], effects: [] },
  p2_start: {
    id: 'p2_start', title: '旧账', banner: '个人任务 · 牧野风《旧账》',
    lines: [
      { who: 11, text: '主公，岩骨部的人这些年一直说我是叛徒。我想拿他们一座城，当面问一问，到底谁欠谁。' },
      { who: 2, text: '你欠的不是他们，是你自己。去吧，但要活着回来。' },
    ], effects: [],
  },
  p2_done: { id: 'p2_done', title: '城头', lines: [{ who: 11, text: '站在他们的城头上，倒也没觉得多痛快。只是这笔账，我算是还了。' }, { who: 2, text: '还清了，便可以安心做苍岚的人。' }], effects: [] },
  p2_fail: { id: 'p2_fail', title: '未竟', lines: [{ who: 11, text: '这一次，没夺下来。下次吧。' }], effects: [] },
  p3_start: {
    id: 'p3_start', title: '映雪', banner: '个人任务 · 窦映雪《映雪》',
    lines: [
      { who: 12, text: '主公，我想守一座城。不是为了功劳，是想让师父知道，我学的东西，护得住人。' },
      { who: 2, text: '那你来选一座城，把城防修到足以让你睡得着觉的地步。' },
    ], effects: [],
  },
  p3_done: { id: 'p3_done', title: '师父的信', lines: [{ who: 12, text: '师父来信了。他说，城墙比他的阵图更靠得住。……他很少这样夸人。' }], effects: [] },
  p3_fail: { id: 'p3_fail', title: '城墙未成', lines: [{ who: 12, text: '时日太短。我会继续修，只是……不必再给我期限了。' }], effects: [] },
  p4_start: {
    id: 'p4_start', title: '粮道图', banner: '个人任务 · 阮清规《粮道图》',
    lines: [
      { who: 13, text: '主公，下官想编一部九川粮道图。要编准，先得让自己的三座城农事先立得住。' },
      { who: 2, text: '需要什么，直说。' },
      { who: 13, text: '时间，和肯听农书的人。' },
    ], effects: [],
  },
  p4_done: { id: 'p4_done', title: '图成', lines: [{ who: 13, text: '图已成。三城农事皆稳，此后再有人说苍岚只会守，下官便拿这图给他看。' }], effects: [] },
  p4_fail: { id: 'p4_fail', title: '图缺', lines: [{ who: 13, text: '农事未立，图只成半。下官惭愧。' }], effects: [] },
};

const mk = (q: Partial<QuestDef> & Pick<QuestDef, 'id' | 'layer' | 'title' | 'desc' | 'objectives' | 'days' | 'doneText' | 'failText'>): QuestDef => ({ faction: 2, onDone: [], onFail: [], ...q });

export const QUESTS: QuestDef[] = [
  mk({ id: 'm1', layer: 'main', title: '第一章 · 仓廪', desc: '阮清规核过账：须在期限内使全国粮储达到 26000 石，方能安稳过冬。可开发农业、削减军费，也可从别城调粮。', objectives: [{ t: 'food', v: 26000 }], days: 270,
    onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 13, v: 120 }, { k: 'scene', id: 'm1_done' }], onFail: [{ k: 'loyalty', gen: 13, v: -8 }, { k: 'cityLoyalty', v: -3 }, { k: 'scene', id: 'm1_fail' }], doneText: '仓满，过冬无忧。', failText: '存粮不足，军费被迫削减。' }),
  mk({ id: 'm2a', layer: 'main', title: '第二章 · 守关', desc: '玄霜盟拒绝之后发兵压向{city}。守住它——敌军退去，或熬过四个月，皆算成功。', objectives: [{ t: 'own', city: -1 }], holdCity: true, days: 120,
    onDone: [{ k: 'gold', v: 1200 }, { k: 'exp', gen: 11, v: 150 }, { k: 'exp', gen: 10, v: 100 }, { k: 'loyalty', gen: 11, v: 6 }, { k: 'scene', id: 'm2a_done' }], onFail: [{ k: 'loyalty', gen: 13, v: -6 }, { k: 'cityLoyalty', v: -4 }, { k: 'scene', id: 'm2a_fail' }], doneText: '边关保住，玄霜暂退。', failText: '关隘失守，士气受挫。' }),
  mk({ id: 'm2b', layer: 'main', title: '第二章 · 补亏', desc: '三千石出了仓。须在十个月内把苍岚城商业提到 640 以上，补上亏空，也让人看到苍岚并未退缩。', objectives: [{ t: 'stat', city: 8, key: 'commerce', v: 640 }], days: 300,
    onDone: [{ k: 'gold', v: 1000 }, { k: 'exp', gen: 13, v: 100 }, { k: 'scene', id: 'm2b_done' }], onFail: [{ k: 'loyalty', gen: 13, v: -8 }, { k: 'scene', id: 'm2b_fail' }], doneText: '亏空补平。', failText: '商路迟迟不起。' }),
  mk({ id: 'm3a', layer: 'main', city: 18, title: '第三章 · 修好', desc: '与九曲城之主缔约停战（在内政“人才与外交”页赠礼求和），共探旧库。若九曲城已归我，直接完成。', objectives: [{ t: 'truceWith', faction: -2 }], alt: [{ t: 'own', city: 18 }], days: 150,
    onStart: [], onDone: [{ k: 'item', id: 27 }, { k: 'loyalty', gen: 12, v: 8 }, { k: 'scene', id: 'm3_done' }], onFail: [{ k: 'scene', id: 'm3_fail' }], doneText: '缔约成功，得遗令抄本。', failText: '错过了时机。' }),
  mk({ id: 'm3b', layer: 'main', city: 18, title: '第三章 · 夺库', desc: '攻占九曲城，亲掌旧库，取得天衡令原件。注意：攻城之后其原主将与我结怨。', objectives: [{ t: 'own', city: 18 }], days: 360,
    onDone: [{ k: 'item', id: 27 }, { k: 'gold', v: 1500 }, { k: 'exp', gen: 11, v: 120 }, { k: 'scene', id: 'm3_done' }], onFail: [{ k: 'loyalty', gen: 10, v: -5 }, { k: 'scene', id: 'm3_fail' }], doneText: '旧库在手。', failText: '旧库被他人所得。' }),
  mk({ id: 'm4a', layer: 'main', title: '第四章 · 与民休息', desc: '遗令既已颁行，须自守其约：让所有己方城池的民忠达到 75 以上（可赏赐、减征、开发）。', objectives: [{ t: 'allLoyalty', v: 75 }], days: 270,
    onDone: [{ k: 'gold', v: 2000 }, { k: 'loyalty', gen: 10, v: 6 }, { k: 'scene', id: 'm4a_done' }], onFail: [{ k: 'loyalty', gen: 13, v: -5 }, { k: 'scene', id: 'm4a_fail' }], doneText: '民心归附。', failText: '政令未行。' }),
  mk({ id: 'm4b', layer: 'main', title: '第四章 · 威加诸侯', desc: '持令号召诸侯，须以实力为后盾：在期限内比当前多占两座城池。', objectives: [{ t: 'citiesGain', n: 2 }], days: 360,
    onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 11, v: 150 }, { k: 'scene', id: 'm4b_done' }], onFail: [{ k: 'loyalty', gen: 11, v: -5 }, { k: 'scene', id: 'm4b_fail' }], doneText: '声威大振。', failText: '号令不行。' }),
  mk({ id: 'm5a', layer: 'main', title: '终章 · 天下归心', desc: '以遗令为约、以仓廪为本：在三年之内占有至少 9 座城池，且所有城池民忠不低于 70。', objectives: [{ t: 'cities', n: 9 }, { t: 'allLoyalty', v: 70 }], days: 1080,
    onDone: [{ k: 'scene', id: 'end_people' }], onFail: [{ k: 'scene', id: 'end_fail' }], doneText: '天下归心。', failText: '遗令成空。' }),
  mk({ id: 'm5b', layer: 'main', title: '终章 · 称霸', desc: '凭借威势与兵锋：在三年之内占有至少 11 座城池。', objectives: [{ t: 'cities', n: 11 }], days: 1080,
    onDone: [{ k: 'scene', id: 'end_power' }], onFail: [{ k: 'scene', id: 'end_fail' }], doneText: '霸业已成。', failText: '遗令成空。' }),
  // —— 个人任务 ——
  mk({ id: 'p1', layer: 'personal', title: '祝云岫《请缨》', desc: '祝云岫想证明自己：在一年之内，亲自击破（累计击杀）700 名敌兵。', objectives: [{ t: 'kills', gen: 14, n: 700 }], days: 360, startAfterDays: 60, requires: 14,
    onStart: [{ k: 'scene', id: 'p1_start' }], onDone: [{ k: 'exp', gen: 14, v: 250 }, { k: 'loyalty', gen: 14, v: 10 }, { k: 'loyalty', gen: 10, v: 6 }, { k: 'scene', id: 'p1_done' }], onFail: [{ k: 'loyalty', gen: 14, v: -8 }, { k: 'scene', id: 'p1_fail' }], doneText: '军报上有了他的名字。', failText: '少年锐气受挫。' }),
  mk({ id: 'p2', layer: 'personal', title: '牧野风《旧账》', desc: '牧野风想夺取一座岩骨部的城池，了结与故乡的旧账。（自此刻起，从岩骨部手中夺城一座。）', objectives: [{ t: 'captured', from: 8, n: 1 }], days: 900, startAfterDays: 120, requires: 11, requiresFaction: 8,
    onStart: [{ k: 'scene', id: 'p2_start' }], onDone: [{ k: 'exp', gen: 11, v: 300 }, { k: 'loyalty', gen: 11, v: 15 }, { k: 'gold', v: 1500 }, { k: 'scene', id: 'p2_done' }], onFail: [{ k: 'loyalty', gen: 11, v: -6 }, { k: 'scene', id: 'p2_fail' }], doneText: '旧账已清。', failText: '未能了结。' }),
  mk({ id: 'p3', layer: 'personal', title: '窦映雪《映雪》', desc: '令窦映雪出任太守，并使她所守之城城防达到 520 以上（可修筑城防）。', objectives: [{ t: 'govStat', gen: 12, key: 'wall', v: 520 }], days: 300, startAfterDays: 180, requires: 12,
    onStart: [{ k: 'scene', id: 'p3_start' }], onDone: [{ k: 'exp', gen: 12, v: 220 }, { k: 'loyalty', gen: 12, v: 10 }, { k: 'truce', faction: 9, months: 6 }, { k: 'scene', id: 'p3_done' }], onFail: [{ k: 'loyalty', gen: 12, v: -5 }, { k: 'scene', id: 'p3_fail' }], doneText: '师父来信，赞她城墙牢固。', failText: '城防未成。' }),
  mk({ id: 'p4', layer: 'personal', title: '阮清规《粮道图》', desc: '阮清规要编九川粮道图，先须使至少三座己方城池的农业达到 480 以上。', objectives: [{ t: 'citiesStat', key: 'farm', v: 480, n: 3 }], days: 360, startAfterDays: 90, requires: 13,
    onStart: [{ k: 'scene', id: 'p4_start' }], onDone: [{ k: 'exp', gen: 13, v: 250 }, { k: 'loyalty', gen: 13, v: 10 }, { k: 'gold', v: 1000 }, { k: 'scene', id: 'p4_done' }], onFail: [{ k: 'loyalty', gen: 13, v: -5 }, { k: 'scene', id: 'p4_fail' }], doneText: '粮道图成。', failText: '农事未立。' }),
];
export const questDef = (id: string): QuestDef | undefined => QUESTS.find((q) => q.id === id);

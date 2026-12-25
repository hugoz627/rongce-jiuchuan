/** 素月宫 ·《借月》：不得持兵的宫门，如何护住涌来的人。重点在民心、招贤、守城与求和。 */
import { FactionStory, N, R, alive, begin, flag, go, mine, mkQuest, not, scene } from './types';

const q = mkQuest(3);
export const suyue: FactionStory = {
  faction: 3, name: '借月', theme: '宫规说不得持兵，门外却站着八千个等人保护的百姓', prologue: 'sy0',
  scenes: [
    scene('sy0', '序 · 宫门外', [
      [N, '月祭那夜，澜安城外的河滩上多了八千个外乡人。他们不喊也不闹，只是一家挨着一家坐下，望着宫里的灯。'],
      [57, '老身数过锅了。宫里能煮粥的锅一共四十一口，省着吃，够他们吃到下个月圆。'],
      [67, '下个月圆之后呢？'],
      [R, '之后，他们得有自己的锅。开门吧，先让孩子进来。'],
      [116, '宫主，门一开，就关不上了。'],
      [R, '本来就不是用来关的。'],
    ], { banner: '主线《借月》', effects: [{ k: 'pop', v: 8000 }, { k: 'food', v: -1500 }, { k: 'cityLoyalty', v: -6 }, begin('sy1')] }),
    scene('sy1_done', '四十二口锅', [
      [N, '下个月圆，河滩上搭起了一排土灶。流民里有个铁匠，打了一口新锅送进宫来，说是还粥钱。'],
      [57, '四十二口了。'],
      [R, '挂在宫门边上。往后谁来，先看见锅，再看见月亮。'],
    ], { effects: [go('sy2')] }),
    scene('sy1_fail', '粥与刀', [
      [N, '粥越来越稀。先来的人说后来的人抢了粮，后来的人说先来的人藏了米。河滩上第一次动了刀。'],
      [R, '不怪他们。人饿的时候，谁也看不见月亮。'],
    ], { effects: [go('sy2')] }),
    scene('sy2', '岳家的钥匙', [
      [N, '清仓时，{@67?谯素|管仓的人}在梁上找到一把旧钥匙。七年前，仓吏岳某收了墨渊府的银子，盗卖官粮，事败自尽。钥匙是第二把，说明当年还有同伙，而且这几个月又有人用过。'],
      [68, '……岳某是家父。宫主若要查，请从我查起。'],
      [R, '你那年二十一岁，抱着账册跪在我门前。若是要疑你，那天就疑了。'],
      [67, '同伙还在宫里。眼下有两条路：敲钟公审，或者当作不知道，看他把消息送给谁。'],
    ], {
      banner: '第二章 · 旧钥匙', alt: [{ when: [not(alive(6))], id: 'sy2_none' }],
      choices: [
        { id: 'trial', label: '敲钟公审，把账一页页念给百姓听', hint: '墨渊府诸将忠诚下降，岳承风归心。随后须招揽三位贤士，把空出来的位置补上。', effects: [flag('sy2', 1), { k: 'discord', f: 6, v: -8 }, { k: 'loyalty', gen: 68, v: 12 }, { k: 'cityLoyalty', v: 4 }, begin('sy2a')] },
        { id: 'bait', label: '不动声色，借他的手送一封假信', hint: '敌人会以为城中空虚而来袭。须守住被攻之城。', effects: [flag('sy2', 2), { k: 'reserve', v: 800 }, { k: 'loyalty', gen: 116, v: -6 }, begin('sy2b')] },
      ],
    }),
    scene('sy2_none', '没有主人的钥匙', [
      [N, '清仓时，{@67?谯素|管仓的人}在梁上找到一把旧钥匙，是当年墨渊府买通仓吏所用。如今墨渊府已经没了，收买人的和被收买的，都没处去问。'],
      [R, '熔了它，打成一把锁。仓里缺的不是钥匙，是看仓的人。'],
    ], { banner: '第二章 · 旧钥匙', effects: [flag('sy2', 1), begin('sy2a')] }),
    scene('sy2a_done', '新仓吏', [
      [68, '新来的三位都看过账了。他们问，为什么仓门上写着家父的名字。'],
      [R, '你怎么答？'],
      [68, '我说，是写给我自己看的。'],
      [N, '仓门上那行小字还在：岳某失守于此。其子守之。', { if: [mine(68)] }],
    ], { effects: [go('sy3')] }),
    scene('sy2a_fail', '空椅子', [
      [N, '公堂散了，三把椅子还空着。来应召的人不少，看一眼宫墙又走了：不得持兵的地方，保不住他们的家小。'],
      [R, '他们说得对。'],
    ], { effects: [go('sy3')] }),
    scene('sy2b_done', '假信', [
      [N, '敌军退走后，在河边丢下一匣信。每一封都写着“城中无备”，字迹是宫里管香火的老执事。'],
      [116, '他在宫里住了二十六年。'],
      [R, '送他出城，给足路上的粮。……往后香火我自己管。'],
    ], { effects: [go('sy3')] }),
    scene('sy2b_fail', '弄假成真', [
      [N, '假信写着城中空虚，敌人来时，城中果然空虚。'],
      [116, '老臣说过，骗人的话，说出去就收不回来。'],
      [R, '这一城是我丢的。记我的名字。'],
    ], { effects: [go('sy3')] }),
    scene('sy3', '宫规第一条', [
      [N, '宫规第一条刻在玉阶下，被踩得只剩半边：“奉月者不得持兵。”这几年，宫里的人每天从上面走过去，去点数新到的弓箭。'],
      [116, '规矩已经破了，不如光明正大地破。立一支月卫，有旗有号，百姓也安心。'],
      [57, '老身守了三十年宫规。规矩不是用来护着我们干净的，可也不是说扔就扔的。城墙不算兵，咱们还可以修墙。'],
      [R, '二位都没有错。所以才难。'],
    ], {
      banner: '第三章 · 破戒',
      choices: [
        { id: 'guard', label: '立月卫：由我第一个破戒', hint: '得预备兵 1500，童静姝失望。须练成一支大军，并建起二级兵营。', effects: [flag('sy3', 1), { k: 'reserve', v: 1500 }, { k: 'loyalty', gen: 57, v: -12 }, { k: 'loyalty', gen: 116, v: 12 }, begin('sy3a')] },
        { id: 'vow', label: '守戒：只修墙，不立军', hint: '民忠上升，纪承平忧心。须将三座城的城防修到 400。', effects: [flag('sy3', 2), { k: 'cityLoyalty', v: 6 }, { k: 'loyalty', gen: 57, v: 10 }, { k: 'loyalty', gen: 116, v: -8 }, begin('sy3b')] },
      ],
    }),
    scene('sy3a_done', '白衣白甲', [
      [N, '月卫第一次列阵，甲是白的，旗也是白的。有个孩子问母亲，这是出殡吗。'],
      [R, '……换成青色的边吧。'],
      [116, '宫主，他们站得很齐。'],
      [R, '我看见了。我只是在想，他们原先都是来喝粥的。'],
    ], { effects: [go('sy4')] }),
    scene('sy3a_fail', '半支军', [
      [116, '兵没有练成，规矩倒是破了。两头都没落着。'],
      [R, '那就从今天重新练。规矩已经破了，不必再破第二次。'],
    ], { effects: [go('sy4')] }),
    scene('sy3b_done', '墙里墙外', [
      [N, '三座城的墙都加高了一丈。砌墙的多半是流民，每人在自己砌的那块砖背面按了个手印，朝里，外人看不见。'],
      [57, '老身也按了一个。'],
    ], { effects: [go('sy4')] }),
    scene('sy3b_fail', '雨季', [
      [N, '夯土没有干透就遇上了雨季，新墙塌了两段。没有伤人，只是半夜那一声，全城都听见了。'],
      [R, '明早我去和泥。'],
    ], { effects: [go('sy4')] }),
    scene('sy4', '云海来信', [
      [113, '光有墙和人还不够，缺的是阵。九川懂得“以阵代兵”的，只有栖云观的谷观主。宫主少年时，不是跟他学过？'],
      [R, '学过两年。他说我什么都学得会，只有一样学不会，就是舍卒。'],
      [9, '素心，舍卒的阵我不教你。来谈一谈不舍的那种吧。', { ext: true, if: [alive(9), not(mine(9))] }],
      [N, '匣中还有一篇天衡末帝的《罪己祷文》，一直供在月神像后。末尾写道：“使民有墙而无粮，有兵而无家，朕之罪也。”'],
      [R, '原来早就有人写过了。只是写得太晚。'],
    ], { banner: '第四章 · 阵图', effects: [begin('sy4a')] }),
    scene('sy4_done', '不舍之阵', [
      [N, '阵图铺开，正中不是主将的位置，画的是一口锅。'],
      [113, '敌来则外圈合，粮与老幼在内，进退皆以锅为准。这是守人的阵，不是守城的阵。'],
      [R, '这就是我那年问他的问题。他想了二十年才答我。'],
    ], { effects: [go('sy5')] }),
    scene('sy4_fail', '缺角', [
      [113, '图只补全了七成，缺了东南一角。'],
      [R, '那一角我来站。'],
    ], { effects: [go('sy5')] }),
    scene('sy5', '月亮照着谁', [
      [N, '又到月祭。河滩上的人不再是八千，早已数不清了。灯从宫门一直点到河对岸，对岸是别家的地界。'],
      [67, '对岸的人也在看。他们问，什么时候轮到他们。'],
      [57, '走过去，就要打仗。不走过去，就只能替他们点着灯。'],
      [R, '我这一生，总在这两件事中间。今夜该选了。'],
    ], {
      banner: '第五章 · 月祭',
      choices: [
        { id: 'far', label: '走过去。月光到哪里，我们到哪里', hint: '得预备兵 2500、金 2500。终章：六年之内，占有至少 6 座城池，且较受命时再拓 3 城，民忠不低于 60。', effects: [flag('sy5', 1), { k: 'reserve', v: 2500 }, { k: 'gold', v: 2500 }, { k: 'loyalty', gen: 116, v: 8 }, begin('sy5a')] },
        { id: 'still', label: '点着灯。让他们知道有个不打仗的地方', hint: '栖云观、苍岚国先来入约，停战两年。终章：六年之内同时与三家停战，民忠不低于 66。', effects: [flag('sy5', 2), { k: 'truce', faction: 9, months: 24 }, { k: 'truce', faction: 2, months: 24 }, { k: 'cityLoyalty', v: 5 }, { k: 'loyalty', gen: 57, v: 8 }, begin('sy5b')] },
      ],
    }),
    scene('sy_end_a', '终章 · 月行千里', [
      [N, '最远的那座城开门时，城里的人先问的不是税，是锅。纪承平让人抬上来一口，锅底还沾着澜安城的灶灰。', { if: [mine(116)] }],
      [N, '最远的那座城开门时，城里的人先问的不是税，是锅。锅抬上来，锅底还沾着澜安城的灶灰。', { if: [not(mine(116))] }],
      [R, '把玉阶上那条宫规取下来吧。不是废了它，是磨平了，重新刻。'],
      [57, '刻什么？'],
      [R, '“奉月者，兵不离民。”'],
    ], { banner: '结局：月行千里', effects: [{ k: 'ending', id: 'sy_far' }, { k: 'pop', v: 8000 }, { k: 'reserve', v: 1500 }] }),
    scene('sy_end_b', '终章 · 月下无兵', [
      [N, '三家的使者同一天到了澜安城，在宫门口遇见，彼此都有些尴尬。童静姝给他们每人盛了一碗粥。', { if: [mine(57)] }],
      [N, '约书上写着：凡月祭前后三十日，诸家兵马不得过澜川。后来的人把这叫作“借月”，意思是向月亮借来的日子。'],
      [R, '借的总要还。能多借一年，就多一年。'],
    ], { banner: '结局：月下无兵', effects: [{ k: 'ending', id: 'sy_still' }, { k: 'food', v: 5000 }, { k: 'allLoyalty', v: 10 }] }),
    scene('sy_end_f', '终章 · 残月', [
      [N, '期限到的那夜没有月亮。河滩上的灯还是点了，只是少了一半，从远处看，像缺了一块。'],
      [R, '缺了，也还是月亮。明天照常煮粥。'],
    ], { banner: '结局：残月', effects: [{ k: 'ending', id: 'sy_lost' }] }),
    scene('syp1_s', '父亲的账', [
      [68, '家父盗走的粮，我算过，共四千三百石。我想在任上把它补回来，一石不少。请给我一座城。'],
      [R, '他欠的，不该你还。'],
      [68, '我知道。可我想还。'],
    ], { banner: '个人任务 · 岳承风《父亲的账》' }),
    scene('syp1_d', '四千三百石', [[68, '补齐了。我去家父坟前说了一声。没说别的，只报了个数。']]),
    scene('syp1_f', '欠条', [[68, '还差一千多石。请宫主把欠条再替我收一年。']]),
    scene('syp2_s', '药庐', [
      [67, '河滩上每天都有人病倒，光我一个人看不过来。我想开一间教人看病的学舍，不收束脩，只要肯洗手的人。'],
      [57, '丫头，你自己几天没洗脸了？'],
    ], { banner: '个人任务 · 谯素《药庐》' }),
    scene('syp2_d', '第一课', [[67, '第一课讲洗手，来了六十个人。第二课讲包扎，来了两百个。有一半是兵。']]),
    scene('syp2_f', '草棚', [[67, '学舍没盖成，先在草棚里讲。下雨就停课。']]),
    scene('syp3_s', '断弦', [
      [113, '我的琴断了一根弦，断了九年。当年与我同奏的人死在官仓门口，那天宫主还在同郡守对峙。我想带兵去打一仗，看看自己还恨不恨。'],
      [R, '若是还恨呢？'],
      [113, '那就再弹一阵子。'],
    ], { banner: '个人任务 · 湛清弦《断弦》' }),
    scene('syp3_d', '六弦', [[113, '接上了。音色比从前沉一些。我听着，倒是更像他的。']]),
    scene('syp3_f', '仍是五弦', [[113, '还没接上。五根弦也能弹，只是有些曲子得绕着走。']]),
  ],
  quests: [
    q({ id: 'sy1', layer: 'main', title: '第一章 · 河滩八千人', desc: '八千流民入境，粮少人多，人心浮动。八个月内使各城民忠都达到 64（内政“安民”）。', objectives: [{ t: 'allLoyalty', v: 64 }], days: 270,
      onDone: [{ k: 'food', v: 2500 }, { k: 'reserve', v: 600 }, { k: 'exp', gen: 57, v: 120 }, go('sy1_done')], onFail: [{ k: 'pop', v: -3000 }, { k: 'cityLoyalty', v: -2 }, go('sy1_fail')], doneText: '河滩上搭起了第四十二口锅。', failText: '粥稀了，河滩上动了刀。' }),
    q({ id: 'sy2a', layer: 'main', title: '第二章 · 补缺', desc: '宫中空出的位置，要由信得过的人来坐。一年内新招揽三位武将（搜寻、登用、招降皆可）。', objectives: [{ t: 'gensGain', n: 3 }], days: 390,
      onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 68, v: 150 }, go('sy2a_done')], onFail: [{ k: 'cityLoyalty', v: -3 }, go('sy2a_fail')], doneText: '仓门有了新的看守。', failText: '椅子还空着。' }),
    q({ id: 'sy2b', layer: 'main', title: '第二章 · 假信', desc: '{foe}信了“城中无备”的假信，引兵来袭{city}。守住它：敌军退去，或熬过四个月。', objectives: [{ t: 'own', city: -1 }], holdCity: true, days: 120, onStart: [{ k: 'warparty', from: -2 }],
      onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 116, v: 180 }, go('sy2b_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('sy2b_fail')], doneText: '假信引来了真的敌人，也引出了内应。', failText: '弄假成真，城丢了。' }),
    q({ id: 'sy3a', layer: 'main', title: '第三章 · 月卫', desc: '十四个月内，使全军兵力（含预备兵）较受命时增加 2500，并建成一座二级兵营。', objectives: [{ t: 'troops', v: 2500, gain: true }, { t: 'fac', kind: 'barracks', lv: 2, n: 1 }], days: 420,
      onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 116, v: 180 }, { k: 'reserve', v: 1200 }, go('sy3a_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('sy3a_fail')], doneText: '月卫成军。', failText: '兵没有练成，规矩倒是破了。' }),
    q({ id: 'sy3b', layer: 'main', title: '第三章 · 筑墙', desc: '一年内使三座城的城防达到 400。', objectives: [{ t: 'citiesStat', key: 'wall', v: 400, n: 3 }], days: 390,
      onDone: [{ k: 'cityLoyalty', v: 5 }, { k: 'exp', gen: 57, v: 150 }, go('sy3b_done')], onFail: [{ k: 'cityLoyalty', v: -3 }, go('sy3b_fail')], doneText: '每块砖背后都有一个手印。', failText: '新墙塌在雨里。' }),
    q({ id: 'sy4a', layer: 'main', title: '第四章 · 云海借图', desc: '与栖云观缔结停战，请谷无咎共绘阵图；若能请他入幕，也算如愿。', redirect: [{ when: [not(alive(9))], quest: 'sy4b' }], objectives: [{ t: 'truceWith', faction: 9 }], alt: [{ t: 'recruited', gen: 9 }, { t: 'fac', kind: 'academy', lv: 3, n: 1 }], days: 300,
      onDone: [{ k: 'exp', gen: 113, v: 250 }, { k: 'cityLoyalty', v: 4 }, go('sy4_done')], onFail: [go('sy4_fail')], doneText: '不舍之阵绘成。', failText: '阵图缺了一角。' }),
    q({ id: 'sy4b', layer: 'main', title: '第四章 · 残图', desc: '栖云观已不在九川诸侯之列，只留下半卷残图。建成一座二级书院，请人把它补全；或寻得谷无咎本人。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], alt: [{ t: 'recruited', gen: 9 }], days: 390,
      onDone: [{ k: 'exp', gen: 113, v: 250 }, { k: 'cityLoyalty', v: 4 }, go('sy4_done')], onFail: [go('sy4_fail')], doneText: '残图补全。', failText: '阵图缺了一角。' }),
    q({ id: 'sy5a', layer: 'main', title: '终章 · 月行千里', desc: '六年之内，占有至少 6 座城池，且较受命时再拓 3 城，且各城民忠不低于 60。', objectives: [{ t: 'cities', n: 6, plus: 3 }, { t: 'allLoyalty', v: 60 }], days: 2160, onDone: [go('sy_end_a')], onFail: [go('sy_end_f')], doneText: '月光走到了河对岸。', failText: '月缺了一块。' }),
    q({ id: 'sy5b', layer: 'main', title: '终章 · 借月', desc: '六年之内，同时与三家势力停战，且各城民忠不低于 66（最早于受命一年半后结算，届时须全部具备）。若天下势力已不足，占有 12 城亦可。', objectives: [{ t: 'truces', n: 3 }, { t: 'allLoyalty', v: 66 }], alt: [{ t: 'cities', n: 12 }], minDays: 540, days: 2160, onDone: [go('sy_end_b')], onFail: [go('sy_end_f')], doneText: '借来了月下的日子。', failText: '月缺了一块。' }),
    q({ id: 'syp1', layer: 'personal', title: '岳承风《父亲的账》', desc: '全国粮储较受命时增加 4300 石，补上当年被盗的官粮。', objectives: [{ t: 'food', v: 4300, gain: true }], days: 390, startAfterDays: 90, requires: 68,
      onStart: [go('syp1_s')], onDone: [{ k: 'exp', gen: 68, v: 240 }, { k: 'loyalty', gen: 68, v: 12 }, go('syp1_d')], onFail: [{ k: 'loyalty', gen: 68, v: -4 }, go('syp1_f')], doneText: '四千三百石，一石不少。', failText: '欠条再收一年。' }),
    q({ id: 'syp2', layer: 'personal', title: '谯素《药庐》', desc: '建成一座二级书院，供谯素开课授医。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], days: 420, startAfterDays: 180, requires: 67,
      onStart: [go('syp2_s')], onDone: [{ k: 'exp', gen: 67, v: 220 }, { k: 'loyalty', gen: 67, v: 10 }, { k: 'pop', v: 3000 }, go('syp2_d')], onFail: [{ k: 'loyalty', gen: 67, v: -4 }, go('syp2_f')], doneText: '第一课讲洗手。', failText: '先在草棚里讲。' }),
    q({ id: 'syp3', layer: 'personal', title: '湛清弦《断弦》', desc: '湛清弦亲自击破 450 名敌兵。', objectives: [{ t: 'kills', gen: 113, n: 450 }], days: 480, startAfterDays: 270, requires: 113,
      onStart: [go('syp3_s')], onDone: [{ k: 'exp', gen: 113, v: 260 }, { k: 'loyalty', gen: 113, v: 10 }, go('syp3_d')], onFail: [go('syp3_f')], doneText: '断弦重续。', failText: '五根弦也能弹。' }),
  ],
  endings: [{ id: 'sy_far', faction: 3, code: 1, name: '月行千里' }, { id: 'sy_still', faction: 3, code: 2, name: '月下无兵' }, { id: 'sy_lost', faction: 3, code: 3, name: '残月' }],
};

/** 金曜商会 ·《借契》：以钱为兵。重点在商业、雇佣、赎城，和“欠债的人都死了，债还算不算”。 */
import { FactionStory, N, R, begin, flag, go, mine, mkQuest, not, scene } from './types';

const q = mkQuest(4);
export const jinyao: FactionStory = {
  faction: 4, name: '借契', theme: '一箱前朝的借据，一支按月领钱的军队：什么能买，什么不能', prologue: 'jy0',
  scenes: [
    scene('jy0', '序 · 开秤', [
      [N, '金曜城每年开市，第一秤由会首亲自称。今年秤盘上放的是一把锈刀，秤砣拨了半天，才拨到平。'],
      [R, '三斤二两。去年一把刀换一石米，今年换三石。诸位，刀涨价了，说明世道更坏了。'],
      [50, '世道坏，货走不动。东路三支商队，上个月只回来了一支半。'],
      [90, '半支是我带回来的。另外半支……货没了，人都在。'],
      [R, '人在就是赚。先把市开起来，有了钱，路才修得动。'],
    ], { banner: '主线《借契》', effects: [begin('jy1')] }),
    scene('jy1_done', '满街灯火', [
      [N, '开市第三十日，金曜城的灯点到了四更。有人在街心唱账，唱一句，底下应一句，像在唱戏。'],
      [50, '进出两清，余数比去年多三成。会首，库房墙后头还敲出一只铁箱，不是我们的。'],
    ], { effects: [go('jy2')] }),
    scene('jy1_fail', '冷市', [
      [N, '市开了一个月，卖得最好的是棺材。'],
      [50, '亏了。不多，亏得起。只是库房墙后头敲出一只铁箱，不是我们的。'],
    ], { effects: [go('jy2')] }),
    scene('jy2', '铁箱', [
      [N, '箱里是天衡朝的借契，四百一十七张。末帝修河，向商人借钱，写明“河成之日，加三奉还”。河没有修成，朝廷先没了。'],
      [50, '按契，欠债的是朝廷。可如今占着朝廷州县的是各家诸侯，谁拿了地，谁就该认债。这话打起官司来，站得住。'],
      [31, '打什么官司？欠钱的在城里，咱们有刀。'],
      [N, '箱底还压着一本私账，记着“墨字号”的粮：买价低得离谱。当年没有人问过粮从哪里来。后来才知道，是素月宫的官粮。'],
      [R, '……原来我们也是欠债的。'],
    ], {
      banner: '第二章 · 四百一十七张',
      choices: [
        { id: 'claim', label: '讨债：一张一张，找诸侯兑现', hint: '立得金 5000，诸侯侧目（已有停战作废）。须在一年内把债款滚成 9000 金的本钱。', effects: [flag('jy2', 1), { k: 'gold', v: 5000 }, { k: 'breakTruce', faction: 3 }, { k: 'breakTruce', faction: 6 }, { k: 'loyalty', gen: 31, v: 8 }, { k: 'loyalty', gen: 90, v: -6 }, begin('jy2a')] },
        { id: 'burn', label: '焚契：当街烧掉，再把粮钱还给素月宫', hint: '损金 1500，民忠大涨，与素月宫停战两年（若其尚在）。须与两家同时停战，让商路重开。', effects: [flag('jy2', 2), { k: 'gold', v: -1500 }, { k: 'cityLoyalty', v: 10 }, { k: 'truce', faction: 3, months: 24 }, { k: 'loyalty', gen: 50, v: -5 }, { k: 'loyalty', gen: 90, v: 10 }, begin('jy2b')] },
      ],
    }),
    scene('jy2a_done', '加三', [
      [50, '收回来六成。剩下的四成，有的跑了，有的死了，有的……把契纸吃了。'],
      [R, '吃了？'],
      [50, '当着我的面，一口一口吃的。那张是三十两。'],
      [R, '那三十两，记在我的名下。'],
    ], { effects: [go('jy3')] }),
    scene('jy2a_fail', '烂账', [
      [N, '讨债的人派出去一百二十个，回来的带的多是伤，不是钱。'],
      [R, '早知道是烂账，还是忍不住要翻。做买卖的毛病。'],
    ], { effects: [go('jy3')] }),
    scene('jy2b_done', '灰烬生意', [
      [N, '借契烧了整整一夜。第二天，城门外来了三拨客商，说是听见风声：敢烧自己钱的人，不会坑别人的钱。'],
      [50, '老夫算了一辈子账，没算过这一笔。'],
      [R, '这笔叫信用。记在最前头。'],
    ], { effects: [go('jy3')] }),
    scene('jy2b_fail', '风声', [
      [N, '契烧了，约没谈成。街上有人说会首是老糊涂了，也有人在夜里把门口的灯多点了一个时辰。'],
      [R, '有一盏多点的灯，就不算白烧。'],
    ], { effects: [go('jy3')] }),
    scene('jy3', '涨价', [
      [N, '商会没有自己的兵。九川最贵的雇军{@20?由钮长戈带着，|}按月领饷，从无拖欠。这个月，{@20?他自己|领头的几个老兵}走进了账房。'],
      [20, '弟兄们要涨饷，涨四成。不是我贪。上个月死了十九个，抚恤是我自己掏的。'],
      [50, '契上写明了，死伤自负。'],
      [20, '是写明了。写的时候，他们都不识字。'],
      [N, '领饷的弟兄推了人来，要涨四成。契上写明死伤自负，可写契的时候，他们都不识字。', { if: [not(mine(20))] }],
      [R, '涨钱是一个法子。还有一个法子，是不再有“雇”字。'],
    ], {
      banner: '第三章 · 雇军',
      choices: [
        { id: 'pay', label: '涨。再多招三千，九川最好的刀都归我', hint: '付金 3000，得预备兵 3000。须把全军再扩 3000，坐稳“金甲军”的名头。', effects: [flag('jy3', 1), { k: 'gold', v: -3000 }, { k: 'reserve', v: 3000 }, { k: 'loyalty', gen: 20, v: 6 }, begin('jy3a')] },
        { id: 'rule', label: '立规：入册为兵，死有抚恤，伤有田', hint: '钮长戈心服。须在两座城建起二级兵营，把雇军变成自己的军。', effects: [flag('jy3', 2), { k: 'gold', v: -1500 }, { k: 'loyalty', gen: 20, v: 16 }, { k: 'loyalty', gen: 50, v: -4 }, { k: 'allLoyalty', v: 3 }, begin('jy3b')] },
      ],
    }),
    scene('jy3a_done', '金甲', [
      [N, '金甲军过街，甲片相碰，声音清脆，像有人在数钱。'],
      [31, '这才叫排场！'],
      [111, '弓手不穿那个。亮，招箭。'],
    ], { effects: [begin('jy4')] }),
    scene('jy3a_fail', '空额', [
      [50, '点过名了，册上的人比站着的人多八百。'],
      [R, '谁领了那八百份的饷？……算了，先别查。查出来，还得再少几个。'],
    ], { effects: [begin('jy4')] }),
    scene('jy3b_done', '入册', [
      [20, '弟兄们排队按手印，有人问，册上能不能写老家在哪。我说能。写了半天，多半的人，老家已经没了。'],
      [R, '那就写金曜城。'],
    ], { effects: [begin('jy4')] }),
    scene('jy3b_fail', '纸上之规', [
      [20, '规矩是好规矩，营房没盖起来，弟兄们还睡在货栈里。我跟他们说，再等等。'],
      [R, '该我去跟他们说。'],
    ], { effects: [begin('jy4')] }),
    scene('jy4_s', '断路', [
      [90, '东西商路断在{city}。{foe}在城门口立了牌子：过一车，抽半车。'],
      [31, '打下来，牌子就没了。'],
      [50, '或者买下来。守将也是人，城主也缺钱。老夫粗算，八千金，他肯连城带牌子一起卖。'],
      [R, '买城。天衡朝三百年，没人干过。备钱，也备刀，哪个先齐用哪个。'],
    ], { banner: '第四章 · 断路' }),
    scene('jy4_done', '过门不税', [
      [N, '城门口的牌子拆了，换上一块新的，只有四个字：“过门不税”。当天夜里，三里长的车队从门里走过去，走到天亮。'],
      [90, '我数了，一百六十一车。丢的那半支商队的货，也混在里头。他们没敢认，我也没说。'],
    ], { effects: [go('jy5')] }),
    scene('jy4_fail', '绕路', [
      [90, '只能绕路。多走十一天，一趟的利都喂了骡子。'],
      [R, '骡子也得吃饭。我是牵着七头骡子起家的，不亏它们。'],
    ], { effects: [go('jy5')] }),
    scene('jy5', '最后一秤', [
      [N, '又是开市。秤盘上放什么，满城都在猜。庾家的老秤传了三代，据说能称出一个人值多少。'],
      [50, '钱、粮、兵、城，都有了。会首要的到底是什么？'],
      [20, '做生意，总得有个收手的时候。'],
      [R, '放上来。左边放印，右边放秤砣。我看看哪个沉。'],
    ], {
      banner: '第五章 · 收秤',
      choices: [
        { id: 'trade', label: '秤砣沉。以商为国，让路比城更值钱', hint: '终章：六年之内使三座城商业达到 520，并与两家停战。', effects: [flag('jy5', 1), { k: 'gold', v: 2000 }, { k: 'loyalty', gen: 90, v: 8 }, begin('jy5a')] },
        { id: 'crown', label: '印沉。买得下一座城，就买得下九川', hint: '终章：六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', effects: [flag('jy5', 2), { k: 'reserve', v: 2000 }, { k: 'loyalty', gen: 31, v: 10 }, begin('jy5b')] },
      ],
    }),
    scene('jy_end_a', '终章 · 以商为国', [
      [N, '那一年，九川五处关口撤了税卡，车辙连着车辙。有人量过，从霜川到碧川，夜里走路不必打火把，沿途的客栈一家望得见一家。'],
      [50, '今年的账，老夫算到一半，睡着了。'],
      [R, '能睡着，就是好账。'],
      [N, '老秤挂在城门上，谁都可以来称。称得最多的不是金子，是新生的孩子。'],
    ], { banner: '结局：以商为国', effects: [{ k: 'ending', id: 'jy_trade' }, { k: 'gold', v: 12000 }] }),
    scene('jy_end_b', '终章 · 金甲之国', [
      [N, '最后一座城签的是买卖契，盖的是国印。写契的人写到“卖主”二字停了一下，不知该写城主，还是写百姓。'],
      [20, '弟兄们问，往后还发饷吗。'],
      [R, '发。只是从今往后，发饷的叫朝廷了。'],
      [N, '有人在夜里往铁箱里放了一张新的借契，借方是金曜，贷方空着。'],
    ], { banner: '结局：金甲之国', effects: [{ k: 'ending', id: 'jy_crown' }, { k: 'gold', v: 5000 }, { k: 'reserve', v: 2500 }] }),
    scene('jy_end_f', '终章 · 歇业', [
      [N, '期限到了，生意没有做成。会首亲手上了门板，上到最后一块，停下来，从缝里往外看了看。'],
      [R, '留着缝。有人敲门，还做。'],
    ], { banner: '结局：歇业', effects: [{ k: 'ending', id: 'jy_lost' }] }),
    scene('jyp1_s', '十九个名字', [
      [20, '上个月死的十九个，我得给他们挣一份够养家的钱。给我硬仗，抽成我一文不要。'],
      [R, '抽成照给。你拿去怎么花，我不问。'],
    ], { banner: '个人任务 · 钮长戈《十九个名字》' }),
    scene('jyp1_d', '送到了', [[20, '十八家送到了。第十九家没人了，我把钱埋在他家枣树底下。']]),
    scene('jyp1_f', '欠着', [[20, '还差六家。弟兄们凑了点，我没收。这钱得我挣。']]),
    scene('jyp2_s', '墨字号', [
      [50, '那本“墨字号”的私账，是老夫当年亲手记的。买价太低，我起过疑，没有问。如今想请个能查账的人来，把这几十年的账重新翻一遍。'],
      [R, '查出来的若是我呢？'],
      [50, '那就更该查了。'],
    ], { banner: '个人任务 · 言思齐《墨字号》' }),
    scene('jyp2_d', '重账', [[50, '翻完了。错账四十三处，有六处是老夫的。已用红笔改过，旧字没有涂掉。']]),
    scene('jyp2_f', '合上', [[50, '账还没翻完。老夫眼睛花了，怕看错，更怕看对。']]),
    scene('jyp3_s', '半支商队', [
      [90, '上回丢的半支商队，折在路上的匪窝里。我想学点带兵的真本事，下回一车都不丢。'],
      [111, '先学会别回头。你一回头，后头的车全停了。'],
    ], { banner: '个人任务 · 云驰《半支商队》' }),
    scene('jyp3_d', '整支', [[90, '六十车出去，六十车回来。我一次头都没回。……回了一次，就一次。']]),
    scene('jyp3_f', '还是半支', [[90, '还得练。骡子倒是都认得我了。']]),
  ],
  quests: [
    q({ id: 'jy1', layer: 'main', title: '第一章 · 开市', desc: '八个月内，使全国商业总和较受命时增加 260。', objectives: [{ t: 'sum', key: 'commerce', v: 260, gain: true }], days: 270,
      onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 50, v: 120 }, go('jy1_done')], onFail: [{ k: 'gold', v: -800 }, go('jy1_fail')], doneText: '灯点到了四更。', failText: '市面冷清。' }),
    q({ id: 'jy2a', layer: 'main', title: '第二章 · 讨债', desc: '一年内，使金库较受命时再增加 5000 金。', objectives: [{ t: 'gold', v: 5000, gain: true }], days: 390,
      onDone: [{ k: 'exp', gen: 50, v: 150 }, { k: 'reserve', v: 1000 }, go('jy2a_done')], onFail: [{ k: 'cityLoyalty', v: -4 }, go('jy2a_fail')], doneText: '债收回了六成。', failText: '烂账终究是烂账。' }),
    q({ id: 'jy2b', layer: 'main', title: '第二章 · 重信', desc: '十个月内同时与两家势力停战，让商队走得通。', objectives: [{ t: 'truces', n: 2 }], alt: [{ t: 'gold', v: 9000, gain: true }], days: 330,
      onDone: [{ k: 'gold', v: 3500 }, { k: 'exp', gen: 90, v: 150 }, go('jy2b_done')], onFail: [go('jy2b_fail')], doneText: '敢烧自己钱的人，不会坑别人的钱。', failText: '约没谈成。' }),
    q({ id: 'jy3a', layer: 'main', title: '第三章 · 金甲军', desc: '一年内，使全军兵力（含预备兵）较受命时增加 3000。', objectives: [{ t: 'troops', v: 3000, gain: true }], days: 390,
      onDone: [{ k: 'exp', gen: 20, v: 180 }, { k: 'gold', v: 1500 }, go('jy3a_done')], onFail: [{ k: 'loyalty', gen: 20, v: -8 }, go('jy3a_fail')], doneText: '甲声如数钱。', failText: '册上的人比站着的人多。' }),
    q({ id: 'jy3b', layer: 'main', title: '第三章 · 入册', desc: '十四个月内，在两座城建成二级兵营。', objectives: [{ t: 'fac', kind: 'barracks', lv: 2, n: 2 }], days: 420,
      onDone: [{ k: 'exp', gen: 20, v: 220 }, { k: 'reserve', v: 1200 }, { k: 'allLoyalty', v: 4 }, go('jy3b_done')], onFail: [{ k: 'loyalty', gen: 20, v: -5 }, go('jy3b_fail')], doneText: '雇军入了册。', failText: '营房没有盖起来。' }),
    q({ id: 'jy4', layer: 'main', title: '第四章 · 赎城', desc: '商路断在{city}（{foe}）。十四个月内攒足 12000 金，即以 8000 金向城主赎买此城；也可以直接攻取它。', target: { mode: 'enemy', prefer: [12, 11, 28, 19, 21] }, objectives: [{ t: 'gold', v: 12000 }], alt: [{ t: 'own', city: -1 }], days: 420, onStart: [go('jy4_s')],
      onDone: [{ k: 'buyCity', price: 8000 }, { k: 'exp', gen: 50, v: 180 }, { k: 'exp', gen: 90, v: 120 }, go('jy4_done')], onFail: [{ k: 'gold', v: -1500 }, go('jy4_fail')], doneText: '城门换上了“过门不税”的牌子。', failText: '商队只好绕路。' }),
    q({ id: 'jy5a', layer: 'main', title: '终章 · 以商为国', desc: '六年之内，使三座城的商业达到 520，且同时与两家停战（最早于受命一年半后结算，届时须全部具备）。若天下势力已不足，金库满 40000 亦可。', objectives: [{ t: 'citiesStat', key: 'commerce', v: 520, n: 3 }, { t: 'truces', n: 2 }], alt: [{ t: 'gold', v: 40000 }], minDays: 540, days: 2160, onDone: [go('jy_end_a')], onFail: [go('jy_end_f')], doneText: '车辙连着车辙。', failText: '上了门板。' }),
    q({ id: 'jy5b', layer: 'main', title: '终章 · 金甲之国', desc: '六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', objectives: [{ t: 'cities', n: 7, plus: 3 }], days: 2160, onDone: [go('jy_end_b')], onFail: [go('jy_end_f')], doneText: '买卖契上盖了国印。', failText: '上了门板。' }),
    q({ id: 'jyp1', layer: 'personal', title: '钮长戈《十九个名字》', desc: '钮长戈亲自击破 700 名敌兵。', objectives: [{ t: 'kills', gen: 20, n: 700 }], days: 420, startAfterDays: 90, requires: 20,
      onStart: [go('jyp1_s')], onDone: [{ k: 'exp', gen: 20, v: 260 }, { k: 'loyalty', gen: 20, v: 12 }, { k: 'gold', v: -500 }, go('jyp1_d')], onFail: [{ k: 'loyalty', gen: 20, v: -6 }, go('jyp1_f')], doneText: '钱送到了十八家。', failText: '还差六家。' }),
    q({ id: 'jyp2', layer: 'personal', title: '言思齐《墨字号》', desc: '建成一座二级书院，或请阮清规入幕，把旧账重新翻一遍。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], alt: [{ t: 'recruited', gen: 13 }], days: 480, startAfterDays: 210, requires: 50,
      onStart: [go('jyp2_s')], onDone: [{ k: 'exp', gen: 50, v: 240 }, { k: 'loyalty', gen: 50, v: 10 }, { k: 'gold', v: 1000 }, go('jyp2_d')], onFail: [go('jyp2_f')], doneText: '错账四十三处，都用红笔改过。', failText: '账没有翻完。' }),
    q({ id: 'jyp3', layer: 'personal', title: '云驰《半支商队》', desc: '使云驰升到 9 级（练兵、出战均可得经验）。', objectives: [{ t: 'level', gen: 90, v: 9 }], days: 540, startAfterDays: 150, requires: 90,
      onStart: [go('jyp3_s')], onDone: [{ k: 'exp', gen: 90, v: 200 }, { k: 'loyalty', gen: 90, v: 10 }, { k: 'gold', v: 1500 }, go('jyp3_d')], onFail: [go('jyp3_f')], doneText: '六十车出去，六十车回来。', failText: '还得练。' }),
  ],
  endings: [{ id: 'jy_trade', faction: 4, code: 1, name: '以商为国' }, { id: 'jy_crown', faction: 4, code: 2, name: '金甲之国' }, { id: 'jy_lost', faction: 4, code: 3, name: '歇业' }],
};

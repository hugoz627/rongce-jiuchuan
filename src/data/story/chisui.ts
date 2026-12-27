/** 赤燧部 ·《薪尽》：以战养战的部族。重点在速战、粮荒、火砂与“烧还是留”。 */
import { FactionStory, N, R, alive, begin, flag, go, mkQuest, not, scene } from './types';

const q = mkQuest(1);
export const chisui: FactionStory = {
  faction: 1, name: '薪尽', theme: '刀比粮仓快的部族，要学会问一句：烧完之后吃什么', prologue: 'cs0',
  scenes: [
    scene('cs0', '序 · 祭火', [
      [N, '火山口的祭火烧了十七代，今年第一次矮了半尺。守火人不肯说是什么兆头，只说柴不好。'],
      [80, '不是柴不好，是没有柴。粮也一样。库里的数我报过两回，没人听。'],
      [R, '粮在别人仓里，不在账上。'],
      [24, '祭火矮，是祖宗嫌我们刀钝了。往年这时候，第一座城已经烧完了。'],
      [N, '按旧例，祭火矮了，各寨子弟都要回来添一把柴。南炽的铁匠、烽陵的守台卒、赤岭的驯鹰人，天亮前陆续到了帐外。'],
      [N, '同来的还有金曜商会的人，说想买火砂，先送上一年和约作定金。', { if: [alive(4)] }],
      [N, '帐外送来一封短信，封口是霞照国的绛红蜡。宓红绡写道：当年合兵平乱的情分还在，三年之内，两家互不相犯。', { if: [alive(7)] }],
      [N, '焚风关外，岩骨部的人留下半扇盐羊，刀口朝里，插在羊背上。那是山里的老规矩：两年之内，不走这条道。', { if: [alive(8)] }],
      [R, '那就先取一座城。取回来，再问祖宗满不满意。'],
    ], { banner: '主线《薪尽》', effects: [{ k: 'reserve', v: 2000 }, { k: 'food', v: 3000 }, { k: 'truce', faction: 7, months: 36 }, { k: 'truce', faction: 4, months: 12 }, { k: 'truce', faction: 8, months: 24 }, { k: 'join', gen: 21 }, { k: 'join', gen: 22 }, { k: 'join', gen: 84 }, { k: 'join', gen: 93 }, begin('cs1')] }),
    scene('cs1_done', '城头余烟', [
      [N, '新城的粮仓完好无损。赤燧的兵站在仓门口，火把举着，都在等一句话。'],
      [103, '舅舅，烧不烧？'],
    ], { effects: [go('cs2')] }),
    scene('cs1_fail', '空手而归', [
      [N, '城没有拿下来。回程路上，有人把火把扔进了自家的麦田，说不能便宜了追兵。'],
      [80, '那是我们自己的麦子。'],
      [R, '……我知道。'],
    ], { effects: [go('cs2')] }),
    scene('cs2', '仓门', [
      [24, '焚仓立威，是老规矩。敌人知道守城也留不住粮，下一座城就会自己开门。'],
      [80, '老规矩是一百年前的。那时候我们只有八百人，八百人吃得了多少？如今是八万张嘴。'],
      [27, '老夫打了三十年仗，烧过十一座仓。告诉主公一句实话：没有一座城是因为怕烧仓才开门的。'],
      [R, '烧了，祖宗高兴；留下，活人吃饭。你们倒是会给我出题。'],
    ], {
      banner: '第二章 · 仓门',
      choices: [
        { id: 'burn', label: '焚仓：让九川都看见这把火', hint: '损粮 3000，邻国诸将胆寒（忠诚下降），全军士气大振。随后须趁势连取两城。', effects: [flag('cs2', 1), { k: 'food', v: -3000 }, { k: 'allLoyalty', v: 6 }, { k: 'loyalty', gen: 80, v: -20 }, { k: 'discord', f: 8, v: -6 }, { k: 'discord', f: 4, v: -6 }, { k: 'discord', f: 6, v: -6 }, begin('cs2a')] },
        { id: 'keep', label: '留仓：火把灭了，开门放粮', hint: '得粮 3000、民忠上升，守火人巫峻大为不满。随后须把灰地重新种起来。', effects: [flag('cs2', 2), { k: 'food', v: 3000 }, { k: 'cityLoyalty', v: 6 }, { k: 'leaveIf', gen: 24, below: 72, else: -15 }, { k: 'loyalty', gen: 80, v: 12 }, begin('cs2b')] },
      ],
    }),
    scene('cs2a_done', '两面旗', [
      [N, '第二座城的守军果然开了门。城里却没有人：百姓在三天前就把能带走的都带走了，带不走的自己烧了。'],
      [103, '他们学得倒快。'],
      [80, '是我们教的。'],
    ], { effects: [go('cs3')] }),
    scene('cs2a_fail', '火过之处', [
      [27, '烧过的地方，连探马都找不到水喝。再往前，马先倒。'],
      [R, '停下。回头看看我们还剩什么。'],
    ], { effects: [go('cs3')] }),
    scene('cs2b_done', '灰里的麦', [
      [N, '火山灰里种出来的麦子，穗子比别处短，颗粒却硬。煮熟了有一股淡淡的硫磺味，小孩子都说好吃。'],
      [80, '明年会更好。灰地要养三年。'],
      [R, '三年。……我十五岁背着祖父的骨灰走了三天，都觉得长。'],
    ], { effects: [go('cs3')] }),
    scene('cs2b_fail', '荒灰', [
      [N, '种子撒下去，发芽的不到三成。有人说，灰是用来埋人的，不是用来种地的。'],
      [80, '是我心急。第一年本该先养地。'],
    ], { effects: [go('cs3')] }),
    scene('cs3', '火砂旧约', [
      [59, '矿下三号洞塌了，救出来一只铁匣。里头是一份旧约：天衡朝军器监每年向我们索火砂八百石，约定以粮相抵。粮，一次也没有送过。'],
      [R, '祖父从没提过。'],
      [59, '后头还有一行小字，是当时的酋长自己加的：“砂尽之日，火亦尽，后人慎之。”照眼下的挖法，还有十来年。'],
      [N, '同一天，金曜商会的人到了山下，愿以现粮现金买砂，要多少收多少。', { if: [alive(4)] }],
      [N, '同一天，山下来了一队没有旗号的商人，愿以现粮现金买砂，要多少收多少。', { if: [not(alive(4))] }],
    ], {
      banner: '第三章 · 火砂',
      choices: [
        { id: 'sell', label: '卖砂换粮，定量定年', hint: '得金 4000、粮 2000，并与金曜商会停战两年。须再攒 4000 金，建一座够用三年的粮仓。', effects: [flag('cs3', 1), { k: 'gold', v: 4000 }, { k: 'food', v: 2000 }, { k: 'truce', faction: 4, months: 24 }, { k: 'loyalty', gen: 24, v: -6 }, begin('cs3a')] },
        { id: 'forge', label: '一两不卖，全数铸器', hint: '须建成一座二级工坊，把砂变成攻城利器。', effects: [flag('cs3', 2), { k: 'loyalty', gen: 59, v: 8 }, { k: 'loyalty', gen: 24, v: 6 }, begin('cs3b')] },
      ],
    }),
    scene('cs3_ok', '匣中旧约', [
      [59, '旧约我重新抄了一份，把“砂尽之日”那句放在最前头。'],
      [R, '挂到祭火旁边去。守火的人天天看得见。'],
    ], { effects: [begin('cs4')] }),
    scene('cs3_no', '洞口', [
      [N, '三号洞又塌了一次。这回没有铁匣，只有七顶矿帽。'],
      [R, '停挖三个月。砂会等我们，人不会。'],
    ], { effects: [begin('cs4')] }),
    scene('cs4_s', '灰雨', [
      [N, '夜里没有雷，却下起了雨。天亮时才看清，落下来的是灰。火山口塌了一角，灰盖住了田，也盖住了通往{city}的路。'],
      [80, '{city}的灶还能烧半个月。路上的灰，最深的地方到马肚子。'],
      [N, '山路全被灰埋了，岩骨部与金曜商会的兵马一年半载过不来。这大概是灰雨带来的唯一一件好事。'],
      [24, '祭火没有灭。……可老夫不知道，这还算不算吉兆。'],
      [R, '先送粮。吉不吉，等他们吃上饭再问。'],
    ], { banner: '第四章 · 灰雨' }),
    scene('cs4_done', '余烬', [
      [N, '灰雨停了。第一批运粮车进城的时候，城里的人站在齐膝的灰里，谁也没有跑，只是一个接一个地伸出手来。'],
      [24, '老夫守了一辈子火，头一回看见火不认人。'],
      [R, '火从来不认人。是我们一直以为它认。'],
    ], { effects: [go('cs5')] }),
    scene('cs4_fail', '无人之城', [
      [N, '粮车在半路被灰埋住了轮子。等赶到时，城里的灶已经冷了很久。'],
      [R, '把每家的门都打开。看一眼，记住。'],
    ], { effects: [{ k: 'pop', v: -4000 }, go('cs5')] }),
    scene('cs5', '最后一捆柴', [
      [N, '祭火前只剩一捆柴。按规矩，酋长要亲手添上去，然后说出这一代人要做的事。'],
      [N, '帐外站着些生面孔，都是各处没了主家的旧将，带着残兵，看了三夜的火，谁也没有开口。'],
      [27, '主公的父亲当年说的是“过西岭”。他过去了，也没能回来。'],
      [103, '舅舅说什么，我就做什么。'],
      [80, '说一件做得完的事吧。'],
    ], {
      banner: '第五章 · 添柴',
      choices: [
        { id: 'blaze', label: '“让九川都看见这把火。”', hint: '火光引来旧将：至多五员在野武将带兵来投，得预备兵 3000、金 2500。终章：六年之内，占有至少 6 座城池，且较受命时再拓 2 城。', effects: [flag('cs5', 1), { k: 'rally', n: 5, troops: 500 }, { k: 'reserve', v: 3000 }, { k: 'gold', v: 2500 }, { k: 'loyalty', gen: 103, v: 8 }, begin('cs5a')] },
        { id: 'tend', label: '“让这把火，烧得比我久。”', hint: '以火砂换和约：与岩骨部、苍岚国停战两年，得粮 3000；至多三员在野武将带兵来投。终章：六年之内占有 5 城、粮储较今增加 4000、民忠 58 以上。', effects: [flag('cs5', 2), { k: 'truce', faction: 8, months: 24 }, { k: 'truce', faction: 2, months: 24 }, { k: 'rally', n: 3, troops: 500 }, { k: 'food', v: 3000 }, { k: 'cityLoyalty', v: 6 }, { k: 'loyalty', gen: 80, v: 10 }, begin('cs5b')] },
      ],
    }),
    scene('cs_end_a', '终章 · 燎原', [
      [N, '一座又一座城头点起了赤燧的火。夜里从山上望下去，像另一片星空，只是颜色不对。'],
      [59, '砂洞今天封了最后一个。往后要靠刀了。'],
      [R, '刀也会尽的。……今夜先看火。'],
      [N, '那一年九川各地都说夜里太亮，睡不着觉。'],
    ], { banner: '结局：燎原', effects: [{ k: 'ending', id: 'cs_blaze' }, { k: 'gold', v: 5000 }, { k: 'reserve', v: 2000 }] }),
    scene('cs_end_b', '终章 · 薪传', [
      [N, '祭火没有再矮下去。守火人换成了两个：一个添柴，一个记账。'],
      [80, '库里的粮够吃两年零四个月。这个数，今年我只报了一遍，他就听见了。'],
      [R, '往后酋长的成年礼改一改。不必背骨灰走三天了。背一袋种子，走到能种的地方为止。'],
    ], { banner: '结局：薪传', effects: [{ k: 'ending', id: 'cs_tend' }, { k: 'food', v: 6000 }, { k: 'homeStat', key: 'farm', v: 120 }] }),
    scene('cs_end_f', '终章 · 火熄', [
      [N, '期限过了，祭火在一个没有风的早晨自己灭了。没有人哭，也没有人去点。'],
      [R, '去山下借个火种来。跟谁借都行。'],
    ], { banner: '结局：火熄', effects: [{ k: 'ending', id: 'cs_out' }] }),
    scene('csp1_s', '成年礼', [
      [103, '部里的规矩，立过功才算成年。我二十三了，叔伯们见了我还叫“那孩子”。'],
      [R, '去挣。挣不回来，也得回来。'],
    ], { banner: '个人任务 · 佟烈《成年礼》' }),
    scene('csp1_d', '改口', [[27, '佟烈，过来喝酒。'], [103, '柴老叫我什么？'], [27, '叫你佟烈。怎么，想听“那孩子”？']]),
    scene('csp1_f', '那孩子', [[103, '再等一年吧。反正他们也叫惯了。']]),
    scene('csp2_s', '灰里的麦', [
      [80, '给我两座城，不要兵，要犁。我想让主公看看，灰地里也能长出东西来。'],
      [24, '赤燧的女儿，说的倒是苍岚人的话。'],
      [80, '苍岚人吃得饱。'],
    ], { banner: '个人任务 · 花静漪《灰里的麦》' }),
    scene('csp2_d', '第一碗', [[80, '第一碗送去祭火前，第二碗送给巫峻。他吃完了，没说话，又把碗递了过来。']]),
    scene('csp2_f', '歉年', [[80, '今年不成。地不欠我的，是我欠地的。']]),
    scene('csp3_s', '矿灯', [
      [59, '下矿的人一人一盏灯，灯灭了就是人没了。我想修一座像样的工坊，做一种塌方也不会灭的灯。'],
      [R, '做得出来？'],
      [59, '不知道。所以才要修工坊。'],
    ], { banner: '个人任务 · 薛辰《矿灯》' }),
    scene('csp3_d', '不灭的灯', [[59, '试了四十一次。第四十二盏埋在土里一夜，挖出来还亮着。']]),
    scene('csp3_f', '第三十盏', [[59, '做到第三十盏，工坊的钱就没了。前三十盏都灭了，不过一盏比一盏灭得慢。']]),
  ],
  quests: [
    q({ id: 'cs1', layer: 'main', title: '第一章 · 取火', desc: '祭火将尽，部众等着今年的第一座城。一年之内新占一座城池。', objectives: [{ t: 'citiesGain', n: 1 }], days: 360, target: { mode: 'weakEnemy' },
      onDone: [{ k: 'food', v: 2500 }, { k: 'exp', gen: 103, v: 120 }, go('cs1_done')], onFail: [{ k: 'food', v: -800 }, { k: 'allLoyalty', v: -3 }, go('cs1_fail')], doneText: '新城在手，粮仓完好。', failText: '空手而归，还烧了自家的麦田。' }),
    q({ id: 'cs2a', layer: 'main', title: '第二章 · 趁势', desc: '火光已经放出去了，不能停。一年内再从任意敌手夺取两城。', objectives: [{ t: 'captured', from: -1, n: 2 }], days: 390, target: { mode: 'weakEnemy' },
      onDone: [{ k: 'gold', v: 2500 }, { k: 'reserve', v: 1500 }, { k: 'exp', gen: 27, v: 150 }, go('cs2a_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('cs2a_fail')], doneText: '两城俱下，城中无人。', failText: '火烧过的地方，自己也走不过去。' }),
    q({ id: 'cs2b', layer: 'main', title: '第二章 · 垦灰', desc: '把火山灰变成田。十个月内，全国农业总和较受命时增加 420。', objectives: [{ t: 'sum', key: 'farm', v: 420, gain: true }], days: 300,
      onDone: [{ k: 'food', v: 4000 }, { k: 'reserve', v: 800 }, { k: 'exp', gen: 80, v: 150 }, go('cs2b_done')], onFail: [{ k: 'food', v: -1000 }, go('cs2b_fail')], doneText: '灰里长出了麦子。', failText: '发芽的不到三成。' }),
    q({ id: 'cs3a', layer: 'main', title: '第三章 · 换粮', desc: '卖砂所得不可散漫花掉。十个月内，使全国金钱较受命时再增加 4000，用来建仓。', objectives: [{ t: 'gold', v: 4000, gain: true }], days: 330,
      onDone: [{ k: 'food', v: 5000 }, { k: 'gold', v: -2000 }, go('cs3_ok')], onFail: [{ k: 'loyalty', gen: 59, v: -6 }, go('cs3_no')], doneText: '粮仓建成，旧约重抄。', failText: '钱花在了别处。' }),
    q({ id: 'cs3b', layer: 'main', title: '第三章 · 铸器', desc: '十四个月内建成一座二级工坊，把火砂铸成攻城之器。', objectives: [{ t: 'fac', kind: 'forge', lv: 2, n: 1 }], days: 420,
      onDone: [{ k: 'exp', gen: 59, v: 180 }, { k: 'item', id: 10 }, { k: 'reserve', v: 1500 }, go('cs3_ok')], onFail: [{ k: 'allLoyalty', v: -3 }, go('cs3_no')], doneText: '炉火成排，砂尽其用。', failText: '炉子没有起来，洞先塌了。' }),
    q({ id: 'cs4', layer: 'main', title: '第四章 · 灰雨', desc: '火山喷了灰，{city}断了粮。半年内向该城运入至少 3000 石粮草（城池界面“运输”，无需派武将）；若眼下只有一城，则使民忠达到 78。', target: { mode: 'ownFar' }, objectives: [{ t: 'delivered', city: -1, food: 3000 }], alt: [{ t: 'allLoyalty', v: 78 }], days: 200, onStart: [{ k: 'homeStat', key: 'farm', v: -60 }, { k: 'truce', faction: 8, months: 12 }, { k: 'truce', faction: 4, months: 12 }, go('cs4_s')],
      onDone: [{ k: 'cityLoyalty', v: 6 }, { k: 'reserve', v: 1200 }, { k: 'exp', gen: 80, v: 120 }, go('cs4_done')], onFail: [{ k: 'cityLoyalty', v: -6 }, go('cs4_fail')], doneText: '粮车进了城。', failText: '灰埋住了车轮。' }),
    q({ id: 'cs5a', layer: 'main', title: '终章 · 燎原', desc: '六年之内，占有至少 6 座城池，且较受命时再拓 2 城。', objectives: [{ t: 'cities', n: 6, plus: 2 }], days: 2160, onDone: [go('cs_end_a')], onFail: [go('cs_end_f')], doneText: '城头俱燃赤燧之火。', failText: '柴尽，火熄。' }),
    q({ id: 'cs5b', layer: 'main', title: '终章 · 守火', desc: '六年之内，占有 5 城，粮储较受命时增加 4000，各城民忠不低于 58（最早于受命一年半后结算，届时须全部具备）。', objectives: [{ t: 'cities', n: 5 }, { t: 'food', v: 4000, gain: true }, { t: 'allLoyalty', v: 58 }], minDays: 540, days: 2160, onDone: [go('cs_end_b')], onFail: [go('cs_end_f')], doneText: '祭火不再矮下去。', failText: '柴尽，火熄。' }),
    q({ id: 'csp1', layer: 'personal', title: '佟烈《成年礼》', desc: '佟烈亲自击破 600 名敌兵。', objectives: [{ t: 'kills', gen: 103, n: 600 }], days: 420, startAfterDays: 60, requires: 103,
      onStart: [go('csp1_s')], onDone: [{ k: 'exp', gen: 103, v: 260 }, { k: 'loyalty', gen: 103, v: 10 }, go('csp1_d')], onFail: [{ k: 'loyalty', gen: 103, v: -6 }, go('csp1_f')], doneText: '叔伯们改了口。', failText: '还是“那孩子”。' }),
    q({ id: 'csp2', layer: 'personal', title: '花静漪《灰里的麦》', desc: '使至少两座城的农业达到 460 以上。', objectives: [{ t: 'citiesStat', key: 'farm', v: 460, n: 2 }], days: 420, startAfterDays: 150, requires: 80,
      onStart: [go('csp2_s')], onDone: [{ k: 'exp', gen: 80, v: 220 }, { k: 'loyalty', gen: 80, v: 10 }, { k: 'food', v: 2000 }, go('csp2_d')], onFail: [{ k: 'loyalty', gen: 80, v: -5 }, go('csp2_f')], doneText: '第一碗麦饭送到了祭火前。', failText: '今年是歉年。' }),
    q({ id: 'csp3', layer: 'personal', title: '薛辰《矿灯》', desc: '使任意一城的工坊达到 3 级，或全国工坊 2 级之城达到三座。', objectives: [{ t: 'fac', kind: 'forge', lv: 3, n: 1 }], alt: [{ t: 'fac', kind: 'forge', lv: 2, n: 3 }], days: 600, startAfterDays: 240, requires: 59,
      onStart: [go('csp3_s')], onDone: [{ k: 'exp', gen: 59, v: 240 }, { k: 'loyalty', gen: 59, v: 10 }, { k: 'gold', v: 1000 }, go('csp3_d')], onFail: [go('csp3_f')], doneText: '第四十二盏灯没有灭。', failText: '灯灭在第三十盏。' }),
  ],
  endings: [{ id: 'cs_blaze', faction: 1, code: 1, name: '燎原' }, { id: 'cs_tend', faction: 1, code: 2, name: '薪传' }, { id: 'cs_out', faction: 1, code: 3, name: '火熄' }],
};

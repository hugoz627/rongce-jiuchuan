/** 霞照国 ·《旧旗》：为父报仇的轻骑之国。重点在骑兵、渡江，以及“真相”与“血债”哪个先来。 */
import { FactionStory, N, R, alive, begin, flag, go, mine, mkQuest, not, own, scene } from './types';

const q = mkQuest(7);
export const xiazhao: FactionStory = {
  faction: 7, name: '旧旗', theme: '一面沾着江泥的旗，一封不该有的信；仇人是谁，比怎么报仇更难回答', prologue: 'xz0',
  scenes: [
    scene('xz0', '序 · 江泥', [
      [N, '旧旗每年晾一次。旗角的江泥洗了十五年，没有洗掉，{@32?宗岳|守旗的老兵}也不许人再洗。'],
      [32, '那夜我替先君牵马。他接了信，只说一句“同船者不弃，他们喊了，就得去”，便上了渡船。船上连甲都没有备齐。'],
      [R, '宗伯，这话你每年说一遍。'],
      [32, '老臣怕哪一年忘了。'],
      [R, '今年不说了。点兵。我要能一夜奔到江边的马。'],
    ], { banner: '主线《旧旗》', effects: [begin('xz1')] }),
    scene('xz1_done', '马蹄', [
      [101, '三百匹，个个能跑。末将试过了，从绛霞城到江边，天没亮就到。'],
      [94, '他落在我后头半里地。'],
      [101, '……我那是在看路。'],
      [R, '记住这条路。往后你们跑它，不会只带着三百人。'],
    ], { effects: [go('xz2')] }),
    scene('xz1_fail', '瘦马', [
      [N, '马没有养起来。燕回蹲在厩里一匹一匹地摸肋骨，摸完了，在墙上画了一道。', { if: [mine(94)] }],
      [R, '没有马，就走着去。先君那夜，也没有等到马。'],
    ], { effects: [go('xz2')] }),
    scene('xz2', '一封抄本', [
      [N, '琉璃港的旧档里翻出当年那封求援信的抄本。{@49?荆照看了一夜，天亮时来敲门，眼睛是红的。|印是碧潮盟的印，纸却是只有墨渊府才用的墨渊纸。}'],
      [49, '印是碧潮盟的印，纸却是墨渊纸，澜川以南只有墨渊府用它。写信的人故意把字写得潦草，可收笔处太稳。这不是求援的人写的字。'],
      [32, '老臣这就去备船！'],
      [49, '一张抄本，说服得了我们，说服不了天下。原件若还在，就在墨渊府的匣子里。再给我几个月。'],
      [R, '十五年了，两边都在跟我说：再等等，或者现在就去。'],
    ], {
      banner: '第二章 · 伪书', alt: [{ when: [not(alive(6))], id: 'xz2_none' }],
      choices: [
        { id: 'now', label: '现在就去。刀不必等笔', hint: '全军振奋，荆照失望。须在一年内从墨渊府夺下一城。', effects: [flag('xz2', 1), { k: 'allLoyalty', v: 5 }, { k: 'loyalty', gen: 49, v: -12 }, { k: 'breakTruce', faction: 6 }, begin('xz2a')] },
        { id: 'proof', label: '再等几个月。我要他当着天下人的面认', hint: '宗岳不满。须与碧潮盟停战对质，或俘获两名敌将问出真相。', effects: [flag('xz2', 2), { k: 'loyalty', gen: 32, v: -8 }, { k: 'loyalty', gen: 49, v: 12 }, begin('xz2b')] },
      ],
    }),
    scene('xz2_none', '无主之仇', [
      [N, '抄本证明，信是墨渊府伪造的。可墨渊府已经不在了，三座城换了主人，书房里的匣子不知散在谁手里。'],
      [32, '那老臣这十五年，恨的是谁？'],
      [R, '恨那只手。手没了，信还在。把散出去的匣子找回来，至少让先君死得明白。'],
    ], { banner: '第二章 · 伪书', effects: [flag('xz2', 2), begin('xz2b')] }),
    scene('xz2a_done', '第一座', [
      [32, '城头换旗了。先君的旗。老臣亲手挂的，泥没掉。'],
      [R, '挂着吧。今夜谁也不许喝酒，明天还要赶路。'],
    ], { effects: [go('xz3')] }),
    scene('xz2a_fail', '对岸的灯', [
      [N, '江没有渡过去。对岸有人整夜点着灯，一盏一盏，像是在数他们的船。'],
      [R, '数吧。下回多得让他数不完。'],
    ], { effects: [go('xz3')] }),
    scene('xz2b_done', '静夜', [
      [N, '碧潮港当年值更的人都问过了。那一夜没有敌人，没有火，也没有求援。被抓的墨渊旧部也开了口：写信的人姓傅，如今右手一到秋天就抖。'],
      [49, '人证有了。只差原件。'],
      [R, '他右手抖。……我倒希望，他是个不会抖的人。'],
    ], { effects: [go('xz3')] }),
    scene('xz2b_fail', '众口', [
      [49, '问了七十个人，有七十种说法。最多的一种是：过去的事，算了吧。'],
      [R, '这一种，不必记。'],
    ], { effects: [go('xz3')] }),
    scene('xz3', '渡口', [
      [N, '沧浪港外的江面，夜里看不出深浅。十五年前，先君的船就是从这里下水的。船夫七人，没有一个回来。'],
      [124, '先君的船沉在江心偏西。水浅的时候，看得见桅杆尖。'],
      [106, '那七个船夫，第三个是我爹。我从对岸来。名册在这里。', { ext: true, if: [not({ g: 'mine', gen: 106 })] }],
      [106, '那七个船夫，第三个是我爹。名册在这里。', { if: [mine(106)] }],
      [R, '那就一起渡。你带路。'],
    ], { banner: '第三章 · 夜渡', alt: [{ when: [own(30), not(alive(6))], id: 'xz3_none' }], effects: [begin('xz3a')] }),
    scene('xz3_none', '江心', [
      [N, '沧浪港早已挂着霞照的旗，墨渊府也散了。水浅的季节，船工们下了江，把沉了十五年的那条船一块一块捞上来。'],
      [124, '桅杆还是直的。'],
      [R, '找最好的船匠，照原样拼起来。拼不全的地方，空着。'],
    ], { banner: '第三章 · 夜渡', effects: [begin('xz3b')] }),
    scene('xz3_done', '桅杆', [
      [N, '桅杆立在渡口，挂的是那面有泥的旗。风从江上来，把泥的气味又吹了回来。'],
      [32, '先君，到岸了。'],
      [R, '宗伯，你哭什么。……我去看看马。'],
    ], { effects: [go('xz4')] }),
    scene('xz3_fail', '江心', [
      [N, '船在江心打转，天亮前只好回头。有人说看见了水下那根桅杆，像一只手。'],
      [R, '他在等我们。让他再等一年。'],
    ], { effects: [go('xz4')] }),
    scene('xz4', '两份名单', [
      [N, '案上摊着两份名单。一份是当年死在江上的四百二十一人，另一份是墨渊府经手那件事的人，十一个，死了六个。'],
      [101, '剩下的五个，末将带三百骑，十天之内。'],
      [49, '把原委写成文书，发往九川。让每个收过假信的人都去查自家的匣子。这比杀五个人要狠。'],
      [32, '老臣……老臣从前想的是刀。昨晚睡不着，想到先君若在，他大概会先问，那七个船夫家里还有没有人。'],
      [R, '刀在我手里，笔在你手里。今天只能先动一样。'],
    ], {
      banner: '第四章 · 名单',
      choices: [
        { id: 'tell', label: '公布天下，先抚恤船夫与阵亡者家人', hint: '付金 2000，民忠上升，墨渊府诸将离心。须使各城民忠达到 76。', effects: [flag('xz4', 1), { k: 'gold', v: -2000 }, { k: 'cityLoyalty', v: 6 }, { k: 'discord', f: 6, v: -12 }, { k: 'loyalty', gen: 49, v: 10 }, begin('xz4a')] },
        { id: 'blood', label: '血债血偿，一个一个来', hint: '迟越等少壮归心。全军须在一年内击破 4000 名敌兵。', effects: [flag('xz4', 2), { k: 'loyalty', gen: 101, v: 10 }, { k: 'loyalty', gen: 49, v: -10 }, { k: 'allLoyalty', v: 3 }, begin('xz4b')] },
      ],
    }),
    scene('xz4a_done', '九川都在翻匣子', [
      [N, '文书发出去三个月，陆续有人送来旧信。同样的纸，同样太稳的收笔，前后二十三封。原来被骗的不止霞照一家。'],
      [49, '有个老妇人走了八百里，来问她丈夫当年收的那封是不是真的。我说不是。她谢了我，坐了很久才走。'],
    ], { effects: [go('xz5')] }),
    scene('xz4b_done', '空了的名单', [
      [101, '最后一个找着了，在乡下教书。他说早就在等我们来。末将……把他带回来了，没动手。'],
      [R, '为什么？'],
      [101, '他桌上摆着四百二十一粒豆子。他说每天数一遍。'],
      [R, '……让他接着数。'],
    ], { effects: [go('xz5')] }),
    scene('xz4_fail', '两手空空', [
      [N, '刀没有落下去，笔也没有写完。名单收进匣子，匣子放到旗架底下。'],
      [R, '先放着。旗架不会倒。'],
    ], { effects: [go('xz5')] }),
    scene('xz5', '洗旗', [
      [N, '又到晾旗的日子。这年的霞特别红，绛霞城外的花开到了江边。{@32?宗岳捧着旗站了很久，忽然问|捧旗的人站了很久，忽然问}：要不要洗一洗？'],
      [94, '洗了，就看不出是哪面旗了。'],
      [32, '看得出。老臣认得针脚。'],
      [R, '我二十二岁收回三座城，人人都说我是为了这面旗。如今仇家的门都踏过了，倒要问一句：往后这面旗，是用来往前举的，还是用来插在地上的？'],
    ], {
      banner: '第五章 · 晾旗',
      choices: [
        { id: 'raise', label: '往前举。要让九川再没有人敢写那样的信', hint: '终章：六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', effects: [flag('xz5', 1), { k: 'reserve', v: 1500 }, { k: 'loyalty', gen: 101, v: 8 }, begin('xz5a')] },
        { id: 'plant', label: '插在地上。花开到哪里，就守到哪里', hint: '终章：六年之内占有 5 城、与两家停战，且民忠不低于 70。', effects: [flag('xz5', 2), { k: 'cityLoyalty', v: 6 }, { k: 'loyalty', gen: 32, v: 8 }, begin('xz5b')] },
      ],
    }),
    scene('xz_end_a', '终章 · 旗归', [
      [N, '旧旗走过了一座又一座城，边角磨得起了毛，针脚却一处也没有开。最后一座城头上，风大得几乎站不住人。'],
      [101, '末将扶着旗，您扶着末将。'],
      [R, '扶稳。让对岸也看清楚，这旗上有泥。'],
      [N, '后来九川的信使多了一条规矩：凡求援的信，必由求援的人亲自来送。'],
    ], { banner: '结局：旗归', effects: [{ k: 'ending', id: 'xz_raise' }, { k: 'gold', v: 5000 }, { k: 'reserve', v: 2000 }] }),
    scene('xz_end_b', '终章 · 花海不闻鼓', [
      [N, '旗洗了。泥落进盆里，倒在绛霞城外的花根底下。来年那一片花，比别处的都红。'],
      [32, '老臣往后每年说什么呢？'],
      [R, '说说他活着时候的事。你从来没说过。'],
      [32, '先君啊……先君最怕骑马。每回都是老臣在前头牵着。'],
    ], { banner: '结局：花海不闻鼓', effects: [{ k: 'ending', id: 'xz_plant' }, { k: 'food', v: 5000 }, { k: 'allLoyalty', v: 12 }] }),
    scene('xz_end_f', '终章 · 卷旗', [
      [N, '期限过了。旗卷起来，收进匣子，匣子上没有写字，谁都知道里面是什么。'],
      [R, '留给后来的人。告诉他，不是非打开不可。'],
    ], { banner: '结局：卷旗', effects: [{ k: 'ending', id: 'xz_lost' }] }),
    scene('xzp1_s', '牵马的人', [
      [32, '老臣想在江边立一块碑，四百二十一个名字，加上七个船夫。石头、粮食、工匠，都要送到那座城去。'],
      [R, '四百二十八个。我来写第一个。'],
    ], { banner: '个人任务 · 宗岳《牵马的人》' }),
    scene('xzp1_d', '四百二十八', [[32, '刻完了。先君的名字没有刻在最前头，按年纪排的，他在第一百零九个。他会高兴的。']]),
    scene('xzp1_f', '半块碑', [[32, '石头裂了。老臣再去选一块。这一回，自己去背。']]),
    scene('xzp2_s', '半里地', [
      [94, '迟越说那天是在看路。请主公作证，我们各带一队，谁先破敌五百，谁是霞照第一骑。'],
      [101, '应了。输的喂一年马。'],
      [R, '无聊。……一年太短，喂两年。'],
    ], { banner: '个人任务 · 燕回《半里地》' }),
    scene('xzp2_d', '喂马', [[94, '我赢了。迟越去喂马，马见了他都躲。'], [101, '是它们不识货。']]),
    scene('xzp2_f', '都没赢', [[94, '谁也没到五百。两个人一起喂马，马倒是胖了。']]),
    scene('xzp3_s', '笔迹', [
      [49, '我想编一部书，把各家文书的印、纸、笔迹都收进去，叫后来的人认得出假信。要一座书院，还要一间不漏雨的库房。'],
      [R, '要多久？'],
      [49, '书院要一年。书要一辈子。'],
    ], { banner: '个人任务 · 荆照《笔迹》' }),
    scene('xzp3_d', '第一卷', [[49, '第一卷成了，收了二十三种假。我在扉页上写：真的只有一种，所以不必收。']]),
    scene('xzp3_f', '漏雨', [[49, '库房漏雨，洇了十几张。洇了的字反倒看得更清楚，假的墨浮在上头。']]),
  ],
  quests: [
    q({ id: 'xz1', layer: 'main', title: '第一章 · 马政', desc: '一年之内建成一座二级马厩，养出能一夜奔到江边的马。', objectives: [{ t: 'fac', kind: 'stable', lv: 2, n: 1 }], days: 360,
      onDone: [{ k: 'reserve', v: 1000 }, { k: 'exp', gen: 101, v: 120 }, { k: 'exp', gen: 94, v: 120 }, go('xz1_done')], onFail: [{ k: 'allLoyalty', v: -2 }, go('xz1_fail')], doneText: '三百匹马，天没亮就到了江边。', failText: '马没有养起来。' }),
    q({ id: 'xz2a', layer: 'main', title: '第二章 · 问罪', desc: '一年内从墨渊府手中夺下一城（首选{city}）。', target: { mode: 'enemy', prefer: [30, 29, 31], f: 6 }, objectives: [{ t: 'captured', from: 6, n: 1 }], alt: [{ t: 'fallen', f: 6, n: 2 }], days: 420,
      onDone: [{ k: 'exp', gen: 32, v: 180 }, { k: 'gold', v: 1500 }, go('xz2a_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('xz2a_fail')], doneText: '先君的旗挂上了城头。', failText: '江没有渡过去。' }),
    q({ id: 'xz2b', layer: 'main', title: '第二章 · 取证', desc: '一年内与碧潮盟停战，听当年值更的人说那一夜；或关押两名敌将，或新招揽两位知情之人。', objectives: [{ t: 'truceWith', faction: 5 }], alt: [{ t: 'captives', n: 2 }, { t: 'gensGain', n: 2 }], days: 390,
      onDone: [{ k: 'exp', gen: 49, v: 220 }, { k: 'gold', v: 1000 }, go('xz2b_done')], onFail: [{ k: 'loyalty', gen: 32, v: -4 }, go('xz2b_fail')], doneText: '那一夜没有火，也没有求援。', failText: '七十个人，七十种说法。' }),
    q({ id: 'xz3a', layer: 'main', title: '第三章 · 夜渡', desc: '十五个月内攻取{city}（{foe}），把先君的船迎回来。另取两城亦可。', target: { mode: 'enemy', prefer: [30, 29, 31, 21] }, objectives: [{ t: 'own', city: -1 }], alt: [{ t: 'citiesGain', n: 2 }], days: 450,
      onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 124, v: 200 }, go('xz3_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('xz3_fail')], doneText: '先君到岸了。', failText: '天亮前只好回头。' }),
    q({ id: 'xz3b', layer: 'main', title: '第三章 · 沉船', desc: '把沉船拼起来，要船匠，也要工坊。一年内建成一座二级工坊。', objectives: [{ t: 'fac', kind: 'forge', lv: 2, n: 1 }], days: 390,
      onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 124, v: 200 }, go('xz3_done')], onFail: [go('xz3_fail')], doneText: '桅杆立在了渡口。', failText: '船还在江底。' }),
    q({ id: 'xz4a', layer: 'main', title: '第四章 · 公布', desc: '十个月内使各城民忠都达到 76（内政“安民”），让发出去的文书有人肯信。', objectives: [{ t: 'allLoyalty', v: 76 }], days: 330,
      onDone: [{ k: 'exp', gen: 49, v: 200 }, { k: 'reserve', v: 1000 }, go('xz4a_done')], onFail: [go('xz4_fail')], doneText: '九川都在翻自家的匣子。', failText: '文书没有写完。' }),
    q({ id: 'xz4b', layer: 'main', title: '第四章 · 血债', desc: '一年内，我方诸将合计击破 4000 名敌兵。', objectives: [{ t: 'killsAll', n: 4000 }], days: 420,
      onDone: [{ k: 'exp', gen: 101, v: 220 }, { k: 'gold', v: 1500 }, go('xz4b_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('xz4_fail')], doneText: '名单空了，剩下四百二十一粒豆子。', failText: '刀没有落下去。' }),
    q({ id: 'xz5a', layer: 'main', title: '终章 · 举旗', desc: '六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', objectives: [{ t: 'cities', n: 7, plus: 3 }], days: 2160, onDone: [go('xz_end_a')], onFail: [go('xz_end_f')], doneText: '旧旗走遍了江北江南。', failText: '旗卷了起来。' }),
    q({ id: 'xz5b', layer: 'main', title: '终章 · 插旗', desc: '六年之内占有 5 城，同时与两家停战，且各城民忠不低于 70（最早于受命一年半后结算，届时须全部具备）。若天下势力已不足，占有 11 城亦可。', objectives: [{ t: 'cities', n: 5 }, { t: 'truces', n: 2 }, { t: 'allLoyalty', v: 70 }], alt: [{ t: 'cities', n: 11 }], minDays: 540, days: 2160, onDone: [go('xz_end_b')], onFail: [go('xz_end_f')], doneText: '花开到了江边。', failText: '旗卷了起来。' }),
    q({ id: 'xzp1', layer: 'personal', title: '宗岳《牵马的人》', desc: '让宗岳前往{city}，并向该城运入至少 1200 石粮，供工匠刻碑。', target: { mode: 'own', prefer: [38, 30, 39] }, objectives: [{ t: 'genAt', gen: 32, city: -1 }, { t: 'delivered', city: -1, food: 1200 }], alt: [{ t: 'recruited', gen: 106 }], days: 360, startAfterDays: 90, requires: 32,
      onStart: [go('xzp1_s')], onDone: [{ k: 'exp', gen: 32, v: 240 }, { k: 'loyalty', gen: 32, v: 12 }, { k: 'cityLoyalty', v: 4 }, go('xzp1_d')], onFail: [go('xzp1_f')], doneText: '四百二十八个名字。', failText: '石头裂了。' }),
    q({ id: 'xzp2', layer: 'personal', title: '燕回《半里地》', desc: '燕回亲自击破 500 名敌兵。', objectives: [{ t: 'kills', gen: 94, n: 500 }], days: 420, startAfterDays: 150, requires: 94, when: [mine(101)],
      onStart: [go('xzp2_s')], onDone: [{ k: 'exp', gen: 94, v: 240 }, { k: 'exp', gen: 101, v: 120 }, { k: 'loyalty', gen: 94, v: 10 }, go('xzp2_d')], onFail: [go('xzp2_f')], doneText: '迟越去喂马了。', failText: '两个人一起喂马。' }),
    q({ id: 'xzp3', layer: 'personal', title: '荆照《笔迹》', desc: '建成一座二级书院。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], days: 480, startAfterDays: 240, requires: 49,
      onStart: [go('xzp3_s')], onDone: [{ k: 'exp', gen: 49, v: 240 }, { k: 'loyalty', gen: 49, v: 10 }, go('xzp3_d')], onFail: [go('xzp3_f')], doneText: '第一卷收了二十三种假。', failText: '库房漏雨。' }),
  ],
  endings: [{ id: 'xz_raise', faction: 7, code: 1, name: '旗归' }, { id: 'xz_plant', faction: 7, code: 2, name: '花海不闻鼓' }, { id: 'xz_lost', faction: 7, code: 3, name: '卷旗' }],
};

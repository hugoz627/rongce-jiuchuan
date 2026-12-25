/** 墨渊府 ·《暗账》：靠离间与奇袭立足的谋士之府。重点在他国相争、夜袭、内鬼与一箱密档。 */
import { FactionStory, N, R, alive, begin, flag, go, mine, mkQuest, not, scene } from './types';

const q = mkQuest(6);
export const moyuan: FactionStory = {
  faction: 6, name: '暗账', theme: '没有窗的书房里记着天下的账，只有一笔，主人从不肯翻', prologue: 'my0',
  scenes: [
    scene('my0', '序 · 无窗之室', [
      [N, '墨渊府的书房没有窗，白天也点灯。案上按诸侯分成九只匣子，每只匣里都是纸条：粮价、病情、夫妻口角、关隘换岗的时辰。'],
      [54, '本月进来四百六十张。要紧的七张，已经放在最上头。'],
      [R, '烈昭野又嫌粮不够吃，屠磐又嫌别人的粮太多。两只饿虎，中间只隔着一道山。', { if: [alive(1), alive(8)] }],
      [R, '有人嫌粮不够吃，有人嫌别人的粮太多。饿虎都在笼外，中间只隔着一道山。', { if: [{ g: 'not', x: alive(1) }] }],
      [46, '主公不出兵？'],
      [R, '出兵是最贵的办法。先写两张纸条。'],
    ], { banner: '主线《暗账》', effects: [begin('my1')] }),
    scene('my1_done', '两张纸条', [
      [N, '山那边打了起来。双方都说是对方先动的手，双方都拿得出证据，两份证据的纸，裁自同一张。'],
      [65, '死了不少人。'],
      [R, '他们本来就要打，我不过替他们挑了个日子。……灯芯剪一剪。'],
    ], { effects: [go('my2')] }),
    scene('my1_fail', '石沉大海', [
      [54, '纸条送到了，没有回音。他们拿去引火了。'],
      [R, '不识字的人最难骗。记下来，下回派人去说。'],
    ], { effects: [go('my2')] }),
    scene('my2', '旧印', [
      [N, '{@54?傅敬之捧来一只木盒|旧柜里翻出一只木盒}。盒里是一方仿刻的碧潮盟印，十五年前用过一次。一封求援信，盖上这方印，送到霞照国，旧君当夜渡江，再没有回去。'],
      [54, '信是老朽写的。主公授意，老朽执笔。这些年我右手一到秋天就抖，大夫看不出缘故。'],
      [R, '那一仗，墨渊得了三座城。'],
      [54, '是。后来又丢了。……如今碧潮与霞照又有往来，若要再拆他们一次，印还能用。若不用，请主公准我把它烧了。'],
    ], {
      banner: '第二章 · 旧印',
      choices: [
        { id: 'again', label: '再用一次。旧刀，趁手', hint: '两国交兵，诸将忠诚动荡。傅敬之或会离去。须趁乱夺下一城。', effects: [flag('my2', 1), { k: 'incite', a: 7, b: 5 }, { k: 'discord', f: 5, v: -6 }, { k: 'discord', f: 7, v: -6 }, { k: 'leaveIf', gen: 54, below: 70, else: -20 }, begin('my2a')] },
        { id: 'burn', label: '烧了吧。这只手也该歇一歇', hint: '傅敬之归心。不靠伪书，就要靠人：须招揽三位武将。', effects: [flag('my2', 2), { k: 'loyalty', gen: 54, v: 20 }, { k: 'loyalty', gen: 65, v: 8 }, { k: 'loyalty', gen: 126, v: -5 }, begin('my2b')] },
      ],
    }),
    scene('my2a_done', '同一只手', [
      [126, '城拿下了。守将到死都以为，是对岸背了盟。'],
      [R, '记进账里。数目写清楚，死了多少，也写。'],
      [65, '主公以前不让写这一栏。'],
      [R, '以前没有人问我右手抖不抖。'],
    ], { effects: [begin('my3')] }),
    scene('my2a_fail', '认得的字', [
      [N, '信被退了回来，背面多了一行字：“十五年前，家父收到过同样的笔迹。”'],
      [R, '……烧了。连匣子一起。'],
    ], { effects: [begin('my3')] }),
    scene('my2b_done', '有名有姓', [
      [N, '新来的三个人，头一回在府里用了真名。旧门客们听着新鲜，回去也翻箱倒柜，找自己原先叫什么。'],
      [54, '老朽倒没有换过名字。只是很久没人叫了。'],
    ], { effects: [begin('my3')] }),
    scene('my2b_fail', '无人应募', [
      [46, '榜贴出去了，没人来。有人在榜上写了四个字：“这回是真？”'],
      [R, '怪不得他们。换了我也要问。'],
    ], { effects: [begin('my3')] }),
    scene('my3_s', '不点灯的一夜', [
      [126, '{city}换岗的时辰摸清了。丑时三刻，有半炷香的工夫，城头上一个人也没有。'],
      [106, '粮仓在西南角，水门的闩是坏的，报修了三回，没人理。'],
      [N, '混进城的人在半夜里点了粮仓。火光起来的时候，{foe}的守将还在找自己的靴子。'],
      [R, '三个月。三个月之后，他们就会把那根门闩修好。'],
    ], { banner: '第三章 · 夜袭' }),
    scene('my3_done', '门闩', [
      [126, '拿下了。门闩果然没修。'],
      [R, '修好它。今后换我们的人，在里头睡觉。'],
    ], { effects: [go('my4')] }),
    scene('my3_fail', '有备', [
      [126, '他们换了岗。比我们的消息早半个时辰。'],
      [R, '早半个时辰……那就不是运气了。府里有人比我读得快。'],
    ], { effects: [go('my4')] }),
    scene('my4', '第八只匣子', [
      [N, '霞照国那只匣子里少了一张纸条。少的那张，记着十五年前渡口的船夫名册：当夜送霞照旧君过江的七个船夫，事后一个也没有留。'],
      [106, '是我拿的。名册第三个，是我爹。'],
      [106, '我进府六年，就是来找这张纸的。找着了，倒不知道该做什么了。'],
      [54, '……那份名册，也是老朽抄的。'],
      [R, '六年。你替我守了六年的夜。'],
    ], {
      banner: '第四章 · 内鬼', alt: [{ when: [not(mine(106))], id: 'my4_none' }],
      choices: [
        { id: 'keep', label: '留下她：名册你拿着，夜你还守着', hint: '宁雁翎留府，忠诚大增。府中旧人不服，须安定全军人心（各城民忠 74）。', effects: [flag('my4', 1), { k: 'loyalty', gen: 106, v: 30 }, { k: 'loyalty', gen: 126, v: -8 }, begin('my4a')] },
        { id: 'free', label: '放她过江：把名册带去给该看的人', hint: '宁雁翎前往霞照国（若其已亡则留在府中）。旧案将大白，须在两座城修到 400 的城防以备来敌。', effects: [flag('my4', 2), { k: 'handOver', gen: 106, to: 7 }, { k: 'loyalty', gen: 54, v: 10 }, begin('my4b')] },
      ],
    }),
    scene('my4_none', '少了的一张纸', [
      [N, '霞照国那只匣子里少了一张纸条：十五年前渡口的船夫名册。当夜送霞照旧君过江的七个船夫，事后一个也没有留。纸是谁拿的，已经查不出来了。'],
      [R, '不必查了。该知道的人，早晚会知道。先把门修好。'],
    ], { banner: '第四章 · 内鬼', effects: [flag('my4', 2), begin('my4b')] }),
    scene('my4a_done', '守夜人', [
      [106, '今夜的灯我多点了七盏。一人一盏。'],
      [R, '点着吧。'],
      [N, '那是墨渊府的书房里，第一次同时亮着八盏灯。'],
    ], { effects: [go('my5')] }),
    scene('my4b_done', '修好的门', [
      [46, '城修得很好。只是从里面看，和牢房也差不多。'],
      [R, '那就开一扇窗。先开在你那间。'],
    ], { effects: [go('my5')] }),
    scene('my4_fail', '人心如纸', [
      [N, '这个月进来的纸条只有九十张。不是天下太平了，是写纸条的人走了一半。'],
      [R, '数一数，走的都是谁。……不，不必追。只是数一数。'],
    ], { effects: [go('my5')] }),
    scene('my5', '第十只匣子', [
      [N, '案上一直只有九只匣子。这夜，隗氏从柜底取出第十只，落了锁，钥匙早就锈在锁眼里。'],
      [R, '天衡崩解那夜的档案，隗家世代看守。末帝留了一道遗令，要后来的人三十年不征重税。我藏着它，因为谁拿到它，谁就有了大义。我不想让任何人有大义。'],
      [65, '那主公自己呢？'],
      [R, '我？我只有一屋子别人的秘密。'],
      [54, '老朽还能写最后一篇。写什么，请主公定。'],
    ], {
      banner: '第五章 · 密档',
      choices: [
        { id: 'dark', label: '锁回去。天下的灯，由我来决定亮哪一盏', hint: '终章：六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', effects: [flag('my5', 1), { k: 'loyalty', gen: 126, v: 10 }, { k: 'reserve', v: 1500 }, begin('my5a')] },
        { id: 'light', label: '抄九份，九家各送一份，落我的真名', hint: '终章：六年之内占有 5 城、与两家停战，且民忠不低于 70。', effects: [flag('my5', 2), { k: 'loyalty', gen: 54, v: 10 }, { k: 'loyalty', gen: 65, v: 10 }, { k: 'cityLoyalty', v: 8 }, begin('my5b')] },
      ],
    }),
    scene('my_end_a', '终章 · 无灯之城', [
      [N, '又一座城易主时，没有喊杀声。天亮后百姓推开门，才发现城头换了旗，连值更的梆子都没有停过。'],
      [126, '没有一个人看见我们。'],
      [R, '很好。……他们夜里怎么不点灯？'],
      [N, '没有人敢回答。后来连这个问题，也被人写成纸条，送到了那张案上。'],
    ], { banner: '结局：无灯之城', effects: [{ k: 'ending', id: 'my_dark' }, { k: 'gold', v: 7000 }] }),
    scene('my_end_b', '终章 · 掌灯', [
      [N, '九份抄本送了出去，末尾都署着隗氏的名字，后头附了一页，写明十五年前的信是谁授意、谁执笔、死了哪些人。'],
      [54, '写完了。这一回手没有抖。'],
      [R, '把墙凿开。朝东，要大一点。'],
      [N, '墨渊府的书房有了窗。头一天，屋里的人都被晃得睁不开眼。'],
    ], { banner: '结局：掌灯', effects: [{ k: 'ending', id: 'my_light' }, { k: 'allLoyalty', v: 12 }, { k: 'food', v: 4000 }] }),
    scene('my_end_f', '终章 · 纸灰', [
      [N, '期限已到，灯油将尽。案上的匣子一只只空了，纸灰落在砚台里，磨出来的墨有一股焦味。'],
      [R, '也能写字。只是颜色淡些。'],
    ], { banner: '结局：纸灰', effects: [{ k: 'ending', id: 'my_ash' }] }),
    scene('myp1_s', '右手', [
      [54, '老朽想教几个年轻人写字。只教写字，不教仿字。请主公拨一间屋子，要亮一点的。'],
      [R, '府里没有亮的屋子。……盖一间。'],
    ], { banner: '个人任务 · 傅敬之《右手》' }),
    scene('myp1_d', '描红', [[54, '第一堂课，叫他们各写各的名字。写得都不好看，每一张都不一样。真好。']]),
    scene('myp1_f', '暗处', [[54, '屋子还没有盖起来。不急，我在走廊尽头教，那里有一点天光。']]),
    scene('myp2_s', '不验的卦', [
      [65, '我替主公算过三十一卦，准了三十一卦。其实都是先看了纸条再起的卦。我想真算一次：不看纸条，只看人。'],
      [R, '算什么？'],
      [65, '算我自己，离了纸条，还值不值这份俸禄。'],
    ], { banner: '个人任务 · 卜知微《不验的卦》' }),
    scene('myp2_d', '第三十二卦', [[65, '不准。不过我看对了三个人。看人比看卦难，也有意思得多。']]),
    scene('myp2_f', '还是纸条', [[65, '忍不住，又去看了纸条。习惯这东西，比卦灵。']]),
    scene('myp3_s', '走正门', [
      [126, '跟了主公十年，城没少拿，没有一座是从正门进去的。弟兄们在酒肆里不敢说自己打过什么仗。给我一场明刀明枪的。'],
      [R, '会死更多人。'],
      [126, '我知道。可死的人能有名字。'],
    ], { banner: '个人任务 · 戎百里《走正门》' }),
    scene('myp3_d', '酒肆', [[126, '昨夜在酒肆，有人问我打过什么仗。我讲了一个时辰，掌柜没收酒钱。']]),
    scene('myp3_f', '侧门', [[126, '还是没等到那一仗。侧门的石阶，都让我们踩出坑了。']]),
  ],
  quests: [
    q({ id: 'my1', layer: 'main', title: '第一章 · 纸条', desc: '让别人去打。十个月内，他国之间有一座城池易手；或者趁乱自取一城。', objectives: [{ t: 'othersWar', n: 1 }], alt: [{ t: 'citiesGain', n: 1 }], days: 330, onStart: [{ k: 'incite', a: 1, b: 8 }],
      onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 54, v: 120 }, go('my1_done')], onFail: [{ k: 'gold', v: -600 }, go('my1_fail')], doneText: '山那边打起来了。', failText: '纸条被拿去引了火。' }),
    q({ id: 'my2a', layer: 'main', title: '第二章 · 旧刀', desc: '伪书已出，趁两国相疑，一年内从任意敌手夺取一城。', target: { mode: 'weakEnemy' }, objectives: [{ t: 'captured', from: -1, n: 1 }], days: 390,
      onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 126, v: 200 }, go('my2a_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('my2a_fail')], doneText: '旧刀仍然趁手。', failText: '信被退了回来。' }),
    q({ id: 'my2b', layer: 'main', title: '第二章 · 用人', desc: '一年内新招揽三位武将（搜寻、登用、招降皆可）。', objectives: [{ t: 'gensGain', n: 3 }], days: 390,
      onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 54, v: 200 }, go('my2b_done')], onFail: [{ k: 'loyalty', gen: 54, v: -5 }, go('my2b_fail')], doneText: '府里头一回用了真名。', failText: '榜上多了一句：这回是真？' }),
    q({ id: 'my3', layer: 'main', title: '第三章 · 夜袭', desc: '{city}（{foe}）粮仓已焚、守备空虚。五个月内拿下它，或另取一城。', target: { mode: 'weakEnemy' }, objectives: [{ t: 'own', city: -1 }], alt: [{ t: 'citiesGain', n: 1 }], days: 150, onStart: [{ k: 'sap', food: 0.6, reserve: 0.6 }, go('my3_s')],
      onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 126, v: 200 }, { k: 'exp', gen: 106, v: 150 }, go('my3_done')], onFail: [go('my3_fail')], doneText: '城头换旗，无人惊觉。', failText: '对方换了岗，早了半个时辰。' }),
    q({ id: 'my4a', layer: 'main', title: '第四章 · 八盏灯', desc: '府中旧人不服，传言四起。十个月内使各城民忠都达到 74（内政“安民”）。', objectives: [{ t: 'allLoyalty', v: 74 }], days: 300,
      onDone: [{ k: 'exp', gen: 106, v: 240 }, { k: 'reserve', v: 800 }, go('my4a_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('my4_fail')], doneText: '书房里亮着八盏灯。', failText: '写纸条的人走了一半。' }),
    q({ id: 'my4b', layer: 'main', title: '第四章 · 修门', desc: '旧案将要大白，仇家会来。一年内使两座城的城防达到 400。', objectives: [{ t: 'citiesStat', key: 'wall', v: 400, n: 2 }], days: 390,
      onDone: [{ k: 'exp', gen: 46, v: 200 }, { k: 'gold', v: 1500 }, go('my4b_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('my4_fail')], doneText: '门修好了。', failText: '写纸条的人走了一半。' }),
    q({ id: 'my5a', layer: 'main', title: '终章 · 无灯', desc: '六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', objectives: [{ t: 'cities', n: 7, plus: 3 }], days: 2160, onDone: [go('my_end_a')], onFail: [go('my_end_f')], doneText: '城城夜里都不点灯。', failText: '灯油尽了。' }),
    q({ id: 'my5b', layer: 'main', title: '终章 · 掌灯', desc: '六年之内占有 5 城，同时与两家停战，且各城民忠不低于 70（最早于受命一年半后结算，届时须全部具备）。若天下势力已不足，占有 11 城亦可。', objectives: [{ t: 'cities', n: 5 }, { t: 'truces', n: 2 }, { t: 'allLoyalty', v: 70 }], alt: [{ t: 'cities', n: 11 }], minDays: 540, days: 2160, onDone: [go('my_end_b')], onFail: [go('my_end_f')], doneText: '书房有了窗。', failText: '灯油尽了。' }),
    q({ id: 'myp1', layer: 'personal', title: '傅敬之《右手》', desc: '建成一座二级书院。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], days: 420, startAfterDays: 240, requires: 54,
      onStart: [go('myp1_s')], onDone: [{ k: 'exp', gen: 54, v: 220 }, { k: 'loyalty', gen: 54, v: 12 }, go('myp1_d')], onFail: [go('myp1_f')], doneText: '每一张都不一样。', failText: '走廊尽头有一点天光。' }),
    q({ id: 'myp2', layer: 'personal', title: '卜知微《不验的卦》', desc: '一年内新招揽两位武将，由卜知微相看。', objectives: [{ t: 'gensGain', n: 2 }], days: 390, startAfterDays: 60, requires: 65,
      onStart: [go('myp2_s')], onDone: [{ k: 'exp', gen: 65, v: 220 }, { k: 'loyalty', gen: 65, v: 10 }, go('myp2_d')], onFail: [go('myp2_f')], doneText: '卦不准，人看准了。', failText: '又去看了纸条。' }),
    q({ id: 'myp3', layer: 'personal', title: '戎百里《走正门》', desc: '戎百里亲自击破 650 名敌兵。', objectives: [{ t: 'kills', gen: 126, n: 650 }], days: 450, startAfterDays: 150, requires: 126,
      onStart: [go('myp3_s')], onDone: [{ k: 'exp', gen: 126, v: 260 }, { k: 'loyalty', gen: 126, v: 12 }, go('myp3_d')], onFail: [{ k: 'loyalty', gen: 126, v: -5 }, go('myp3_f')], doneText: '掌柜没收酒钱。', failText: '侧门的石阶踩出了坑。' }),
  ],
  endings: [{ id: 'my_dark', faction: 6, code: 1, name: '无灯之城' }, { id: 'my_light', faction: 6, code: 2, name: '掌灯' }, { id: 'my_ash', faction: 6, code: 3, name: '纸灰' }],
};

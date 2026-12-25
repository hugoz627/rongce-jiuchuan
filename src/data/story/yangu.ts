/** 岩骨部 ·《刻名》：山里人的饥饱。重点在口粮、旧渠、换俘与守山。 */
import { FactionStory, N, R, alive, begin, flag, go, mine, mkQuest, not, scene } from './types';

const q = mkQuest(8);
export const yangu: FactionStory = {
  faction: 8, name: '刻名', theme: '把死人的名字刻在山上是老规矩；让石头少添几行，是新规矩', prologue: 'yg0',
  scenes: [
    scene('yg0', '序 · 山壁', [
      [N, '岩骨寨后山有一面石壁，从山脚刻到半腰，全是名字。最底下几行是天衡朝征去修河的人，有去无回；往上是打仗死的，再往上，字小而密，是十二年前饿死的。'],
      [47, '族长，今年寨里的粮，够吃到开春前四十天。'],
      [R, '四十天。那年是差三十八天。'],
      [35, '下山吧。哪家仓满，就去哪家。弟兄们的绳子都备好了。'],
      [47, '或者开荒。山南那片坡地，石头搬走，底下是黑土。只是要有人肯放下刀去搬石头。'],
      [R, '抢，是今天就能吃上。种，是明年才能吃上。你们把孩子抱过来，让我看看他们等不等得了。'],
    ], {
      banner: '主线《刻名》',
      choices: [
        { id: 'raid', label: '下山。先让孩子吃上', hint: '须在八个月内攻取一城，得其仓粮。', effects: [flag('yg1', 1), { k: 'loyalty', gen: 35, v: 6 }, begin('yg1a')] },
        { id: 'till', label: '搬石头。我先去搬第一块', hint: '损粮 1500（作种），禹崇不满。须在十个月内把农业提上去。', effects: [flag('yg1', 2), { k: 'food', v: -1500 }, { k: 'loyalty', gen: 35, v: -8 }, { k: 'loyalty', gen: 47, v: 12 }, begin('yg1b')] },
      ],
    }),
    scene('yg1a_done', '分粮', [
      [N, '粮背上了山，照老规矩先分给孤寡。分到最后，袋底还剩一把，族长抖了抖，倒进自己碗里。'],
      [72, '城里那些人也在排队。'],
      [R, '……也给他们排一队。'],
    ], { effects: [go('yg2')] }),
    scene('yg1b_done', '黑土', [
      [N, '坡地上搬走了三千块石头。底下果然是黑土，抓一把，能攥出水来。'],
      [38, '族长搬的那块最大，结果搬错了地方，压住了泉眼。'],
      [R, '……谁让你说的。'],
    ], { effects: [go('yg2')] }),
    scene('yg1_fail', '小字', [
      [N, '开春前，石壁上又添了十一行小字。刻字的人把每一笔都刻得很深，好让它们看上去大一点。'],
      [R, '名字我都记得。你们不必刻得那么用力。'],
    ], { effects: [go('yg2')] }),
    scene('yg2', '旧渠', [
      [47, '那年为什么断水，我查清楚了。天衡朝修的旧渠，上游塌了一段，水改了道。塌的地方离这里不过六十里。修通它，山里再也不会差那四十天。'],
      [35, '六十里外不是咱们的地。'],
      [47, '修渠的人，本来就是咱们的人。最底下那几行名字，就是死在那段渠上的。'],
      [R, '祖宗拿命修的渠，没有给子孙浇过一滴水。'],
      [N, '这一夜，寨里没有人唱歌。天亮时，锤子和钎子在门口摆成了一排。'],
    ], { banner: '第二章 · 旧渠', effects: [begin('yg2')] }),
    scene('yg2_done', '水声', [
      [N, '水是半夜到的。先是石头缝里一点响，后来全寨的人都醒了，谁也不说话，坐在渠边听。'],
      [72, '有个老人把手伸进去，说，是凉的。说了好几遍。'],
      [R, '去山壁最底下，告诉他们一声。渠通了。'],
    ], { effects: [go('yg3')] }),
    scene('yg2_fail', '塌方', [
      [N, '渠修到一半又塌了。好在塌在夜里，工地上没有人。'],
      [47, '石料不够结实。明年再来。'],
      [R, '明年你还来？'],
      [47, '我是读书人，脸皮薄，说过的话得算数。'],
    ], { effects: [go('yg3')] }),
    scene('yg3', '喂马的弟弟', [
      [N, '有个从北边回来的货郎说，北辰城的马厩里有个岩骨人，喂了十二年马，左耳缺了一块。'],
      [R, '左耳是我咬的。小时候抢一块饼。……重山还活着。'],
      [35, '那年族长劫粮，是他留下断后。咱们都当他死了，名字也刻上去了。'],
      [72, '玄霜那边死了三百人，也都是等粮的。他们没有杀他。'],
      [R, '他们没有杀他。这话你再说一遍，让我想想该拿什么去换。'],
    ], {
      banner: '第三章 · 屠重山', alt: [{ when: [mine(18)], id: 'yg3_back' }, { when: [not(alive(0))], id: 'yg3_none' }],
      choices: [
        { id: 'swap', label: '换：我去认那三百人的账', hint: '赔粮 3000。须与玄霜盟停战，屠重山方可归来。', effects: [flag('yg3', 1), { k: 'food', v: -3000 }, { k: 'loyalty', gen: 35, v: -8 }, { k: 'loyalty', gen: 72, v: 8 }, begin('yg3a')] },
        { id: 'take', label: '夺：我弟弟，我自己去接', hint: '须从玄霜盟手中夺下一城。', effects: [flag('yg3', 2), { k: 'breakTruce', faction: 0 }, { k: 'loyalty', gen: 35, v: 8 }, begin('yg3b')] },
      ],
    }),
    scene('yg3_back', '石壁上的活人', [
      [18, '哥，石壁上怎么有我的名字。'],
      [R, '刻早了。'],
      [18, '凿了吧。看着瘆人。'],
      [R, '不凿。旁边补两个字：回来。'],
      [N, '兄弟二人坐到半夜。屠重山说起北辰城的雪，也说起那三百个等粮的人。屠磐把他们的数目，也刻在了石壁上。'],
    ], { banner: '第三章 · 屠重山', effects: [flag('yg3', 1), begin('yg3c')] }),
    scene('yg3_none', '北边来的路人', [
      [N, '玄霜盟散了，北辰城的马厩空着。没有人知道那个喂马的岩骨人去了哪里，只听说有人看见他背着一袋马料，往南走了。'],
      [R, '往南就是回家。把寨门的灯点上，点到他回来为止。'],
    ], { banner: '第三章 · 屠重山', effects: [flag('yg3', 1), { k: 'join', gen: 18 }, begin('yg3c')] }),
    scene('yg3a_done', '认账', [
      [N, '两边在雪线上碰头。屠磐解了刀，背出了三百个数。他不知道名字，只好一个一个地数。数到一百多，对面有人开始替他报名字。'],
      [18, '哥。'],
      [R, '瘦了。……马喂得不错。'],
    ], { effects: [begin('yg4')] }),
    scene('yg3b_done', '接人', [
      [18, '哥，你不该打过来。他们本来过了冬，就要放我了。'],
      [R, '你怎么知道？'],
      [18, '管马的人给我缝了件新袄。放人之前，才做新袄。'],
      [N, '屠磐看着那件袄，很久没有说话。'],
    ], { effects: [begin('yg4')] }),
    scene('yg3c_done', '两行字', [
      [N, '石壁上多了一行外族人的数目：“玄霜，三百。”刻字的手艺不好，歪歪扭扭，是族长自己刻的。'],
      [R, '从前只刻自家的。往后，欠别人的也刻。'],
    ], { effects: [begin('yg4')] }),
    scene('yg3_fail', '没有接到', [
      [N, '人没有接回来。寨门口的灯点了一冬，油是各家轮着添的。'],
      [R, '他认得路。灯别灭就行。'],
    ], { effects: [begin('yg4')] }),
    scene('yg4_s', '山下的火把', [
      [104, '山下有火把。{foe}的人，数不清，朝{city}去了。'],
      [35, '来得正好！'],
      [47, '不好。渠口就在城外，他们若断了渠，不用攻城。'],
      [R, '人可以退，渠不能退。都给我站到水边去。'],
    ], { banner: '第四章 · 守渠' }),
    scene('yg4_done', '水没停', [
      [N, '一夜过去，城外躺了许多人，水照样从他们中间流过去，流进田里。'],
      [104, '我射中了十四个。最后一个掉进渠里，我又下去把他拉上来了。'],
      [R, '做得对。水是拿来喝的。'],
    ], { effects: [go('yg5')] }),
    scene('yg4_fail', '断流', [
      [N, '渠断了。水退下去，露出渠底，石缝里还嵌着一把天衡年间的锤头。'],
      [R, '锤头还能用。拔出来，再修。'],
    ], { effects: [go('yg5')] }),
    scene('yg5', '刻什么', [
      [N, '石壁快刻满了，只剩最上头一块，要搭梯子才够得着。族里的规矩，这一块留给族长，刻他这辈子做成的一件事。'],
      [35, '刻“岩骨不退”！'],
      [47, '刻“某年起，无人饿死”。'],
      [38, '两个都刻，地方不够。'],
      [R, '我不识字。你们写好了告诉我念什么，我来定。'],
    ], {
      banner: '第五章 · 石壁',
      choices: [
        { id: 'fed', label: '“某年起，无人饿死。”', hint: '终章：六年之内占有 6 城、农业总和较今增加 600，且民忠不低于 66。', effects: [flag('yg5', 1), { k: 'loyalty', gen: 47, v: 10 }, { k: 'cityLoyalty', v: 6 }, begin('yg5a')] },
        { id: 'stand', label: '“岩骨不退。”', hint: '终章：六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', effects: [flag('yg5', 2), { k: 'loyalty', gen: 35, v: 10 }, { k: 'reserve', v: 2000 }, begin('yg5b')] },
      ],
    }),
    scene('yg_end_a', '终章 · 无人饿死', [
      [N, '那一年入冬，宣景明照例来报存粮。他说，够吃到开春后四十天。', { if: [mine(47)] }],
      [N, '那一年入冬，管仓的照例来报存粮：够吃到开春后四十天。', { if: [not(mine(47))] }],
      [R, '后？'],
      [N, '是后。'],
      [R, '……再说一遍。'],
      [N, '石壁最高处的字是族长自己爬上梯子刻的，六个字，错了两笔，没有人提。底下那片小字，再也没有往上长过。'],
    ], { banner: '结局：无人饿死', effects: [{ k: 'ending', id: 'yg_fed' }, { k: 'food', v: 8000 }, { k: 'allLoyalty', v: 10 }] }),
    scene('yg_end_b', '终章 · 岩骨不退', [
      [N, '岩骨的旗插到了平原上。山里人第一次在没有山的地方过夜，睡不着，搬了块大石头放在帐后，才觉得踏实。'],
      [35, '族长，九川都知道咱们不退了。'],
      [R, '知道就好。……叫他们明年春天，记得回去修渠。'],
      [N, '石壁上刻了“岩骨不退”，字很大。大字下面，又添了九行小字。'],
    ], { banner: '结局：岩骨不退', effects: [{ k: 'ending', id: 'yg_stand' }, { k: 'gold', v: 4000 }, { k: 'reserve', v: 2500 }] }),
    scene('yg_end_f', '终章 · 空着的石头', [
      [N, '期限过了，最上头那块石头还空着。梯子没有撤，靠在那里，孩子们拿它当瞭望台。'],
      [R, '空着好。往后他们自己来刻。'],
    ], { banner: '结局：空石', effects: [{ k: 'ending', id: 'yg_lost' }] }),
    scene('ygp1_s', '读书人的力气', [
      [47, '寨里的孩子没有一个识字，名字都是老人口口相传。我想办一座学堂，先教他们认石壁上的字。'],
      [R, '也教教我。……别说出去。'],
    ], { banner: '个人任务 · 宣景明《读书人的力气》' }),
    scene('ygp1_d', '三个字', [[47, '族长会写自己的名字了。他写了三遍，挑了最不歪的一张，揣进怀里。']]),
    scene('ygp1_f', '炭条', [[47, '学堂没盖起来，先拿炭条在石板上写。下雨就没了，也好，省石板。']]),
    scene('ygp2_s', '最大的石头', [
      [38, '寨墙东边那道口子，年年补，年年塌。给我人手，我把它彻底堵死。堵不死，我自己站那儿。'],
      [R, '你站那儿也挡不住风。去吧。'],
    ], { banner: '个人任务 · 厉峥《最大的石头》' }),
    scene('ygp2_d', '堵上了', [[38, '堵上了。用的就是族长当年搬错的那块石头，正好。']]),
    scene('ygp2_f', '漏风', [[38, '还漏风。我拿背顶了一夜，天亮发现顶错了地方。']]),
    scene('ygp3_s', '山那边', [
      [104, '我从没去过山那边。段大哥说那边一眼望出去全是平的，我不信。我想跟着队伍打一仗，亲眼看看。'],
      [72, '平的地方没处躲。先学会趴下。'],
    ], { banner: '个人任务 · 羿衡《山那边》' }),
    scene('ygp3_d', '真是平的', [[104, '真是平的。看着心慌。我射得比山里远，箭飞出去，半天才落地。']]),
    scene('ygp3_f', '还在山里', [[104, '还没出去。段大哥画了张图给我看，一条横线，说就是这样。']]),
  ],
  quests: [
    q({ id: 'yg1a', layer: 'main', title: '第一章 · 下山', desc: '八个月内攻取一城（{city}守备较弱），以其仓粮过冬。', target: { mode: 'weakEnemy' }, objectives: [{ t: 'citiesGain', n: 1 }], days: 270,
      onDone: [{ k: 'food', v: 4000 }, { k: 'exp', gen: 35, v: 150 }, go('yg1a_done')], onFail: [{ k: 'pop', v: -3000 }, go('yg1_fail')], doneText: '粮背上了山。', failText: '石壁上又添了小字。' }),
    q({ id: 'yg1b', layer: 'main', title: '第一章 · 搬石', desc: '十个月内，使全国农业总和较受命时增加 320。', objectives: [{ t: 'sum', key: 'farm', v: 320, gain: true }], days: 310,
      onDone: [{ k: 'food', v: 4000 }, { k: 'exp', gen: 47, v: 180 }, go('yg1b_done')], onFail: [{ k: 'pop', v: -3000 }, go('yg1_fail')], doneText: '石头底下是黑土。', failText: '石壁上又添了小字。' }),
    q({ id: 'yg2', layer: 'main', title: '第二章 · 通渠', desc: '修通旧渠。十四个月内使两座城的农业达到 380；若能攻取赤水上游的赤岭关，直接从渠首引水，也算修通。', objectives: [{ t: 'citiesStat', key: 'farm', v: 380, n: 2 }], alt: [{ t: 'own', city: 26 }], days: 420,
      onDone: [{ k: 'homeStat', key: 'farm', v: 80 }, { k: 'food', v: 2500 }, { k: 'cityLoyalty', v: 5 }, go('yg2_done')], onFail: [{ k: 'food', v: -1000 }, go('yg2_fail')], doneText: '水是凉的。', failText: '渠又塌了。' }),
    q({ id: 'yg3a', layer: 'main', title: '第三章 · 认账', desc: '一年内与玄霜盟停战（内政“人才与外交”赠礼求和），换屠重山归来。', objectives: [{ t: 'truceWith', faction: 0 }], alt: [{ t: 'recruited', gen: 18 }], days: 390,
      onDone: [{ k: 'handOver', gen: 18, to: -1 }, { k: 'exp', gen: 72, v: 180 }, go('yg3a_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('yg3_fail')], doneText: '有人替他报出了名字。', failText: '人没有接回来。' }),
    q({ id: 'yg3b', layer: 'main', title: '第三章 · 接人', desc: '十六个月内从玄霜盟手中夺下一城（首选{city}），把屠重山接回来。若一时到不了北地，先在别处连取两城，以地换人。', target: { mode: 'enemy', prefer: [10, 1, 0, 2, 11], f: 0 }, objectives: [{ t: 'captured', from: 0, n: 1 }], alt: [{ t: 'citiesGain', n: 2 }, { t: 'recruited', gen: 18 }], days: 480,
      onDone: [{ k: 'handOver', gen: 18, to: -1 }, { k: 'exp', gen: 35, v: 200 }, go('yg3b_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('yg3_fail')], doneText: '他穿着一件新袄。', failText: '人没有接回来。' }),
    q({ id: 'yg3c', layer: 'main', title: '第三章 · 归家', desc: '兄弟重聚，不能让他再饿着。十个月内，使全国粮储较受命时增加 4000 石。', objectives: [{ t: 'food', v: 4000, gain: true }], days: 330,
      onDone: [{ k: 'exp', gen: 18, v: 250 }, { k: 'loyalty', gen: 18, v: 10 }, go('yg3c_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('yg3_fail')], doneText: '石壁上多了一行外族人的数目。', failText: '灯点了一冬。' }),
    q({ id: 'yg4', layer: 'main', title: '第四章 · 守渠', desc: '{foe}引兵来断渠，直扑{city}。守住它：敌军退去，或熬过四个月。', objectives: [{ t: 'own', city: -1 }], holdCity: true, days: 120, onStart: [{ k: 'warparty', from: -2 }, go('yg4_s')],
      onDone: [{ k: 'exp', gen: 104, v: 200 }, { k: 'exp', gen: 38, v: 200 }, { k: 'gold', v: 1500 }, go('yg4_done')], onFail: [{ k: 'homeStat', key: 'farm', v: -80 }, go('yg4_fail')], doneText: '水没有停。', failText: '渠断了。' }),
    q({ id: 'yg5a', layer: 'main', title: '终章 · 无人饿死', desc: '六年之内占有 6 城，农业总和较受命时增加 600，且各城民忠不低于 66（最早于受命一年半后结算，届时须全部具备）。', objectives: [{ t: 'cities', n: 6 }, { t: 'sum', key: 'farm', v: 600, gain: true }, { t: 'allLoyalty', v: 66 }], minDays: 540, days: 2160, onDone: [go('yg_end_a')], onFail: [go('yg_end_f')], doneText: '小字再也没有往上长。', failText: '石头还空着。' }),
    q({ id: 'yg5b', layer: 'main', title: '终章 · 不退', desc: '六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', objectives: [{ t: 'cities', n: 7, plus: 3 }], days: 2160, onDone: [go('yg_end_b')], onFail: [go('yg_end_f')], doneText: '岩骨的旗插到了平原上。', failText: '石头还空着。' }),
    q({ id: 'ygp1', layer: 'personal', title: '宣景明《读书人的力气》', desc: '建成一座二级书院。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], days: 480, startAfterDays: 240, requires: 47,
      onStart: [go('ygp1_s')], onDone: [{ k: 'exp', gen: 47, v: 240 }, { k: 'loyalty', gen: 47, v: 12 }, go('ygp1_d')], onFail: [go('ygp1_f')], doneText: '族长会写自己的名字了。', failText: '先拿炭条写。' }),
    q({ id: 'ygp2', layer: 'personal', title: '厉峥《最大的石头》', desc: '使{city}的城防达到 380。', target: { mode: 'own', prefer: [32, 24, 25] }, objectives: [{ t: 'stat', city: -1, key: 'wall', v: 380 }], alt: [{ t: 'citiesStat', key: 'wall', v: 380, n: 2 }], days: 420, startAfterDays: 90, requires: 38,
      onStart: [go('ygp2_s')], onDone: [{ k: 'exp', gen: 38, v: 240 }, { k: 'loyalty', gen: 38, v: 10 }, go('ygp2_d')], onFail: [go('ygp2_f')], doneText: '口子堵上了。', failText: '还漏风。' }),
    q({ id: 'ygp3', layer: 'personal', title: '羿衡《山那边》', desc: '羿衡亲自击破 400 名敌兵。', objectives: [{ t: 'kills', gen: 104, n: 400 }], days: 420, startAfterDays: 150, requires: 104,
      onStart: [go('ygp3_s')], onDone: [{ k: 'exp', gen: 104, v: 260 }, { k: 'loyalty', gen: 104, v: 10 }, go('ygp3_d')], onFail: [go('ygp3_f')], doneText: '真是平的。', failText: '图上只有一条横线。' }),
  ],
  endings: [{ id: 'yg_fed', faction: 8, code: 1, name: '无人饿死' }, { id: 'yg_stand', faction: 8, code: 2, name: '岩骨不退' }, { id: 'yg_lost', faction: 8, code: 3, name: '空石' }],
};

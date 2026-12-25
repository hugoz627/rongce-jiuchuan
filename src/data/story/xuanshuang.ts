/** 玄霜盟 ·《冬不相攻》：盟约政治。重点在过冬、借道、旧仇与十七部的向心力。 */
import { FactionStory, N, R, alive, begin, flag, go, mine, mkQuest, not, scene } from './types';

const q = mkQuest(0);
export const xuanshuang: FactionStory = {
  faction: 0, name: '冬不相攻', theme: '十七部同守一约：先过冬，再借路，最后面对那三百个冻死的人', prologue: 'xs0',
  scenes: [
    scene('xs0', '序 · 早雪', [
      [N, '霜陨关外，第一场雪比往年早了二十日。十七部的头人依旧例来到盟主帐前议冬，靴底的冰碴子化了一地，没有人先开口。'],
      [45, '各部报来的存粮，三部是实数，六部少报，余下八部没有报。'],
      [R, '少报的，是怕盟里拿他们的粮。不报的，是已经没有粮了。'],
      [17, '十二年前那个冬天，也是八部没有报。'],
      [R, '所以今年先不议打仗。把粮攒出来，谁家的灶先冷，先送谁家。'],
    ], { banner: '主线《冬不相攻》', effects: [begin('xs1')] }),
    scene('xs1_done', '灶火未冷', [
      [45, '清点完了。十七部的灶，今冬没有一口是冷的。'],
      [75, '北边那几部送来一张鹿皮，上头按了手印。他们不会写字，说这就是谢了。'],
      [R, '收好。盟约最早也只是一张按了手印的皮子。'],
    ], { effects: [go('xs2')] }),
    scene('xs1_fail', '雪埋灶门', [
      [N, '开春化雪，最北两部的营地里，有七座帐篷再没有升起烟。'],
      [45, '人数……我记下了。比那年少，可也不是没有。'],
      [R, '念给我听。一个一个念。'],
    ], { effects: [go('xs2')] }),
    scene('xs2', '南路', [
      [N, '北地自己种不出足够的粮。往南只有一条路：过西岭，山后才是产粮的河谷。西岭在苍岚国手里。'],
      [100, '西岭往南就是岩骨部。十二年前他们劫了我们的冬粮，三百口人冻死在等粮的路上。盟主说这笔账记着。记到哪一年算完？'],
      [R, '账要算，路也得有。苍岚的岑远岚守着粮仓，不爱惹事，却也不傻。这封信怎么写，他就会怎么回。'],
      [17, '客气地写，各部会说盟里软了；硬着写，苍岚就多一个理由把关门修厚。'],
    ], {
      banner: '第二章 · 借道', alt: [{ when: [not(alive(2))], id: 'xs2_none' }],
      choices: [
        { id: 'trade', label: '以寒铁换路，写明有借有还', hint: '须与苍岚国缔结停战（内政“人才与外交”赠礼求和）。达奚昂会觉得丢脸。', effects: [flag('xs2', 1), { k: 'loyalty', gen: 100, v: -8 }, begin('xs2a')] },
        { id: 'demand', label: '索粮三千，借道不必多问', hint: '苍岚不会答应。须从苍岚国手中夺下一城，把路打开。', effects: [flag('xs2', 2), { k: 'loyalty', gen: 100, v: 8 }, { k: 'breakTruce', faction: 2 }, begin('xs2b')] },
      ],
    }),
    scene('xs2_none', '西岭易主', [
      [N, '信使走到西岭脚下又折了回来：苍岚国的旗已经不在关上了。守关的换了人，见到霜川来客，先关门，再放箭。'],
      [R, '岑远岚在的时候，好歹还有个能写信的人。'],
      [17, '路没人借，就只能自己去看一看。'],
    ], { banner: '第二章 · 借道', effects: [begin('xs2c')] }),
    scene('xs2_open', '山后的炊烟', [
      [N, '第一支南下的马队翻过山口，带回来的不只是粮，还有一句山民的话：“你们也有人冻死过？我们那年是饿死的。”'],
      [100, '他们说的话，也能信？'],
      [R, '先记着。信不信，等见到人再说。'],
    ], { effects: [go('xs3')] }),
    scene('xs2_shut', '关门', [
      [N, '南路没有打开。马队在雪线上等了两个月，把带去换粮的铁又驮了回来。'],
      [45, '各部开始各走各的路了。有两部私下去跟碧潮盟的船换盐。'],
      [R, '让他们换。盟约只说不许相攻，没说不许找活路。'],
    ], { effects: [go('xs3')] }),
    scene('xs3', '喂马的人', [
      [N, '北辰城的马厩里，有个岩骨人喂了十二年的马。他是屠磐的亲弟弟屠重山，当年断后被俘。没有人杀他，也没有人同他说话。'],
      [18, '你们只记得丢了三百人。那年旧渠断了水，我们山里一粒粮都没收上来，先死的是孩子，后来是老人。我哥哥下山之前，把每个人的名字都刻在石头上。'],
      [N, '屠重山讲起断水那年山里饿死的人，讲得很慢，一个名字一个名字地数。', { if: [not(mine(18))] }],
      [100, '他们有名字，我们的人就没有？'],
      [R, '都有。所以今天得选一条路，不能再拖到明年了。'],
    ], {
      banner: '第三章 · 三百人', alt: [{ when: [not(alive(8))], id: 'xs3_none' }],
      choices: [
        { id: 'war', label: '问罪：岩骨部须以城池偿命', hint: '从岩骨部夺下两城。达奚昂等主战诸部归心。', effects: [flag('xs3', 1), { k: 'loyalty', gen: 100, v: 12 }, { k: 'breakTruce', faction: 8 }, begin('xs3a')] },
        { id: 'swap', label: '送屠重山归山，换一纸互不相劫之约', hint: '屠重山被送还，与岩骨部停战三年。达奚昂可能带部众离去；须安抚各城民心。', effects: [flag('xs3', 2), { k: 'handOver', gen: 18, to: 8 }, { k: 'truce', faction: 8, months: 36 }, { k: 'leaveIf', gen: 100, below: 78, else: -15 }, begin('xs3b')] },
      ],
    }),
    scene('xs3_none', '无人可问', [
      [N, '南边传来消息：岩骨部已经散了，山上的石头被新来的人推下沟去垫了路。'],
      [18, '石头上刻着名字。垫了路，就没人念了。'],
      [R, '仇家没了，那三百人还是三百人。把他们山里逃出来的人收下吧，别问从前。'],
    ], { banner: '第三章 · 三百人', effects: [flag('xs3', 2), { k: 'pop', v: 5000 }, begin('xs3b')] }),
    scene('xs3a_done', '石上的名字', [
      [N, '岩骨部退出两城。霜川的兵在山壁上找到了那片刻字，密密麻麻，最后一行是十二年前的冬天。'],
      [100, '……比我们多。'],
      [R, '找个识字的，把我们那三百人也刻上去。刻在旁边。'],
    ], { effects: [begin('xs4a')] }),
    scene('xs3a_fail', '山不退', [
      [17, '山里人不肯退。再打下去，今年冻死的就不止三百了。'],
      [R, '收兵。告诉各部，是我算错了。'],
    ], { effects: [begin('xs4a')] }),
    scene('xs3b_done', '约书', [
      [N, '岩骨部送来的约书上没有字，只有一枚拇指印和一小袋麦种。来人说，屠磐在渠口坐了一夜。'],
      [75, '麦种我种下了。霜川种不活多少，活几株是几株。'],
      [R, '活一株，也是活的。'],
    ], { effects: [begin('xs4b')] }),
    scene('xs3b_fail', '帐中低语', [
      [45, '各部私下在说，盟主拿死人换了活人的方便。话很难听，可不是没有道理。'],
      [R, '有道理的话，就该当面听。请他们来。'],
    ], { effects: [begin('xs4b')] }),
    scene('xs4', '冰上再盟', [
      [N, '又一个冬天。十七部在封冻的河面上立起一块新石，要重刻盟约。谁来执这支笔，各部各有打算。'],
      [17, '盟主若把位子定下来传给自家人，往后省了许多争执，也省了许多人心。'],
      [75, '我是义父从雪里抱回来的，算不上谁家的人。这话我说最合适：盟约里从来没有“世袭”两个字。'],
      [R, '一杆旗，走得快；十七双手，走得稳。北地这些年，快过，也稳过。'],
    ], {
      banner: '第四章 · 再盟',
      choices: [
        { id: 'banner', label: '并十七部为一军，霜旗南指', hint: '全军归于一旗，兵力立增。终章须占有 10 座城池。', effects: [flag('xs4', 1), { k: 'reserve', v: 2500 }, { k: 'loyalty', gen: 17, v: -10 }, { k: 'loyalty', gen: 100, v: 10 }, begin('xs5a')] },
        { id: 'oath', label: '照旧共推盟主，把约刻得更宽', hint: '各部与诸侯都可入约。终章须守住 6 城、同时与两家停战、民忠 68 以上。', effects: [flag('xs4', 2), { k: 'cityLoyalty', v: 8 }, { k: 'loyalty', gen: 17, v: 10 }, { k: 'loyalty', gen: 75, v: 8 }, begin('xs5b')] },
      ],
    }),
    scene('xs4_hurt', '缺口', [
      [N, '石头立起来了，十七个位子空着三个。没有人问是谁没来。'],
      [R, '先刻。留三行空着。'],
    ], { effects: [go('xs4')] }),
    scene('xs_end_a', '终章 · 霜旗南指', [
      [N, '霜旗插过了大河。南方的城头第一次在盛夏看见那面白底蓝纹的旗，都说摸上去是凉的。'],
      [45, '各部如今只听一个号令。快是真快。只是议冬的帐子，今年没有搭。'],
      [R, '十七把椅子还在库里。别劈了当柴。'],
      [N, '后来北地的老人说起那几年，总要分两段讲：有椅子的时候，和没有椅子的时候。'],
    ], { banner: '结局：霜旗南指', effects: [{ k: 'ending', id: 'xs_banner' }, { k: 'gold', v: 5000 }, { k: 'reserve', v: 1500 }] }),
    scene('xs_end_b', '终章 · 盟约长存', [
      [N, '冰上的石头刻满了，第十八行是外族人的名字。约书添了一条：凡入约者，冬日互通有无，不得见死不救。'],
      [75, '今年的名册，各部报的都是实数。我核了两遍，没敢信。'],
      [R, '再核一遍。然后把灯点上，叫他们进来吃饭。'],
      [N, '那年冬天很长，没有人冻死。史官觉得不值得记，是严清霜自己写进册子里的。', { if: [mine(75)] }],
    ], { banner: '结局：盟约长存', effects: [{ k: 'ending', id: 'xs_oath' }, { k: 'food', v: 6000 }, { k: 'allLoyalty', v: 10 }] }),
    scene('xs_end_f', '终章 · 盟散', [
      [N, '期限到了，愿望没有。各部陆续拔帐，走之前都来帐前磕了头，没有一家说重话。'],
      [R, '盟散了，约还在。冬不相攻，这一条，谁走到哪里都记着。'],
    ], { banner: '结局：盟散约存', effects: [{ k: 'ending', id: 'xs_lost' }] }),
    // 个人
    scene('xsp1_s', '雪夜名册', [
      [75, '霜陨关一带有几十户，名册上从来没有他们。我想亲自去一趟，带粮去，把名字一个个记回来。'],
      [R, '路不好走。带够粮，也带够墨。'],
    ], { banner: '个人任务 · 严清霜《雪夜名册》' }),
    scene('xsp1_d', '多出来的一页', [[75, '名册厚了一页。有个老婆婆不肯说名字，说怕记了就要征税。我写的是“不肯说名字的婆婆”。'], [R, '很好。就这么记。']]),
    scene('xsp1_f', '空白页', [[75, '去晚了。那几户的帐篷还在，人不在了。这一页，我空着。']]),
    scene('xsp2_s', '冰面', [
      [100, '我弟弟就在那三百人里。我不要盟主替我讨，我自己去讨。给我一季，我用敌人的刀来换他的坟。'],
      [R, '坟要立，人也要回来。'],
    ], { banner: '个人任务 · 达奚昂《冰面》' }),
    scene('xsp2_d', '七尺木', [[100, '坟立好了。站在跟前，倒不知道该说什么。'], [17, '说你今天吃了什么。我每年都这么说。']]),
    scene('xsp2_f', '刀还在鞘里', [[100, '仗没打成，木头也还没刻。是我的话说大了。']]),
    scene('xsp3_s', '旧甲', [
      [17, '我这副甲穿了三十年，再穿就是笑话了。辛无痕那小子箭射得准，就是心浮。等他沉得住气，甲给他。'],
      [115, '老爷子，那甲比我还重。'],
    ], { banner: '个人任务 · 骆承钧《旧甲》' }),
    scene('xsp3_d', '传甲', [[17, '站直。……嗯，肩这里要改一改。改甲别找铁匠，找我。'], [115, '是。']]),
    scene('xsp3_f', '挂回墙上', [[17, '不急。墙上挂着，也比穿在笑话身上强。']]),
  ],
  quests: [
    q({ id: 'xs1', layer: 'main', title: '第一章 · 冬粮', desc: '十七部报不出实数，说明粮已不够。八个月内，使全国粮储较受命时增加 5000 石。六月、十月收获，开发农业、少养闲兵都有用。', objectives: [{ t: 'food', v: 5000, gain: true }], days: 270,
      onDone: [{ k: 'cityLoyalty', v: 5 }, { k: 'exp', gen: 45, v: 120 }, { k: 'loyalty', gen: 75, v: 5 }, go('xs1_done')], onFail: [{ k: 'pop', v: -3000 }, { k: 'cityLoyalty', v: -5 }, go('xs1_fail')], doneText: '灶火未冷。', failText: '有七座帐篷没有再升起烟。' }),
    q({ id: 'xs2a', layer: 'main', title: '第二章 · 以铁换路', desc: '与苍岚国缔结停战，借得西岭之路。可在内政“人才与外交”页赠礼求和，一次不成可再试。', objectives: [{ t: 'truceWith', faction: 2 }], alt: [{ t: 'own', city: 16 }], days: 180,
      onDone: [{ k: 'food', v: 4000 }, { k: 'gold', v: 800 }, go('xs2_open')], onFail: [{ k: 'loyalty', gen: 100, v: -5 }, go('xs2_shut')], doneText: '西岭开了门，寒铁换来了粮。', failText: '苍岚始终没有松口。' }),
    q({ id: 'xs2b', layer: 'main', title: '第二章 · 叩关', desc: '苍岚国拒绝了三千石的要求。从苍岚国手中夺下一城（首选{city}），把南路打开。', objectives: [{ t: 'captured', from: 2, n: 1 }], alt: [{ t: 'fallen', f: 2, n: 2 }], target: { mode: 'enemy', prefer: [8, 9, 16], f: 2 }, days: 420,
      onDone: [{ k: 'food', v: 3000 }, { k: 'exp', gen: 100, v: 150 }, go('xs2_open')], onFail: [{ k: 'allLoyalty', v: -3 }, go('xs2_shut')], doneText: '南路打开了。', failText: '西岭的关门比冰还硬。' }),
    q({ id: 'xs2c', layer: 'main', title: '第二章 · 探路', desc: '西岭已易主，无人可借路。攻取{city}，或任取两城，在南边立住脚。', objectives: [{ t: 'own', city: -1 }], alt: [{ t: 'citiesGain', n: 2 }], target: { mode: 'enemy', prefer: [8, 9, 11, 3] }, days: 420,
      onDone: [{ k: 'food', v: 3000 }, go('xs2_open')], onFail: [go('xs2_shut')], doneText: '在山南立住了脚。', failText: '马队退回雪线以北。' }),
    q({ id: 'xs3a', layer: 'main', title: '第三章 · 问罪', desc: '从岩骨部手中夺下两城，为十二年前的三百人讨一个说法。', objectives: [{ t: 'captured', from: 8, n: 2 }], alt: [{ t: 'fallen', f: 8, n: 3 }], target: { mode: 'enemy', f: 8 }, days: 720,
      onDone: [{ k: 'gold', v: 2000 }, { k: 'loyalty', gen: 100, v: 8 }, go('xs3a_done')], onFail: [{ k: 'cityLoyalty', v: -4 }, go('xs3a_fail')], doneText: '岩骨退出两城。', failText: '山不退，人先疲了。' }),
    q({ id: 'xs3b', layer: 'main', title: '第三章 · 安帐', desc: '送走仇人的弟弟，帐中怨言四起。让所有己方城池民忠达到 72 以上（内政“安民”）。', objectives: [{ t: 'allLoyalty', v: 72 }], days: 300,
      onDone: [{ k: 'gold', v: 1500 }, { k: 'loyalty', gen: 17, v: 6 }, go('xs3b_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('xs3b_fail')], doneText: '怨言渐息。', failText: '低语没有停。' }),
    q({ id: 'xs4a', layer: 'main', title: '第四章 · 回马', desc: '{foe}的人马趁雪来袭，直扑{city}。守住它：敌军退去，或熬过四个月。', objectives: [{ t: 'own', city: -1 }], holdCity: true, days: 120, onStart: [{ k: 'warparty', from: 8 }],
      onDone: [{ k: 'exp', gen: 17, v: 150 }, { k: 'gold', v: 1200 }, go('xs4')], onFail: [{ k: 'allLoyalty', v: -5 }, go('xs4_hurt')], doneText: '雪地里留下了来人的旗。', failText: '城丢了，议盟的位子也空了三个。' }),
    q({ id: 'xs4b', layer: 'main', title: '第四章 · 烽燧', desc: '约书挡不住别家的刀。使三座城的城防达到 380 以上，让十七部看见盟里有能力护住他们。', objectives: [{ t: 'citiesStat', key: 'wall', v: 380, n: 3 }], days: 300,
      onDone: [{ k: 'exp', gen: 45, v: 120 }, { k: 'reserve', v: 800 }, go('xs4')], onFail: [{ k: 'cityLoyalty', v: -3 }, go('xs4_hurt')], doneText: '烽燧连成一线。', failText: '石料没有运齐。' }),
    q({ id: 'xs5a', layer: 'main', title: '终章 · 霜旗南指', desc: '十七部并为一军。六年之内，占有至少 8 座城池，且较受命时再拓 3 城。', objectives: [{ t: 'cities', n: 8, plus: 3 }], days: 2160, onDone: [go('xs_end_a')], onFail: [go('xs_end_f')], doneText: '霜旗过了大河。', failText: '旗举得太久，手先冷了。' }),
    q({ id: 'xs5b', layer: 'main', title: '终章 · 刻石', desc: '六年之内，占有至少 6 城，同时与两家势力停战，且各城民忠不低于 66（最早于受命一年半后结算，届时须全部具备）。', objectives: [{ t: 'cities', n: 6 }, { t: 'truces', n: 2 }, { t: 'allLoyalty', v: 66 }], minDays: 540, days: 2160, onDone: [go('xs_end_b')], onFail: [go('xs_end_f')], doneText: '约刻成了。', failText: '石头刻到一半，人散了。' }),
    q({ id: 'xsp1', layer: 'personal', title: '严清霜《雪夜名册》', desc: '让严清霜前往{city}，并向该城运入至少 1500 石粮。', target: { mode: 'own', prefer: [0, 2, 10] }, objectives: [{ t: 'genAt', gen: 75, city: -1 }, { t: 'delivered', city: -1, food: 1500 }], alt: [{ t: 'citiesStat', key: 'farm', v: 420, n: 3 }], days: 300, startAfterDays: 90, requires: 75,
      onStart: [go('xsp1_s')], onDone: [{ k: 'exp', gen: 75, v: 220 }, { k: 'loyalty', gen: 75, v: 10 }, { k: 'pop', v: 2500 }, go('xsp1_d')], onFail: [{ k: 'loyalty', gen: 75, v: -5 }, go('xsp1_f')], doneText: '名册厚了一页。', failText: '去晚了。' }),
    q({ id: 'xsp2', layer: 'personal', title: '达奚昂《冰面》', desc: '一年之内，达奚昂亲自击破 700 名敌兵。', objectives: [{ t: 'kills', gen: 100, n: 700 }], days: 420, startAfterDays: 150, requires: 100,
      onStart: [go('xsp2_s')], onDone: [{ k: 'exp', gen: 100, v: 260 }, { k: 'loyalty', gen: 100, v: 12 }, go('xsp2_d')], onFail: [{ k: 'loyalty', gen: 100, v: -8 }, go('xsp2_f')], doneText: '弟弟的坟立好了。', failText: '话说大了。' }),
    q({ id: 'xsp3', layer: 'personal', title: '骆承钧《旧甲》', desc: '使辛无痕升到 9 级（练兵、出战均可得经验），接下骆承钧的旧甲。', objectives: [{ t: 'level', gen: 115, v: 9 }], days: 540, startAfterDays: 240, requires: 17, when: [mine(115)],
      onStart: [go('xsp3_s')], onDone: [{ k: 'exp', gen: 115, v: 200 }, { k: 'loyalty', gen: 115, v: 10 }, { k: 'loyalty', gen: 17, v: 8 }, go('xsp3_d')], onFail: [go('xsp3_f')], doneText: '甲有了新主人。', failText: '甲还挂在墙上。' }),
  ],
  endings: [{ id: 'xs_banner', faction: 0, code: 1, name: '霜旗南指' }, { id: 'xs_oath', faction: 0, code: 2, name: '盟约长存' }, { id: 'xs_lost', faction: 0, code: 3, name: '盟散约存' }],
};

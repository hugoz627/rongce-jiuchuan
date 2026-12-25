/** 栖云观 ·《云散》：不下山的人被山下找上门。重点在阵守、调停、择徒与遗令石碑。 */
import { FactionStory, N, R, begin, flag, go, mine, mkQuest, not, scene } from './types';

const q = mkQuest(9);
export const qiyun: FactionStory = {
  faction: 9, name: '云散', theme: '天衡崩解那夜，他只答了一个“散”字；如今要在有生之年，学会说第二个字', prologue: 'qy0',
  scenes: [
    scene('qy0', '序 · 敲山门', [
      [N, '栖云观的山门从不落闩，也许多年没有人在夜里敲过。这一夜有人敲了整整一宿。开门看时，是三百多个从山下逃上来的人，敲门的那个手已经破了。'],
      [48, '师父，观里的米，是照四十个人备的。'],
      [120, '山下三路兵马在抢粮，再往上十里就到山门。弟子请命封山，一个也不放进来，一个也不放出去。'],
      [R, '山门没有闩，拿什么封？……先煮饭。水多放些，不够的，从我那份里匀。'],
      [96, '师父，您那份昨天就匀出去了。'],
    ], { banner: '主线《云散》', effects: [{ k: 'pop', v: 3000 }, { k: 'food', v: -800 }, begin('qy1')] }),
    scene('qy1_done', '四十个人的锅', [
      [N, '秋天，观后的坡地收了第一茬谷。上山避难的人里有会种地的，把道士们笑了一个夏天。'],
      [96, '他们说我插的秧像喝醉了。'],
      [R, '稻子不看样子。你去看看，结穗了没有。'],
    ], { effects: [go('qy2')] }),
    scene('qy1_fail', '下山的人', [
      [N, '粮不够，有人趁夜下了山，留了张字条：不好意思再吃了。'],
      [R, '去追。带着饭去追。'],
    ], { effects: [go('qy2')] }),
    scene('qy2', '石碑', [
      [N, '{@48?应怀瑾|观中弟子}从九曲城旧库的石碑上拓回一张纸。拓文只有两行：“凡统一九川者，当与民休息，三十年不征重税。”落款是天衡末帝，日子是崩解之夜。'],
      [48, '师父，那一夜来问卦的人，就是他吧。'],
      [R, '……是。他问，天下还能不能聚。我答了一个“散”字。他回去，刻了这个。'],
      [55, '各家诸侯都在找这道遗令，说得之者可号令九川。拓文若是传出去，人人都会来抢石头；若不传，又只有我们知道。'],
      [120, '石头在，刀就会来。依弟子看，先埋起来。'],
      [48, '写给天下人的话，怎么能埋。'],
    ], {
      banner: '第二章 · 拓文',
      choices: [
        { id: 'open', label: '公开：抄一千份，贴到每一处渡口', hint: '民忠大涨，裘镇岳忧虑。诸侯必来窥伺，须守住来犯之敌。', effects: [flag('qy2', 1), { k: 'cityLoyalty', v: 8 }, { k: 'loyalty', gen: 48, v: 10 }, { k: 'loyalty', gen: 120, v: -8 }, begin('qy2a')] },
        { id: 'seal', label: '封存：等有人配得上读它', hint: '应怀瑾失望。须把两座城的城防修到 400，护住旧库。', effects: [flag('qy2', 2), { k: 'loyalty', gen: 48, v: -10 }, { k: 'loyalty', gen: 120, v: 10 }, begin('qy2b')] },
      ],
    }),
    scene('qy2a_done', '一千份', [
      [N, '来抢石碑的兵退了。退兵里有几十个人没有走，坐在碑前，一个字一个字地认。'],
      [55, '有人问我，“休息”两个字怎么讲。我说，就是坐下来。他就坐下了。'],
    ], { effects: [go('qy3')] }),
    scene('qy2b_done', '石库', [
      [120, '旧库里外加了三道墙。弟子在最里头那道上留了个孔，光照得进去。'],
      [R, '为何留孔？'],
      [120, '师兄说得也有理。埋是埋了，总不能让它瞎着。'],
    ], { effects: [go('qy3')] }),
    scene('qy2_fail', '缺字', [
      [N, '乱兵走后，石碑缺了一角，正好少了“三十年”的“三”字。'],
      [R, '十年也好。……一年也好。先贴上吧。'],
    ], { effects: [go('qy3')] }),
    scene('qy3', '请帖', [
      [N, '观主写了请帖，请诸侯到九曲城喝一次茶。他给山外写过不少信，却从没给诸侯写过，不知道该用什么称呼，便一律写作“某处的孩子”。'],
      [96, '师父，阙盟主五十多岁了。', { if: [{ g: 'alive', f: 0 }] }],
      [R, '他来听阵图那年十九，坐不住，总看窗外的雪。'],
      [48, '他们会来吗？'],
      [R, '来不来，茶总要先烧上。'],
    ], { banner: '第三章 · 会盟', effects: [begin('qy3')] }),
    scene('qy3_done', '九曲茶会', [
      [N, '来的人比帖子少，坐下来的又比来的人少。茶换了三道，没有人先开口。最后谷无咎说：“诸位都不说话，那老朽就当是答应了。”'],
      [105, '我在楼上张了一下午的弓，手都酸了。没有用上，真好。'],
      [N, '茶会散后，约书上只有一句话：谁家先动刀，谁家来洗这次的茶碗。'],
    ], { effects: [go('qy4')] }),
    scene('qy3_fail', '凉茶', [
      [N, '茶凉了，又烧；烧了，又凉。日落时只来了一个人，是问路的。'],
      [R, '给他盛一碗。茶不是白烧的。'],
    ], { effects: [go('qy4')] }),
    scene('qy4', '衣钵', [
      [N, '入秋以后，观主上台阶要歇两回。他把阵图取出来晒，晒的时候叫来了两个弟子。'],
      [R, '我教了你们同一套阵。怀瑾拿它看天下，镇岳拿它守山门。都没有错。可是图只有一份。'],
      [48, '弟子以为，阵在山上，护四十人；阵在山下，护四万人。'],
      [120, '弟子以为，山门都守不住的人，就不要说四万。'],
      [96, '……能不能抄两份？'],
      [R, '图可以抄。山，只有一座。'],
    ], {
      banner: '第四章 · 择徒',
      choices: [
        { id: 'yhj', label: '传应怀瑾：把阵带下山去', hint: '须建成二级书院，广授阵法。裘镇岳忠诚下降。终章宜出山。', effects: [flag('qy4', 1), { k: 'exp', gen: 48, v: 300 }, { k: 'loyalty', gen: 48, v: 15 }, { k: 'loyalty', gen: 120, v: -12 }, begin('qy4a')] },
        { id: 'qzy', label: '传裘镇岳：把山守成一座山', hint: '须建成二级兵营。应怀瑾忠诚下降。终章宜阵守。', effects: [flag('qy4', 2), { k: 'exp', gen: 120, v: 300 }, { k: 'loyalty', gen: 120, v: 15 }, { k: 'loyalty', gen: 48, v: -12 }, begin('qy4b')] },
      ],
    }),
    scene('qy4a_done', '山下的讲席', [
      [48, '第一天来了一百多人，一半是来避雨的。雨停了，走了三十个。'],
      [R, '走了三十，留下的就是七十多。我当年讲学，留下过两个。'],
    ], { effects: [go('qy5')] }),
    scene('qy4b_done', '落闩', [
      [N, '栖云观的山门装上了闩。裘镇岳装好以后，试着推了推，又把它卸下来，靠在门边。', { if: [mine(120)] }],
      [N, '栖云观的山门装上了闩。装好以后，试着推了推，又把它卸下来，靠在门边。', { if: [not(mine(120))] }],
      [120, '有就行了。平时不用。'],
      [R, '你出师了。'],
    ], { effects: [go('qy5')] }),
    scene('qy4_fail', '未竟', [
      [N, '图晒了一秋，还没有交出去。夜里起风，吹走了一张，戴晓追出去二里地，抱了回来。', { if: [mine(96)] }],
      [N, '图晒了一秋，还没有交出去。', { if: [not(mine(96))] }],
      [R, '不急。……其实很急。'],
    ], { effects: [go('qy5')] }),
    scene('qy5', '第二个字', [
      [N, '冬至那夜，山下灯火连成一片。天衡崩解那夜，也是在这个位置，有人问他天下还能不能聚。'],
      [48, '师父，若是今夜再有人来问，您怎么答？'],
      [120, '不论怎么答，弟子都在门口。'],
      [R, '那年我只答了一个字，心里很得意，觉得自己看得透。后来才想明白，他要的不是卦，是有人陪他想一想办法。'],
      [R, '今夜没有人来问，那我自己问自己吧。'],
    ], {
      banner: '第五章 · 冬至',
      choices: [
        { id: 'guard', label: '答“守”。观下六城，一座也不让人熏黑', hint: '终章：六年之内，占有至少 6 城，且各城民忠不低于 62，并经得起两年。', effects: [flag('qy5', 1), { k: 'cityLoyalty', v: 6 }, { k: 'loyalty', gen: 120, v: 8 }, begin('qy5a')] },
        { id: 'gather', label: '答“聚”。老朽也该下一回山了', hint: '终章：六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', effects: [flag('qy5', 2), { k: 'reserve', v: 2000 }, { k: 'loyalty', gen: 48, v: 8 }, begin('qy5b')] },
      ],
    }),
    scene('qy_end_a', '终章 · 六城云海', [
      [N, '这几年里，山下换了几茬旗号，观下这几座城的炊烟没有断过一天。云海漫上来的时候，是白的。'],
      [96, '师父，云是白的。'],
      [R, '本来就是白的。'],
      [96, '前几年不是。前几年带着灰。'],
      [N, '老人没有说话，把手伸进云里，又拿出来看了看，像是在看有没有沾上什么。'],
    ], { banner: '结局：六城云海', effects: [{ k: 'ending', id: 'qy_guard' }, { k: 'food', v: 6000 }, { k: 'allLoyalty', v: 10 }] }),
    scene('qy_end_b', '终章 · 云下人间', [
      [N, '观主下山那天，走得很慢，见什么都要停下来问价钱。他不知道五十年里，一碗面涨了八倍。'],
      [48, '师父，前面就是渡口。拓文贴在那里，字都让人摸亮了。'],
      [R, '“当与民休息。”……我这辈子休息得太久了，该换他们了。'],
      [N, '据说那夜渡口的人看见一个老道士，对着石壁上的字，很认真地作了个揖，说了一句：“聚。”'],
    ], { banner: '结局：云下人间', effects: [{ k: 'ending', id: 'qy_gather' }, { k: 'gold', v: 5000 }, { k: 'reserve', v: 2000 }] }),
    scene('qy_end_f', '终章 · 云深', [
      [N, '期限到了。山上起了大雾，敲门声又响起来，只是听不清是从哪个方向传来的。'],
      [R, '把灯挂出去。听不清，就让他们看得见。'],
    ], { banner: '结局：云深', effects: [{ k: 'ending', id: 'qy_lost' }] }),
    scene('qyp1_s', '一箭', [
      [105, '映雪那丫头下山前，我教过她怎么听风。她总说师叔手太重。我也想下山走一趟，看看是不是真的重。'],
      [R, '你是想她了吧。'],
      [105, '……练箭。'],
    ], { banner: '个人任务 · 蓝既明《一箭》' }),
    scene('qyp1_d', '手轻了', [[105, '手是重了点。改过来了。给那丫头写了封信，写了四个字：风大加衣。']]),
    scene('qyp1_f', '听风', [[105, '还没下成山。在崖边听了几个月的风，听着听着就睡着了。']]),
    scene('qyp2_s', '送信的人', [
      [96, '师父写的信都是我送的。送了三年，没有一封有回信。我想练快一点，说不定是我送得太慢，人家等不及了。'],
      [R, '不是你慢。'],
      [96, '那我也想快一点。'],
    ], { banner: '个人任务 · 戴晓《送信的人》' }),
    scene('qyp2_d', '回信', [[96, '有回信了！就一行：“茶尚可。”师父看了好几遍，压在砚台底下了。']]),
    scene('qyp2_f', '在路上', [[96, '还在路上。鞋磨破了两双，路认得更熟了。']]),
    scene('qyp3_s', '注疏', [
      [55, '师父的阵图没有注，外人看不懂。我想用九曲城的旧库，把它一句一句注出来，用山下人听得懂的话。'],
      [R, '第一句怎么注？'],
      [55, '“阵者，站也。”就是说，大家都站好，别跑。'],
      [R, '……比我讲得好。'],
    ], { banner: '个人任务 · 冉清晖《注疏》' }),
    scene('qyp3_d', '别跑', [[55, '注完了。拿给守门的兵念，他听到第三句就说，懂了，跟插秧一样。']]),
    scene('qyp3_f', '注到一半', [[55, '注到“变阵”那一节卡住了。师父说，他自己也没想明白，叫我先空着。']]),
  ],
  quests: [
    q({ id: 'qy1', layer: 'main', title: '第一章 · 添锅', desc: '山门没有闩，人还会来。九个月内，使全国农业总和较受命时增加 260。', objectives: [{ t: 'sum', key: 'farm', v: 260, gain: true }], days: 280,
      onDone: [{ k: 'food', v: 2500 }, { k: 'cityLoyalty', v: 4 }, { k: 'exp', gen: 96, v: 120 }, go('qy1_done')], onFail: [{ k: 'pop', v: -2000 }, go('qy1_fail')], doneText: '观后的坡地收了第一茬谷。', failText: '有人趁夜下了山。' }),
    q({ id: 'qy2a', layer: 'main', title: '第二章 · 护碑', desc: '拓文传遍渡口，{foe}果然引兵来夺，直扑{city}。守住它：敌军退去，或熬过四个月。', target: { mode: 'own', prefer: [18, 17, 19] }, objectives: [{ t: 'own', city: -1 }], holdCity: true, days: 120, onStart: [{ k: 'warparty', from: -2 }],
      onDone: [{ k: 'exp', gen: 105, v: 200 }, { k: 'reserve', v: 1000 }, go('qy2a_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('qy2_fail')], doneText: '退兵里有人坐下来认字。', failText: '石碑缺了一角。' }),
    q({ id: 'qy2b', layer: 'main', title: '第二章 · 石库', desc: '一年内使两座城的城防达到 400，护住旧库里的石碑。', objectives: [{ t: 'citiesStat', key: 'wall', v: 400, n: 2 }], days: 390,
      onDone: [{ k: 'exp', gen: 120, v: 200 }, { k: 'gold', v: 1500 }, go('qy2b_done')], onFail: [{ k: 'cityLoyalty', v: -3 }, go('qy2_fail')], doneText: '最里那道墙上留了个孔。', failText: '石碑缺了一角。' }),
    q({ id: 'qy3', layer: 'main', title: '第三章 · 茶会', desc: '请诸侯坐下来。一年内同时与两家势力停战；若天下势力已不足，占有 8 城亦可。', objectives: [{ t: 'truces', n: 2 }], alt: [{ t: 'cities', n: 8 }], days: 390,
      onDone: [{ k: 'cityLoyalty', v: 5 }, { k: 'gold', v: 2000 }, go('qy3_done')], onFail: [go('qy3_fail')], doneText: '谁先动刀，谁洗茶碗。', failText: '茶凉了。' }),
    q({ id: 'qy4a', layer: 'main', title: '第四章 · 开讲', desc: '十四个月内建成一座二级书院，把阵法讲给山下的人听。', objectives: [{ t: 'fac', kind: 'academy', lv: 2, n: 1 }], days: 420,
      onDone: [{ k: 'reserve', v: 1200 }, { k: 'exp', gen: 55, v: 200 }, go('qy4a_done')], onFail: [go('qy4_fail')], doneText: '雨停了，还有七十多人没走。', failText: '图还没有交出去。' }),
    q({ id: 'qy4b', layer: 'main', title: '第四章 · 立营', desc: '十四个月内建成一座二级兵营，使山门有人可守。', objectives: [{ t: 'fac', kind: 'barracks', lv: 2, n: 1 }], days: 420,
      onDone: [{ k: 'reserve', v: 1500 }, { k: 'exp', gen: 120, v: 200 }, go('qy4b_done')], onFail: [go('qy4_fail')], doneText: '闩有了，平时不用。', failText: '图还没有交出去。' }),
    q({ id: 'qy5a', layer: 'main', title: '终章 · 守', desc: '六年之内，占有至少 6 城，且各城民忠不低于 62（最早于受命两年后结算，届时须全部具备）。', objectives: [{ t: 'cities', n: 6 }, { t: 'allLoyalty', v: 62 }], minDays: 720, days: 2160, onDone: [go('qy_end_a')], onFail: [go('qy_end_f')], doneText: '云是白的。', failText: '山上起了大雾。' }),
    q({ id: 'qy5b', layer: 'main', title: '终章 · 聚', desc: '六年之内，占有至少 7 座城池，且较受命时再拓 3 城。', objectives: [{ t: 'cities', n: 7, plus: 3 }], days: 2160, onDone: [go('qy_end_b')], onFail: [go('qy_end_f')], doneText: '他说了第二个字。', failText: '山上起了大雾。' }),
    q({ id: 'qyp1', layer: 'personal', title: '蓝既明《一箭》', desc: '蓝既明亲自击破 450 名敌兵。', objectives: [{ t: 'kills', gen: 105, n: 450 }], days: 480, startAfterDays: 180, requires: 105,
      onStart: [go('qyp1_s')], onDone: [{ k: 'exp', gen: 105, v: 260 }, { k: 'loyalty', gen: 105, v: 10 }, go('qyp1_d')], onFail: [go('qyp1_f')], doneText: '风大加衣。', failText: '听着风就睡着了。' }),
    q({ id: 'qyp2', layer: 'personal', title: '戴晓《送信的人》', desc: '使戴晓升到 8 级（练兵、出战均可得经验）。', objectives: [{ t: 'level', gen: 96, v: 8 }], days: 540, startAfterDays: 90, requires: 96,
      onStart: [go('qyp2_s')], onDone: [{ k: 'exp', gen: 96, v: 200 }, { k: 'loyalty', gen: 96, v: 10 }, go('qyp2_d')], onFail: [go('qyp2_f')], doneText: '回信只有一行：茶尚可。', failText: '还在路上。' }),
    q({ id: 'qyp3', layer: 'personal', title: '冉清晖《注疏》', desc: '使两座城的农业达到 380，让冉清晖用山下人的话把阵图讲通。', objectives: [{ t: 'citiesStat', key: 'farm', v: 380, n: 2 }], alt: [{ t: 'fac', kind: 'academy', lv: 3, n: 1 }], days: 480, startAfterDays: 270, requires: 55,
      onStart: [go('qyp3_s')], onDone: [{ k: 'exp', gen: 55, v: 240 }, { k: 'loyalty', gen: 55, v: 10 }, go('qyp3_d')], onFail: [go('qyp3_f')], doneText: '懂了，跟插秧一样。', failText: '变阵那一节先空着。' }),
  ],
  endings: [{ id: 'qy_guard', faction: 9, code: 1, name: '六城云海' }, { id: 'qy_gather', faction: 9, code: 2, name: '云下人间' }, { id: 'qy_lost', faction: 9, code: 3, name: '云深' }],
};

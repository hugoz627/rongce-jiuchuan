/** 碧潮盟 ·《九港》：各怀心思的港口如何同一条船。重点在水路诸港、诸侯协力与海闸。 */
import { FactionStory, N, R, alive, begin, flag, go, mine, mkQuest, not, own, scene } from './types';

const q = mkQuest(5);
const PORTS = [6, 7, 14, 15, 22, 23, 30, 31, 38];
export const bichao: FactionStory = {
  faction: 5, name: '九港', theme: '九座港口，九本账，只有一片海；起潮的时候，谁也不能单独靠岸', prologue: 'bc0',
  scenes: [
    scene('bc0', '序 · 吵架', [
      [N, '碧潮盟每年春潮议事，规矩是在船上议，船开出三里，吵不完不许靠岸。今年吵了两天两夜，淡水快喝完了。'],
      [121, '极昼港出船最多，分利最少。盟主说同船不弃，那就先把我这条船的漏补上。'],
      [97, '你那是漏吗？你那是自己凿的。'],
      [63, '看云脚，傍晚起风。诸位再吵一个时辰，就不必吵了。'],
      [R, '靠岸。风停了再上船，接着吵。先把今年的货装满，肚子饱的人吵起来，嗓门会小一点。'],
    ], { banner: '主线《九港》', alt: [{ when: [not(own(22))], id: 'bc0_lost' }], effects: [begin('bc1')] }),
    scene('bc0_lost', '序 · 失港', [
      [N, '碧潮盟的春潮议事，今年没有在碧潮港开。碧潮港丢了。诸港舵主把船系在一起，望着那边的灯，没有一盏是自家的。'],
      [97, '那港里有我丈夫的坟。'],
      [121, '丢了港的盟，还叫什么碧潮盟。'],
      [R, '所以先把名字拿回来。别的，拿回来再吵。'],
    ], { banner: '主线《九港》', effects: [begin('bc1b')] }),
    scene('bc1_done', '满舱', [
      [N, '春货出海，满舱去，满舱回。码头上堆不下，有人把咸鱼晾到了议事厅的屋顶上。'],
      [123, '舅父，厅里也是咸鱼味。'],
      [R, '挺好。比去年的火药味强。'],
    ], { effects: [go('bc2')] }),
    scene('bc1_back', '灯是自家的', [
      [N, '船队进港那夜，岸上先是全黑，然后一盏一盏亮起来，都是用旧渔网裹的灯，碧潮人自己的点法。'],
      [97, '坟还在。草长得很高，没人动过。'],
      [R, '把名字刻回港口的石头上。刻深一点。'],
    ], { effects: [go('bc2')] }),
    scene('bc1_fail', '空舱', [
      [N, '船回来得比预想的早，吃水也比预想的浅。'],
      [R, '海不欠我们。明年再问它要。'],
    ], { effects: [go('bc2')] }),
    scene('bc2', '极昼港的印', [
      [N, '极昼港{@121?舵主郜平川|的新舵主}把港印锁进了自家箱子，往后极昼的船只听极昼的号令。他说这不叫散伙，叫分家。'],
      [121, '我爹当年替盟里挡过冰，船沉了，人没回来。盟里送来一面旗。旗能补船吗？'],
      [97, '让他走，明天就有第二家、第三家。夺了印，关他三个月，浪就平了。'],
      [R, '那面旗是我送去的。那年我刚当上舵主，没有别的东西可送。'],
    ], {
      banner: '第二章 · 分家',
      choices: [
        { id: 'share', label: '让利：重算诸港分成，先补极昼的船', hint: '付金 2500，郜平川回心。须把全国商业再提上去，否则让出去的利补不回来。', effects: [flag('bc2', 1), { k: 'gold', v: -2500 }, { k: 'loyalty', gen: 121, v: 20 }, { k: 'loyalty', gen: 97, v: -5 }, begin('bc2a')] },
        { id: 'seize', label: '夺印：今夜开船，天亮前把印拿回来', hint: '郜平川可能离去，得预备兵 1200。须稳住各港人心。', effects: [flag('bc2', 2), { k: 'reserve', v: 1200 }, { k: 'leaveIf', gen: 121, below: 78, else: -15 }, { k: 'loyalty', gen: 97, v: 8 }, { k: 'cityLoyalty', v: -5 }, begin('bc2b')] },
      ],
    }),
    scene('bc2a_done', '新分成', [
      [N, '新账贴在每座港口的桅杆上，让不识字的人也能问旁边的人。极昼港修好的第一条船，船头刻着一个老水手的名字。'],
      [121, '是我爹的。……盟主，印我放回厅里了。'],
    ], { effects: [go('bc3')] }),
    scene('bc2b_done', '浪平', [
      [97, '各港都安分了。安分得有点过头，议事的时候没人吵架。'],
      [R, '没人吵，才要小心。往后每回议事，先派一个人专门唱反调。'],
    ], { effects: [go('bc3')] }),
    scene('bc2_fail', '各走各的水', [
      [N, '这一季，九港的船出了四种旗号。海上相遇，有的鸣号，有的装作没看见。'],
      [R, '还鸣号的那些，都记下来。'],
    ], { effects: [go('bc3')] }),
    scene('bc3', '海闸', [
      [112, '东极外海那道沉闸，我下水量过了。三十二根铁桩，是天衡朝末年打下去的。旁边石头上有字：“奉旨封闸，片帆不得出。”'],
      [63, '封的是水师。那年九条大河的役夫顺流逃下来，朝廷怕他们出海，就把海关上了。淹死多少人，石头上没写。'],
      [112, '桩子还结实。补一补，能挡海潮、挡敌船；拔了它，外海的商路就通了。只能选一样。'],
      [R, '封过一次海的东西，我看着就不舒服。可它眼下也真能挡住浪。'],
    ], {
      banner: '第三章 · 海闸',
      choices: [
        { id: 'mend', label: '修闸：先让岸上的人睡得着', hint: '民忠上升。须将三座城的城防修到 380。', effects: [flag('bc3', 1), { k: 'cityLoyalty', v: 5 }, { k: 'loyalty', gen: 112, v: 8 }, begin('bc3a')] },
        { id: 'open', label: '拔桩：海不该有门', hint: '商路大开，得金 2500，但海寇与敌船也进得来。须使金库再增 5000。', effects: [flag('bc3', 2), { k: 'gold', v: 2500 }, { k: 'homeStat', key: 'wall', v: -60 }, { k: 'loyalty', gen: 63, v: 8 }, begin('bc3b')] },
      ],
    }),
    scene('bc3a_done', '听潮', [
      [112, '闸口落下去，浪打在外头，里头的水面像睡着了。'],
      [N, '岸上的老人说，三十年来头一回，大潮夜里没有人抱着孩子往山上跑。'],
    ], { effects: [go('bc4')] }),
    scene('bc3b_done', '外海', [
      [63, '最后一根桩拔起来的时候，下面缠着一截船缆，朽得一碰就断。我让人把它沉回去了。'],
      [N, '第一条外海商船进港，带来的货没有人见过，价钱也没有人敢开。'],
    ], { effects: [go('bc4')] }),
    scene('bc3_fail', '半道闸', [
      [112, '工没做完。眼下它既挡不住浪，也放不了船。'],
      [R, '像我们自己。继续做。'],
    ], { effects: [go('bc4')] }),
    scene('bc4', '没有点过的火', [
      [N, '霞照国送来一封旧信的抄本。十五年前，有人以碧潮盟的名义写信求援，霞照旧君连夜渡沧浪江来救，中伏而死。'],
      [97, '那夜我在港里值更。没有敌人，没有火，也没有求援。海上静得能听见鱼翻身。'],
      [R, '所以是有人借我们的名字，杀了一个肯来救我们的人。'],
      [7, '我不问你们要解释。我只问，这一回我要渡江，你们来不来。', { ext: true, if: [alive(7), not(mine(7))] }],
      [R, '同船者，不弃。这句话他当年信了，如今轮到我们。'],
    ], { banner: '第四章 · 援手', alt: [{ when: [not(alive(7))], id: 'bc4_none' }, { when: [not(alive(6))], id: 'bc4_none' }], effects: [begin('bc4a')] }),
    scene('bc4_none', '远港缺粮', [
      [N, '沧浪江上的旧事已经没有人可以对质了。眼前有一件更急的：离得最远的那座城遭了风浪，船毁了大半，城里断了接济。'],
      [R, '同船者，不弃。先救还喊得应的。'],
    ], { banner: '第四章 · 援手', effects: [begin('bc4b')] }),
    scene('bc4_done', '求援的火', [
      [N, '那一夜，江口真的点起了火。不是求援，是引路。十五年前该亮而没有亮的那一处，也点上了。'],
      [97, '我点的。手抖，点了三回。'],
    ], { effects: [go('bc5')] }),
    scene('bc4_fail', '迟到', [
      [N, '船到的时候，已经用不着船了。'],
      [R, '记在盟约后头：某年某月，碧潮盟来迟。'],
    ], { effects: [go('bc5')] }),
    scene('bc5', '再上那条船', [
      [N, '又是春潮，又是那条船。这回开出去五里，还没有人开口吵。大家都在等盟主说一句话：九港往后算什么。'],
      [121, '算一家，还是算九家，给个准话。'],
      [63, '今天没有风。可以慢慢说。'],
    ], {
      banner: '第五章 · 春潮',
      choices: [
        { id: 'line', label: '算一家。九港连成一线，海上只有一面旗', hint: `终章：六年之内占有“九港”中的 7 座。`, effects: [flag('bc5', 1), { k: 'reserve', v: 1500 }, { k: 'loyalty', gen: 97, v: 8 }, begin('bc5a')] },
        { id: 'pact', label: '算九家。守同一条约，各过各的日子', hint: '终章：六年之内占有 6 城、与两家停战，且民忠不低于 68。', effects: [flag('bc5', 2), { k: 'cityLoyalty', v: 6 }, { k: 'loyalty', gen: 121, v: 10 }, begin('bc5b')] },
      ],
    }),
    scene('bc_end_a', '终章 · 九港一线', [
      [N, '从冰河口到沧浪江，夜里望过去，港灯连成一条线，没有断的地方。船上的人说，看着像另一条岸。'],
      [R, '点灯的规矩定下来：不论哪家的船，看见灯，就可以靠。'],
      [97, '敌船呢？'],
      [R, '先靠岸，喝口水，再打。'],
    ], { banner: '结局：九港一线', effects: [{ k: 'ending', id: 'bc_line' }, { k: 'gold', v: 6000 }, { k: 'reserve', v: 1500 }] }),
    scene('bc_end_b', '终章 · 同舟', [
      [N, '新约只有一条，刻在船舷上：“一港有难，八港出船；有船不出者，除其名。”议事照旧在船上，照旧要吵。'],
      [121, '今年极昼港出船又是最多。'],
      [97, '今年分利你也是最多！'],
      [R, '吵吧。淡水我多带了三天的。'],
    ], { banner: '结局：同舟', effects: [{ k: 'ending', id: 'bc_pact' }, { k: 'food', v: 5000 }, { k: 'allLoyalty', v: 10 }] }),
    scene('bc_end_f', '终章 · 退潮', [
      [N, '期限过了，潮也退了。诸港的船各自搁在自己的滩上，船底的藤壶都看得见。'],
      [R, '搁着不要紧。刷刷船底，等下一次潮。'],
    ], { banner: '结局：退潮', effects: [{ k: 'ending', id: 'bc_lost' }] }),
    scene('bcp1_s', '守更人', [
      [97, '我丈夫走后，我替他值夜更，值了二十年。我想把碧潮港的墙再加高三尺，往后值更的人能坐着，不必站着。'],
      [R, '要多少石头，你只管开口。'],
    ], { banner: '个人任务 · 赫连霜《守更人》' }),
    scene('bcp1_d', '坐着', [[97, '加了三尺，也搁了一把椅子。头一夜我坐上去，坐不住，还是站着舒服。']]),
    scene('bcp1_f', '站着', [[97, '石头没凑齐。站着就站着吧，二十年都站了。']]),
    scene('bcp2_s', '龙骨', [
      [112, '我想造一条不会沉的船。都说没有这种船。'],
      [R, '有吗？'],
      [112, '没有。但可以造一条沉得很慢的，慢到人都跑得掉。'],
    ], { banner: '个人任务 · 台砚《龙骨》' }),
    scene('bcp2_d', '沉得很慢', [[112, '试了。凿了六个洞，沉了两个时辰。水手在上面打完了一圈牌才走。']]),
    scene('bcp2_f', '沉得不够慢', [[112, '三刻钟就沉了。人都会水，没事。船尾那块木头我认得，得换。']]),
    scene('bcp3_s', '舅父的船', [
      [123, '舅父十二岁就出海了。我二十多了，他还让我在岸上数绳子。我想带一次兵。'],
      [R, '绳子数清楚了？'],
      [123, '四百零六根。有三根快断了，我换了。'],
      [R, '……去吧。'],
    ], { banner: '个人任务 · 单怀义《舅父的船》' }),
    scene('bcp3_d', '四百零七根', [[123, '回来了。带回来一根新的，算四百零七。']]),
    scene('bcp3_f', '数绳子', [[123, '我接着数绳子。这回数得更仔细。']]),
  ],
  quests: [
    q({ id: 'bc1', layer: 'main', title: '第一章 · 春货', desc: '八个月内，使全国商业总和较受命时增加 260，让诸港的船都装满。', objectives: [{ t: 'sum', key: 'commerce', v: 260, gain: true }], days: 270,
      onDone: [{ k: 'gold', v: 2000 }, { k: 'loyalty', gen: 121, v: 3 }, go('bc1_done')], onFail: [{ k: 'allLoyalty', v: -2 }, go('bc1_fail')], doneText: '满舱去，满舱回。', failText: '船回来得早，吃水也浅。' }),
    q({ id: 'bc1b', layer: 'main', title: '第一章 · 失港', desc: '一年之内夺回碧潮港。若力有不逮，先从{foe}手中夺取任意一城立足亦可。', target: { mode: 'enemy', prefer: [22, 23] }, objectives: [{ t: 'own', city: -1 }], alt: [{ t: 'citiesGain', n: 1 }], days: 420,
      onDone: [{ k: 'gold', v: 2500 }, { k: 'exp', gen: 97, v: 200 }, go('bc1_back')], onFail: [{ k: 'allLoyalty', v: -3 }, go('bc1_fail')], doneText: '岸上的灯又是自家的了。', failText: '船队在外海漂了一冬。' }),
    q({ id: 'bc2a', layer: 'main', title: '第二章 · 补漏', desc: '利让出去了，要从新的买卖里补回来。一年内，使全国商业总和较受命时增加 320。', objectives: [{ t: 'sum', key: 'commerce', v: 320, gain: true }], days: 390,
      onDone: [{ k: 'gold', v: 2500 }, { k: 'exp', gen: 121, v: 200 }, go('bc2a_done')], onFail: [{ k: 'gold', v: -800 }, go('bc2_fail')], doneText: '印回到了议事厅。', failText: '各走各的水。' }),
    q({ id: 'bc2b', layer: 'main', title: '第二章 · 平浪', desc: '夺印之后各港噤声。十个月内使各城民忠都达到 72（内政“安民”）。', objectives: [{ t: 'allLoyalty', v: 72 }], days: 300,
      onDone: [{ k: 'reserve', v: 1000 }, { k: 'exp', gen: 97, v: 180 }, go('bc2b_done')], onFail: [{ k: 'allLoyalty', v: -4 }, go('bc2_fail')], doneText: '浪平了。', failText: '各走各的水。' }),
    q({ id: 'bc3a', layer: 'main', title: '第三章 · 修闸', desc: '一年内使三座城的城防达到 380，把旧闸改成挡潮的堤。', objectives: [{ t: 'citiesStat', key: 'wall', v: 380, n: 3 }], days: 390,
      onDone: [{ k: 'cityLoyalty', v: 5 }, { k: 'exp', gen: 112, v: 200 }, go('bc3a_done')], onFail: [{ k: 'cityLoyalty', v: -3 }, go('bc3_fail')], doneText: '大潮夜里，没有人往山上跑。', failText: '闸修了一半。' }),
    q({ id: 'bc3b', layer: 'main', title: '第三章 · 拔桩', desc: '外海通了，要让它生出利来。一年内使金库较受命时增加 5000。', objectives: [{ t: 'gold', v: 5000, gain: true }], days: 390,
      onDone: [{ k: 'gold', v: 1500 }, { k: 'exp', gen: 63, v: 200 }, go('bc3b_done')], onFail: [{ k: 'loyalty', gen: 63, v: -4 }, go('bc3_fail')], doneText: '外海商船进了港。', failText: '桩拔了一半。' }),
    q({ id: 'bc4a', layer: 'main', title: '第四章 · 渡江', desc: '与霞照国同向墨渊府问罪。十六个月内从墨渊府手中夺下一城（首选{city}）；霞照先得手，也算同功。', redirect: [{ when: [not(alive(6))], quest: 'bc4b' }], target: { mode: 'enemy', prefer: [30, 31, 22, 23], f: 6 }, objectives: [{ t: 'captured', from: 6, n: 1 }], alt: [{ t: 'fallen', f: 6, n: 1 }], days: 480,
      onStart: [{ k: 'truce', faction: 7, months: 24 }, { k: 'breakTruce', faction: 6 }],
      onDone: [{ k: 'gold', v: 2000 }, { k: 'exp', gen: 97, v: 180 }, { k: 'exp', gen: 123, v: 120 }, go('bc4_done')], onFail: [{ k: 'allLoyalty', v: -3 }, go('bc4_fail')], doneText: '该亮的那一处火，点上了。', failText: '船到得太迟。' }),
    q({ id: 'bc4b', layer: 'main', title: '第四章 · 接济', desc: '半年内向{city}运入至少 2500 石粮草（城池界面“运输”，无需派武将）；若眼下只有一城，则使民忠达到 78。', target: { mode: 'ownFar' }, objectives: [{ t: 'delivered', city: -1, food: 2500 }], alt: [{ t: 'allLoyalty', v: 78 }], days: 200,
      onDone: [{ k: 'cityLoyalty', v: 6 }, { k: 'gold', v: 1500 }, go('bc4_done')], onFail: [{ k: 'cityLoyalty', v: -5 }, go('bc4_fail')], doneText: '接济到了。', failText: '船到得太迟。' }),
    q({ id: 'bc5a', layer: 'main', title: '终章 · 九港一线', desc: '六年之内，占有九港（冰河堡、极昼城、临渊城、东极港、碧潮港、望海城、沧浪港、蜃楼城、琉璃港）中的 7 座（最早于受命一年半后结算，届时须全部具备）。', objectives: [{ t: 'ownSet', cities: PORTS, n: 7, name: '九港' }], minDays: 540, days: 2160, onDone: [go('bc_end_a')], onFail: [go('bc_end_f')], doneText: '港灯连成一线。', failText: '潮退了。' }),
    q({ id: 'bc5b', layer: 'main', title: '终章 · 同舟', desc: '六年之内占有 6 城，同时与两家停战，且各城民忠不低于 68（最早于受命一年半后结算，届时须全部具备）。若天下势力已不足，占有 11 城亦可。', objectives: [{ t: 'cities', n: 6 }, { t: 'truces', n: 2 }, { t: 'allLoyalty', v: 68 }], alt: [{ t: 'cities', n: 11 }], minDays: 540, days: 2160, onDone: [go('bc_end_b')], onFail: [go('bc_end_f')], doneText: '一港有难，八港出船。', failText: '潮退了。' }),
    q({ id: 'bcp1', layer: 'personal', title: '赫连霜《守更人》', desc: '使{city}的城防达到 420。', target: { mode: 'own', prefer: [22, 14, 7] }, objectives: [{ t: 'stat', city: -1, key: 'wall', v: 420 }], alt: [{ t: 'citiesStat', key: 'wall', v: 420, n: 2 }], days: 420, startAfterDays: 90, requires: 97,
      onStart: [go('bcp1_s')], onDone: [{ k: 'exp', gen: 97, v: 240 }, { k: 'loyalty', gen: 97, v: 10 }, go('bcp1_d')], onFail: [go('bcp1_f')], doneText: '墙上多了一把椅子。', failText: '石头没凑齐。' }),
    q({ id: 'bcp2', layer: 'personal', title: '台砚《龙骨》', desc: '建成一座二级工坊。', objectives: [{ t: 'fac', kind: 'forge', lv: 2, n: 1 }], days: 420, startAfterDays: 180, requires: 112,
      onStart: [go('bcp2_s')], onDone: [{ k: 'exp', gen: 112, v: 240 }, { k: 'loyalty', gen: 112, v: 10 }, { k: 'reserve', v: 600 }, go('bcp2_d')], onFail: [go('bcp2_f')], doneText: '沉了两个时辰，人都走了。', failText: '沉得不够慢。' }),
    q({ id: 'bcp3', layer: 'personal', title: '单怀义《舅父的船》', desc: '单怀义亲自击破 450 名敌兵。', objectives: [{ t: 'kills', gen: 123, n: 450 }], days: 480, startAfterDays: 240, requires: 123,
      onStart: [go('bcp3_s')], onDone: [{ k: 'exp', gen: 123, v: 260 }, { k: 'loyalty', gen: 123, v: 10 }, go('bcp3_d')], onFail: [go('bcp3_f')], doneText: '第四百零七根绳子。', failText: '接着数绳子。' }),
  ],
  endings: [{ id: 'bc_line', faction: 5, code: 1, name: '九港一线' }, { id: 'bc_pact', faction: 5, code: 2, name: '同舟' }, { id: 'bc_lost', faction: 5, code: 3, name: '退潮' }],
};

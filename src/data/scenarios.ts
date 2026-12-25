/** 剧本：势力格局不同。owners 为 5 行×8 列，字母 A-J 对应势力 0-9。 */
export interface ScenarioDef {
  id: number;
  name: string;
  year: number;
  summary: string;
  lore: string;
  owners: string;
  factions: number[];
  yearLimit: number; // 开局后多少年未统一则判天下未定
  hint: string;
  seed: number;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 0,
    name: '九川鼎沸',
    year: 412,
    summary: '十雄并立，势均力敌。',
    lore: '天衡王朝崩解三十载，九川之间诸侯割据。旧都天衡京落入栖云观之手，各国都在等待一个契机……',
    owners: 'AAADDDFF' + 'CCADDEFF' + 'CJJJEEFF' + 'IIBBEGGG' + 'IIBBBHHH',
    factions: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    yearLimit: 80,
    hint: '推荐新手：势力强弱相近，可从容经营。',
    seed: 4121,
  },
  {
    id: 1,
    name: '霜火燎原',
    year: 420,
    summary: '北有玄霜独大，南有赤燧焚天。',
    lore: '玄霜盟吞并北境，赤燧部席卷南疆，两大势力的战火即将波及中原。中间诸国或联或叛，只求存身。',
    owners: 'AAAAAAAA' + 'CCAAEEFF' + 'CCGGEEFF' + 'IIGBBHHF' + 'IIBBBHHH',
    factions: [0, 1, 2, 4, 5, 6, 7, 8],
    yearLimit: 80,
    hint: '强弱悬殊：选小势力挑战，或选玄霜盟顺势一统。',
    seed: 4201,
  },
  {
    id: 2,
    name: '孤星逐鹿',
    year: 405,
    summary: '十国各据四城，人才散落民间。',
    lore: '乱世初起，十位新君各踞四城，兵少将寡，却都胸怀天下。谁能先找到栋梁，谁就握住九川的命脉。',
    owners: 'AAADDDFF' + 'ACCDEEFF' + 'CCJJEEGG' + 'IIJJBGGH' + 'IIBBBHHH',
    factions: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    yearLimit: 90,
    hint: '起点公平，重在抢占人才与先手。',
    seed: 4051,
  },
];

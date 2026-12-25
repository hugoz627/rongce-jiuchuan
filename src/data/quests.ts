/** 任务与剧情总表：汇总各势力的主线、个人任务与场景。类型见 story/types.ts。 */
import { EndingDef, FactionStory, QuestDef, SceneDef } from './story/types';
import { xuanshuang } from './story/xuanshuang';
import { chisui } from './story/chisui';
import { canglan } from './story/canglan';
import { suyue } from './story/suyue';
import { jinyao } from './story/jinyao';
import { bichao } from './story/bichao';
import { moyuan } from './story/moyuan';
import { xiazhao } from './story/xiazhao';
import { yangu } from './story/yangu';
import { qiyun } from './story/qiyun';

export * from './story/types';

export const STORIES: FactionStory[] = [xuanshuang, chisui, canglan, suyue, jinyao, bichao, moyuan, xiazhao, yangu, qiyun];
export const STORY_OF: Record<number, FactionStory> = Object.fromEntries(STORIES.map((s) => [s.faction, s]));
export const SCENES: Record<string, SceneDef> = Object.fromEntries(STORIES.flatMap((s) => s.scenes).map((x) => [x.id, x]));
export const QUESTS: QuestDef[] = STORIES.flatMap((s) => s.quests);
export const ENDINGS: Record<string, EndingDef> = Object.fromEntries(STORIES.flatMap((s) => s.endings).map((e) => [e.id, e]));
const QMAP = new Map(QUESTS.map((q) => [q.id, q]));
export const questDef = (id: string): QuestDef | undefined => QMAP.get(id);

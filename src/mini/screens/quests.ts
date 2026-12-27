/** 任务界面：主线 / 个人 / 军情 / 已结束。 */
import type { MiniApp } from '../app';
import { DISPATCH_NAMES, DispatchKind, minDaysOf, questViews } from '../../core/quests';
import { STORY_OF, questDef } from '../../data/quests';
import { questRewardText } from '../../ui/story';
import { C } from '../theme';
import { sheetLayer } from '../widgets';

const LAYER_NAMES: Record<string, string> = { main: '主线', personal: '个人', dispatch: '军情' };
const TABS: Array<['main' | 'personal' | 'dispatch' | 'history', string]> = [['main', '主线'], ['personal', '个人'], ['dispatch', '军情'], ['history', '已结束']];

export function openQuestPanel(app: MiniApp): void {
  const ui = app.ui;
  let tab = 0;
  ui.push(sheetLayer('quests', () => {
    const s = app.state;
    const list = (layer: string) => s.quests.filter((q) => q.layer === layer && q.status === 'active');
    const badges = TABS.map(([k]) => { const n = k === 'history' ? s.quests.filter((q) => q.status !== 'active').length : list(k).length; return n ? String(n) : undefined; });
    return {
      title: '任务', scrollId: 'quests', onClose: () => ui.pop('quests'),
      tabs: { labels: TABS.map((t) => t[1]), cur: tab, set: (i) => { tab = i; ui.scrollTo('quests', 0); }, badges },
      body: (f) => {
        f.gap = 8;
        const k = TABS[tab]![0];
        const qs = k === 'history' ? s.quests.filter((q) => q.status !== 'active').reverse().slice(0, 40) : list(k);
        if (!qs.length) { f.dim(k === 'main' ? (s.story.ending ? `《${STORY_OF[s.player]?.name ?? '主线'}》已有结局，天下之争仍在继续。` : '当前没有进行中的主线任务，下一章将在条件满足后出现。') : k === 'personal' ? '当前没有进行中的个人任务。' : k === 'dispatch' ? '当前没有军情任务。' : '还没有已结束的任务。', 15); return; }
        for (const q of qs) {
          const left = q.deadlineAbs ? Math.max(0, q.deadlineAbs - s.absDay) : 0;
          const views = q.status === 'active' ? questViews(s, q) : [];
          const def = questDef(q.def);
          const wait = q.status === 'active' && def ? Math.max(0, (def.keep ? q.deadlineAbs - q.startAbs : minDaysOf(def)) - (s.absDay - q.startAbs)) : 0;
          const rw = questRewardText(s, q);
          f.card((c) => {
            c.cols([3, 2], [
              (a) => a.text(`${q.layer === 'dispatch' ? `军情·${DISPATCH_NAMES[q.def.slice(3) as DispatchKind]}` : LAYER_NAMES[q.layer]}　${q.title}`, { size: 16, bold: true, color: q.layer === 'main' ? C.gold : q.layer === 'personal' ? '#9ee0b0' : '#f0a49c' }),
              (b) => b.text(q.status === 'active' ? (q.deadlineAbs ? `余 ${left} 日（约 ${Math.ceil(left / 30)} 个月）` : '无时限') : q.status === 'done' ? '已完成' : '已失败', { size: 13, align: 'right', color: q.status === 'active' ? (left < 30 && q.deadlineAbs ? C.bad : C.dim) : q.status === 'done' ? C.good : C.bad }),
            ]);
            c.text(q.desc, { size: 14, lh: 22 });
            if (wait > 0) c.text(def!.keep ? `到期核验：${wait} 日后` : `条件具备后，最早 ${wait} 日后结算`, { size: 12, color: C.dim });
            for (const v of views) {
              c.text(`${v.ok ? '[完成]' : '[未完]'} ${v.text}${v.need > 1 ? `　${Math.min(v.cur, v.need)}/${v.need}` : ''}`, { size: 13, color: v.ok ? C.good : C.dim, gapAfter: 2 });
              if (v.need > 1) c.bar(Math.min(1, v.cur / Math.max(1, v.need)), v.ok ? C.good : C.goldDim, 5);
            }
            c.text(q.status === 'active' ? `奖励：${rw.reward || '—'}　失败：${rw.penalty || '—'}` : (q.result ?? ''), { size: 12, color: C.dim, lh: 18 });
          }, { pad: 10 });
        }
      },
    };
  }));
}

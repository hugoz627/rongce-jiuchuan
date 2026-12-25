/** 剧情对话画面与任务界面。 */
import { AppApi } from './appapi';
import { bar, clear, h, holdToasts, modal, releaseToasts } from './dom';
import { portrait } from './portrait';
import { GameState, QuestState } from '../core/types';
import { Eff, STORY_OF, questDef } from '../data/quests';
import { DISPATCH_NAMES, DispatchKind, finishScene, minDaysOf, questViews, resolveScene } from '../core/quests';
import { loreOf } from '../data/lore';
import { FACTIONS } from '../data/factions';
import { ITEMS } from '../data/items';

export function describeEffects(s: GameState, effs: Eff[]): string {
  const parts: string[] = [];
  for (const e of effs) {
    switch (e.k) {
      case 'gold': parts.push(`金钱${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'food': parts.push(`粮草${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'exp': parts.push(`${s.generals[e.gen]!.name}经验+${e.v}`); break;
      case 'loyalty': parts.push(`${s.generals[e.gen]!.name}忠诚${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'allLoyalty': parts.push(`全体武将忠诚${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'cityLoyalty': parts.push(`全国民忠${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'item': parts.push(`宝物「${ITEMS[e.id]!.name}」`); break;
      case 'truce': parts.push(`与${e.faction >= 0 ? FACTIONS[e.faction]!.name : '对方'}停战${e.months}月`); break;
      case 'reserve': parts.push(`预备兵${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'pop': parts.push(`人口${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'homeStat': parts.push(`首府${{ farm: '农业', commerce: '商业', wall: '城防' }[e.key]}${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'join': parts.push(`${s.generals[e.gen]!.name}来投`); break;
      case 'rally': parts.push(`至多 ${e.n} 员在野武将带兵来投`); break;
      case 'handOver': parts.push(`${s.generals[e.gen]!.name}${e.to === -1 ? '归来' : `送往${FACTIONS[e.to]!.name}`}`); break;
      case 'incite': parts.push('两国交兵'); break;
      case 'discord': parts.push(`${e.f >= 0 ? FACTIONS[e.f]!.name : '对方'}诸将忠诚${e.v >= 0 ? '+' : ''}${e.v}`); break;
      case 'sap': parts.push('目标城粮草、预备兵受损'); break;
      case 'buyCity': parts.push(`以 ${e.price} 金赎城`); break;
      case 'breakTruce': parts.push('停战作废'); break;
      case 'leaveIf': parts.push(`${s.generals[e.gen]!.name}可能离去`); break;
      case 'warparty': parts.push(`${e.from >= 0 ? FACTIONS[e.from]!.name : '邻国'}发兵来犯`); break;
      case 'scene': case 'start': case 'flag': case 'ending': break;
    }
  }
  return parts.join('、');
}

/** 剧情对话：逐句推进，末尾可有抉择。返回 Promise 在场景完成后 resolve。 */
export function showScene(app: AppApi, id: string, ctx: Record<string, number>): Promise<void> {
  const sc = resolveScene(app.state, id, ctx);
  if (!sc) return Promise.resolve();
  return new Promise((resolve) => {
    const s = app.state;
    let i = 0;
    let typed = 0;
    let timer = 0;
    const el = h('div', { class: 'scene-overlay', id: 'scene', 'data-scene': id });
    const banner = h('div', { class: 'scene-banner' }, sc.banner ?? sc.title);
    const left = h('div', { class: 'scene-port left' });
    const right = h('div', { class: 'scene-port right' });
    const nameEl = h('div', { class: 'scene-name' });
    const textEl = h('div', { class: 'scene-text' });
    const hint = h('div', { class: 'scene-hint' }, '点击或按空格继续');
    const choiceBox = h('div', { class: 'scene-choices' });
    const panel = h('div', { class: 'scene-panel' }, nameEl, textEl, choiceBox, hint);
    const back = h('div', { class: 'scene-back' });
    el.append(back, left, right, h('div', { class: 'scene-title' }, sc.title), banner, panel);
    holdToasts(app.root);
    app.root.appendChild(el);
    // 立绘左右两席：开场即坐定最先开口的两人；第三人开口时，换下较久没说话的那位
    const seats: number[] = [...new Set(sc.lines.filter((l) => l.who >= 0).map((l) => l.who))].slice(0, 2);
    const spoke = new Map<number, number>();
    const seat = (who: number) => { if (who < 0 || seats.includes(who)) return; if (seats.length < 2) seats.push(who); else seats[(spoke.get(seats[0]!) ?? -1) <= (spoke.get(seats[1]!) ?? -1) ? 0 : 1] = who; };
    let shown = '';
    const show = () => {
      const ln = sc.lines[i]!;
      typed = 0;
      clear(nameEl); clear(textEl);
      seat(ln.who);
      if (ln.who >= 0) spoke.set(ln.who, i);
      const spk = ln.who >= 0 ? ln.who : -1;
      if (shown !== seats.join()) {
        shown = seats.join();
        clear(left); clear(right); clear(back);
        seats.forEach((gid, k) => { const p = portrait(gid, 440, undefined, true); p.classList.add('scene-img'); p.dataset.gen = String(gid); (k ? right : left).appendChild(p); });
        if (seats.length) back.appendChild(portrait(seats[0]!, 160, undefined, true));
      }
      el.querySelectorAll('canvas.scene-img').forEach((p) => p.classList.toggle('dim', Number((p as HTMLElement).dataset.gen) !== spk));
      if (ln.who >= 0) nameEl.textContent = `${s.generals[ln.who]!.name} ${loreOf(ln.who).traits.join('·')}`;
      else nameEl.textContent = '';
      textEl.classList.toggle('narr', ln.who < 0);
      clearInterval(timer);
      timer = window.setInterval(() => {
        typed += 2;
        textEl.textContent = (ln.who < 0 ? '' : '「') + ln.text.slice(0, typed) + (ln.who < 0 || typed < ln.text.length ? '' : '」');
        if (typed >= ln.text.length) clearInterval(timer);
      }, 22);
    };
    const finishNow = () => { const ln = sc.lines[i]!; typed = ln.text.length; clearInterval(timer); textEl.textContent = (ln.who < 0 ? '' : '「') + ln.text + (ln.who < 0 ? '' : '」'); };
    const close = (choice: string | null) => {
      clearInterval(timer);
      window.removeEventListener('keydown', key, true);
      finishScene(app.state, id, choice, ctx);
      app.refresh(); // 画面还在时刷新，新提示一并扣下，按先后次序弹出
      el.remove();
      releaseToasts(app.root);
      resolve();
    };
    const next = () => {
      const ln = sc.lines[i]!;
      if (typed < ln.text.length) { finishNow(); return; }
      if (i < sc.lines.length - 1) { i++; show(); app.sfx('page'); return; }
      if (sc.choices && sc.choices.length) {
        hint.style.display = 'none';
        clear(choiceBox);
        for (const c of sc.choices) {
          choiceBox.appendChild(h('button', { class: 'scene-choice', 'data-choice': c.id, onclick: (e: Event) => { e.stopPropagation(); close(c.id); } },
            h('b', {}, c.label), h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '3px' } }, c.hint)));
        }
        return;
      }
      close(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!choiceBox.childElementCount) next(); } };
    window.addEventListener('keydown', key, true);
    el.addEventListener('click', () => { if (!choiceBox.childElementCount) next(); });
    show();
  });
}

// ---------------- 任务界面 ----------------
const LAYER_NAMES: Record<string, string> = { main: '主线', personal: '个人', dispatch: '军情' };
const DX_REWARD: Record<DispatchKind, [string, string]> = {
  relief: ['赏金约 900，参战武将得经验', '失守则全国民忠 -6'], supply: ['缴获折金约粮的 40%', '运粮队抵达则民忠 -2'], holdline: ['赏金 1200', '失守民忠 -6'],
  convoy: ['赏金 700', '逾期则驻军逃散、民忠 -4'], recruit: ['赏金 500，得一名武将', '武将另投他人或离去'], retake: ['赏金 1000，该城民忠 +15', '逾期民忠 -3'], muster: ['赏金 600', '逾期民忠 -2'],
};

export function questRewardText(s: GameState, q: QuestState): { reward: string; penalty: string } {
  const d = questDef(q.def);
  if (d) return { reward: describeEffects(s, d.onDone) || d.doneText, penalty: describeEffects(s, d.onFail) || d.failText };
  const k = q.def.slice(3) as DispatchKind;
  return { reward: DX_REWARD[k]?.[0] ?? '', penalty: DX_REWARD[k]?.[1] ?? '' };
}

export function openQuestPanel(app: AppApi): void {
  let tab: 'main' | 'personal' | 'dispatch' | 'history' = 'main';
  const body = h('div', {});
  const tabs = h('div', { class: 'tabs' });
  const m = modal(app.root, '任务', h('div', {}, tabs, body), { width: 860, id: 'quests', buttons: h('button', { onclick: () => m.close() }, '关闭') });
  const render = () => {
    const s = app.state;
    clear(tabs); clear(body);
    const list = (layer: string) => s.quests.filter((q) => q.layer === layer && q.status === 'active');
    for (const [k, label] of [['main', '主线'], ['personal', '个人'], ['dispatch', '军情'], ['history', '已结束']] as const) {
      const n = k === 'history' ? s.quests.filter((q) => q.status !== 'active').length : list(k).length;
      tabs.appendChild(h('button', { class: tab === k ? 'active' : '', 'data-qtab': k, onclick: () => { tab = k; render(); } }, `${label}${n ? `（${n}）` : ''}`));
    }
    const qs = tab === 'history' ? s.quests.filter((q) => q.status !== 'active').reverse().slice(0, 40) : list(tab);
    if (!qs.length) {
      body.appendChild(h('div', { class: 'dim', style: { padding: '20px 0' } }, tab === 'main' ? (s.story.ending ? `《${STORY_OF[s.player]?.name ?? '主线'}》已有结局，天下之争仍在继续。` : '当前没有进行中的主线任务，下一章将随局势开启。') : tab === 'personal' ? '暂无个人任务。部分武将会在特定时机向你提出请求。' : tab === 'dispatch' ? '暂无军情任务。当敌军逼近、粮道告急或有人才现身时，军情会自动出现。' : '尚无记录。'));
      return;
    }
    for (const q of qs) {
      const left = q.deadlineAbs ? Math.max(0, q.deadlineAbs - s.absDay) : 0;
      const views = q.status === 'active' ? questViews(s, q) : [];
      const def = questDef(q.def);
      const wait = q.status === 'active' && def ? Math.max(0, (def.keep ? q.deadlineAbs - q.startAbs : minDaysOf(def)) - (s.absDay - q.startAbs)) : 0;
      const rw = questRewardText(s, q);
      body.appendChild(h('div', { class: 'card col quest-card', 'data-quest': q.def, style: { marginBottom: '8px' } },
        h('div', { class: 'row' }, h('span', { class: 'tag', style: { color: q.layer === 'main' ? '#f0d68a' : q.layer === 'personal' ? '#9ee0b0' : '#f0a49c' } }, q.layer === 'dispatch' ? `军情·${DISPATCH_NAMES[q.def.slice(3) as DispatchKind]}` : LAYER_NAMES[q.layer]), h('b', {}, q.title), h('div', { class: 'grow' }),
          q.status === 'active' ? (q.deadlineAbs ? h('span', { class: left < 30 ? 'bad' : 'dim' }, `余 ${left} 日（约 ${Math.ceil(left / 30)} 个月）`) : h('span', { class: 'dim' }, '无时限')) : h('span', { class: q.status === 'done' ? 'good' : 'bad' }, q.status === 'done' ? '已完成' : '已失败')),
        h('div', { style: { lineHeight: '1.7' } }, q.desc),
        wait > 0 ? h('div', { class: 'dim', style: { fontSize: '12px' } }, def!.keep ? `到期核验：${wait} 日后` : `条件具备后，最早 ${wait} 日后结算`) : null,
        ...views.map((v) => h('div', { class: 'row', style: { fontSize: '13px' } }, h('span', { class: v.ok ? 'good' : 'dim', style: { width: '16px' } }, v.ok ? '✔' : '○'), h('span', { class: 'grow' }, v.text), v.need > 1 ? h('div', { style: { width: '140px' } }, bar(Math.min(1, v.cur / Math.max(1, v.need)), v.ok ? 'green' : '')) : null)),
        q.status === 'active' ? h('div', { class: 'dim', style: { fontSize: '12px' } }, `奖励：${rw.reward || '—'} ｜ 失败：${rw.penalty || '—'}`) : h('div', { class: 'dim', style: { fontSize: '12px' } }, q.result ?? '')));
    }
  };
  render();
}

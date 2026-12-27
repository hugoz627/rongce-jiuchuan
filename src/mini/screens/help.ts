/** 帮助与新手引导（手机版措辞：点按、拖动、双指、长按）。 */
import type { MiniApp } from '../app';
import { HELP_SECTIONS } from '../../ui/help';
import { UNITS } from '../../data/units';
import { FORMATIONS } from '../../data/formations';
import { saveSettings } from '../../ui/settings';
import { C } from '../theme';
import { dialogLayer, drawSheet, sheetLayer } from '../widgets';

const TOUCH_MAP = '单指拖动地图平移，双指张合缩放（也可点右侧的＋/－/全图/首府）；点按城池或部队查看信息，长按看简要情报，双击己方城池进入内政。左下角可暂停并切换 1x~8x 速度。行军队伍在道路上实时移动：野外与敌军相遇会爆发野战，抵达敌城则展开攻城战。';
const TOUCH_BATTLE = '横向实时对冲：士兵守着阵位随阵心推进，敌人近身才散开格斗，不同阵形的轮廓与效果各异。底部三张卡是我方出战武将，点按选中；中间按钮给所选部队下达 前进 / 待命 / 后退 / 突击 / 撤退，并给武将下达 随军 / 寻敌将 / 固守 / 撤出；右侧是武将技（长按看说明，灰色表示技力不足或冷却中）。顶部可暂停、变速、开启“自动”，“更多”里有全军指令与快速结算；长按右下角红字可全军撤退。点按战场上的武将也能选中他。攻城战中守方据城墙与箭塔，需先攻破城门。士气崩溃的部队会溃逃；胜方可收治部分伤兵；占城超过 8 座后，武将统兵上限随城池数上升；倒下的敌将可能被俘。';
const OPS: Array<[string, string]> = [
  ['单指拖动', '大地图平移；列表上下滚动；滑块左右拖动'],
  ['双指张合', '大地图缩放'],
  ['点按', '选择城池/部队；按钮；列表条目'],
  ['长按', '地图上看城池或部队情报；战斗中看武将技、武将指令说明'],
  ['双击己方城池', '直接进入内政'],
  ['右上角“菜单”', '内政、武将、任务、势力、存档、读档、设置、帮助、返回标题'],
  ['返回键 / 左上“‹ 返回”', '关闭当前页面'],
];

export function openHelp(app: MiniApp): void {
  let tab = 0;
  const ui = app.ui;
  const close = () => ui.pop('help');
  ui.push(sheetLayer('help', () => ({
    title: '游戏帮助', scrollId: 'help', onClose: close,
    tabs: { labels: ['玩法', '操作', '兵种', '阵形'], cur: tab, set: (i) => { tab = i; ui.scrollTo('help', 0); } },
    right: (u, r) => { if (app.state && app.ui.layers[0]?.id === 'game') u.button({ x: r.x + r.w - 130, y: r.y, w: 130, h: 40 }, '重看新手引导', () => { close(); startTutorial(app); }, { size: 13 }); },
    body: (f) => {
      f.gap = 6;
      if (tab === 0) for (const [t, x] of HELP_SECTIONS) { f.section(t); f.text(t === '大地图' ? TOUCH_MAP : t === '战斗' ? TOUCH_BATTLE : x, { size: 14, lh: 22, gapAfter: 8 }); }
      else if (tab === 1) { f.section('触控操作'); for (const [k, v] of OPS) f.card((c) => { c.text(k, { size: 15, bold: true, color: C.gold, gapAfter: 2 }); c.text(v, { size: 14, color: C.text }); }, { pad: 8 }); }
      else if (tab === 2) for (const u of UNITS) f.card((c) => {
        c.text(`${u.glyph} ${u.name}`, { size: 16, bold: true, color: C.gold, gapAfter: 2 }); c.text(u.desc, { size: 14 });
        c.text('克制：' + u.counters.map((x) => UNITS[x]!.name).join('、') + '　解锁：' + ([u.req.barracks ? `兵营${u.req.barracks}` : '', u.req.stable ? `马厩${u.req.stable}` : '', u.req.forge ? `工坊${u.req.forge}` : '', u.req.academy ? `书院${u.req.academy}` : '', u.req.lv ? `将领Lv${u.req.lv}` : ''].filter(Boolean).join(' ') || '无'), { size: 12, color: C.dim });
      }, { pad: 8 });
      else for (const fm of FORMATIONS) f.card((c) => { c.text(fm.name, { size: 16, bold: true, color: C.gold, gapAfter: 2 }); c.text(fm.desc, { size: 14 }); c.text('解锁：' + (fm.req.lv ? `Lv${fm.req.lv}` : fm.req.zhi ? `智力${fm.req.zhi}` : '无'), { size: 12, color: C.dim }); }, { pad: 8 });
    },
  })));
  void drawSheet;
}

export const MINI_TUTORIAL: Array<{ title: string; text: string }> = [
  { title: '欢迎来到九川', text: '你是一方诸侯。地图上彩色旗帜代表各势力，金色高亮的是你的城池。单指拖动地图，双指张合缩放，点按城池查看详情。' },
  { title: '时间与暂停', text: '左下角的按钮控制时间：开局是暂停状态——先看看你的城池，再点“开始”。点“速度”可在 1x/2x/4x/8x 间切换。每个月底，收入、军费与事件会自动结算。' },
  { title: '内政与国库', text: '双击你的城池（或选中后点“进入内政”）。让武将开发农业商业、征兵、搜索人才，每位武将每月只能做一件事。钱是全国通用的“国库”（顶栏可见）；顶栏“闲将 N”提醒你还有几位武将没用上，点它可直接跳到有空闲武将的城。' },
  { title: '运输与委任', text: '粮草和预备兵按城存放：内政的“运输”页选好目的城与数量即可发运，不必派武将，路上要走几日，可能被敌军截获。嫌麻烦的城可在“委任”页交给太守，月末空闲武将会自动做事，你亲自下的命令优先。' },
  { title: '编成与出征', text: '在“武将”页为武将配兵并选择兵种/阵形，然后选中己方城池点“出征/调动”，挑选武将和目标城池，部队会沿道路行军。' },
  { title: '战斗', text: '遭遇敌军时可“亲自指挥”：点按底部武将卡选择部队，下达前进/突击/撤退，点右侧技能键放武将技（长按看说明）。也可以“自动战斗”或“快速结算”。' },
  { title: '统一九川', text: '攻占全部 40 座城池即可一统天下。随时可在右上“菜单”里查看帮助、存档。祝你顺利！' },
];

export function startTutorial(app: MiniApp): void {
  let i = 0;
  const ui = app.ui;
  const show = () => {
    ui.pop('coach');
    if (i >= MINI_TUTORIAL.length) { app.settings.tutorialDone = true; saveSettings(app.settings); return; }
    const t = MINI_TUTORIAL[i]!;
    ui.push(dialogLayer('coach', {
      title: `新手引导 ${i + 1} / ${MINI_TUTORIAL.length} · ${t.title}`, width: 560, closable: false,
      body: (f) => f.text(t.text, { size: 16, lh: 25 }),
      buttons: [
        { label: '跳过', tap: () => { i = MINI_TUTORIAL.length; show(); } },
        ...(i > 0 ? [{ label: '上一步', tap: () => { i--; show(); } }] : []),
        { label: i === MINI_TUTORIAL.length - 1 ? '开始游戏' : '下一步', o: { primary: true }, tap: () => { i++; show(); } },
      ],
    }));
  };
  show();
}

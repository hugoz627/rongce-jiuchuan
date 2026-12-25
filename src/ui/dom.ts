/** 轻量 DOM 工具 */
type Child = string | number | Node | null | undefined | false | Child[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}
function append(el: Node, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}
export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export interface ModalHandle { close(): void; el: HTMLElement; body: HTMLElement; foot: HTMLElement }
let modalSeq = 0;
export function modal(root: HTMLElement, title: string, body: Child, opts: { width?: number; buttons?: Child; onClose?: () => void; id?: string; closable?: boolean } = {}): ModalHandle {
  const id = opts.id ?? 'modal' + modalSeq++;
  const existing = root.querySelector(`[data-modal-id="${id}"]`);
  if (existing) existing.remove();
  const bodyEl = h('div', { class: 'modal-body' }, body);
  const foot = h('div', { class: 'modal-foot' }, opts.buttons);
  const bg = h('div', { class: 'modal-bg', 'data-modal-id': id });
  const handle: ModalHandle = { close: () => { bg.remove(); opts.onClose?.(); }, el: bg, body: bodyEl, foot };
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-label': title, style: { width: (opts.width ?? 640) + 'px' } },
    h('div', { class: 'modal-head' }, h('h2', {}, title), opts.closable === false ? null : h('button', { class: 'x', title: '关闭 (Esc)', onclick: () => handle.close() }, '×')),
    bodyEl,
    opts.buttons === undefined ? null : foot);
  bg.appendChild(box);
  root.appendChild(bg);
  return handle;
}

/** 剧情对话期间的提示先扣下，对话结束后再依次弹出，不盖住标题也不会漏看 */
const held: Array<[string, boolean]> = [];
export function holdToasts(root: HTMLElement): void {
  root.querySelectorAll('.toast').forEach((t) => { held.push([t.textContent ?? '', t.classList.contains('err')]); t.remove(); });
}
export function releaseToasts(root: HTMLElement): void {
  setTimeout(() => { if (root.querySelector('.scene-overlay')) return; for (const [t, e] of held.splice(0).slice(-5)) toast(root, t, e); }, 200);
}

export function toast(root: HTMLElement, text: string, err = false): void {
  if (root.querySelector('.scene-overlay')) { held.push([text, err]); return; }
  let wrap = root.querySelector('.toast-wrap') as HTMLElement | null;
  if (!wrap) { wrap = h('div', { class: 'toast-wrap' }); root.appendChild(wrap); }
  while (wrap.childElementCount >= 5) wrap.firstElementChild!.remove(); // 至多同时五条
  const t = h('div', { class: 'toast' + (err ? ' err' : ''), role: 'status' }, text);
  wrap.appendChild(t);
  setTimeout(() => t.remove(), err ? 5200 : 3200);
}

export function bar(frac: number, cls = ''): HTMLElement {
  return h('div', { class: 'bar ' + cls }, h('i', { style: { width: Math.max(0, Math.min(100, frac * 100)) + '%' } }));
}
export const fmt = (n: number) => Math.round(n).toLocaleString('zh-CN');

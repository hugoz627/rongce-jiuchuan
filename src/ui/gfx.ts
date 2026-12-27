/** 与平台无关的小画笔：圆角矩形路径等（小游戏的画布没有 roundRect）。 */
export function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + k, y);
  g.lineTo(x + w - k, y); g.arc(x + w - k, y + k, k, -Math.PI / 2, 0);
  g.lineTo(x + w, y + h - k); g.arc(x + w - k, y + h - k, k, 0, Math.PI / 2);
  g.lineTo(x + k, y + h); g.arc(x + k, y + h - k, k, Math.PI / 2, Math.PI);
  g.lineTo(x, y + k); g.arc(x + k, y + k, k, Math.PI, Math.PI * 1.5);
  g.closePath();
}

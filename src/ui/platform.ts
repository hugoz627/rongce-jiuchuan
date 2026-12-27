/** 平台适配点：共用的绘制代码只通过这里创建画布与取时间，网页版与小游戏版各自注入实现。 */
export interface Platform {
  /** 新建离屏画布 */
  createCanvas(w: number, h: number): HTMLCanvasElement;
  /** 毫秒时间戳 */
  now(): number;
  /** 画布是否支持 ctx.filter（小游戏的画布不支持） */
  canFilter: boolean;
}

export const plat: Platform = {
  createCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  },
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  canFilter: true,
};

/** 小游戏入口调用：换成 wx.createCanvas 等实现 */
export function setPlatform(p: Partial<Platform>): void { Object.assign(plat, p); }

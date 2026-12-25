import { renderPortrait, PW, PH } from '../src/ui/portrait-render';
import { designOf } from '../src/data/portraits';

(window as any).__lab = {
  sheet(ids: number[], cols: number, scale: number): string {
    const rows = Math.ceil(ids.length / cols);
    const w = Math.round(PW * scale); const h = Math.round(PH * scale);
    const big = document.createElement('canvas');
    big.width = cols * w; big.height = rows * h;
    const g = big.getContext('2d')!;
    g.fillStyle = '#111'; g.fillRect(0, 0, big.width, big.height);
    ids.forEach((id, i) => {
      const c = document.createElement('canvas'); c.width = PW; c.height = PH;
      renderPortrait(c.getContext('2d')!, designOf(id));
      g.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    });
    return big.toDataURL('image/png');
  },
};

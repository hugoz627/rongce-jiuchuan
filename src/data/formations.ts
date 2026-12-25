/** 阵形（原创命名） */
export type Layout = 'wedge' | 'square' | 'crane' | 'scale' | 'snake' | 'crescent' | 'scatter';
export interface FormationDef {
  id: number;
  name: string;
  desc: string;
  atk: number;
  def: number;
  spd: number;
  aoeResist: number; // 对范围伤害的减免
  layout: Layout;
  req: { lv?: number; zhi?: number };
}

export const FORMATIONS: FormationDef[] = [
  { id: 0, name: '方圆阵', desc: '攻守均衡，适合新兵。', atk: 1, def: 1, spd: 1, aoeResist: 0, layout: 'square', req: {} },
  { id: 1, name: '锋矢阵', desc: '楔形突进，攻击+18%，防御-8%。', atk: 1.18, def: 0.92, spd: 1.05, aoeResist: 0, layout: 'wedge', req: {} },
  { id: 2, name: '鱼鳞阵', desc: '层叠防御，防御+25%，速度-10%。', atk: 0.96, def: 1.25, spd: 0.9, aoeResist: 0.1, layout: 'scale', req: { lv: 4 } },
  { id: 3, name: '鹤翼阵', desc: '两翼包抄，远程更强，攻击+8%。', atk: 1.08, def: 0.97, spd: 1, aoeResist: 0, layout: 'crane', req: { lv: 7 } },
  { id: 4, name: '长蛇阵', desc: '首尾相应，速度+20%，防御-10%。', atk: 1, def: 0.9, spd: 1.2, aoeResist: 0, layout: 'snake', req: { lv: 10 } },
  { id: 5, name: '偃月阵', desc: '凹形护主，防御+12%，范围伤害减免20%。', atk: 1.02, def: 1.12, spd: 0.97, aoeResist: 0.2, layout: 'crescent', req: { lv: 13 } },
  { id: 6, name: '散星阵', desc: '疏散列队，范围伤害减免50%，攻击-8%。', atk: 0.92, def: 1, spd: 1.08, aoeResist: 0.5, layout: 'scatter', req: { zhi: 75 } },
];

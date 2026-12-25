/** 人物设定的类型与速写函数。 */
export type Trait = '忠直' | '多疑' | '重义' | '好名' | '贪利' | '勇烈' | '谨慎' | '仁厚' | '狡黠' | '孤傲';
export type AmbitionKind = 'cities' | 'level' | 'kills' | 'recruit';
export interface Ambition { kind: AmbitionKind; value: number; text: string }
export interface Lines { enter: string; sortie: string; skill: string; captured: string; fall: string }
export interface Person { bio: string; traits: Trait[]; ambition: Ambition; lines: Lines }
export type PersonTable = Record<number, Person>;

const amb = (kind: AmbitionKind) => (value: number, text: string): Ambition => ({ kind, value, text });
export const kills = amb('kills');
export const level = amb('level');
export const cities = amb('cities');
export const recruit = amb('recruit');
export const person = (bio: string, traits: Trait[], ambition: Ambition, l: [string, string, string, string, string]): Person => ({
  bio, traits, ambition, lines: { enter: l[0], sortie: l[1], skill: l[2], captured: l[3], fall: l[4] },
});

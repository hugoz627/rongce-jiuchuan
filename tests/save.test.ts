import { describe, it, expect } from 'vitest';
import { mkGame } from './helpers';
import { autoSave, deserialize, KV, readSlot, serialize, slotMeta, writeSlot, SAVE_MAGIC, checksum } from '../src/core/save';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { SAVE_VERSION } from '../src/core/types';

class MemKV implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

describe('存档', () => {
  it('往返：序列化后再读取，状态完全一致，且可继续同样地模拟下去', () => {
    const s = mkGame(0, 2, 5);
    for (let d = 0; d < 200; d++) { const r = advanceDay(s, true); resolveAllAuto(s, r.pending); }
    const text = serialize(s, '测试');
    const r = deserialize(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(JSON.stringify(r.state)).toBe(JSON.stringify(s));
    // 复现性：同一读档状态继续推进，结果与原状态一致（RNG 状态已保存）
    for (let d = 0; d < 120; d++) {
      const a = advanceDay(s, true); resolveAllAuto(s, a.pending);
      const b = advanceDay(r.state, true); resolveAllAuto(r.state, b.pending);
    }
    expect(JSON.stringify(r.state)).toBe(JSON.stringify(s));
  });
  it('带版本号与校验和', () => {
    const env = JSON.parse(serialize(mkGame()));
    expect(env.version).toBe(SAVE_VERSION);
    expect(env.magic).toBe(SAVE_MAGIC);
    expect(env.checksum).toBe(checksum(env.state));
  });
  it('坏档：非 JSON、截断、错误 magic 都给出提示而不抛异常', () => {
    const good = serialize(mkGame());
    for (const bad of ['', 'not json', good.slice(0, good.length / 2), '{}', '[]', 'null', JSON.stringify({ magic: 'x', version: 1 })]) {
      const r = deserialize(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(3);
    }
  });
  it('坏档：缺失字段、数值损坏、被篡改、版本过高', () => {
    const env = JSON.parse(serialize(mkGame()));
    const t = (mut: (e: any) => void) => { const e = JSON.parse(JSON.stringify(env)); mut(e); return deserialize(JSON.stringify(e)); };
    expect(t((e) => { e.state.cities.pop(); }).ok).toBe(false);
    expect(t((e) => { delete e.state.generals; }).ok).toBe(false);
    expect(t((e) => { e.state.cities[3].gold = null; }).ok).toBe(false);
    expect(t((e) => { e.state.generals[5].troops = 'abc'; }).ok).toBe(false);
    expect(t((e) => { e.state.cities[3].gold += 1; }).ok).toBe(false); // 校验和不符
    const hi = t((e) => { e.version = SAVE_VERSION + 1; });
    expect(hi.ok).toBe(false);
    if (!hi.ok) expect(hi.error).toContain('版本');
    expect(t((e) => { delete e.version; }).ok).toBe(false);
  });
  it('多槽位读写、自动存档轮换、损坏槽位可被识别', () => {
    const kv = new MemKV();
    const s = mkGame();
    expect(readSlot(kv, '1')).toBeNull();
    expect(writeSlot(kv, '1', s).ok).toBe(true);
    expect(writeSlot(kv, '2', mkGame(1, 1, 3)).ok).toBe(true);
    const r1 = readSlot(kv, '1');
    const r2 = readSlot(kv, '2');
    expect(r1 && r1.ok && r1.state.scenarioId).toBe(0);
    expect(r2 && r2.ok && r2.state.scenarioId).toBe(1);
    autoSave(kv, s);
    autoSave(kv, s);
    expect(slotMeta(kv, 'auto')?.meta).toBeDefined();
    expect(slotMeta(kv, 'auto2')?.meta).toBeDefined();
    kv.setItem('rongce.save.3', '{"broken');
    expect(slotMeta(kv, '3')?.error).toBeDefined();
  });
  it('写入失败（存储已满）时返回错误而不抛出', () => {
    const kv: KV = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
    const r = writeSlot(kv, '1', mkGame());
    expect(r.ok).toBe(false);
    expect(r.error).toContain('保存失败');
  });
});

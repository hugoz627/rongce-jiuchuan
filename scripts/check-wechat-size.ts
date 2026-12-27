/** 小游戏包体检查（进 CI）：主包、总包、单文件上限。超限则非 0 退出。
 *  官方上限：主包 ≤ 4MB，总包 ≤ 30MB（旧规则 20MB，已开通虚拟支付才是 30MB；个人主体按 20MB 稳妥设计）。
 *  这里取更严的内部上限，留出余量：主包 ≤ 3MB，总包 ≤ 12MB（远低于 20MB），单个脚本 ≤ 1.5MB。
 *  用法：npx tsx scripts/check-wechat-size.ts [目录=dist-wechat] [--json out.json] */
import fs from 'node:fs';
import path from 'node:path';

export const LIMITS = { mainMB: 3, totalMB: 12, scriptMB: 1.5, officialMainMB: 4, officialTotalMB: 20 };
const MB = 1024 * 1024;

export interface SizeReport { main: number; subpackages: Record<string, number>; total: number; files: Array<[string, number]> }

export function measure(dir: string): SizeReport {
  const game = JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8')) as { subpackages?: Array<{ name: string; root: string }> };
  const subs = (game.subpackages ?? []).map((s) => ({ name: s.name, root: path.normalize(s.root) }));
  const files: Array<[string, number]> = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else files.push([path.relative(dir, p), fs.statSync(p).size]);
    }
  };
  walk(dir);
  const out: SizeReport = { main: 0, subpackages: {}, total: 0, files };
  for (const [rel, size] of files) {
    out.total += size;
    const sub = subs.find((s) => path.normalize(rel).startsWith(s.root));
    if (sub) out.subpackages[sub.name] = (out.subpackages[sub.name] ?? 0) + size; else out.main += size;
  }
  return out;
}

export function check(r: SizeReport): string[] {
  const errs: string[] = [];
  if (r.main > LIMITS.mainMB * MB) errs.push(`主包 ${(r.main / MB).toFixed(2)}MB 超过内部上限 ${LIMITS.mainMB}MB（官方 ${LIMITS.officialMainMB}MB）`);
  if (r.total > LIMITS.totalMB * MB) errs.push(`总包 ${(r.total / MB).toFixed(2)}MB 超过内部上限 ${LIMITS.totalMB}MB（保守官方线 ${LIMITS.officialTotalMB}MB）`);
  for (const [f, s] of r.files) if (/\.js$/.test(f) && s > LIMITS.scriptMB * MB) errs.push(`脚本 ${f} 为 ${(s / MB).toFixed(2)}MB，超过 ${LIMITS.scriptMB}MB`);
  for (const f of ['game.js', 'game.json']) if (!r.files.some(([n]) => n === f)) errs.push(`缺少 ${f}`);
  return errs;
}

if (process.argv[1] && /check-wechat-size/.test(process.argv[1])) {
  const dir = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'dist-wechat';
  if (!fs.existsSync(dir)) { console.error(`目录不存在：${dir}（先运行 npm run build:wechat）`); process.exit(2); }
  const r = measure(dir);
  const jsonAt = process.argv.indexOf('--json');
  console.log(`主包  ${(r.main / MB).toFixed(2)} MB（官方上限 ${LIMITS.officialMainMB} MB，内部上限 ${LIMITS.mainMB} MB）`);
  for (const [n, s] of Object.entries(r.subpackages)) console.log(`分包 ${n}  ${(s / MB).toFixed(2)} MB`);
  console.log(`总包  ${(r.total / MB).toFixed(2)} MB（官方 30 MB；个人主体按旧规则 20 MB 设计，内部上限 ${LIMITS.totalMB} MB）`);
  for (const [f, s] of [...r.files].sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log(`  最大文件 ${f}  ${(s / 1024).toFixed(0)} KB`);
  if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1]!, JSON.stringify({ mainMB: r.main / MB, totalMB: r.total / MB, subpackagesMB: Object.fromEntries(Object.entries(r.subpackages).map(([k, v]) => [k, v / MB])) }, null, 2));
  const errs = check(r);
  if (errs.length) { for (const e of errs) console.error('✗ ' + e); process.exit(1); }
  console.log('✓ 包体检查通过');
}

import { defineConfig, Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

const PORTRAITS = path.resolve('src/assets/portraits');

function portraitIds(): number[] {
  return fs.readdirSync(PORTRAITS).map((f) => /^(\d+)\.webp$/.exec(f)).filter((m): m is RegExpExecArray => !!m).map((m) => Number(m[1])).sort((a, b) => a - b);
}

/** 读取本地 AppID（wechat.local.json 被 .gitignore 忽略）；没有就用官方的游客占位 */
function localAppId(): string {
  try { const j = JSON.parse(fs.readFileSync('wechat.local.json', 'utf8')); if (typeof j.appid === 'string' && /^wx[0-9a-f]{16}$/.test(j.appid)) return j.appid; } catch { /* 没有本地配置 */ }
  return 'touristappid';
}

/** 写出微信开发者工具要的 game.json / project.config.json，并把立绘复制进分包目录 */
function wechatPackage(opts: { web: boolean }): Plugin {
  return {
    name: 'rongce-wechat-package',
    apply: 'build',
    closeBundle() {
      const out = path.resolve(opts.web ? 'dist-wechat-web' : 'dist-wechat');
      const sub = path.join(out, 'subpackages', 'portraits');
      fs.mkdirSync(sub, { recursive: true });
      for (const id of portraitIds()) fs.copyFileSync(path.join(PORTRAITS, `${id}.webp`), path.join(sub, `${id}.webp`));
      if (opts.web) {
        // 把真机用的 IIFE 包也放进测试站点，端到端测试可用 ?iife=1 验证它
        const g = path.resolve('dist-wechat', 'game.js');
        if (fs.existsSync(g)) fs.copyFileSync(g, path.join(out, 'game.iife.js'));
        return;
      }
      const game = {
        deviceOrientation: 'landscape', showStatusBar: false, networkTimeout: { request: 10000 },
        subpackages: [{ name: 'portraits', root: 'subpackages/portraits/' }],
      };
      fs.writeFileSync(path.join(out, 'game.json'), JSON.stringify(game, null, 2) + '\n');
      const project = {
        description: '戎策九川（构建产物，勿手改；由 npm run build:wechat 生成）',
        miniprogramRoot: './', compileType: 'game', projectname: 'rongce-jiuchuan', appid: localAppId(),
        setting: { urlCheck: false, es6: true, enhance: false, postcss: false, minified: false, compileHotReLoad: false, checkInvalidKey: true, checkSiteMap: false },
        libVersion: 'latest', condition: {},
      };
      fs.writeFileSync(path.join(out, 'project.config.json'), JSON.stringify(project, null, 2) + '\n');
    },
  };
}

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  const wechat = mode === 'wechat';
  const wechatWeb = mode === 'wechat-web';
  const mini = wechat || wechatWeb;
  const miniCommon = {
    define: { __PORTRAIT_IDS__: JSON.stringify(portraitIds()) },
    // 立绘登记在小游戏里换成“分包路径”版本，避免把图片打进 game.js
    resolve: { alias: [{ find: /^.*\/portrait-assets$/, replacement: path.resolve('src/mini/portrait-assets-wx.ts') }] },
  };
  return {
    base: './',
    plugins: single ? [viteSingleFile()] : mini ? [wechatPackage({ web: wechatWeb })] : [],
    ...(mini ? miniCommon : {}),
    build: wechat ? {
      outDir: 'dist-wechat', emptyOutDir: true, target: 'es2017', minify: 'esbuild', sourcemap: false, chunkSizeWarningLimit: 4000,
      lib: { entry: path.resolve('src/mini/main.ts'), formats: ['iife'], name: 'RongceMini', fileName: () => 'game.js' },
      rollupOptions: { output: { inlineDynamicImports: true, banner: "if(typeof globalThis==='undefined'){GameGlobal.globalThis=GameGlobal;}" } },
    } : wechatWeb ? {
      outDir: 'dist-wechat-web', emptyOutDir: true, target: 'es2020', chunkSizeWarningLimit: 4000,
      rollupOptions: { input: path.resolve('mini.html') },
    } : {
      outDir: single ? 'dist-single' : 'dist',
      target: 'es2022',
      emptyOutDir: true,
      chunkSizeWarningLimit: 2000,
    },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
      testTimeout: 120000,
    },
  };
});

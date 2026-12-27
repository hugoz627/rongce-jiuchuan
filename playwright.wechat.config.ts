import { defineConfig } from '@playwright/test';

/** 小游戏端到端：在浏览器里装 wx 模拟层，用触摸事件操作。需先 npm run build:wechat && npm run build:wechat-web。 */
export default defineConfig({
  testDir: 'e2e-wechat',
  timeout: 180000,
  expect: { timeout: 10000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4174',
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: 'npm run preview:wechat-web',
    url: 'http://localhost:4174/mini.html',
    reuseExistingServer: true,
    timeout: 60000,
  },
});

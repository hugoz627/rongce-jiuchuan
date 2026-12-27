/** 浏览器测试入口：先装 wx 模拟层，再启动与真机相同的小游戏代码。
 *  ?iife=1：改为加载 dist-wechat/game.js（真机用的 IIFE 打包产物）。 */
import { installWxShim } from './wxshim';

installWxShim();
if (new URLSearchParams(location.search).get('iife') === '1') {
  const s = document.createElement('script');
  s.src = './game.iife.js';
  document.head.appendChild(s);
} else void import('./main');

/** 微信小游戏入口（game.js 的源）。 */
import { installGlobals } from './polyfill';
installGlobals();

import * as core from '../core/world';
import * as game from '../core/game';
import * as campaign from '../core/campaign';
import * as economy from '../core/economy';
import * as politics from '../core/politics';
import * as battle from '../core/battle';
import * as save from '../core/save';
import * as ai from '../core/ai';
import * as quests from '../core/quests';
import { audio } from '../ui/audio';
import { MiniApp } from './app';

const app = MiniApp.boot();
// 调试/测试接口：与网页版 window.__rongce 同名同形，端到端测试可构造局面
(globalThis as any).__mini = app;
(globalThis as any).__rongce = { app, core, game, campaign, economy, politics, battle, save, ai, quests, audio, version: '1.0.0' };

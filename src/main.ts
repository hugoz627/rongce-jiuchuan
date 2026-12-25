import './ui/style.css';
import { App } from './ui/app';
import * as core from './core/world';
import * as game from './core/game';
import * as campaign from './core/campaign';
import * as economy from './core/economy';
import * as politics from './core/politics';
import * as battle from './core/battle';
import * as save from './core/save';
import * as ai from './core/ai';
import * as quests from './core/quests';
import { portrait } from './ui/portrait';
import { audio } from './ui/audio';

const root = document.getElementById('app')!;
const app = new App(root);
// 调试/测试接口：端到端测试可通过它构造接近终局的局面
(window as any).__rongce = { app, core, game, campaign, economy, politics, battle, save, ai, quests, audio, portrait, version: '1.0.0' };

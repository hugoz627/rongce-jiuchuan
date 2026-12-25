import { GameState } from '../core/types';
import { Settings } from './settings';
import { MapView } from './mapview';

export interface AppApi {
  root: HTMLElement;
  state: GameState;
  settings: Settings;
  mapView: MapView;
  toast(msg: string, err?: boolean): void;
  refresh(): void;
  openCity(id: number, tab?: string): void;
  openGeneral(id: number): void;
  openExpedition(from: number, target?: number): void;
  setSpeed(v: number): void;
  speedValue(): number;
  sfx(name: string): void;
}

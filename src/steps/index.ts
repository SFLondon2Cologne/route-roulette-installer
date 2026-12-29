import type { Step } from '../types.ts';
import { awake, download, frontDoor, maps, setup } from './app.ts';
import { garmin } from './garmin.ts';
import { github } from './github.ts';
import { homebrew, mac } from './mac.ts';
import { shortcut } from './shortcut.ts';
import { tailscale } from './tailscale.ts';
import { video } from './video.ts';

/** Every step, in order. Both the page and Terminal follow this list. */
export const steps: Step[] = [mac, homebrew, github, download, setup, frontDoor, maps, awake, garmin, video, tailscale, shortcut];

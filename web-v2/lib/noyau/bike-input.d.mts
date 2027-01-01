import type { EntreeMoto } from "./bike-state.mjs";
export function controls(input?:{keys?:Set<string>;gamepad?:Gamepad|null;touch?:{steer?:number;throttle?:number;brake?:number};paused?:boolean}):EntreeMoto;

import { Tape, playable } from './tape.js';
let tape; const say = (what, why) => postMessage([what, why]), beat = now => { requestAnimationFrame(beat); tape.tick(now); };
onmessage = async ({ data: d }) => {
  if (Array.isArray(d)) { first = d; return tape?.aim(...d); }
  if (d.canvas) { try { if (!await playable(d.set)) throw new Error('codec'); self.tape = tape = new Tape(d.canvas, d, say); if (last) tape.size(...last); if (first) tape.aim(first[0], first[1], true); requestAnimationFrame(beat); } catch (e) { say('fail', e.message); } return; }
  if (d.size) { last = d.size; tape?.size(...last); } if (d.rest) tape?.rest(); if (d.wake) tape?.wake();
};
let last, first;

// Entry point: read the seed (and any screenshot scene) from the URL,
// build the game, wire the keyboard, and render after every turn.
// No network requests; the whole mountain is in these files.

import { Game } from './engine.js';
import { render, overlayHtml } from './render.js';
import { stageShot } from './shots.js';
import { randomSeed } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = (params.get('seed') || randomSeed()).toUpperCase().slice(0, 24);
const shot = params.get('shot');

const els = {
  seedline: document.getElementById('seedline'),
  passStrip: document.getElementById('pass-strip'),
  banner: document.getElementById('region-banner'),
  map: document.getElementById('map'),
  controls: document.getElementById('controls-bar'),
  quest: document.getElementById('quest-box'),
  vitals: document.getElementById('vitals-box'),
  encounter: document.getElementById('encounter-box'),
  pack: document.getElementById('pack-box'),
  log: document.getElementById('log-box'),
  legend: document.getElementById('legend-box'),
  credits: document.getElementById('credits'),
  status: document.getElementById('status'),
  overlay: document.getElementById('overlay'),
};

let game = new Game(seed);
let helpOpen = false;
if (shot) stageShot(game, shot);

function draw() {
  render(game, els);
  if (helpOpen) {
    els.overlay.innerHTML = overlayHtml(game, 'help');
    els.overlay.hidden = false;
  } else if (game.over) {
    els.overlay.innerHTML = overlayHtml(game, 'end');
    els.overlay.hidden = false;
  } else {
    els.overlay.hidden = true;
  }
}

function restart(newSeed) {
  const url = new URL(location.href);
  url.searchParams.set('seed', newSeed);
  url.searchParams.delete('shot');
  location.href = url.toString();
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

document.addEventListener('keydown', (event) => {
  const key = event.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) event.preventDefault();

  if (helpOpen) {
    if (key === 'Escape' || key === 'h' || key === 'H' || key === '?') { helpOpen = false; draw(); }
    return;
  }
  if (game.over) {
    if (key === 'r' || key === 'R') restart(randomSeed());
    else if (key === 'Enter') restart(seed);
    return;
  }
  if (game.swapOffer) {
    if (key === 'Escape') game.resolveSwap(null);
    else if (['1', '2', '3', '4'].includes(key)) game.resolveSwap(Number(key) - 1);
    draw();
    return;
  }

  if (MOVES[key]) game.move(...MOVES[key]);
  else if (key === '.' || key === ' ') game.wait();
  else if (key === 'b' || key === 'B') game.brace();
  else if (key === 'f' || key === 'F') game.throwStone();
  else if (key === 'g' || key === 'G') game.take();
  else if (key === 'x' || key === 'X') game.useGear();
  else if (key === 'q' || key === 'Q') game.drinkTonic();
  else if (key === 'e' || key === 'E') game.eatRation();
  else if (key === 'h' || key === 'H' || key === '?') helpOpen = true;
  else if (key === 'r' || key === 'R') { restart(randomSeed()); return; }
  else return;
  draw();
});

// Clicking a neighbouring tile also moves (mouse is welcome, keys rule).
els.map.addEventListener('click', () => {
  els.status.textContent = 'Keyboard turns: arrows or WASD move and strike.';
});

draw();

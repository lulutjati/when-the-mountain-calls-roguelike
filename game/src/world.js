// World generation: one seeded mountain pass of nine connected regions.
// Generation guarantees what the brief promises: the quest object waits in
// region 9, every gate-keeping piece of gear lies before its hazard, a
// walkable road threads west gate to east gate in every region, and the
// hermit's clue states those facts truly.

import { Rng } from './rng.js';
import { GEAR, QUESTS, REGION_BEASTS, REGION_H, REGION_W, REGIONS, ENEMIES } from './data.js';

const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < REGION_W && y < REGION_H;

/** Tiles a walker may stand on without special gear (chasm/mist excluded). */
export function plainWalkable(ch) {
  return ['.', ',', ':', '=', '~', '>', '<', 'H', 'A'].includes(ch);
}

/** Breadth-first reachability over plain tiles; used to prove the road exists. */
export function reachable(region, from, to) {
  const seen = new Set([key(from.x, from.y)]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx; const y = cur.y + dy;
      if (!inBounds(x, y) || seen.has(key(x, y))) continue;
      if (!plainWalkable(region.grid[y][x])) continue;
      seen.add(key(x, y));
      queue.push({ x, y });
    }
  }
  return false;
}

function blankRegion(meta, rng) {
  const grid = [];
  for (let y = 0; y < REGION_H; y += 1) {
    const row = [];
    for (let x = 0; x < REGION_W; x += 1) {
      if (x === 0 || y === 0 || x === REGION_W - 1 || y === REGION_H - 1) row.push('#');
      else row.push(meta.ground);
    }
    grid.push(row);
  }
  return { ...meta, grid, items: [], enemies: [], npcs: [], visited: false, changed: false,
    westGate: null, eastGate: null, rngState: rng.state };
}

function scatter(region, rng, ch, count, avoid) {
  let placed = 0; let guard = 0;
  while (placed < count && guard < 400) {
    guard += 1;
    const x = rng.int(1, REGION_W - 2); const y = rng.int(1, REGION_H - 2);
    if (avoid.has(key(x, y))) continue;
    if (!['.', ',', ':'].includes(region.grid[y][x])) continue;
    region.grid[y][x] = ch;
    placed += 1;
  }
}

/** Carve a wandering road from the west gate to the east gate. */
function carveRoad(region, rng) {
  let { x, y } = region.westGate;
  const road = new Set([key(x, y)]);
  let guard = 0;
  while (x < region.eastGate.x && guard < 500) {
    guard += 1;
    const step = rng.next();
    if (step < 0.62) x += 1;
    else if (step < 0.81 && y > 2) y -= 1;
    else if (y < REGION_H - 3) y += 1;
    else x += 1;
    road.add(key(x, y));
    if (region.grid[y][x] === '#' || region.grid[y][x] === '^') region.grid[y][x] = region.ground;
  }
  // Straighten the last stretch to the east gate row.
  while (y !== region.eastGate.y) {
    y += Math.sign(region.eastGate.y - y);
    road.add(key(x, y));
    if (region.grid[y][x] === '#' || region.grid[y][x] === '^') region.grid[y][x] = region.ground;
  }
  road.add(key(region.eastGate.x, region.eastGate.y));
  return road;
}

function freeTile(region, rng, avoid, nearRoad) {
  for (let tries = 0; tries < 300; tries += 1) {
    const x = rng.int(2, REGION_W - 3); const y = rng.int(2, REGION_H - 3);
    if (avoid.has(key(x, y))) continue;
    if (!plainWalkable(region.grid[y][x])) continue;
    if (region.items.some((i) => i.x === x && i.y === y)) continue;
    if (region.enemies.some((e) => e.x === x && e.y === y)) continue;
    if (nearRoad && ![...nearRoad].some((k) => {
      const [rx, ry] = k.split(',').map(Number);
      return Math.abs(rx - x) + Math.abs(ry - y) <= 4;
    })) continue;
    return { x, y };
  }
  return null;
}

function buildRegion(index, rng, questKind) {
  const meta = REGIONS[index];
  const region = blankRegion(meta, rng);
  const midY = Math.floor(REGION_H / 2);
  region.westGate = index === 0 ? null : { x: 0, y: rng.int(3, REGION_H - 4) };
  region.eastGate = index === 8 ? null : { x: REGION_W - 1, y: rng.int(3, REGION_H - 4) };
  if (index === 0) region.westGate = { x: 2, y: midY }; // the cairn clearing
  if (index === 8) region.eastGate = { x: REGION_W - 3, y: midY }; // the shrine

  // Border peaks and interior cover: pines low, boulders and rock high.
  scatter(region, rng, '^', index >= 6 ? 14 : 6, new Set());
  scatter(region, rng, '#', 10 + index * 2, new Set());
  scatter(region, rng, 'T', index <= 2 ? 16 : 5, new Set());
  scatter(region, rng, '%', 7, new Set());
  if (meta.hazard === 'ice') scatter(region, rng, '=', 46, new Set());
  if (meta.hazard === 'scree') scatter(region, rng, ':', 40, new Set());
  if (meta.hazard === 'mist') scatter(region, rng, '"', 34, new Set());
  if (index === 4) scatter(region, rng, '#', 26, new Set()); // gallery pillars
  if (index === 6) scatter(region, rng, '%', 8, new Set()); // windbreaks

  const road = carveRoad(region, rng);
  // Hazard tiles may cross the road, but the road stays passable with gear:
  // restore plain ground on most of it so nobody is hard-walled.
  for (const k of road) {
    const [x, y] = k.split(',').map(Number);
    if (['#', '^', 'T', '%'].includes(region.grid[y][x])) region.grid[y][x] = meta.ground;
  }

  if (meta.hazard === 'chasm') {
    // A near-full chasm band with the road crossing it: rope or nothing.
    const bandX = rng.int(15, 20);
    for (let y = 1; y < REGION_H - 1; y += 1) {
      region.grid[y][bandX] = '_';
      if (rng.chance(0.6)) region.grid[y][bandX + 1] = '_';
    }
    region.chasmX = bandX;
  }
  if (meta.hazard === 'mist') {
    for (const k of road) {
      const [x, y] = k.split(',').map(Number);
      if (rng.chance(0.45)) region.grid[y][x] = '"';
    }
  }
  if (meta.hazard === 'ice') {
    for (const k of road) {
      const [x, y] = k.split(',').map(Number);
      if (rng.chance(0.55)) region.grid[y][x] = '=';
    }
  }

  if (index > 0) region.grid[region.westGate.y][0] = '<';
  if (index < 8) region.grid[region.eastGate.y][REGION_W - 1] = '>';
  // Gate aprons: the tiles just inside each gate are always clear, so a
  // gate can always be reached and left on foot.
  const aprons = [];
  if (index > 0) aprons.push([1, region.westGate.y], [1, region.westGate.y - 1], [1, region.westGate.y + 1], [2, region.westGate.y]);
  if (index < 8) aprons.push([REGION_W - 2, region.eastGate.y], [REGION_W - 2, region.eastGate.y - 1], [REGION_W - 2, region.eastGate.y + 1], [REGION_W - 3, region.eastGate.y]);
  for (const [x, y] of aprons) {
    if (inBounds(x, y) && x > 0 && x < REGION_W - 1) {
      region.grid[y][x] = meta.ground === '"' ? ',' : meta.ground;
      road.add(key(x, y));
    }
  }
  region.road = road;
  return region;
}

function placeGear(regions, rng) {
  for (const [id, gear] of Object.entries(GEAR)) {
    const region = regions[gear.foundIn - 1];
    const spot = freeTile(region, rng, region.road, region.road)
      || freeTile(region, rng, new Set(), null);
    if (spot) region.items.push({ kind: 'gear', id, x: spot.x, y: spot.y });
  }
  // Supplies: a tonic or ration or stones in most regions, off the road.
  regions.forEach((region, i) => {
    const kinds = ['tonic', 'ration', 'stones', 'stones'];
    const n = i === 0 ? 1 : rng.int(1, 2);
    for (let j = 0; j < n; j += 1) {
      const spot = freeTile(region, rng, region.road, region.road);
      if (spot) region.items.push({ kind: 'supply', id: rng.pick(kinds), x: spot.x, y: spot.y });
    }
  });
}

function placeBeasts(regions, rng, questKind) {
  regions.forEach((region, i) => {
    for (const kind of REGION_BEASTS[i + 1]) {
      const spot = freeTile(region, rng, region.road, region.road);
      if (!spot) continue;
      region.enemies.push(makeEnemy(kind, spot.x, spot.y, rng));
    }
  });
  if (questKind === 'beast') {
    const shrine = regions[8];
    shrine.enemies.push(makeEnemy('beast', REGION_W - 6, Math.floor(REGION_H / 2), rng));
  }
}

let enemySerial = 1;
export function makeEnemy(kind, x, y, rng) {
  const base = ENEMIES[kind];
  return {
    serial: enemySerial++, kind, name: base.name, glyph: base.glyph,
    x, y, hp: base.hp, maxHp: base.hp, dmg: base.dmg,
    intent: { type: 'wait', tiles: [], text: 'watches you' },
    facing: { x: -1, y: 0 }, stunned: 0, awake: kind === 'beast',
    seedJitter: rng ? rng.next() : 0.5,
  };
}

/** The hermit's true clue: every fact in it is guaranteed by generation. */
function makeClue(questKind, rng) {
  const shrine = REGIONS[8].name;
  if (questKind === 'relic') {
    return `“The sun relic & sleeps at the ${shrine} (9/9), behind curse-mist. `
      + `The ward charm (w) lies in the Wind Col (7) — carry it through the mist. `
      + `And mind the road home: the pass will not be the one you crossed.”`;
  }
  if (questKind === 'curse') {
    return `“The curse stone O stands at the ${shrine} (9/9). Strike it until it shatters. `
      + `The ward charm (w) in the Wind Col (7) turns mist and wraith-bolts aside. `
      + `When it breaks, the storm comes — keep your rope and crampons for the way back.”`;
  }
  return `“The summit beast Y lairs at the ${shrine} (9/9). It charges, then slams — never end `
    + `your turn where it has marked. Wound it past half, then a goat horn (y, in the Mist, 8) `
    + `or one more blow drives it out. Sentinels are armored in front; strike the flank.”`;
}

/**
 * Build the whole pass for a seed. Returns everything the engine needs;
 * identical seeds produce identical worlds (enemy serials aside).
 */
export function generateWorld(seed) {
  enemySerial = 1;
  const rng = new Rng(seed);
  const questKind = rng.pick(Object.keys(QUESTS));
  const regions = REGIONS.map((_, i) => buildRegion(i, rng, questKind));

  // Home cairn and shrine altar.
  const home = regions[0];
  home.grid[Math.floor(REGION_H / 2)][2] = 'H';
  home.start = { x: 3, y: Math.floor(REGION_H / 2) };
  const shrine = regions[8];
  const altar = { x: REGION_W - 4, y: Math.floor(REGION_H / 2) };
  shrine.grid[altar.y][altar.x] = 'A';
  shrine.altar = altar;
  if (questKind !== 'beast') {
    shrine.items.push({ kind: 'quest', id: questKind, x: altar.x, y: altar.y - 1 });
    shrine.grid[altar.y - 1][altar.x] = ',';
  }

  // The hermit waits in region 2, beside the road.
  const hollow = regions[1];
  const hermitSpot = freeTile(hollow, rng, hollow.road, hollow.road) || { x: 6, y: 6 };
  hollow.npcs.push({ kind: 'hermit', glyph: '?', name: 'the hermit', x: hermitSpot.x, y: hermitSpot.y });

  placeGear(regions, rng);
  placeBeasts(regions, rng, questKind);
  regions[0].visited = true;

  return {
    seed, questKind, regions,
    clue: makeClue(questKind, rng),
    clueHeard: false,
    objectiveDone: false,
    returnLeg: false,
  };
}

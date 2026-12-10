// Turn engine: one keyboard turn at a time. Beasts declare their intent a
// turn ahead (tiles marked on the map, words in the panel); the player's
// answer — sidestep, brace, stagger with a stone, spend gear, use terrain,
// or simply strike first — is the tactical heart of the game.

import { Rng } from './rng.js';
import { generateWorld, makeEnemy, plainWalkable, reachable, inBounds } from './world.js';
import { GEAR, PACK_LIMIT, QUESTS, REGION_H, REGION_W, RETURN_BEASTS } from './data.js';

const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const SOLID = new Set(['#', '^', 'T', '%']);
const COVER = new Set(['T', '%']);

export class Game {
  constructor(seed) {
    this.world = generateWorld(seed);
    this.rng = new Rng(`${seed}:play`);
    this.regionIndex = 0;
    const start = this.world.regions[0].start;
    this.player = {
      x: start.x, y: start.y, hp: 24, maxHp: 24, stamina: 10, maxStamina: 10,
      pack: [], tonic: 1, ration: 1, stones: 3, braced: false, carryingRelic: false,
    };
    this.turn = 0;
    this.kills = 0;
    this.over = null; // 'won' | 'dead'
    this.swapOffer = null; // item index awaiting a pack-slot choice
    this.windClock = 0;
    this.log = [];
    this.say(`Seed ${seed}. ${QUESTS[this.world.questKind].title}: cross nine regions to the Summit Shrine.`);
    this.say('The hermit (?) in region 2 knows a true clue. Bump into him.');
    this.planIntents();
  }

  get region() { return this.world.regions[this.regionIndex]; }
  get quest() { return QUESTS[this.world.questKind]; }
  has(gearId) { return this.player.pack.includes(gearId); }

  say(text) {
    this.log.push({ turn: this.turn, text });
    if (this.log.length > 40) this.log.shift();
  }

  tileAt(x, y, region = this.region) {
    if (!inBounds(x, y)) return '#';
    return region.grid[y][x];
  }

  enemyAt(x, y) {
    return this.region.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y) || null;
  }

  npcAt(x, y) {
    return this.region.npcs.find((n) => n.x === x && n.y === y) || null;
  }

  itemAt(x, y) {
    return this.region.items.find((i) => i.x === x && i.y === y) || null;
  }

  /** Can the player stand here, given the gear in the pack? */
  playerCanStand(x, y) {
    const ch = this.tileAt(x, y);
    if (SOLID.has(ch)) return false;
    if (ch === '_') return this.has('rope');
    return true;
  }

  enemyCanStand(enemy, x, y) {
    const ch = this.tileAt(x, y);
    if (enemy.kind === 'wraith' || enemy.kind === 'bat' || enemy.kind === 'raven') {
      return ch !== '^' && inBounds(x, y);
    }
    if (SOLID.has(ch) || ch === '_' || ch === '~') return false;
    return inBounds(x, y);
  }

  lineClear(x0, y0, x1, y1) {
    const dx = Math.sign(x1 - x0); const dy = Math.sign(y1 - y0);
    let x = x0 + dx; let y = y0 + dy;
    while (x !== x1 || y !== y1) {
      if (SOLID.has(this.tileAt(x, y))) return false;
      x += dx; y += dy;
    }
    return true;
  }

  distToPlayer(e) {
    return Math.abs(e.x - this.player.x) + Math.abs(e.y - this.player.y);
  }

  nearCover(x, y) {
    return Object.values(DIRS).some(([dx, dy]) => COVER.has(this.tileAt(x + dx, y + dy)));
  }

  // ---------------------------------------------------------------- player

  /** Attempt a move/attack. Returns true if a turn was spent. */
  move(dx, dy) {
    if (this.over || this.swapOffer) return false;
    const p = this.player;
    const nx = p.x + dx; const ny = p.y + dy;
    const npc = this.npcAt(nx, ny);
    if (npc) { this.talkToHermit(); return this.endPlayerTurn(); }
    const foe = this.enemyAt(nx, ny);
    if (foe) { this.strike(foe, dx, dy); return this.endPlayerTurn(); }
    if (!this.playerCanStand(nx, ny)) {
      const ch = this.tileAt(nx, ny);
      if (ch === '_') this.say('A chasm. Without a rope (r) there is no crossing.');
      else if (ch === 'T') this.say('Pine branches bar the way — but they make fine cover.');
      else this.say('Solid mountain. No way through.');
      return false;
    }
    p.x = nx; p.y = ny;
    p.braced = false;
    const ch = this.tileAt(nx, ny);
    if (ch === ':' && !this.world.returnLeg) {
      this.say('Scree rattles — everything near knows where you are.');
      for (const e of this.region.enemies) if (this.distToPlayer(e) <= 7) e.awake = true;
    }
    if (ch === '~') { p.stamina = Math.max(0, p.stamina - 1); this.say('Meltwater soaks your boots (-1 stamina).'); }
    if (ch === '"' && !this.has('ward')) this.hurt(1, 'Curse-mist burns your lungs');
    if (ch === '=' && !this.has('crampons')) this.slide(dx, dy);
    this.stepOnTile(nx, ny);
    return this.endPlayerTurn();
  }

  slide(dx, dy) {
    const p = this.player;
    const nx = p.x + dx; const ny = p.y + dy;
    if (this.playerCanStand(nx, ny) && !this.enemyAt(nx, ny) && !this.npcAt(nx, ny)) {
      p.x = nx; p.y = ny;
      this.say('Ice! You slide a tile too far. Crampons (c) would bite.');
      this.stepOnTile(nx, ny);
    } else {
      this.say('Ice underfoot — you windmill and barely stay upright.');
    }
  }

  stepOnTile(x, y) {
    const ch = this.tileAt(x, y);
    if (ch === '>' && this.regionIndex < 8) this.enterRegion(this.regionIndex + 1, 'west');
    else if (ch === '<' && this.regionIndex > 0) this.enterRegion(this.regionIndex - 1, 'east');
    else if (ch === 'H') {
      if (this.world.objectiveDone) this.win();
      else this.say('Home cairn. Not yet — the quest is unsettled, and the mountain is watching.');
    }
    const item = this.itemAt(this.player.x, this.player.y);
    if (item) this.describeUnderfoot(item);
  }

  describeUnderfoot(item) {
    if (item.kind === 'gear') {
      const g = GEAR[item.id];
      this.say(`Here: ${g.name} (${g.glyph}) — ${g.desc} Press G to take (pack ${this.player.pack.length}/${PACK_LIMIT}).`);
    } else if (item.kind === 'supply') {
      this.say(`Here: ${item.id}. Press G to take.`);
    } else if (item.kind === 'quest') {
      this.say(this.world.questKind === 'relic'
        ? 'The sun relic & hums on the altar. Press G to take it — then run home.'
        : 'The curse stone O pulses. Strike it with G, again and again, until it shatters.');
    }
  }

  enterRegion(index, fromSide) {
    this.regionIndex = index;
    const region = this.region;
    region.visited = true;
    const gate = fromSide === 'west' ? region.westGate : region.eastGate;
    // Land beside the gate we came through, on plain ground.
    const candidates = fromSide === 'west'
      ? [[1, gate.y], [1, gate.y - 1], [1, gate.y + 1], [2, gate.y]]
      : [[REGION_W - 2, gate.y], [REGION_W - 2, gate.y - 1], [REGION_W - 2, gate.y + 1], [REGION_W - 3, gate.y]];
    const spot = candidates.find(([x, y]) => this.playerCanStand(x, y) && !this.enemyAt(x, y))
      || candidates[0];
    [this.player.x, this.player.y] = spot;
    this.say(`Region ${index + 1}/9 — ${region.name}. ${region.blurb}`);
    if (region.hazard === 'dark' && !this.has('lantern')) {
      this.say('Pitch dark. You see three tiles. The lantern was back in region 3…');
    }
    if (region.hazard === 'chasm' && !this.has('rope')) {
      this.say('The chasm cuts the region in two. The rope lies in the Dark Gallery (5).');
    }
  }

  talkToHermit() {
    if (!this.world.clueHeard) {
      this.world.clueHeard = true;
      this.say(`The hermit squints: ${this.world.clue}`);
    } else {
      this.say('The hermit nods at your pack. “Choose what you carry. The way back asks again.”');
    }
  }

  strike(foe, dx, dy) {
    const p = this.player;
    let dmg = 2 + (this.has('axe') ? 1 : 0);
    if ((foe.kind === 'sentinel' || foe.kind === 'beast') && this.has('pitons')) dmg += 2;
    if (foe.kind === 'sentinel') {
      const front = foe.facing.x === -dx && foe.facing.y === -dy;
      if (front && !this.has('pitons')) {
        dmg = Math.max(1, dmg - 2);
        this.say('Your blow rings off the sentinel\'s armored front. Strike its flank!');
      } else if (!front) {
        dmg += 1;
        this.say('Flank strike — stone cracks where no armor faces.');
      }
    }
    p.stamina = Math.max(0, p.stamina - 1);
    this.damageEnemy(foe, dmg, `You strike the ${foe.name}`);
    // A solid hit staggers a telegraphed attack: striking first is a defense.
    if (foe.hp > 0 && foe.intent.type !== 'wait' && foe.intent.type !== 'move') {
      foe.intent = { type: 'wait', tiles: [], text: 'staggered — its attack is spoiled' };
      this.say(`The ${foe.name} is staggered; its planned attack is spoiled.`);
    }
  }

  damageEnemy(foe, dmg, verb) {
    foe.hp -= dmg;
    foe.awake = true;
    if (foe.hp <= 0) {
      this.kills += 1;
      this.say(`${verb} for ${dmg} — the ${foe.name} falls.`);
      if (foe.kind === 'poacher') {
        this.region.items.push({ kind: 'supply', id: 'tonic', x: foe.x, y: foe.y });
        this.say('The poacher drops a tonic.');
      }
      if (foe.kind === 'beast') this.settleQuest('beast-slain');
      this.region.enemies = this.region.enemies.filter((e) => e !== foe);
    } else {
      this.say(`${verb} for ${dmg}. (${foe.name} HP ${foe.hp}/${foe.maxHp})`);
      if (foe.kind === 'beast' && foe.hp <= Math.floor(foe.maxHp / 2) && !foe.wounded) {
        foe.wounded = true;
        this.say('The beast is wounded past half — a horn blast [X] or one more push drives it out!');
      }
    }
  }

  hurt(amount, source) {
    const p = this.player;
    let dmg = amount;
    if (this.has('mail')) dmg = Math.max(0, dmg - 1);
    if (p.braced) dmg = Math.ceil(dmg / 2);
    p.hp -= dmg;
    this.say(`${source}: -${dmg} HP${p.braced ? ' (braced)' : ''}. (${Math.max(0, p.hp)}/${p.maxHp})`);
    if (p.hp <= 0) {
      this.over = 'dead';
      this.say('The mountain keeps what it catches. Death ends the run.');
    }
  }

  wait() {
    if (this.over || this.swapOffer) return false;
    this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 2);
    this.say('You wait, breathing thin air (+2 stamina).');
    return this.endPlayerTurn();
  }

  brace() {
    if (this.over || this.swapOffer) return false;
    this.player.braced = true;
    this.player.stamina = Math.max(0, this.player.stamina - 1);
    this.say('You brace behind your pack — the next hit lands half as hard, and wind cannot move you.');
    return this.endPlayerTurn();
  }

  throwStone() {
    const p = this.player;
    if (this.over || this.swapOffer) return false;
    if (p.stones <= 0) { this.say('No stones left. They lie scattered in the pass (s).'); return false; }
    const targets = this.region.enemies
      .filter((e) => this.distToPlayer(e) <= 6 && this.visible(e.x, e.y))
      .sort((a, b) => this.distToPlayer(a) - this.distToPlayer(b));
    if (!targets.length) { this.say('Nothing in stone range.'); return false; }
    p.stones -= 1;
    const foe = targets[0];
    this.damageEnemy(foe, 2, `Your stone cracks the ${foe.name}`);
    if (foe.hp > 0 && foe.intent.type !== 'wait' && foe.intent.type !== 'move') {
      foe.intent = { type: 'wait', tiles: [], text: 'staggered by your stone' };
      this.say(`Its telegraphed attack is spoiled — a stone well spent.`);
    }
    return this.endPlayerTurn();
  }

  drinkTonic() {
    const p = this.player;
    if (this.over || this.swapOffer) return false;
    if (p.tonic <= 0) { this.say('No tonic left.'); return false; }
    if (p.hp >= p.maxHp) { this.say('You are unhurt; save the tonic.'); return false; }
    p.tonic -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    this.say(`Tonic burns sweet. +8 HP (${p.hp}/${p.maxHp}).`);
    return this.endPlayerTurn();
  }

  eatRation() {
    const p = this.player;
    if (this.over || this.swapOffer) return false;
    if (p.ration <= 0) { this.say('No rations left.'); return false; }
    p.ration -= 1;
    p.stamina = p.maxStamina;
    this.say('Salt pork and hard bread. Stamina full.');
    return this.endPlayerTurn();
  }

  /** Contextual gear verb [X]: flare, haul, or horn — whichever you carry. */
  useGear() {
    const p = this.player;
    if (this.over || this.swapOffer) return false;
    if (this.has('horn') && this.region.enemies.some((e) => ['wolf', 'raven', 'beast'].includes(e.kind) && this.distToPlayer(e) <= 6)) {
      this.say('You blast the goat horn — the sound rolls off every peak.');
      for (const foe of [...this.region.enemies]) {
        if (this.distToPlayer(foe) > 6) continue;
        if (foe.kind === 'beast' && foe.wounded) { this.settleQuest('beast-frightened'); this.region.enemies = this.region.enemies.filter((e) => e !== foe); }
        else if (foe.kind === 'wolf' || foe.kind === 'raven') { foe.stunned = 2; foe.intent = { type: 'wait', tiles: [], text: 'cowering from the horn' }; this.say(`The ${foe.name} cowers, ears flat.`); }
      }
      return this.endPlayerTurn();
    }
    if (this.has('lantern') && this.region.enemies.some((e) => ['bat', 'wraith'].includes(e.kind) && this.distToPlayer(e) <= 3)) {
      this.say('Lantern flare! White fire in the dark.');
      for (const foe of this.region.enemies) {
        if (['bat', 'wraith'].includes(foe.kind) && this.distToPlayer(foe) <= 3) {
          foe.stunned = 2;
          foe.intent = { type: 'wait', tiles: [], text: 'blinded by the flare' };
        }
      }
      p.stamina = Math.max(0, p.stamina - 2);
      return this.endPlayerTurn();
    }
    if (this.has('rope')) {
      const foe = this.region.enemies
        .filter((e) => this.distToPlayer(e) >= 2 && this.distToPlayer(e) <= 4
          && (e.x === p.x || e.y === p.y) && this.lineClear(p.x, p.y, e.x, e.y))
        .sort((a, b) => this.distToPlayer(a) - this.distToPlayer(b))[0];
      if (foe) {
        const dx = Math.sign(p.x - foe.x); const dy = Math.sign(p.y - foe.y);
        let x = foe.x; let y = foe.y;
        while (Math.abs(x - p.x) + Math.abs(y - p.y) > 1 && this.enemyCanStand(foe, x + dx, y + dy)) { x += dx; y += dy; }
        foe.x = x; foe.y = y;
        foe.intent = { type: 'wait', tiles: [], text: 'hauled off balance by your rope' };
        this.say(`Rope-work! You haul the ${foe.name} in close, off balance.`);
        return this.endPlayerTurn();
      }
    }
    this.say('No gear trick applies here. (Horn scares beasts, lantern flares in the dark, rope hauls a beast in line.)');
    return false;
  }

  /** [G] take what is underfoot; a full pack forces the swap choice. */
  take() {
    if (this.over) return false;
    const item = this.itemAt(this.player.x, this.player.y);
    if (!item) { this.say('Nothing here to take.'); return false; }
    if (item.kind === 'quest') return this.touchQuest(item);
    if (item.kind === 'supply') {
      this.player[item.id === 'stones' ? 'stones' : item.id] += item.id === 'stones' ? 2 : 1;
      this.region.items = this.region.items.filter((i) => i !== item);
      this.say(`Taken: ${item.id}.`);
      return this.endPlayerTurn();
    }
    if (this.player.pack.length < PACK_LIMIT) {
      this.player.pack.push(item.id);
      this.region.items = this.region.items.filter((i) => i !== item);
      this.say(`Packed: ${GEAR[item.id].name} (${this.player.pack.length}/${PACK_LIMIT}). ${GEAR[item.id].desc}`);
      return this.endPlayerTurn();
    }
    this.swapOffer = item;
    this.say(`Pack full (${PACK_LIMIT}/${PACK_LIMIT}). Swap out a piece for the ${GEAR[item.id].name}? Press 1-${PACK_LIMIT}, or Esc to leave it.`);
    return false; // choosing is free; the swap itself spends the turn
  }

  resolveSwap(slot) {
    if (!this.swapOffer) return false;
    const item = this.swapOffer;
    this.swapOffer = null;
    if (slot === null) { this.say(`You leave the ${GEAR[item.id].name} where it lies.`); return false; }
    const dropped = this.player.pack[slot];
    this.player.pack[slot] = item.id;
    this.region.items = this.region.items.filter((i) => i !== item);
    this.region.items.push({ kind: 'gear', id: dropped, x: this.player.x, y: this.player.y });
    this.say(`Swapped: dropped ${GEAR[dropped].name}, packed ${GEAR[item.id].name}. The dropped piece stays here if you return for it.`);
    return this.endPlayerTurn();
  }

  touchQuest(item) {
    if (this.world.questKind === 'relic') {
      this.region.items = this.region.items.filter((i) => i !== item);
      this.player.carryingRelic = true;
      this.settleQuest('relic-taken');
      return this.endPlayerTurn();
    }
    // Curse stone: three solid strikes shatter it.
    item.hp = (item.hp ?? 6) - 2;
    if (item.hp <= 0) {
      this.region.items = this.region.items.filter((i) => i !== item);
      this.say('The curse stone shatters in a ring of violet sparks!');
      this.settleQuest('curse-broken');
    } else {
      this.say(`You strike the curse stone — cracks spread. (${item.hp} strength left)`);
    }
    return this.endPlayerTurn();
  }

  settleQuest(how) {
    if (this.world.objectiveDone) return;
    this.world.objectiveDone = true;
    this.say(this.quest.done);
    this.transformPass();
  }

  /** The return leg: the pass you crossed is not the pass you recross. */
  transformPass() {
    this.world.returnLeg = true;
    const rng = this.rng;
    this.world.regions.forEach((region, i) => {
      region.changed = true;
      // Rockfalls choke old shortcuts — but never seal the road home.
      for (let n = 0; n < 6; n += 1) {
        const x = rng.int(2, REGION_W - 3); const y = rng.int(2, REGION_H - 3);
        if (!['.', ',', ':', '='].includes(region.grid[y][x])) continue;
        const before = region.grid[y][x];
        region.grid[y][x] = '%';
        const west = i === 0 ? { x: 3, y: 9 } : { x: 1, y: region.westGate.y };
        const east = i === 8 ? { x: REGION_W - 4, y: 9 } : { x: REGION_W - 2, y: region.eastGate.y };
        const passable = (ch) => plainWalkable(ch) || ch === '_' || ch === '"';
        if (!this.pathExists(region, west, east, passable)) region.grid[y][x] = before;
      }
      // Ice cracks into meltwater; mist thickens; the storm sends new beasts.
      for (let y = 1; y < REGION_H - 1; y += 1) {
        for (let x = 1; x < REGION_W - 1; x += 1) {
          if (region.grid[y][x] === '=' && rng.chance(0.4)) region.grid[y][x] = '~';
          if (i === 7 && region.grid[y][x] === ',' && rng.chance(0.3)) region.grid[y][x] = '"';
        }
      }
      for (const kind of RETURN_BEASTS[i + 1]) {
        const x = rng.int(4, REGION_W - 5); const y = rng.int(2, REGION_H - 3);
        if (plainWalkable(region.grid[y][x]) || region.grid[y][x] === '"') {
          const foe = makeEnemy(kind, x, y, rng);
          foe.awake = true;
          region.enemies.push(foe);
        }
      }
    });
    // The hermit is gone; his cache remains.
    const hollow = this.world.regions[1];
    if (hollow.npcs.length) {
      const spot = hollow.npcs[0];
      hollow.items.push({ kind: 'supply', id: 'tonic', x: spot.x, y: spot.y });
      hollow.npcs = [];
    }
    this.say('THE PASS HAS CHANGED: storm wind, rockfalls, cracked ice, thicker mist, new beasts. Get home to H in region 1.');
    this.planIntents();
  }

  pathExists(region, from, to, passable) {
    const seen = new Set([`${from.x},${from.y}`]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) return true;
      for (const [dx, dy] of Object.values(DIRS)) {
        const x = cur.x + dx; const y = cur.y + dy;
        if (!inBounds(x, y) || seen.has(`${x},${y}`)) continue;
        if (!passable(region.grid[y][x])) continue;
        seen.add(`${x},${y}`);
        queue.push({ x, y });
      }
    }
    return false;
  }

  win() {
    this.over = 'won';
    this.say('You set your hand on the home cairn. The mountain lets you go — this time.');
  }

  // ----------------------------------------------------------------- beasts

  visible(x, y) {
    const dark = this.region.hazard === 'dark';
    const radius = dark ? (this.has('lantern') ? 8 : 3) : 99;
    return Math.max(Math.abs(x - this.player.x), Math.abs(y - this.player.y)) <= radius;
  }

  /** Decide and declare every awake beast's next move. */
  planIntents() {
    for (const foe of this.region.enemies) foe.intent = this.planIntent(foe);
  }

  planIntent(foe) {
    const p = this.player;
    const dist = this.distToPlayer(foe);
    if (foe.stunned > 0) return { type: 'wait', tiles: [], text: 'stunned' };
    if (!foe.awake && dist > 6) return { type: 'wait', tiles: [], text: 'has not noticed you' };
    foe.awake = true;
    foe.facing = { x: Math.sign(p.x - foe.x) || foe.facing.x, y: Math.sign(p.y - foe.y) };
    if (Math.abs(p.x - foe.x) >= Math.abs(p.y - foe.y)) foe.facing = { x: Math.sign(p.x - foe.x), y: 0 };
    else foe.facing = { x: 0, y: Math.sign(p.y - foe.y) };
    const aligned = foe.x === p.x || foe.y === p.y;
    const clear = aligned && this.lineClear(foe.x, foe.y, p.x, p.y);
    const lineTiles = (n) => {
      const dx = Math.sign(p.x - foe.x); const dy = Math.sign(p.y - foe.y);
      return Array.from({ length: n }, (_, i) => ({ x: foe.x + dx * (i + 1), y: foe.y + dy * (i + 1) }));
    };

    switch (foe.kind) {
      case 'wolf':
        if (clear && dist >= 2 && dist <= 3) return { type: 'lunge', tiles: lineTiles(dist), text: `will LUNGE ${dist} tiles onto your tile — sidestep, brace [B], or stagger it` };
        break;
      case 'goat':
      case 'beast':
        if (foe.kind === 'beast' && dist <= 2) {
          const tiles = [];
          for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) tiles.push({ x: p.x + dx, y: p.y + dy });
          return { type: 'slam', tiles, text: 'will SLAM the marked 3x3 — leave the mark or brace [B]' };
        }
        if (clear && dist >= 2 && dist <= 6) return { type: 'charge', tiles: lineTiles(dist), text: 'will CHARGE down the marked line — step aside and let rock stop it' };
        break;
      case 'sentinel':
        if (dist <= 2) {
          const tiles = [];
          for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) tiles.push({ x: p.x + dx, y: p.y + dy });
          return { type: 'slam', tiles, text: 'will SLAM the marked 3x3 — leave the mark, then strike its flank' };
        }
        break;
      case 'poacher':
        if (foe.hp <= 2) return { type: 'flee', tiles: [], text: 'is fleeing — chase it for its tonic, or let it go' };
        if (clear && dist >= 3 && dist <= 7) return { type: 'shoot', tiles: lineTiles(dist), text: 'will THROW a spear down the marked line — break the line or take cover by T/%' };
        break;
      case 'wraith':
        if (clear && dist >= 2 && dist <= 6) return { type: 'bolt', tiles: lineTiles(dist), text: this.has('ward') ? 'will cast a curse bolt — your ward charm will turn it aside' : 'will cast a CURSE BOLT down the marked line — break the line!' };
        break;
      case 'raven':
        if (dist >= 2 && dist <= 5) return { type: 'dive', tiles: [{ x: p.x, y: p.y }], text: 'will DIVE at your pack to steal — move, brace, or swat it first' };
        break;
      case 'bat':
        if (this.has('lantern') && dist <= 3) return { type: 'flee', tiles: [], text: 'shies from your lantern light' };
        break;
      default:
        break;
    }
    return { type: 'move', tiles: [], text: 'stalks toward you' };
  }

  stepToward(foe, flee = false) {
    const p = this.player;
    const options = Object.values(DIRS)
      .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
      .filter((t) => this.enemyCanStand(foe, t.x, t.y)
        && !(t.x === p.x && t.y === p.y) && !this.enemyAt(t.x, t.y) && !this.npcAt(t.x, t.y));
    if (!options.length) return;
    if (foe.kind === 'bat' && this.rng.chance(0.45)) {
      const t = this.rng.pick(options);
      foe.x = t.x; foe.y = t.y;
      return;
    }
    options.sort((a, b) => {
      const da = Math.abs(a.x - p.x) + Math.abs(a.y - p.y);
      const db = Math.abs(b.x - p.x) + Math.abs(b.y - p.y);
      return flee ? db - da : da - db;
    });
    // Poachers keep their throwing distance.
    if (foe.kind === 'poacher' && !flee && this.distToPlayer(foe) <= 3) {
      const away = options[options.length - 1];
      foe.x = away.x; foe.y = away.y;
      return;
    }
    foe.x = options[0].x; foe.y = options[0].y;
  }

  executeIntent(foe) {
    const p = this.player;
    const intent = foe.intent;
    if (foe.stunned > 0) { foe.stunned -= 1; return; }
    const onPlayer = intent.tiles.some((t) => t.x === p.x && t.y === p.y);
    switch (intent.type) {
      case 'lunge': {
        const dx = Math.sign(p.x - foe.x); const dy = Math.sign(p.y - foe.y);
        let x = foe.x; let y = foe.y;
        for (let i = 0; i < 3; i += 1) {
          if (!this.enemyCanStand(foe, x + dx, y + dy)) break;
          x += dx; y += dy;
          if (x === p.x && y === p.y) break;
        }
        if (x === p.x && y === p.y) {
          this.hurt(foe.dmg, `The ${foe.name} lunges into you`);
          x -= dx; y -= dy;
        } else this.say(`The ${foe.name} lunges through empty air where you stood.`);
        foe.x = x; foe.y = y;
        break;
      }
      case 'charge': {
        const dx = Math.sign(p.x - foe.x) || foe.facing.x;
        const dy = Math.sign(p.y - foe.y) || foe.facing.y;
        let x = foe.x; let y = foe.y; let hitWall = false;
        for (let i = 0; i < 7; i += 1) {
          const nx = x + dx; const ny = y + dy;
          if (nx === p.x && ny === p.y) {
            this.hurt(foe.dmg, `The ${foe.name} charges into you`);
            if (!p.braced && !this.has('crampons') && this.playerCanStand(p.x + dx, p.y + dy) && !this.enemyAt(p.x + dx, p.y + dy)) {
              p.x += dx; p.y += dy;
              this.say('You are knocked a tile back!');
            }
            break;
          }
          if (!this.enemyCanStand(foe, nx, ny)) { hitWall = true; break; }
          x = nx; y = ny;
        }
        foe.x = x; foe.y = y;
        if (hitWall) {
          foe.stunned = 1;
          this.say(`The ${foe.name} charges headlong into rock and stuns itself. Strike now!`);
        }
        break;
      }
      case 'slam':
        if (onPlayer) this.hurt(foe.dmg, `The ${foe.name}'s slam catches you`);
        else this.say(`The ${foe.name} slams empty stone. The whole slope rings.`);
        break;
      case 'shoot':
        if (onPlayer && foe.x === p.x || onPlayer && foe.y === p.y) {
          let dmg = foe.dmg;
          if (this.nearCover(p.x, p.y)) { dmg = Math.max(0, dmg - 2); this.say('Cover! Pine and boulder swallow most of the spear.'); }
          if (this.has('cloak')) dmg = Math.max(0, dmg - 1);
          if (dmg > 0) this.hurt(dmg, 'A spear finds you');
          else this.say('The spear clatters away harmlessly.');
        } else this.say('A spear whistles through where you stood.');
        break;
      case 'bolt':
        if (onPlayer && (foe.x === p.x || foe.y === p.y)) {
          if (this.has('ward')) this.say('The curse bolt breaks on your ward charm in violet sparks.');
          else {
            this.hurt(foe.dmg, 'The curse bolt strikes');
            p.stamina = Math.max(0, p.stamina - 2);
          }
        } else this.say('A curse bolt scorches the stone beside you.');
        break;
      case 'dive': {
        foe.x = p.x; foe.y = p.y;
        if (p.braced) this.say('The raven bounces off your raised pack.');
        else if (p.ration > 0 && this.rng.chance(0.6)) { p.ration -= 1; this.say('The raven snatches a ration and is gone upward!'); }
        else if (p.stones > 0) { p.stones -= 1; this.say('The raven steals a throwing stone, the thief.'); }
        else this.hurt(1, 'The raven pecks');
        // It does not stay on your tile.
        const perch = Object.values(DIRS).map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }))
          .find((t) => this.enemyCanStand(foe, t.x, t.y) && !this.enemyAt(t.x, t.y));
        if (perch) { foe.x = perch.x; foe.y = perch.y; }
        break;
      }
      case 'flee':
        this.stepToward(foe, true);
        if (foe.kind === 'poacher' && this.distToPlayer(foe) > 9) {
          this.region.enemies = this.region.enemies.filter((e) => e !== foe);
          this.say('The poacher slips away over the ridge.');
        }
        break;
      case 'move': {
        if (this.distToPlayer(foe) === 1) {
          this.hurt(foe.dmg, `The ${foe.name} bites and claws`);
        } else if (foe.kind === 'sentinel' && this.turn % 2 === 0) {
          // Sentinels move every other turn: slow, but the slam is the threat.
          this.say('The stone sentinel grinds a step closer in its mind, and waits.');
        } else {
          this.stepToward(foe);
        }
        break;
      }
      default:
        break;
    }
  }

  /** Wind on the Col, and storm wind everywhere exposed on the way back. */
  windPhase() {
    const exposed = this.region.hazard === 'wind' || (this.world.returnLeg && [2, 6].includes(this.regionIndex));
    if (!exposed || this.over) return;
    this.windClock += 1;
    if (this.windClock % 3 !== 0) {
      if (this.windClock % 3 === 2) this.say('The wind rises — a gust is coming next turn. Brace [B], take cover, or trust a cloak.');
      return;
    }
    if (this.has('cloak')) { this.say('A gust tears past; your storm cloak sheds it.'); return; }
    if (this.player.braced) { this.say('The gust hits; braced, you hold your ground.'); return; }
    if (this.nearCover(this.player.x, this.player.y)) { this.say('The gust breaks on the boulders beside you.'); return; }
    const dx = this.world.returnLeg ? -1 : 1;
    const nx = this.player.x + dx;
    if (this.playerCanStand(nx, this.player.y) && !this.enemyAt(nx, this.player.y)) {
      this.player.x = nx;
      this.say(`The gust shoves you ${dx > 0 ? 'east' : 'west'}!`);
      this.stepOnTile(nx, this.player.y);
    } else this.say('The gust slams you against the rock.');
  }

  endPlayerTurn() {
    if (this.over) { this.planIntents(); return true; }
    this.turn += 1;
    for (const foe of [...this.region.enemies]) {
      if (foe.hp > 0 && this.region.enemies.includes(foe)) this.executeIntent(foe);
      if (this.over) break;
    }
    this.windPhase();
    this.player.braced = false;
    if (this.turn % 6 === 0) {
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 1);
    }
    if (this.player.carryingRelic && this.turn % 30 === 0 && this.regionIndex > 0) {
      const foe = makeEnemy('wraith', Math.max(1, this.player.x - 6), this.player.y, this.rng);
      foe.awake = true;
      this.region.enemies.push(foe);
      this.say('The relic\'s glow draws a curse wraith out of the stone!');
    }
    this.planIntents();
    return true;
  }

  /** The most dangerous declared intent near the player, for the panel. */
  headlineIntent() {
    const rank = { slam: 5, charge: 5, lunge: 4, bolt: 4, shoot: 4, dive: 3, move: 1, flee: 1, wait: 0 };
    return this.region.enemies
      .filter((e) => e.hp > 0 && this.visible(e.x, e.y) && this.distToPlayer(e) <= 8)
      .sort((a, b) => (rank[b.intent.type] || 0) - (rank[a.intent.type] || 0)
        || this.distToPlayer(a) - this.distToPlayer(b))[0] || null;
  }

  outcome() {
    const visited = this.world.regions.filter((r) => r.visited).length;
    return {
      result: this.over, seed: this.world.seed, quest: this.quest.title,
      turns: this.turn, kills: this.kills, regionsVisited: visited,
      objectiveDone: this.world.objectiveDone,
      pack: this.player.pack.map((id) => GEAR[id].name),
      hp: Math.max(0, this.player.hp),
    };
  }
}

// Screenshot scenes (?shot=encounter|explore|return|end). Each scene drives
// the real engine into that state — real regions, real gear, real declared
// intents, the real return-leg transformation — so a screenshot is a frame
// of the game itself, never a mock-up. Same seed, same frame.

function placeBeside(game, regionIndex, anchor, dx, dy) {
  game.regionIndex = regionIndex;
  game.region.visited = true;
  for (let r = 0; r < 6; r += 1) {
    for (const [ox, oy] of [[dx, dy], [dx, dy + r], [dx, dy - r], [dx + r, dy], [dx - r, dy]]) {
      const x = anchor.x + ox; const y = anchor.y + oy;
      if (game.playerCanStand(x, y) && !game.enemyAt(x, y) && !game.npcAt(x, y)) {
        game.player.x = x; game.player.y = y;
        return true;
      }
    }
  }
  return false;
}

function markVisited(game, upto) {
  game.world.regions.forEach((region, i) => { if (i <= upto) region.visited = true; });
}

/** Cover: an ordinary encounter with a real choice — a wolf's declared lunge. */
function stageEncounter(game) {
  markVisited(game, 1);
  game.player.pack = ['axe'];
  const wolf = game.world.regions[1].enemies.find((e) => e.kind === 'wolf')
    || game.world.regions[3].enemies.find((e) => e.kind === 'wolf');
  const regionIndex = game.world.regions.findIndex((r) => r.enemies.includes(wolf));
  wolf.awake = true;
  // Stand three tiles east of the wolf, in its line: it declares the lunge.
  placeBeside(game, regionIndex, wolf, 3, 0);
  game.world.clueHeard = true;
  game.say('The wolf drops its head and gathers itself. Red tiles: where it will land.');
  game.planIntents();
}

/** Exploration: the hermit's true clue and a full-pack gear decision. */
function stageExplore(game) {
  markVisited(game, 2);
  game.world.clueHeard = true;
  game.player.pack = ['axe', 'crampons', 'lantern', 'mail'];
  const hollow = game.world.regions[1];
  const hermit = hollow.npcs[0];
  if (hermit) placeBeside(game, 1, hermit, 2, 1);
  // A fifth piece underfoot forces the swap choice the game is about.
  const spare = { kind: 'gear', id: 'rope', x: game.player.x, y: game.player.y };
  game.region.items.push(spare);
  game.swapOffer = spare;
  game.turn = 47;
  game.say('The hermit has spoken truly. Now the pack decides: four slots, five answers.');
  game.planIntents();
}

/** The way back: quest settled, storm up, the pass visibly changed. */
function stageReturn(game) {
  markVisited(game, 8);
  game.world.clueHeard = true;
  game.player.pack = ['crampons', 'lantern', 'rope', 'ward'];
  if (game.world.questKind === 'relic') game.player.carryingRelic = true;
  game.player.hp = 15;
  game.turn = 212;
  game.log = [];
  game.settleQuest('screenshot');
  // Recrossing the Wind Col in the storm, a fresh goat already declaring.
  game.regionIndex = 6;
  const goat = game.region.enemies.find((e) => e.kind === 'goat');
  if (goat) {
    goat.awake = true;
    placeBeside(game, 6, goat, 4, 0);
  } else {
    game.player.x = 18; game.player.y = 9;
  }
  game.say('Rockfalls choke the old road, the wind has turned, and new beasts hunt the storm.');
  game.planIntents();
}

/** The run's end: home again, outcome reported. */
function stageEnd(game) {
  markVisited(game, 8);
  game.world.clueHeard = true;
  game.player.pack = ['crampons', 'rope', 'ward', 'axe'];
  if (game.world.questKind === 'relic') game.player.carryingRelic = true;
  game.turn = 268;
  game.kills = 7;
  game.settleQuest('screenshot');
  game.regionIndex = 0;
  game.player.x = 3; game.player.y = 9;
  game.win();
  game.planIntents();
}

export function stageShot(game, name) {
  if (name === 'encounter') stageEncounter(game);
  else if (name === 'explore') stageExplore(game);
  else if (name === 'return') stageReturn(game);
  else if (name === 'end') stageEnd(game);
  return name === 'end' ? 'end' : null;
}

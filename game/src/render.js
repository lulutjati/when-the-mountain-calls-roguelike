// Rendering: the ASCII map, the nine-region pass strip, and a side panel
// that always names the seed, region, quest, clue, gear and the nearest
// beast's declared intent — the whole game state readable at a glance.

import { GEAR, PACK_LIMIT, REGION_H, REGION_W, REGIONS } from './data.js';

const TERRAIN_CLASS = {
  '#': 't-rock', '^': 't-peak', T: 't-pine', '%': 't-boulder', '.': 't-ground',
  ',': 't-snow', ':': 't-scree', '=': 't-ice', '~': 't-water', _: 't-chasm',
  '"': 't-mist', '>': 't-gate', '<': 't-gate', H: 't-home', A: 't-shrine',
};
const ITEM_GLYPH = { tonic: 't', ration: 'f', stones: 's' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function mapHtml(game) {
  const region = game.region;
  const p = game.player;
  const intentTiles = new Map();
  for (const foe of region.enemies) {
    if (!game.visible(foe.x, foe.y)) continue;
    for (const t of foe.intent.tiles) intentTiles.set(`${t.x},${t.y}`, 'intent');
  }
  const rows = [];
  for (let y = 0; y < REGION_H; y += 1) {
    let row = '';
    for (let x = 0; x < REGION_W; x += 1) {
      let glyph = region.grid[y][x];
      let cls = TERRAIN_CLASS[glyph] || 't-ground';
      const item = game.itemAt(x, y);
      if (item) {
        if (item.kind === 'gear') { glyph = GEAR[item.id].glyph; cls = 'e-item'; }
        else if (item.kind === 'supply') { glyph = ITEM_GLYPH[item.id]; cls = 'e-item'; }
        else { glyph = game.world.questKind === 'relic' ? '&' : 'O'; cls = 'e-quest'; }
      }
      const npc = game.npcAt(x, y);
      if (npc) { glyph = npc.glyph; cls = 'e-npc'; }
      const foe = game.enemyAt(x, y);
      if (foe && game.visible(x, y)) {
        glyph = foe.glyph;
        cls = foe.hp <= foe.maxHp / 3 ? 'e-enemy-weak' : 'e-enemy';
      }
      if (x === p.x && y === p.y) { glyph = '@'; cls = 'e-player'; }
      if (!game.visible(x, y)) { glyph = ' '; cls = 't-dark'; }
      const mark = intentTiles.get(`${x},${y}`);
      if (mark && !(x === p.x && y === p.y)) cls += ` ${mark}`;
      if (mark && x === p.x && y === p.y) cls += ' intent';
      row += `<span class="${cls}">${esc(glyph)}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function passStripHtml(game) {
  return REGIONS.map((meta, i) => {
    const region = game.world.regions[i];
    const classes = ['region-chip'];
    if (region.visited) classes.push('visited');
    if (i === game.regionIndex) classes.push('here');
    if (i === 8 && !game.world.objectiveDone) classes.push('goal');
    if (i === 0 && game.world.objectiveDone) classes.push('goal');
    if (region.changed) classes.push('changed');
    const mark = i === 8 && !game.world.objectiveDone ? ' ★' : i === 0 && game.world.objectiveDone ? ' ★' : '';
    return `<div class="${classes.join(' ')}"><span class="num">${i + 1}${mark}</span>${esc(meta.short)}</div>`;
  }).join('');
}

function bar(value, max, cls) {
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return `<span class="bar"><i class="${cls}" style="width:${pct}%"></i></span>`;
}

export function render(game, els) {
  const p = game.player;
  const region = game.region;
  els.seedline.innerHTML = `seed <b>${esc(game.world.seed)}</b> · turn ${game.turn}`
    + (game.world.returnLeg ? ' · <b>THE WAY BACK</b>' : '');
  els.passStrip.innerHTML = passStripHtml(game);
  els.banner.innerHTML = `Region ${game.regionIndex + 1}/9 — ${esc(region.name)}`
    + ` <span class="hazard">${esc(region.blurb)}</span>`;
  els.map.innerHTML = mapHtml(game);
  els.controls.innerHTML = '<b>←↑↓→/WASD</b> move &amp; strike · <b>.</b> wait · <b>B</b> brace'
    + ' · <b>F</b> throw stone · <b>G</b> take · <b>X</b> gear trick · <b>Q</b> tonic'
    + ' · <b>E</b> ration · <b>H</b> help · <b>R</b> restart';

  const objective = game.world.objectiveDone
    ? 'Quest settled. Return west to the home cairn H in region 1 — the pass has changed.'
    : game.quest.goal;
  els.quest.innerHTML = `<h3>QUEST · ${esc(game.quest.title.toUpperCase())}</h3>`
    + `<div class="quest-name">${game.world.objectiveDone ? '↩ Get home alive' : esc(game.quest.title)}</div>`
    + `<div>${esc(objective)}</div>`
    + (game.world.clueHeard
      ? `<div class="clue">True clue: ${esc(game.world.clue)}</div>`
      : '<div class="clue">Clue: the hermit (?) in region 2 knows the way. It will be true.</div>');

  els.vitals.innerHTML = `<h3>ADVENTURER @</h3>`
    + `HP ${bar(p.hp, p.maxHp, 'hp')} ${Math.max(0, p.hp)}/${p.maxHp}`
    + ` &nbsp; stamina ${bar(p.stamina, p.maxStamina, 'st')} ${p.stamina}/${p.maxStamina}<br>`
    + `tonic [Q] ×${p.tonic} · ration [E] ×${p.ration} · stones [F] ×${p.stones}`
    + (p.carryingRelic ? ' · <b style="color:#ffdf8e">carrying the sun relic &amp;</b>' : '')
    + (p.braced ? ' · braced' : '');

  const foe = game.headlineIntent();
  if (foe) {
    els.encounter.className = 'box';
    els.encounter.innerHTML = `<h3>ENCOUNTER — DECLARED INTENT</h3>`
      + `<div class="intent-line">${esc(foe.glyph)} ${esc(foe.name)} (HP ${foe.hp}/${foe.maxHp}) ${esc(foe.intent.text)}.</div>`
      + '<div class="options">Your move: <b>sidestep</b> off the marked tiles, <b>[B]</b> brace, '
      + '<b>[F]</b> stagger it with a stone, <b>strike</b> it first, use <b>cover/terrain</b>, '
      + 'spend a <b>[X]</b> gear trick — or walk away. Every beast declares; you decide.</div>';
  } else {
    els.encounter.className = 'box calm';
    els.encounter.innerHTML = '<h3>ENCOUNTER</h3><div>No beast has declared an intent. '
      + 'When one does, its marked tiles show exactly where not to stand.</div>';
  }

  const slots = [];
  for (let i = 0; i < PACK_LIMIT; i += 1) {
    const id = p.pack[i];
    slots.push(id
      ? `<span class="pack-slot">${i + 1}. ${GEAR[id].glyph} ${esc(GEAR[id].name)}</span>`
      : `<span class="pack-slot empty">${i + 1}. — empty —</span>`);
  }
  let packHtml = `<h3>PACK ${p.pack.length}/${PACK_LIMIT} — GEAR IS THE DECISION</h3>${slots.join('')}`;
  if (game.swapOffer) {
    const g = GEAR[game.swapOffer.id];
    packHtml += `<div class="swap">Pack full! Swap which piece for the ${esc(g.name)} (${g.glyph})? `
      + `Press 1–${PACK_LIMIT} to drop that piece here, Esc to leave the ${esc(g.name)}. `
      + 'Remember: the way back asks for the old gear again.</div>';
  } else {
    const under = game.itemAt(p.x, p.y);
    if (under && under.kind === 'gear') {
      packHtml += `<div>Underfoot: <b>${esc(GEAR[under.id].name)}</b> — ${esc(GEAR[under.id].desc)} Press G.</div>`;
    }
  }
  els.pack.innerHTML = packHtml;

  const lines = game.log.slice(-5);
  els.log.innerHTML = '<h3>LOG</h3>' + lines
    .map((entry, i) => `<div class="${i === lines.length - 1 ? 'new' : ''}">${esc(entry.text)}</div>`)
    .join('');

  els.legend.innerHTML = '<h3>LEGEND</h3>'
    + '<b>@</b> you · <b>W</b> wolf <b>G</b> goat <b>R</b> raven <b>B</b> bat <b>S</b> sentinel '
    + '<b>X</b> wraith <b>P</b> poacher <b>Y</b> beast · <b>?</b> hermit · <b>H</b> home '
    + '<b>&gt;&lt;</b> gates · <b>#^</b> rock <b>T%</b> cover <b>=</b> ice <b>_</b> chasm '
    + '<b>"</b> mist <b>:</b> scree <b>~</b> meltwater · <span style="color:#ff6b5e">red tiles</span> = declared danger';

  els.credits.textContent = 'Art: original ASCII + CSS, drawn by the game itself — no external assets, '
    + 'no network requests. Original work; no libraries. Same seed, same pass: share ?seed=YOURSEED.';
  els.status.textContent = game.log.length ? game.log[game.log.length - 1].text : '';
}

export function overlayHtml(game, kind) {
  if (kind === 'help') {
    return `<div class="overlay-card"><h2>HOW TO CROSS</h2>
      <p class="big">Nine regions, one @, one quest per seed. Settle it in region 9,
      then come back through a pass that has changed. Death ends the run.</p>
      <table>
      <tr><td>Move / strike</td><td>Arrows or WASD (bump a beast to hit it)</td></tr>
      <tr><td>Wait / brace</td><td>. waits (+stamina) · B braces (half damage, wind-proof)</td></tr>
      <tr><td>Stone / gear</td><td>F throws (staggers a declared attack) · X gear trick</td></tr>
      <tr><td>Take / swap</td><td>G takes; a full pack (4) forces a swap choice</td></tr>
      <tr><td>Supplies</td><td>Q tonic +8 HP · E ration, full stamina</td></tr>
      <tr><td>Restart</td><td>R new seed · same seed always rebuilds the same pass</td></tr>
      </table>
      <p>Every beast <b>declares its next move</b>: red tiles are where it will strike.
      Sidestep, brace, stagger, take cover, spend gear, or strike first — ordinary
      encounters are won by the choice, not the stats. Gear gates the pass:
      crampons for ice, lantern for dark, rope for the chasm, cloak for wind,
      ward for curse-mist — and the pack holds only four.</p>
      <p><b>Press H or Esc to return to the mountain.</b></p></div>`;
  }
  const o = game.outcome();
  const won = o.result === 'won';
  return `<div class="overlay-card"><h2>${won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU'}</h2>
    <p class="big">${won
      ? `Quest settled and home again: ${esc(o.quest)}, seed ${esc(o.seed)}.`
      : `Death ends the run. ${esc(o.quest)} on seed ${esc(o.seed)} goes unsettled — this time.`}</p>
    <table>
    <tr><td>Outcome</td><td>${won ? 'Returned home alive' : 'Died in the pass'}</td></tr>
    <tr><td>Quest</td><td>${esc(o.quest)}${o.objectiveDone ? ' (settled)' : ''}</td></tr>
    <tr><td>Turns</td><td>${o.turns}</td></tr>
    <tr><td>Regions seen</td><td>${o.regionsVisited}/9</td></tr>
    <tr><td>Beasts felled</td><td>${o.kills}</td></tr>
    <tr><td>Gear carried</td><td>${o.pack.length ? esc(o.pack.join(', ')) : 'none'}</td></tr>
    <tr><td>Seed</td><td>${esc(o.seed)}</td></tr>
    </table>
    <p><b>Press R for a new seed, or Enter to retry seed ${esc(o.seed)}.</b></p></div>`;
}

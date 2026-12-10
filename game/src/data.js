// Static game data: the nine regions, the gear that gates them, the beasts
// that telegraph their intentions, and the three quests a seed can set.

export const REGION_W = 36;
export const REGION_H = 19;
export const PACK_LIMIT = 4;

/** The pass, west to east. Each region's hazard is answered by one piece of gear. */
export const REGIONS = [
  { name: 'Trailhead Pines', short: 'Pines', ground: ',', hazard: 'none',
    blurb: 'The cairn H marks home. Cross the pass, settle the quest, come back.' },
  { name: "Hermit's Hollow", short: 'Hollow', ground: ',', hazard: 'none',
    blurb: 'Smoke rises here. Someone knows the pass — bump the ? and listen.' },
  { name: 'Scree Slope', short: 'Scree', ground: ':', hazard: 'scree',
    blurb: 'Loose stone : rattles underfoot and wakes whatever hunts nearby.' },
  { name: 'The Icefall', short: 'Icefall', ground: '=', hazard: 'ice',
    blurb: 'Blue ice = slides you a tile too far. Crampons bite and hold.' },
  { name: 'The Dark Gallery', short: 'Gallery', ground: '.', hazard: 'dark',
    blurb: 'No daylight reaches here. A lantern is eyes; without one, guess.' },
  { name: 'Chasm of Bells', short: 'Chasm', ground: '.', hazard: 'chasm',
    blurb: 'The chasm _ swallows the careless. A rope makes it a road.' },
  { name: 'The Wind Col', short: 'Wind Col', ground: ',', hazard: 'wind',
    blurb: 'Gusts shove the exposed. A storm cloak, a boulder, or bracing holds you.' },
  { name: 'Mist of the Curse', short: 'Curse Mist', ground: ',', hazard: 'mist',
    blurb: 'Curse-mist " eats the unwarded, a breath at a time.' },
  { name: 'Summit Shrine', short: 'Shrine', ground: ',', hazard: 'none',
    blurb: 'The top of the pass. Whatever the seed sent you for waits here.' },
];

/**
 * Gear is the decision: the pack holds PACK_LIMIT pieces, the pass offers
 * more, and the way back needs the old answers again. `foundIn` is the
 * 1-based region where generation guarantees the piece lies (before the
 * hazard it answers); the hermit's clue names it truly.
 */
export const GEAR = {
  crampons: { glyph: 'c', name: 'crampons', foundIn: 3,
    desc: 'No sliding on ice; knockback cannot move you.' },
  lantern: { glyph: 'l', name: 'lantern', foundIn: 3,
    desc: 'See far in the dark; bats keep their distance. [X] flare stuns.' },
  rope: { glyph: 'r', name: 'rope', foundIn: 5,
    desc: 'Cross chasms. [X] haul a beast in line toward you — into trouble.' },
  cloak: { glyph: 'k', name: 'storm cloak', foundIn: 6,
    desc: 'Wind cannot shove you; spears and bolts lose their bite.' },
  ward: { glyph: 'w', name: 'ward charm', foundIn: 7,
    desc: 'Curse-mist and curse bolts break on it harmlessly.' },
  axe: { glyph: 'a', name: 'short axe', foundIn: 2,
    desc: '+1 damage on every strike.' },
  mail: { glyph: 'm', name: 'hide mail', foundIn: 4,
    desc: 'Every hit that lands on you is 1 lighter.' },
  pitons: { glyph: 'n', name: 'iron pitons', foundIn: 6,
    desc: '+2 damage against armored sentinels and the summit beast.' },
  horn: { glyph: 'y', name: 'goat horn', foundIn: 8,
    desc: '[X] blast it: wolves, ravens and a wounded beast break and run.' },
};

export const CONSUMABLES = {
  tonic: { glyph: 't', name: 'tonic', desc: '[Q] drink: +8 HP.' },
  ration: { glyph: 'f', name: 'ration', desc: '[E] eat: full stamina.' },
  stones: { glyph: 's', name: 'throwing stones', desc: '[F] throw: 2 damage, staggers a telegraphed attack.' },
};

/**
 * Ordinary encounters are the game: every beast declares its next move
 * (intent) a turn ahead, on the map and in the panel, so the choice —
 * sidestep, brace, stagger, use terrain, spend gear — is always real.
 */
export const ENEMIES = {
  wolf: { glyph: 'W', name: 'pass wolf', hp: 6, dmg: 3,
    tell: 'circles, then LUNGES two tiles in a straight line' },
  goat: { glyph: 'G', name: 'cliff goat', hp: 7, dmg: 3,
    tell: 'CHARGES in a line; make it meet rock and it stuns itself' },
  raven: { glyph: 'R', name: 'thief raven', hp: 3, dmg: 1,
    tell: 'DIVES at your pack and steals food or stones' },
  bat: { glyph: 'B', name: 'gallery bat', hp: 3, dmg: 2,
    tell: 'flutters erratically and bites; lantern light repels it' },
  sentinel: { glyph: 'S', name: 'stone sentinel', hp: 12, dmg: 5,
    tell: 'SLAMS the 3x3 around where you stand; armored in front, soft at the flank' },
  wraith: { glyph: 'X', name: 'curse wraith', hp: 7, dmg: 3,
    tell: 'drifts through stone and casts a curse bolt down a clear line' },
  poacher: { glyph: 'P', name: 'poacher', hp: 6, dmg: 3,
    tell: 'keeps his distance and THROWS a spear down a clear line; flees when hurt' },
  beast: { glyph: 'Y', name: 'summit beast', hp: 18, dmg: 5,
    tell: 'alternates a CHARGE and a ground SLAM; wound it, then drive it out' },
};

/** Which beasts haunt which region on the way out (1-based region numbers). */
export const REGION_BEASTS = {
  1: ['raven'],
  2: ['wolf'],
  3: ['goat', 'raven'],
  4: ['wolf', 'goat'],
  5: ['bat', 'bat', 'bat'],
  6: ['poacher', 'raven'],
  7: ['goat', 'sentinel'],
  8: ['wraith', 'wolf'],
  9: ['sentinel'],
};

/** What the storm sends back into each region once the quest is settled. */
export const RETURN_BEASTS = {
  1: ['wolf'], 2: ['wolf', 'raven'], 3: ['goat'], 4: ['wolf'],
  5: ['bat', 'bat'], 6: ['poacher'], 7: ['goat'], 8: ['wraith'], 9: [],
};

export const QUESTS = {
  relic: {
    title: 'Recover the Relic',
    goal: 'Take the sun relic & from the Summit Shrine (region 9) and carry it home to the cairn H.',
    done: 'The relic is in your pack. It is heavy, it glows, and things will come for it.',
  },
  curse: {
    title: 'Break the Curse',
    goal: 'Shatter the curse stone O at the Summit Shrine (region 9), then return to the cairn H.',
    done: 'The curse stone cracks like ice on a lake. The pass answers with a storm.',
  },
  beast: {
    title: 'Drive Out the Beast',
    goal: 'Drive the summit beast Y from the Shrine (region 9) — wound it, then finish or frighten it — and return to H.',
    done: 'The beast breaks for the far slope and does not look back.',
  },
};

/** Terrain glyphs and what they mean, for the legend and the rules. */
export const TERRAIN = {
  '#': { name: 'rock', solid: true },
  '^': { name: 'peak', solid: true },
  T: { name: 'pine (cover)', solid: true },
  '%': { name: 'boulder (cover)', solid: true },
  '.': { name: 'stone floor' },
  ',': { name: 'snow grass' },
  ':': { name: 'scree (noisy)' },
  '=': { name: 'ice (slides)' },
  '~': { name: 'meltwater' },
  _: { name: 'chasm (rope!)' },
  '"': { name: 'curse-mist' },
  '>': { name: 'gate east' },
  '<': { name: 'gate west' },
  H: { name: 'home cairn' },
  A: { name: 'shrine altar' },
};

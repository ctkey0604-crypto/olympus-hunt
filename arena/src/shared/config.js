// EVERY NUMBER WORTH TUNING LIVES HERE.
// Distances are in pixels (one tile is 16), times in seconds, speeds in pixels per second.
// The Playtest panel in the game changes the ones in PLAYTEST below without touching this file.

import { deepMerge } from './util.js';

export const BASE_CONFIG = {
  tickRate: 60,                    // rule updates per second (online matches will likely run 20-30 and smooth the rest)

  match: {
    players: 6,                    // everyone in the match, people and bots. The full game: 40-50.
    teamSize: 1,                   // 1 = solos, 2 = duos
    countdown: 6,                  // seconds standing on the pedestals before the start
    maxTime: 1500,                 // safety net: a match never runs longer than this
  },

  map: {
    tile: 16,
    baseTiles: 42,                 // map width in tiles = baseTiles + tilesPerSqrtPlayer x the square root of the player count
    tilesPerSqrtPlayer: 9,         // 6 players: 64 tiles across. 48 players: 104.
    chestsPerPlayer: 2,            // ordinary chests around the map
    extraChests: 6,
    ruinsPerSqrtPlayer: 1.1,       // little ruined buildings with a chest inside
    bushPatchesPerTile: 0.012,     // tall bushes to hide in (per tile of map width, squared)
    hornLoot: 0.9,                 // weapons lying around the Cornucopia at the start, per player
  },

  fighter: {
    radius: 5,
    speed: 76,
    hp: 100,
    maxArmor: 100,
    dashSpeed: 300,
    dashTime: 0.16,                // you can't be hurt while dashing
    dashCooldown: 1.6,
    knockFriction: 9,              // how fast a knockback slows down
    swapTime: 0.18,                // after swapping weapons you can't attack for this long
    useRange: 20,                  // how close you must be to open, pick up or loot
    chestOpenTime: 0.45,
    revealTime: 1.2,               // attacking from a bush shows you for this long
    bushSeeRange: 34,              // closer than this, someone in a bush can be seen
    healMoveMul: 0.45,             // walking speed while healing
    openMoveMul: 0.2,
    view: { x: 250, y: 140 },      // how far a bot can "see", about the same as a phone screen
  },

  ring: {
    timeScale: 1,                  // Playtest "fog speed": bigger = slower fog
    // each stage: wait (the next circle is shown), then shrink to `size` (share of the map's half-width), dps outside
    stages: [
      { wait: 45, shrink: 35, size: 0.78, dps: 2 },
      { wait: 35, shrink: 30, size: 0.5, dps: 3 },
      { wait: 30, shrink: 25, size: 0.28, dps: 5 },
      { wait: 25, shrink: 20, size: 0.13, dps: 8 },
      { wait: 20, shrink: 20, size: 0.03, dps: 12 },
    ],
    finalDps: 20,
    damageEvery: 0.5,
  },

  favor: {
    kill: 100,
    chest: 10,
    bigChest: 20,
    feastChest: 30,
    bountyPerKill: 50,             // killing the crowned leader pays this x their kills, on top
    bountyMinKills: 2,
  },

  shipment: {
    on: true,
    cost: 150,                     // Favor
    beamTime: 30,                  // the blue beam shows where it lands this long before it does
    openTime: 3,                   // holding "use" this long opens the crate; a hit stops it
    strikeRadius: 18,              // the landing strike hurts anyone standing in the beam
    strikeDamage: 30,
  },

  feast: {
    on: true,
    stage: 2,                      // announced when this fog stage starts waiting
    delay: 15,                     // the chests appear this long after the call
    chests: 3,                     // + one per 8 players
  },

  bots: {
    skill: 'normal',
    skills: {
      easy:   { think: 0.3,  react: 0.6,  aimErr: 0.32, turn: 5,  dodge: 0.08, draw: 0.5,  strafe: 0.3, lead: 0.3, aggro: [0.25, 0.65] },
      normal: { think: 0.18, react: 0.34, aimErr: 0.16, turn: 9,  dodge: 0.28, draw: 0.75, strafe: 0.6, lead: 0.7, aggro: [0.4, 0.85] },
      hard:   { think: 0.1,  react: 0.18, aimErr: 0.07, turn: 16, dodge: 0.55, draw: 0.9,  strafe: 0.9, lead: 1,   aggro: [0.55, 0.95] },
    },
    pathsPerTick: 3,               // route searches allowed per tick, so big matches stay smooth
  },
};

// The Playtest panel: each setting, its choices, and what it changes.
export const PLAYTEST = {
  players:   { label: 'Players',       choices: [6, 12, 24, 48], def: 6 },
  mode:      { label: 'Mode',          choices: ['solo', 'duo'], names: ['Solos', 'Duos'], def: 'solo' },
  skill:     { label: 'Bot skill',     choices: ['easy', 'normal', 'hard'], names: ['Easy', 'Normal', 'Hard'], def: 'normal' },
  fog:       { label: 'Fog speed',     choices: [1.4, 1, 0.65], names: ['Slow', 'Normal', 'Fast'], def: 1 },
  beam:      { label: 'Shipment beam', choices: [30, 15], names: ['30 s', '15 s'], def: 30 },
  speed:     { label: 'Run speed',     choices: [0.9, 1, 1.12], names: ['Slower', 'Normal', 'Faster'], def: 1 },
  damage:    { label: 'Damage',        choices: [0.8, 1, 1.25], names: ['Lower', 'Normal', 'Higher'], def: 1 },
  dash:      { label: 'Dash recharge', choices: [2.2, 1.6, 1.1], names: ['Slow', 'Normal', 'Fast'], def: 1.6 },
};

// Builds the config for one match from the Playtest choices.
export function makeConfig(pt = {}) {
  const v = k => (pt[k] !== undefined ? pt[k] : PLAYTEST[k].def);
  const cfg = deepMerge(BASE_CONFIG, {
    match: { players: v('players'), teamSize: v('mode') === 'duo' ? 2 : 1 },
    bots: { skill: v('skill') },
    shipment: { beamTime: v('beam') },
    fighter: { dashCooldown: v('dash') },
  });
  cfg.fighter.speed *= v('speed');
  cfg.fighter.dashSpeed *= v('speed');
  cfg.damageMul = v('damage');
  // Small matches are short: their Feast comes one fog stage earlier, so it still happens.
  if (cfg.match.players <= 12) cfg.feast.stage = 1;
  // Bigger matches get a bigger map, so the fog takes longer to close in the same proportion.
  const tiles = mapTiles(cfg);
  cfg.ring.timeScale = v('fog') * (tiles / 64);
  return cfg;
}
export const mapTiles = cfg => Math.max(48, Math.min(160, Math.round(cfg.map.baseTiles + cfg.map.tilesPerSqrtPlayer * Math.sqrt(cfg.match.players))));

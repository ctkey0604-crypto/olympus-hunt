// EVERY NUMBER WORTH TUNING LIVES HERE.
// Distances are in pixels (one tile is 16), times in seconds, speeds in pixels per second.
// The Playtest panel in the game changes the ones in PLAYTEST below without touching this file.

import { deepMerge } from './util.js';

export const BASE_CONFIG = {
  tickRate: 60,                    // rule updates per second (online matches will likely run 20-30 and smooth the rest)

  match: {
    teams: 3,                      // teams on the map (2, 3 or 4)
    teamSize: 6,                   // seats per team; bots fill every seat no person takes
    killsToWin: 100,               // the first team to this many points wins: 1 a kill (about 10-15 minutes)
    hearthPoints: 25,              // putting out an enemy Hearth is worth this many points ('win': it ends the match)
    timeLimit: 1800,               // ...or the team with the most kills when time runs out (30 minutes)
    countdown: 4,                  // a moment in the fort before the start (the team reveal)
    respawn: 5,                    // seconds before a fallen fighter comes back at their Hearth
    fallbackRespawn: 12,           // ...or at the camp behind their fort while the Hearth is out
    spawnShield: 2,                // can't be hurt for this long after coming back (attacking ends it)
    hearthRelight: 90,             // a destroyed Hearth lights itself again after this long
    safeTime: 120,                 // nobody can hurt a Hearth for this long at the start: time to build your fort
  },

  map: {
    tile: 16,
    land: 'any',                   // 'green', 'snow', 'desert', or 'any': the match's seed picks (map.js)
    baseTiles: 76,                 // map width in tiles = baseTiles + tilesPerSqrtPlayer x the square root of the players
    tilesPerSqrtPlayer: 9,         // 18 players: 114 tiles across (1,800 pixels)
    fortDistance: 0.64,            // how far the forts sit from the middle (share of half the map)
    fortClear: 14,                 // open meadow kept around each fort, in tiles: room to build
    buildRadius: 12,               // you may build this many tiles from your Hearth
    chestsPerPlayer: 1.5,
    extraChests: 8,
    ruins: 2,                      // ruined buildings with loot, on top of one between every two forts
  },

  fighter: {
    radius: 5,
    speed: 70,
    sprintMul: 1.6,                // sprinting speed
    ease: 26,                      // how quickly you get up to speed, stop and change direction (nine tenths of the way in 0.09 s; higher: snappier)
    hp: 125,                       // (was 100: fights were over a touch too fast)
    maxArmor: 100,
    stamina: 100,
    staminaRegen: 34,              // per second, once you stop using it for a moment
    regenDelay: 0.55,
    carry: 1.4,                    // a swing out of a run keeps this much of your walking speed until it lands, forwards only (or anyone running is out of reach by then)
    sprintCost: 20,                // per second of sprinting in a fight
    sprintEasy: 7,                 // ...and out of one (calm, below): it drains slowly, about 14 seconds of running (0.14.3; it was free in 0.14)
    calm: 5,                       // out of a fight: nobody has hurt you, and you nobody, for this long. Getting there shouldn't be stop and go
    rollCost: 30,
    exhaustedUntil: 35,            // run dry and you can't roll or sprint until it refills this far
    exhaustedSpeed: 0.8,
    rollTime: 0.42,                // how long a roll takes
    rollSafe: [0.03, 0.3],         // the part of the roll where nothing can hurt you
    rollSpeed: 185,                // speed at the start of a roll (it slows to a stop)
    rollRecover: 0.12,             // after a roll, a moment before you can attack
    knockFriction: 9,              // how fast a knockback slows down
    swapTime: 0.18,
    useRange: 20,                  // how close you must be to open, pick up or loot
    buildReach: 100,               // how far away you can place a piece (about 6 tiles)
    chestOpenTime: 0.45,
    revealTime: 1.2,               // attacking from a bush shows you for this long
    bushSeeRange: 34,
    healMoveMul: 0.45,
    openMoveMul: 0.2,
    view: { x: 260, y: 150 },      // how far a bot can "see", about a phone screen
  },

  coins: {
    kill: 25,                      // to the one who lands the kill
    assist: 10, assistFrom: 45,    // to everyone else who did them at least this much harm in the last 8 seconds (0.14)
    dropShare: 0.25,               // share of a fallen fighter's coins that spills on the ground (half until 0.14: two of every three coins earned were lost by falling)
    chest: [6, 12],                // coins in an ordinary chest (lowest, highest)
    bigChest: [25, 35],
  },

  chests: { refill: 75, bigRefill: 120 },   // opened chests fill up again after this long
  loot: { despawn: 60 },                     // items on the ground disappear after this long

  gather: {
    time: 3.7,                     // seconds of hitting to take a tree or a rock down, with fists or any weapon: a slow one takes more a hit (nature.js)
    max: 300,                      // most of each you can carry
    tree: 64, rock: 48,            // how much a tree or rock gives before it falls or crumbles: exactly this, whatever you hit it with
    regrow: 150, reform: 180,      // seconds until a stump is a tree again, and pebbles a rock
  },

  build: {
    pieceCap: 150,                 // pieces per team
    vsMelee: 0.5, vsAxe: 1, vsArrow: 0.08, vsCrate: 120,     // how much of a hit walls take
    vsHearth: 1,                   // swings hurt a Hearth fully: a few raiders inside can put it out in about 20 seconds
    fire: { radius: 18, time: 4.5, people: 16, wood: 110, stone: 28, hearth: 45, throw: 70, speed: 220 },
  },

  // THE GOLEM ("mech" in the code: Connor renamed it on 23 Dec, once it was built): a slow stone juggernaut. Anyone buys one
  // for themselves in the Build menu, on their team's own ground, climbs in and drives it (PIECES.mech in data.js has the price).
  // Nearly unstoppable from the front; the crystal on its back is its weak spot. Its fire burns down by itself, so it never
  // lasts. It's meant to be strong (Connor). The numbers were found with test/mech_check.mjs.
  mech: {
    on: true,
    most: 0,                       // how many a team may have out at once (0: any number)
    bots: 1,                       // bots don't call one up while their team's bots have this many out: people always can
    hp: 2600, life: 120,           // health; and how long its fire lasts if nobody touches it (it's the same bar)
    wake: 4, away: 12,             // seconds it stands there coming to life; and never this many tiles or nearer to an enemy Hearth
    hold: 20, start: 0.6,          // seconds only whoever paid may climb in (then anyone on the team, and its fire starts to burn); and from climbing in to moving
    speed: 48, r: 11,              // walking speed, size
    turn: 5, windTurn: 8, slamTurn: 1.6,   // how fast it turns (radians a second): walking, raising its fists (a slam lands where you point), and
                                   // getting up from a slam: that's when you get behind it. (One slow speed was no fun with people all round you: Connor, 23 Dec)
    front: 0.4, back: 1.8, backArc: 1.05, fire: 0.8,   // how much of a hit it takes: from in front, on the crystal (this far either side of straight behind), from burning ground
    wall: 260, stone: 280, building: 150, hearth: 47,  // what one slam does to each kind of piece
    points: 8, coins: 60,          // for whoever brings it down
    seen: 0.2,                     // bots: the chance of getting out from under a slam, on top of how well they dodge
    boltEvery: 7,                  // seconds between fire blasts
  },

  shipment: {
    on: true,
    cost: 120,                     // coins
    flightTime: 6,                 // a catapult flings the crate in: its shadow shows where it lands this long before
    openTime: 3,                   // holding "use" this long opens the crate; a hit stops it
    crushRadius: 14,               // the crate hurts anyone standing right where it lands
    crushDamage: 30,
  },

  bots: {
    skill: 'normal',
    skills: {
      // think: seconds between decisions; react: before acting on a new target (and noticing a swing coming);
      // aimErr: radians off; turn: radians a second; dodge: chance to roll away from an attack they noticed;
      // pause: longest breather after a swing (people don't swing again the instant they can).
      gentle: { think: 0.45, react: 1.1,  aimErr: 0.5,  turn: 3,  dodge: 0.02, draw: 0.4,  strafe: 0.15, lead: 0.15, pause: 1.0,  aggro: [0.15, 0.5] },
      easy:   { think: 0.36, react: 0.8,  aimErr: 0.36, turn: 4,  dodge: 0.06, draw: 0.5,  strafe: 0.25, lead: 0.3,  pause: 0.7,  aggro: [0.3, 0.7] },
      steady: { think: 0.31, react: 0.65, aimErr: 0.3,  turn: 5,  dodge: 0.13, draw: 0.6,  strafe: 0.35, lead: 0.45, pause: 0.57, aggro: [0.38, 0.78] },
      normal: { think: 0.26, react: 0.5,  aimErr: 0.24, turn: 6,  dodge: 0.2,  draw: 0.7,  strafe: 0.45, lead: 0.6,  pause: 0.45, aggro: [0.45, 0.85] },
      hard:   { think: 0.14, react: 0.26, aimErr: 0.1,  turn: 11, dodge: 0.45, draw: 0.85, strafe: 0.8,  lead: 0.9,  pause: 0.2,  aggro: [0.6, 0.95] },
    },
    foes: null,                    // a fixed skill for bots on teams with no real player (Playtest; null: they adapt, see adaptSkill in bots.js)
    humanBoost: 0,                 // (bots used to get sharper against real players; playtests found them too perfect)
    pathsPerTick: 3,
  },
};

// The Playtest panel: each setting, its choices, and what it changes.
export const PLAYTEST = {
  teams:    { label: 'Teams',        choices: [2, 3, 4], def: 3 },
  teamSize: { label: 'Per team',     choices: [2, 4, 6], names: ['Duos (2)', 'Squads (4)', 'Sixes (6)'], def: 6 },   // also picked in the lobby
  kills:    { label: 'Points to win', choices: [50, 100, 150], def: 100 },
  hearth:   { label: 'Hearth worth', choices: [25, 50, 'win'], names: ['25 points', '50 points', 'The win'], def: 25 },
  minutes:  { label: 'Time limit',   choices: [15, 30], names: ['15 min', '30 min'], def: 30 },
  skill:    { label: 'Bot skill',    choices: ['easy', 'normal', 'hard'], names: ['Easy', 'Normal', 'Hard'], def: 'normal' },
  foes:     { label: 'Enemy bots',   choices: ['level', 'gentle', 'easy', 'steady', 'normal', 'hard'], names: ['Adaptive', 'Gentle', 'Easy', 'Steady', 'Normal', 'Hard'], def: 'level' },
  speed:    { label: 'Run speed',    choices: [0.9, 1, 1.12], names: ['Slower', 'Normal', 'Faster'], def: 1 },
  damage:   { label: 'Damage',       choices: [0.8, 1, 1.25], names: ['Lower', 'Normal', 'Higher'], def: 1 },
  stamina:  { label: 'Stamina',      choices: [0.75, 1, 1.4], names: ['Tight', 'Normal', 'Generous'], def: 1 },
  rich:     { label: 'Full pockets', choices: [0, 1], names: ['Off', 'On'], def: 0 },   // everyone always has wood, stone and coins: for trying what you can build
  land:     { label: 'Map', choices: ['any', 'green', 'snow', 'desert'], names: ['Any', 'Grass', 'Snow', 'Desert'], def: 'any' },
  scroll:   { label: 'Free scrolls', choices: ['', 'fireball', 'blink', 'frost', 'ward', 'mend'], names: ['Off', 'Fireball', 'Blink', 'Frost', 'Ward', 'Mending'], def: '' },   // everyone gets this one, and another within 5 s of using it: for trying a spell out
};

export const players = cfg => cfg.match.teams * cfg.match.teamSize;


// Builds the config for one match from the Playtest choices.
export function makeConfig(pt = {}) {
  const v = k => (pt[k] !== undefined ? pt[k] : PLAYTEST[k].def);
  const cfg = deepMerge(BASE_CONFIG, {
    map: { land: v('land') },
    match: { teams: v('teams'), teamSize: v('teamSize'), killsToWin: v('kills'), hearthPoints: v('hearth'), timeLimit: v('minutes') * 60 },
    bots: { skill: v('skill'), foes: v('foes') === 'level' ? null : v('foes') },
  });
  cfg.fighter.speed *= v('speed');
  cfg.fighter.rollSpeed *= v('speed');
  cfg.fighter.staminaRegen *= v('stamina');
  cfg.damageMul = v('damage');
  cfg.freeScroll = v('scroll');
  cfg.rich = v('rich');
  return cfg;
}
export const mapTiles = cfg => Math.max(80, Math.min(170, Math.round(cfg.map.baseTiles + cfg.map.tilesPerSqrtPlayer * Math.sqrt(players(cfg)))));

// MAINSPRING — pure game logic. No DOM, no network. Imported by the canvas
// front-end (main.js) and by the headless node tests (tests/sim.test.mjs).
//
// The one idea: TORQUE. Every card winds (+T) or vents (-T) a mainspring dial
// that runs 0..5. At 3-4 the spring is OVERCLOCKED and every damage/block
// number on your cards is multiplied by 1.5. At 5 you are at REDLINE: the
// multiplier still applies, but ending your turn there causes SNAPBACK —
// 6 HP straight through your block and a Jammed Gear curse in your discard.
// The dial unwinds by 1 at the start of each turn after the first, so the
// whole game is deciding when to wind, when to cash in, and when to vent.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- cards ----
// kind: attack | skill | power | curse.  t = torque delta applied on play.
// dmg/blk are BASE numbers; the torque multiplier is applied at play time
// (and shown live on the card face). `up` = upgraded base values.
export const CARDS = {
  strike:      { name: 'Brass Strike',    kind: 'attack', cost: 1, t: +1, dmg: 7,  up: { dmg: 10 }, icon: 'sword',  text: 'Deal {dmg} damage.' },
  guard:       { name: 'Caliper Guard',   kind: 'skill',  cost: 1, t: +1, blk: 6,  up: { blk: 9 },  icon: 'shield', text: 'Gain {blk} Block.' },
  lash:        { name: 'Wind-Up Lash',    kind: 'attack', cost: 1, t: +2, dmg: 6,  up: { dmg: 9 },  icon: 'whip',   text: 'Deal {dmg} damage. Wind hard.' },
  steam:       { name: 'Steam Vent',      kind: 'attack', cost: 1, t: -2, dmg: 7,  all: true, up: { dmg: 10 }, icon: 'steam', text: 'Deal {dmg} damage to ALL enemies.' },
  anchor:      { name: 'Anchor Release',  kind: 'skill',  cost: 0, t: -2, blk: 5,  up: { blk: 8 },  icon: 'anchor', text: 'Gain {blk} Block. Vent the spring.' },
  hairline:    { name: 'Hairline Cut',    kind: 'attack', cost: 1, t: +1, dmg: 6,  cracked: 2, up: { dmg: 8, cracked: 3 }, icon: 'crack', text: 'Deal {dmg}. Apply {cracked} CRACKED (+25% dmg taken).' },
  flurry:      { name: 'Pinion Flurry',   kind: 'attack', cost: 1, t: +1, dmg: 4,  hits: 2, up: { dmg: 6 }, icon: 'pinion', text: 'Deal {dmg} damage twice.' },
  counter:     { name: 'Counterweight',   kind: 'skill',  cost: 1, t: 0,  blk: 8,  dmg: 4, up: { blk: 11, dmg: 6 }, icon: 'weight', text: 'Gain {blk} Block. Deal {dmg} damage.' },
  ratchet:     { name: 'Ratchet Coil',    kind: 'skill',  cost: 1, t: +2, blk: 4,  draw: 1, up: { blk: 7, draw: 1 }, icon: 'coil', text: 'Gain {blk} Block. Draw 1 card.' },
  oil:         { name: 'Oil & Calibrate', kind: 'skill',  cost: 0, t: +1, draw: 2, exhaust: true, up: { draw: 3 }, icon: 'oil', text: 'Draw {draw} cards. Exhaust.' },
  guillotine:  { name: 'Guillotine Hand', kind: 'attack', cost: 2, t: -2, dmg: 14, rare: true, up: { dmg: 19 }, icon: 'blade', text: 'Deal {dmg} damage. The spring pays for it.' },
  thermal:     { name: 'Thermal Vent',    kind: 'attack', cost: 1, t: 0,  shed: 4, per: 5, rare: true, up: { per: 7 }, icon: 'thermal', text: 'Vent up to 4 Torque. Deal {per} damage per Torque vented.' },
  zeropoint:   { name: 'Zero-Point Brake', kind: 'skill', cost: 1, t: 0,  shedAll: true, perBlk: 4, rare: true, up: { perBlk: 6 }, icon: 'brake', text: 'Vent ALL Torque. Gain {perBlk} Block per Torque vented.' },
  ruby:        { name: 'Ruby Bearing',    kind: 'power',  cost: 1, t: 0,  rare: true, up: {}, icon: 'ruby', text: 'POWER: +3 damage and Block while OVERCLOCKED.' },
  jammed:      { name: 'Jammed Gear',     kind: 'curse',  cost: -1, t: 0, icon: 'jam', text: 'CURSE. Unplayable. It just sits there, grinding.' },
};
export const DRAFT_POOL = Object.keys(CARDS).filter((id) => id !== 'jammed');
export const RARE_POOL = DRAFT_POOL.filter((id) => CARDS[id].rare);
export const STARTER_DECK = ['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'lash', 'anchor', 'hairline'];

let uidCounter = 1;
export function makeCard(id, upgraded = false) {
  return { uid: uidCounter++, id, up: upgraded };
}
export function cardDef(card) {
  const base = CARDS[card.id];
  return card.up && base.up ? { ...base, ...base.up } : base;
}

// -------------------------------------------------------------- enemies ----
// pattern: list of intents cycled in order. Intent fields:
//   dmg (per hit), hits, blk (self block), cracked (apply to player),
//   str (gain strength), curse (add Jammed Gear to player discard)
export const ENEMIES = {
  hound:   { name: 'Tick-Hound',        hp: 30,  sprite: 'hound',   pattern: [{ dmg: 8 }, { dmg: 6, cracked: 2 }, { dmg: 11 }] },
  sentry:  { name: 'Pendulum Sentry',   hp: 34,  sprite: 'sentry',  pattern: [{ dmg: 8, blk: 5 }, { dmg: 11 }] },
  beetle:  { name: 'Brass Beetle',      hp: 24,  sprite: 'beetle',  pattern: [{ blk: 8 }, { dmg: 10 }] },
  grinder: { name: 'Gear-Grinder',      hp: 44,  sprite: 'grinder', pattern: [{ dmg: 12 }, { dmg: 6, hits: 2 }, { str: 2 }] },
  warden:  { name: 'The Warden',        hp: 68,  sprite: 'warden',  elite: true, pattern: [{ dmg: 11, blk: 8 }, { dmg: 15 }, { dmg: 9, curse: 1 }] },
  boss:    { name: 'Grand Chronometrist', hp: 120, sprite: 'boss', boss: true,
             pattern: [{ dmg: 11, blk: 6 }, { dmg: 15 }, { dmg: 8, curse: 1 }] },
};
export function makeEnemy(id) {
  const d = ENEMIES[id];
  return { id, name: d.name, sprite: d.sprite, hp: d.hp, maxHp: d.hp, block: 0,
           cracked: 0, str: 0, turn: 0, elite: !!d.elite, boss: !!d.boss, phase: 1 };
}
// The boss fights with TWO intents at once. Phase II (hp <= 60) is fixed:
// 14 damage and a curse, every single turn.
export function enemyIntents(e) {
  if (e.boss) {
    if (e.hp <= 60) return [{ dmg: 14 }, { curse: 1 }];
    const p = ENEMIES.boss.pattern[e.turn % ENEMIES.boss.pattern.length];
    return [p, { blk: 4 }];
  }
  return [ENEMIES[e.id].pattern[e.turn % ENEMIES[e.id].pattern.length]];
}

// ----------------------------------------------------------------- map -----
// 10 nodes, 6 floors, one boss. Edges only ever go one floor right.
export const MAP = [
  { id: 'N1',  floor: 1, type: 'combat',      label: 'Combat',      enemies: ['hound'],            next: ['N2A', 'N2B'] },
  { id: 'N2A', floor: 2, type: 'combat',      label: 'Combat',      enemies: ['beetle', 'hound'],  next: ['N3A', 'N3B'] },
  { id: 'N2B', floor: 2, type: 'treasury',    label: 'Treasury',    next: ['N3A', 'N3B'] },
  { id: 'N3A', floor: 3, type: 'treasury',    label: 'Treasury',    next: ['N4A', 'N4B'] },
  { id: 'N3B', floor: 3, type: 'calibration', label: 'Calibration', next: ['N4A', 'N4B'] },
  { id: 'N4A', floor: 4, type: 'elite',       label: 'ELITE',       enemies: ['warden'],           next: ['N5A', 'N5B'] },
  { id: 'N4B', floor: 4, type: 'combat',      label: 'Combat',      enemies: ['sentry', 'beetle'], next: ['N5A', 'N5B'] },
  { id: 'N5A', floor: 5, type: 'calibration', label: 'Calibration', next: ['N6'] },
  { id: 'N5B', floor: 5, type: 'combat',      label: 'Combat',      enemies: ['grinder', 'hound'], next: ['N6'] },
  { id: 'N6',  floor: 6, type: 'boss',        label: 'BOSS',        enemies: ['boss'],             next: [] },
];
export const nodeById = (id) => MAP.find((n) => n.id === id);

export const RELICS = {
  escapement: { name: 'Cobalt Escapement', text: 'Start every combat at 1 Torque.', icon: 'escapement' },
  plinth:     { name: 'Brass Plinth',      text: 'Crossing into OVERCLOCK gains 4 Block.', icon: 'plinth' },
  oilstone:   { name: 'Oil-Stone Gauge',   text: 'Heal 6 HP after every victory.', icon: 'gauge' },
  governor:   { name: 'Governor Clasp',    text: 'Snapback hurts for 3 HP instead of 6.', icon: 'clasp' },
};

// ------------------------------------------------------------------ run ----
export function createRun(seed = 1) {
  const rng = mulberry32(seed);
  return {
    seed, rng,
    hp: 60, maxHp: 60,
    deck: STARTER_DECK.map((id) => makeCard(id)),
    relics: [],
    node: null,          // current node id (the one being resolved / last cleared)
    visited: [],
    screen: 'title',     // title | map | combat | draft | treasury | calibration | victory | defeat
    combat: null,
    draft: null,         // { choices:[cardId], elite }
    treasury: null,      // { choices:[relicId] }
    log: [],
  };
}

export function shuffle(run, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(run.rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --------------------------------------------------------------- torque ----
export const torqueMult = (t) => (t >= 3 ? 1.5 : 1);
export const torqueState = (t) => (t >= 5 ? 'REDLINE' : t >= 3 ? 'OVERCLOCK' : 'WINDING');
// A card's live numbers at the current torque, exactly as printed on its face.
export function previewCard(run, card) {
  const d = cardDef(card);
  const c = run.combat;
  const t = c ? c.torque : 0;
  const mult = torqueMult(t);
  const ruby = c && c.powers.ruby && t >= 3 ? 3 : 0;
  const out = { cost: d.cost, t: d.t, mult };
  if (d.shed) { const shed = Math.min(t, d.shed); out.shed = shed; out.dmg = Math.floor(shed * d.per * mult) + (shed > 0 ? ruby : 0); }
  else if (d.dmg !== undefined) out.dmg = Math.floor(d.dmg * mult) + ruby;
  if (d.shedAll) { out.shed = t; out.blk = Math.floor(t * d.perBlk * mult) + (t > 0 ? ruby : 0); }
  else if (d.blk !== undefined) out.blk = Math.floor(d.blk * mult) + ruby;
  if (d.hits) out.hits = d.hits;
  if (d.draw) out.draw = d.draw;
  if (d.cracked) out.cracked = d.cracked;
  return out;
}
function setTorque(run, next, events) {
  const c = run.combat;
  const before = c.torque;
  c.torque = Math.max(0, Math.min(5, next));
  if (before < 3 && c.torque >= 3 && run.relics.includes('plinth')) {
    c.block += 4;
    events.push({ type: 'relic', text: 'Brass Plinth: +4 Block' });
  }
}

// --------------------------------------------------------------- combat ----
export function startCombat(run, node) {
  const drawPile = shuffle(run, run.deck.map((c) => ({ ...c })));
  run.combat = {
    nodeId: node.id, floor: node.floor, elite: node.type === 'elite', boss: node.type === 'boss',
    enemies: node.enemies.map(makeEnemy),
    drawPile, hand: [], discardPile: [], exhaustPile: [],
    energy: 3, maxEnergy: 3, block: 0,
    torque: run.relics.includes('escapement') ? 1 : 0,
    cracked: 0, turn: 1, powers: { ruby: false },
    target: 0, over: false,
  };
  run.screen = 'combat';
  drawCards(run, 5, []);
  return run.combat;
}
export function drawCards(run, n, events) {
  const c = run.combat;
  for (let i = 0; i < n; i++) {
    if (c.hand.length >= 7) break;
    if (c.drawPile.length === 0) {
      if (c.discardPile.length === 0) break;
      c.drawPile = shuffle(run, c.discardPile);
      c.discardPile = [];
      events.push({ type: 'reshuffle' });
    }
    c.hand.push(c.drawPile.pop());
  }
}
function damageEnemy(run, e, amount, events) {
  let dmg = amount;
  if (e.cracked > 0) dmg = Math.floor(dmg * 1.25);
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked;
  const dealt = dmg - blocked;
  e.hp = Math.max(0, e.hp - dealt);
  events.push({ type: 'enemyHit', enemy: e, amount: dealt, blocked });
  if (e.boss && e.hp <= 60 && e.phase === 1 && e.hp > 0) {
    e.phase = 2;
    events.push({ type: 'phase2', text: 'The Chronometrist sheds its casing — PHASE II' });
  }
  return dealt;
}
export function canPlay(run, card) {
  const c = run.combat;
  if (!c || c.over) return false;
  const d = cardDef(card);
  return d.kind !== 'curse' && d.cost <= c.energy;
}
// Play hand[index] at enemies[targetIdx]. Returns event list for the UI.
export function playCard(run, index, targetIdx = null) {
  const c = run.combat;
  const card = c.hand[index];
  if (!card || !canPlay(run, card)) return [{ type: 'illegal' }];
  const d = cardDef(card);
  const p = previewCard(run, card);
  const events = [{ type: 'play', card }];
  c.energy -= d.cost;
  c.hand.splice(index, 1);

  const alive = c.enemies.filter((e) => e.hp > 0);
  let target = targetIdx !== null ? c.enemies[targetIdx] : c.enemies[c.target];
  if (!target || target.hp <= 0) target = alive[0];

  if (p.blk) { c.block += p.blk; events.push({ type: 'block', amount: p.blk }); }
  if (p.dmg !== undefined && (d.kind === 'attack' || d.blk !== undefined)) {
    const targets = d.all ? alive : [target];
    for (const e of targets) {
      for (let h = 0; h < (d.hits || 1); h++) if (e.hp > 0) damageEnemy(run, e, p.dmg, events);
      if (d.cracked && e.hp > 0) { e.cracked += d.cracked; events.push({ type: 'cracked', enemy: e, amount: d.cracked }); }
    }
  }
  if (d.id === 'ruby' || card.id === 'ruby') { c.powers.ruby = true; events.push({ type: 'power', text: 'Ruby Bearing installed' }); }
  if (p.draw) drawCards(run, p.draw, events);

  // Torque moves AFTER the card resolves at the old multiplier.
  if (d.shed) setTorque(run, c.torque - Math.min(c.torque, d.shed), events);
  else if (d.shedAll) setTorque(run, 0, events);
  else if (d.t) setTorque(run, c.torque + d.t, events);

  if (d.exhaust || d.kind === 'power') c.exhaustPile.push(card);
  else c.discardPile.push(card);

  checkCombatEnd(run, events);
  return events;
}
export function checkCombatEnd(run, events) {
  const c = run.combat;
  if (!c || c.over) return;
  if (run.hp <= 0) { c.over = true; run.screen = 'defeat'; events.push({ type: 'defeat' }); return; }
  if (c.enemies.every((e) => e.hp <= 0)) {
    c.over = true;
    events.push({ type: 'victory' });
    if (run.relics.includes('oilstone')) {
      run.hp = Math.min(run.maxHp, run.hp + 6);
      events.push({ type: 'relic', text: 'Oil-Stone Gauge: +6 HP' });
    }
    if (c.boss) { run.screen = 'victory'; return; }
    run.draft = { choices: draftChoices(run, c.elite), elite: c.elite };
    run.screen = 'draft';
  }
}
export function endTurn(run) {
  const c = run.combat;
  const events = [];
  if (!c || c.over) return events;
  // SNAPBACK: ending at REDLINE tears the spring.
  if (c.torque >= 5) {
    const hurt = run.relics.includes('governor') ? 3 : 6;
    run.hp -= hurt;
    c.discardPile.push(makeCard('jammed'));
    events.push({ type: 'snapback', amount: hurt, text: `SNAPBACK! -${hurt} HP through Block, Jammed Gear added` });
    if (run.hp <= 0) { checkCombatEnd(run, events); return events; }
  }
  c.discardPile.push(...c.hand);
  c.hand = [];
  // Enemies act.
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    e.block = 0;
    for (const intent of enemyIntents(e)) {
      if (intent.blk) { e.block += intent.blk; events.push({ type: 'enemyBlock', enemy: e, amount: intent.blk }); }
      if (intent.str) { e.str += intent.str; events.push({ type: 'enemyStr', enemy: e, amount: intent.str }); }
      if (intent.curse) { c.discardPile.push(makeCard('jammed')); events.push({ type: 'curse', enemy: e, text: 'Jammed Gear shuffled into your discard' }); }
      if (intent.dmg) {
        for (let h = 0; h < (intent.hits || 1); h++) {
          let dmg = intent.dmg + e.str;
          if (c.cracked > 0) dmg = Math.floor(dmg * 1.25);
          const blocked = Math.min(c.block, dmg);
          c.block -= blocked;
          const dealt = dmg - blocked;
          run.hp -= dealt;
          events.push({ type: 'playerHit', enemy: e, amount: dealt, blocked });
          if (run.hp <= 0) { checkCombatEnd(run, events); return events; }
        }
      }
      if (intent.cracked) { c.cracked += intent.cracked; events.push({ type: 'playerCracked', amount: intent.cracked }); }
    }
    e.turn++;
    if (e.cracked > 0) e.cracked--;
  }
  // New player turn.
  c.turn++;
  c.block = 0;
  c.energy = c.maxEnergy;
  if (c.turn > 1 && c.torque > 0) setTorque(run, c.torque - 1, events); // unwind
  if (c.cracked > 0) c.cracked--;
  drawCards(run, 5, events);
  events.push({ type: 'newTurn', turn: c.turn });
  return events;
}

// ------------------------------------------------------------ draft etc ----
export function draftChoices(run, elite = false) {
  const picks = [];
  const pool = [...DRAFT_POOL];
  if (elite) {
    const rare = RARE_POOL[Math.floor(run.rng() * RARE_POOL.length)];
    picks.push(rare);
    pool.splice(pool.indexOf(rare), 1);
  }
  while (picks.length < 3 && pool.length) {
    const i = Math.floor(run.rng() * pool.length);
    picks.push(pool.splice(i, 1)[0]);
  }
  return shuffle(run, picks);
}
export function takeDraft(run, choiceIndex) {
  if (choiceIndex !== null && run.draft) {
    run.deck.push(makeCard(run.draft.choices[choiceIndex]));
  }
  run.draft = null;
  run.screen = 'map';
}
export function enterNode(run, nodeId) {
  const node = nodeById(nodeId);
  run.node = nodeId;
  if (!run.visited.includes(nodeId)) run.visited.push(nodeId);
  if (node.type === 'treasury') {
    const owned = new Set(run.relics);
    const pool = Object.keys(RELICS).filter((r) => !owned.has(r));
    shuffle(run, pool);
    run.treasury = { choices: pool.slice(0, 2) };
    run.screen = 'treasury';
  } else if (node.type === 'calibration') {
    run.screen = 'calibration';
  } else {
    startCombat(run, node);
  }
  return node;
}
export function takeRelic(run, relicId) {
  if (relicId) run.relics.push(relicId);
  run.treasury = null;
  run.screen = 'map';
}
export function calibrateHeal(run) {
  run.hp = Math.min(run.maxHp, run.hp + 18);
  run.screen = 'map';
}
export function calibrateUpgrade(run, deckIndex) {
  if (run.deck[deckIndex]) run.deck[deckIndex].up = true;
  run.screen = 'map';
}
export function reachableNext(run) {
  if (!run.node) return ['N1'];
  return nodeById(run.node).next;
}
export function deckCounts(run) {
  const counts = { attack: 0, skill: 0, power: 0, curse: 0, total: run.deck.length };
  for (const c of run.deck) counts[CARDS[c.id].kind]++;
  return counts;
}

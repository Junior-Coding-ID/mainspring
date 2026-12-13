// Headless logic tests: node tests/sim.test.mjs
import * as L from '../game/src/logic.js';
import assert from 'node:assert';

// --- torque math (the numbers printed on the screenshot stages) ---
{
  const run = L.createRun(1);
  L.enterNode(run, 'N6');
  const c = run.combat;
  const card = (id) => L.makeCard(id);
  c.torque = 3;
  assert.equal(L.previewCard(run, card('guillotine')).dmg, 21, 'Guillotine 14 x1.5 = 21 at T3');
  assert.equal(L.previewCard(run, card('guard')).blk, 9, 'Caliper Guard 6 x1.5 = 9 at T3');
  c.torque = 5;
  assert.equal(L.previewCard(run, card('thermal')).dmg, 30, 'Thermal vent 4 x5 x1.5 = 30 at T5');
  assert.equal(L.previewCard(run, card('zeropoint')).blk, 30, 'Zero-Point vent 5 x4 x1.5 = 30 at T5');
  assert.equal(L.previewCard(run, card('guillotine')).dmg, 21, 'Guillotine still 21 at T5');
  c.torque = 2;
  assert.equal(L.previewCard(run, card('strike')).dmg, 7, 'no multiplier below T3');
  console.log('torque math OK');
}
// --- snapback: end turn at T5 hurts through block and adds a curse ---
{
  const run = L.createRun(2);
  L.enterNode(run, 'N1');
  const c = run.combat;
  c.torque = 5; c.block = 20;
  const hpBefore = run.hp;
  const events = L.endTurn(run);
  assert.ok(events.some((e) => e.type === 'snapback'), 'snapback fired');
  assert.ok(run.hp <= hpBefore - 6 + 0, 'snapback damage went through block (enemy may add more)');
  assert.ok(c.discardPile.some((x) => x.id === 'jammed'), 'Jammed Gear added to discard');
  assert.equal(c.torque, 4, 'dial unwound by 1 on the new turn');
  console.log('snapback OK');
}
// --- boss phase II: dual intent 14 + curse ---
{
  const run = L.createRun(3);
  L.enterNode(run, 'N6');
  const boss = run.combat.enemies[0];
  assert.equal(L.enemyIntents(boss).length, 2, 'boss always shows two intents');
  boss.hp = 56;
  const intents = L.enemyIntents(boss);
  assert.equal(intents[0].dmg, 14, 'phase II hits for 14');
  assert.equal(intents[1].curse, 1, 'phase II curses every turn');
  console.log('boss phase II OK');
}
// --- map: 10 nodes, every path reaches the boss in 6 floors ---
{
  assert.equal(L.MAP.length, 10);
  const seen = new Set();
  const walk = (id, depth) => {
    const n = L.nodeById(id);
    assert.equal(n.floor, depth, `${id} on floor ${depth}`);
    if (n.type === 'boss') { seen.add('boss'); return; }
    assert.ok(n.next.length >= 1, `${id} has a next room`);
    n.next.forEach((nx) => walk(nx, depth + 1));
  };
  walk('N1', 1);
  assert.ok(seen.has('boss'));
  console.log('map OK');
}
// --- draft: 3 unique, elite guarantees a rare ---
for (let seed = 0; seed < 200; seed++) {
  const run = L.createRun(seed);
  const picks = L.draftChoices(run, seed % 2 === 0);
  assert.equal(new Set(picks).size, 3, 'draft choices unique');
  if (seed % 2 === 0) assert.ok(picks.some((id) => L.CARDS[id].rare), 'elite draft has a rare');
}
console.log('draft OK');
// --- full-run bot simulation: greedy play, random route, 300 seeds ---
function botRun(seed) {
  const run = L.createRun(seed);
  run.screen = 'map';
  let guard = 0;
  while (!['victory', 'defeat'].includes(run.screen) && guard++ < 4000) {
    if (run.screen === 'map') {
      const next = L.reachableNext(run);
      if (!next.length) break;
      // prefer treasury/calibration sometimes, elite sometimes
      L.enterNode(run, next[Math.floor(run.rng() * next.length)]);
    } else if (run.screen === 'combat') {
      const c = run.combat;
      // target lowest-hp enemy
      let best = 0;
      c.enemies.forEach((e, i) => { if (e.hp > 0 && (c.enemies[best].hp <= 0 || e.hp < c.enemies[best].hp)) best = i; });
      c.target = best;
      // vent at redline first, then play the biggest affordable card
      let played = true, inner = 0;
      while (played && inner++ < 20 && run.screen === 'combat') {
        played = false;
        const idxs = c.hand.map((card, i) => i).filter((i) => L.canPlay(run, c.hand[i]));
        if (!idxs.length) break;
        idxs.sort((a, b) => {
          const pa = L.previewCard(run, c.hand[a]), pb = L.previewCard(run, c.hand[b]);
          const va = (pa.dmg || 0) + (pa.blk || 0) + (c.torque >= 5 && L.cardDef(c.hand[a]).t < 0 ? 50 : 0);
          const vb = (pb.dmg || 0) + (pb.blk || 0) + (c.torque >= 5 && L.cardDef(c.hand[b]).t < 0 ? 50 : 0);
          return vb - va;
        });
        L.playCard(run, idxs[0]);
        played = true;
      }
      if (run.screen === 'combat') L.endTurn(run);
    } else if (run.screen === 'draft') {
      L.takeDraft(run, Math.floor(run.rng() * 3));
    } else if (run.screen === 'treasury') {
      L.takeRelic(run, run.treasury.choices[0] ?? null);
    } else if (run.screen === 'calibration') {
      if (run.hp < 34) L.calibrateHeal(run);
      else {
        const i = run.deck.findIndex((c) => !c.up && L.CARDS[c.id].kind === 'attack');
        if (i >= 0) L.calibrateUpgrade(run, i); else L.calibrateHeal(run);
      }
    } else break;
  }
  return run;
}
let wins = 0, losses = 0, stuck = 0;
for (let seed = 1; seed <= 300; seed++) {
  const run = botRun(seed);
  if (run.screen === 'victory') wins++;
  else if (run.screen === 'defeat') losses++;
  else stuck++;
}
console.log(`bot sim: ${wins} wins / ${losses} losses / ${stuck} stuck (300 seeds)`);
assert.equal(stuck, 0, 'every run terminates in victory or defeat');
assert.ok(wins > 0, 'the run is winnable');
console.log('ALL TESTS PASSED');

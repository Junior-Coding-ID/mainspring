// MAINSPRING — canvas front-end. All rules live in logic.js; this file only
// draws the state and turns mouse/keyboard into logic calls.
import * as L from './logic.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * s)}px`;
  canvas.style.height = `${Math.floor(H * s)}px`;
}
addEventListener('resize', fit); fit();

const C = {
  bg: '#12151A', panel: '#1B2029', panel2: '#232A36', line: '#39424F',
  porcelain: '#F3EDE0', ink: '#23201A', brass: '#D99B26', brassD: '#9A6B14',
  vermilion: '#C82829', prussian: '#1D5FA7', verdigris: '#147A6F', plum: '#6D28D9',
  text: '#F3EDE0', muted: '#A9B2C0', dim: '#6E7887',
};
const KIND_COLOR = { attack: C.vermilion, skill: C.prussian, power: C.plum, curse: '#3A3F47' };
const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const MONO = '"Consolas", "DejaVu Sans Mono", monospace';

let run = L.createRun(20261213);
let ui = freshUi();
function freshUi() {
  return { hoverCard: -1, mouse: { x: 0, y: 0 }, buttons: [], floaters: [], banner: null,
           overlay: null, calibMode: null, shake: 0, t0: performance.now() };
}

// ------------------------------------------------------------- primitives --
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function txt(s, x, y, size, color = C.text, align = 'left', weight = 700, font = FONT) {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillText(s, x, y);
}
function wrap(s, x, y, maxW, size, color, align = 'left', lh = null, weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = s.split(' '); const lines = []; let line = '';
  for (const w of words) {
    if (ctx.measureText(line ? line + ' ' + w : w).width > maxW && line) { lines.push(line); line = w; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => txt(l, x, y + i * (lh || size * 1.28), size, color, align, weight));
  return lines.length;
}
function gear(cx, cy, r, teeth, rot, color, alpha = 1, hole = null) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, step = Math.PI * 2 / teeth;
    ctx.arc(0, 0, r, a, a + step * 0.42);
    ctx.arc(0, 0, r * 0.82, a + step * 0.42, a + step);
  }
  ctx.closePath(); ctx.fill();
  if (hole) { ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill(); }
  else { ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function button(x, y, w, h, label, action, opts = {}) {
  const hov = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
  ctx.save();
  if (opts.glow) { ctx.shadowColor = C.brass; ctx.shadowBlur = 18; }
  rr(x, y, w, h, 10);
  ctx.fillStyle = opts.fill || (hov ? '#2E3745' : C.panel2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2; ctx.strokeStyle = opts.stroke || (hov ? C.brass : C.line); ctx.stroke();
  txt(label, x + w / 2, y + h / 2 + 1, opts.size || 17, opts.color || C.text, 'center', 800);
  ctx.restore();
  ui.buttons.push({ x, y, w, h, action });
  return hov;
}
function hpBar(x, y, w, hp, maxHp, h = 20) {
  rr(x, y, w, h, h / 2); ctx.fillStyle = '#0C0E12'; ctx.fill();
  const frac = Math.max(0, hp / maxHp);
  if (frac > 0) { rr(x + 2, y + 2, (w - 4) * frac, h - 4, (h - 4) / 2); ctx.fillStyle = frac > 0.35 ? C.verdigris : C.vermilion; ctx.fill(); }
  ctx.lineWidth = 1.5; ctx.strokeStyle = C.line; rr(x, y, w, h, h / 2); ctx.stroke();
  txt(`${hp} / ${maxHp}`, x + w / 2, y + h / 2 + 1, Math.min(15, h - 4), '#FFFFFF', 'center', 800, MONO);
}
function badge(x, y, label, fill) {
  ctx.font = `800 13px ${FONT}`;
  const w = ctx.measureText(label).width + 18;
  rr(x, y, w, 24, 12); ctx.fillStyle = fill; ctx.fill();
  txt(label, x + w / 2, y + 13, 13, '#FFFFFF', 'center', 800);
  return w;
}

// -------------------------------------------------------------- card face --
function cardFace(x, y, w, h, card, opts = {}) {
  const d = L.cardDef(card);
  const p = L.previewCard(run, card);
  const inCombat = !!run.combat && run.screen === 'combat';
  const scale = w / 178;
  ctx.save();
  if (opts.glow) { ctx.shadowColor = C.brass; ctx.shadowBlur = 22; }
  rr(x, y, w, h, 14 * scale);
  ctx.fillStyle = d.kind === 'curse' ? '#2A2D33' : C.porcelain; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = opts.hover ? 4 : 2.5;
  ctx.strokeStyle = opts.hover ? C.brass : (d.kind === 'curse' ? '#565D68' : C.brassD);
  ctx.stroke();
  // header band
  ctx.save(); rr(x, y, w, h, 14 * scale); ctx.clip();
  ctx.fillStyle = KIND_COLOR[d.kind]; ctx.fillRect(x, y, w, 52 * scale);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x, y + 44 * scale, w, 8 * scale);
  ctx.restore();
  const inkOnBand = '#FFFFFF';
  // cost orb
  const orbR = 21 * scale;
  ctx.beginPath(); ctx.arc(x + 26 * scale, y + 26 * scale, orbR, 0, Math.PI * 2);
  ctx.fillStyle = d.kind === 'curse' ? '#14161A' : C.brass; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#FFF6DE'; ctx.stroke();
  txt(d.kind === 'curse' ? '✕' : String(d.cost), x + 26 * scale, y + 27 * scale, 24 * scale, d.kind === 'curse' ? '#8A93A3' : '#241A04', 'center', 900, MONO);
  // name
  const fullName = d.name + (card.up ? ' +' : '');
  let nameSize = 19 * scale;
  ctx.font = `800 ${nameSize}px ${FONT}`;
  while (ctx.measureText(fullName).width > w - 66 * scale && nameSize > 12 * scale) {
    nameSize -= 0.5 * scale; ctx.font = `800 ${nameSize}px ${FONT}`;
  }
  txt(fullName, x + w / 2 + 14 * scale, y + 19 * scale, nameSize, inkOnBand, 'center', 800);
  txt(d.kind.toUpperCase(), x + w / 2 + 14 * scale, y + 41 * scale, 11.5 * scale, 'rgba(255,255,255,0.85)', 'center', 800);
  // torque delta chip
  if (d.t !== 0 || d.shed || d.shedAll) {
    const label = d.shed ? 'VENT ≤4T' : d.shedAll ? 'VENT ALL T' : `${d.t > 0 ? '+' : ''}${d.t} TORQUE`;
    ctx.font = `800 ${13 * scale}px ${FONT}`;
    const cw = ctx.measureText(label).width + 16 * scale;
    rr(x + w - cw - 8 * scale, y + 58 * scale, cw, 24 * scale, 12 * scale);
    ctx.fillStyle = (d.t > 0) ? C.brass : C.verdigris; ctx.fill();
    txt(label, x + w - cw / 2 - 8 * scale, y + 71 * scale, 13 * scale, '#FFFFFF', 'center', 800);
  }
  // art window: big computed number over a gear
  const artY = y + 92 * scale, artH = 74 * scale;
  rr(x + 10 * scale, artY, w - 20 * scale, artH, 10 * scale);
  ctx.fillStyle = d.kind === 'curse' ? '#1B1E24' : '#E7DCC4'; ctx.fill();
  ctx.save(); rr(x + 10 * scale, artY, w - 20 * scale, artH, 10 * scale); ctx.clip();
  gear(x + w / 2, artY + artH / 2, 46 * scale, 9, (performance.now() / 4000) % (Math.PI * 2), d.kind === 'curse' ? '#3A3F47' : '#CDBB8F', 0.85, d.kind === 'curse' ? '#1B1E24' : '#E7DCC4');
  ctx.restore();
  const bodyInk = d.kind === 'curse' ? '#C9CFD9' : C.ink;
  let big = '', bigSub = '';
  if (d.kind === 'curse') { big = 'JAMMED'; bigSub = 'unplayable'; }
  else if (d.id === 'ruby' || card.id === 'ruby') { big = '+3'; bigSub = 'while OVERCLOCKED'; }
  else if (d.shed) { big = inCombat ? String(p.dmg) : `${d.per}×T`; bigSub = inCombat ? `DMG · vent ${p.shed}T` : 'DMG per Torque vented'; }
  else if (d.shedAll) { big = inCombat ? String(p.blk) : `${d.perBlk}×T`; bigSub = inCombat ? `BLOCK · vent ${p.shed}T` : 'BLOCK per Torque vented'; }
  else if (p.dmg !== undefined && d.blk === undefined) { big = String(p.dmg) + (d.hits ? `×${d.hits}` : ''); bigSub = 'DAMAGE'; }
  else if (p.blk !== undefined && p.dmg === undefined) { big = String(p.blk); bigSub = 'BLOCK'; }
  else if (p.blk !== undefined && p.dmg !== undefined) { big = `${p.blk}⛨ ${p.dmg}⚔`; bigSub = 'BLOCK + DAMAGE'; }
  else if (p.draw) { big = `+${p.draw}`; bigSub = 'DRAW CARDS'; }
  txt(big, x + w / 2, artY + artH / 2 - 8 * scale, (big.length > 4 ? 34 : 44) * scale, d.kind === 'attack' ? C.vermilion : d.kind === 'skill' ? C.prussian : bodyInk, 'center', 900, MONO);
  txt(bigSub, x + w / 2, artY + artH / 2 + 24 * scale, 12.5 * scale, d.kind === 'curse' ? '#8A93A3' : '#6B5B33', 'center', 800);
  // rules text with live numbers substituted
  let rules = d.text
    .replace('{dmg}', p.dmg !== undefined ? p.dmg : d.dmg)
    .replace('{blk}', p.blk !== undefined ? p.blk : d.blk)
    .replace('{draw}', d.draw || '')
    .replace('{cracked}', d.cracked || '')
    .replace('{per}', d.per || '')
    .replace('{perBlk}', d.perBlk || '');
  if (d.shed && inCombat) rules = `Vent ${p.shed} Torque. Deal ${p.dmg} damage.`;
  if (d.shedAll && inCombat) rules = `Vent all ${p.shed} Torque. Gain ${p.blk} Block.`;
  const ruleSize = Math.min(14.5 * scale, 20);
  wrap(rules, x + w / 2, y + 180 * scale, w - 24 * scale, ruleSize, bodyInk, 'center', ruleSize * 1.3, 600);
  // multiplier tag
  if (inCombat && p.mult > 1 && d.kind !== 'curse' && (p.dmg || p.blk)) {
    txt('×1.5 OVERCLOCK', x + w / 2, y + h - 16 * scale, 12.5 * scale, C.vermilion, 'center', 900);
  }
  if (opts.lethal) {
    ctx.save(); ctx.translate(x + w - 34 * scale, y + 96 * scale); ctx.rotate(0.18);
    rr(-46 * scale, -15 * scale, 92 * scale, 30 * scale, 6 * scale);
    ctx.fillStyle = C.vermilion; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#FFD9D9'; ctx.stroke();
    txt('LETHAL', 0, 1, 17 * scale, '#FFFFFF', 'center', 900);
    ctx.restore();
  }
  if (opts.unplayable) {
    ctx.save(); rr(x, y, w, h, 14 * scale); ctx.fillStyle = 'rgba(10,12,16,0.45)'; ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- sprites --
function shadowEllipse(cx, cy, rx) {
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * 0.16, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawPlayer(cx, baseY, s, now) {
  const bob = Math.sin(now / 600) * 3 * s;
  shadowEllipse(cx, baseY, 74 * s);
  ctx.save(); ctx.translate(cx, baseY + bob); ctx.scale(s, s);
  // wind-up key
  ctx.save(); ctx.translate(-52, -150); ctx.rotate(now / 900);
  ctx.strokeStyle = C.brass; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(-16, 0, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(16, 0, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = C.brassD; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-34, -150); ctx.lineTo(-52, -150); ctx.stroke();
  // legs
  ctx.fillStyle = '#3A414D';
  rr(-34, -64, 24, 62, 8); ctx.fill(); rr(12, -64, 24, 62, 8); ctx.fill();
  ctx.fillStyle = C.brass; rr(-40, -10, 36, 12, 5); ctx.fill(); rr(6, -10, 36, 12, 5); ctx.fill();
  // torso: porcelain chest plate over gunmetal
  rr(-46, -168, 92, 112, 22); ctx.fillStyle = '#2A303B'; ctx.fill();
  rr(-38, -160, 76, 96, 18); ctx.fillStyle = C.porcelain; ctx.fill();
  gear(0, -112, 30, 10, now / 1400, C.brass);
  ctx.beginPath(); ctx.arc(0, -112, 9, 0, Math.PI * 2); ctx.fillStyle = C.vermilion; ctx.fill();
  // arms
  ctx.strokeStyle = '#3A414D'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-44, -150); ctx.lineTo(-72, -88); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(44, -150); ctx.lineTo(76, -104); ctx.stroke();
  ctx.fillStyle = C.brass;
  ctx.beginPath(); ctx.arc(-74, -84, 13, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(78, -100, 13, 0, Math.PI * 2); ctx.fill();
  // head: gear crown + porcelain mask
  gear(0, -206, 40, 12, -now / 2000, C.brassD);
  ctx.beginPath(); ctx.arc(0, -206, 31, 0, Math.PI * 2); ctx.fillStyle = C.porcelain; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = C.brassD; ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.beginPath(); ctx.arc(-11, -212, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(11, -212, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -198, 10, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.restore();
}
function drawEnemy(e, cx, baseY, s, now) {
  shadowEllipse(cx, baseY, 86 * s);
  ctx.save(); ctx.translate(cx, baseY); ctx.scale(s, s);
  const bob = Math.sin(now / 550 + cx) * 3;
  ctx.translate(0, bob);
  if (e.sprite === 'hound') {
    ctx.fillStyle = '#3A414D';
    rr(-78, -96, 140, 62, 26); ctx.fill();
    ctx.fillStyle = C.porcelain; rr(-66, -88, 96, 44, 20); ctx.fill();
    gear(-18, -66, 22, 9, now / 700, C.brass);
    // head
    ctx.fillStyle = '#2A303B'; rr(48, -128, 62, 56, 16); ctx.fill();
    ctx.fillStyle = C.porcelain; rr(84, -104, 40, 30, 10); ctx.fill();
    ctx.fillStyle = '#2A303B';
    ctx.beginPath(); ctx.moveTo(56, -126); ctx.lineTo(66, -162); ctx.lineTo(84, -128); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(84, -128); ctx.lineTo(98, -158); ctx.lineTo(108, -124); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(78, -104, 6, 0, Math.PI * 2); ctx.fillStyle = C.vermilion; ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(92 + i * 8, -76); ctx.lineTo(96 + i * 8, -64); ctx.lineTo(100 + i * 8, -76); ctx.fill(); }
    ctx.fillStyle = '#3A414D';
    for (const lx of [-62, -30, 26, 52]) { rr(lx, -44, 15, 44, 6); ctx.fill(); }
    ctx.strokeStyle = C.brass; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-78, -88); ctx.quadraticCurveTo(-112, -118, -104, -148); ctx.stroke();
  } else if (e.sprite === 'beetle') {
    ctx.fillStyle = '#2A303B';
    for (const [lx, a] of [[-70, 0.7], [-46, 0.35], [46, -0.35], [70, -0.7]]) {
      ctx.save(); ctx.translate(lx, -34); ctx.rotate(a); rr(-7, 0, 14, 42, 6); ctx.fill(); ctx.restore();
    }
    ctx.beginPath(); ctx.ellipse(0, -72, 90, 78, 0, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = C.brass; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, -72, 90, 78, 0, Math.PI, 0); ctx.closePath(); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 34 - 4, -150, 8, 80);
    ctx.fillStyle = C.verdigris; ctx.beginPath(); ctx.ellipse(-38, -116, 30, 16, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = C.brassD;
    ctx.beginPath(); ctx.ellipse(0, -72, 90, 78, 0, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -142); ctx.lineTo(0, -78); ctx.stroke();
    ctx.fillStyle = '#2A303B'; ctx.beginPath(); ctx.arc(0, -78, 31, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.vermilion;
    ctx.beginPath(); ctx.arc(-12, -84, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -84, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.brass; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -92); ctx.quadraticCurveTo(4, -140, 34, -156); ctx.stroke();
  } else if (e.sprite === 'sentry') {
    ctx.fillStyle = '#2A303B'; rr(-14, -210, 28, 210, 8); ctx.fill();
    rr(-34, -182, 68, 84, 14); ctx.fillStyle = '#2E3745'; ctx.fill();
    rr(-26, -174, 52, 68, 11); ctx.fillStyle = C.porcelain; ctx.fill();
    ctx.fillStyle = C.brassD; rr(-52, -16, 104, 16, 6); ctx.fill();
    gear(0, -222, 42, 12, now / 1800, C.brass);
    ctx.beginPath(); ctx.arc(0, -222, 26, 0, Math.PI * 2); ctx.fillStyle = C.porcelain; ctx.fill();
    ctx.beginPath(); ctx.arc(0, -222, 11, 0, Math.PI * 2); ctx.fillStyle = C.vermilion; ctx.fill();
    ctx.beginPath(); ctx.arc(0, -222, 5, 0, Math.PI * 2); ctx.fillStyle = '#14161A'; ctx.fill();
    const swing = Math.sin(now / 620) * 0.55;
    ctx.save(); ctx.translate(0, -196); ctx.rotate(swing);
    ctx.strokeStyle = C.brass; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 118); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 140, 30, 0, Math.PI * 2); ctx.fillStyle = C.vermilion; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#7E1414'; ctx.stroke();
    gear(0, 140, 17, 8, -now / 900, '#F3EDE0');
    ctx.restore();
    ctx.strokeStyle = '#3A414D'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -168); ctx.lineTo(-58, -118); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, -168); ctx.lineTo(58, -118); ctx.stroke();
  } else if (e.sprite === 'grinder') {
    gear(0, -118, 96, 14, now / 1600, '#39424F');
    gear(0, -118, 74, 12, -now / 1100, C.brassD);
    ctx.beginPath(); ctx.arc(0, -118, 46, 0, Math.PI * 2); ctx.fillStyle = C.porcelain; ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(-16, -130, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, -130, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2A303B'; rr(-26, -104, 52, 22, 6); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-22 + i * 11, -104); ctx.lineTo(-17 + i * 11, -90); ctx.lineTo(-12 + i * 11, -104); ctx.fill(); }
    ctx.strokeStyle = '#3A414D'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-72, -140); ctx.lineTo(-112, -76); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(72, -140); ctx.lineTo(112, -76); ctx.stroke();
    gear(-116, -66, 24, 9, now / 500, C.vermilion);
    gear(116, -66, 24, 9, -now / 500, C.vermilion);
    ctx.fillStyle = '#3A414D'; rr(-44, -36, 26, 36, 7); ctx.fill(); rr(18, -36, 26, 36, 7); ctx.fill();
  } else if (e.sprite === 'warden') {
    ctx.fillStyle = '#23272F';
    ctx.beginPath(); ctx.moveTo(-56, 0); ctx.lineTo(-40, -190); ctx.lineTo(40, -190); ctx.lineTo(56, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.prussian; rr(-40, -196, 80, 108, 16); ctx.fill();
    gear(0, -140, 30, 10, now / 1500, C.brass);
    ctx.beginPath(); ctx.arc(0, -140, 10, 0, Math.PI * 2); ctx.fillStyle = C.porcelain; ctx.fill();
    // cage helm
    ctx.beginPath(); ctx.arc(0, -232, 36, 0, Math.PI * 2); ctx.fillStyle = C.porcelain; ctx.fill();
    ctx.strokeStyle = C.brassD; ctx.lineWidth = 5;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 14, -266); ctx.lineTo(i * 14, -200); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, -232, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = C.vermilion;
    ctx.beginPath(); ctx.arc(-13, -238, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(13, -238, 5, 0, Math.PI * 2); ctx.fill();
    // halberd
    ctx.strokeStyle = C.brassD; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(74, 0); ctx.lineTo(74, -252); ctx.stroke();
    ctx.fillStyle = '#C9CFD9';
    ctx.beginPath(); ctx.moveTo(74, -292); ctx.lineTo(104, -246); ctx.lineTo(74, -232); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2A303B'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(38, -178); ctx.lineTo(72, -140); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-38, -178); ctx.lineTo(-70, -110); ctx.stroke();
  } else if (e.sprite === 'boss') {
    const phase2 = e.hp <= 60;
    gear(-104, -238, 46, 11, now / 1300, C.brassD);
    gear(104, -238, 46, 11, -now / 1300, C.brassD);
    gear(0, -150, 128, 16, now / 6000, phase2 ? '#5A2020' : '#39424F');
    ctx.beginPath(); ctx.arc(0, -150, 104, 0, Math.PI * 2);
    ctx.fillStyle = phase2 ? '#F6E3D8' : C.porcelain; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = phase2 ? C.vermilion : C.brass; ctx.stroke();
    // clock ticks
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      ctx.strokeStyle = C.ink; ctx.lineWidth = i % 3 === 0 ? 7 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 84, -150 + Math.sin(a) * 84);
      ctx.lineTo(Math.cos(a) * 96, -150 + Math.sin(a) * 96);
      ctx.stroke();
    }
    if (phase2) { // cracks
      ctx.strokeStyle = 'rgba(60,30,20,0.75)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-70, -220); ctx.lineTo(-34, -176); ctx.lineTo(-52, -140); ctx.lineTo(-20, -104); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(64, -96); ctx.lineTo(34, -140); ctx.lineTo(58, -178); ctx.stroke();
    }
    // hands as arms of the clock
    const ha = -Math.PI / 2 + Math.sin(now / 2400) * 0.5;
    const ma = -Math.PI / 2 + (now / 9000) % (Math.PI * 2);
    ctx.strokeStyle = C.ink; ctx.lineCap = 'round';
    ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(0, -150); ctx.lineTo(Math.cos(ha) * 58, -150 + Math.sin(ha) * 58); ctx.stroke();
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, -150); ctx.lineTo(Math.cos(ma) * 82, -150 + Math.sin(ma) * 82); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -150, 13, 0, Math.PI * 2); ctx.fillStyle = C.vermilion; ctx.fill();
    // eyes above centre
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(-30, -196, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -196, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-44, -214); ctx.lineTo(-18, -204); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(44, -214); ctx.lineTo(18, -204); ctx.stroke();
    // robe base + side arms
    ctx.fillStyle = '#23272F';
    ctx.beginPath(); ctx.moveTo(-72, 0); ctx.lineTo(-52, -84); ctx.lineTo(52, -84); ctx.lineTo(72, 0); ctx.closePath(); ctx.fill();
    gear(0, -42, 26, 10, -now / 1000, C.brass);
    ctx.strokeStyle = '#2A303B'; ctx.lineWidth = 18; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-92, -170); ctx.lineTo(-140, -96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(92, -170); ctx.lineTo(140, -96); ctx.stroke();
    ctx.fillStyle = C.brass;
    ctx.beginPath(); ctx.arc(-144, -90, 15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(144, -90, 15, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------- background --
function background(now, floor = false) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#171C24'); g.addColorStop(0.62, '#12151A'); g.addColorStop(1, '#0D0F13');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  gear(1120, 90, 210, 14, now / 26000, '#1E2530');
  gear(120, 640, 170, 12, -now / 30000, '#1A202A');
  gear(640, 60, 120, 11, now / 34000, '#181E27');
  // floor
  if (floor) {
    ctx.fillStyle = '#1A1F28'; ctx.fillRect(0, 448, W, 4);
    ctx.fillStyle = 'rgba(217,155,38,0.25)'; ctx.fillRect(0, 448, W, 1.5);
  }
}
function hud(now) {
  ctx.fillStyle = 'rgba(10,12,16,0.88)'; ctx.fillRect(0, 0, W, 52);
  ctx.fillStyle = C.brass; ctx.fillRect(0, 52, W, 2);
  gear(34, 26, 17, 9, now / 1200, C.brass);
  txt('MAINSPRING', 60, 27, 21, C.text, 'left', 900);
  const node = run.node ? L.nodeById(run.node) : null;
  txt(node ? `FLOOR ${node.floor} · ${node.label.toUpperCase()}` : 'THE CLOCKWORK ASCENT', 238, 27, 15, C.muted, 'left', 800);
  // hp
  txt('HP', 470, 27, 14, C.muted, 'left', 800);
  hpBar(502, 15, 170, run.hp, run.maxHp, 23);
  const counts = L.deckCounts(run);
  txt(`DECK ${counts.total}`, 700, 27, 15, C.text, 'left', 800, MONO);
  // relics
  let rx = 800;
  for (const r of run.relics) {
    gear(rx + 11, 26, 12, 8, now / 1500, C.verdigris);
    txt(L.RELICS[r].name.split(' ')[0], rx + 28, 27, 13, C.muted, 'left', 700);
    rx += 28 + ctx.measureText(L.RELICS[r].name.split(' ')[0]).width + 18;
  }
  button(1052, 8, 96, 36, 'MAP  [M]', () => { ui.overlay = ui.overlay === 'map' ? null : 'map'; }, { size: 14 });
  button(1158, 8, 106, 36, 'DECK  [D]', () => { ui.overlay = ui.overlay === 'deck' ? null : 'deck'; }, { size: 14 });
}

// ------------------------------------------------------------------ dial ---
function drawDial(cx, cy, r, torque, now) {
  const state = L.torqueState(torque);
  const stateColor = torque >= 5 ? C.vermilion : torque >= 3 ? C.brass : C.verdigris;
  ctx.save();
  ctx.shadowColor = stateColor; ctx.shadowBlur = torque >= 3 ? 26 : 8;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#171C24'; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 4; ctx.strokeStyle = stateColor; ctx.stroke();
  // segments 0..5 across 240 degrees
  const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
  for (let i = 0; i <= 5; i++) {
    const a = a0 + sweep * (i / 5);
    const segColor = i >= 5 ? C.vermilion : i >= 3 ? C.brass : C.verdigris;
    const lit = i <= torque;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    rr(r - 30, -13, 22, 26, 5);
    ctx.fillStyle = lit ? segColor : '#262D38'; ctx.fill();
    ctx.restore();
    txt(String(i), cx + Math.cos(a) * (r - 46), cy + Math.sin(a) * (r - 46), 18, lit ? '#FFFFFF' : C.dim, 'center', 900, MONO);
  }
  // needle
  const na = a0 + sweep * (torque / 5);
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 66), cy + Math.sin(na) * (r - 66)); ctx.stroke();
  gear(cx, cy - 16, 21, 9, now / 900, C.brass, 1, '#171C24');
  ctx.beginPath(); ctx.arc(cx, cy - 16, 7, 0, Math.PI * 2); ctx.fillStyle = C.ink; ctx.fill();
  txt(`${torque} / 5`, cx, cy + 24, 26, '#FFFFFF', 'center', 900, MONO);
  txt('TORQUE', cx, cy + 56, 14, C.muted, 'center', 900);
  // state banner under dial
  const label = torque >= 5 ? 'REDLINE — ×1.5, SNAPBACK RISK' : torque >= 3 ? 'OVERCLOCK — DAMAGE & BLOCK ×1.5' : 'WINDING — reach 3 for ×1.5';
  ctx.font = '800 16px ' + FONT;
  const bw = ctx.measureText(label).width + 34;
  rr(cx - bw / 2, cy + r + 14, bw, 34, 17);
  ctx.fillStyle = torque >= 5 ? C.vermilion : torque >= 3 ? C.brass : '#232A36'; ctx.fill();
  txt(label, cx, cy + r + 32, 16, torque >= 3 ? '#1A1206' : C.muted, 'center', 900);
  ctx.restore();
}

// ---------------------------------------------------------------- combat ---
function intentText(intent, e) {
  if (intent.dmg) return { label: `ATK ${intent.dmg + e.str}${intent.hits ? '×' + intent.hits : ''}`, color: C.vermilion };
  if (intent.blk) return { label: `BLOCK ${intent.blk}`, color: C.prussian };
  if (intent.curse) return { label: 'CURSE', color: C.plum };
  if (intent.str) return { label: `+${intent.str} STR`, color: C.brassD };
  return { label: '?', color: C.dim };
}
function enemyLayout(c) {
  if (c.enemies.length === 1) return [{ cx: 960, baseY: 436, s: c.boss ? 1.04 : 1.08 }];
  return [{ cx: 800, baseY: 434, s: 0.94 }, { cx: 1096, baseY: 434, s: 0.94 }];
}
function drawCombat(now) {
  const c = run.combat;
  background(now, true); hud(now);
  // player
  drawPlayer(128, 446, 1.02, now);
  txt('THE WINDER', 128, 92, 16, C.muted, 'center', 900);
  if (c.block > 0) badge(66, 104, `BLOCK ${c.block}`, C.prussian);
  if (c.cracked > 0) badge(150, 104, `CRACKED ${c.cracked}`, C.vermilion);
  if (c.powers.ruby) badge(66, 134, 'RUBY BEARING +3', C.plum);
  // energy orb
  ctx.save();
  ctx.shadowColor = C.brass; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.arc(64, 404, 40, 0, Math.PI * 2);
  ctx.fillStyle = C.brass; ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = 4; ctx.strokeStyle = '#FFF6DE'; ctx.stroke();
  txt(`${c.energy}/${c.maxEnergy}`, 64, 398, 27, '#241A04', 'center', 900, MONO);
  txt('ENERGY', 64, 424, 12, '#5C430A', 'center', 900);
  ctx.restore();
  // dial
  drawDial(430, 248, 114, c.torque, now);
  // preview strip
  const hov = ui.hoverCard >= 0 ? c.hand[ui.hoverCard] : null;
  let strip = c.torque >= 5 ? 'END TURN NOW = SNAPBACK: -6 HP + CURSE. Vent first!'
    : c.torque >= 3 ? 'Every card number is already ×1.5. Cash in or vent before 5.'
    : 'Wind Torque with +T cards. At 3, every number becomes ×1.5.';
  if (hov) {
    const d = L.cardDef(hov), p = L.previewCard(run, hov);
    strip = `${d.name}: ${p.dmg !== undefined ? p.dmg + ' DMG ' : ''}${p.blk !== undefined ? p.blk + ' BLK ' : ''}· ${d.cost} energy · Torque ${c.torque} → ${Math.max(0, Math.min(5, d.shed ? c.torque - p.shed : d.shedAll ? 0 : c.torque + d.t))}`;
  }
  rr(242, 414, 376, 28, 8); ctx.fillStyle = 'rgba(10,12,16,0.82)'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = c.torque >= 5 ? C.vermilion : C.line; ctx.stroke();
  txt(strip, 430, 429, strip.length > 58 ? 12.5 : 14, c.torque >= 5 && !hov ? '#FFB3B3' : C.text, 'center', 700);

  // enemies
  const layout = enemyLayout(c);
  c.enemies.forEach((e, i) => {
    const { cx, baseY, s } = layout[i];
    if (e.hp <= 0) { txt('— SCRAPPED —', cx, 300, 18, C.dim, 'center', 800); return; }
    const isTarget = c.target === i;
    if (isTarget) {
      ctx.save(); ctx.strokeStyle = C.brass; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
      ctx.beginPath(); ctx.ellipse(cx, 300, 128 * s, 168 * s, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      txt('▼ TARGET', cx, 66, 14, C.brass, 'center', 900);
    }
    drawEnemy(e, cx, baseY, s, now);
    // name + intent pills
    txt(e.name.toUpperCase() + (e.boss && e.hp <= 60 ? ' · PHASE II' : e.elite ? ' · ELITE' : ''), cx, 82, 17, e.boss ? '#FFC9C9' : C.text, 'center', 900);
    const intents = L.enemyIntents(e);
    const pills = intents.map((it) => intentText(it, e));
    ctx.font = '900 19px ' + FONT;
    const widths = pills.map((p) => ctx.measureText(p.label).width + 36);
    let px = cx - (widths.reduce((a, b) => a + b, 0) + (pills.length - 1) * 10) / 2;
    pills.forEach((p, j) => {
      rr(px, 94, widths[j], 36, 18); ctx.fillStyle = p.color; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
      txt(p.label, px + widths[j] / 2, 113, 19, '#FFFFFF', 'center', 900, MONO);
      px += widths[j] + 10;
    });
    // hp + status under sprite
    hpBar(cx - 104, 442, 208, e.hp, e.maxHp, 22);
    let bx = cx - 104;
    if (e.block > 0) bx += badge(bx, 136, `BLOCK ${e.block}`, C.prussian) + 8;
    if (e.cracked > 0) bx += badge(bx, 136, `CRACKED ${e.cracked}`, C.vermilion) + 8;
    if (e.str > 0) bx += badge(bx, 136, `STR +${e.str}`, C.brassD) + 8;
    ui.buttons.push({ x: cx - 120, y: 120, w: 240, h: 330, action: () => { c.target = i; }, enemy: i });
  });

  // targeting curve from hovered card
  const handGeo = handGeometry(c);
  if (hov && L.cardDef(hov).kind === 'attack' && !L.cardDef(hov).all) {
    const g = handGeo[ui.hoverCard];
    const t = layout[c.target];
    const lethal = isLethal(hov);
    ctx.save();
    ctx.strokeStyle = lethal ? C.vermilion : C.brass; ctx.lineWidth = 4; ctx.setLineDash([10, 8]);
    ctx.shadowColor = lethal ? C.vermilion : C.brass; ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(g.x + g.w / 2, g.y + 6);
    ctx.quadraticCurveTo((g.x + t.cx) / 2, 210, t.cx, 300);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = lethal ? C.vermilion : C.brass;
    ctx.beginPath(); ctx.moveTo(t.cx, 316); ctx.lineTo(t.cx - 13, 288); ctx.lineTo(t.cx + 13, 288); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // draw / discard piles
  pileIcon(24, 548, c.drawPile.length, 'DRAW', C.prussian);
  pileIcon(1156, 548, c.discardPile.length, 'DISCARD', '#4A5260');
  // end turn
  const danger = c.torque >= 5;
  txt(`TURN ${c.turn}`, 1176, 478, 14, C.muted, 'center', 800, MONO);
  button(1096, 490, 160, 58, danger ? 'END TURN ⚠' : 'END TURN  [␣]', () => doEndTurn(),
    { fill: danger ? C.vermilion : C.brass, color: danger ? '#FFFFFF' : '#241A04', size: 19, glow: true, stroke: '#FFF6DE' });

  // hand
  c.hand.forEach((card, i) => {
    const g = handGeo[i];
    const hover = ui.hoverCard === i;
    cardFace(g.x, g.y, g.w, g.h, card, {
      hover, glow: hover, lethal: isLethal(card), unplayable: !L.canPlay(run, card),
    });
    ctx.beginPath(); ctx.arc(g.x + g.w - 17, g.y + g.h - 17, 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(35,32,26,0.75)'; ctx.fill();
    txt(String(i + 1), g.x + g.w - 17, g.y + g.h - 16, 13, '#F3EDE0', 'center', 900, MONO);
    ui.buttons.push({ x: g.x, y: g.y, w: g.w, h: g.h, action: () => doPlayCard(i), card: i });
  });
  drawFloatersAndBanner(now);
}
function handGeometry(c) {
  const n = c.hand.length, w = 178, h = 244;
  const step = n <= 5 ? 186 : Math.min(186, (920 - w) / (n - 1));
  const total = w + step * (n - 1);
  const x0 = 628 - total / 2;
  return c.hand.map((_, i) => ({
    x: x0 + i * step, y: 720 - h - 8 - (ui.hoverCard === i ? 22 : 0), w, h,
  }));
}
function pileIcon(x, y, count, label, color) {
  for (let i = 2; i >= 0; i--) {
    rr(x + i * 4, y - i * 4, 92, 128, 10);
    ctx.fillStyle = i === 0 ? C.porcelain : '#CFC4A8'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = C.brassD; ctx.stroke();
  }
  gear(x + 46, y + 44, 26, 9, performance.now() / 2000, color);
  txt(String(count), x + 46, y + 92, 34, C.ink, 'center', 900, MONO);
  txt(label, x + 46, y + 146, 14, C.muted, 'center', 900);
}
function isLethal(card) {
  const c = run.combat;
  if (!c || L.cardDef(card).kind !== 'attack') return false;
  const p = L.previewCard(run, card);
  if (p.dmg === undefined) return false;
  const total = p.dmg * (L.cardDef(card).hits || 1);
  const targets = L.cardDef(card).all ? c.enemies.filter((e) => e.hp > 0) : [c.enemies[c.target]];
  return targets.some((e) => e && e.hp > 0 && total >= e.hp + e.block);
}

// ------------------------------------------------------------------- map ---
const NODE_POS = {
  N1: [300, 372], N2A: [462, 238], N2B: [462, 506], N3A: [624, 238], N3B: [624, 506],
  N4A: [786, 238], N4B: [786, 506], N5A: [948, 238], N5B: [948, 506], N6: [1124, 372],
};
const NODE_STYLE = {
  combat: { color: C.vermilion, glyph: '⚔' }, elite: { color: '#8E1B1B', glyph: '☠' },
  treasury: { color: C.brass, glyph: '◆' }, calibration: { color: C.verdigris, glyph: '✚' },
  boss: { color: C.plum, glyph: '♛' },
};
function drawMap(now, overlayMode = false) {
  if (!overlayMode) { background(now); hud(now); }
  else { ctx.fillStyle = 'rgba(8,10,13,0.92)'; ctx.fillRect(0, 54, W, H - 54); }
  txt('THE CLOCKWORK ASCENT — 10 ROOMS, ONE BOSS', 700, 92, 24, C.text, 'center', 900);
  txt(run.node && !overlayMode ? 'Choose your next room. Gold rings are reachable.' : 'Your route so far is traced in gold.', 700, 120, 15, C.muted, 'center', 600);
  // ledger
  rr(24, 140, 196, 500, 14); ctx.fillStyle = 'rgba(27,32,41,0.92)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = C.line; ctx.stroke();
  txt('RUN LEDGER', 122, 168, 16, C.brass, 'center', 900);
  const counts = L.deckCounts(run);
  const lines = [
    [`HP`, `${run.hp} / ${run.maxHp}`],
    [`Deck`, `${counts.total} cards`],
    [`Attacks`, String(counts.attack)],
    [`Skills`, String(counts.skill)],
    [`Powers`, String(counts.power)],
    [`Curses`, String(counts.curse)],
    [`Rooms cleared`, String(run.visited.length)],
  ];
  lines.forEach(([k, v], i) => {
    txt(k, 44, 204 + i * 30, 14.5, C.muted, 'left', 600);
    txt(v, 200, 204 + i * 30, 14.5, C.text, 'right', 800, MONO);
  });
  txt('RELICS', 122, 432, 14, C.brass, 'center', 900);
  if (!run.relics.length) txt('none yet — find a Treasury', 122, 458, 13, C.dim, 'center', 600);
  run.relics.forEach((r, i) => {
    gear(48, 460 + i * 34, 11, 8, now / 1500, C.verdigris);
    txt(L.RELICS[r].name, 66, 461 + i * 34, 13.5, C.text, 'left', 700);
  });
  txt('TORQUE 3-4 = ×1.5', 122, 592, 13.5, C.brass, 'center', 900);
  txt('TORQUE 5 = SNAPBACK', 122, 614, 13.5, C.vermilion, 'center', 900);
  // edges
  const reachable = overlayMode ? [] : L.reachableNext(run);
  for (const n of L.MAP) for (const nx of n.next) {
    const [x1, y1] = NODE_POS[n.id], [x2, y2] = NODE_POS[nx];
    const travelled = run.visited.includes(n.id) && run.visited.includes(nx);
    const open = run.node === n.id && reachable.includes(nx);
    ctx.save();
    ctx.strokeStyle = travelled ? C.brass : open ? 'rgba(217,155,38,0.85)' : '#333C49';
    ctx.lineWidth = travelled || open ? 5 : 3;
    if (open) ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2, x2, y2); ctx.stroke();
    ctx.restore();
  }
  // nodes
  for (const n of L.MAP) {
    const [x, y] = NODE_POS[n.id];
    const r = n.type === 'boss' ? 46 : 34;
    const here = run.node === n.id;
    const visited = run.visited.includes(n.id);
    const open = reachable.includes(n.id);
    const st = NODE_STYLE[n.type];
    ctx.save();
    if (open) { ctx.shadowColor = C.brass; ctx.shadowBlur = 16 + Math.sin(now / 240) * 7; }
    gear(x, y, r + 9, 10, now / 5000 + x, visited || open || here ? C.brassD : '#2A303B');
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = visited && !here ? '#2E3745' : st.color; ctx.fill();
    ctx.lineWidth = here ? 5 : 3;
    ctx.strokeStyle = here ? '#FFFFFF' : open ? C.brass : 'rgba(255,255,255,0.35)';
    ctx.stroke();
    txt(st.glyph, x, y + 2, r * 0.92, '#FFFFFF', 'center', 900);
    ctx.restore();
    txt(n.label.toUpperCase(), x, y + r + 20, 15, open || here ? C.text : C.muted, 'center', 900);
    txt(`FLOOR ${n.floor}`, x, y + r + 39, 11.5, C.dim, 'center', 800);
    if (here) badge(x - 30, y - r - 38, 'YOU', C.verdigris);
    else if (visited) txt('✓', x + r - 2, y - r + 4, 20, C.verdigris, 'center', 900);
    if (open) ui.buttons.push({ x: x - r - 8, y: y - r - 8, w: (r + 8) * 2, h: (r + 8) * 2 + 30, action: () => { L.enterNode(run, n.id); ui.hoverCard = -1; } });
  }
  if (overlayMode) button(560, 656, 160, 44, 'CLOSE  [Esc]', () => { ui.overlay = null; });
}

// ----------------------------------------------------------------- draft ---
function drawDraft(now) {
  background(now); hud(now);
  const counts = L.deckCounts(run);
  txt(run.draft.elite ? 'ELITE SPOILS — CHOOSE A CARD' : 'VICTORY — CHOOSE A CARD', 640, 104, 32, C.text, 'center', 900);
  txt(`Your deck grows: ${counts.total} → ${counts.total + 1} cards. Pick the one that winds your spring best.`, 640, 140, 16, C.muted, 'center', 600);
  run.draft.choices.forEach((id, i) => {
    const x = 118 + i * 364, y = 168, w = 316, h = 420;
    const hov = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
    cardFace(x, y - (hov ? 12 : 0), w, h, { id, up: false }, { hover: hov, glow: hov });
    ui.buttons.push({ x, y: y - 12, w, h: h + 12, action: () => { L.takeDraft(run, i); } });
    txt(`[${i + 1}]`, x + w / 2, y + h + 22, 14, C.dim, 'center', 800, MONO);
  });
  // composition + skip
  rr(118, 634, 760, 56, 12); ctx.fillStyle = 'rgba(27,32,41,0.92)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = C.line; ctx.stroke();
  txt(`DECK NOW:  ${counts.attack} attacks · ${counts.skill} skills · ${counts.power} powers · ${counts.curse} curses`, 498, 663, 16, C.text, 'center', 800);
  button(912, 634, 250, 56, 'SKIP — keep deck lean', () => L.takeDraft(run, null), { size: 16 });
}
function drawTreasury(now) {
  background(now); hud(now);
  txt('TREASURY — CHOOSE A RELIC', 640, 120, 32, C.text, 'center', 900);
  txt('Permanent clockwork. It works for the rest of the run.', 640, 156, 16, C.muted, 'center', 600);
  const choices = run.treasury.choices;
  if (!choices.length) txt('The vault is empty. You already own every relic.', 640, 330, 19, C.muted, 'center', 700);
  choices.forEach((id, i) => {
    const x = 640 - choices.length * 190 + i * 380, y = 210, w = 340, h = 330;
    const hov = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
    rr(x, y - (hov ? 10 : 0), w, h, 16); ctx.fillStyle = C.porcelain; ctx.fill();
    ctx.lineWidth = hov ? 4 : 2.5; ctx.strokeStyle = hov ? C.brass : C.brassD; ctx.stroke();
    gear(x + w / 2, y + 108 - (hov ? 10 : 0), 58, 11, now / 1600, C.verdigris);
    gear(x + w / 2, y + 108 - (hov ? 10 : 0), 34, 9, -now / 1100, C.brass);
    wrap(L.RELICS[id].name, x + w / 2, y + 196 - (hov ? 10 : 0), w - 40, 25, C.ink, 'center', 30, 900);
    wrap(L.RELICS[id].text, x + w / 2, y + 248 - (hov ? 10 : 0), w - 56, 17, '#4A4232', 'center', 24, 600);
    ui.buttons.push({ x, y: y - 10, w, h: h + 10, action: () => L.takeRelic(run, id) });
  });
  button(540, 592, 200, 52, 'LEAVE IT', () => L.takeRelic(run, null));
}
function drawCalibration(now) {
  background(now); hud(now);
  txt('CALIBRATION BENCH', 640, 112, 32, C.text, 'center', 900);
  if (ui.calibMode === 'upgrade') {
    txt('Choose a card to upgrade permanently (+).', 640, 148, 16, C.muted, 'center', 600);
    const cols = 6, w = 178, h = 244;
    run.deck.forEach((card, i) => {
      const x = 92 + (i % cols) * 190, y = 178 + Math.floor(i / cols) * 258;
      if (y + h > 712) return;
      const hov = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
      cardFace(x, y, w, h, card, { hover: hov && !card.up, unplayable: card.up });
      if (!card.up) ui.buttons.push({ x, y, w, h, action: () => { L.calibrateUpgrade(run, i); ui.calibMode = null; } });
    });
    return;
  }
  txt('One bench, one job. Heal the Winder, or sharpen a card forever.', 640, 150, 16, C.muted, 'center', 600);
  gear(640, 300, 84, 12, now / 2200, '#232A36');
  drawPlayer(640, 452, 0.92, now);
  button(240, 520, 360, 84, `REPAIR  +18 HP  (${run.hp} → ${Math.min(run.maxHp, run.hp + 18)})`,
    () => L.calibrateHeal(run), { fill: C.verdigris, color: '#FFFFFF', size: 19 });
  button(680, 520, 360, 84, 'UPGRADE A CARD  (+)',
    () => { ui.calibMode = 'upgrade'; }, { fill: C.brass, color: '#241A04', size: 19 });
}

// ------------------------------------------------------------ title / end --
function drawTitle(now) {
  background(now);
  gear(640, 300, 236, 16, now / 9000, '#1E2530');
  gear(640, 300, 168, 13, -now / 7000, '#232B38');
  drawDial(640, 292, 118, 3 + Math.round(Math.sin(now / 1600) * 2), now);
  txt('MAINSPRING', 640, 96, 76, C.text, 'center', 900);
  txt('A ROGUELIKE DECKBUILDER ABOUT WINDING YOURSELF TOO TIGHT', 640, 146, 17, C.brass, 'center', 900);
  const cols = [
    ['WIND', 'Cards add Torque (+T) or vent it (-T).\nThe dial runs 0 to 5 and unwinds\na little every turn.'],
    ['OVERCLOCK', 'At Torque 3-4 every damage and\nBlock number on your cards is\nmultiplied by 1.5 — shown live.'],
    ['SNAPBACK', 'End a turn at Torque 5 and the\nspring tears: -6 HP through Block\nplus a Jammed Gear curse.'],
  ];
  cols.forEach(([h, body], i) => {
    const x = 150 + i * 350;
    rr(x, 478, 330, 118, 14); ctx.fillStyle = 'rgba(27,32,41,0.92)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = [C.verdigris, C.brass, C.vermilion][i]; ctx.stroke();
    txt(h, x + 165, 504, 19, [C.verdigris, C.brass, C.vermilion][i], 'center', 900);
    body.split('\n').forEach((l, j) => txt(l, x + 165, 532 + j * 21, 14.5, C.muted, 'center', 600));
  });
  button(490, 622, 300, 62, 'START RUN', () => startRun(), { fill: C.brass, color: '#241A04', size: 24, glow: true, stroke: '#FFF6DE' });
  txt('Mouse or keys 1-5 play cards · Space ends turn · M map · D deck · R restart', 640, 706, 14, C.dim, 'center', 600);
}
function drawEnd(now, won) {
  background(now); hud(now);
  gear(640, 320, 220, 16, now / 8000, won ? '#2A2110' : '#241416');
  drawPlayer(640, 470, 1.15, now);
  txt(won ? 'THE CLOCK STOPS. YOU WIN.' : 'THE SPRING SNAPS.', 640, 130, 52, won ? C.brass : C.vermilion, 'center', 900);
  txt(won ? 'The Grand Chronometrist is scrap, and your mainspring still ticks.'
          : 'Somewhere in the tower, a gear turns without you.', 640, 178, 18, C.muted, 'center', 600);
  const counts = L.deckCounts(run);
  txt(`Rooms cleared ${run.visited.length} / 10 · Deck ${counts.total} cards · Relics ${run.relics.length} · HP left ${Math.max(0, run.hp)}`,
    640, 522, 17, C.text, 'center', 800, MONO);
  button(490, 566, 300, 60, 'NEW RUN  [R]', () => startRun(), { fill: C.brass, color: '#241A04', size: 22, glow: true, stroke: '#FFF6DE' });
}
function drawDeckOverlay(now) {
  ctx.fillStyle = 'rgba(8,10,13,0.94)'; ctx.fillRect(0, 54, W, H - 54);
  const counts = L.deckCounts(run);
  txt(`YOUR DECK — ${counts.total} CARDS`, 640, 92, 26, C.text, 'center', 900);
  const sorted = [...run.deck].sort((a, b) => L.CARDS[a.id].name.localeCompare(L.CARDS[b.id].name));
  const cols = 7, w = 160, h = 220;
  sorted.forEach((card, i) => {
    const x = 56 + (i % cols) * 170, y = 122 + Math.floor(i / cols) * 232;
    if (y + h > 700) { txt(`…and ${sorted.length - i} more`, 640, 692, 15, C.muted, 'center', 700); return; }
    cardFace(x, y, w, h, card, {});
  });
  button(1140, 70, 110, 40, 'CLOSE', () => { ui.overlay = null; }, { size: 14 });
}
function drawFloatersAndBanner(now) {
  ui.floaters = ui.floaters.filter((f) => now - f.t0 < 1300);
  for (const f of ui.floaters) {
    const k = (now - f.t0) / 1300;
    ctx.save(); ctx.globalAlpha = 1 - k * k;
    txt(f.text, f.x, f.y - k * 64, f.size || 30, f.color, 'center', 900, MONO);
    ctx.restore();
  }
  if (ui.banner && now - ui.banner.t0 < 2400) {
    const k = (now - ui.banner.t0) / 2400;
    ctx.save(); ctx.globalAlpha = k < 0.12 ? k / 0.12 : k > 0.8 ? (1 - k) / 0.2 : 1;
    ctx.font = '900 25px ' + FONT;
    const w = ctx.measureText(ui.banner.text).width + 56;
    rr(640 - w / 2, 196, w, 54, 12);
    ctx.fillStyle = ui.banner.color; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
    txt(ui.banner.text, 640, 224, 25, '#FFFFFF', 'center', 900);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- actions --
function floater(x, y, text, color, size) {
  ui.floaters.push({ x, y, text, color, size, t0: performance.now() });
}
function handleEvents(events) {
  const c = run.combat;
  const layout = c ? enemyLayout(c) : [];
  for (const ev of events) {
    if (ev.type === 'enemyHit') {
      const i = c.enemies.indexOf(ev.enemy);
      floater(layout[i].cx, 250, ev.amount > 0 ? `-${ev.amount}` : 'BLOCKED', ev.amount > 0 ? '#FF8A8A' : C.muted, 34);
      if (ev.amount >= 14) ui.shake = 7;
    } else if (ev.type === 'playerHit') {
      floater(128, 210, ev.amount > 0 ? `-${ev.amount}` : 'BLOCKED', ev.amount > 0 ? '#FF8A8A' : C.muted, 34);
      if (ev.amount > 0) ui.shake = 6;
    } else if (ev.type === 'block') floater(128, 300, `+${ev.amount} BLOCK`, '#8FC3F0', 24);
    else if (ev.type === 'snapback') { ui.banner = { text: ev.text, color: C.vermilion, t0: performance.now() }; ui.shake = 10; }
    else if (ev.type === 'phase2') ui.banner = { text: ev.text, color: C.plum, t0: performance.now() };
    else if (ev.type === 'curse') ui.banner = { text: ev.text, color: C.plum, t0: performance.now() };
    else if (ev.type === 'relic' || ev.type === 'power') ui.banner = { text: ev.text, color: C.verdigris, t0: performance.now() };
    else if (ev.type === 'victory') ui.banner = { text: 'VICTORY', color: C.verdigris, t0: performance.now() };
  }
  ui.hoverCard = -1;
}
function doPlayCard(i) {
  if (run.screen !== 'combat' || ui.overlay) return;
  handleEvents(L.playCard(run, i));
}
function doEndTurn() {
  if (run.screen !== 'combat' || ui.overlay) return;
  handleEvents(L.endTurn(run));
}
function startRun() {
  run = L.createRun((Date.now() % 100000) + 7);
  ui = freshUi();
  run.screen = 'map';
}

// ----------------------------------------------------------------- input ---
function toGame(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', (ev) => {
  ui.mouse = toGame(ev);
  if (run.screen === 'combat' && run.combat && !ui.overlay) {
    const geo = handGeometry(run.combat);
    ui.hoverCard = geo.findIndex((g) => ui.mouse.x >= g.x && ui.mouse.x <= g.x + g.w && ui.mouse.y >= g.y - 34 && ui.mouse.y <= g.y + g.h);
    const layout = enemyLayout(run.combat);
    layout.forEach((p, i) => {
      if (run.combat.enemies[i].hp > 0 && Math.abs(ui.mouse.x - p.cx) < 120 && ui.mouse.y > 120 && ui.mouse.y < 450) {
        run.combat.target = i;
      }
    });
  }
});
canvas.addEventListener('click', (ev) => {
  const p = toGame(ev);
  // topmost = last registered
  for (let i = ui.buttons.length - 1; i >= 0; i--) {
    const b = ui.buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
});
addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'r' && (run.screen === 'victory' || run.screen === 'defeat' || run.screen === 'title')) startRun();
  else if (k === 'm') ui.overlay = ui.overlay === 'map' ? null : 'map';
  else if (k === 'd') ui.overlay = ui.overlay === 'deck' ? null : 'deck';
  else if (k === 'escape') ui.overlay = null;
  else if (k === ' ' || k === 'enter') {
    ev.preventDefault();
    if (run.screen === 'combat') doEndTurn();
    else if (run.screen === 'title') startRun();
  } else if (k >= '1' && k <= '7') {
    const i = Number(k) - 1;
    if (run.screen === 'combat') doPlayCard(i);
    else if (run.screen === 'draft' && run.draft.choices[i]) L.takeDraft(run, i);
  } else if ((k === 'arrowleft' || k === 'arrowright') && run.combat) {
    const alive = run.combat.enemies.map((e, i) => e.hp > 0 ? i : -1).filter((i) => i >= 0);
    const cur = alive.indexOf(run.combat.target);
    run.combat.target = alive[(cur + (k === 'arrowright' ? 1 : alive.length - 1)) % alive.length];
  }
});

// ------------------------------------------------------- screenshot stages --
// ?stage=1..4 builds a real, playable mid-run state (not a mock image):
// the player can keep playing from any of them.
function stageRun(deckIds, hp, nodeId, visited, relics) {
  const r = L.createRun(4242);
  r.deck = deckIds.map((id) => L.makeCard(id));
  r.hp = hp; r.node = nodeId; r.visited = visited; r.relics = relics;
  return r;
}
function setupStage(n) {
  if (n === 1) {
    run = stageRun(['guillotine', 'strike', 'guard', 'lash', 'hairline', 'strike', 'strike', 'guard', 'anchor', 'flurry', 'ratchet', 'counter'],
      48, 'N4B', ['N1', 'N2A', 'N3B'], ['plinth']);
    L.startCombat(run, L.nodeById('N4B'));
    const c = run.combat;
    c.hand = run.deck.slice(0, 5).map((x) => ({ ...x }));
    c.drawPile = run.deck.slice(5, 7).map((x) => ({ ...x }));
    c.discardPile = run.deck.slice(7, 12).map((x) => ({ ...x }));
    c.torque = 3; c.energy = 3; c.turn = 3; c.block = 6;
    c.enemies[0].hp = 34;               // Pendulum Sentry, untouched
    c.enemies[1].hp = 18;               // Brass Beetle: Guillotine 21 = LETHAL
    c.target = 1;
    ui.hoverCard = 0;
  } else if (n === 2) {
    run = stageRun([...L.STARTER_DECK, 'flurry', 'ratchet'], 44, 'N3A', ['N1', 'N2A', 'N3A'], ['escapement']);
    run.screen = 'map';
  } else if (n === 3) {
    run = stageRun([...L.STARTER_DECK, 'flurry', 'ratchet'], 44, 'N4B', ['N1', 'N2A', 'N3A', 'N4B'], ['escapement']);
    run.draft = { choices: ['thermal', 'zeropoint', 'ruby'], elite: false };
    run.screen = 'draft';
  } else if (n === 4) {
    run = stageRun(['thermal', 'zeropoint', 'guillotine', 'guard', 'jammed', 'strike', 'strike', 'guard', 'lash', 'anchor', 'hairline', 'flurry', 'ratchet', 'counter', 'steam'],
      32, 'N6', ['N1', 'N2A', 'N3A', 'N4B', 'N5B', 'N6'], ['escapement', 'governor']);
    L.startCombat(run, L.nodeById('N6'));
    const c = run.combat;
    c.hand = run.deck.slice(0, 5).map((x) => ({ ...x }));
    c.drawPile = run.deck.slice(5, 11).map((x) => ({ ...x }));
    c.discardPile = run.deck.slice(11, 15).map((x) => ({ ...x }));
    c.torque = 5; c.energy = 3; c.turn = 6; c.block = 0;
    c.enemies[0].hp = 56; c.enemies[0].phase = 2;
    c.target = 0;
    ui.hoverCard = 0;
  }
}
const stageParam = new URLSearchParams(location.search).get('stage');
if (stageParam) setupStage(Number(stageParam));

// ------------------------------------------------------------------- loop --
function frame(now) {
  ui.buttons = [];
  ctx.save();
  if (ui.shake > 0) {
    ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
    ui.shake *= 0.82; if (ui.shake < 0.4) ui.shake = 0;
  }
  if (run.screen === 'title') drawTitle(now);
  else if (run.screen === 'map') drawMap(now);
  else if (run.screen === 'combat') drawCombat(now);
  else if (run.screen === 'draft') drawDraft(now);
  else if (run.screen === 'treasury') drawTreasury(now);
  else if (run.screen === 'calibration') drawCalibration(now);
  else if (run.screen === 'victory') drawEnd(now, true);
  else if (run.screen === 'defeat') drawEnd(now, false);
  if (ui.overlay === 'map' && run.screen !== 'map' && run.screen !== 'title') drawMap(now, true);
  if (ui.overlay === 'deck' && run.screen !== 'title') drawDeckOverlay(now);
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

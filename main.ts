// My own two-phase Rubik's Cube solver (Kociemba's algorithm, implemented from
// scratch). Dev version — plain JS; the entry main.ts will be this same code.
// Tables (BASIC, CORNER/EDGE_FACELET, CORNER/EDGE_COLOR) were derived by me from
// 3D cube geometry in derive-tables.mjs and verified against the kit's oracle.
const tables = {"BASIC":[{"cp":[3,0,1,2,4,5,6,7],"co":[0,0,0,0,0,0,0,0],"ep":[3,0,1,2,4,5,6,7,8,9,10,11],"eo":[0,0,0,0,0,0,0,0,0,0,0,0]},{"cp":[4,1,2,0,7,5,6,3],"co":[2,0,0,1,1,0,0,2],"ep":[8,1,2,3,11,5,6,7,4,9,10,0],"eo":[0,0,0,0,0,0,0,0,0,0,0,0]},{"cp":[1,5,2,3,0,4,6,7],"co":[1,2,0,0,2,1,0,0],"ep":[0,9,2,3,4,8,6,7,1,5,10,11],"eo":[0,1,0,0,0,1,0,0,1,1,0,0]},{"cp":[0,1,2,3,5,6,7,4],"co":[0,0,0,0,0,0,0,0],"ep":[0,1,2,3,5,6,7,4,8,9,10,11],"eo":[0,0,0,0,0,0,0,0,0,0,0,0]},{"cp":[0,2,6,3,4,1,5,7],"co":[0,1,2,0,0,2,1,0],"ep":[0,1,10,3,4,5,9,7,8,2,6,11],"eo":[0,0,0,0,0,0,0,0,0,0,0,0]},{"cp":[0,1,3,7,4,5,2,6],"co":[0,0,1,2,0,0,2,1],"ep":[0,1,2,11,4,5,6,10,8,9,3,7],"eo":[0,0,0,1,0,0,0,1,0,0,1,1]}],"CORNER_FACELET":[[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]],"EDGE_FACELET":[[5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14]],"CORNER_COLOR":["URF","UFL","ULB","UBR","DFR","DLF","DBL","DRB"],"EDGE_COLOR":["UR","UF","UL","UB","DR","DF","DL","DB","FR","FL","BL","BR"]};
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { BASIC, CORNER_FACELET, EDGE_FACELET, CORNER_COLOR, EDGE_COLOR } = tables;
const FACES = 'URFDLB';

// ---------- cubie state ----------
// cp/co: 8 corners; ep/eo: 12 edges. Move transform convention (gather):
//   newCp[to] = cp[m.cp[to]], newCo[to] = (co[m.cp[to]] + m.co[to]) % 3
function identity() {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}
// compose move A then B (both in gather convention): (A*B).cp[to] = A.cp[B.cp[to]]
function compose(A, B) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let to = 0; to < 8; to++) { cp[to] = A.cp[B.cp[to]]; co[to] = (A.co[B.cp[to]] + B.co[to]) % 3; }
  for (let to = 0; to < 12; to++) { ep[to] = A.ep[B.ep[to]]; eo[to] = (A.eo[B.ep[to]] + B.eo[to]) % 2; }
  return { cp, co, ep, eo };
}
// the 18 moves: face*3 + power (0 quarter, 1 half, 2 counter-quarter)
const MV = [];
for (let f = 0; f < 6; f++) {
  const b = BASIC[f];
  MV.push(b);
  MV.push(compose(b, b));
  MV.push(compose(compose(b, b), b));
}
function applyMove(s, m, out) {
  const M = MV[m];
  for (let to = 0; to < 8; to++) { out.cp[to] = s.cp[M.cp[to]]; out.co[to] = (s.co[M.cp[to]] + M.co[to]) % 3; }
  for (let to = 0; to < 12; to++) { out.ep[to] = s.ep[M.ep[to]]; out.eo[to] = (s.eo[M.ep[to]] + M.eo[to]) % 2; }
  return out;
}
const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ---------- facelet string -> cubie state (Kociemba facelet order) ----------
function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = identity();
  for (let i = 0; i < 8; i++) {
    const letters = CORNER_FACELET[i].map((fi) => s[fi]);
    const ud = letters.findIndex((ch) => ch === 'U' || ch === 'D');
    if (ud < 0) return null;
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === letters[ud] && cc[1] === letters[(ud + 1) % 3] && cc[2] === letters[(ud + 2) % 3]);
    if (j < 0) return null;
    c.cp[i] = j; c.co[i] = ud;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0) return null;
    c.ep[i] = j; c.eo[i] = o;
  }
  return c;
}
function isSolved(s) {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}
function cornerParity(s) {
  let v = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (s.cp[j] > s.cp[i]) v++;
  return v % 2;
}
/** The inverse cube: applying it after the cube (or before) returns to solved. */
function inverse(s) {
  const t = identity();
  for (let i = 0; i < 8; i++) { t.cp[s.cp[i]] = i; t.co[s.cp[i]] = (3 - s.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { t.ep[s.ep[i]] = i; t.eo[s.ep[i]] = s.eo[i]; }
  return t;
}
/** Invert a move list: reverse order, invert each move (quarter <-> counter, half stays). */
function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    out.push((m % 3 === 1) ? m : m + (m % 3 === 0 ? 2 : -2));
  }
  return out;
}

// ---------- coordinates ----------
// twist: base-3 of co[0..6]; flip: base-2 of eo[0..10]
function twistGet(s) { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + s.co[i]; return v; }
function twistSet(s, v) { let sum = 0; for (let i = 6; i >= 0; i--) { s.co[i] = v % 3; sum += s.co[i]; v = (v / 3) | 0; } s.co[7] = (3 - (sum % 3)) % 3; }
function flipGet(s) { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + s.eo[i]; return v; }
function flipSet(s, v) { let sum = 0; for (let i = 10; i >= 0; i--) { s.eo[i] = v % 2; sum += s.eo[i]; v = (v / 2) | 0; } s.eo[11] = (2 - (sum % 2)) % 2; }
// generic permutation index: subset values [lo..hi] of array p (length n).
// index = combination * k! + Lehmer code, combination = sum C(q_i, i) over the
// subset's positions q_1<...<q_k (1-based i).
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800];
const CNK = [];
for (let n = 0; n <= 12; n++) { CNK.push([]); for (let k = 0; k <= 12; k++) CNK[n].push(n < k ? 0 : k === 0 || k === n ? 1 : CNK[n - 1][k - 1] + CNK[n - 1][k]); }
function permGet(p, lo, hi) {
  const k = hi - lo + 1;
  let comb = 0, x = 0;
  const order = [];
  for (let j = 0; j < p.length; j++) {
    if (p[j] >= lo && p[j] <= hi) { comb += CNK[j][x + 1]; order.push(p[j] - lo); x++; }
  }
  let leh = 0;
  for (let i = 0; i < k; i++) {
    let c = 0;
    for (let j = i + 1; j < k; j++) if (order[j] < order[i]) c++;
    leh += c * FACT[k - 1 - i];
  }
  return comb * FACT[k] + leh;
}
function permSet(p, lo, hi, index) {
  const k = hi - lo + 1, n = p.length;
  const b = index % FACT[k];
  let a = (index / FACT[k]) | 0;
  const pos = [];
  for (let i = k; i >= 1; i--) {
    let q = n - 1;
    while (CNK[q][i] > a) q--;
    pos.push(q); a -= CNK[q][i];
  }
  pos.reverse();
  const avail = Array.from({ length: k }, (_, i) => i);
  const order = [];
  let bb = b;
  for (let i = 0; i < k; i++) {
    const f = FACT[k - 1 - i];
    const c = (bb / f) | 0; bb %= f;
    order.push(avail.splice(c, 1)[0]);
  }
  const used = new Array(n).fill(false);
  for (let i = 0; i < k; i++) { p[pos[i]] = lo + order[i]; used[pos[i]] = true; }
  const rest = [];
  for (let v = 0; v < n; v++) if (v < lo || v > hi) rest.push(v);
  let ri = 0;
  for (let j = 0; j < n; j++) if (!used[j]) p[j] = rest[ri++];
}
const frtobrGet = (s) => permGet(s.ep, 8, 11);
const frtobrSet = (s, v) => permSet(s.ep, 8, 11, v);
const urftodlfGet = (s) => permGet(s.cp, 0, 5);
const urftodlfSet = (s, v) => permSet(s.cp, 0, 5, v);
const urtodfGet = (s) => permGet(s.ep, 0, 5);
const urtodfSet = (s, v) => permSet(s.ep, 0, 5, v);
// in phase 2 the four slice edges sit at positions 8..11: combination index 494
const SLICE_PHASE2 = 494;

// ---------- move tables (built once, deterministically) ----------
const N_TWIST = 2187, N_FLIP = 2048, N_FRTOBR = 11880, N_URFTODLF = 20160, N_URTODF = 20160;
function buildMoveTable(get, set, size) {
  const table = new Int32Array(size * 18);
  const s = identity();
  const t = identity();
  for (let i = 0; i < size; i++) {
    // fresh identity state, then set this coordinate (other parts stay solved)
    const s2 = identity();
    set(s2, i);
    for (let m = 0; m < 18; m++) {
      applyMove(s2, m, t);
      table[i * 18 + m] = get(t);
    }
  }
  return table;
}
function buildPrune(size, goal, moves, next) {
  const t = new Uint8Array(size).fill(255);
  const q = new Int32Array(size);
  let qh = 0, qt = 0;
  t[goal] = 0; q[qt++] = goal;
  while (qh < qt) {
    const i = q[qh++];
    const d = t[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (t[j] === 255) { t[j] = d; q[qt++] = j; }
    }
  }
  return t;
}
const T = {};
function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable(twistGet, twistSet, N_TWIST);
  T.flip = buildMoveTable(flipGet, flipSet, N_FLIP);
  T.frtobr = buildMoveTable(frtobrGet, frtobrSet, N_FRTOBR);
  T.urftodlf = buildMoveTable(urftodlfGet, urftodlfSet, N_URFTODLF);
  T.urtodf = buildMoveTable(urtodfGet, urtodfSet, N_URTODF);
  const ALL18 = Array.from({ length: 18 }, (_, m) => m);
  // phase-1 pruning: (twist|flip) x slice(495); goal slice = 494 (slice edges at 8..11)
  T.sliceTwist = buildPrune(N_TWIST * 495, SLICE_PHASE2, ALL18, (i, m) => {
    const twist = (i / 495) | 0, slice = i % 495;
    return T.twist[twist * 18 + m] * 495 + ((T.frtobr[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = buildPrune(N_FLIP * 495, SLICE_PHASE2, ALL18, (i, m) => {
    const flip = (i / 495) | 0, slice = i % 495;
    return T.flip[flip * 18 + m] * 495 + ((T.frtobr[slice * 24 * 18 + m] / 24) | 0);
  });
  const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
  // phase-2 pruning: (perm24) x parity; goal all zero
  T.p2corner = buildPrune(N_URFTODLF * 24 * 2, 0, MOVES2, (i, m) => {
    const parity = i % 2, perm = ((i / 2) | 0) % 24, c = ((i / 2 / 24) | 0);
    const np = T.frtobr[(SLICE_PHASE2 * 24 + perm) * 18 + m] % 24;
    return (T.urftodlf[c * 18 + m] * 24 + np) * 2 + (parity ^ ((m % 3 === 1) ? 0 : 1));
  });
  T.p2edge = buildPrune(N_URTODF * 24 * 2, 0, MOVES2, (i, m) => {
    const parity = i % 2, perm = ((i / 2) | 0) % 24, c = ((i / 2 / 24) | 0);
    const np = T.frtobr[(SLICE_PHASE2 * 24 + perm) * 18 + m] % 24;
    return (T.urtodf[c * 18 + m] * 24 + np) * 2 + (parity ^ ((m % 3 === 1) ? 0 : 1));
  });
  T.ready = true;
}

// ---------- search ----------
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN2 = new Uint8Array(18);
for (const m of MOVES2) IN2[m] = 1;
// moves allowed after a move of face `last` (6 = none): no face twice running,
// opposite faces only in the order U D, R L, F B.
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++)
    if (last === 6 || (face !== last && face !== last - 3))
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return out;
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3)));

const dist1 = (flip, twist, slice) => Math.max(T.sliceFlip[flip * 495 + slice], T.sliceTwist[twist * 495 + slice]);
const dist2 = (urtodf, urftodlf, perm, parity) =>
  Math.max(T.p2edge[(urtodf * 24 + perm) * 2 + parity], T.p2corner[(urftodlf * 24 + perm) * 2 + parity]);

let spent = 0, nodeBudget = 0, stop = false, best = null, bestLen = 23;
let startCube = null;
const stats = { firstLen: null, firstNodes: 0, firstD1: 0 };
const path = new Int8Array(32);
// candidate buffers: one per search depth, 18 candidates max, 6 int32 slots each
// [heuristic, move, coordA, coordB, coordC, coordD]. Sorted by (heuristic, move)
// with an insertion sort — no allocation in the hot loop.
const CAND = Array.from({ length: 32 }, () => new Int32Array(18 * 6));
function sortCand(buf, n) {
  for (let i = 1; i < n; i++) {
    const o = i * 6;
    const d0 = buf[o], m0 = buf[o + 1], a0 = buf[o + 2], b0 = buf[o + 3], c0 = buf[o + 4], e0 = buf[o + 5];
    const k0 = (d0 << 5) | m0;
    let j = i - 1;
    while (j >= 0 && ((buf[j * 6] << 5) | buf[j * 6 + 1]) > k0) {
      const s = j * 6, t = (j + 1) * 6;
      buf[t] = buf[s]; buf[t + 1] = buf[s + 1]; buf[t + 2] = buf[s + 2];
      buf[t + 3] = buf[s + 3]; buf[t + 4] = buf[s + 4]; buf[t + 5] = buf[s + 5];
      j--;
    }
    const t = (j + 1) * 6;
    buf[t] = d0; buf[t + 1] = m0; buf[t + 2] = a0; buf[t + 3] = b0; buf[t + 4] = c0; buf[t + 5] = e0;
  }
}

function phase2(depth, togo, urtodf, urftodlf, perm, parity, last) {
  if (stop) return false;
  if (++spent > nodeBudget) { stop = true; return false; }
  if (togo === 0) return urtodf === 0 && urftodlf === 0 && perm === 0 && parity === 0;
  // candidates ordered by resulting distance (ascending), then move number
  const buf = CAND[depth];
  let n = 0;
  for (const m of NEXT2[last]) {
    const nu = T.urtodf[urtodf * 18 + m];
    const nc = T.urftodlf[urftodlf * 18 + m];
    const np = T.frtobr[(SLICE_PHASE2 * 24 + perm) * 18 + m] % 24;
    const npa = parity ^ ((m % 3 === 1) ? 0 : 1);
    const d = dist2(nu, nc, np, npa);
    if (d <= togo - 1) { const o = n * 6; buf[o] = d; buf[o + 1] = m; buf[o + 2] = nu; buf[o + 3] = nc; buf[o + 4] = np; buf[o + 5] = npa; n++; }
  }
  sortCand(buf, n);
  for (let k = 0; k < n; k++) {
    const o = k * 6;
    path[depth] = buf[o + 1];
    if (phase2(depth + 1, togo - 1, buf[o + 2], buf[o + 3], buf[o + 4], buf[o + 5], (buf[o + 1] / 3) | 0)) return true;
    if (stop) return false;
  }
  return false;
}

function startPhase2(d1) {
  // replay the phase-1 path on the start cube to get the phase-2 coordinates
  let a = { cp: startCube.cp.slice(), co: startCube.co.slice(), ep: startCube.ep.slice(), eo: startCube.eo.slice() };
  let b = identity();
  for (let i = 0; i < d1; i++) { applyMove(a, path[i], b); const t = a; a = b; b = t; }
  const urftodlf = urftodlfGet(a);
  const urtodf = urtodfGet(a);
  const perm = frtobrGet(a) % 24;
  const parity = cornerParity(a);
  const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
  const d2min = dist2(urtodf, urftodlf, perm, parity);
  for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
    if (phase2(d1, d2, urtodf, urftodlf, perm, parity, last)) {
      const wasFirst = best === null;
      best = Array.from(path.subarray(0, d1 + d2));
      bestLen = d1 + d2;
      if (wasFirst) { stats.firstLen = bestLen; stats.firstNodes = spent; stats.firstD1 = d1; }
      return;
    }
    if (stop) return;
  }
}

function phase1(depth, togo, flip, twist, slice, last) {
  if (stop) return;
  if (++spent > nodeBudget) { stop = true; return; }
  if (togo === 0) {
    if (flip === 0 && twist === 0 && slice === SLICE_PHASE2 && (depth === 0 || !IN2[path[depth - 1]])) startPhase2(depth);
    return;
  }
  if (dist1(flip, twist, slice) > togo) return;
  const buf = CAND[depth];
  let n = 0;
  for (const m of NEXT1[last]) {
    const nf = T.flip[flip * 18 + m];
    const nt = T.twist[twist * 18 + m];
    const ns = (T.frtobr[slice * 24 * 18 + m] / 24) | 0;
    const d = Math.max(T.sliceFlip[nf * 495 + ns], T.sliceTwist[nt * 495 + ns]);
    if (d <= togo - 1) { const o = n * 6; buf[o] = d; buf[o + 1] = m; buf[o + 2] = nf; buf[o + 3] = nt; buf[o + 4] = ns; n++; }
  }
  sortCand(buf, n);
  for (let k = 0; k < n; k++) {
    const o = k * 6;
    path[depth] = buf[o + 1];
    phase1(depth + 1, togo - 1, buf[o + 2], buf[o + 3], buf[o + 4], (buf[o + 1] / 3) | 0);
    if (stop) return;
  }
}

/** Solve one cube. budget = max search nodes (deterministic). incumbent = known
 *  solution length to beat (search only looks for shorter). Returns {moves, nodes}. */
function solve(cube, budget, incumbentLen = 23) {
  initTables();
  spent = 0; stop = false; nodeBudget = budget;
  best = null; bestLen = incumbentLen;
  stats.firstLen = null; stats.firstNodes = 0; stats.firstD1 = 0;
  startCube = cube;
  const flip0 = flipGet(cube), twist0 = twistGet(cube), slice0 = (frtobrGet(cube) / 24) | 0;
  const d0 = dist1(flip0, twist0, slice0);
  for (let d1 = Math.max(d0, 0); d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: spent, stats: { ...stats } };
}


// ---------- driver ----------
// Node budget per direction (deterministic: no clock, no randomness). Total per
// cube: 1.5M forward + 1.5M inverse; the shorter solution wins.
const BUDGET = 1500000;
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  let moves = null;
  try {
    const cube = fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube) {
      const fwd = solve(cube, BUDGET);
      if (fwd.moves) moves = fwd.moves;
      const inv = solve(inverse(cube), BUDGET);
      if (inv.moves) {
        const back = invertMoves(inv.moves);
        if (!moves || back.length < moves.length) moves = back;
      }
    }
  } catch (e) {
    moves = null;
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}

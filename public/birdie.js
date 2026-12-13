/* Birdie – tre på stribe. Spilmotor uden afhængigheder (browser: window.Birdie, Node: module.exports).
   Brættet er 8×8. Brikker har en farve 0–5 (6 = pokal, der skal ned i bunden) og evt. en special:
   'row' (rydder rækken), 'col' (rydder kolonnen), 'bomb' (3×3) eller 'color' (fjerner én farve).
   Alt er deterministisk ud fra et frø, så dagens bane er ens for alle. Tilstanden er ren JSON,
   så den kan gemmes midt i et spil. Hvert træk giver en række "frames" (billeder), som siden animerer. */
(function(root){
  'use strict';
  const W = 8, H = 8, N = W * H, COLORS = 6, CUP = 6, GOOSE = 8;
  const PTS = 60;                                   // point pr. ryddet brik (× kædeniveau)

  /* ---------- tilfældighed (serialiserbar) ---------- */
  function hashString(s){ let h = 1779033703 ^ s.length; for(let i = 0; i < s.length; i++){ h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return (h >>> 0) || 1; }
  function rnd(st){ let a = st.rnd | 0; a = (a + 0x6D2B79F5) | 0; st.rnd = a; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const rint = (st, n) => Math.floor(rnd(st) * n);

  const R = i => Math.floor(i / W), C = i => i % W, I = (r, c) => r * W + c;
  const inside = (r, c) => r >= 0 && r < H && c >= 0 && c < W;
  const clone = x => JSON.parse(JSON.stringify(x));

  /* ---------- opsætning ----------
     def: {moves, colors (4–6), layout: 8 strenge med '.' (intet felt), '#' (felt), 's'/'S' (sand 1/2),
           'b'/'B' (busk 1/2), 'n'/'N' (brik i golfnet 1/2), 'm' (mos), 'r' (regnbyge), 'k'/'K' (skattekiste 1/2),
           'i'/'I'/'J' (brik frosset i is 1/2/3), '>'/'<' (transportbånd), 'g' (gås), portals: [[fra kolonne, til kolonne]],
           goals: [{type:'score', n} | {type:'collect', c, n} | {type:'sand'} | {type:'bush'} | {type:'cup', n} |
           {type:'net'} | {type:'moss'} | {type:'make', s:'drive'|'bomb'|'color', n} | {type:'combo', n} |
           {type:'rain', n, t, max} | {type:'chest'} | {type:'ice'} | {type:'goose', n, max} | {type:'chain', k, n}],
           stars: [1★, 2★, 3★] (point)}
     Skattekiste: lukket felt, der åbnes af rækker ved siden af (eller specials) og giver en bombe eller drive.
     Is: brikken er frosset fast og hverken falder eller indgår i rækker, før isen er hakket væk fra siden.
     Gås: kan ikke matches, går et skridt efter hvert træk og jages væk af en række lige ved siden af.
     Kædemål: et træk, hvis kædereaktion når mindst k bølger (3 = Birdie, 4 = Eagle).
     Transportbånd flytter brikkerne et felt efter hvert træk. Huller (portals) sender brikker, der falder ud i
     bunden af én kolonne, op i toppen af en anden.
     Golfnet: brikken kan ikke byttes; indgår den i en række eller rammes af en special, ryger et lag net.
     Mos: ligger under brikkerne og forsvinder, når brikken oven på ryddes. Ryddes der intet mos to træk i træk, vokser det til et nabofelt. Regnbyge: brik med en nedtælling, der falder for hvert træk; når en byge
       når 0, er banen tabt. Den fjernes ved at rydde brikken. */
  function create(def, seed){
    const st = {
      def: clone(def), rnd: typeof seed === 'number' ? (seed >>> 0) || 1 : hashString(String(seed)),
      mask: new Array(N).fill(false), sand: new Array(N).fill(0), bush: new Array(N).fill(0), grid: new Array(N).fill(null),
      moves: def.moves, score: 0, nextId: 1, collected: new Array(COLORS).fill(0), cups: 0, cupsSpawned: 0,
      bushTotal: 0, sandTotal: 0, done: false, won: false, movesUsed: 0,
      moss: new Array(N).fill(0), mossCleared: 0, netTotal: 0, made: {drive: 0, bomb: 0, color: 0}, combos: 0, rainCleared: 0, rainSpawned: 0,
      chest: new Array(N).fill(0), chestTotal: 0, chestsOpened: 0, ice: new Array(N).fill(0), iceTotal: 0, belt: new Array(N).fill(0),
      geeseSpawned: 0, geese: 0, chainCount: {},
    };
    const marks = {net: {}, rain: []};
    const layout = def.layout || Array(H).fill('########');
    for(let r = 0; r < H; r++) for(let c = 0; c < W; c++){
      const ch = (layout[r] || '########')[c] || '#', i = I(r, c);
      if(ch === '.') continue;
      st.mask[i] = true;
      if(ch === 's') st.sand[i] = 1; else if(ch === 'S') st.sand[i] = 2;
      else if(ch === 'b') st.bush[i] = 1; else if(ch === 'B') st.bush[i] = 2;
      else if(ch === 'n') marks.net[i] = 1; else if(ch === 'N') marks.net[i] = 2;
      else if(ch === 'm') st.moss[i] = 1;
      else if(ch === 'r') marks.rain.push(i);
      else if(ch === 'k') st.chest[i] = 1; else if(ch === 'K') st.chest[i] = 2;
      else if(ch === 'i') st.ice[i] = 1; else if(ch === 'I') st.ice[i] = 2; else if(ch === 'J') st.ice[i] = 3;
      else if(ch === '>') st.belt[i] = 1; else if(ch === '<') st.belt[i] = -1;
      else if(ch === 'g') (marks.goose = marks.goose || []).push(i);
    }
    st.chestTotal = st.chest.reduce((a, b) => a + b, 0);
    st.iceTotal = st.ice.reduce((a, b) => a + b, 0);
    st.sandTotal = st.sand.reduce((a, b) => a + b, 0);
    st.bushTotal = st.bush.reduce((a, b) => a + b, 0);
    fillStart(st, marks);
    st.netTotal = st.grid.reduce((a, p) => a + (p && p.n || 0), 0);
    return st;
  }
  // Spil gemt med en ældre udgave mangler de nyere felter – de tilføjes, så spillet kan fortsætte
  function upgrade(st){
    if(!st || !st.grid) return st;
    if(!st.moss) st.moss = new Array(N).fill(0);
    if(st.mossCleared == null) st.mossCleared = 0;
    if(st.netTotal == null) st.netTotal = 0;
    if(!st.made) st.made = {drive: 0, bomb: 0, color: 0};
    if(st.combos == null) st.combos = 0;
    if(st.rainCleared == null) st.rainCleared = 0;
    if(st.rainSpawned == null) st.rainSpawned = 0;
    for(const k of ['chest', 'ice', 'belt']) if(!st[k]) st[k] = new Array(N).fill(0);
    for(const k of ['chestTotal', 'chestsOpened', 'iceTotal', 'geeseSpawned', 'geese']) if(st[k] == null) st[k] = 0;
    if(!st.chainCount) st.chainCount = {};
    return st;
  }
  // Spillbart felt: ikke busk, lukket kiste eller is (en frossen brik ligger stille og tæller ikke i rækker)
  const playable = (st, i) => st.mask[i] && !st.bush[i] && !(st.chest && st.chest[i]) && !(st.ice && st.ice[i]);
  const gooseGoal = st => (st.def.goals || []).find(g => g.type === 'goose');
  const geeseOnBoard = st => st.grid.filter(p => p && p.c === GOOSE).length;
  const portalFrom = st => new Set((st.def.portals || []).map(p => p[0]));
  const nColors = st => Math.min(COLORS, Math.max(3, st.def.colors || COLORS));
  const newPiece = (st, c, s) => ({id: st.nextId++, c, s: s || null});
  const cupGoal = st => (st.def.goals || []).find(g => g.type === 'cup');
  const rainGoal = st => (st.def.goals || []).find(g => g.type === 'rain');
  const rainOnBoard = st => st.grid.filter(p => p && p.t > 0).length;
  const locked = p => !!(p && p.n > 0);

  function fillStart(st, marks){
    marks = marks || {net: {}, rain: []};
    for(let tries = 0; tries < 200; tries++){
      for(let i = 0; i < N; i++){
        if(!playable(st, i)){ st.grid[i] = null; continue; }
        let c, guard = 0;
        do{ c = rint(st, nColors(st)); guard++; }
        while(guard < 30 && ((C(i) >= 2 && sameC(st, i - 1, c) && sameC(st, i - 2, c)) || (R(i) >= 2 && sameC(st, i - W, c) && sameC(st, i - 2 * W, c))));
        st.grid[i] = newPiece(st, c);
      }
      // pokaler starter i toppen
      const cg = cupGoal(st);
      if(cg){ const start = Math.min(cg.max || 2, cg.n); for(let k = 0; k < start; k++) placeCupTop(st); }
      // brikker frosset i is
      for(let i = 0; i < N; i++) if(st.mask[i] && st.ice[i] && !st.bush[i]) st.grid[i] = newPiece(st, rint(st, nColors(st)));
      // gæs
      const gg = gooseGoal(st);
      st.geeseSpawned = 0;
      if(gg){
        const spots = (marks.goose || []).slice();
        if(!spots.length){ const cand = []; for(let i = 0; i < N; i++) if(R(i) >= 2 && R(i) <= 5 && playable(st, i) && st.grid[i] && st.grid[i].c < COLORS) cand.push(i); for(let k = 0; k < Math.min(gg.max || 2, gg.n) && cand.length; k++) spots.push(cand.splice(rint(st, cand.length), 1)[0]); }
        spots.slice(0, gg.n).forEach(i => { st.grid[i] = newPiece(st, GOOSE); st.geeseSpawned++; });
      }
      // golfnet og regnbyger lægges på brikkerne fra layoutet
      for(const i in marks.net){ const p = st.grid[i]; if(p && p.c < COLORS) p.n = marks.net[i]; }
      st.rainSpawned = 0;
      const rg = rainGoal(st);
      if(rg){
        const spots = marks.rain.length ? marks.rain.slice() : [];
        if(!spots.length){ const cand = []; for(let i = 0; i < N; i++) if(R(i) <= 3 && st.grid[i] && st.grid[i].c < COLORS && !st.grid[i].n) cand.push(i); for(let k = 0; k < Math.min(rg.max || 2, rg.n) && cand.length; k++) spots.push(cand.splice(rint(st, cand.length), 1)[0]); }
        spots.slice(0, rg.n).forEach(i => { const p = st.grid[i]; if(p && p.c < COLORS){ p.t = rg.t || 8; st.rainSpawned++; } });
      }
      if(findMove(st)) return;
    }
  }
  function sameC(st, i, c){ const p = st.grid[i]; return p && p.c === c && p.c < COLORS && playable(st, i); }
  function placeCupTop(st){
    // Pokaler starter i anden eller tredje spillbare række, så de ikke skal hele brættet ned
    const cols = [];
    for(let c = 1; c < W - 1; c++){ let seen = 0; for(let r = 0; r < H; r++){ const i = I(r, c); if(!playable(st, i)) continue; seen++; if(seen >= 2 && st.grid[i] && st.grid[i].c < COLORS){ cols.push(i); if(seen >= 3) break; } } }
    if(!cols.length) return false;
    const i = cols[rint(st, cols.length)];
    st.grid[i] = newPiece(st, CUP); st.cupsSpawned++;
    return true;
  }

  /* ---------- matches ---------- */
  function runs(st){
    const out = [];
    for(const dir of ['h', 'v']){
      for(let a = 0; a < (dir === 'h' ? H : W); a++){
        let start = 0;
        for(let k = 1; k <= (dir === 'h' ? W : H); k++){
          const at = j => dir === 'h' ? I(a, j) : I(j, a);
          const cell = i => playable(st, i) ? st.grid[i] : null;
          const cur = k < (dir === 'h' ? W : H) ? cell(at(k)) : null, first = cell(at(start));
          if(cur && first && cur.c === first.c && cur.c < COLORS) continue;
          if(first && first.c < COLORS && k - start >= 3){ const cells = []; for(let j = start; j < k; j++) cells.push(at(j)); out.push({dir, cells}); }
          start = k;
        }
      }
    }
    return out;
  }
  // Grupper sammenhængende løb; hver gruppe kan give en special
  function groups(st){
    const rs = runs(st);
    const parent = rs.map((_, k) => k), find = k => parent[k] === k ? k : (parent[k] = find(parent[k]));
    const owner = new Map();
    rs.forEach((r, k) => r.cells.forEach(i => { if(owner.has(i)) parent[find(k)] = find(owner.get(i)); else owner.set(i, k); }));
    const g = new Map();
    rs.forEach((r, k) => { const root = find(k); if(!g.has(root)) g.set(root, {runs: [], cells: new Set()}); const x = g.get(root); x.runs.push(r); r.cells.forEach(i => x.cells.add(i)); });
    return [...g.values()];
  }
  function specialFor(grp){
    const maxLen = Math.max(...grp.runs.map(r => r.cells.length));
    const dirs = new Set(grp.runs.map(r => r.dir));
    if(maxLen >= 5) return 'color';
    if(dirs.size === 2) return 'bomb';
    if(maxLen === 4) return grp.runs.find(r => r.cells.length === 4).dir === 'h' ? 'row' : 'col';
    return null;
  }
  function specialSpot(grp, kind, prefer){
    for(const p of prefer || []) if(grp.cells.has(p)) return p;
    if(kind === 'bomb'){ const h = grp.runs.filter(r => r.dir === 'h'), v = grp.runs.filter(r => r.dir === 'v'); for(const a of h) for(const b of v) for(const i of a.cells) if(b.cells.includes(i)) return i; }
    const longest = grp.runs.reduce((a, b) => b.cells.length > a.cells.length ? b : a);
    return longest.cells[Math.floor(longest.cells.length / 2)];
  }

  /* ---------- effekter ---------- */
  function area(st, kind, i, colorOf){
    const out = [];
    if(kind === 'row') for(let c = 0; c < W; c++) out.push(I(R(i), c));
    else if(kind === 'col') for(let r = 0; r < H; r++) out.push(I(r, C(i)));
    else if(kind === 'bomb' || kind === 'bomb2'){ const rad = kind === 'bomb2' ? 2 : 1; for(let dr = -rad; dr <= rad; dr++) for(let dc = -rad; dc <= rad; dc++) if(inside(R(i) + dr, C(i) + dc)) out.push(I(R(i) + dr, C(i) + dc)); }
    else if(kind === 'color'){ const c = colorOf != null ? colorOf : commonColor(st); for(let k = 0; k < N; k++) if(st.grid[k] && st.grid[k].c === c) out.push(k); out.push(i); }
    else if(kind === 'all'){ for(let k = 0; k < N; k++) out.push(k); }
    return out.filter(k => st.mask[k]);
  }
  function commonColor(st){ const n = new Array(COLORS).fill(0); st.grid.forEach(p => { if(p && p.c < COLORS) n[p.c]++; }); let best = 0; n.forEach((v, c) => { if(v > n[best]) best = c; }); return best; }

  // Rydder felterne (og alle specials, de rammer, i kæde). Returnerer info til animationen.
  function blast(st, start, cascade, keep){
    const queue = [...start], seen = new Set(), popped = [], beams = [], bushHit = new Set(), netHit = [], chestHit = new Set(), iceHit = new Set(), gooseHit = new Set();
    keep = keep || new Set();
    while(queue.length){
      const i = queue.shift();
      if(seen.has(i) || !st.mask[i]) continue;
      seen.add(i);
      if(st.bush[i]){ bushHit.add(i); continue; }
      if(st.chest[i]){ chestHit.add(i); continue; }
      if(st.ice[i]){ iceHit.add(i); continue; }
      const p = st.grid[i];
      if(!p || keep.has(i)) continue;
      if(p.c === CUP) continue;                                    // pokaler kan ikke sprænges
      if(p.c === GOOSE){ gooseHit.add(i); continue; }              // en special jager gåsen væk
      // Brik i golfnet: et lag net ryger, brikken bliver liggende (og udløser ikke sin special endnu)
      if(p.n > 0){ p.n--; st.score += 80; netHit.push(p.id); continue; }
      if(p.s){
        const fx = area(st, p.s, i);
        beams.push({type: p.s, i, c: p.s === 'color' ? commonColor(st) : p.c});
        p.s = null;
        fx.forEach(k => queue.push(k));
      }
      popped.push(p.id);
      st.score += PTS * cascade;
      if(p.c < COLORS) st.collected[p.c]++;
      if(st.sand[i] > 0){ st.sand[i]--; if(st.def.sandPts) st.score += st.def.sandPts; }   // sand giver point på dagens bane (fra SANDPTS_FROM)
      if(st.moss[i] > 0){ st.moss[i] = 0; st.mossCleared++; st.mossHit = true; st.score += 80; }
      if(p.t > 0){ st.rainCleared++; st.score += 300; }
      st.grid[i] = null;
      for(const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]){
        const r = R(i) + dr, c = C(i) + dc; if(!inside(r, c)) continue; const j = I(r, c);
        if(st.bush[j]) bushHit.add(j);
        else if(st.chest[j]) chestHit.add(j);
        else if(st.ice[j]) iceHit.add(j);
        else if(st.grid[j] && st.grid[j].c === GOOSE) gooseHit.add(j);
      }
    }
    bushHit.forEach(i => { if(st.bush[i] > 0){ st.bush[i]--; st.score += 100; } });
    const opened = [];
    // Kisten åbnes, når sidste lås er væk: den giver en bombe eller drive i feltet
    chestHit.forEach(i => { if(st.chest[i] > 0){ st.chest[i]--; st.score += 150; if(!st.chest[i]){ st.chestsOpened++; st.score += 500; const sp = ['bomb', 'row', 'col'][rint(st, 3)]; const np = newPiece(st, rint(st, nColors(st)), sp); st.grid[i] = np; opened.push(np.id); } } });
    iceHit.forEach(i => { if(st.ice[i] > 0){ st.ice[i]--; st.score += 100; } });
    gooseHit.forEach(i => { const p = st.grid[i]; if(p && p.c === GOOSE){ popped.push(p.id); st.grid[i] = null; st.geese++; st.score += 500; } });
    return {popped, beams, netHit, opened};
  }

  /* ---------- tyngdekraft, pokaler og påfyldning ---------- */
  function gravity(st){
    const spawned = [];
    const cg = cupGoal(st), gg = gooseGoal(st);
    const colCells = c => { const cells = []; for(let r = H - 1; r >= 0; r--){ const i = I(r, c); if(playable(st, i)) cells.push(i); } return cells; };
    const compact = c => { const cells = colCells(c); const pieces = cells.map(i => st.grid[i]).filter(Boolean); cells.forEach((i, k) => { st.grid[i] = pieces[k] || null; }); return {cells, n: pieces.length}; };
    for(let c = 0; c < W; c++) compact(c);
    // Huller: det, der mangler i toppen af kolonne b, kommer op fra bunden af kolonne a
    for(const [a, b] of st.def.portals || []){
      const B = compact(b), need = B.cells.length - B.n; if(need <= 0) continue;
      const A = compact(a), take = Math.min(need, A.n);
      for(let k = 0; k < take; k++){ st.grid[B.cells[B.n + k]] = st.grid[A.cells[k]]; st.grid[A.cells[k]] = null; }
      compact(a);
    }
    for(let c = 0; c < W; c++){
      const cells = colCells(c);
      for(let k = 0; k < cells.length; k++){
        if(st.grid[cells[k]]) continue;
        let piece;
        if(cg && c > 0 && c < W - 1 && st.cupsSpawned < cg.n && cupsOnBoard(st) < (cg.max || 2) && rnd(st) < 0.35){ piece = newPiece(st, CUP); st.cupsSpawned++; }
        else if(gg && !st.done && st.geeseSpawned < gg.n && geeseOnBoard(st) < (gg.max || 2) && rnd(st) < 0.15){ piece = newPiece(st, GOOSE); st.geeseSpawned++; }
        else{
          piece = newPiece(st, rint(st, nColors(st)));
          const rg = rainGoal(st);
          if(rg && !st.done && st.rainSpawned < rg.n && rainOnBoard(st) < (rg.max || 2) && rnd(st) < 0.12){ piece.t = rg.t || 8; st.rainSpawned++; }
        }
        st.grid[cells[k]] = piece; spawned.push(piece.id);
      }
    }
    return spawned;
  }
  const cupsOnBoard = st => st.grid.filter(p => p && p.c === CUP).length;
  // En pokal på det nederste felt i sin kolonne er i hul
  function collectCups(st){
    const got = [], via = portalFrom(st);
    for(let c = 0; c < W; c++){
      if(via.has(c)) continue;                     // pokalen skal gennem hullet, ikke i hul her
      for(let r = H - 1; r >= 0; r--){ const i = I(r, c); if(!playable(st, i)) continue; const p = st.grid[i]; if(p && p.c === CUP){ got.push(p.id); st.grid[i] = null; st.cups++; st.score += 1000; } break; }
    }
    return got;
  }

  /* ---------- træk ---------- */
  const adjacent = (a, b) => (Math.abs(R(a) - R(b)) + Math.abs(C(a) - C(b))) === 1;
  function snapshot(st, extra){
    return Object.assign({grid: st.grid.map(p => p ? Object.assign({id: p.id, c: p.c, s: p.s}, p.n ? {n: p.n} : null, p.t ? {t: p.t} : null) : null), sand: st.sand.slice(), bush: st.bush.slice(), moss: st.moss.slice(), chest: st.chest.slice(), ice: st.ice.slice(), score: st.score, moves: st.moves}, extra || {});
  }
  // Kædereaktioner efter et træk. prefer = felter, hvor nye specials helst lægges (de to byttede)
  function cascadeLoop(st, frames, prefer, cascade){
    for(let guard = 0; guard < 60; guard++){
      const gs = groups(st);
      if(!gs.length){
        const cups = collectCups(st);
        if(cups.length){ frames.push(snapshot(st, {popped: cups, cups: true})); frames.push(snapshot(st, {spawned: gravity(st)})); continue; }
        break;
      }
      const clear = new Set(), make = [];
      gs.forEach(g => {
        const kind = specialFor(g);
        g.cells.forEach(i => clear.add(i));
        if(kind){ const at = specialSpot(g, kind, prefer); const p = st.grid[at]; make.push({at, kind, c: p.c}); }
      });
      const keep = new Set(make.map(m => m.at));
      // Det felt, hvor en ny special skal opstå, ryddes ikke – men specials i det udløses først
      make.forEach(m => { const p = st.grid[m.at]; if(p && p.s){ keep.delete(m.at); } });
      const info = blast(st, [...clear], cascade, keep);
      const created = [];
      make.forEach(m => {
        st.made[m.kind === 'row' || m.kind === 'col' ? 'drive' : m.kind]++;
        const p = st.grid[m.at];
        if(p){ p.s = m.kind; if(m.kind === 'color') p.c = COLORS + 1; created.push(p.id); st.score += 120 * cascade; }
        else { const np = newPiece(st, m.kind === 'color' ? COLORS + 1 : m.c, m.kind); st.grid[m.at] = np; created.push(np.id); }
      });
      frames.push(snapshot(st, {popped: info.popped, beams: info.beams, netHit: info.netHit, created: created.concat(info.opened || []), cascade}));
      frames.push(snapshot(st, {spawned: gravity(st)}));
      prefer = null; cascade++;
    }
    return cascade;
  }
  // Farvebrikker (c = 7) matcher ikke og kan ikke blive til andet end deres effekt
  const isColorBomb = p => p && p.s === 'color';

  function trySwap(st, a, b){
    upgrade(st);
    if(st.done || !adjacent(a, b) || !playable(st, a) || !playable(st, b)) return {ok: false};
    const pa = st.grid[a], pb = st.grid[b];
    if(!pa || !pb) return {ok: false};
    if(locked(pa) || locked(pb)) return {ok: false, locked: locked(pa) ? a : b};
    const frames = [];
    st.mossHit = false;
    st.grid[a] = pb; st.grid[b] = pa;
    frames.push(snapshot(st, {swap: [a, b]}));
    const sa = pb, sb = pa;            // sa ligger nu på a, sb på b
    let cascade = 1, special = null;
    // Kombinationer af specials og farvebrikker
    if(isColorBomb(sa) || isColorBomb(sb) || (sa.s && sb.s)) special = comboFx(st, a, b, sa, sb);
    if(special){
      st.moves--; st.movesUsed++;
      if(special.name !== 'Hole in one') st.combos++;      // to specials byttet sammen
      const info = blast(st, special.cells, 1);
      info.beams.unshift(...special.beams);
      frames.push(snapshot(st, {popped: info.popped, beams: info.beams, netHit: info.netHit, combo: special.name, cascade: 1}));
      frames.push(snapshot(st, {spawned: gravity(st)}));
      cascade = cascadeLoop(st, frames, null, 2);
    }else{
      if(!groups(st).length){ st.grid[a] = pa; st.grid[b] = pb; frames.push(snapshot(st, {swapBack: [a, b]})); return {ok: false, frames}; }
      st.moves--; st.movesUsed++;
      cascade = cascadeLoop(st, frames, [a, b], 1);
    }
    // Kædemål: hvor mange bølger nåede trækket?
    const reached = cascade - 1;
    (st.def.goals || []).forEach(g => { if(g.type === 'chain' && reached >= g.k) st.chainCount[g.k] = (st.chainCount[g.k] || 0) + 1; });
    if(reached >= 3) st.lastChain = reached;
    finishTurn(st, frames);
    return {ok: true, frames, cascade: reached};
  }
  function comboFx(st, a, b, sa, sb){
    const ca = isColorBomb(sa), cb = isColorBomb(sb);
    if(ca && cb){ sa.s = null; sb.s = null; return {name: 'Hole in one ×2', cells: area(st, 'all', a), beams: [{type: 'all', i: a}]}; }
    if(ca || cb){
      const bomb = ca ? a : b, other = ca ? sb : sa, otherAt = ca ? b : a;
      if(other.c === CUP || other.c === GOOSE) return null;
      st.grid[bomb].s = null;                     // farvebrikken bruges op – den må ikke udløse sig selv igen
      if(other.s){
        // Alle brikker i den anden briks farve bliver til dens special og udløses
        const color = other.c, kind = other.s === 'bomb' ? 'bomb' : null;
        const cells = [bomb, otherAt];
        st.grid.forEach((p, k) => { if(p && p.c === color && k !== otherAt){ p.s = kind || (rnd(st) < 0.5 ? 'row' : 'col'); cells.push(k); } });
        return {name: 'Superkombi', cells, beams: [{type: 'color', i: bomb, c: color}]};
      }
      const cells = area(st, 'color', bomb, other.c);
      return {name: 'Hole in one', cells, beams: [{type: 'color', i: bomb, c: other.c}]};
    }
    // To specials
    const kinds = [sa.s, sb.s].sort().join('+');
    sa.s = null; sb.s = null;
    if(kinds === 'bomb+bomb') return {name: 'Dobbeltbombe', cells: area(st, 'bomb2', b), beams: [{type: 'bomb2', i: b}]};
    if(kinds.includes('bomb')){ const cells = []; for(let d = -1; d <= 1; d++){ if(inside(R(b) + d, 0)) cells.push(...area(st, 'row', I(R(b) + d, 0))); if(inside(0, C(b) + d)) cells.push(...area(st, 'col', I(0, C(b) + d))); }
      return {name: 'Kæmpekryds', cells, beams: [-1, 0, 1].flatMap(d => [{type: 'row', i: I(Math.min(H - 1, Math.max(0, R(b) + d)), 0)}, {type: 'col', i: I(0, Math.min(W - 1, Math.max(0, C(b) + d)))}])}; }
    return {name: 'Kryds', cells: [...area(st, 'row', b), ...area(st, 'col', b)], beams: [{type: 'row', i: b}, {type: 'col', i: b}]};
  }

  /* ---------- tur slut: mål, blanding, bonus ---------- */
  function goalStatus(st){
    upgrade(st);
    return (st.def.goals || []).map(g => {
      if(g.type === 'score') return {g, have: st.score, need: g.n, done: st.score >= g.n};
      if(g.type === 'collect') return {g, have: Math.min(g.n, st.collected[g.c]), need: g.n, done: st.collected[g.c] >= g.n};
      if(g.type === 'sand'){ const left = st.sand.reduce((a, b) => a + b, 0); return {g, have: st.sandTotal - left, need: st.sandTotal, done: left === 0}; }
      if(g.type === 'bush'){ const left = st.bush.reduce((a, b) => a + b, 0); return {g, have: st.bushTotal - left, need: st.bushTotal, done: left === 0}; }
      if(g.type === 'cup') return {g, have: Math.min(g.n, st.cups), need: g.n, done: st.cups >= g.n};
      if(g.type === 'net'){ const left = st.grid.reduce((a, p) => a + (p && p.n || 0), 0); return {g, have: st.netTotal - left, need: st.netTotal, done: left === 0}; }
      if(g.type === 'moss'){ const left = st.moss.reduce((a, b) => a + b, 0); return {g, have: st.mossCleared, need: st.mossCleared + left, done: left === 0}; }
      if(g.type === 'make'){ const k = st.made[g.s] || 0; return {g, have: Math.min(g.n, k), need: g.n, done: k >= g.n}; }
      if(g.type === 'combo') return {g, have: Math.min(g.n, st.combos), need: g.n, done: st.combos >= g.n};
      if(g.type === 'rain') return {g, have: Math.min(g.n, st.rainCleared), need: g.n, done: st.rainCleared >= g.n};
      if(g.type === 'chest'){ const left = st.chest.reduce((a, b) => a + b, 0); return {g, have: st.chestTotal - left, need: st.chestTotal, done: left === 0}; }
      if(g.type === 'ice'){ const left = st.ice.reduce((a, b) => a + b, 0); return {g, have: st.iceTotal - left, need: st.iceTotal, done: left === 0}; }
      if(g.type === 'goose') return {g, have: Math.min(g.n, st.geese), need: g.n, done: st.geese >= g.n};
      if(g.type === 'chain'){ const k = st.chainCount[g.k] || 0; return {g, have: Math.min(g.n, k), need: g.n, done: k >= g.n}; }
      return {g, have: 0, need: 0, done: true};
    });
  }
  const goalsDone = st => goalStatus(st).every(x => x.done);
  // Pointbaner spilles færdig (alle træk); baner med andre mål slutter, når målet er nået,
  // og de resterende træk bliver til Birdie-bonus
  const scoreOnly = st => (st.def.goals || []).every(g => g.type === 'score');
  // Efter hvert træk: regnbygerne tæller ned, og mosset vokser, hvis der ikke blev ryddet noget af det
  function afterMove(st, frames){
    st.grid.forEach(p => { if(p && p.t > 0) p.t--; });
    // Mosset vokser, når der er gået to træk i træk uden at rydde noget af det
    st.mossIdle = st.mossHit ? 0 : (st.mossIdle || 0) + 1;
    if(st.mossIdle >= 2 && st.moss.some(Boolean)){
      st.mossIdle = 0;
      const cand = [];
      for(let i = 0; i < N; i++){
        if(!st.moss[i]) continue;
        for(const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]){ const r = R(i) + dr, c = C(i) + dc; if(!inside(r, c)) continue; const j = I(r, c); if(playable(st, j) && !st.moss[j] && !st.sand[j]) cand.push(j); }
      }
      if(cand.length){ const j = cand[rint(st, cand.length)]; st.moss[j] = 1; frames.push(snapshot(st, {spread: j})); }
    }
    // Transportbånd: brikkerne på hvert bånd rykker et felt (rundt i ring), og nye rækker ryddes gratis
    if(st.belt.some(Boolean)){
      for(let r = 0; r < H; r++){
        let c = 0;
        while(c < W){
          const d = st.belt[I(r, c)];
          if(!d || !playable(st, I(r, c))){ c++; continue; }
          const seg = []; while(c < W && st.belt[I(r, c)] === d && playable(st, I(r, c))){ seg.push(I(r, c)); c++; }
          if(seg.length < 2) continue;
          const ps = seg.map(i => st.grid[i]);
          seg.forEach((i, k) => { st.grid[i] = ps[(k - d + seg.length) % seg.length]; });
        }
      }
      frames.push(snapshot(st, {belt: true}));
      cascadeLoop(st, frames, null, 2);
    }
    // Gæs: hver gås går et skridt til et nabofelt (uden at lave en række)
    for(let i = 0; i < N; i++){
      const p = st.grid[i]; if(!p || p.c !== GOOSE || p.moved === st.movesUsed) continue;
      const cand = [];
      for(const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]){
        const r = R(i) + dr, c = C(i) + dc; if(!inside(r, c)) continue; const j = I(r, c);
        const q = st.grid[j]; if(!playable(st, j) || !q || q.c >= COLORS || q.n || q.s) continue;
        st.grid[i] = q; st.grid[j] = p; const bad = lineAt(st, i); st.grid[i] = p; st.grid[j] = q;
        if(!bad) cand.push(j);
      }
      p.moved = st.movesUsed;
      if(cand.length){ const j = cand[rint(st, cand.length)]; st.grid[i] = st.grid[j]; st.grid[j] = p; }
    }
    if(st.grid.some(p => p && p.c === GOOSE)) frames.push(snapshot(st, {geese: true}));
  }
  function finishTurn(st, frames){
    afterMove(st, frames);
    if(goalsDone(st) && !st.def.endless && !scoreOnly(st)){ st.won = true; st.bonusMoves = st.moves; st.scoreBeforeBonus = st.score; bonus(st, frames); st.done = true; return; }
    // En regnbyge, der når 0, slutter banen
    const out = st.grid.findIndex(p => p && p.t !== undefined && p.t <= 0);
    if(out >= 0){ st.done = true; st.won = false; st.failed = 'rain'; frames.push(snapshot(st, {rainOut: out})); return; }
    if(st.moves <= 0){
      // Pointbaner (og dagens bane fra FINALE_FROM) er overstået, når trækkene er brugt: specials på brættet udløses
      if(scoreOnly(st) && (!st.def.endless || st.def.finale)){
        st.scoreBeforeBonus = st.score;
        st.specialsFired = fireSpecials(st, frames);
        if(st.specialsFired) frames.push(snapshot(st, {final: true}));
      }
      st.done = true; st.won = !!st.def.endless || goalsDone(st); if(st.def.endless) st.won = true; return;
    }
    if(!findMove(st)){ shuffle(st); frames.push(snapshot(st, {shuffled: true})); }
  }
  // Når opgaven er overstået, udløses alle specials på brættet én ad gangen – den mest værdifulde først
  // (hole in one, så bombe, så drive). Nye specials fra kædereaktionerne kommer med i samme omgang.
  const RANK = {color: 3, bomb: 2, row: 1, col: 1};
  function fireSpecials(st, frames){
    let n = 0;
    for(let guard = 0; guard < 40; guard++){
      let best = -1, br = 0;
      for(let i = 0; i < N; i++){ const p = st.grid[i]; if(p && p.s && (RANK[p.s] || 0) > br){ br = RANK[p.s]; best = i; } }
      if(best < 0) break;
      frames.push(snapshot(st, {bonusMark: st.grid[best].id, special: true}));
      const info = blast(st, [best], 1);
      frames.push(snapshot(st, {popped: info.popped, beams: info.beams, bonus: true}));
      frames.push(snapshot(st, {spawned: gravity(st)}));
      cascadeLoop(st, frames, null, 2);
      n++;
    }
    return n;
  }
  // Birdie-bonus: først udløses specials på brættet, så bliver resterende træk til drives, der fyrer af
  function bonus(st, frames){
    st.specialsFired = fireSpecials(st, frames);
    // Alle sparede træk bliver til drives (ingen øvre grænse)
    while(st.moves > 0){
      const cand = []; st.grid.forEach((p, i) => { if(p && p.c < COLORS && !p.s) cand.push(i); });
      if(!cand.length) break;
      const i = cand[rint(st, cand.length)];
      st.grid[i].s = rnd(st) < 0.5 ? 'row' : 'col';
      st.moves--;
      frames.push(snapshot(st, {bonusMark: st.grid[i].id}));
      const info = blast(st, [i], 1);
      frames.push(snapshot(st, {popped: info.popped, beams: info.beams, bonus: true}));
      frames.push(snapshot(st, {spawned: gravity(st)}));
      cascadeLoop(st, frames, null, 2);
    }
    st.specialsFired += fireSpecials(st, frames);
    // Nødudgang: er der ingen almindelige brikker at gøre til drives, tælles resten ned (500 point hver)
    while(st.moves > 0){ st.moves--; st.score += 500; frames.push(snapshot(st, {tick: true})); }
    st.moves = 0;
    frames.push(snapshot(st, {final: true}));
  }
  function stars(st){ const s = st.def.stars || [0, 0, 0]; return !st.won ? 0 : st.score >= s[2] ? 3 : st.score >= s[1] ? 2 : 1; }

  /* ---------- gyldige træk, hint og blanding ---------- */
  function wouldMatch(st, a, b){
    const g = st.grid, pa = g[a], pb = g[b];
    if(!pa || !pb) return false;
    if(isColorBomb(pa) || isColorBomb(pb)) return (pa.c !== CUP && pb.c !== CUP && pa.c !== GOOSE && pb.c !== GOOSE);
    if(pa.s && pb.s) return true;
    g[a] = pb; g[b] = pa;
    const hit = lineAt(st, a) || lineAt(st, b);
    g[a] = pa; g[b] = pb;
    return hit;
  }
  function lineAt(st, i){
    const p = st.grid[i]; if(!p || p.c >= COLORS) return false;
    const c = p.c, r = R(i), cc = C(i);
    let h = 1, v = 1;
    for(let k = cc - 1; k >= 0 && sameC(st, I(r, k), c); k--) h++;
    for(let k = cc + 1; k < W && sameC(st, I(r, k), c); k++) h++;
    for(let k = r - 1; k >= 0 && sameC(st, I(k, cc), c); k--) v++;
    for(let k = r + 1; k < H && sameC(st, I(k, cc), c); k++) v++;
    return h >= 3 || v >= 3;
  }
  function allMoves(st){
    const out = [];
    for(let i = 0; i < N; i++){
      if(!playable(st, i)) continue;
      for(const j of [i + 1, i + W]){
        if(j >= N || (j === i + 1 && C(j) === 0) || !playable(st, j)) continue;
        if(locked(st.grid[i]) || locked(st.grid[j])) continue;
        if(wouldMatch(st, i, j)) out.push([i, j]);
      }
    }
    return out;
  }
  function findMove(st){ const m = allMoves(st); return m.length ? m[0] : null; }
  function shuffle(st){
    for(let t = 0; t < 100; t++){
      const cells = [], pieces = [];
      st.grid.forEach((p, i) => { if(p && p.c < COLORS && !p.s && !p.n){ cells.push(i); pieces.push(p); } });
      for(let k = pieces.length - 1; k > 0; k--){ const j = rint(st, k + 1); [pieces[k], pieces[j]] = [pieces[j], pieces[k]]; }
      cells.forEach((i, k) => { st.grid[i] = pieces[k]; });
      if(!groups(st).length && findMove(st)) return;
    }
    // Sidste udvej: nye farver
    st.grid.forEach((p, i) => { if(p && p.c < COLORS && !p.s && !p.n) p.c = rint(st, nColors(st)); });
    if(groups(st).length || !findMove(st)) shuffle(st);
  }


  /* ---------- baner ----------
     De 45 første er håndlavede og kalibreret med computerspilleren (antal træk og stjerner).
     Fra bane 46 laves de af generatoren, der blander 1–3 forskellige opgaver med stigende sværhedsgrad.
     Bane 60, 80, …, 160 er håndlavede introbaner for de seks nyeste udfordringer. */
  const LEVELS = [
    {"navn":"Første tee","moves":15,"colors":5,"goals":[{"type":"score","n":15500}],"stars":[15500,34600,46100]},
    {"navn":"Find boldene","moves":13,"colors":5,"goals":[{"type":"collect","c":0,"n":18}],"stars":[14600,21500,25100]},
    {"navn":"Den runde green","moves":15,"colors":5,"layout":["..####..",".######.","########","########","########","########",".######.","..####.."],"goals":[{"type":"score","n":14000}],"stars":[14000,30100,33800]},
    {"navn":"Bunkeren","moves":18,"colors":5,"layout":["########","########","##ssss##","##ssss##","##ssss##","##ssss##","########","########"],"goals":[{"type":"sand"}],"stars":[17900,26800,34400]},
    {"navn":"Flag og tees","moves":13,"colors":5,"layout":["######..","######..","########","########","########","########","..######","..######"],"goals":[{"type":"collect","c":1,"n":20},{"type":"collect","c":2,"n":20}],"stars":[8200,16300,20800]},
    {"navn":"Buskadset","moves":12,"colors":5,"layout":["########","########","########","##bbbb##","########","########","########","########"],"goals":[{"type":"bush"}],"stars":[10300,11700,15800]},
    {"navn":"Pokalen","moves":31,"colors":5,"goals":[{"type":"cup","n":1,"max":1}],"stars":[34600,46000,60300]},
    {"navn":"Dyb bunker","moves":24,"colors":5,"layout":["########","#ssssss#","#sSSSSs#","#sS##Ss#","#sS##Ss#","#sSSSSs#","#ssssss#","########"],"goals":[{"type":"sand"}],"stars":[26300,52700,60400]},
    {"navn":"Dogleg","moves":18,"colors":6,"layout":["#####...","#####...","#####...","########","########","...#####","...#####","...#####"],"goals":[{"type":"score","n":8500}],"stars":[8500,11400,14100]},
    {"navn":"Hul 10","moves":14,"colors":5,"layout":["########","#b####b#","########","##ssss##","##ssss##","########","#b####b#","########"],"goals":[{"type":"sand"},{"type":"bush"}],"stars":[8800,23700,38300]},
    {"navn":"Timeglasset","moves":18,"colors":5,"layout":["########",".######.","..####..","...##...","...##...","..####..",".######.","########"],"goals":[{"type":"score","n":10500}],"stars":[10500,13000,17900]},
    {"navn":"To pokaler","moves":12,"colors":5,"layout":["########","########","########","###..###","###..###","###..###","###..###","###..###"],"goals":[{"type":"cup","n":2,"max":2}],"stars":[8500,12700,16300]},
    {"navn":"Øgreenen","moves":31,"colors":5,"layout":[".######.","########","###..###","##....##","##....##","###..###","########",".######."],"goals":[{"type":"collect","c":3,"n":25},{"type":"collect","c":4,"n":25}],"stars":[12500,18500,23000]},
    {"navn":"Hækken","moves":13,"colors":5,"layout":["########","########","bbbbbbbb","########","########","bbbbbbbb","########","########"],"goals":[{"type":"bush"}],"stars":[11500,17600,29300]},
    {"navn":"Strandbunker","moves":16,"colors":5,"layout":["########","ssssssss","########","########","########","########","ssssssss","########"],"goals":[{"type":"sand"}],"stars":[19100,41800,52300]},
    {"navn":"Krydset","moves":20,"colors":6,"layout":["...##...","...##...","...##...","########","########","...##...","...##...","...##..."],"goals":[{"type":"score","n":6500}],"stars":[6500,7900,9400]},
    {"navn":"Pokal i buskene","moves":36,"colors":5,"layout":["########","########","########","b##bb##b","########","########","########","########"],"goals":[{"type":"cup","n":2,"max":1},{"type":"bush"}],"stars":[37500,64600,83000]},
    {"navn":"Dobbeltsand","moves":31,"colors":6,"layout":["########","#sSSSSs#","#ssssss#","########","########","#ssssss#","#sSSSSs#","########"],"goals":[{"type":"sand"}],"stars":[15200,28600,35300]},
    {"navn":"Skoven","moves":20,"colors":6,"layout":["#b####b#","##B##B##","########","B######B","B######B","########","##B##B##","#b####b#"],"goals":[{"type":"bush"}],"stars":[14600,16800,24300]},
    {"navn":"Hul 20","moves":24,"colors":6,"layout":["########","#ssbbss#","#ssbbss#","########","########","#ssbbss#","#ssbbss#","########"],"goals":[{"type":"sand"},{"type":"bush"}],"stars":[17400,22900,28900]},
    {"navn":"Tragten","moves":26,"colors":5,"layout":["########","########",".######.",".######.","..####..","..####..","...##...","...##..."],"goals":[{"type":"cup","n":3,"max":3}],"stars":[18100,24100,30700]},
    {"navn":"Søjlerne","moves":35,"colors":6,"layout":["#.#..#.#","########","########","########","########","########","########","#.#..#.#"],"goals":[{"type":"collect","c":0,"n":30},{"type":"collect","c":3,"n":30}],"stars":[20900,31000,32900]},
    {"navn":"Sandslottet","moves":40,"colors":6,"layout":["########","sss##sss","sss##sss","########","########","sss##sss","sss##sss","########"],"goals":[{"type":"sand"}],"stars":[21700,35200,42600]},
    {"navn":"Labyrinten","moves":28,"colors":6,"layout":["########","#BBBBBB#","########","#B####B#","#B####B#","########","#BBBBBB#","########"],"goals":[{"type":"bush"}],"stars":[18200,26200,31000]},
    {"navn":"Pokaljagt","moves":36,"colors":6,"layout":[".######.","########","########","##bbbb##","########","########","########",".######."],"goals":[{"type":"cup","n":2,"max":2},{"type":"bush"}],"stars":[27500,35500,39600]},
    {"navn":"Diamanten","moves":23,"colors":6,"layout":["...##...","..####..",".#SSSS#.","##SSSS##","##SSSS##",".#SSSS#.","..####..","...##..."],"goals":[{"type":"sand"}],"stars":[9400,11800,13500]},
    {"navn":"Alt på én gang","moves":42,"colors":6,"layout":["########","#sbssbs#","########","#S####S#","#S####S#","########","#sbssbs#","########"],"goals":[{"type":"sand"},{"type":"bush"},{"type":"cup","n":1,"max":1}],"stars":[26200,39300,43700]},
    {"navn":"Hjertet","moves":28,"colors":6,"layout":[".##..##.","########","########","########",".######.","..####..","...##...","...##..."],"goals":[{"type":"collect","c":0,"n":22},{"type":"collect","c":1,"n":22},{"type":"collect","c":2,"n":22},{"type":"collect","c":3,"n":22},{"type":"collect","c":4,"n":22},{"type":"collect","c":5,"n":22}],"stars":[16900,20400,23800]},
    {"navn":"Muren","moves":36,"colors":6,"layout":["########","########","BBBBBBBB","SSSSSSSS","SSSSSSSS","BBBBBBBB","########","########"],"goals":[{"type":"sand"},{"type":"bush"}],"stars":[28500,37500,46300]},
    {"navn":"Mesterskabet","moves":41,"colors":6,"layout":["#s####s#","sbSssSbs","#s####s#","##sBBs##","##sBBs##","#s####s#","sbSssSbs","#s####s#"],"goals":[{"type":"sand"},{"type":"bush"},{"type":"cup","n":1,"max":1}],"stars":[34200,39900,49300]},
    // 31–45: de nye udfordringer (golfnet, mos, specialmål, regnbyger) introduceres én ad gangen og blandes så
    {"navn":"Golfnettet","moves":23,"colors":5,"layout":["########","########","##nnnn##","##nnnn##","########","########","########","########"],"goals":[{"type":"net"}],"stars":[23200,41000,44900]},
    {"navn":"Mos på greenen","moves":16,"colors":5,"layout":["########","########","#m####m#","##mmmm##","##mmmm##","#m####m#","########","########"],"goals":[{"type":"moss"}],"stars":[13000,40100,54400]},
    {"navn":"Bombemageren","moves":20,"colors":5,"goals":[{"type":"make","s":"bomb","n":3}],"stars":[19900,37600,55700]},
    {"navn":"Regnvejr","moves":19,"colors":5,"goals":[{"type":"rain","n":4,"t":10,"max":2}],"stars":[22700,32300,44200]},
    {"navn":"Drivebanen","moves":30,"colors":6,"layout":["#####...","#####...","#####...","########","########","...#####","...#####","...#####"],"goals":[{"type":"make","s":"drive","n":4}],"stars":[15800,18800,21400]},
    {"navn":"Dobbeltnet","moves":35,"colors":5,"layout":["########","#nNNNNn#","########","########","########","########","#nNNNNn#","########"],"goals":[{"type":"net"}],"stars":[50700,69300,86400]},
    {"navn":"Mos i bunkeren","moves":24,"colors":6,"layout":["########","#ssssss#","#ssssss#","########","#mm##mm#","########","########","########"],"goals":[{"type":"sand"},{"type":"moss"}],"stars":[18200,25700,32200]},
    {"navn":"Krydsfeltet","moves":30,"colors":5,"layout":[".######.","########","########","########","########","########","########",".######."],"goals":[{"type":"combo","n":1},{"type":"make","s":"drive","n":2}],"stars":[33700,44100,58900]},
    {"navn":"Skybrud","moves":37,"colors":6,"goals":[{"type":"rain","n":5,"t":10,"max":2},{"type":"collect","c":2,"n":18}],"stars":[22300,29500,37700]},
    {"navn":"Hole in one-jagten","moves":36,"colors":5,"goals":[{"type":"make","s":"color","n":2}],"stars":[49500,62700,79400]},
    {"navn":"Net i buskene","moves":48,"colors":6,"layout":["########","#b####b#","##nnnn##","##nnnn##","##nnnn##","##nnnn##","#b####b#","########"],"goals":[{"type":"net"},{"type":"bush"}],"stars":[33100,40700,49200]},
    {"navn":"Mos og pokaler","moves":29,"colors":5,"layout":["########","########","#m####m#","########","########","#m####m#","########","########"],"goals":[{"type":"moss"},{"type":"cup","n":2,"max":2}],"stars":[21500,48200,63600]},
    {"navn":"Byger over nettet","moves":48,"colors":6,"layout":["########","########","########","nn####nn","nn####nn","########","########","########"],"goals":[{"type":"rain","n":4,"t":9,"max":2},{"type":"net"}],"stars":[37800,47100,54100]},
    {"navn":"Specialisten","moves":54,"colors":6,"goals":[{"type":"make","s":"bomb","n":2},{"type":"make","s":"drive","n":3},{"type":"combo","n":1}],"stars":[39500,51300,56600]},
    {"navn":"Stormen","moves":52,"colors":6,"layout":["########","###r####","########","##nnnn##","##nnnn##","###mm###","########","########"],"goals":[{"type":"net"},{"type":"moss"},{"type":"rain","n":2,"t":15,"max":1}],"stars":[36800,43400,53200]}
  ];
  // Seks nye udfordringer introduceres langsomt – én for hver 20. bane – med hver sin håndlavede introbane.
  // Fra introbanen kan typen også dukke op i de blandede baner (UNLOCK).
  const INTRO = {
    60: {"navn":"Skattekisterne","moves":14,"colors":6,"layout":["########","#K####K#","########","##KkkK##","##KkkK##","########","#K####K#","########"],"goals":[{"type":"chest"}],"stars":[19900,24800,30100]},
    80: {"navn":"Kædereaktionen","moves":38,"colors":6,"goals":[{"type":"chain","k":4,"n":2}],"stars":[27500,30100,33500]},
    100: {"navn":"Frost på greenen","moves":29,"colors":6,"layout":["########","########","#iIIIIi#","#IJJJJI#","#iIIIIi#","########","########","########"],"goals":[{"type":"ice"}],"stars":[16500,22400,25900]},
    120: {"navn":"Gåsejagten","moves":16,"colors":6,"goals":[{"type":"goose","n":8,"max":2}],"stars":[11200,16800,22900]},
    140: {"navn":"Transportbåndet","moves":21,"colors":6,"layout":["########","########",">>>>>>>>","########","########","<<<<<<<<","########","########"],"goals":[{"type":"collect","c":1,"n":35},{"type":"collect","c":4,"n":35}],"stars":[29200,34400,44400]},
    160: {"navn":"Hullet i fairwayen","moves":35,"colors":6,"layout":["########","########","########","########","########","########","########","..######"],"portals":[[2,5]],"goals":[{"type":"cup","n":2,"max":2}],"stars":[26700,42500,53300]}
  };
  const UNLOCK = {chest: 60, chain: 80, ice: 100, goose: 120, belt: 140, portal: 160};
  const TEMPLATES = L => [
    null,
    ['..####..', '.######.', '########', '########', '########', '########', '.######.', '..####..'],
    ['########', '.######.', '..####..', '########', '########', '..####..', '.######.', '########'],
    ['#.####.#', '########', '########', '###..###', '###..###', '########', '########', '#.####.#'],
    ['...##...', '..####..', '.######.', '########', '########', '.######.', '..####..', '...##...'],
    ['########', '########', '##.##.##', '########', '########', '##.##.##', '########', '########'],
    ['#####...', '#####...', '#####...', '########', '########', '...#####', '...#####', '...#####'],   // dogleg
    ['.######.', '########', '###..###', '##....##', '##....##', '###..###', '########', '.######.'],   // øgreen
    ['########', '########', '.######.', '.######.', '..####..', '..####..', '..####..', '..####..'],   // tragt
    ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...', '...##...'],   // hjerte
    ['######..', '######..', '########', '########', '########', '########', '..######', '..######'],   // flag
  ];
  function genLevel(n){
    for(let v = 0; v < 6; v++){ const def = genVariant(n, v); if(def) return def; }
    const def = genVariant(n, 0, true);
    return Object.assign(def, {moves: def.moves + 15, goals: def.goals.map(g => g.type === 'rain' ? Object.assign({}, g, {t: g.t + 8}) : g), stars: [1000, 15000, 30000]});   // nødløsning: rigeligt med træk
  }
  function genVariant(n, v, force){
    const st = {rnd: hashString('birdie-gen-' + n + (v ? '-' + v : ''))};
    const d = Math.min(1, (n - 30) / 70);                       // 0 → 1 over bane 31–100
    const tpl = TEMPLATES()[rint(st, 11)] || Array(H).fill('########');
    const lay = tpl.map(r => r.split(''));
    // 1–3 forskellige opgaver; flere, jo længere man er nået
    const POOL = ['sand', 'bush', 'net', 'moss', 'cup', 'collect', 'make', 'combo', 'rain'].concat(['chest', 'chain', 'ice', 'goose'].filter(k => n > UNLOCK[k]));
    const count = 1 + (rnd(st) < 0.35 + 0.4 * d ? 1 : 0) + (rnd(st) < 0.25 * d ? 1 : 0);
    const kinds = [];
    while(kinds.length < count){ const k = POOL[rint(st, POOL.length)]; if(!kinds.includes(k) && !(k === 'combo' && kinds.includes('make')) && !(k === 'make' && kinds.includes('combo'))) kinds.push(k); }
    // I de 19 baner efter en introbane kommer den nyeste type igen på hver 3. bane, så den bliver øvet;
    // derefter indgår den i den normale rotation med de andre
    const newest = Object.entries(UNLOCK).filter(([k, u]) => n > u && n < u + 20).map(([k]) => k).pop();
    const practice = newest && (n - UNLOCK[newest]) % 3 === 1 ? newest : null;
    if(practice && !['belt', 'portal'].includes(practice) && !kinds.includes(practice)) kinds[kinds.length - 1] = practice;
    // Forhindringer lægges spejlvendt, så banen ser pæn ud
    const put = (ch, count, rows) => { for(let k = 0; k < count; k++){ const r = rows[rint(st, rows.length)], c = rint(st, 4); for(const cc of [c, W - 1 - c]) if(lay[r][cc] === '#') lay[r][cc] = ch; } };
    const goals = [], BASE = {sand: 24, bush: 16, net: 18, moss: 16, cup: 22, collect: 18, make: 20, combo: 26, rain: 18, chest: 16, ice: 20, goose: 16, chain: 30};
    for(const k of kinds){
      if(k === 'sand'){ put(d > .5 && rint(st, 2) ? 'S' : 's', 5 + Math.round(5 * d), [1, 2, 3, 4, 5, 6]); goals.push({type: 'sand'}); }
      if(k === 'bush'){ put(d > .6 && rint(st, 2) ? 'B' : 'b', 3 + Math.round(3 * d), [2, 3, 4, 5]); goals.push({type: 'bush'}); }
      if(k === 'net'){ put(d > .4 && rint(st, 2) ? 'N' : 'n', 3 + Math.round(3 * d), [1, 2, 3, 4, 5]); goals.push({type: 'net'}); }
      if(k === 'moss'){ put('m', 2 + Math.round(2 * d), [2, 3, 4, 5]); goals.push({type: 'moss'}); }
      if(k === 'cup') goals.push({type: 'cup', n: 2 + Math.round(d), max: 2});
      if(k === 'collect') goals.push({type: 'collect', c: rint(st, 6), n: 20 + Math.round(10 * d)});
      if(k === 'make'){ const s = ['drive', 'bomb', 'color'][rint(st, 3)]; goals.push({type: 'make', s, n: {drive: 3 + Math.round(2 * d), bomb: 2 + Math.round(2 * d), color: 1 + Math.round(d)}[s]}); }
      if(k === 'combo') goals.push({type: 'combo', n: 1 + Math.round(d)});
      if(k === 'rain') goals.push({type: 'rain', n: 3 + Math.round(2 * d), t: 14 - Math.round(3 * d), max: 2});
      if(k === 'chest'){ put(d > .5 && rint(st, 2) ? 'K' : 'k', 3 + Math.round(2 * d), [1, 2, 3, 4, 5, 6]); goals.push({type: 'chest'}); }
      if(k === 'ice'){ put(d > .7 && rint(st, 2) ? 'J' : d > .3 && rint(st, 2) ? 'I' : 'i', 4 + Math.round(3 * d), [1, 2, 3, 4, 5]); goals.push({type: 'ice'}); }
      if(k === 'goose') goals.push({type: 'goose', n: 4 + Math.round(4 * d), max: 2});
      if(k === 'chain') goals.push({type: 'chain', k: d > .6 && rint(st, 2) ? 4 : 3, n: 2 + Math.round(d)});
    }
    // Transportbånd og huller er en del af brættet (ikke et mål) og dukker op efter deres introbane
    let portals = null;
    if(n > UNLOCK.belt && (practice === 'belt' || rnd(st) < 0.3)){
      // båndet lægges i den række (2–5), der har flest frie felter
      const rows = [2, 3, 4, 5].map(r => ({r, k: lay[r].filter(ch => ch === '#').length})).sort((x, y) => y.k - x.k);
      const r = rows[rint(st, 2)].r, dir = rint(st, 2) ? '>' : '<'; for(let c = 0; c < W; c++) if(lay[r][c] === '#') lay[r][c] = dir;
    }
    if(n > UNLOCK.portal && (practice === 'portal' || rnd(st) < 0.3)){ const a = rint(st, W); let b = rint(st, W - 1); if(b >= a) b++; portals = [[a, b]]; }
    const bases = kinds.map(k => BASE[k]).sort((a, b) => b - a);
    const base = bases[0] + 0.45 * bases.slice(1).reduce((a, b) => a + b, 0);
    let def = {navn: 'Bane ' + n, moves: Math.round(base * (1.15 - 0.25 * d)), colors: kinds.includes('make') || kinds.includes('combo') ? 5 : 6, layout: lay.map(r => r.join('')), goals};
    if(portals) def.portals = portals;
    if(force) return def;
    // Afprøv med en støjende computerspiller: vinder den ikke mindst halvdelen, gives flere træk (og regnbygerne
    // mere tid) op til 3 gange
    for(let t = 0; t < 3; t++){
      const res = [1, 2, 3, 4, 5, 6].map(k => botPlay(def, 'birdie-bane-' + n, 0.8, n * 10 + k, 0.5));
      const wins = res.filter(r => r.won).map(r => r.score).sort((a, b) => a - b);
      if(wins.length >= 3){
        const st3 = [wins[0], wins[Math.floor(wins.length / 2)], wins[wins.length - 1]].map(x => Math.round(x / 100) * 100);
        st3[1] = Math.max(st3[1], st3[0] + 1000); st3[2] = Math.max(st3[2], st3[1] + 1500);
        return Object.assign(def, {stars: st3});
      }
      def = Object.assign({}, def, {moves: def.moves + 6, goals: def.goals.map(g => g.type === 'rain' ? Object.assign({}, g, {t: g.t + 3}) : g)});
    }
    return null;
  }
  const levelCache = {};
  function level(n){
    if(n <= LEVELS.length) return Object.assign({n}, LEVELS[n - 1]);
    if(INTRO[n]) return Object.assign({n}, INTRO[n]);
    return levelCache[n] || (levelCache[n] = Object.assign({n}, genLevel(n)));
  }
  const levelSeed = n => 'birdie-bane-' + n;
  // Dagens bane: 25 træk, så mange point som muligt. Samme bræt og samme påfyldning for alle
  function todayKey(date){ try{ return (date || new Date()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Copenhagen'}); }catch(e){ return new Date().toISOString().slice(0, 10); } }
  const FINALE_FROM = '2026-12-06', OBSTACLES_FROM = '2026-12-08', SANDPTS_FROM = '2026-12-13';
  function daily(key){
    key = key || todayKey();
    const st = {rnd: hashString('birdie-dag-' + key)};
    let tpl = TEMPLATES()[rint(st, 11)] || Array(H).fill('########');
    const colors = rint(st, 3) ? 6 : 5;
    // Fra OBSTACLES_FROM får dagens bane forhindringer: sand, buske, golfnet eller mos (aldrig regnbyger,
    // som kan slutte banen). Stadig flest point vinder; at rydde forhindringerne giver ekstra point.
    if(key >= OBSTACLES_FROM){
      const ob = {rnd: hashString('birdie-dag-forhindring-' + key)};
      const lay = tpl.map(r => r.split(''));
      const put = (ch, count, rows) => { for(let k = 0; k < count; k++){ const r = rows[rint(ob, rows.length)], c = rint(ob, 4); for(const cc of [c, W - 1 - c]) if(lay[r][cc] === '#') lay[r][cc] = ch; } };
      const kinds = ['sand', 'bush', 'net', 'moss'], pick = [kinds[rint(ob, 4)]];
      if(rnd(ob) < 0.5){ const k2 = kinds[rint(ob, 4)]; if(k2 !== pick[0]) pick.push(k2); }
      pick.forEach(k => {
        if(k === 'sand') put(rint(ob, 2) ? 'S' : 's', 6, [1, 2, 3, 4, 5, 6]);
        if(k === 'bush') put('b', 3, [2, 3, 4, 5]);
        if(k === 'net') put(rint(ob, 2) ? 'N' : 'n', 4, [1, 2, 3, 4, 5]);
        if(k === 'moss') put('m', 2, [2, 3, 4, 5]);
      });
      tpl = lay.map(r => r.join(''));
    }
    // Finalen (specials udløses efter sidste træk) gælder fra FINALE_FROM, så en dag, der allerede er i gang, forbliver fair
    const def = {navn: 'Dagens bane', moves: 25, colors, layout: tpl, goals: [], endless: true, finale: key >= FINALE_FROM};
    // Sand gav ingen point før SANDPTS_FROM; fra da giver hvert lag 80 point som golfnet og mos (en dag i gang forbliver fair)
    if(key >= SANDPTS_FROM) def.sandPts = 80;
    return {def, seed: 'birdie-dag-' + key, dato: key};
  }

  /* ---------- computerspiller (til at afprøve og kalibrere baner) ---------- */
  function evalState(before, after){
    const gb = goalStatus(before), ga = goalStatus(after);
    let v = after.score - before.score;
    const WT = {cup: 3000, collect: 150, make: 2500, combo: 4000, rain: 1500, chest: 500, ice: 450, goose: 2500, chain: 3500};
    ga.forEach((x, k) => { const d = x.have - gb[k].have; if(x.g.type === 'score') return; v += d * (WT[x.g.type] || 400) * (gb[k].done ? 0.1 : 1); });
    // Mos, der vokser, og regnbyger tæt på 0 er farlige
    const moss = s => s.moss.reduce((a, b) => a + b, 0);
    v -= (moss(after) - moss(before) + (before.mossCleared - after.mossCleared)) * 300;
    if(after.failed === 'rain') v -= 1e7;
    after.grid.forEach(p => { if(p && p.t > 0 && p.t <= 3) v -= (4 - p.t) * 1500; });
    // Pokaler: belønning for at komme tættere på bunden
    if(cupGoal(after)){ const depth = g => g.reduce((a, p, i) => a + (p && p.c === CUP ? R(i) : 0), 0); v += (depth(after.grid) - depth(before.grid)) * 400; }
    return v;
  }
  // noise > 0: værdien ganges med en tilfældig faktor (1 ± noise/2) fra rand, så spillene varierer
  // Ved de nyeste udfordringer må computeren ikke kunne "se", hvilke brikker der falder ned (påfyldningen er fast
  // ud fra banen) – ellers finder den kædereaktioner, som en menneskelig spiller ikke kan forudse. Den regner da
  // med en tilfældig påfyldning. Ældre baner bruger den oprindelige vurdering, så de forbliver uændrede.
  const BLIND = new Set(['chest', 'ice', 'goose', 'chain']);
  function botMove(st, noise, rand){
    let best = null, bv = -Infinity;
    const blind = (st.def.goals || []).some(g => BLIND.has(g.type)) || (st.def.portals || []).length || (st.belt && st.belt.some(Boolean));
    const future = blind ? hashString('blind-' + st.movesUsed + '-' + Math.floor((rand ? rand() : Math.random()) * 1e9)) : 0;
    for(const [a, b] of allMoves(st)){
      const t = clone(st); if(blind) t.rnd = future; const r = trySwap(t, a, b); if(!r.ok) continue;
      const v = evalState(st, t) * (noise && rand ? 1 - noise / 2 + noise * rand() : 1);
      if(v > bv){ bv = v; best = [a, b]; }
    }
    return best;
  }
  // casual: andel af træk, hvor spilleren tager et tilfældigt gyldigt træk (en "menneskelig" spiller)
  function botPlay(def, seed, noise, rseed, casual){
    const st = create(def, seed);
    const rs = {rnd: hashString('bot-' + (rseed || 0))}, rand = () => rnd(rs);
    for(let guard = 0; guard < 200 && !st.done; guard++){
      let m;
      if(casual && rand() < casual){ const all = allMoves(st); m = all.length ? all[Math.floor(rand() * all.length)] : null; }
      else m = botMove(st, noise, rand);
      if(!m) break;
      trySwap(st, m[0], m[1]);
    }
    return {won: st.won, score: st.score, moves: st.movesUsed, stars: stars(st)};
  }

  const api = {W, H, N, COLORS, CUP, GOOSE, R, C, I, create, upgrade, trySwap, allMoves, findMove, goalStatus, goalsDone, stars, botMove, botPlay, evalState, scoreOnly, clone, hashString, LEVELS, level, levelSeed, daily, todayKey};
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.BirdieEngine = api;
})(typeof self !== 'undefined' ? self : this);

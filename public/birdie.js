/* Birdie – tre på stribe. Spilmotor uden afhængigheder (browser: window.Birdie, Node: module.exports).
   Brættet er 8×8. Brikker har en farve 0–5 (6 = pokal, der skal ned i bunden) og evt. en special:
   'row' (rydder rækken), 'col' (rydder kolonnen), 'bomb' (3×3) eller 'color' (fjerner én farve).
   Alt er deterministisk ud fra et frø, så dagens bane er ens for alle. Tilstanden er ren JSON,
   så den kan gemmes midt i et spil. Hvert træk giver en række "frames" (billeder), som siden animerer. */
(function(root){
  'use strict';
  const W = 8, H = 8, N = W * H, COLORS = 6, CUP = 6;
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
           'b'/'B' (busk 1/2), goals: [{type:'score', n} | {type:'collect', c, n} | {type:'sand'} |
           {type:'bush'} | {type:'cup', n}], stars: [1★, 2★, 3★] (point)} */
  function create(def, seed){
    const st = {
      def: clone(def), rnd: typeof seed === 'number' ? (seed >>> 0) || 1 : hashString(String(seed)),
      mask: new Array(N).fill(false), sand: new Array(N).fill(0), bush: new Array(N).fill(0), grid: new Array(N).fill(null),
      moves: def.moves, score: 0, nextId: 1, collected: new Array(COLORS).fill(0), cups: 0, cupsSpawned: 0,
      bushTotal: 0, sandTotal: 0, done: false, won: false, movesUsed: 0,
    };
    const layout = def.layout || Array(H).fill('########');
    for(let r = 0; r < H; r++) for(let c = 0; c < W; c++){
      const ch = (layout[r] || '########')[c] || '#', i = I(r, c);
      if(ch === '.') continue;
      st.mask[i] = true;
      if(ch === 's') st.sand[i] = 1; else if(ch === 'S') st.sand[i] = 2;
      else if(ch === 'b') st.bush[i] = 1; else if(ch === 'B') st.bush[i] = 2;
    }
    st.sandTotal = st.sand.reduce((a, b) => a + b, 0);
    st.bushTotal = st.bush.reduce((a, b) => a + b, 0);
    fillStart(st);
    return st;
  }
  const playable = (st, i) => st.mask[i] && !st.bush[i];
  const nColors = st => Math.min(COLORS, Math.max(3, st.def.colors || COLORS));
  const newPiece = (st, c, s) => ({id: st.nextId++, c, s: s || null});
  const cupGoal = st => (st.def.goals || []).find(g => g.type === 'cup');

  function fillStart(st){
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
      if(findMove(st)) return;
    }
  }
  function sameC(st, i, c){ const p = st.grid[i]; return p && p.c === c && p.c < COLORS; }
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
          const cur = k < (dir === 'h' ? W : H) ? st.grid[at(k)] : null, first = st.grid[at(start)];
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
    const queue = [...start], seen = new Set(), popped = [], beams = [], bushHit = new Set();
    keep = keep || new Set();
    while(queue.length){
      const i = queue.shift();
      if(seen.has(i) || !st.mask[i]) continue;
      seen.add(i);
      if(st.bush[i]){ bushHit.add(i); continue; }
      const p = st.grid[i];
      if(!p || keep.has(i)) continue;
      if(p.c === CUP) continue;                                    // pokaler kan ikke sprænges
      if(p.s){
        const fx = area(st, p.s, i);
        beams.push({type: p.s, i, c: p.s === 'color' ? commonColor(st) : p.c});
        p.s = null;
        fx.forEach(k => queue.push(k));
      }
      popped.push(p.id);
      st.score += PTS * cascade;
      if(p.c < COLORS) st.collected[p.c]++;
      if(st.sand[i] > 0) st.sand[i]--;
      st.grid[i] = null;
      for(const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]){ const r = R(i) + dr, c = C(i) + dc; if(inside(r, c) && st.bush[I(r, c)]) bushHit.add(I(r, c)); }
    }
    bushHit.forEach(i => { if(st.bush[i] > 0){ st.bush[i]--; st.score += 100; } });
    return {popped, beams};
  }

  /* ---------- tyngdekraft, pokaler og påfyldning ---------- */
  function gravity(st){
    const spawned = [];
    const cg = cupGoal(st);
    for(let c = 0; c < W; c++){
      const cells = []; for(let r = H - 1; r >= 0; r--){ const i = I(r, c); if(playable(st, i)) cells.push(i); }
      const pieces = cells.map(i => st.grid[i]).filter(Boolean);
      cells.forEach((i, k) => { st.grid[i] = pieces[k] || null; });
      for(let k = pieces.length; k < cells.length; k++){
        let piece;
        if(cg && c > 0 && c < W - 1 && st.cupsSpawned < cg.n && cupsOnBoard(st) < (cg.max || 2) && rnd(st) < 0.35){ piece = newPiece(st, CUP); st.cupsSpawned++; }
        else piece = newPiece(st, rint(st, nColors(st)));
        st.grid[cells[k]] = piece; spawned.push(piece.id);
      }
    }
    return spawned;
  }
  const cupsOnBoard = st => st.grid.filter(p => p && p.c === CUP).length;
  // En pokal på det nederste felt i sin kolonne er i hul
  function collectCups(st){
    const got = [];
    for(let c = 0; c < W; c++){
      for(let r = H - 1; r >= 0; r--){ const i = I(r, c); if(!playable(st, i)) continue; const p = st.grid[i]; if(p && p.c === CUP){ got.push(p.id); st.grid[i] = null; st.cups++; st.score += 1000; } break; }
    }
    return got;
  }

  /* ---------- træk ---------- */
  const adjacent = (a, b) => (Math.abs(R(a) - R(b)) + Math.abs(C(a) - C(b))) === 1;
  function snapshot(st, extra){
    return Object.assign({grid: st.grid.map(p => p ? {id: p.id, c: p.c, s: p.s} : null), sand: st.sand.slice(), bush: st.bush.slice(), score: st.score, moves: st.moves}, extra || {});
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
        const p = st.grid[m.at];
        if(p){ p.s = m.kind; if(m.kind === 'color') p.c = COLORS + 1; created.push(p.id); st.score += 120 * cascade; }
        else { const np = newPiece(st, m.kind === 'color' ? COLORS + 1 : m.c, m.kind); st.grid[m.at] = np; created.push(np.id); }
      });
      frames.push(snapshot(st, {popped: info.popped, beams: info.beams, created, cascade}));
      frames.push(snapshot(st, {spawned: gravity(st)}));
      prefer = null; cascade++;
    }
    return cascade;
  }
  // Farvebrikker (c = 7) matcher ikke og kan ikke blive til andet end deres effekt
  const isColorBomb = p => p && p.s === 'color';

  function trySwap(st, a, b){
    if(st.done || !adjacent(a, b) || !playable(st, a) || !playable(st, b)) return {ok: false};
    const pa = st.grid[a], pb = st.grid[b];
    if(!pa || !pb) return {ok: false};
    const frames = [];
    st.grid[a] = pb; st.grid[b] = pa;
    frames.push(snapshot(st, {swap: [a, b]}));
    const sa = pb, sb = pa;            // sa ligger nu på a, sb på b
    let cascade = 1, special = null;
    // Kombinationer af specials og farvebrikker
    if(isColorBomb(sa) || isColorBomb(sb) || (sa.s && sb.s)) special = comboFx(st, a, b, sa, sb);
    if(special){
      st.moves--; st.movesUsed++;
      const info = blast(st, special.cells, 1);
      info.beams.unshift(...special.beams);
      frames.push(snapshot(st, {popped: info.popped, beams: info.beams, combo: special.name, cascade: 1}));
      frames.push(snapshot(st, {spawned: gravity(st)}));
      cascade = cascadeLoop(st, frames, null, 2);
    }else{
      if(!groups(st).length){ st.grid[a] = pa; st.grid[b] = pb; frames.push(snapshot(st, {swapBack: [a, b]})); return {ok: false, frames}; }
      st.moves--; st.movesUsed++;
      cascade = cascadeLoop(st, frames, [a, b], 1);
    }
    finishTurn(st, frames);
    return {ok: true, frames, cascade: cascade - 1};
  }
  function comboFx(st, a, b, sa, sb){
    const ca = isColorBomb(sa), cb = isColorBomb(sb);
    if(ca && cb){ sa.s = null; sb.s = null; return {name: 'Hole in one ×2', cells: area(st, 'all', a), beams: [{type: 'all', i: a}]}; }
    if(ca || cb){
      const bomb = ca ? a : b, other = ca ? sb : sa, otherAt = ca ? b : a;
      if(other.c === CUP) return null;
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
    return (st.def.goals || []).map(g => {
      if(g.type === 'score') return {g, have: st.score, need: g.n, done: st.score >= g.n};
      if(g.type === 'collect') return {g, have: Math.min(g.n, st.collected[g.c]), need: g.n, done: st.collected[g.c] >= g.n};
      if(g.type === 'sand'){ const left = st.sand.reduce((a, b) => a + b, 0); return {g, have: st.sandTotal - left, need: st.sandTotal, done: left === 0}; }
      if(g.type === 'bush'){ const left = st.bush.reduce((a, b) => a + b, 0); return {g, have: st.bushTotal - left, need: st.bushTotal, done: left === 0}; }
      if(g.type === 'cup') return {g, have: Math.min(g.n, st.cups), need: g.n, done: st.cups >= g.n};
      return {g, have: 0, need: 0, done: true};
    });
  }
  const goalsDone = st => goalStatus(st).every(x => x.done);
  // Pointbaner spilles færdig (alle træk); baner med andre mål slutter, når målet er nået,
  // og de resterende træk bliver til Birdie-bonus
  const scoreOnly = st => (st.def.goals || []).every(g => g.type === 'score');
  function finishTurn(st, frames){
    if(goalsDone(st) && !st.def.endless && !scoreOnly(st)){ st.won = true; st.bonusMoves = st.moves; st.scoreBeforeBonus = st.score; bonus(st, frames); st.done = true; return; }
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
    const n = Math.min(st.moves, 15);
    for(let k = 0; k < n; k++){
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
    st.score += Math.max(0, st.moves) * 500; st.moves = 0;
    frames.push(snapshot(st, {final: true}));
  }
  function stars(st){ const s = st.def.stars || [0, 0, 0]; return !st.won ? 0 : st.score >= s[2] ? 3 : st.score >= s[1] ? 2 : 1; }

  /* ---------- gyldige træk, hint og blanding ---------- */
  function wouldMatch(st, a, b){
    const g = st.grid, pa = g[a], pb = g[b];
    if(!pa || !pb) return false;
    if(isColorBomb(pa) || isColorBomb(pb)) return (pa.c !== CUP && pb.c !== CUP);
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
        if(wouldMatch(st, i, j)) out.push([i, j]);
      }
    }
    return out;
  }
  function findMove(st){ const m = allMoves(st); return m.length ? m[0] : null; }
  function shuffle(st){
    for(let t = 0; t < 100; t++){
      const cells = [], pieces = [];
      st.grid.forEach((p, i) => { if(p && p.c < COLORS && !p.s){ cells.push(i); pieces.push(p); } });
      for(let k = pieces.length - 1; k > 0; k--){ const j = rint(st, k + 1); [pieces[k], pieces[j]] = [pieces[j], pieces[k]]; }
      cells.forEach((i, k) => { st.grid[i] = pieces[k]; });
      if(!groups(st).length && findMove(st)) return;
    }
    // Sidste udvej: nye farver
    st.grid.forEach((p, i) => { if(p && p.c < COLORS && !p.s) p.c = rint(st, nColors(st)); });
    if(groups(st).length || !findMove(st)) shuffle(st);
  }


  /* ---------- baner ----------
     De 30 første er håndlavede og kalibreret med computerspilleren (antal træk og stjerner).
     Fra bane 31 laves de af generatoren med stigende sværhedsgrad. */
  const LEVELS = [
    {"navn":"Første tee","moves":15,"colors":5,"goals":[{"type":"score","n":15500}],"stars":[15500,34600,46100]},
    {"navn":"Find boldene","moves":13,"colors":5,"goals":[{"type":"collect","c":0,"n":18}],"stars":[14600,21500,25100]},
    {"navn":"Den runde green","moves":15,"colors":5,"layout":["..####..",".######.","########","########","########","########",".######.","..####.."],"goals":[{"type":"score","n":14000}],"stars":[14000,30100,33800]},
    {"navn":"Bunkeren","moves":18,"colors":5,"layout":["########","########","##ssss##","##ssss##","##ssss##","##ssss##","########","########"],"goals":[{"type":"sand"}],"stars":[17900,26800,34400]},
    {"navn":"Flag og tees","moves":13,"colors":5,"layout":["######..","######..","########","########","########","########","..######","..######"],"goals":[{"type":"collect","c":1,"n":20},{"type":"collect","c":2,"n":20}],"stars":[8200,16300,20800]},
    {"navn":"Buskadset","moves":12,"colors":5,"layout":["########","########","########","##bbbb##","########","########","########","########"],"goals":[{"type":"bush"}],"stars":[10300,11700,15800]},
    {"navn":"Pokalen","moves":31,"colors":5,"goals":[{"type":"cup","n":1,"max":1}],"stars":[31600,44300,55800]},
    {"navn":"Dyb bunker","moves":24,"colors":5,"layout":["########","#ssssss#","#sSSSSs#","#sS##Ss#","#sS##Ss#","#sSSSSs#","#ssssss#","########"],"goals":[{"type":"sand"}],"stars":[26300,52700,59900]},
    {"navn":"Dogleg","moves":18,"colors":6,"layout":["#####...","#####...","#####...","########","########","...#####","...#####","...#####"],"goals":[{"type":"score","n":8500}],"stars":[8500,11400,14100]},
    {"navn":"Hul 10","moves":14,"colors":5,"layout":["########","#b####b#","########","##ssss##","##ssss##","########","#b####b#","########"],"goals":[{"type":"sand"},{"type":"bush"}],"stars":[8800,23700,38300]},
    {"navn":"Timeglasset","moves":18,"colors":5,"layout":["########",".######.","..####..","...##...","...##...","..####..",".######.","########"],"goals":[{"type":"score","n":10500}],"stars":[10500,13000,17900]},
    {"navn":"To pokaler","moves":12,"colors":5,"layout":["########","########","########","###..###","###..###","###..###","###..###","###..###"],"goals":[{"type":"cup","n":2,"max":2}],"stars":[8500,12700,16300]},
    {"navn":"Øgreenen","moves":31,"colors":5,"layout":[".######.","########","###..###","##....##","##....##","###..###","########",".######."],"goals":[{"type":"collect","c":3,"n":25},{"type":"collect","c":4,"n":25}],"stars":[12500,18500,23000]},
    {"navn":"Hækken","moves":13,"colors":5,"layout":["########","########","bbbbbbbb","########","########","bbbbbbbb","########","########"],"goals":[{"type":"bush"}],"stars":[11500,17600,29300]},
    {"navn":"Strandbunker","moves":16,"colors":5,"layout":["########","ssssssss","########","########","########","########","ssssssss","########"],"goals":[{"type":"sand"}],"stars":[19100,41800,52300]},
    {"navn":"Krydset","moves":20,"colors":6,"layout":["...##...","...##...","...##...","########","########","...##...","...##...","...##..."],"goals":[{"type":"score","n":6500}],"stars":[6500,7900,9400]},
    {"navn":"Pokal i buskene","moves":36,"colors":5,"layout":["########","########","########","b##bb##b","########","########","########","########"],"goals":[{"type":"cup","n":2,"max":1},{"type":"bush"}],"stars":[34800,63800,82300]},
    {"navn":"Dobbeltsand","moves":31,"colors":6,"layout":["########","#sSSSSs#","#ssssss#","########","########","#ssssss#","#sSSSSs#","########"],"goals":[{"type":"sand"}],"stars":[15200,28600,35300]},
    {"navn":"Skoven","moves":20,"colors":6,"layout":["#b####b#","##B##B##","########","B######B","B######B","########","##B##B##","#b####b#"],"goals":[{"type":"bush"}],"stars":[14600,16800,24300]},
    {"navn":"Hul 20","moves":24,"colors":6,"layout":["########","#ssbbss#","#ssbbss#","########","########","#ssbbss#","#ssbbss#","########"],"goals":[{"type":"sand"},{"type":"bush"}],"stars":[17400,22900,28900]},
    {"navn":"Tragten","moves":26,"colors":5,"layout":["########","########",".######.",".######.","..####..","..####..","...##...","...##..."],"goals":[{"type":"cup","n":3,"max":3}],"stars":[18100,24100,30700]},
    {"navn":"Søjlerne","moves":35,"colors":6,"layout":["#.#..#.#","########","########","########","########","########","########","#.#..#.#"],"goals":[{"type":"collect","c":0,"n":30},{"type":"collect","c":3,"n":30}],"stars":[20900,31000,32900]},
    {"navn":"Sandslottet","moves":40,"colors":6,"layout":["########","sss##sss","sss##sss","########","########","sss##sss","sss##sss","########"],"goals":[{"type":"sand"}],"stars":[20700,34300,41200]},
    {"navn":"Labyrinten","moves":28,"colors":6,"layout":["########","#BBBBBB#","########","#B####B#","#B####B#","########","#BBBBBB#","########"],"goals":[{"type":"bush"}],"stars":[18200,26200,31000]},
    {"navn":"Pokaljagt","moves":36,"colors":6,"layout":[".######.","########","########","##bbbb##","########","########","########",".######."],"goals":[{"type":"cup","n":2,"max":2},{"type":"bush"}],"stars":[26300,34500,38800]},
    {"navn":"Diamanten","moves":23,"colors":6,"layout":["...##...","..####..",".#SSSS#.","##SSSS##","##SSSS##",".#SSSS#.","..####..","...##..."],"goals":[{"type":"sand"}],"stars":[9400,11800,13500]},
    {"navn":"Alt på én gang","moves":42,"colors":6,"layout":["########","#sbssbs#","########","#S####S#","#S####S#","########","#sbssbs#","########"],"goals":[{"type":"sand"},{"type":"bush"},{"type":"cup","n":1,"max":1}],"stars":[25100,38400,42800]},
    {"navn":"Hjertet","moves":28,"colors":6,"layout":[".##..##.","########","########","########",".######.","..####..","...##...","...##..."],"goals":[{"type":"collect","c":0,"n":22},{"type":"collect","c":1,"n":22},{"type":"collect","c":2,"n":22},{"type":"collect","c":3,"n":22},{"type":"collect","c":4,"n":22},{"type":"collect","c":5,"n":22}],"stars":[16900,20400,23800]},
    {"navn":"Muren","moves":36,"colors":6,"layout":["########","########","BBBBBBBB","SSSSSSSS","SSSSSSSS","BBBBBBBB","########","########"],"goals":[{"type":"sand"},{"type":"bush"}],"stars":[28500,37500,46300]},
    {"navn":"Mesterskabet","moves":41,"colors":6,"layout":["#s####s#","sbSssSbs","#s####s#","##sBBs##","##sBBs##","#s####s#","sbSssSbs","#s####s#"],"goals":[{"type":"sand"},{"type":"bush"},{"type":"cup","n":1,"max":1}],"stars":[34200,39900,49000]}
  ];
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
    return Object.assign(def, {moves: def.moves + 15, stars: [1000, 15000, 30000]});   // nødløsning: rigeligt med træk
  }
  function genVariant(n, v, force){
    const st = {rnd: hashString('birdie-gen-' + n + (v ? '-' + v : ''))};
    const d = Math.min(1, (n - 30) / 70);                       // 0 → 1 over bane 31–100
    const tpl = TEMPLATES()[rint(st, 11)] || Array(H).fill('########');
    const kinds = ['sand', 'bush', 'cup', 'collect', 'mix'];
    const kind = kinds[(n + rint(st, 2)) % kinds.length];
    const lay = tpl.map(r => r.split(''));
    // Sand og buske lægges spejlvendt, så banen ser pæn ud
    const put = (ch, count, rows) => { for(let k = 0; k < count; k++){ const r = rows[rint(st, rows.length)], c = rint(st, 4); for(const cc of [c, W - 1 - c]) if(lay[r][cc] === '#') lay[r][cc] = ch; } };
    const goals = [];
    if(kind === 'sand' || kind === 'mix'){ put(d > .5 && rint(st, 2) ? 'S' : 's', 6 + Math.round(6 * d), [1, 2, 3, 4, 5, 6]); goals.push({type: 'sand'}); }
    if(kind === 'bush' || kind === 'mix'){ put(d > .6 && rint(st, 2) ? 'B' : 'b', 3 + Math.round(3 * d), [2, 3, 4, 5]); goals.push({type: 'bush'}); }
    if(kind === 'cup') goals.push({type: 'cup', n: 2 + Math.round(d), max: 2});
    if(kind === 'collect'){ const a = rint(st, 6), b = (a + 1 + rint(st, 5)) % 6; goals.push({type: 'collect', c: a, n: 22 + Math.round(10 * d)}, {type: 'collect', c: b, n: 22 + Math.round(10 * d)}); }
    const base = {sand: 26, bush: 18, cup: 22, collect: 20, mix: 30}[kind];
    let def = {navn: 'Bane ' + n, moves: Math.round(base * (1.15 - 0.25 * d)), colors: 6, layout: lay.map(r => r.join('')), goals};
    if(force) return def;
    // Afprøv med en støjende computerspiller: vinder den ikke mindst halvdelen, gives flere træk (op til 3 gange)
    for(let t = 0; t < 3; t++){
      const res = [1, 2, 3, 4, 5, 6].map(k => botPlay(def, 'birdie-bane-' + n, 0.8, n * 10 + k, 0.5));
      const wins = res.filter(r => r.won).map(r => r.score).sort((a, b) => a - b);
      if(wins.length >= 3){
        const st3 = [wins[0], wins[Math.floor(wins.length / 2)], wins[wins.length - 1]].map(x => Math.round(x / 100) * 100);
        st3[1] = Math.max(st3[1], st3[0] + 1000); st3[2] = Math.max(st3[2], st3[1] + 1500);
        return Object.assign(def, {stars: st3});
      }
      def = Object.assign({}, def, {moves: def.moves + 6});
    }
    return null;
  }
  const levelCache = {};
  function level(n){
    if(n <= LEVELS.length) return Object.assign({n}, LEVELS[n - 1]);
    return levelCache[n] || (levelCache[n] = Object.assign({n}, genLevel(n)));
  }
  const levelSeed = n => 'birdie-bane-' + n;
  // Dagens bane: 25 træk, så mange point som muligt. Samme bræt og samme påfyldning for alle
  function todayKey(date){ try{ return (date || new Date()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Copenhagen'}); }catch(e){ return new Date().toISOString().slice(0, 10); } }
  const FINALE_FROM = '2026-12-06';
  function daily(key){
    key = key || todayKey();
    const st = {rnd: hashString('birdie-dag-' + key)};
    const tpl = TEMPLATES()[rint(st, 11)] || Array(H).fill('########');
    // Finalen (specials udløses efter sidste træk) gælder fra FINALE_FROM, så en dag, der allerede er i gang, forbliver fair
    return {def: {navn: 'Dagens bane', moves: 25, colors: rint(st, 3) ? 6 : 5, layout: tpl, goals: [], endless: true, finale: key >= FINALE_FROM}, seed: 'birdie-dag-' + key, dato: key};
  }

  /* ---------- computerspiller (til at afprøve og kalibrere baner) ---------- */
  function evalState(before, after){
    const gb = goalStatus(before), ga = goalStatus(after);
    let v = after.score - before.score;
    ga.forEach((x, k) => { const d = x.have - gb[k].have; if(x.g.type === 'score') return; v += d * (x.g.type === 'cup' ? 3000 : x.g.type === 'collect' ? 150 : 400) * (gb[k].done ? 0.1 : 1); });
    // Pokaler: belønning for at komme tættere på bunden
    if(cupGoal(after)){ const depth = g => g.reduce((a, p, i) => a + (p && p.c === CUP ? R(i) : 0), 0); v += (depth(after.grid) - depth(before.grid)) * 400; }
    return v;
  }
  // noise > 0: værdien ganges med en tilfældig faktor (1 ± noise/2) fra rand, så spillene varierer
  function botMove(st, noise, rand){
    let best = null, bv = -Infinity;
    for(const [a, b] of allMoves(st)){
      const t = clone(st); const r = trySwap(t, a, b); if(!r.ok) continue;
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

  const api = {W, H, N, COLORS, CUP, R, C, I, create, trySwap, allMoves, findMove, goalStatus, goalsDone, stars, botMove, botPlay, evalState, scoreOnly, clone, hashString, LEVELS, level, levelSeed, daily, todayKey};
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.BirdieEngine = api;
})(typeof self !== 'undefined' ? self : this);

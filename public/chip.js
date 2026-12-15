/* Chip – bobleskyder med golftema. Spilmotor uden afhængigheder (browser: window.ChipEngine, Node: module.exports).
   Boblerne sidder i et sekskantet net: lige rækker har 9 pladser, ulige rækker 8 (forskudt en halv boble).
   Banerne kan være højere end skærmen: "kameraet" følger altid den nederste boble, så banen ruller ned,
   efterhånden som den ryddes. Kanonen sidder et fast stykke under den nederste række.
   Celle: {c: 0–5 farve | 6 sten | 7 bombe, p: 1 = flag (golf) / gave (jul) – et mål, der skal befries}.
   Kuglen i kanonen: farve 0–5 eller 9 = regnbuekugle (passer til alle farver).
   Alt er deterministisk ud fra et frø, og tilstanden er ren JSON, så et spil kan gemmes midt i det. */
(function(root){
  'use strict';
  const W = 9, RH = Math.sqrt(3) / 2, STONE = 6, BOMB = 7, RAINBOW = 9;
  const VIEW_H = 14.5;                       // synligt udsnit i boble-enheder (bredden er 9)
  const LOW = VIEW_H - 4.3;                  // underkanten af den nederste boble ligger her i udsnittet
  const GUN_Y = VIEW_H - 1.05;               // kanonens midte i udsnittet
  const COLL = 0.8;                          // kuglen rammer en boble, når midterne er nærmere end dette
  const MIN_A = 9 * Math.PI / 180, MAX_A = Math.PI - MIN_A;
  const PTS_POP = 10, PTS_DROP = 25, PTS_PRIZE = 300, PTS_BONUS = 500;

  /* ---------- tilfældighed (serialiserbar) ---------- */
  function hashString(s){ let h = 1779033703 ^ s.length; for(let i = 0; i < s.length; i++){ h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return (h >>> 0) || 1; }
  function rnd(st){ let a = st.rnd | 0; a = (a + 0x6D2B79F5) | 0; st.rnd = a; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const rint = (st, n) => Math.floor(rnd(st) * n);
  const clone = x => JSON.parse(JSON.stringify(x));

  /* ---------- geometri ---------- */
  const rowLen = r => r % 2 ? W - 1 : W;
  const cx = (r, c) => c + (r % 2 ? 1 : 0.5);
  const cy = r => 0.5 + r * RH;
  const valid = (r, c) => r >= 0 && c >= 0 && c < rowLen(r);
  function neighbors(r, c){
    const o = r % 2 ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    return o.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => valid(a, b));
  }
  const at = (st, r, c) => (st.grid[r] && st.grid[r][c]) || null;
  function ensureRows(st, n){ while(st.grid.length < n) st.grid.push(new Array(rowLen(st.grid.length)).fill(null)); }
  function trim(st){ while(st.grid.length && st.grid[st.grid.length - 1].every(x => !x)) st.grid.pop(); }
  function count(st, fn){ let n = 0; st.grid.forEach((row, r) => row.forEach((x, c) => { if(x && (!fn || fn(x, r, c))) n++; })); return n; }
  // Nederste række med bobler → hvor udsnittet starter (0 = loftet er synligt) og hvor kanonen sidder
  function camTop(st){ const low = st.grid.length ? cy(st.grid.length - 1) + 0.5 : 0; return Math.max(0, low - LOW); }
  function gun(st){ const t = camTop(st); return {x: W / 2, y: t + GUN_Y, top: t}; }

  /* ---------- opsætning ----------
     def: {navn, shots, colors, rows: [streng pr. række], goals: [{type:'clear'} | {type:'prize'} | {type:'score', n}],
           stars: [1★, 2★, 3★], endless (dagens bane: spil alle skud, flest point)}
     Rækkestrenge: '0'–'5' farve, 'a'–'f' farve med flag/gave, 'x' sten, '*' bombe, '.' tom.  */
  function create(def, seed){
    const st = {
      v: 1, def: clone(def), rnd: typeof seed === 'number' ? (seed >>> 0) || 1 : hashString(String(seed)),
      grid: [], shots: def.shots, shotsUsed: 0, score: 0, streak: 0, best: 0,
      popped: 0, dropped: 0, prizes: 0, prizesTotal: 0, done: false, won: false, cur: 0, next: 0,
    };
    (def.rows || []).forEach((line, r) => {
      ensureRows(st, r + 1);
      for(let c = 0; c < rowLen(r); c++){
        const ch = line[c] || '.';
        if(ch >= '0' && ch <= '5') st.grid[r][c] = {c: +ch};
        else if(ch >= 'a' && ch <= 'f') st.grid[r][c] = {c: ch.charCodeAt(0) - 97, p: 1};
        else if(ch === 'x') st.grid[r][c] = {c: STONE};
        else if(ch === '*') st.grid[r][c] = {c: BOMB};
      }
    });
    dropFloating(st); trim(st);
    st.prizesTotal = count(st, x => x.p);
    st.cur = draw(st); st.next = draw(st);
    return st;
  }
  function colorsLeft(st){ const s = new Set(); st.grid.forEach(row => row.forEach(x => { if(x && x.c < 6) s.add(x.c); })); return [...s].sort((a, b) => a - b); }
  function draw(st){ const cs = colorsLeft(st); return cs.length ? cs[rint(st, cs.length)] : 0; }

  /* ---------- skuddet: banen fra kanonen til der, hvor kuglen sætter sig ---------- */
  // Returnerer {path: [{x,y}…] (knækpunkter ved banderne), land: {r, c}, x, y}
  function trace(st, angle){
    angle = Math.min(MAX_A, Math.max(MIN_A, angle));
    const g = gun(st);
    let x = g.x, y = g.y, dx = Math.cos(angle), dy = -Math.sin(angle);
    const path = [{x, y}], step = 0.08, free = st.grid.length ? cy(st.grid.length - 1) + COLL + 0.1 : 0.5;
    for(let k = 0; k < 6000; k++){
      x += dx * step; y += dy * step;
      if(x < 0.5){ x = 1 - x; dx = -dx; path.push({x: 0.5, y}); }
      else if(x > W - 0.5){ x = 2 * (W - 0.5) - x; dx = -dx; path.push({x: W - 0.5, y}); }
      if(y <= 0.5){ y = 0.5; path.push({x, y}); return {path, land: snap(st, x, y), x, y}; }
      if(y > free) continue;                  // under den nederste række kan intet rammes
      const rr = Math.round((y - 0.5) / RH);
      for(let r = rr - 1; r <= rr + 1; r++){
        if(r < 0 || r >= st.grid.length) continue;
        const row = st.grid[r], c0 = Math.round(x - (r % 2 ? 1 : 0.5));
        for(let c = c0 - 1; c <= c0 + 1; c++){
          if(c < 0 || c >= row.length || !row[c]) continue;
          const ddx = cx(r, c) - x, ddy = cy(r) - y;
          if(ddx * ddx + ddy * ddy < COLL * COLL){ path.push({x, y}); return {path, land: snap(st, x, y), x, y}; }
        }
      }
    }
    path.push({x, y}); return {path, land: snap(st, x, y), x, y};
  }
  // Nærmeste tomme plads, der hænger fast (i loftet eller ved en nabo)
  function snap(st, x, y){
    const rr = Math.max(0, Math.round((y - 0.5) / RH));
    let best = null, bd = 1e9;
    for(let r = Math.max(0, rr - 1); r <= rr + 1; r++){
      for(let c = 0; c < rowLen(r); c++){
        if(at(st, r, c)) continue;
        if(r > 0 && !neighbors(r, c).some(([a, b]) => at(st, a, b))) continue;
        const d = (cx(r, c) - x) ** 2 + (cy(r) - y) ** 2;
        if(d < bd){ bd = d; best = {r, c}; }
      }
    }
    if(!best){ const r = rr, c = Math.max(0, Math.min(rowLen(r) - 1, Math.round(x - (r % 2 ? 1 : 0.5)))); best = {r, c}; }
    return best;
  }

  /* ---------- efter et skud: ens farver, bomber og løse bobler ---------- */
  function cluster(st, r, c, color){
    const seen = new Set([r + ',' + c]), out = [[r, c]], q = [[r, c]];
    while(q.length){ const [a, b] = q.shift(); for(const [n, m] of neighbors(a, b)){ const k = n + ',' + m, x = at(st, n, m); if(!seen.has(k) && x && x.c === color){ seen.add(k); out.push([n, m]); q.push([n, m]); } } }
    return out;
  }
  // Bobler, der ikke længere hænger fast i loftet (via naboer), falder ned
  function dropFloating(st){
    const seen = new Set(), q = [];
    (st.grid[0] || []).forEach((x, c) => { if(x){ seen.add('0,' + c); q.push([0, c]); } });
    while(q.length){ const [a, b] = q.shift(); for(const [n, m] of neighbors(a, b)){ const k = n + ',' + m; if(!seen.has(k) && at(st, n, m)){ seen.add(k); q.push([n, m]); } } }
    const out = [];
    st.grid.forEach((row, r) => row.forEach((x, c) => { if(x && !seen.has(r + ',' + c)){ out.push({r, c, cell: x}); row[c] = null; } }));
    return out;
  }
  // Skyd i vinklen angle (radianer, 0 = vandret mod højre, π/2 = lige op). Muterer st og returnerer hvad der skete.
  function shoot(st, angle, swap){
    if(st.done) return null;
    if(swap) doSwap(st);
    const t = trace(st, angle), {r, c} = t.land;
    const ball = st.cur;
    ensureRows(st, r + 1);
    let color = ball;
    if(ball === RAINBOW){
      // regnbuekuglen tager den nabofarve, der giver den største gruppe
      let bestC = -1, bestN = 0;
      for(const [a, b] of neighbors(r, c)){ const x = at(st, a, b); if(!x || x.c >= 6) continue; st.grid[r][c] = {c: x.c}; const n = cluster(st, r, c, x.c).length; if(n > bestN){ bestN = n; bestC = x.c; } }
      color = bestC >= 0 ? bestC : (colorsLeft(st)[0] || 0);
    }
    st.grid[r][c] = {c: color};
    st.shots--; st.shotsUsed++;
    const before = st.score;
    let popped = [];
    const grp = cluster(st, r, c, color);
    if(grp.length >= 3){
      popped = grp.map(([a, b]) => ({r: a, c: b, cell: st.grid[a][b]}));
      grp.forEach(([a, b]) => { st.grid[a][b] = null; });
    }
    // bomber ved siden af en sprængt boble springer og tager alle naboer med (også sten) – og kan sætte andre bomber i gang
    const blasts = [];
    if(popped.length){
      const q = [];
      popped.forEach(p => neighbors(p.r, p.c).forEach(([a, b]) => { const x = at(st, a, b); if(x && x.c === BOMB) q.push([a, b]); }));
      while(q.length){
        const [a, b] = q.shift(), x = at(st, a, b); if(!x || x.c !== BOMB) continue;
        st.grid[a][b] = null; blasts.push({r: a, c: b}); popped.push({r: a, c: b, cell: x});
        neighbors(a, b).forEach(([n, m]) => { const y = at(st, n, m); if(!y) return; if(y.c === BOMB){ q.push([n, m]); return; } st.grid[n][m] = null; popped.push({r: n, c: m, cell: y}); });
      }
    }
    const dropped = popped.length ? dropFloating(st) : [];
    trim(st);
    // point: sprængte 10, faldne 25 – ganget med stimen af skud i træk, der sprænger noget
    if(popped.length){ st.streak++; } else st.streak = 0;
    const mult = Math.min(4, 1 + (st.streak - 1) * 0.5);
    const prizes = popped.concat(dropped).filter(p => p.cell.p).length;
    const gain = popped.length ? Math.round((popped.length * PTS_POP + dropped.length * PTS_DROP + (dropped.length >= 10 ? dropped.length * PTS_DROP : 0)) * mult) + prizes * PTS_PRIZE : 0;
    st.score += gain; st.popped += popped.length; st.dropped += dropped.length; st.prizes += prizes;
    st.best = Math.max(st.best, popped.length + dropped.length);
    // næste kugle; hvert 3. skud i træk, der sprænger noget, giver en regnbuekugle
    st.cur = st.next;
    st.next = popped.length && st.streak % 3 === 0 ? RAINBOW : draw(st);
    const left = colorsLeft(st);
    if(st.cur !== RAINBOW && !left.includes(st.cur)) st.cur = draw(st);
    if(st.next !== RAINBOW && !left.includes(st.next)) st.next = draw(st);
    const res = {path: t.path, land: {r, c}, ball, color, popped, dropped, blasts, gain, prizes, streak: st.streak, mult, bonus: 0};
    finishShot(st, res);
    res.score = st.score;
    return res;
  }
  function doSwap(st){ const a = st.cur; st.cur = st.next; st.next = a; }
  const empty = st => !st.grid.some(row => row.some(Boolean));
  function goalStatus(st){
    return (st.def.goals || []).map(g => {
      if(g.type === 'clear'){ const left = count(st); return {g, have: left, need: 0, left, done: left === 0}; }
      if(g.type === 'prize') return {g, have: st.prizes, need: st.prizesTotal, left: st.prizesTotal - st.prizes, done: st.prizes >= st.prizesTotal};
      if(g.type === 'score') return {g, have: st.score, need: g.n, left: Math.max(0, g.n - st.score), done: st.score >= g.n};
      return {g, have: 0, need: 0, left: 0, done: true};
    });
  }
  const goalsDone = st => goalStatus(st).every(x => x.done);
  const scoreOnly = st => (st.def.goals || []).every(g => g.type === 'score');
  // Banen er klaret, når målet er nået (pointbaner og dagens bane: når skuddene er brugt eller alt er ryddet).
  // Sparede skud giver 500 point hver (1000 på dagens bane, hvis den ryddes helt).
  function finishShot(st, res){
    const cleared = empty(st);
    if(st.def.endless){
      if(cleared || st.shots <= 0){ st.done = true; st.won = true; if(cleared){ st.scoreBeforeBonus = st.score; st.bonusShots = st.shots; res.bonus = st.shots * PTS_BONUS * 2; st.score += res.bonus; st.cleared = true; st.shots = 0; } }
      return;
    }
    if(!scoreOnly(st) && goalsDone(st)){ st.done = true; st.won = true; st.scoreBeforeBonus = st.score; st.bonusShots = st.shots; res.bonus = st.shots * PTS_BONUS; st.score += res.bonus; st.shots = 0; return; }
    // Ryddes banen (også på en pointbane), bliver de sparede skud til point, før det afgøres, om målet er nået
    if(st.shots <= 0 || cleared){ st.done = true; if(cleared && st.shots > 0){ st.scoreBeforeBonus = st.score; st.bonusShots = st.shots; res.bonus = st.shots * PTS_BONUS; st.score += res.bonus; st.shots = 0; st.cleared = true; } st.won = goalsDone(st); }
  }
  function stars(st){ const s = st.def.stars || [0, 0, 0]; return !st.won ? 0 : st.score >= s[2] ? 3 : st.score >= s[1] ? 2 : 1; }

  /* ---------- computerspiller (bruges til at afstemme baner) ---------- */
  const ANGLES = []; for(let k = 0; k <= 60; k++) ANGLES.push(MIN_A + (MAX_A - MIN_A) * k / 60);
  // Vurdér et skud uden at ændre tilstanden
  function evalShot(st, angle, ball){
    const t = trace(st, angle), {r, c} = t.land;
    ensureRows(st, r + 1);
    let color = ball;
    if(ball === RAINBOW){ const ns = neighbors(r, c).map(([a, b]) => at(st, a, b)).filter(x => x && x.c < 6); color = ns.length ? ns[0].c : 0; }
    st.grid[r][c] = {c: color};
    const grp = cluster(st, r, c, color);
    let v = 0;
    if(grp.length >= 3){
      const gone = new Set(grp.map(([a, b]) => a + ',' + b));
      grp.forEach(([a, b]) => { if(a !== r || b !== c){ if(st.grid[a][b].p) v += 6; } });
      v += grp.length;
      // hvad falder, hvis gruppen forsvinder? (søg fra loftet uden om gruppen)
      const seen = new Set(), q = [];
      (st.grid[0] || []).forEach((x, k) => { if(x && !gone.has('0,' + k)){ seen.add('0,' + k); q.push([0, k]); } });
      while(q.length){ const [a, b] = q.pop(); for(const [n, m] of neighbors(a, b)){ const k = n + ',' + m; if(!seen.has(k) && !gone.has(k) && at(st, n, m)){ seen.add(k); q.push([n, m]); } } }
      st.grid.forEach((row, a) => row.forEach((x, b) => { const k = a + ',' + b; if(x && !gone.has(k) && !seen.has(k)) v += 1.6 + (x.p ? 6 : 0); }));
    }else{
      // ingen gruppe: læg den ved samme farve (gerne to), og helst højt oppe
      const same = neighbors(r, c).filter(([a, b]) => { const x = at(st, a, b); return x && x.c === color; }).length;
      v += same * 0.7 - r * 0.02 - (same ? 0 : 0.6);
    }
    st.grid[r][c] = null; trim(st);
    return v;
  }
  function botAim(st, noise, rand, casual){
    // en "afslappet" spiller skyder af og til bare i en tilfældig retning
    if(casual && rand() < casual) return {angle: MIN_A + (MAX_A - MIN_A) * rand(), swap: false};
    let best = null, bv = -1e9;
    for(const swap of [false, true]){
      const ball = swap ? st.next : st.cur;
      if(swap && st.next === st.cur) continue;
      for(const a of ANGLES){ const v = evalShot(st, a, ball) + (noise ? rand() * noise : 0); if(v > bv){ bv = v; best = {angle: a, swap}; } }
    }
    return best;
  }
  function botPlay(def, seed, noise, rseed, maxShots, casual){
    const st = create(Object.assign({}, def, maxShots ? {shots: maxShots} : {}), seed);
    const rs = {rnd: hashString('chipbot-' + (rseed || 0))}, rand = () => rnd(rs);
    for(let k = 0; k < 400 && !st.done; k++){ const m = botAim(st, noise, rand, casual); shoot(st, m.angle, m.swap); }
    return {won: st.won, score: st.score, shots: st.shotsUsed, scoreBefore: st.scoreBeforeBonus ?? st.score, st};
  }

  /* ---------- banerne: mønstre i flere farver, højere og højere ---------- */
  // Hvert mønster giver en farve pr. plads ud fra (række, x-position); spejlet om midten, så banerne ser pæne ud
  const PATTERNS = [
    (r, x, k) => Math.floor(r / 2) % k,                                         // vandrette bånd
    (r, x, k) => Math.floor(Math.abs(x - 4.5) / 1.5) % k,                       // lodrette bånd fra midten
    (r, x, k) => Math.floor((Math.abs(x - 4.5) + r * 0.9) / 1.6) % k,           // V'er
    (r, x, k) => Math.floor((r * 0.9 - Math.abs(x - 4.5) + 40) / 1.6) % k,      // omvendte V'er
    (r, x, k) => (Math.abs((x - 4.5) - (r % 9 - 4)) < 1.3 || Math.abs((x - 4.5) + (r % 9 - 4)) < 1.3 ? 0 : 1 + Math.floor(r / 3) % (k - 1)),  // X'er
    (r, x, k) => Math.floor(Math.abs(x - 4.5) + Math.abs((r % 8) - 3.5)) % k,   // ruder
    (r, x, k) => (Math.floor(r / 2) + Math.floor(Math.abs(x - 4.5) / 1.5)) % k, // skakbræt af klumper
    (r, x, k) => Math.floor(Math.hypot(x - 4.5, (r % 10 - 4.5) * 0.9) / 1.3) % k, // ringe
  ];
  const levelSeed = n => 'chip-bane-' + n;
  function genDef(n, v){
    const st = {rnd: hashString('chip-gen-' + n + (v ? '-' + v : ''))};
    const d = Math.min(1, (n - 1) / 60);
    const rows = Math.round(8 + Math.min(22, n * 0.45) + rint(st, 3));
    const colors = n <= 3 ? 3 : n <= 10 ? 4 : n <= 30 ? 5 : 6;
    const pat = PATTERNS[n <= 2 ? 0 : rint(st, PATTERNS.length)];
    const perm = [0, 1, 2, 3, 4, 5].sort(() => rnd(st) - 0.5).slice(0, colors);
    // mål: ryd det hele, befri flag (fra bane 4) eller få point (fra bane 8)
    const kind = n <= 3 ? 'clear' : n % 5 === 4 ? 'prize' : n % 7 === 0 && n >= 7 ? 'score' : rnd(st) < 0.35 ? 'prize' : 'clear';
    const noise = Math.min(0.5, 0.22 + n * 0.005);
    const lines = [];
    for(let r = 0; r < rows; r++){
      let line = '';
      for(let c = 0; c < rowLen(r); c++){
        const x = cx(r, c);
        let col = perm[pat(r, x, colors) % colors];
        if(rnd(st) < noise) col = perm[rint(st, colors)];
        let ch = String(col);
        if(n >= 12 && rnd(st) < 0.012 + d * 0.012) ch = '*';
        else if(n >= 20 && r > 2 && rnd(st) < 0.01 + d * 0.025) ch = 'x';
        // huller i mønsteret længere fremme (dog aldrig i de øverste to rækker)
        else if(n >= 8 && r > 1 && rnd(st) < d * 0.06) ch = '.';
        line += ch;
      }
      lines.push(line);
    }
    if(kind === 'prize'){
      // flagene sidder højt oppe (i den øverste tredjedel), så man skal grave sig op til dem
      const k = Math.min(8, 2 + Math.floor(n / 10));
      for(let t = 0; t < k; t++){
        const r = rint(st, Math.max(2, Math.ceil(rows / 3))), c = rint(st, rowLen(r)), ch = lines[r][c];
        if(ch >= '0' && ch <= '5') lines[r] = lines[r].slice(0, c) + String.fromCharCode(97 + +ch) + lines[r].slice(c + 1);
      }
    }
    const goals = kind === 'prize' ? [{type: 'prize'}] : kind === 'score' ? [{type: 'score', n: 0}] : [{type: 'clear'}];
    return {navn: 'Bane ' + n, shots: 0, colors, rows: lines, goals};
  }
  // Afstem banen med en computerspiller: antal skud og stjernegrænser ud fra seks spil uden skudgrænse
  function calibrate(def, n){
    const runs = [1, 2, 3, 4, 5, 6].map(k => botPlay(Object.assign({}, def, {goals: def.goals.map(g => g.type === 'score' ? {type: 'clear'} : g)}), levelSeed(n), 1.2, n * 10 + k, 300, 0.25));
    const used = runs.map(r => r.shots).sort((a, b) => a - b);
    const slack = 1.45 - Math.min(0.3, n * 0.006);
    const shots = Math.max(8, Math.round(used[3] * slack), used[5]) + 2;   // mindst lige så mange som computerens dårligste spil
    const out = Object.assign({}, def, {shots});
    const ends = runs.filter(r => r.won && r.shots <= shots).map(r => r.scoreBefore + (shots - r.shots) * PTS_BONUS).sort((a, b) => a - b);
    const base = ends.length ? ends : runs.map(r => r.scoreBefore).sort((a, b) => a - b);
    const s = [base[0], base[Math.floor(base.length / 2)], base[base.length - 1]].map(x => Math.round(x / 100) * 100);
    s[1] = Math.max(s[1], s[0] + 500); s[2] = Math.max(s[2], s[1] + 1000);
    // pointmålet: lidt under computerens dårligste resultat på de første baner, derefter det fulde (svært, men muligt)
    if(def.goals[0].type === 'score'){ out.goals = [{type: 'score', n: Math.max(500, Math.round(s[0] * Math.min(1, 0.8 + n * 0.007) / 100) * 100)}]; }
    out.stars = s;
    return out;
  }
  const levelCache = {};
  function level(n){
    if(levelCache[n]) return Object.assign({n}, levelCache[n]);
    return Object.assign({n}, levelCache[n] = calibrate(genDef(n), n));
  }

  /* ---------- dagens bane ---------- */
  function todayKey(date){ try{ return (date || new Date()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Copenhagen'}); }catch(e){ return new Date().toISOString().slice(0, 10); } }
  const DAILY_SHOTS = 40;
  function daily(key){
    key = key || todayKey();
    const st = {rnd: hashString('chip-dag-' + key)};
    const n = 14 + rint(st, 20);                // 5 farver, men en lidt rolig blanding
    const def = genDef(n, 'dag-' + key);
    // dagens bane: 28–34 rækker, flag giver ekstra point, ingen andre mål – flest point på 40 skud
    const rows = 28 + rint(st, 7);
    while(def.rows.length < rows){ const r = def.rows.length; def.rows.push(def.rows[r - 8].slice(0, rowLen(r)).padEnd(rowLen(r), def.rows[r - 8][0])); }
    def.rows = def.rows.slice(0, rows);
    for(let t = 0; t < 5; t++){ const r = rint(st, 12), c = rint(st, rowLen(r)), ch = def.rows[r][c]; if(ch >= '0' && ch <= '5') def.rows[r] = def.rows[r].slice(0, c) + String.fromCharCode(97 + +ch) + def.rows[r].slice(c + 1); }
    return {def: {navn: 'Dagens bane', shots: DAILY_SHOTS, colors: def.colors, rows: def.rows, goals: [], endless: true}, seed: 'chip-dag-' + key, dato: key};
  }

  const api = {W, RH, VIEW_H, GUN_Y, STONE, BOMB, RAINBOW, MIN_A, MAX_A, PTS_BONUS, rowLen, cx, cy, neighbors, camTop, gun, create, trace, shoot, doSwap,
    goalStatus, goalsDone, scoreOnly, stars, colorsLeft, count, botAim, botPlay, genDef, calibrate, level, levelSeed, daily, todayKey, hashString, clone};
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.ChipEngine = api;
})(typeof self !== 'undefined' ? self : this);

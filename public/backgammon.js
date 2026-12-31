/* Backgammon-motor: regler, match med fordoblingsterning og computermodstander.
   Ingen DOM – bruges af backgammon.html og af testene i Node.

   Stillingen: pos[s] er spiller s' brikker i spillerens EGNE koordinater: indeks 0..23 er
   punkterne set fra spilleren selv (0 = 1-punktet, det sidste før man bærer af; 23 = 24-punktet,
   hvor man starter), indeks 24 er baren. pos.off = [afbåret af spiller 0, afbåret af spiller 1].
   Modstanderens punkt q svarer til mit punkt 23 - q. Stillingen er et objekt med nøglerne 0 og 1
   (ikke et array af arrays), så den kan gemmes direkte i Firestore. */
(function(root){
  'use strict';
  const BAR = 24, OFF = -1;
  const CHECKERS = 15;

  /* ---------- Stilling ---------- */
  function initialPos(){
    const a = new Array(25).fill(0);
    a[23] = 2; a[12] = 5; a[7] = 3; a[5] = 5;
    return {0: a.slice(), 1: a.slice(), off: [0, 0]};
  }
  function clonePos(p){ return {0: Array.from(p[0]), 1: Array.from(p[1]), off: [p.off[0], p.off[1]]}; }
  function keyOf(p){ return p[0].join(',') + '|' + p[1].join(',') + '|' + p.off[0] + ',' + p.off[1]; }
  function pip(p, s){ const a = p[s]; let n = 0; for(let i = 0; i < 25; i++) n += a[i] * (i + 1); return n; }
  function count(p, s){ let n = p.off[s]; const a = p[s]; for(let i = 0; i < 25; i++) n += a[i]; return n; }
  // Alle brikker i hjemmefeltet (0..5) – forudsætning for at bære af
  function allHome(a){ for(let i = 6; i < 25; i++) if(a[i]) return false; return true; }

  // Kan spiller s flytte en brik fra 'from' med terningen d?
  function canMove(p, s, from, d){
    const a = p[s];
    if(a[from] <= 0) return false;
    if(a[BAR] > 0 && from !== BAR) return false;
    const to = from - d;
    if(to >= 0){ return p[1 - s][23 - to] <= 1; }
    if(!allHome(a)) return false;
    if(to === -1) return true;
    for(let i = from + 1; i < 6; i++) if(a[i]) return false;   // højere tal må kun bruges fra det bageste punkt
    return true;
  }
  function makeMove(p, s, from, d){
    const to = from - d;
    return {from, to: to < 0 ? OFF : to, die: d, hit: to >= 0 && p[1 - s][23 - to] === 1};
  }
  // Udfører et delttræk på en kopi
  function applyMove(p, s, m){
    const q = clonePos(p);
    applyInPlace(q, s, m);
    return q;
  }
  function applyInPlace(q, s, m){
    q[s][m.from]--;
    if(m.to === OFF) q.off[s]++;
    else{
      const o = q[1 - s], t = 23 - m.to;
      if(o[t] === 1){ o[t] = 0; o[BAR]++; }
      q[s][m.to]++;
    }
  }
  function diceList(d){ return d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : [d[0], d[1]]; }

  /* ---------- Lovlige træk ----------
     legalSequences giver alle lovlige rækkefølger af deltræk (til brugerfladen): man skal bruge så
     mange terninger som muligt, og kan kun én af to forskellige terninger bruges, skal det være den
     største, hvis den kan. */
  function legalSequences(p, s, dice){
    const all = [];
    const rec = (pos, rest, seq) => {
      let any = false;
      const tried = new Set();
      for(let i = 0; i < rest.length; i++){
        const d = rest[i]; if(tried.has(d)) continue; tried.add(d);
        const left = rest.slice(0, i).concat(rest.slice(i + 1));
        for(let from = BAR; from >= 0; from--){
          if(!canMove(pos, s, from, d)) continue;
          any = true;
          const m = makeMove(pos, s, from, d);
          rec(applyMove(pos, s, m), left, seq.concat([m]));
        }
      }
      if(!any) all.push(seq);
    };
    rec(p, diceList(dice), []);
    return filterMax(all, dice);
  }
  function filterMax(all, dice){
    let max = 0; all.forEach(q => { if(q.length > max) max = q.length; });
    let out = all.filter(q => q.length === max);
    if(max === 1 && dice[0] !== dice[1]){
      const big = Math.max(dice[0], dice[1]);
      if(out.some(q => q[0].die === big)) out = out.filter(q => q[0].die === big);
    }
    return out;
  }
  // Unikke slutstillinger (til computeren): dobbeltslag gennemløbes kun i faldende rækkefølge
  function legalPositions(p, s, dice){
    const dl = diceList(dice), dbl = dice[0] === dice[1];
    const found = [];
    const rec = (pos, rest, seq, lastFrom) => {
      let any = false;
      const tried = new Set();
      for(let i = 0; i < rest.length; i++){
        const d = rest[i]; if(tried.has(d)) continue; tried.add(d);
        const left = rest.slice(0, i).concat(rest.slice(i + 1));
        const top = dbl ? lastFrom : BAR;
        for(let from = top; from >= 0; from--){
          if(!canMove(pos, s, from, d)) continue;
          any = true;
          const m = makeMove(pos, s, from, d);
          rec(applyMove(pos, s, m), left, seq.concat([m]), from);
        }
      }
      if(!any) found.push({seq, pos});
    };
    rec(p, dl, [], BAR);
    let max = 0; found.forEach(f => { if(f.seq.length > max) max = f.seq.length; });
    let out = found.filter(f => f.seq.length === max);
    if(max === 1 && !dbl){
      const big = Math.max(dice[0], dice[1]);
      if(out.some(f => f.seq[0].die === big)) out = out.filter(f => f.seq[0].die === big);
    }
    const seen = new Map();
    out.forEach(f => { const k = keyOf(f.pos); if(!seen.has(k)) seen.set(k, f); });
    return [...seen.values()];
  }

  function winnerOf(p){ return p.off[0] === CHECKERS ? 0 : p.off[1] === CHECKERS ? 1 : -1; }
  // 1 = enkelt, 2 = gammon, 3 = backgammon (for vinderen w)
  function resultKind(p, w){
    const l = 1 - w;
    if(p.off[l] > 0) return 1;
    const a = p[l];
    if(a[BAR] > 0) return 3;
    for(let i = 18; i < 24; i++) if(a[i]) return 3;   // taberens 19-24-punkt er vinderens hjemmefelt
    return 2;
  }
  // Kontakt: kan nogen brikker stadig møde hinanden?
  function isContact(p){
    let m0 = -1, m1 = -1;
    for(let i = 24; i >= 0; i--) if(p[0][i]){ m0 = i; break; }
    for(let i = 24; i >= 0; i--) if(p[1][i]){ m1 = i; break; }
    if(m0 < 0 || m1 < 0) return false;
    return m0 + m1 > 23;
  }

  /* ---------- Vurdering ----------
     evaluate(p, s) = sandsynligheden for, at s vinder, når s lige har flyttet og modstanderen skal slå.
     I et rent kapløb bruges en kapløbsformel; ellers en logistisk vurdering af træk i stillingen. */
  // Vægtene er fundet ved selvspil: logistisk regression på udfaldet af tusindvis af partier
  const W = {
    bias: -0.037, pip: 0.689, hit: 0.056, risk: -0.143, riskHome: -1.414, myHome: 0.262, opHome: -0.307,
    myPrime: 0.548, opPrime: -0.648, closeout: 1.569, opBar: -0.164, myBar: -0.82, myAnchor: -0.586,
    opAnchor: 0.528, myTrap: -1.428, opTrap: 1.315, stack: -0.166, off: 3.713, myBlots: -0.724,
    opBlots: 0.728, builders: -0.153
  };
  const SQRT1_2 = Math.SQRT1_2;
  function erf(x){
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return x >= 0 ? y : -y;
  }
  const phi = x => 0.5 * (1 + erf(x * SQRT1_2));
  // Forventet antal slag til at bære alle af i et kapløb
  function raceRolls(p, s){
    const a = p[s];
    let pips = 0, n = 0, gaps = 0, hi = -1;
    for(let i = 0; i < 25; i++){ if(a[i]){ pips += a[i] * (i + 1); n += a[i]; hi = i; } }
    if(!n) return 0;
    if(hi < 6) for(let i = 0; i < hi; i++) if(!a[i]) gaps++;
    const eff = pips + 2 * a[0] + a[1] + 0.5 * a[2] + 0.8 * gaps;
    return Math.max(eff / 8.17, n / 2.33);
  }
  function raceEval(p, s){
    const me = raceRolls(p, s), op = raceRolls(p, 1 - s);
    if(!me) return 1; if(!op) return 0;
    const sd = 0.28 * Math.sqrt(me + op) + 0.25;
    return phi((op - me - 0.5) / sd);
  }
  function madeIn(a, lo, hi){ let n = 0; for(let i = lo; i <= hi; i++) if(a[i] >= 2) n++; return n; }
  // Længste sammenhængende række af lavede punkter og dens øverste punkt
  function prime(a){
    let best = 0, top = -1, run = 0;
    for(let i = 0; i < 24; i++){
      if(a[i] >= 2){ run++; if(run > best){ best = run; top = i; } }
      else run = 0;
    }
    return {len: best, top};
  }
  // Slag (ud af 36), hvor modstanderen o kan ramme en af mine blotter, og det vægtede tab
  function shots(p, s){
    const me = p[s], op = p[1 - s];
    const targets = [];
    for(let r = 0; r < 24; r++) if(me[r] === 1) targets.push(23 - r);   // i modstanderens koordinater
    if(!targets.length) return {prob: 0, loss: 0};
    const blocked = x => x >= 0 && x < 24 && me[23 - x] >= 2;
    const onBar = op[BAR];
    const srcs = [];
    if(onBar) srcs.push(BAR);
    else for(let q = 0; q < 24; q++) if(op[q]) srcs.push(q);
    let prob = 0, loss = 0;
    for(let d1 = 1; d1 <= 6; d1++) for(let d2 = d1; d2 <= 6; d2++){
      const w = d1 === d2 ? 1 : 2;
      let best = -1;
      for(const t of targets){
        let hit = false;
        for(const q of srcs){
          const dist = q - t;
          if(dist <= 0) continue;
          if(dist === d1 || dist === d2){ hit = true; break; }
          if(onBar >= 2) continue;
          if(d1 !== d2){
            if(dist === d1 + d2 && (!blocked(q - d1) || !blocked(q - d2))){ hit = true; break; }
          }else{
            for(let k = 2; k <= 4; k++){
              if(dist !== d1 * k) continue;
              let ok = true; for(let j = 1; j < k; j++) if(blocked(q - d1 * j)){ ok = false; break; }
              if(ok){ hit = true; break; }
            }
            if(hit) break;
          }
        }
        if(hit){ const lost = (24 - (23 - t)) / 24; if(lost > best) best = lost; }
      }
      if(best >= 0){ prob += w; loss += w * best; }
    }
    return {prob: prob / 36, loss: loss / 36};
  }
  function trapped(a, oppPrime){
    if(oppPrime.len < 3) return 0;
    const wall = 23 - oppPrime.top + oppPrime.len - 1;   // det bageste punkt i muren, i mine koordinater
    let n = 0; for(let i = wall + 1; i <= 24; i++) n += a[i];
    return n * oppPrime.len / 6;
  }
  function features(p, s){
    const me = p[s], op = p[1 - s];
    const sh = shots(p, s);
    const myP = prime(me), opP = prime(op);
    const myHome = madeIn(me, 0, 5), opHome = madeIn(op, 0, 5);
    let stack = 0, myBlots = 0, opBlots = 0, builders = 0;
    for(let i = 0; i < 24; i++){
      if(me[i] > 3) stack += me[i] - 3;
      if(me[i] === 1) myBlots++;
      if(op[i] === 1) opBlots++;
    }
    for(let i = 6; i < 12; i++) builders += me[i];
    return {
      pip: (pip(p, 1 - s) - pip(p, s)) / 20,
      hit: sh.prob, risk: sh.loss, riskHome: sh.loss * opHome / 6,
      myHome: myHome / 6, opHome: opHome / 6,
      myPrime: myP.len * myP.len / 36, opPrime: opP.len * opP.len / 36,
      closeout: Math.min(op[BAR], 2) * myHome / 12,
      opBar: Math.min(op[BAR], 3) / 2, myBar: Math.min(me[BAR], 3) / 2,
      myAnchor: Math.min(madeIn(me, 18, 23), 2) / 2, opAnchor: Math.min(madeIn(op, 18, 23), 2) / 2,
      myTrap: trapped(me, opP) / 15, opTrap: trapped(op, myP) / 15,
      stack: stack / 10, off: (p.off[s] - p.off[1 - s]) / 15,
      myBlots: myBlots / 5, opBlots: opBlots / 5, builders: builders / 10,
    };
  }
  function contactScore(p, s, w){
    const f = features(p, s), ww = w || W;
    let z = ww.bias;
    for(const k in f) z += (ww[k] || 0) * f[k];
    return z;
  }
  function evaluate(p, s, w){
    const win = winnerOf(p);
    if(win >= 0) return win === s ? 1 : 0;
    if(!isContact(p)) return raceEval(p, s);
    return 1 / (1 + Math.exp(-contactScore(p, s, w)));
  }

  /* ---------- Computeren ---------- */
  const LEVELS = ['let', 'mellem', 'svaer'];
  const LEVEL_NAMES = {let: 'Let', mellem: 'Mellem', svaer: 'Svær'};
  const NOISE = {let: 0.30, mellem: 0.06, svaer: 0};
  const ROLLS = [];
  for(let a = 1; a <= 6; a++) for(let b = a; b <= 6; b++) ROLLS.push({d: [b, a], w: a === b ? 1 / 36 : 2 / 36});
  // Vælger et træk. rng bruges til støj på let niveau (og kan gives i testene).
  function botMove(p, s, dice, level, rng, w){
    rng = rng || Math.random;
    const cand = legalPositions(p, s, dice);
    if(!cand.length || (cand.length === 1 && !cand[0].seq.length)) return {seq: [], pos: p};
    if(cand.length === 1) return cand[0];
    cand.forEach(c => { c.v = evaluate(c.pos, s, w); });
    // Let og mellem spiller med støj på vurderingen – let mest, så den laver begynderfejl
    const noise = NOISE[level] || 0;
    if(noise){
      cand.forEach(c => { c.n = c.v + (rng() - 0.5) * noise; });
      cand.sort((a, b) => b.n - a.n);
      return cand[0];
    }
    cand.sort((a, b) => b.v - a.v);
    if(!isContact(p)) return cand[0];
    // Svær: regner et halvt træk frem for de bedste kandidater – gennemsnit over modstanderens 21 slag
    const top = cand.slice(0, Math.min(8, cand.length));
    let best = null, bestV = -1;
    for(const c of top){
      const v = ply2(c.pos, s, w);
      if(v > bestV){ bestV = v; best = c; }
    }
    return best;
  }
  function ply2(pos, s, w){
    if(winnerOf(pos) >= 0) return winnerOf(pos) === s ? 1 : 0;
    const o = 1 - s;
    let v = 0;
    for(const r of ROLLS){
      const rep = legalPositions(pos, o, r.d);
      let bestO = -1;
      for(const c of rep){ const e = evaluate(c.pos, o, w); if(e > bestO) bestO = e; }
      if(bestO < 0) bestO = evaluate(pos, o, w);
      v += r.w * (1 - bestO);
    }
    return v;
  }
  // Vinderchance for den, der skal slå (s), før slaget – gennemsnit over alle slag
  function preRollWin(p, s, w){
    let v = 0;
    for(const r of ROLLS){
      const c = legalPositions(p, s, r.d);
      let best = -1;
      for(const x of c){ const e = evaluate(x.pos, s, w); if(e > best) best = e; }
      if(best < 0) best = 1 - evaluate(p, 1 - s, w);
      v += r.w * best;
    }
    return v;
  }
  // Fordobling: computeren dobler med en god, men ikke afgjort fordel, og tager imod, hvis chancen er rimelig
  const CUBE = {let: {double: 0.62, take: 0.15}, mellem: {double: 0.68, take: 0.22}, svaer: {double: 0.70, take: 0.25}};
  function botShouldDouble(m, level){
    const g = m.game; if(!canDouble(m)) return false;
    const pr = preRollWin(g.pos, g.turn);
    const c = CUBE[level] || CUBE.mellem;
    const need = m.matchTo - m.score[g.turn], oppNeed = m.matchTo - m.score[1 - g.turn];
    if(oppNeed <= g.cubeVal) return false;            // modstanderen vinder alligevel matchen ved tab – ingen grund
    if(need <= g.cubeVal) return pr > 0.85 ? false : pr >= c.double - 0.05;
    return pr >= c.double && pr < 0.90;
  }
  function botShouldTake(m, level){
    const g = m.game;
    const me = 1 - g.turn;
    const pr = 1 - preRollWin(g.pos, g.turn);
    const c = CUBE[level] || CUBE.mellem;
    const oppNeed = m.matchTo - m.score[g.turn];
    if(oppNeed <= g.cubeVal) return true;             // taber man alligevel matchen ved at opgive, så tag
    return pr >= c.take;
  }

  /* ---------- Match ---------- */
  function die(rng){ return 1 + Math.floor((rng || Math.random)() * 6); }
  function newMatch(o){
    o = o || {};
    const matchTo = [1, 3, 5, 7, 9].includes(+o.matchTo) ? +o.matchTo : 1;
    return {v: 1, matchTo, cube: !!o.cube && matchTo > 1, names: (o.names || ['Hvid', 'Sort']).slice(0, 2),
      score: [0, 0], crawford: false, crawfordDone: false, gameNo: 0, game: null, winner: -1, last: null, history: [], seq: 0};
  }
  // Nyt spil i matchen. Åbningsslaget slås først, når en spiller trykker (fase 'open', Hvid slår):
  // hver spiller slår én terning, den højeste begynder og bruger begge terninger (ens slås om)
  function startGame(m, rng){
    m.gameNo++;
    const atMP = m.score.some(x => x === m.matchTo - 1);
    m.crawford = m.cube && atMP && !m.crawfordDone;
    if(m.crawford) m.crawfordDone = true;
    m.game = {no: m.gameNo, pos: initialPos(), turn: 0, phase: 'open', dice: null, opening: null,
      cubeVal: 1, cubeOwner: -1, moves: [], lastMove: null};
    m.seq++;
    return m;
  }
  function openRoll(m, rng){
    const g = m.game; if(!g || g.phase !== 'open') return m;
    let a, b; do{ a = die(rng); b = die(rng); }while(a === b);
    g.turn = a > b ? 0 : 1; g.dice = [Math.max(a, b), Math.min(a, b)]; g.opening = [a, b]; g.phase = 'move';
    m.seq++;
    return m;
  }
  function canDouble(m){
    const g = m.game;
    if(!g || m.winner >= 0 || !m.cube || m.crawford || g.phase !== 'roll') return false;
    if(g.cubeVal >= 64) return false;
    if(g.cubeOwner !== -1 && g.cubeOwner !== g.turn) return false;
    if(m.score[g.turn] + g.cubeVal >= m.matchTo) return false;   // dobling giver ingen mening, når en enkelt sejr allerede vinder matchen
    return true;
  }
  function roll(m, rng){
    const g = m.game; if(g.phase !== 'roll') return m;
    g.dice = [die(rng), die(rng)];
    g.phase = 'move';
    m.seq++;
    return m;
  }
  function legalNow(m){ const g = m.game; return g.phase === 'move' ? legalSequences(g.pos, g.turn, g.dice) : []; }
  // Gennemfører turen med en liste af deltræk. Kaster en fejl, hvis trækket ikke er lovligt.
  function commit(m, seq, rng){
    const g = m.game; if(g.phase !== 'move') throw new Error('Ikke tid til at flytte');
    const opts = legalPositions(g.pos, g.turn, g.dice);
    let pos = g.pos;
    for(const x of seq){ if(!canMove(pos, g.turn, x.from, x.die)) throw new Error('Ulovligt træk'); pos = applyMove(pos, g.turn, makeMove(pos, g.turn, x.from, x.die)); }
    const k = keyOf(pos), okSeq = opts.some(o => keyOf(o.pos) === k) && seq.length === (opts[0] ? opts[0].seq.length : 0);
    if(!okSeq) throw new Error('Ulovligt træk');
    let q = g.pos; const real = [];
    for(const x of seq){ const mm = makeMove(q, g.turn, x.from, x.die); real.push(mm); q = applyMove(q, g.turn, mm); }
    g.pos = pos;
    g.lastMove = {by: g.turn, dice: g.dice.slice(), seq: real};
    g.moves.push(notation(g.turn, g.dice, real));
    const w = winnerOf(pos);
    if(w >= 0){ endGame(m, w, resultKind(pos, w), false, rng); return m; }
    g.turn = 1 - g.turn;
    g.phase = 'roll';
    g.dice = null;
    m.seq++;
    return m;
  }
  function double(m){
    if(!canDouble(m)) throw new Error('Kan ikke doble nu');
    const g = m.game; g.phase = 'double'; g.moves.push(`${m.names[g.turn]} dobler til ${g.cubeVal * 2}`); m.seq++; return m;
  }
  function take(m){
    const g = m.game; if(g.phase !== 'double') throw new Error('Ingen dobling');
    g.cubeVal *= 2; g.cubeOwner = 1 - g.turn; g.phase = 'roll';
    g.moves.push(`${m.names[1 - g.turn]} tager imod`);
    m.seq++; return m;
  }
  function drop(m, rng){
    const g = m.game; if(g.phase !== 'double') throw new Error('Ingen dobling');
    g.moves.push(`${m.names[1 - g.turn]} opgiver`);
    endGame(m, g.turn, 1, true, rng); return m;
  }
  // Opgiver hele matchen (fx online): modstanderen vinder
  function resign(m, s){
    if(m.winner >= 0) return m;
    m.last = {no: m.gameNo, winner: 1 - s, points: 0, kind: 0, resigned: true, pos: m.game ? m.game.pos : null};
    m.winner = 1 - s; m.score[1 - s] = Math.max(m.score[1 - s], m.matchTo);
    if(m.game) m.game.phase = 'over';
    m.seq++; return m;
  }
  function endGame(m, w, kind, dropped, rng){
    const g = m.game;
    const points = g.cubeVal * (dropped ? 1 : kind);
    m.score[w] += points;
    m.last = {no: g.no, winner: w, points, kind: dropped ? 0 : kind, cube: g.cubeVal, pos: g.pos, dropped: !!dropped};
    m.history.push({no: g.no, winner: w, points, kind: dropped ? 0 : kind, cube: g.cubeVal});
    g.phase = 'over';
    m.seq++;
    if(m.score[w] >= m.matchTo){ m.winner = w; return m; }
    startGame(m, rng);
    return m;
  }
  // Kort notation af en tur, fx "Hvid 6-4: 24/18 13/9*"
  function notation(s, dice, seq){
    const pt = x => x === BAR ? 'bar' : x === OFF ? 'af' : String(x + 1);
    const body = seq.length ? seq.map(x => `${pt(x.from)}/${pt(x.to)}${x.hit ? '*' : ''}`).join(' ') : 'kan ikke flytte';
    return {s, d: dice.join('-'), t: body};
  }

  const api = {BAR, OFF, CHECKERS, initialPos, clonePos, keyOf, pip, count, canMove, makeMove, applyMove,
    legalSequences, legalPositions, winnerOf, resultKind, isContact, evaluate, raceEval, features, contactScore, W,
    LEVELS, LEVEL_NAMES, ROLLS, botMove, preRollWin, botShouldDouble, botShouldTake, shots,
    newMatch, startGame, openRoll, canDouble, roll, legalNow, commit, double, take, drop, resign, notation, die};
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Backgammon = api;
})(typeof window !== 'undefined' ? window : globalThis);

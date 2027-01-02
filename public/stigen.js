/* Stigen – spilmotor. Ren og uden DOM, så den bruges af siden og af testene i Node.
   Kortspil for 2–8. Man skiftes til at tage ét kort ad gangen og bygger hver sin stige: et tal skal være
   højere end toppen eller lavere end bunden, ellers styrter stigen, og man er ude af runden med 0. Når det
   er ens tur, kan man i stedet stoppe og beholde summen af trinnene. Runden slutter, når alle er ude. Handlingskort, der generer de andre: Vælt (fjern det øverste trin på en andens
   stige), Storm (alle andre mister deres øverste trin), Et til! (en anden skal trække ét kort mere) og
   Byt (byt stige med en anden). Handlingskort, der hjælper dig selv: Skjold (redder dig én gang),
   Joker (passer altid), Kig (se næste kort og vælg, om du vil have det) og Bro (næste tal kan ikke
   vælte stigen).
   Tilstanden er JSON uden arrays i arrays, så den kan ligge direkte i Firestore. Bunken gemmes som antal
   pr. kort og trækkes tilfældigt i det øjeblik, man trækker – så ingen kan kigge i den. */
(function(root){
  'use strict';
  const TOP = 12;
  const COPIES = 5;                                   // 5 af hvert tal 1–12
  // Handlingskort: V Vælt, O Storm, T Et til!, B Byt, S Skjold, J Joker, K Kig, G Bro
  const SPECIAL = {V: 5, O: 2, T: 3, B: 2, S: 4, J: 3, K: 3, G: 3};
  const ATTACK = ['V', 'T', 'B'];                     // kort, hvor man vælger en modspiller
  const LONG = 5, LONG_BONUS = 10;                    // stige med mindst 5 trin giver bonus
  const DEFAULTS = {target: 150};
  const KEYS = [...Array.from({length: TOP}, (_, i) => String(i + 1)), ...Object.keys(SPECIAL)];

  function fullDeck(){ const d = {}; KEYS.forEach(k => { d[k] = SPECIAL[k] != null ? SPECIAL[k] : COPIES; }); return d; }
  function emptyPile(){ const d = {}; KEYS.forEach(k => { d[k] = 0; }); return d; }
  function count(p){ return KEYS.reduce((s, k) => s + (p[k] || 0), 0); }
  function keyOf(c){ return String(c); }
  function cardOf(k){ return /^\d+$/.test(k) ? +k : k; }
  const NAMES = {V: 'Vælt', O: 'Storm', T: 'Et til!', B: 'Byt', S: 'Skjold', J: 'Joker', K: 'Kig', G: 'Bro'};
  function cardName(c){ return NAMES[c] || String(c); }

  function newGame(players, settings, rng){
    const g = {
      // done: ude af runden (stoppet eller styrtet) · crash: styrtede i runden · bridge: Bro venter på næste tal
      players: players.map(p => ({name: p.name, bot: !!p.bot, total: 0, ladder: [], shield: false, done: false, crash: false, bridge: false})),
      settings: Object.assign({}, DEFAULTS, settings || {}),
      deck: fullDeck(), discard: emptyPile(),
      round: 1, starter: 0, cur: 0, phase: 'turn',
      moves: 0, turn: freshTurn(), last: null, lastRound: null, log: [], winner: null, seq: 0
    };
    dealStart(g, rng || Math.random);
    return g;
  }
  // Startkort: hver spiller får et tal fra bunken, når runden begynder. Handlingskort, der dukker op
  // undervejs, lægges tilbage i bunken (den blandes ved hvert træk, så de er lige så godt gemt dér).
  function dealStart(g, rng){
    if(g.settings.startCard === false) return;
    const dealt = [];
    for(let k = 0; k < g.players.length; k++){
      const i = (g.starter + k) % g.players.length, p = g.players[i];
      let c = null;
      for(let tries = 0; tries < 200; tries++){
        c = drawCard(g, rng);
        if(c == null || typeof c === 'number') break;
        g.deck[keyOf(c)] += 1; c = null;
      }
      if(c == null) continue;
      p.ladder = [{v: c}];
      dealt.push({i, v: c});
    }
    if(!dealt.length) return;
    g.log.unshift({r: g.round, text: 'Startkort: ' + dealt.map(d => `${g.players[d.i].name} ${d.v}`).join(', ')});
    stamp(g, {card: null, kind: 'deal', cards: dealt.map(d => d.v), to: dealt.map(d => d.i)});
  }
  // Det, der venter i det aktuelle træk: act (angrebskort, der skal have et mål) · peek (kortet, man kigger på)
  function freshTurn(){ return {act: null, peek: null}; }

  function top(p){ return p.ladder.length ? p.ladder[p.ladder.length - 1].v : 0; }
  function bottom(p){ return p.ladder.length ? p.ladder[0].v : TOP + 1; }
  // Passer et tal på stigen: højere end toppen eller lavere end bunden
  function fits(p, v){ return !p.ladder.length || v > top(p) || v < bottom(p); }
  // Hvor en joker lander: ét over toppen, eller ét under bunden, hvis toppen er 12 (0 = ingen plads)
  function jokerValue(p){ return !p.ladder.length ? TOP : top(p) < TOP ? top(p) + 1 : bottom(p) > 1 ? bottom(p) - 1 : 0; }
  function sumOf(ladder){ return ladder.reduce((a, c) => a + c.v, 0); }
  function scoreOf(ladder){ return ladder.length ? sumOf(ladder) + (ladder.length >= LONG ? LONG_BONUS : 0) : 0; }
  function ladderScore(p){ return scoreOf(p.ladder); }
  function ladderText(ladder){ return ladder.map(c => c.j ? c.v + '★' : c.v).join('-'); }
  // Hvem kan rammes af et angreb: andre med mindst ét trin i denne runde
  function targets(g){ return g.players.map((p, i) => i).filter(i => i !== g.cur && g.players[i].ladder.length > 0); }

  // Den bunke, der trækkes fra (er bunken tom, blandes de kasserede kort)
  function pileOf(g){ return count(g.deck) ? g.deck : g.discard; }
  // Chancen for at næste kort får stigen til at styrte (specialkort styrter aldrig)
  function fallChance(g, i){
    const p = g.players[i == null ? g.cur : i], pile = pileOf(g), tot = count(pile);
    if(!tot || !p.ladder.length || p.bridge) return 0;
    let bad = 0; for(let v = 1; v <= TOP; v++) if(!fits(p, v)) bad += pile[v];
    return bad / tot;
  }

  function drawCard(g, rng){
    if(!count(g.deck)){
      if(!count(g.discard)) return null;
      g.deck = g.discard; g.discard = emptyPile();
      g.log.unshift({r: g.round, text: 'Bunken er blandet igen'});
    }
    let x = Math.floor(rng() * count(g.deck));
    for(const k of KEYS){
      if(x < g.deck[k]){ g.deck[k] -= 1; return cardOf(k); }
      x -= g.deck[k];
    }
    return null;
  }
  function discardCard(g, c){ g.discard[keyOf(c)] += 1; }
  function discardStep(g, s){ discardCard(g, s.j ? 'J' : s.v); }

  function pending(g){ return !!(g.turn.act || g.turn.peek != null); }
  function canDraw(g){ return g.phase === 'turn' && !pending(g) && !g.players[g.cur].done; }
  function canStop(g){ return canDraw(g) && g.players[g.cur].ladder.length > 0; }
  // Bruges ikke længere (et styrt afgøres med det samme), men beholdes for gamle kald
  function turnOver(){ return false; }
  // Hvor mange er stadig med i runden
  function activeCount(g){ return g.players.filter(p => !p.done).length; }

  // Træk ét kort. Returnerer hændelsen {card, kind, ...}; g.last sættes, så tilskuere kan se den.
  function draw(g, rng){
    if(!canDraw(g)) return null;
    const card = drawCard(g, rng);
    if(card == null){ const ev = stamp(g, {card: null, kind: 'empty'}); stop(g); return ev; }
    return settle(g, applyCard(g, card, rng), rng);
  }
  // Når trækket er afgjort (intet kort venter på et valg), går turen videre
  function settle(g, ev, rng){ if(ev && g.phase === 'turn' && !pending(g)) nextPlayer(g, rng); return ev; }
  function nextPlayer(g, rng){
    const p = g.players[g.cur];
    if(!p.done && p.ladder.length >= TOP){ p.done = true; g.log.unshift({r: g.round, text: `${p.name} har alle 12 trin – stopper med ${ladderScore(p)}`}); }
    g.moves += 1;
    g.turn = freshTurn();
    const n = g.players.length;
    for(let k = 1; k <= n; k++){
      const i = (g.cur + k) % n;
      if(!g.players[i].done){ g.cur = i; return; }
    }
    endRound(g, rng);
  }
  // Stigen styrter for spiller q: alle trin smides, og de er ude af runden
  function crash(g, q){
    q.ladder.forEach(s => discardStep(g, s));
    q.ladder = []; q.done = true; q.crash = true; q.bridge = false;
  }
  // Et kort kommer i spil for spilleren med turen (trukket, eller taget efter Kig)
  //   step · fell · saved · shield · shield-extra · joker-none · act (vælg mål) · act-none · storm · storm-none
  //   peek (se næste kort) · peek-empty · bridge · bridge-dup
  function applyCard(g, card, rng){
    const p = g.players[g.cur];
    if(card === 'J'){
      const v = jokerValue(p);
      if(!v){ discardCard(g, 'J'); return stamp(g, {card, kind: 'joker-none'}); }
      const low = p.ladder.length > 0 && v < bottom(p);
      placeStep(p, {v, j: 1});
      return stamp(g, {card, kind: 'step', v, low: low ? 1 : 0});
    }
    if(card === 'S'){
      if(p.shield){ discardCard(g, 'S'); return stamp(g, {card, kind: 'shield-extra'}); }
      p.shield = true; return stamp(g, {card, kind: 'shield'});
    }
    if(ATTACK.includes(card)){
      const t = targets(g);
      if(!t.length){ discardCard(g, card); return stamp(g, {card, kind: 'act-none'}); }
      g.turn.act = {card, targets: t};
      return stamp(g, {card, kind: 'act', targets: t});
    }
    if(card === 'O') return storm(g);
    if(card === 'G'){ p.bridge = true; discardCard(g, 'G'); return stamp(g, {card, kind: 'bridge'}); }
    if(card === 'K'){
      discardCard(g, 'K');
      const nxt = drawCard(g, rng);
      if(nxt == null) return stamp(g, {card, kind: 'peek-empty'});
      g.turn.peek = nxt;
      return stamp(g, {card, kind: 'peek', peek: nxt});
    }
    // Et tal
    if(p.bridge){
      p.bridge = false;
      if(p.ladder.some(s => s.v === card)){ discardCard(g, card); return stamp(g, {card, kind: 'bridge-dup'}); }
      const low = p.ladder.length > 0 && card < bottom(p), mid = p.ladder.length > 0 && !fits(p, card);
      insertStep(p, {v: card});
      return stamp(g, {card, kind: 'step', v: card, low: low ? 1 : 0, mid: mid ? 1 : 0});
    }
    if(fits(p, card)){
      const low = p.ladder.length > 0 && card < bottom(p);
      placeStep(p, {v: card});
      return stamp(g, {card, kind: 'step', v: card, low: low ? 1 : 0});
    }
    discardCard(g, card);
    if(p.shield){
      p.shield = false; discardCard(g, 'S');
      g.log.unshift({r: g.round, text: `${p.name}s skjold reddede stigen fra et ${card}-tal`});
      return stamp(g, {card, kind: 'saved'});
    }
    const lost = ladderScore(p), was = p.ladder.map(c => c.v);
    crash(g, p);
    g.log.unshift({r: g.round, text: `${p.name}s stige styrtede på et ${card}-tal${was.length ? ` (${was.join('-')})` : ''}`});
    return stamp(g, {card, kind: 'fell', lost, ladder: was});
  }
  function placeStep(p, s){ if(p.ladder.length && s.v < bottom(p)) p.ladder.unshift(s); else p.ladder.push(s); }
  function insertStep(p, s){ let i = 0; while(i < p.ladder.length && p.ladder[i].v < s.v) i++; p.ladder.splice(i, 0, s); }
  function stamp(g, ev){ g.seq += 1; ev.seq = g.seq; ev.who = g.cur; g.last = ev; return ev; }

  // Storm: alle andre stiger mister deres øverste trin (et skjold tager det)
  function storm(g){
    discardCard(g, 'O');
    const t = targets(g), me = g.players[g.cur].name;
    if(!t.length) return stamp(g, {card: 'O', kind: 'storm-none'});
    const hits = t.map(i => {
      const q = g.players[i];
      if(q.shield){ q.shield = false; discardCard(g, 'S'); return {t: i, shield: 1}; }
      const s = q.ladder.pop(); discardStep(g, s); return {t: i, v: s.v};
    });
    g.log.unshift({r: g.round, text: `${me} slap en storm løs: ` + hits.map(h => `${g.players[h.t].name} ${h.shield ? 'holdt den ud med skjoldet' : 'mistede ' + h.v}`).join(', ')});
    return stamp(g, {card: 'O', kind: 'storm', hits});
  }

  // Brug et trukket angrebskort (Vælt, Et til!, Byt) på spiller ti – eller smid det væk (ti = -1)
  //   hit · hit-shield · force-step · force-fell · force-saved · swap · swap-shield · act-drop
  function act(g, ti, rng){ return settle(g, act1(g, ti, rng), rng); }
  function act1(g, ti, rng){
    const a = g.phase === 'turn' && g.turn.act;
    if(!a) return null;
    const card = a.card, me = g.players[g.cur].name;
    if(ti === -1){ g.turn.act = null; discardCard(g, card); return settle(g, stamp(g, {card, kind: 'act-drop'}), rng); }
    if(!targets(g).includes(ti)) return null;
    const q = g.players[ti];
    g.turn.act = null;
    discardCard(g, card);
    if(card === 'V'){
      if(q.shield){
        q.shield = false; discardCard(g, 'S');
        g.log.unshift({r: g.round, text: `${me} væltede mod ${q.name} – skjoldet tog det`});
        return stamp(g, {card, kind: 'hit-shield', target: ti});
      }
      const s = q.ladder.pop();
      discardStep(g, s);
      g.log.unshift({r: g.round, text: `${me} væltede ${q.name}s ${s.j ? 'joker (' + s.v + ')' : s.v}`});
      return stamp(g, {card, kind: 'hit', target: ti, v: s.v});
    }
    if(card === 'B'){
      if(q.shield){
        q.shield = false; discardCard(g, 'S');
        g.log.unshift({r: g.round, text: `${me} ville bytte stige med ${q.name} – skjoldet tog det`});
        return stamp(g, {card, kind: 'swap-shield', target: ti});
      }
      const p = g.players[g.cur], mine = p.ladder;
      p.ladder = q.ladder; q.ladder = mine;
      g.log.unshift({r: g.round, text: `${me} byttede stige med ${q.name} (${ladderText(p.ladder)} ↔ ${mine.length ? ladderText(mine) : 'ingen'})`});
      return stamp(g, {card, kind: 'swap', target: ti});
    }
    // Et til!: modspilleren trækker, til der kommer et tal (handlingskort undervejs smides)
    let c = null;
    while(true){
      c = drawCard(g, rng);
      if(c == null) return stamp(g, {card, kind: 'act-drop'});
      if(typeof c === 'number') break;
      discardCard(g, c);
    }
    if(fits(q, c)){
      placeStep(q, {v: c});
      g.log.unshift({r: g.round, text: `${me} gav ${q.name} et kort til: ${c} passede`});
      return stamp(g, {card, kind: 'force-step', target: ti, v: c});
    }
    discardCard(g, c);
    if(q.shield){
      q.shield = false; discardCard(g, 'S');
      g.log.unshift({r: g.round, text: `${me} gav ${q.name} et kort til: ${c} – skjoldet reddede stigen`});
      return stamp(g, {card, kind: 'force-saved', target: ti, v: c});
    }
    const lost = ladderScore(q), was = q.ladder.map(s => s.v);
    crash(g, q);
    g.log.unshift({r: g.round, text: `${me} gav ${q.name} et kort til: ${c} – stigen (${was.join('-')}) styrtede`});
    return stamp(g, {card, kind: 'force-fell', target: ti, v: c, lost, ladder: was});
  }
  function hit(g, ti, rng){ return act(g, ti, rng); }

  // Kig: tag kortet (det virker, som om det var trukket) eller læg det væk
  function peekTake(g, rng){
    if(g.phase !== 'turn' || g.turn.peek == null) return null;
    const c = g.turn.peek; g.turn.peek = null;
    return settle(g, applyCard(g, c, rng), rng);
  }
  function peekDrop(g){
    if(g.phase !== 'turn' || g.turn.peek == null) return null;
    const c = g.turn.peek; g.turn.peek = null; discardCard(g, c);
    return settle(g, stamp(g, {card: c, kind: 'peek-drop'}));
  }

  // Stop: spilleren med turen beholder sin stige og er ude af runden. Turen går videre.
  function stop(g, rng){
    if(g.phase !== 'turn' || pending(g)) return false;
    const p = g.players[g.cur];
    if(p.done) return false;
    p.done = true; p.bridge = false;
    if(p.ladder.length) g.log.unshift({r: g.round, text: `${p.name} stoppede med ${ladderScore(p)} (${ladderText(p.ladder)})`});
    stamp(g, {card: null, kind: 'stop', score: ladderScore(p), len: p.ladder.length});
    nextPlayer(g, rng);
    return true;
  }
  function endTurn(g, rng){ return stop(g, rng); }
  // Spring en spiller over (online efter 3 dage): de stopper med den stige, de har
  function skipTurn(g, rng){
    if(g.phase !== 'turn') return false;
    if(g.turn.act){ discardCard(g, g.turn.act.card); g.turn.act = null; }
    if(g.turn.peek != null){ discardCard(g, g.turn.peek); g.turn.peek = null; }
    const p = g.players[g.cur];
    g.log.unshift({r: g.round, text: `${p.name}: turen sprunget over (intet svar i 3 dage)${p.ladder.length ? ' – stopper med ' + ladderScore(p) : ''}`});
    p.done = true; p.bridge = false;
    stamp(g, {card: null, kind: 'skip'});
    nextPlayer(g, rng);
    return true;
  }

  function endRound(g, rng){
    const res = g.players.map(p => ({ladder: p.ladder.map(s => s.j ? {v: s.v, j: 1} : {v: s.v}), score: ladderScore(p)}));
    g.players.forEach((p, i) => { p.total += res[i].score; p.ladder.forEach(s => discardStep(g, s)); p.ladder = []; p.done = false; p.crash = false; p.bridge = false; });
    g.moves = 0;
    g.lastRound = {round: g.round, res, lastEv: g.last ? JSON.parse(JSON.stringify(g.last)) : null};
    g.log.unshift({r: g.round, text: `Runde ${g.round} slut: ` + g.players.map((p, i) => `${p.name} +${res[i].score}`).join(', ')});
    const max = Math.max(...g.players.map(p => p.total));
    const leaders = g.players.map((p, i) => i).filter(i => g.players[i].total === max);
    if(max >= g.settings.target && leaders.length === 1){ g.phase = 'over'; g.winner = leaders[0]; return; }
    g.round += 1;
    g.starter = (g.starter + 1) % g.players.length;
    g.cur = g.starter;
    dealStart(g, rng || Math.random);
  }

  // Placering pr. spiller (indeks som players) efter total; delt placering ved lige total, vinderen er 1
  function placements(g){
    const P = g.players, order = P.map((p, i) => i).sort((a, b) => P[b].total - P[a].total || a - b);
    const out = []; let rank = 1;
    order.forEach((i, k) => { if(k > 0 && P[i].total < P[order[k - 1]].total) rank = k + 1; out[i] = i === g.winner ? 1 : Math.max(rank, 2); });
    return out;
  }

  /* ---------- Computeren ---------- */
  // Stigens værdi, hvis kortet c kom nu (specialkort ændrer ikke stigen). Styrt giver 0.
  function scoreAfter(p, c){
    if(c === 'J'){ const v = jokerValue(p); return v ? scoreOf(p.ladder.concat([{v}])) : ladderScore(p); }
    if(typeof c !== 'number') return ladderScore(p);
    if(fits(p, c)) return scoreOf(p.ladder.concat([{v: c}]));
    return p.shield ? ladderScore(p) : 0;
  }
  // Bliv ved, så længe stigens forventede værdi efter ét kort mere er større end nu.
  // Nye trin kan blive væltet af andre senere, og et brugt skjold er værd noget – derfor små rabatter.
  function botWantsDraw(g){
    const p = g.players[g.cur];
    if(!p.ladder.length || p.bridge) return true;      // med Bro kan næste tal ikke vælte stigen
    const pile = pileOf(g), tot = count(pile); if(!tot) return false;
    const now = ladderScore(p);
    let ev = 0;
    KEYS.forEach(k => {
      if(!pile[k]) return;
      const c = cardOf(k);
      let s = scoreAfter(p, c);
      if(s > now) s = now + (s - now) * 0.92;
      else if(p.shield && typeof c === 'number' && !fits(p, c)) s = now - 3;
      ev += pile[k] * s;
    });
    ev /= tot;
    // Ligger vi langt efter, tager vi lidt større chancer
    const lead = Math.max(...g.players.filter(q => q !== p).map(q => q.total));
    const push = lead - p.total > g.settings.target * 0.25 ? 1.08 : 1;
    return ev * push > now;
  }
  // Gennemsnitlig gevinst og chance for styrt, hvis spiller q fik ét tal mere (kun tal tæller)
  function numberOdds(g, q){
    const pile = pileOf(g); let n = 0, bad = 0, gain = 0;
    for(let v = 1; v <= TOP; v++){ const k = pile[v]; if(!k) continue; n += k; if(fits(q, v)) gain += k * (scoreOf(q.ladder.concat([{v}])) - ladderScore(q)); else bad += k; }
    return n ? {bad: bad / n, gain: gain / n} : {bad: 0, gain: 0};
  }
  // Hvor ondt et angreb gør på spiller i (jo større, jo bedre for os). Skjold gør angrebet værdiløst.
  function attackValue(g, card, i){
    const q = g.players[i], me = g.players[g.cur], lead = q.total + ladderScore(q) * 0.5;
    if(card === 'V') return q.shield ? 0.5 : ladderScore(q) - scoreOf(q.ladder.slice(0, -1)) + lead * 0.02;
    if(card === 'B') return q.shield ? -1 : ladderScore(q) - ladderScore(me) - 4 * fallChance(g, i);
    const o = numberOdds(g, q);
    return (q.shield ? 0 : o.bad * ladderScore(q)) - (1 - o.bad) * o.gain + lead * 0.01;
  }
  // Computerens mål for et angrebskort (-1 = smid kortet)
  function botTarget(g){
    const a = g.turn.act, card = a ? a.card : 'V';
    let best = -1, bestV = card === 'V' ? -Infinity : 0.5;
    targets(g).forEach(i => { const v = attackValue(g, card, i); if(v > bestV){ bestV = v; best = i; } });
    return best;
  }
  // Tager computeren kortet, den kigger på?
  function botTakePeek(g){
    const c = g.turn.peek, p = g.players[g.cur];
    if(typeof c !== 'number') return true;
    if(p.bridge) return !p.ladder.some(s => s.v === c);
    return fits(p, c) || p.shield;
  }

  const api = {TOP, COPIES, SPECIAL, LONG, LONG_BONUS, DEFAULTS, KEYS, fullDeck, count, cardName, newGame, top, ladderScore, scoreOf, ladderText, targets, fallChance, fits, jokerValue, bottom, pileOf, pending, canDraw, canStop, turnOver, activeCount, draw, act, hit, peekTake, peekDrop, stop, endTurn, ATTACK, NAMES, attackValue, botTakePeek, skipTurn, placements, scoreAfter, botWantsDraw, botTarget};
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stigen = api;
})(typeof self !== 'undefined' ? self : this);

/* Stigen – spilmotor. Ren og uden DOM, så den bruges af siden og af testene i Node.
   Kortspil for 2–8. I sin tur trækker man kort og bygger en stige: hvert tal skal være højere end
   trinnet under, ellers styrter stigen, og man får 0 i runden. Man kan stoppe når som helst og få
   summen af trinnene. Specialkort: Vælt (fjern det øverste trin på en andens stige), Skjold (redder
   dig én gang – fra et styrt eller et Vælt) og Joker (passer altid – ét trin over toppen).
   Tilstanden er JSON uden arrays i arrays, så den kan ligge direkte i Firestore. Bunken gemmes som antal
   pr. kort og trækkes tilfældigt i det øjeblik, man trækker – så ingen kan kigge i den. */
(function(root){
  'use strict';
  const TOP = 12;
  const COPIES = 5;                                   // 5 af hvert tal 1–12
  const SPECIAL = {V: 6, S: 5, J: 4};                 // Vælt, Skjold, Joker
  const LONG = 5, LONG_BONUS = 10;                    // stige med mindst 5 trin giver bonus
  const DEFAULTS = {target: 150};
  const KEYS = [...Array.from({length: TOP}, (_, i) => String(i + 1)), ...Object.keys(SPECIAL)];

  function fullDeck(){ const d = {}; KEYS.forEach(k => { d[k] = SPECIAL[k] != null ? SPECIAL[k] : COPIES; }); return d; }
  function emptyPile(){ const d = {}; KEYS.forEach(k => { d[k] = 0; }); return d; }
  function count(p){ return KEYS.reduce((s, k) => s + (p[k] || 0), 0); }
  function keyOf(c){ return String(c); }
  function cardOf(k){ return /^\d+$/.test(k) ? +k : k; }
  function cardName(c){ return c === 'V' ? 'Vælt' : c === 'S' ? 'Skjold' : c === 'J' ? 'Joker' : String(c); }

  function newGame(players, settings){
    return {
      players: players.map(p => ({name: p.name, bot: !!p.bot, total: 0, ladder: [], shield: false, done: false})),
      settings: Object.assign({}, DEFAULTS, settings || {}),
      deck: fullDeck(), discard: emptyPile(),
      round: 1, starter: 0, cur: 0, phase: 'turn',
      turn: freshTurn(), last: null, lastRound: null, log: [], winner: null, seq: 0
    };
  }
  function freshTurn(){ return {cards: 0, vaelt: false, fell: null, topped: false, skip: false}; }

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
  // Hvem kan rammes af et Vælt: andre med mindst ét trin i denne runde
  function targets(g){ return g.players.map((p, i) => i).filter(i => i !== g.cur && g.players[i].ladder.length > 0); }

  // Den bunke, der trækkes fra (er bunken tom, blandes de kasserede kort)
  function pileOf(g){ return count(g.deck) ? g.deck : g.discard; }
  // Chancen for at næste kort får stigen til at styrte (specialkort styrter aldrig)
  function fallChance(g, i){
    const p = g.players[i == null ? g.cur : i], pile = pileOf(g), tot = count(pile);
    if(!tot || !p.ladder.length) return 0;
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

  function canDraw(g){ return g.phase === 'turn' && !g.turn.vaelt && !g.turn.fell && !g.turn.topped; }
  function canStop(g){ return canDraw(g) && g.players[g.cur].ladder.length > 0; }
  // Turen er forbi og venter kun på endTurn (styrt eller toppen nået)
  function turnOver(g){ return g.phase === 'turn' && (!!g.turn.fell || g.turn.topped); }

  // Træk ét kort. Returnerer hændelsen {card, kind, ...}; g.last sættes, så tilskuere kan se den.
  //   step: nyt trin · fell: stigen styrtede · saved: skjoldet reddede et styrt · shield: fik skjold
  //   shield-extra: har allerede skjold (kortet smides) · vaelt: vælg et mål · vaelt-none: ingen at vælte
  function draw(g, rng){
    if(!canDraw(g)) return null;
    const p = g.players[g.cur], card = drawCard(g, rng);
    if(card == null){ g.turn.topped = true; return stamp(g, {card: null, kind: 'empty'}); }
    g.turn.cards += 1;
    if(card === 'J'){
      const v = jokerValue(p);
      if(!v){ discardCard(g, 'J'); return stamp(g, {card, kind: 'joker-none'}); }
      placeStep(p, {v, j: 1});
      if(p.ladder.length === TOP) g.turn.topped = true;
      return stamp(g, {card, kind: 'step', v, low: v < top(p) ? 1 : 0});
    }
    if(card === 'S'){
      if(p.shield){ discardCard(g, 'S'); return stamp(g, {card, kind: 'shield-extra'}); }
      p.shield = true; return stamp(g, {card, kind: 'shield'});
    }
    if(card === 'V'){
      const t = targets(g);
      if(!t.length){ discardCard(g, 'V'); return stamp(g, {card, kind: 'vaelt-none'}); }
      g.turn.vaelt = true;
      return stamp(g, {card, kind: 'vaelt', targets: t});
    }
    if(fits(p, card)){
      const low = p.ladder.length > 0 && card < bottom(p);
      placeStep(p, {v: card});
      if(p.ladder.length === TOP) g.turn.topped = true;
      return stamp(g, {card, kind: 'step', v: card, low: low ? 1 : 0});
    }
    discardCard(g, card);
    if(p.shield){
      p.shield = false; discardCard(g, 'S');
      g.log.unshift({r: g.round, text: `${p.name}s skjold reddede stigen fra et ${card}-tal`});
      return stamp(g, {card, kind: 'saved'});
    }
    g.turn.fell = {card, ladder: p.ladder.map(c => c.v), lost: ladderScore(p)};
    return stamp(g, {card, kind: 'fell', lost: ladderScore(p)});
  }
  function placeStep(p, s){ if(p.ladder.length && s.v < bottom(p)) p.ladder.unshift(s); else p.ladder.push(s); }
  function stamp(g, ev){ g.seq += 1; ev.seq = g.seq; ev.who = g.cur; g.last = ev; return ev; }

  // Brug et trukket Vælt på spiller ti
  function hit(g, ti){
    if(g.phase !== 'turn' || !g.turn.vaelt || !targets(g).includes(ti)) return null;
    const q = g.players[ti], me = g.players[g.cur].name;
    g.turn.vaelt = false;
    discardCard(g, 'V');
    if(q.shield){
      q.shield = false; discardCard(g, 'S');
      g.log.unshift({r: g.round, text: `${me} væltede mod ${q.name} – skjoldet tog det`});
      return stamp(g, {card: 'V', kind: 'hit-shield', target: ti});
    }
    const s = q.ladder.pop();
    discardStep(g, s);
    g.log.unshift({r: g.round, text: `${me} væltede ${q.name}s ${s.j ? 'joker (' + s.v + ')' : s.v}`});
    return stamp(g, {card: 'V', kind: 'hit', target: ti, v: s.v});
  }

  // Afslut turen (stop, styrt eller toppen nået). Går videre til næste spiller eller næste runde.
  function endTurn(g){
    if(g.phase !== 'turn' || g.turn.vaelt) return false;
    const p = g.players[g.cur];
    if(g.turn.fell){
      p.ladder.forEach(s => discardStep(g, s));
      g.log.unshift({r: g.round, text: `${p.name}s stige styrtede på et ${g.turn.fell.card}-tal${g.turn.fell.ladder.length ? ` (${g.turn.fell.ladder.join('-')})` : ''}`});
      p.ladder = [];
    }else if(g.turn.skip){
      g.log.unshift({r: g.round, text: `${p.name}: turen sprunget over (intet svar i 3 dage)`});
    }else if(p.ladder.length){
      g.log.unshift({r: g.round, text: `${p.name} stoppede med ${ladderScore(p)} (${ladderText(p.ladder)})`});
    }
    p.done = true;
    g.turn = freshTurn();
    const n = g.players.length;
    for(let k = 1; k <= n; k++){
      const i = (g.cur + k) % n;
      if(!g.players[i].done){ g.cur = i; return true; }
    }
    endRound(g);
    return true;
  }
  // Spring en spiller over (online efter 3 dage): stigen, de måtte have, bliver stående
  function skipTurn(g){ if(g.phase !== 'turn') return false; if(g.turn.vaelt){ g.turn.vaelt = false; discardCard(g, 'V'); } g.turn.skip = true; g.turn.fell = null; return endTurn(g); }

  function endRound(g){
    const res = g.players.map(p => ({ladder: p.ladder.map(s => s.j ? {v: s.v, j: 1} : {v: s.v}), score: ladderScore(p)}));
    g.players.forEach((p, i) => { p.total += res[i].score; p.ladder.forEach(s => discardStep(g, s)); p.ladder = []; p.done = false; });
    g.lastRound = {round: g.round, res};
    g.log.unshift({r: g.round, text: `Runde ${g.round} slut: ` + g.players.map((p, i) => `${p.name} +${res[i].score}`).join(', ')});
    const max = Math.max(...g.players.map(p => p.total));
    const leaders = g.players.map((p, i) => i).filter(i => g.players[i].total === max);
    if(max >= g.settings.target && leaders.length === 1){ g.phase = 'over'; g.winner = leaders[0]; return; }
    g.round += 1;
    g.starter = (g.starter + 1) % g.players.length;
    g.cur = g.starter;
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
    if(!p.ladder.length) return true;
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
  // Vælt den, der står bedst: total plus stigen nu (skjolde undgås)
  function botTarget(g){
    const val = i => { const q = g.players[i]; return (q.shield ? -1000 : 0) + q.total + ladderScore(q) * 1.5; };
    return targets(g).sort((a, b) => val(b) - val(a))[0];
  }

  const api = {TOP, COPIES, SPECIAL, LONG, LONG_BONUS, DEFAULTS, KEYS, fullDeck, count, cardName, newGame, top, ladderScore, scoreOf, ladderText, targets, fallChance, fits, jokerValue, bottom, pileOf, canDraw, canStop, turnOver, draw, hit, endTurn, skipTurn, placements, scoreAfter, botWantsDraw, botTarget};
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stigen = api;
})(typeof self !== 'undefined' ? self : this);

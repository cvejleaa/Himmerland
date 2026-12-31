/* Raflebæger-lyd, regnet ud sample for sample (ingen lydfiler).
   Hver terning, der rammer bægerets væg, sætter tre ting i svingninger: selve terningen (kort, lyst klik),
   bægerets hule krop (dybere "tonk", dæmpet af læderet) og – når bægeret slås i bordet eller terningerne
   trilles ud – bordpladen (dyb dunk). Rystelserne kommer i et frem-og-tilbage-mønster, terningerne
   rammer lidt forskudt og hopper et par gange, og de klikker også mod hinanden. Mellem slagene glider de
   hen ad væggen (en svag susen).

   Rafle.render(sampleRate, {ms, dice, end}) giver en Float32Array (bruges også til test i Node).
   Rafle.buffer(audioCtx, {ms, dice, end}) giver en AudioBuffer, der kan spilles med det samme.
   end: 'slam' (bægeret slås i bordet, som i Mexico), 'throw' (terningerne trilles ud på bordet) eller 'none'. */
(function(root){
  'use strict';
  const R = Math.random;
  const rnd = (a, b) => a + R() * (b - a);

  // Dæmpet sinus lagt oven i d fra sample s: amp · e^(−t/decay) · sin(2πft + φ)
  function mode(d, sr, s, f, amp, decay, phase){
    if(s < 0 || s >= d.length || f >= sr / 2) return;
    const n = Math.min(d.length - s, Math.ceil(decay * sr * 6.9));
    const w = 2 * Math.PI * f / sr, c = Math.cos(w), sn = Math.sin(w), k = Math.exp(-1 / (decay * sr));
    let a = amp, x = Math.sin(phase), y = Math.cos(phase);
    for(let i = 0; i < n; i++){
      d[s + i] += a * x;
      const nx = x * c + y * sn; y = y * c - x * sn; x = nx;
      a *= k;
    }
  }
  // Kort støjstød – selve "anslaget"
  function burst(d, sr, s, amp, tau){
    if(s < 0) return;
    const n = Math.min(d.length - s, Math.ceil(tau * sr * 6));
    const k = Math.exp(-1 / (tau * sr));
    let a = amp, prev = 0;
    for(let i = 0; i < n; i++){ const w = R() * 2 - 1; d[s + i] += a * (w - prev * 0.5); prev = w; a *= k; }
  }

  // Bægeret: en hul læderkop. Faste svingninger for hele lyden, så det lyder som ét og samme bæger.
  function makeCup(){
    const base = rnd(215, 260);
    return [1, 1.72, 2.65, 3.9, 5.6, 8.1].map((r, i) => ({
      f: base * r * rnd(0.97, 1.03),
      a: [0.55, 0.65, 0.5, 0.36, 0.24, 0.14][i],
      dec: [0.032, 0.026, 0.021, 0.016, 0.012, 0.008][i]
    }));
  }
  // En terning (plastik/ben): få, lyse svingninger, der dør hurtigt
  function makeDie(){
    const f0 = rnd(2500, 3600);
    return [1, 1.53, 2.08, 2.74].map((r, i) => ({f: f0 * r * rnd(0.98, 1.02), a: [0.5, 0.36, 0.24, 0.14][i], dec: rnd(0.003, 0.0065)}));
  }
  const TABLE = [{f: 105, a: 0.9, dec: 0.085}, {f: 182, a: 0.7, dec: 0.06}, {f: 310, a: 0.45, dec: 0.04}, {f: 540, a: 0.3, dec: 0.025}, {f: 920, a: 0.18, dec: 0.014}];

  function ring(d, sr, s, modes, amp, spread){
    for(const m of modes) mode(d, sr, s, m.f * (spread ? rnd(1 - spread, 1 + spread) : 1), amp * m.a * rnd(0.65, 1.15), m.dec, R() * 6.283);
  }
  const dieHit = (d, sr, s, die, amp) => { burst(d, sr, s, amp * 0.45, 0.00035); ring(d, sr, s, die, amp, 0.02); };
  const cupHit = (d, sr, s, cup, amp) => { burst(d, sr, s, amp * 0.25, 0.0008); ring(d, sr, s, cup, amp, 0.015); };
  const tableHit = (d, sr, s, amp) => { burst(d, sr, s, amp * 0.35, 0.0012); ring(d, sr, s, TABLE, amp, 0.04); };

  // Simpelt lavpas (én pol) – læderet tager toppen af lyden inde fra bægeret
  function lowpass(d, sr, fc){
    const a = 1 - Math.exp(-2 * Math.PI * fc / sr);
    let y = 0;
    for(let i = 0; i < d.length; i++){ y += a * (d[i] - y); d[i] = y; }
  }

  function render(sr, o){
    o = o || {};
    const ms = Math.max(200, o.ms || 650), n = Math.max(1, Math.min(6, o.dice || 2)), end = o.end || 'throw';
    const shakeLen = ms / 1000;
    const total = shakeLen + (end === 'none' ? 0.15 : 0.75);
    const len = Math.ceil(total * sr);
    const inside = new Float32Array(len);   // det, der sker inde i bægeret (dæmpes)
    const out = new Float32Array(len);      // bordet og terninger i det fri
    const S = t => Math.round(t * sr);
    const cup = makeCup();
    const dice = Array.from({length: n}, makeDie);
    const many = 0.55 + 0.45 / Math.sqrt(n);   // flere terninger: hver lidt svagere, så det samlet ikke bliver for højt

    // Rystelserne: frem og tilbage, lidt uregelmæssigt, med et kraftigere slag i den ene retning
    let t = 0.015, j = 0;
    const strokes = [];
    while(t < shakeLen - 0.05){ strokes.push(t); t += rnd(0.1, 0.13); j++; }
    strokes.forEach((T, j) => {
      const ramp = j === 0 ? 0.6 : 1;
      const S0 = (j % 2 ? 0.72 : 1) * rnd(0.85, 1.1) * ramp * many;
      const next = (strokes[j + 1] || T + 0.115) - T;
      dice.forEach(die => {
        // hovedslaget mod væggen og et par hurtige hop
        let at = T + rnd(0, 0.025), a = S0 * rnd(0.55, 1);
        cupHit(inside, sr, S(at), cup, a * 0.6);
        dieHit(inside, sr, S(at), die, a * 0.55);
        const bounces = 1 + Math.floor(R() * 3);
        for(let b = 0; b < bounces; b++){
          at += rnd(0.007, 0.018); a *= rnd(0.35, 0.55);
          cupHit(inside, sr, S(at), cup, a * 0.45);
          dieHit(inside, sr, S(at), die, a * 0.6);
        }
        // så tumler terningen rundt i bægeret, indtil næste rystelse: spredte, svagere slag
        const tumbles = 2 + Math.floor(R() * 3);
        for(let b = 0; b < tumbles; b++){
          const tt = T + rnd(0.035, next * 0.95), aa = S0 * rnd(0.12, 0.32);
          if(R() < 0.6) cupHit(inside, sr, S(tt), cup, aa * 0.55);
          dieHit(inside, sr, S(tt), die, aa * 0.6);
        }
      });
      // terningerne slår mod hinanden
      if(n > 1){
        const k = 1 + Math.floor(R() * Math.min(4, n));
        for(let i = 0; i < k; i++) dieHit(inside, sr, S(T + rnd(0.004, 0.06)), dice[Math.floor(R() * n)], S0 * rnd(0.15, 0.35));
      }
    });
    // Susen: terningerne glider langs væggen mellem slagene
    {
      let lp1 = 0, lp2 = 0;
      const a1 = 1 - Math.exp(-2 * Math.PI * 2200 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 500 / sr);
      const sEnd = Math.min(len, S(shakeLen));
      let si = 0;
      for(let i = 0; i < sEnd; i++){
        const tt = i / sr;
        while(si < strokes.length - 1 && strokes[si + 1] <= tt) si++;
        const T0 = strokes[si] || 0, T1 = strokes[si + 1] || (T0 + 0.13);
        const ph = Math.max(0, Math.min(1, (tt - T0) / (T1 - T0)));
        const env = (0.35 + 0.65 * Math.sin(Math.PI * ph)) * 0.075 * Math.sqrt(n / 2);
        const w = R() * 2 - 1;
        lp1 += a1 * (w - lp1); lp2 += a2 * (lp1 - lp2);
        inside[i] += (lp1 - lp2) * env;   // båndpas ca. 500–2200 Hz
      }
    }

    const te = shakeLen;
    if(end === 'slam'){
      // Bægeret vendes og slås i bordet: dyb dunk, bægerets krop klinger, terningerne falder på plads inde i det
      tableHit(out, sr, S(te), 1.0);
      cupHit(out, sr, S(te), cup, 0.75);
      cupHit(out, sr, S(te + 0.004), cup, 0.3);
      dice.forEach((die, i) => {
        let at = te + rnd(0.006, 0.03), a = rnd(0.45, 0.7) * many;
        const k = 3 + Math.floor(R() * 3);
        for(let b = 0; b < k; b++){
          cupHit(inside, sr, S(at), cup, a * 0.4);
          dieHit(inside, sr, S(at), die, a * 0.6);
          at += [0.045, 0.03, 0.02, 0.013, 0.009, 0.006][b] * rnd(0.85, 1.15); a *= rnd(0.45, 0.6);
        }
      });
    }else if(end === 'throw'){
      // Terningerne trilles ud: hver lander, hopper tættere og tættere og vipper til sidst på plads
      dice.forEach((die, i) => {
        let at = te + 0.03 + i * rnd(0.028, 0.05), a = rnd(0.6, 0.85) * many;
        const gaps = [0.08, 0.055, 0.038, 0.026, 0.017, 0.011];
        tableHit(out, sr, S(at), a * 0.55); dieHit(out, sr, S(at), die, a);
        for(const g of gaps){
          at += g * rnd(0.85, 1.15); a *= rnd(0.55, 0.68);
          tableHit(out, sr, S(at), a * 0.45); dieHit(out, sr, S(at), die, a);
        }
        for(let k = 0; k < 3; k++){ at += rnd(0.007, 0.011); dieHit(out, sr, S(at), die, a * 0.25); }
      });
      // et par klik, når terninger støder ind i hinanden på bordet
      if(n > 1) for(let k = 0; k < n; k++) dieHit(out, sr, S(te + rnd(0.08, 0.3)), dice[Math.floor(R() * n)], rnd(0.08, 0.18));
    }

    lowpass(inside, sr, 2900); lowpass(inside, sr, 2900);
    let peak = 0;
    for(let i = 0; i < len; i++){ out[i] += inside[i] * 1.25; const v = Math.abs(out[i]); if(v > peak) peak = v; }
    // Normalisering og blød begrænsning, så lyden er lige høj uanset antal terninger
    const g = peak > 0 ? 0.9 / peak : 1;
    for(let i = 0; i < len; i++){ const x = out[i] * g * 1.3; out[i] = Math.tanh(x) / Math.tanh(1.3); }
    // Blød indtoning de første millisekunder
    for(let i = 0; i < Math.min(len, 64); i++) out[i] *= i / 64;
    return out;
  }

  function buffer(ctx, o){
    const data = render(ctx.sampleRate, o);
    const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
    if(b.copyToChannel) b.copyToChannel(data, 0); else b.getChannelData(0).set(data);
    return b;
  }
  // Spil raflelyden gennem dest (fx en kompressor). Starter ved tidspunktet at (AudioContext-tid).
  function play(ctx, dest, o, at, gain){
    const src = ctx.createBufferSource(); src.buffer = buffer(ctx, o);
    const g = ctx.createGain(); g.gain.value = gain == null ? 0.8 : gain;
    src.connect(g).connect(dest || ctx.destination);
    src.start(at || ctx.currentTime);
    return src;
  }

  const api = {render, buffer, play};
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rafle = api;
})(typeof window !== 'undefined' ? window : this);

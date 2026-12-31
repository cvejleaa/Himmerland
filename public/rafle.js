/* Raflebæger-lyd, regnet ud sample for sample (ingen lydfiler).
   Hvert slag er et kort støjstød sendt gennem en håndfuld resonansfiltre – ikke rene toner – og
   klangen trækkes tilfældigt for hvert slag, fordi en terning aldrig rammer helt ens (hjørne, kant,
   flade). Det giver klik og klak i stedet for pling.
   - Terning mod terning: hårdt, lyst klak (2–7 kHz, dør på et par millisekunder).
   - Terning mod bægeret: i et læderbæger en dæmpet, dyb dunk uden tone; i et plastbæger lidt klang.
   - Terning mod bordet: dunk fra bordpladen plus terningens klak; til sidst vipper den sig til ro med
     en række stadig hurtigere, svagere klik.
   Rystelserne er menneskelige: lidt ujævnt tempo og kraft, med flest slag lige når bægeret vender.
   Et lille rum (korte refleksioner) lægges på til sidst.

   Rafle.render(sampleRate, {ms, dice, end, cup}) giver en Float32Array (bruges også til test i Node).
   Rafle.buffer(audioCtx, opts) giver en AudioBuffer; Rafle.play(ctx, dest, opts, at, gain) spiller den.
   end: 'slam' (bægeret slås i bordet, som i Mexico), 'throw' (terningerne trilles ud) eller 'none'.
   cup: 'laeder' (standard) eller 'plast'. */
(function(root){
  'use strict';
  const R = Math.random;
  const rnd = (a, b) => a + R() * (b - a);
  const pick = a => a[Math.floor(R() * a.length)];

  // Ét slag: støjstød (anslaget) gennem et sæt båndpasfiltre (klangen), lagt oven i d fra sample s.
  // bands: [{f, q, g}] · tau: hvor hurtigt anslaget dør (s) · dur: hvor længe der regnes (s)
  const scratch = new Float32Array(8192);
  function hit(d, sr, s, amp, bands, tau, dur, lp){
    if(s < 0 || s >= d.length || amp < 0.002) return;
    const n = Math.min(d.length - s, Math.ceil(dur * sr), scratch.length);
    const k = Math.exp(-1 / (tau * sr));
    let a = amp;
    for(let i = 0; i < n; i++){ scratch[i] = a * (R() * 2 - 1); a *= k; }
    for(const b of bands){
      if(b.f >= sr * 0.45) continue;
      // RBJ-båndpas med 0 dB top
      const w = 2 * Math.PI * b.f / sr, al = Math.sin(w) / (2 * b.q), a0 = 1 + al;
      const b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      const g = b.g;
      for(let i = 0; i < n; i++){
        const x = scratch[i], y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        d[s + i] += g * y;
      }
    }
    if(lp){ // lidt af selve stødet direkte med (det "tørre" klik), lavpasfiltreret
      const al = 1 - Math.exp(-2 * Math.PI * lp / sr); let y = 0;
      for(let i = 0; i < Math.min(n, Math.ceil(tau * sr * 5)); i++){ y += al * (scratch[i] - y); d[s + i] += y * 0.5; }
    }
  }

  // Klangene – trukket på ny for hvert slag
  const dieBands = (bright) => {
    const f0 = rnd(1900, 3000) * (bright || 1);
    return [{f: f0, q: rnd(6, 12), g: 1}, {f: f0 * rnd(1.4, 1.7), q: rnd(8, 14), g: 0.8}, {f: f0 * rnd(2.0, 2.5), q: rnd(8, 16), g: 0.6}, {f: f0 * rnd(2.8, 3.4), q: rnd(6, 12), g: 0.4}];
  };
  const leatherBands = () => [{f: rnd(150, 230), q: rnd(1.2, 2), g: 1.6}, {f: rnd(320, 480), q: rnd(1.5, 2.5), g: 1}, {f: rnd(700, 1000), q: rnd(1.5, 3), g: 0.45}];
  const plastBands = (cupF) => [{f: rnd(180, 260), q: 1.6, g: 1.1}, {f: cupF[0] * rnd(0.96, 1.04), q: rnd(10, 18), g: 0.7}, {f: cupF[1] * rnd(0.96, 1.04), q: rnd(10, 18), g: 0.5}, {f: cupF[2] * rnd(0.95, 1.05), q: rnd(8, 14), g: 0.35}];
  const tableBands = () => [{f: rnd(85, 120), q: rnd(1.5, 2.5), g: 1.8}, {f: rnd(170, 240), q: rnd(2, 3.5), g: 1.1}, {f: rnd(380, 560), q: rnd(2, 4), g: 0.5}];

  // Små rum-refleksioner (fire kamfiltre og to allpas – en lille stue)
  function room(d, sr, wet){
    const out = new Float32Array(d.length);
    const combs = [0.0231, 0.0277, 0.0313, 0.0359].map(t => ({buf: new Float32Array(Math.round(t * sr)), i: 0, lp: 0}));
    const fb = 0.62, damp = 0.35;
    for(let n = 0; n < d.length; n++){
      let s = 0; const x = d[n] * 0.25;
      for(const c of combs){ const y = c.buf[c.i]; c.lp = y * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; s += y; }
      out[n] = s;
    }
    for(const t of [0.005, 0.0017]){
      const buf = new Float32Array(Math.round(t * sr)); let i = 0; const g = 0.5;
      for(let n = 0; n < out.length; n++){ const b = buf[i], x = out[n], y = -g * x + b; buf[i] = x + g * y; i = (i + 1) % buf.length; out[n] = y; }
    }
    for(let n = 0; n < d.length; n++) d[n] += out[n] * wet;
  }
  function lowpass(d, sr, fc){
    const a = 1 - Math.exp(-2 * Math.PI * fc / sr); let y = 0;
    for(let i = 0; i < d.length; i++){ y += a * (d[i] - y); d[i] = y; }
  }

  function render(sr, o){
    o = o || {};
    const ms = Math.max(200, o.ms || 650), n = Math.max(1, Math.min(6, o.dice || 2)), end = o.end || 'throw';
    const plast = o.cup === 'plast';
    const shakeLen = ms / 1000;
    const total = shakeLen + (end === 'none' ? 0.2 : 0.85);
    const len = Math.ceil(total * sr);
    const inside = new Float32Array(len), out = new Float32Array(len);
    const S = t => Math.round(t * sr);
    const many = 0.5 + 0.5 / Math.sqrt(n);
    const cupF = [rnd(900, 1100), rnd(1500, 1800), rnd(2400, 2900)];
    const wall = (t, a) => {
      if(plast) hit(inside, sr, S(t), a, plastBands(cupF), rnd(0.0006, 0.0012), 0.05, 0);
      else hit(inside, sr, S(t), a * 1.2, leatherBands(), rnd(0.0015, 0.003), 0.04, 900);
    };
    const clack = (buf, t, a, bright) => hit(buf, sr, S(t), a, dieBands(bright), rnd(0.00015, 0.0004), 0.014, 5000);
    const tableThud = (t, a) => hit(out, sr, S(t), a, tableBands(), rnd(0.001, 0.0025), 0.12, 700);

    // Rystelserne: tempoet varierer lidt, kraften svinger, og første slag er blødere
    const strokes = [];
    let t = 0.012, period = rnd(0.105, 0.13);
    while(t < shakeLen - 0.045){ strokes.push(t); period *= rnd(0.93, 1.07); period = Math.max(0.09, Math.min(0.15, period)); t += period * rnd(0.9, 1.1); }
    strokes.forEach((T, j) => {
      const next = (strokes[j + 1] || T + period) - T;
      const force = (j === 0 ? 0.55 : 1) * (j % 2 ? rnd(0.6, 0.8) : rnd(0.9, 1.1)) * many;
      for(let di = 0; di < n; di++){
        // terningen rammer væggen, når bægeret vender, og hopper et par gange
        let at = T + Math.abs(rnd(-0.012, 0.03)), a = force * rnd(0.5, 1);
        wall(at, a * 0.9); clack(inside, at + rnd(0, 0.001), a * 0.55);
        const b = 1 + Math.floor(R() * 3);
        for(let k = 0; k < b; k++){
          at += rnd(0.006, 0.02); a *= rnd(0.3, 0.55);
          if(R() < 0.7) wall(at, a * 0.8);
          clack(inside, at, a * 0.6);
        }
        // terning mod terning – det lyse klak, man hører mest
        if(n > 1 && R() < 0.7) clack(inside, T + rnd(0.003, 0.04), force * rnd(0.35, 0.75), 1.15);
        // tumlen rundt indtil næste vending: spredte, svage slag
        const tumb = Math.floor(rnd(1, 4));
        for(let k = 0; k < tumb; k++){
          const tt = T + rnd(0.03, next * 0.97), aa = force * rnd(0.08, 0.25);
          if(R() < 0.5) wall(tt, aa); else clack(inside, tt, aa * 0.8);
        }
      }
    });
    // svag susen, når terningerne glider langs væggen (båndpas ca. 400–1800 Hz)
    {
      let l1 = 0, l2 = 0, si = 0;
      const a1 = 1 - Math.exp(-2 * Math.PI * 1800 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 400 / sr);
      const sEnd = Math.min(len, S(shakeLen));
      for(let i = 0; i < sEnd; i++){
        const tt = i / sr;
        while(si < strokes.length - 1 && strokes[si + 1] <= tt) si++;
        const T0 = strokes[si] || 0, T1 = strokes[si + 1] || T0 + period;
        const ph = Math.max(0, Math.min(1, (tt - T0) / (T1 - T0)));
        const env = (0.3 + 0.7 * Math.sin(Math.PI * ph)) * 0.02 * Math.sqrt(n / 2);
        const w = R() * 2 - 1; l1 += a1 * (w - l1); l2 += a2 * (l1 - l2);
        inside[i] += (l1 - l2) * env;
      }
    }

    // En terning, der vipper sig til ro: stadig hurtigere og svagere klik
    const wobble = (buf, at, a) => {
      let g = rnd(0.022, 0.032);
      for(let k = 0; k < 8 && a > 0.01; k++){ at += g; g *= rnd(0.68, 0.8); a *= rnd(0.7, 0.82); clack(buf, at, a); if(buf === out && R() < 0.5) tableThud(at, a * 0.3); }
    };
    const te = shakeLen;
    if(end === 'slam'){
      // bægeret vendes og slås i bordet: dyb dunk og et lædersmæld; terningerne falder på plads indeni
      tableThud(te, 1.1);
      hit(out, sr, S(te), 0.7, [{f: rnd(500, 700), q: 1.2, g: 1}, {f: rnd(1200, 1600), q: 1.5, g: 0.6}], 0.0015, 0.04, 2500);
      for(let di = 0; di < n; di++){
        let at = te + rnd(0.004, 0.02), a = rnd(0.45, 0.7) * many;
        const gaps = [0.05, 0.034, 0.022, 0.014];
        for(let k = 0; k < gaps.length; k++){
          wall(at, a * 0.8); clack(inside, at, a * 0.6);
          at += gaps[k] * rnd(0.8, 1.2); a *= rnd(0.45, 0.6);
        }
        wobble(inside, at, a * 0.8);
      }
    }else if(end === 'throw'){
      // terningerne trilles ud: hver lander, slår et par kolbøtter og vipper sig til ro
      for(let di = 0; di < n; di++){
        let at = te + 0.03 + di * rnd(0.025, 0.05) + rnd(0, 0.02), a = rnd(0.6, 0.85) * many;
        tableThud(at, a * 0.8); clack(out, at, a);
        const hops = 2 + Math.floor(R() * 3);
        let gap = rnd(0.06, 0.09);
        for(let k = 0; k < hops; k++){
          at += gap; gap *= rnd(0.6, 0.78); a *= rnd(0.5, 0.68);
          tableThud(at, a * 0.6); clack(out, at, a);
          if(R() < 0.4) clack(out, at + rnd(0.004, 0.012), a * 0.4);   // kanten slår ned lige efter
        }
        wobble(out, at, a * 0.9);
      }
      if(n > 1) for(let k = 0; k < Math.ceil(n / 2); k++) clack(out, te + rnd(0.1, 0.35), rnd(0.06, 0.16), 1.15);
    }

    lowpass(inside, sr, plast ? 5000 : 3600);
    for(let i = 0; i < len; i++) out[i] += inside[i] * (plast ? 1 : 1.2);
    room(out, sr, 0.22);
    // fjern jævnstrøm/rumlen under 40 Hz
    { const a = Math.exp(-2 * Math.PI * 40 / sr); let px = 0, py = 0; for(let i = 0; i < len; i++){ const x = out[i]; py = a * (py + x - px); px = x; out[i] = py; } }
    let peak = 0; for(let i = 0; i < len; i++){ const v = Math.abs(out[i]); if(v > peak) peak = v; }
    const g = peak > 0 ? 0.9 / peak : 1;
    for(let i = 0; i < len; i++){ const x = out[i] * g * 1.4; out[i] = Math.tanh(x) / Math.tanh(1.4); }
    for(let i = 0; i < Math.min(len, 64); i++) out[i] *= i / 64;
    for(let i = 0; i < Math.min(len, 2000); i++) out[len - 1 - i] *= i / 2000;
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

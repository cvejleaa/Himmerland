/* Online-laget til terningspillene: login, spil i skyen, historik, statistik og push.
   Bruges af spil.html (lobbyen) og af mexico.html/10000.html i online-tilstand (?spil=ID).
   Alt går gennem et lille "backend"-lag, så testene kan bytte Firebase ud med en attrap
   (window.__onlineBackend). Firebase indlæses først når Online.init() kaldes. */
(function(){
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const COL = {users: 'brugere', games: 'terningspil', settings: 'indstillinger', sudoku: 'sudokuResultater', baner: 'sudokuBaner', baneTider: 'sudokuBaneTider', birdie: 'birdieDag', chip: 'chipDag'};
  const SKIP_AFTER_MS = 3 * 24 * 3600 * 1000;   // efter 3 dage kan de andre springe turen over

  /* ---------- Firebase-backend ---------- */
  function firebaseBackend(){
    let app, auth, db, fs, authMod, msgMod, messaging = null;
    const conv = d => d ? d : null;
    return {
      async init(cfg){
        const [{initializeApp}, fsMod, aMod] = await Promise.all([
          import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js'), import(SDK + 'firebase-auth.js')]);
        fs = fsMod; authMod = aMod;
        app = initializeApp(cfg);
        auth = aMod.getAuth(app);
        db = cfg.databaseId ? fs.getFirestore(app, cfg.databaseId) : fs.getFirestore(app);
        try{ await aMod.setPersistence(auth, aMod.browserLocalPersistence); }catch(e){}
        try{ await aMod.getRedirectResult(auth); }catch(e){ console.warn('redirect-login', e); }
      },
      auth: {
        onChange(cb){ return authMod.onAuthStateChanged(auth, u => cb(u ? {uid: u.uid, navn: u.displayName || '', email: u.email || ''} : null)); },
        async google(){
          const p = new authMod.GoogleAuthProvider();
          try{ await authMod.signInWithPopup(auth, p); }
          catch(e){
            // Omdirigering via Firebases domæne mister sin tilstand i indlejrede browsere (Messenger, Facebook, Instagram),
            // så der kastes en forklarende fejl i stedet – lobbyen beder om at åbne siden i den rigtige browser
            if(e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request'){ const x = new Error('Login-vinduet blev lukket'); x.code = 'auth/popup-closed-by-user'; throw x; }
            if(['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)){ const x = new Error('Popup blokeret'); x.code = 'auth/popup-blocked'; throw x; }
            throw e;
          }
        },
        emailIn(e, p){ return authMod.signInWithEmailAndPassword(auth, e, p); },
        async emailUp(e, p, navn){ const c = await authMod.createUserWithEmailAndPassword(auth, e, p); if(navn) await authMod.updateProfile(c.user, {displayName: navn}); },
        reset(e){ return authMod.sendPasswordResetEmail(auth, e); },
        out(){ return authMod.signOut(auth); },
      },
      db: {
        ref(path){ const parts = path.split('/'); return fs.doc(db, ...parts); },
        async get(path){ const s = await fs.getDoc(this.ref(path)); return s.exists() ? s.data() : null; },
        set(path, data, opts){ return fs.setDoc(this.ref(path), data, opts && opts.merge ? {merge: true} : undefined); },
        update(path, data){ return fs.updateDoc(this.ref(path), data); },
        async txn(path, fn){
          return fs.runTransaction(db, async t => {
            const s = await t.get(this.ref(path));
            const next = fn(s.exists() ? s.data() : null);
            if(next === undefined) return false;
            t.set(this.ref(path), next);
            return true;
          });
        },
        watch(path, cb){ return fs.onSnapshot(this.ref(path), s => cb(s.exists() ? s.data() : null), e => console.warn('watch', e)); },
        // field kan være et feltnavn eller en liste af [felt, op, værdi]
        q(col, field, op, value){
          const filters = Array.isArray(field) ? field : field ? [[field, op, value]] : [];
          return fs.query(fs.collection(db, col), ...filters.map(f => fs.where(f[0], f[1], f[2])));
        },
        async list(col, field, op, value){
          const s = await fs.getDocs(this.q(col, field, op, value)); return s.docs.map(d => Object.assign({id: d.id}, d.data()));
        },
        watchList(col, field, op, value, cb){
          return fs.onSnapshot(this.q(col, field, op, value), s => cb(s.docs.map(d => Object.assign({id: d.id}, d.data()))), e => console.warn('watchList', e));
        },
        // Som watchList, men kun svar fra serveren: telefonens lokale kopi kan være forældet, fx når appen
        // har ligget åben natten over og endnu ikke er kommet på nettet igen
        watchListFresh(col, field, op, value, cb){
          return fs.onSnapshot(this.q(col, field, op, value), {includeMetadataChanges: true}, s => { if(s.metadata.fromCache) return; cb(s.docs.map(d => Object.assign({id: d.id}, d.data()))); }, e => console.warn('watchListFresh', e));
        },
        newId(){ return fs.doc(fs.collection(db, COL.games)).id; },
      },
      push: {
        async supported(){
          try{ msgMod = msgMod || await import(SDK + 'firebase-messaging.js'); return await msgMod.isSupported(); }catch(e){ return false; }
        },
        async token(cfg){
          if(!(await this.supported()) || !cfg.vapidKey) return null;
          messaging = messaging || msgMod.getMessaging(app);
          // Eget scope, så push-workeren ikke skubber offline-workeren (sw.js, scope /) ud – samme scope som Firebase selv bruger
          const reg = await navigator.serviceWorker.register('firebase-messaging-sw.js', {scope: '/firebase-cloud-messaging-push-scope'});
          await navigator.serviceWorker.ready.catch(() => {});
          return msgMod.getToken(messaging, {vapidKey: cfg.vapidKey, serviceWorkerRegistration: reg});
        },
        onMessage(cb){ if(messaging && msgMod) msgMod.onMessage(messaging, cb); },
      },
    };
  }

  /* ---------- Fælles lag ---------- */
  const Online = {
    SKIP_AFTER_MS,
    backend: null, user: null, profile: null, cfg: null,
    _authCbs: [], _ready: null,

    init(){
      if(this._ready) return this._ready;
      this.cfg = window.FIREBASE_CONFIG || null;
      this.backend = window.__onlineBackend || firebaseBackend();
      this._ready = (async () => {
        if(!window.__onlineBackend && !this.cfg) throw new Error('Ingen Firebase-config');
        await this.backend.init(this.cfg);
        await new Promise(resolve => {
          let first = true;
          this.backend.auth.onChange(async u => {
            this.user = u; this.profileError = null;
            if(u){
              // Kan profilen ikke gemmes (regler, netværk, blokering), skal lobbyen stadig vises – med fejlen
              try{ this.profile = await this.ensureProfile(u); }
              catch(e){ console.warn('profil', e); this.profileError = e; this.profile = {uid: u.uid, navn: this.shortName(u.navn || u.email || 'Spiller'), email: u.email || '', tokens: []}; }
            }
            else this.profile = null;
            this._authCbs.forEach(cb => { try{ cb(this.user, this.profile); }catch(e){ console.error(e); } });
            if(first){ first = false; resolve(); }
          });
        });
        return this;
      })();
      return this._ready;
    },
    onAuth(cb){ this._authCbs.push(cb); if(this._ready && this.user !== undefined) cb(this.user, this.profile); },

    // Navne må højst være 20 tegn (reglerne afviser længere) – Google-navne kan være lange
    shortName(s){ s = String(s || '').trim(); if(s.includes('@')) s = s.split('@')[0]; return s.slice(0, 20).trim() || 'Spiller'; },
    async ensureProfile(u){
      const path = `${COL.users}/${u.uid}`;
      const cur = await this.backend.db.get(path);
      const navn = this.shortName((cur && cur.navn) || u.navn || u.email || 'Spiller');
      const data = {navn, email: u.email || '', sidstSet: Date.now()};
      if(!cur) data.oprettet = Date.now();
      await this.backend.db.set(path, data, {merge: true});
      return Object.assign({uid: u.uid, tokens: []}, cur || {}, data);
    },
    async setName(navn){
      navn = this.shortName(navn); if(!navn) return;
      await this.backend.db.update(`${COL.users}/${this.user.uid}`, {navn});
      this.profile.navn = navn;
    },
    signInGoogle(){ return this.backend.auth.google(); },
    signInEmail(e, p){ return this.backend.auth.emailIn(e, p); },
    signUpEmail(e, p, navn){ return this.backend.auth.emailUp(e, p, navn); },
    resetPassword(e){ return this.backend.auth.reset(e); },
    signOut(){ return this.backend.auth.out(); },

    /* ---- venner og spil ---- */
    watchUsers(cb){ return this.backend.db.watchList(COL.users, null, null, null, us => cb(us.map(u => ({uid: u.id, navn: u.navn || '?'})).sort((a, b) => a.navn.localeCompare(b.navn, 'da')))); },
    async allUsers(){ const us = await this.backend.db.list(COL.users); return us.map(u => ({uid: u.id, navn: u.navn || '?'})).sort((a, b) => a.navn.localeCompare(b.navn, 'da')); },

    makeCode(){ const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const b = new Uint32Array(6); crypto.getRandomValues(b); for(const x of b) s += A[x % A.length]; return s; },

    // Opretter et spil i venteposition. spillere: [{uid, navn}] – ejeren er altid med
    async createGame(type, settings, spillere){
      const me = {uid: this.user.uid, navn: this.profile.navn};
      const list = [me].concat((spillere || []).filter(p => p.uid !== me.uid));
      const id = this.backend.db.newId();
      const doc = {
        type, settings: settings || {}, kode: this.makeCode(), ejer: me.uid,
        spillere: list, spillerUids: list.map(p => p.uid),
        status: 'venter', tur: null, state: null, rev: 0,
        oprettet: Date.now(), opdateret: Date.now(), sluttet: null, vinder: null, placeringer: null,
      };
      await this.backend.db.set(`${COL.games}/${id}`, doc);
      return Object.assign({id}, doc);
    },
    async findByCode(kode){
      const hits = await this.backend.db.list(COL.games, [['kode', '==', String(kode || '').trim().toUpperCase()], ['status', '==', 'venter']]);
      return hits[0] || null;
    },
    async joinGame(id){
      const me = {uid: this.user.uid, navn: this.profile.navn};
      const ok = await this.backend.db.txn(`${COL.games}/${id}`, g => {
        if(!g || g.status !== 'venter' || g.spillerUids.includes(me.uid) || g.spillerUids.length >= this.maxPlayers(g.type)) return undefined;
        return Object.assign({}, g, {spillere: g.spillere.concat([me]), spillerUids: g.spillerUids.concat([me.uid]), opdateret: Date.now()});
      });
      return ok;
    },
    async leaveGame(id){
      const uid = this.user.uid;
      return this.backend.db.txn(`${COL.games}/${id}`, g => {
        if(!g || g.status !== 'venter' || g.ejer === uid) return undefined;
        return Object.assign({}, g, {spillere: g.spillere.filter(p => p.uid !== uid), spillerUids: g.spillerUids.filter(u => u !== uid), opdateret: Date.now()});
      });
    },
    async removePlayer(id, uid){
      return this.backend.db.txn(`${COL.games}/${id}`, g => {
        if(!g || g.status !== 'venter' || g.ejer !== this.user.uid || uid === g.ejer) return undefined;
        return Object.assign({}, g, {spillere: g.spillere.filter(p => p.uid !== uid), spillerUids: g.spillerUids.filter(u => u !== uid), opdateret: Date.now()});
      });
    },
    async deleteGame(id){
      return this.backend.db.txn(`${COL.games}/${id}`, g => {
        if(!g || g.ejer !== this.user.uid) return undefined;
        return Object.assign({}, g, {status: 'slettet', spillerUids: [], opdateret: Date.now()});
      });
    },
    // Ejeren starter spillet: state laves af spilsiden (newGame), tur = første spiller
    async startGame(id, state, tur){
      return this.backend.db.txn(`${COL.games}/${id}`, g => {
        if(!g || g.status !== 'venter' || g.ejer !== this.user.uid || g.spillere.length < 2) return undefined;
        return Object.assign({}, g, {status: 'igang', state, tur, rev: (g.rev || 0) + 1, startet: Date.now(), opdateret: Date.now()});
      });
    },
    getGame(id){ return this.backend.db.get(`${COL.games}/${id}`); },
    watchGame(id, cb){ return this.backend.db.watch(`${COL.games}/${id}`, cb); },
    watchMyGames(cb){ return this.backend.db.watchList(COL.games, 'spillerUids', 'array-contains', this.user.uid, cb); },
    myGames(){ return this.backend.db.list(COL.games, 'spillerUids', 'array-contains', this.user.uid); },

    // Spilsiden skriver sin tilstand efter hvert træk. meta: {tur, status, vinder, placeringer}
    async pushState(id, rev, state, meta){
      const data = Object.assign({state, rev, opdateret: Date.now()}, meta || {});
      if(meta && meta.status === 'slut'){ data.sluttet = Date.now(); data.tur = null; }
      await this.backend.db.update(`${COL.games}/${id}`, data);
    },
    canSkip(g){ return g && g.status === 'igang' && g.tur && g.tur !== (this.user && this.user.uid) && Date.now() - (g.opdateret || 0) > SKIP_AFTER_MS; },

    /* ---- historik og statistik ---- */
    // Point efter placering (1. plads 1 point …). Færrest point fører – som Mexicos rangliste.
    stats(games, type){
      const done = games.filter(g => g.status === 'slut' && (!type || g.type === type) && g.placeringer);
      const by = new Map();
      done.forEach(g => {
        g.spillere.forEach(p => {
          const s = by.get(p.uid) || {uid: p.uid, navn: p.navn, spil: 0, sejre: 0, point: 0, placeringer: []};
          s.navn = p.navn;
          const r = g.placeringer[p.uid]; if(!r) return;
          s.spil += 1; s.point += r; s.placeringer.push(r); if(r === 1) s.sejre += 1;
          by.set(p.uid, s);
        });
      });
      return [...by.values()].map(s => Object.assign(s, {snit: s.spil ? s.point / s.spil : 0})).sort((a, b) => a.snit - b.snit || b.sejre - a.sejre || b.spil - a.spil);
    },

    /* ---- standardværdier og administratorer ---- */
    DEFAULTS: {mexico: {lives: 6, penalty: 2}, '10000': {target: 10000, opening: 350, minTurn: 0, threePairs: 500, straight: 1000}},
    admins: null, defaults: null,
    // Følger begge dokumenter: cb({admins: [uid…]|null (intet dokument endnu), defaults: {mexico, '10000'}})
    watchSettings(cb){
      const emit = () => cb({admins: this.admins, defaults: this.defaults || this.DEFAULTS});
      const u1 = this.backend.db.watch(`${COL.settings}/admin`, d => { this.admins = d ? (d.uids || []) : null; emit(); });
      const u2 = this.backend.db.watch(`${COL.settings}/standard`, d => { this.defaults = d ? {mexico: Object.assign({}, this.DEFAULTS.mexico, d.mexico || {}), '10000': Object.assign({}, this.DEFAULTS['10000'], d['10000'] || {})} : null; emit(); });
      return () => { u1(); u2(); };
    },
    isAdmin(){ return !!(this.user && this.admins && this.admins.includes(this.user.uid)); },
    // Den første, der trykker, bliver administrator (reglerne tillader kun oprettelse, når dokumentet ikke findes)
    async claimAdmin(){
      return this.backend.db.txn(`${COL.settings}/admin`, d => d ? undefined : {uids: [this.user.uid], oprettet: Date.now()});
    },
    async setAdmins(uids){
      uids = [...new Set(uids)].filter(Boolean);
      if(!uids.length) throw new Error('Der skal være mindst én administrator');
      await this.backend.db.update(`${COL.settings}/admin`, {uids, opdateret: Date.now()});
    },
    async saveDefaults(defaults){
      await this.backend.db.set(`${COL.settings}/standard`, {mexico: defaults.mexico, '10000': defaults['10000'], opdateret: Date.now(), af: this.user.uid});
    },

    /* ---- sudoku: dagens udfordring og egen statistik ---- */
    // Dagens resultat: ét dokument pr. dag og spiller (dato_uid), kan kun oprettes – aldrig rettes.
    // Samlet = tid + 60 sek. pr. hint + 60 sek. pr. fejl (30 sek. før 15/12-2026). Reglerne tjekker regnestykket.
    // r.dato er dagens dato for dagens sudoku og den dag, banen blev løst, for baner.
    SUDOKU_STRAF: {hint: 60},
    sudokuFejl(dato){ return (dato || new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Copenhagen'})) >= '2026-12-15' ? 60 : 30; },
    sudokuTotal(r){ return (r.tid | 0) + (r.fejl | 0) * this.sudokuFejl(r.dato) + (r.hints | 0) * this.SUDOKU_STRAF.hint; },
    async sudokuSubmit(r){
      const uid = this.user.uid;
      const data = {uid, navn: this.shortName(this.profile && this.profile.navn), dato: r.dato, niveau: r.niveau,
        tid: r.tid | 0, fejl: r.fejl | 0, hints: r.hints | 0, total: this.sudokuTotal(r), tidspunkt: Date.now()};
      // false = der lå allerede et resultat for dagen (fx spillet på en anden telefon)
      return this.backend.db.txn(`${COL.sudoku}/${r.dato}_${uid}`, cur => cur ? undefined : data);
    },
    sudokuMine(dato){ return this.backend.db.get(`${COL.sudoku}/${dato}_${this.user.uid}`); },
    watchSudokuDay(dato, cb){ return this.backend.db.watchList(COL.sudoku, 'dato', '==', dato, rows => cb(this.sudokuRank(rows))); },
    sudokuAll(){ return this.backend.db.list(COL.sudoku); },
    // Én dags resultater med placering, kun som de ligger på serveren (bruges til at se, hvem der blev sidst i går)
    watchSudokuDayFresh(dato, cb){ const db = this.backend.db, w = db.watchListFresh || db.watchList; return w.call(db, COL.sudoku, 'dato', '==', dato, rows => cb(this.sudokuRank(rows))); },
    // Placering: laveste samlede tid vinder; samme samlede tid deler pladsen
    sudokuRank(rows){
      const s = rows.slice().sort((a, b) => a.total - b.total || a.tid - b.tid || (a.tidspunkt || 0) - (b.tidspunkt || 0));
      let plads = 0, prev = null;
      s.forEach((r, i) => { if(r.total !== prev) plads = i + 1; prev = r.total; r.plads = plads; });
      return s;
    },
    // Samlet liste over alle dage: gennemsnitlig placering (lavest fører), dernæst flest sejre og flest dage
    sudokuBoard(all){
      const days = new Map();
      all.forEach(r => { if(!days.has(r.dato)) days.set(r.dato, []); days.get(r.dato).push(r); });
      const by = new Map();
      [...days.keys()].sort().forEach(d => this.sudokuRank(days.get(d)).forEach(r => {
        const s = by.get(r.uid) || {uid: r.uid, navn: r.navn, dage: 0, sejre: 0, top3: 0, sum: 0};
        s.navn = r.navn; s.dage += 1; s.sum += r.plads; if(r.plads === 1) s.sejre += 1; if(r.plads <= 3) s.top3 += 1;
        by.set(r.uid, s);
      }));
      return [...by.values()].map(s => Object.assign(s, {snit: s.sum / s.dage})).sort((a, b) => a.snit - b.snit || b.sejre - a.sejre || b.dage - a.dage);
    },
    // Træningsbaner med kode: banen gemmes første gang (så koden altid giver samme plade),
    // og første forsøg pr. spiller kommer på banens rangliste – med samme straf som dagens
    async sudokuBane(kode){ return this.backend.db.get(`${COL.baner}/${kode}`); },
    async sudokuBaneSave(kode, niveau, puzzle){
      const data = {kode, niveau, puzzle: puzzle.join(''), af: this.user.uid, oprettet: Date.now()};
      await this.backend.db.txn(`${COL.baner}/${kode}`, cur => cur ? undefined : data);
      return this.sudokuBane(kode);
    },
    async sudokuBaneSubmit(r){
      const uid = this.user.uid;
      const data = {uid, navn: this.shortName(this.profile && this.profile.navn), kode: r.kode, niveau: r.niveau,
        tid: r.tid | 0, fejl: r.fejl | 0, hints: r.hints | 0, total: this.sudokuTotal(r), tidspunkt: Date.now()};
      return this.backend.db.txn(`${COL.baneTider}/${r.kode}_${uid}`, cur => cur ? undefined : data);
    },
    watchSudokuBane(kode, cb){ return this.backend.db.watchList(COL.baneTider, 'kode', '==', kode, rows => cb(this.sudokuRank(rows))); },

    // Egne løste sudokuer (træning og dagens) gemmes i profilen, så statistikken følger med mellem telefoner
    sudokuMerge(a, b){
      const m = new Map(); (a || []).concat(b || []).forEach(g => { if(g && g.id) m.set(g.id, g); });
      return [...m.values()].sort((x, y) => (x.slut || 0) - (y.slut || 0)).slice(-1000);
    },
    async sudokuSync(local){
      let merged = this.sudokuMerge([], local);
      await this.backend.db.txn(`${COL.users}/${this.user.uid}`, u => {
        const cloud = (u && u.sudoku) || [];
        merged = this.sudokuMerge(cloud, local);
        if(!u || merged.length === cloud.length) return undefined;
        return Object.assign({}, u, {sudoku: merged});
      });
      return merged;
    },

    /* ---- Birdie (tre på stribe): dagens bane og fremskridt ---- */
    // Dagens resultat: ét pr. spiller pr. dag (dato_uid), kan kun oprettes. Flest point vinder.
    async birdieSubmit(r){
      const uid = this.user.uid;
      const data = {uid, navn: this.shortName(this.profile && this.profile.navn), dato: r.dato, score: r.score | 0, traek: r.traek | 0, tidspunkt: Date.now()};
      return this.backend.db.txn(`${COL.birdie}/${r.dato}_${uid}`, cur => cur ? undefined : data);
    },
    birdieMine(dato){ return this.backend.db.get(`${COL.birdie}/${dato}_${this.user.uid}`); },
    watchBirdieDay(dato, cb){
      return this.backend.db.watchList(COL.birdie, 'dato', '==', dato, rows => {
        const s = rows.slice().sort((a, b) => b.score - a.score || (a.tidspunkt || 0) - (b.tidspunkt || 0));
        let plads = 0, prev = null; s.forEach((r, i) => { if(r.score !== prev) plads = i + 1; prev = r.score; r.plads = plads; });
        cb(s);
      });
    },
    // Fremskridt (stjerner og bedste point pr. bane, dagens point pr. dato) gemmes i profilen; største værdi vinder
    birdieMerge(a, b){
      const out = {stars: {}, best: {}, dage: {}};
      for(const k of ['stars', 'best', 'dage']) for(const src of [a, b]) for(const [n, v] of Object.entries((src && src[k]) || {})) out[k][n] = Math.max(out[k][n] || 0, v);
      return out;
    },
    async birdieSync(local){
      let merged = this.birdieMerge({}, local);
      await this.backend.db.txn(`${COL.users}/${this.user.uid}`, u => {
        if(!u) return undefined;
        merged = this.birdieMerge(u.birdie, local);
        if(JSON.stringify(merged) === JSON.stringify(this.birdieMerge(u.birdie, {}))) return undefined;
        return Object.assign({}, u, {birdie: merged});
      });
      return merged;
    },
    // Flest stjerner: læses fra profilerne
    async birdieBoard(){
      const us = await this.backend.db.list(COL.users);
      return us.filter(u => u.birdie && u.birdie.stars).map(u => {
        const st = u.birdie.stars; let baner = 0; while(st[baner + 1]) baner++;
        return {uid: u.id, navn: u.navn || '?', stjerner: Object.values(st).reduce((a, b) => a + b, 0), baner};
      }).filter(r => r.stjerner > 0).sort((a, b) => b.stjerner - a.stjerner || b.baner - a.baner);
    },

    /* ---- Chip (bobleskyder): dagens bane og fremskridt – samme opbygning som Birdie ---- */
    async chipSubmit(r){
      const uid = this.user.uid;
      const data = {uid, navn: this.shortName(this.profile && this.profile.navn), dato: r.dato, score: r.score | 0, skud: r.skud | 0, tidspunkt: Date.now()};
      return this.backend.db.txn(`${COL.chip}/${r.dato}_${uid}`, cur => cur ? undefined : data);
    },
    chipMine(dato){ return this.backend.db.get(`${COL.chip}/${dato}_${this.user.uid}`); },
    watchChipDay(dato, cb){
      return this.backend.db.watchList(COL.chip, 'dato', '==', dato, rows => {
        const s = rows.slice().sort((a, b) => b.score - a.score || (a.tidspunkt || 0) - (b.tidspunkt || 0));
        let plads = 0, prev = null; s.forEach((r, i) => { if(r.score !== prev) plads = i + 1; prev = r.score; r.plads = plads; });
        cb(s);
      });
    },
    async chipSync(local){
      let merged = this.birdieMerge({}, local);
      await this.backend.db.txn(`${COL.users}/${this.user.uid}`, u => {
        if(!u) return undefined;
        merged = this.birdieMerge(u.chip, local);
        if(JSON.stringify(merged) === JSON.stringify(this.birdieMerge(u.chip, {}))) return undefined;
        return Object.assign({}, u, {chip: merged});
      });
      return merged;
    },
    async chipBoard(){
      const us = await this.backend.db.list(COL.users);
      return us.filter(u => u.chip && u.chip.stars).map(u => {
        const st = u.chip.stars; let baner = 0; while(st[baner + 1]) baner++;
        return {uid: u.id, navn: u.navn || '?', stjerner: Object.values(st).reduce((a, b) => a + b, 0), baner};
      }).filter(r => r.stjerner > 0).sort((a, b) => b.stjerner - a.stjerner || b.baner - a.baner);
    },

    /* ---- push ---- */
    PUSH_KEY: 'terninger-push-token',
    // Er beskeder slået til på denne telefon? (tilladelse givet og et token gemt her)
    pushEnabled(){
      try{ return !!localStorage.getItem(this.PUSH_KEY); }catch(e){ return false; }
    },
    forgetPush(){ try{ localStorage.removeItem(this.PUSH_KEY); }catch(e){} },
    async disablePush(){
      let token = null; try{ token = localStorage.getItem(this.PUSH_KEY); localStorage.removeItem(this.PUSH_KEY); }catch(e){}
      if(!token || !this.user) return;
      await this.backend.db.txn(`${COL.users}/${this.user.uid}`, u => u ? Object.assign({}, u, {tokens: (u.tokens || []).filter(t => t !== token)}) : undefined);
    },
    async enablePush(){
      if(!('Notification' in window)) return {ok: false, why: 'Browseren understøtter ikke beskeder'};
      const perm = await Notification.requestPermission();
      if(perm !== 'granted') return {ok: false, why: 'Beskeder er ikke tilladt'};
      const token = await this.backend.push.token(this.cfg || {});
      if(!token) return {ok: false, why: 'Push er ikke sat op (vapidKey mangler eller browseren kan ikke)'};
      await this.backend.db.txn(`${COL.users}/${this.user.uid}`, u => {
        const tokens = (u && u.tokens) || [];
        return Object.assign({}, u || {}, {tokens: tokens.includes(token) ? tokens : tokens.concat([token]).slice(-10)});
      });
      try{ localStorage.setItem(this.PUSH_KEY, token); }catch(e){}
      return {ok: true};
    },

    /* ---- hjælpere ---- */
    // Indlejret browser (Messenger, Facebook, Instagram, LinkedIn m.fl.): popups og lager er begrænset, så login fejler
    inAppBrowser(){
      const ua = navigator.userAgent || '';
      return /FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|LinkedInApp|Snapchat|TikTok|MicroMessenger|Twitter/i.test(ua);
    },
    errorText(e){
      const c = (e && e.code) || '';
      if(c.includes('permission-denied')) return 'Skyen afviste skrivningen (permission-denied). Er Firestore-reglerne udgivet til databasen "golf"?';
      if(c.includes('unavailable') || c.includes('network')) return 'Ingen forbindelse til Firestore. Tjek net og annonceblokker.';
      return (e && (e.message || e.code)) || String(e);
    },
    fmtWhen(ms){ if(!ms) return ''; const d = new Date(ms); return d.toLocaleDateString('da-DK', {day: 'numeric', month: 'short'}) + ' ' + d.toLocaleTimeString('da-DK', {hour: '2-digit', minute: '2-digit'}); },
    fmtAgo(ms){
      const s = Math.max(0, Date.now() - ms) / 1000;
      if(s < 60) return 'lige nu'; if(s < 3600) return `${Math.floor(s / 60)} min`; if(s < 86400) return `${Math.floor(s / 3600)} t`; return `${Math.floor(s / 86400)} d`;
    },
    gameUrl(g){ return `${g.type === 'mexico' ? 'mexico' : g.type === 'backgammon' ? 'backgammon' : g.type === 'stigen' ? 'stigen' : '10000'}.html?spil=${g.id}`; },
    typeName(t){ return t === 'mexico' ? 'Mexico' : t === 'backgammon' ? 'Backgammon' : t === 'stigen' ? 'Stigen' : '10.000'; },
    // Højeste antal spillere pr. spiltype (backgammon er for to, Stigen for op til 8)
    maxPlayers(t){ return t === 'backgammon' ? 2 : t === 'stigen' ? 8 : 12; },
    gameId(){ try{ return new URLSearchParams(location.search).get('spil'); }catch(e){ return null; } },
  };
  window.Online = Online;
})();

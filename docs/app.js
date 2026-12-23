import CONFIG from './config.js';
import {CATS, esc, norm, RED, WHITE, TYPES, SWEET, field, listFor, autoLevel, lvlPts} from './data.js';
import {celebrate} from './fireworks.js';
import {pour} from './pour.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';
const $ = id => document.getElementById(id);
const app = $('app');
const CODE_AL = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const params = new URLSearchParams(location.search);

let F, db, uid;                 // Firestore-modul, database og min bruger-id
let sess = load('bs-session');  // {code}
let T = null;                   // smagningens dokument
let players = [];               // [{id, slot, submitted}]
let bids = [];                  // [{id, slot, wines, at}] (kun værten, efter budrunden)
let G = {key: {}, hit: {}};     // værtens facit og rettelser (kun værten kan læse dem)
let R = null;                   // mine egne resultater for de viste vine (deltagere)
let subs = [], after = [];      // lyttere; after = dem, der først startes efter budrunden
let setup = null;               // værtens opsætning før oprettelse
let draft = null;               // mit bud: {wines:[{...}]}
const openOther = new Set();
const oo = w => ({has: k => openOther.has(w + ':' + k)});
const ui = {msg: '', revealConfirm: false, delConfirm: false, showPin: false, pin: ''};

function load(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
function store(k, v){try{v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v))}catch(e){}}
const clean = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const nm = i => (T?.names?.[i] || '').trim() || `Deltager ${i + 1}`;
const tRef = (...p) => F.doc(db, 'tastings', sess.code, ...p);
const isHost = () => T && T.hostUid === uid;
const mine = () => players.find(p => p.id === uid);
const N = () => T.names.length;
const W = () => T.wines;

// ---------- Opstart ----------
async function init(){
  renderRules();
  if (!CONFIG || !CONFIG.apiKey){
    app.innerHTML = `<section class="card"><h2>Firebase er ikke sat op endnu</h2><p class="lead">Udfyld <code>docs/config.js</code> med projektets web-konfiguration fra Firebase-konsollen.</p></section>`;
    return;
  }
  const [A0, A, FS] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  const fa = A0.initializeApp(CONFIG);
  const auth = A.getAuth(fa);
  F = FS; db = F.getFirestore(fa);
  if (params.has('emu')){
    A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  await auth.authStateReady();
  if (!auth.currentUser) await A.signInAnonymously(auth);
  uid = auth.currentUser.uid;
  const qk = clean(params.get('kode'));
  if (qk && qk !== sess?.code) return join(qk);
  if (sess?.code) return openTasting(sess.code);
  home();
}

function fail(e){
  console.error(e);
  ui.msg = e?.code === 'permission-denied' ? 'Det har du ikke adgang til.' : (e?.message || 'Noget gik galt. Prøv igen.');
  render();
}

// ---------- Forside ----------
function home(msg = ''){
  T = null; subs.forEach(u => u()); subs = []; stopAfter();
  $('badge').hidden = true;
  app.innerHTML = `<div class="home">
  <section class="card"><h2>Deltag i en smagning</h2>
    <p class="lead">Skriv smagningskoden fra værten.</p>
    <div class="inline"><input id="joinCode" class="bigcode" placeholder="Kode" autocomplete="off" autocapitalize="characters" maxlength="8"><button class="primary" data-a="join">Deltag →</button></div>
    <p class="msg" id="homeMsg">${esc(msg)}</p></section>
  <section class="card"><h2>Er du vært?</h2>
    <p class="lead">Opret en smagning, og del koden med deltagerne. Du kan selv spille med.</p>
    <button class="primary" data-a="newHost">Opret ny smagning</button>
    <details style="margin-top:16px"><summary>Fortsæt som vært på en anden telefon</summary>
      <p class="note">Skriv smagningskoden og den værtskode, du fik, da du oprettede smagningen. Du kan fortsætte som vært eller slette smagningen.</p>
      <div class="fields"><label>Smagningskode<input id="claimCode" class="bigcode" autocomplete="off" autocapitalize="characters"></label>
      <label>Værtskode<input id="claimPin" inputmode="numeric" autocomplete="off"></label></div>
      <div class="row"><button data-a="claim">Bliv vært</button><button class="danger" data-a="claimDel">Slet smagningen</button></div>
      <p class="msg" id="claimMsg"></p>
    </details></section></div>
  <p class="credit">Built by Gottlieb Vibefactory</p>`;
}

async function join(code){
  try{
    const snap = await F.getDoc(F.doc(db, 'tastings', code));
    if (!snap.exists()) return home(`Der findes ingen smagning med koden ${code}.`);
    sess = {code}; store('bs-session', sess);
    history.replaceState(null, '', location.pathname + (params.has('emu') ? '?emu' : ''));
    openTasting(code);
  }catch(e){home('Kunne ikke finde smagningen. Tjek koden og din forbindelse.')}
}

async function claim(andDelete = false){
  const code = clean($('claimCode').value), pin = $('claimPin').value.trim();
  const m = $('claimMsg');
  m.textContent = 'Tjekker …';
  try{
    const snap = await F.getDoc(F.doc(db, 'tastings', code));
    if (!snap.exists()){m.textContent = 'Der findes ingen smagning med den kode.'; return}
    await F.setDoc(F.doc(db, 'tastings', code, 'claims', uid), {pin});
    await F.updateDoc(F.doc(db, 'tastings', code), {hostUid: uid});
    sess = {code}; store('bs-session', sess);
    if (andDelete) return deleteTasting(code);
    openTasting(code);
  }catch(e){m.textContent = 'Værtskoden passer ikke til smagningen.'}
}

// Sletter smagningen med alt indhold. Buddene slettes ud fra listen over deltagere,
// for værten må ikke kunne læse buddene, før budrunden er lukket.
async function deleteTasting(code){
  const ref = (...p) => F.doc(db, 'tastings', code, ...p);
  const ps = await F.getDocs(F.collection(db, 'tastings', code, 'players')).catch(() => null);
  for (const d of ps?.docs || []){
    await F.deleteDoc(ref('bids', d.id)).catch(() => {});
    await F.deleteDoc(ref('results', d.id)).catch(() => {});
    await F.deleteDoc(d.ref).catch(() => {});
  }
  await F.deleteDoc(ref('bids', uid)).catch(() => {});
  await F.deleteDoc(ref('claims', uid)).catch(() => {});
  await F.deleteDoc(ref('private', 'grade')).catch(() => {});
  await F.deleteDoc(ref('private', 'host')).catch(() => {});
  subs.forEach(u => u()); subs = []; stopAfter();
  await F.deleteDoc(ref());
  store('bs-session', null); store(`bs-draft-${code}-${uid}`, null); store('bs-pin-' + code, null);
  sess = null; ui.delConfirm = false;
  home('Smagningen er slettet.');
}

// ---------- Opret smagning ----------
function setupView(){
  const s = setup;
  const names = Array.from({length: s.n}, (_, i) => `<label>Deltager ${i + 1}${i === s.me ? ' (dig)' : ''}<input id="sn-${i}" data-sn="${i}" value="${esc(s.names[i] || '')}" placeholder="Navn" autocomplete="off"></label>`).join('');
  app.innerHTML = `<section class="card"><h2>Ny smagning</h2>
  <p class="lead">Vælg antal deltagere (dig selv medregnet) og skriv navnene.</p>
  <div class="stepper"><button data-a="dec" aria-label="Færre deltagere">−</button><output>${s.n}</output><button data-a="inc" aria-label="Flere deltagere">+</button></div>
  <div class="grid">${names}</div>
  <div class="row"><label style="width:auto">Hvem er dig?<select id="setupMe">${Array.from({length: s.n}, (_, i) => `<option value="${i}" ${i === s.me ? 'selected' : ''}>${esc(s.names[i] || `Deltager ${i + 1}`)}</option>`).join('')}<option value="-1" ${s.me === -1 ? 'selected' : ''}>Jeg spiller ikke med</option></select></label>
  <label style="width:auto">Antal vine<select id="setupWines">${[1, 2, 3, 4, 5, 6, 8, 10, 12].map(v => `<option ${v === s.wines ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <p class="msg" id="setupMsg"></p>
  <div class="row"><button data-a="home">← Tilbage</button><span class="spacer"></span><button class="primary" data-a="create">Opret smagning →</button></div></section>`;
}

async function create(){
  const s = setup;
  const names = Array.from({length: s.n}, (_, i) => (s.names[i] || '').trim() || `Deltager ${i + 1}`);
  const pin = String(Math.floor(1000 + Math.random() * 9000));
  for (let tries = 0; tries < 5; tries++){
    const code = Array.from({length: 6}, () => CODE_AL[Math.floor(Math.random() * CODE_AL.length)]).join('');
    try{
      await F.setDoc(F.doc(db, 'tastings', code), {hostUid: uid, names, wines: s.wines, phase: 'bidding', shown: 0, createdAt: F.serverTimestamp()});
    }catch(e){continue}
    sess = {code}; store('bs-session', sess);
    await F.setDoc(tRef('private', 'host'), {pin});
    store('bs-pin-' + code, pin);
    if (s.me >= 0) await F.setDoc(tRef('players', uid), {slot: s.me, submitted: false});
    setup = null;
    return openTasting(code);
  }
  $('setupMsg').textContent = 'Smagningen kunne ikke oprettes. Tjek forbindelsen og prøv igen.';
}

// ---------- Åbn smagning ----------
function openTasting(code){
  T = null; players = []; bids = []; G = {key: {}, hit: {}}; R = null; ui.conn = 'wait'; ui.gw = null;
  draft = load(`bs-draft-${code}-${uid}`);
  ui.step = load(`bs-step-${code}`) || {w: 0, q: 0, sum: false};
  listen(code);
  render();
}

// Lyt til smagningen. Kaldes igen, når telefonen vågner eller får net igen, så den altid henter det nyeste.
function listen(code){
  subs.forEach(u => u()); subs = []; stopAfter();
  subs.push(F.onSnapshot(F.doc(db, 'tastings', code), {includeMetadataChanges: true}, snap => {
    // Kun databasens eget svar tæller. Et svar fra telefonens hukommelse (uden forbindelse) betyder ikke,
    // at smagningen er slettet: så venter vi på forbindelsen.
    const offline = snap.metadata.fromCache;
    if (!snap.exists()){
      if (offline){ui.conn = 'wait'; return render()}
      store('bs-session', null); sess = null; return home('Smagningen er afsluttet.');
    }
    ui.conn = offline ? 'offline' : 'ok';
    T = snap.data();
    // Bud og resultater kan først læses, når databasen har registreret, at budrunden er lukket (ikke kun lokalt).
    if (T.phase !== 'bidding' && !after.length && !snap.metadata.hasPendingWrites) watchAfter(code);
    if (T.phase === 'bidding' && after.length){stopAfter(); bids = []; R = null}
    render();
  }, e => {console.warn(e); ui.conn = 'error'; render()}));
  subs.push(F.onSnapshot(F.collection(db, 'tastings', code, 'players'), q => {players = q.docs.map(d => ({id: d.id, ...d.data()})); render()}, fail));
  if (isHost() || load('bs-pin-' + code)) ui.pin = load('bs-pin-' + code) || '';
}

// Efter budrunden: værten henter alle bud og sit facit. En deltager henter kun sine egne resultater,
// som værten sender, efterhånden som vinene vises.
function stopAfter(){after.forEach(u => u()); after = []}
function watchAfter(code, tries = 0){
  const retry = e => {console.warn(e); stopAfter(); if (tries < 10 && T?.phase !== 'bidding') setTimeout(() => {if (!after.length && sess?.code === code) watchAfter(code, tries + 1)}, 800)};
  const d = (...p) => F.doc(db, 'tastings', code, ...p);
  if (isHost()){
    after.push(F.onSnapshot(F.collection(db, 'tastings', code, 'bids'), q => {bids = q.docs.map(x => ({id: x.id, ...x.data()})); render()}, retry));
    after.push(F.onSnapshot(d('private', 'grade'), x => {G = {key: {}, hit: {}, ...x.data()}; render()}, retry));
  } else after.push(F.onSnapshot(d('results', uid), x => {R = x.data() || null; render()}, retry));
}

// ---------- Visning ----------
// Siden tegnes i blokke. En blok tegnes kun om, når dens indhold faktisk har ændret sig,
// så en åben drop-down eller et felt, man skriver i, ikke bliver nulstillet af opdateringer fra andre.
const drawn = new Map();
function paint(blocks){
  const a = document.activeElement, id = a?.id, typing = a?.tagName === 'INPUT' ? a.value : null, s0 = a?.selectionStart, s1 = a?.selectionEnd;
  const keys = blocks.map(b => b[0]);
  if (keys.join('|') !== [...app.children].map(e => e.dataset.k).join('|')){
    app.innerHTML = keys.map(k => `<div data-k="${k}"></div>`).join('');
    drawn.clear();
  }
  for (const [k, html] of blocks){
    if (drawn.get(k) === html) continue;
    const el = app.querySelector(`[data-k="${k}"]`);
    // Blokken med det felt, man er i gang med, tegnes ikke om: den er allerede opdateret af ens egne valg.
    if (a && /^(INPUT|SELECT)$/.test(a.tagName) && el.contains(a) && /^f-\d+-(me|k)-/.test(a.id)){drawn.set(k, html); continue}
    // En åben svarliste (man scroller måske i den) tegnes heller ikke om.
    if (el.querySelector('.combol:not([hidden])')) continue;     // tegnes ved næste opdatering, når listen er lukket
    el.innerHTML = html;
    drawn.set(k, html);
  }
  // Blev feltet med fokus tegnet om, får det fokus, tekst og markør tilbage.
  if (id && !a.isConnected && a.tagName === 'INPUT'){const e = $(id); if (e){if (typing != null) e.value = typing; e.focus({preventScroll: true}); try{if (s0 != null) e.setSelectionRange(s0, s1)}catch(x){}}}
}

function render(){
  if (setup) return;
  if (!sess) return;
  if (!T){
    // Smagningen er ikke hentet endnu: vis, at vi forbinder, med mulighed for at prøve igen.
    const err = ui.conn === 'error';
    paint([['conn', `<section class="card"><h2>${err ? 'Kunne ikke åbne smagningen' : 'Forbinder til smagningen …'}</h2>
      <p class="lead">${err ? 'Tjek din forbindelse og prøv igen.' : `Smagningskode <b>${esc(sess.code)}</b>. Venter på forbindelse til databasen. Tjek wifi eller mobildata, hvis det tager lang tid.`}</p>
      <div class="row"><button class="primary" data-a="retry">Prøv igen</button><button data-a="leave">Til forsiden</button></div></section>`]]);
    return;
  }
  const b = $('badge'); b.hidden = false; b.innerHTML = `Smagningskode<b>${esc(sess.code)}</b>`;
  if (isHost() && !ui.pin){F.getDoc(tRef('private', 'host')).then(d => {ui.pin = d.data()?.pin || ''; store('bs-pin-' + sess.code, ui.pin); render()}).catch(() => {})}
  // Blokken findes altid (tom, når alt er i orden), så et skift i forbindelsen ikke tegner hele siden om.
  const banner = [['conn', ui.conn === 'offline' || ui.conn === 'error'
    ? `<p class="connbar" role="status">Ingen forbindelse – prøver igen … <button data-a="retry">Prøv nu</button></p>` : '']];
  paint([...banner, ...(T.phase === 'bidding' ? vBidding() : T.phase === 'reveal' ? (isHost() ? vGrade() : vWait()) : vFinal()), ['tools', vTools()]]);
  // Fyrværkeri én gang, når slutstillingen vises (og igen, hvis værten går tilbage og frem).
  if (T.phase !== 'final') ui.fw = null;
  else if (T.board && ui.fw !== sess.code){ui.fw = sess.code; party()}
}

// Vinderne er alle med flest point i alt.
function party(){
  const r = ranking(), top = r[0]?.t || 0;
  if (!top) return;
  const win = r.filter(x => x.t === top).map(x => x.s), me = mine()?.slot, names = s => s.map(nm).join(' og ');
  if (win.includes(me)){
    const others = win.filter(s => s !== me);
    celebrate('Stort tillykke!\nDin gane er for vild!', others.length ? `Du deler sejren med ${names(others)} · ${top} point` : `Du vandt med ${top} point`);
  } else {
    const sub = `${win.length > 1 ? 'Delt sejr' : 'Vinder'} med ${top} point`;
    if (me == null) celebrate(`${names(win)} – din gane er for vild!`, sub); // værten spiller ikke med
    else celebrate(`Du er knivskarp, men ${names(win)} ${win.length > 1 ? 'er de fødte sommelierer' : 'er den fødte sommelier'}!`, sub);
  }
}

function slotDone(i){return players.some(p => p.slot === i && p.submitted)}

function vBidding(){
  const me = mine(), host = isHost();
  const done = Array.from({length: N()}, (_, i) => slotDone(i)), cnt = done.filter(Boolean).length;
  const status = `<section class="card"><h3 style="font-size:24px">${cnt} af ${N()} har afleveret</h3>
    <ul class="people">${done.map((d, i) => `<li class="${d ? 'ok' : ''}">${d ? '✓ ' : ''}${esc(nm(i))}</li>`).join('')}</ul></section>`;
  let hostBox = '';
  if (host){
    const url = location.origin + location.pathname + '?kode=' + sess.code;
    hostBox = `<section class="card"><div class="join"><div class="qr">${qrSvg(url)}</div><div>
      <h3 style="font-size:24px">Inviter deltagerne</h3>
      <p class="note">De scanner koden eller åbner <a href="${esc(url)}">${esc(url)}</a> og vælger deres navn. Smagningskoden er <b>${esc(sess.code)}</b>.</p>
      <p class="note">Din værtskode: ${ui.showPin ? `<span class="pin">${esc(ui.pin || '…')}</span>` : `<button data-a="showPin">Vis</button>`} Brug den, hvis du skal styre smagningen fra en anden telefon.</p>
    </div></div>
    <div class="row"><span class="spacer"></span>${cnt < N() && !ui.revealConfirm
      ? `<button data-a="revealAsk">Luk for bud og ret svarene …</button>`
      : cnt < N() ? `<span>Ikke alle har afleveret. Luk for bud alligevel?</span><button class="primary" data-a="reveal">Ja, luk for bud</button><button data-a="revealNo">Vent</button>`
      : `<button class="primary" data-a="reveal">Alle har afleveret: ret svarene →</button>`}</div>
    <p class="note">Når du lukker for bud, er det kun dig, der ser facit og svar. Du viser derefter vinene for deltagerne én ad gangen.</p></section>`;
  }
  let mineBox;
  if (!me) mineBox = [['mine', host && !ui.pick ? `<section class="card"><p class="lead">Du spiller ikke selv med. <button data-a="pickMe">Spil alligevel med</button></p></section>` : vPick()]];
  else if (me.submitted) mineBox = [['mine', `<section class="card"><h2>✓ Sådan! Dine bud er afleveret</h2><p class="lead">${host ? 'Luk for bud, når alle deltagere er klar.' : 'Nu kan du ikke gøre mere. Vent på, at quizmasteren offentliggør resultatet.'}</p><p class="note">${esc(nm(me.slot))} · Du kan stadig rette dine bud, indtil quizmasteren lukker for bud.</p><div class="row"><button data-a="edit">Ret mine bud</button><button data-a="unpick">Ikke dig? Skift navn</button></div></section>`]];
  else if (!load('bs-brief-' + sess.code)) mineBox = [['mine', vBrief()]];
  else mineBox = vForm(me.slot);
  return [['host', hostBox], ...mineBox, ['status', status]];
}

// Ultrakort regel-brief, som hver deltager bekræfter én gang pr. smagning.
function vBrief(){
  return `<section class="card brief"><h2>Sådan spiller vi</h2><ul>
  <li>Du byder på hver vin: land, region, appellation, druer, årgang og type.</li>
  <li><b>Point pr. vin (maks. 24):</b> Land 2 · Region 3 · Appellation 5 · Dominerende drue 8 · Yderligere drue 2 · Årgang 2 (1 ved ±1 år) · Type 2</li>
  <li><b>Type</b> er den officielle betegnelse på etiketten, som fortæller om kvalitet, modning eller sødme. For eksempel Riserva (Italien), Crianza eller Gran Reserva (Spanien), Spätlese eller Grosses Gewächs (Tyskland), Grand Cru (Frankrig), Tawny eller LBV (portvin) og Aszú (Tokaji). Listen viser kun de typer, der findes i det land, du har valgt. Har vinen ingen særlig betegnelse, kan du lade feltet stå tomt.</li>
  <li>Kun rigtige svar giver point. Ingen halve point og ingen minuspoint.</li>
  <li>Er appellationen også regionen, gives der kun point under region.</li>
  <li>Kendte synonymer for druer godkendes.</li>
  <li>Facit afsløres først, når alle har afleveret. Quizmasteren viser derefter vinene én ad gangen, og du ser kun dine egne svar og point. Stillingen kommer til sidst. Ved lige point deles sejren.</li></ul>
  <p class="disclaimer">Quizmasteren kan på ingen måde holdes ansvarlig for tekniske problemer og fejlberegninger!</p>
  <div class="row"><button data-a="unpick">Ikke dig? Skift navn</button><span class="spacer"></span><button class="primary" data-a="briefOk">Forstået</button></div></section>`;
}

function vPick(){
  return `<section class="card"><h2>Hvem er du?</h2><p class="lead">Vælg dit navn.</p>
  <div class="namepick">${Array.from({length: N()}, (_, i) => {
    const taken = players.some(p => p.slot === i && p.id !== uid);
    return `<button data-a="pick" data-i="${i}">${esc(nm(i))}${taken ? '<small>allerede valgt på en anden telefon</small>' : ''}</button>`;
  }).join('')}</div></section>`;
}

function ensureDraft(){
  if (!draft || !Array.isArray(draft.wines)) draft = {wines: []};
  for (let w = 0; w < W(); w++) draft.wines[w] ??= {};
}
function saveDraft(){store(`bs-draft-${sess.code}-${uid}`, draft)}

// Budskemaet stiller ét spørgsmål ad gangen: vin for vin, i rækkefølgen land, region, appellation,
// drue, yderligere drue, årgang og type. Til sidst kommer en oversigt, hvor man kan rette og aflevere.
// ui.step = {w: vin, q: spørgsmål, sum: oversigten vises, back: rettet fra oversigten}
const QS = {land: 'Hvilket land?', region: 'Hvilken region?', app: 'Hvilken appellation?', drue: 'Hvilken drue dominerer?',
  drue2: 'Er der en drue mere?', aar: 'Hvilken årgang?', type: 'Hvilken type?'};
const QHINT = {app: 'Skriv appellationen. Er appellationen også regionen, kan du lade feltet stå tomt.', drue2: 'Lad feltet stå tomt, hvis du kun gætter på én drue.',
  type: 'Den officielle betegnelse på etiketten, fx Riserva, Crianza, Spätlese eller Grand Cru. Lad feltet stå tomt, hvis vinen ingen særlig betegnelse har.'};
// Region og type kræver et land: uden land springes de over.
const skipQ = (w, q) => !draft.wines[w]?.land && (CATS[q].k === 'region' || CATS[q].k === 'type');
function vForm(slot){
  ensureDraft();
  const st = ui.step, nq = CATS.length;
  st.w = Math.min(Math.max(0, st.w | 0), W() - 1); st.q = Math.min(Math.max(0, st.q | 0), nq - 1);
  if (st.sum){
    const wines = Array.from({length: W()}, (_, w) => `<section class="card sum"><h3>Vin ${w + 1}</h3>
      ${CATS.map((c, q) => `<button class="sumrow" data-a="goQ" data-w="${w}" data-q="${q}"><span>${c.k === 'type' ? 'Type' : c.l}</span><b class="${draft.wines[w][c.k] ? '' : 'empty'}">${draft.wines[w][c.k] ? esc(draft.wines[w][c.k]) : '–'}</b></button>`).join('')}</section>`).join('');
    return [['mine-top', `<h2>Dine bud, ${esc(nm(slot))}</h2>
      <div class="row" style="margin:14px 0 10px"><button class="primary big" data-a="submit">Aflevér alle bud →</button></div>
      <p class="lead">Tjek dine svar herunder. Tryk på et svar for at rette det.</p>`],
      ['sum', `<div class="grid">${wines}</div>`],
      ['mine-foot', `<p class="msg" id="formMsg"></p><div class="row"><button data-a="qBack">← Tilbage</button><span class="spacer"></span><button class="primary big" data-a="submit">Aflevér alle bud →</button></div>`]];
  }
  const {w, q} = st, c = CATS[q], has = !!draft.wines[w][c.k];
  const first = w === 0 && q === 0;
  return [['mine-top', `<p class="qpos">Vin ${w + 1} af ${W()} · spørgsmål ${q + 1} af ${nq}</p>
    <div class="qbar" aria-hidden="true"><i style="width:${(w * nq + q + 1) / (W() * nq) * 100}%"></i></div>`],
    [`q-${w}-${q}`, `<section class="card qcard"><h2>${QS[c.k]}</h2>${QHINT[c.k] ? `<p class="note">${QHINT[c.k]}</p>` : ''}
      <div class="qfield">${field({...c, l: '', h: ''}, draft.wines[w], 'me', w, oo(w))}</div></section>`],
    ['mine-foot', `<div class="row">${first ? `<button data-a="unpick">Ikke dig? Skift navn</button>` : `<button data-a="qBack">← Tilbage</button>`}<span class="spacer"></span>
      <button class="primary big" id="qNext" data-a="qNext">${st.back ? 'Gem og se oversigten' : has ? 'Næste →' : 'Spring over →'}</button></div>`]];
}
function goStep(st, anim){
  ui.step = st; store(`bs-step-${sess.code}`, st); render(); scrollTo(0, 0);
  if (anim) pour(st.w + 1);
}
function qNext(){
  const {w, q} = ui.step, nq = CATS.length;
  if (ui.step.back) return goStep({w, q, sum: true});
  let nw = w, n = q + 1;
  while (true){
    if (n >= nq){nw++; n = 0}
    if (nw >= W()) return goStep({w, q, sum: true});
    if (!skipQ(nw, n)) break;
    n++;
  }
  goStep({w: nw, q: n}, nw !== w);
}
function qBack(){
  const {w, q, sum} = ui.step, nq = CATS.length;
  if (sum) return goStep({w: W() - 1, q: nq - 1, sum: false, ...(skipQ(W() - 1, nq - 1) ? {q: nq - 2} : {})});
  let nw = w, n = q - 1;
  while (true){
    if (n < 0){nw--; n = nq - 1}
    if (nw < 0) return;
    if (!skipQ(nw, n)) break;
    n--;
  }
  goStep({w: nw, q: n});
}
// Knappen skifter mellem "Spring over" og "Næste", når man svarer.
function nextLabel(){const b = $('qNext'); if (b && !ui.step.back){const c = CATS[ui.step.q]; b.textContent = draft?.wines?.[ui.step.w]?.[c.k] ? 'Næste →' : 'Spring over →'}}

// ---------- Point ----------
function bidOf(slot){
  const list = bids.filter(b => b.slot === slot);
  list.sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
  return list[0];
}
function guessOf(slot, w){return bidOf(slot)?.wines?.[w] || {}}
function keyOf(w){return G.key?.[w] || {}}
function hasKey(w, k){return !!String(keyOf(w)[k] || '').trim()}
// Et svar er: ikke besvaret (none), ikke vurderet endnu (unset), eller vurderet med 0/1/2.
// Værtens egen markering går forud; ellers foreslår systemet ud fra facit.
function mark(slot, w, k){
  if (!String(guessOf(slot, w)[k] || '').trim()) return {l: 0, none: true};
  const o = G.hit?.[`${slot}_${w}_${k}`];
  if (o != null) return {l: o};
  if (hasKey(w, k)) return {l: autoLevel(k, guessOf(slot, w), keyOf(w))};
  return {l: 0, unset: true};
}
const lvl = (slot, w, k) => mark(slot, w, k).l;
function score(slot, w){return CATS.reduce((a, c) => a + lvlPts(c.k, lvl(slot, w, c.k)), 0)}
function maxW(w){return CATS.reduce((a, c) => a + lvlPts(c.k, 2), 0)}
const scoresOf = slot => Array.from({length: W()}, (_, w) => score(slot, w));
const unsetCount = w => Array.from({length: N()}, (_, s) => CATS.filter(c => mark(s, w, c.k).unset).length).reduce((a, b) => a + b, 0);
// Stillingen: i slutstillingen fra tavlen, værten har offentliggjort; ellers beregnet (kun hos værten).
function ranking(){
  const r = Array.from({length: N()}, (_, s) => {const v = T.board ? (T.board[s] || []) : scoresOf(s); return {s, v, t: v.reduce((a, b) => a + b, 0)}});
  const cmp = (a, b) => b.t - a.t || a.v.reduce((d, x, i) => d || b.v[i] - x, 0);
  r.sort(cmp); r.forEach((x, i) => x.rk = i && x.t === r[i - 1].t ? r[i - 1].rk : i + 1); // lige point = delt placering
  return r;
}

// ---------- Offentliggørelse ----------
// Hver deltager får et dokument med kun sine egne svar, facit og point for de viste vine.
function resultOf(s, w){
  const key = {}, guess = {}, st = {};
  for (const c of CATS){const m = mark(s, w, c.k); key[c.k] = String(keyOf(w)[c.k] || ''); guess[c.k] = String(guessOf(s, w)[c.k] || ''); st[c.k] = m.none ? -1 : m.l}
  return {key, guess, st, score: score(s, w), max: maxW(w)};
}
let pubT = null;
async function publishNow(n = T.phase === 'final' ? W() : (T.shown || 0)){
  clearTimeout(pubT);
  await Promise.all(players.map(p => F.setDoc(tRef('results', p.id), {slot: p.slot, wines: Array.from({length: n}, (_, w) => resultOf(p.slot, w))})));
}
// Rettelser i en vin, deltagerne allerede har set, sendes ud igen (samlet, efter et øjeblik).
function republish(w){if (w < (T.shown || 0)){clearTimeout(pubT); pubT = setTimeout(() => publishNow().catch(fail), 500)}}

function vBoard(title = 'Stilling'){
  const r = ranking(), me = mine()?.slot;
  return `<section><h2 style="margin-top:22px">${title}</h2><div class="scroll"><table><thead><tr><th>Deltager</th>${Array.from({length: W()}, (_, w) => `<th>Vin ${w + 1}</th>`).join('')}<th>Total</th></tr></thead><tbody>
  ${r.map(x => `<tr class="${x.s === me ? 'me' : ''}"><td>${x.rk}. ${esc(nm(x.s))}</td>${x.v.map(v => `<td>${v}</td>`).join('')}<td class="t">${x.t}</td></tr>`).join('')}</tbody></table></div></section>`;
}

// Værtens rettefase: facit og alle svar for den valgte vin. Deltagerne ser kun de vine, værten har vist.
function showCtl(){
  const n = T.shown || 0;
  if (n >= W()) return `<button class="primary" data-a="finish">Vis slutstillingen 🎆</button>`;
  if (ui.showConfirm) return `<span>${unsetCount(n)} svar i vin ${n + 1} er ikke vurderet (?) og tæller 0 point. Vis alligevel?</span><button class="primary" data-a="show">Ja, vis vin ${n + 1}</button><button data-a="showNo">Fortryd</button>`;
  return `<button class="primary" data-a="show">Vis vin ${n + 1} for deltagerne →</button>`;
}
function vGrade(){
  const n = T.shown || 0, me = mine()?.slot;
  if (ui.gw == null) ui.gw = Math.min(n, W() - 1);
  const w = ui.gw, key = keyOf(w);
  const nav = `<div class="row">${w > 0 ? `<button data-a="gw" data-w="${w - 1}">← Vin ${w}</button>` : ''}${w < W() - 1 ? `<button data-a="gw" data-w="${w + 1}">Vin ${w + 2} →</button>` : ''}<span class="spacer"></span>${w === n || n >= W() ? showCtl() : ''}</div>`;
  const status = `<section class="card"><h3 style="font-size:24px">${n >= W() ? 'Alle vine er vist for deltagerne' : n ? `Deltagerne har set ${n} af ${W()} vine` : 'Rettefase: kun du kan se facit og svar'}</h3>
    <p class="note">${n ? 'Deltagerne ser kun facit og deres egne svar og point for de viste vine, ikke stillingen. Retter du point i en vist vin, får deltageren rettelsen med det samme.'
      : 'Indtast facit og ret svarene for alle vine. Deltagerne ser kun “Quizmasteren retter svarene …”, indtil du viser vin 1.'}</p>
    <div class="tabs">${Array.from({length: W()}, (_, i) => `<button data-a="gw" data-w="${i}" class="${i === w ? 'on' : ''}">Vin ${i + 1}${i < n ? ' ✓' : ''}</button>`).join('')}</div></section>`;
  const facit = `<section class="card facit"><h3>Facit for vin ${w + 1} <span class="tag">${w < n ? 'Vist for deltagerne' : 'Ikke vist endnu'}</span></h3><div class="fields">${CATS.map(c => field(c, key, 'k', w, oo(w))).join('')}</div>
    <p class="note" style="color:#f0d3db;margin-top:10px">Udfyld det, du kender. Svar, der passer med facit, får point automatisk. Tryk på en pointknap for at rette, fx ved stavefejl eller synonymer. Felter, du lader stå tomme, vises med “?”: tryk for at markere svaret som rigtigt eller forkert. Er appellationen også regionen, gives der kun point under region.</p>${nav}</section>`;
  const cards = Array.from({length: N()}, (_, s) => {
    const g = guessOf(s, w);
    const rows = CATS.map(c => {
      const m = mark(s, w, c.k), l = m.l, v = lvlPts(c.k, l);
      return `<div class="srow"><span class="cat">${c.l}</span><span class="bud ${g[c.k] ? '' : 'empty'}">${g[c.k] ? esc(g[c.k]) : 'intet bud'}</span>
      <button class="chip ${m.unset ? 'unset' : l === 2 ? 'full' : l === 1 ? 'half' : ''}" ${!m.none ? `data-a="tog" data-s="${s}" data-k="${c.k}"` : 'disabled'} aria-label="${c.l}: ${m.unset ? 'ikke vurderet' : v + ' point'}">${m.none ? '–' : m.unset ? '?' : v + ' p'}</button></div>`;
    }).join('');
    return `<div class="pcard ${s === me ? 'me' : ''}"><div class="who"><h3>${esc(nm(s))}</h3><span class="tot">${score(s, w)}<small> / ${maxW(w)}</small></span></div>${bidOf(s) ? rows : '<p class="lead">Intet bud afleveret.</p>'}</div>`;
  }).join('');
  return [['status', status], ['title', `<h2>Vin ${w + 1} af ${W()}</h2>`], ['facit', facit], ['cards', `<div class="grid score">${cards}</div>`], ['nav', `<section class="card">${nav}</section>`], ['board', vBoard('Stilling (kun synlig for dig)')]];
}

// Deltagerens egne resultater: facit, eget svar og point pr. vin.
function resCard(x, w){
  const rows = CATS.map(c => {
    const st = x.st?.[c.k], g = x.guess?.[c.k], k = x.key?.[c.k], v = lvlPts(c.k, st);
    return `<div class="srow"><span class="cat">${c.l}</span><span class="bud ${g ? '' : 'empty'}">${g ? esc(g) : 'intet bud'}<small class="fa">Facit: ${k ? esc(k) : '–'}</small></span>
    <span class="chip ${st === 2 ? 'full' : st === 1 ? 'half' : ''}">${st < 0 ? '–' : v + ' p'}</span></div>`;
  }).join('');
  return `<div class="pcard"><div class="who"><h3>Vin ${w + 1}</h3><span class="tot">${x.score}<small> / ${x.max}</small></span></div>${rows}</div>`;
}
const vMine = ws => `<div class="grid score">${ws.map((x, w) => [x, w]).reverse().map(([x, w]) => resCard(x, w)).join('')}</div>`;
function vWait(){
  const ws = R?.wines || [];
  if (!ws.length) return [['wait', `<section class="card"><h2>Quizmasteren retter svarene …</h2><p class="lead">Resultatet kommer om lidt. Bliv på siden.</p></section>`]];
  const more = ws.length < W();
  return [['wait', `<section class="card"><h2>${more ? `Vin ${ws.length} er afsløret` : 'Alle vine er afsløret'}</h2><p class="lead">${more ? 'Du ser dine egne svar og point herunder. Næste vin kommer, når quizmasteren viser den.' : 'Slutstillingen kommer om lidt.'}</p></section>`], ['res', vMine(ws)]];
}

// Nederst i alle faser: forlad smagningen, og for værten: slet smagningen.
function vTools(){
  const del = !isHost() ? '' : ui.delConfirm
    ? `<span>Slet smagningen og alle bud for alle deltagere?</span><button class="primary" data-a="delete">Ja, slet</button><button data-a="delNo">Fortryd</button>`
    : `<button class="danger" data-a="delAsk">Slet smagning</button>`;
  return `<section class="tools">${isHost() ? '<h3>Vært</h3>' : ''}<div class="row">${ui.leaveConfirm
    ? `<span>Vil du forlade smagningen på denne telefon?</span><button class="primary" data-a="leave">Ja, forlad</button><button data-a="leaveNo">Fortryd</button>`
    : `<button data-a="leaveAsk">Forlad smagningen</button>`}<span class="spacer"></span>${del}</div>
  ${isHost() ? '<p class="note">“Forlad smagningen” lukker den kun på denne telefon. Du kan vende tilbage med smagningskoden og værtskoden.</p>' : ''}</section>`;
}

function vFinal(){
  if (!T.board) return [['final', '<section class="card"><h2>Slutstillingen hentes …</h2></section>']];
  const r = ranking(), top = Math.max(1, r[0]?.t || 0), wins = r.filter(x => x.t === r[0]?.t).map(x => nm(x.s));
  const max = Array.from({length: W()}, (_, w) => maxW(w)).reduce((a, b) => a + b, 0);
  const host = isHost(), ws = R?.wines || [];
  return [['final', `<h2>${esc(wins.join(' og '))} ${wins.length > 1 ? 'deler sejren' : 'vinder'}</h2>
  <p class="lead">Slutstilling efter ${W()} vine · maks. ${max} point. Ved pointlighed er sejren delt.</p>
  <div class="bars">${r.map(x => `<div class="bar ${x.rk === 1 ? 'first' : ''}"><span class="rk">${x.rk}</span><span>${esc(nm(x.s))}</span><span class="tr"><i style="width:${x.t / top * 100}%"></i></span><b>${x.t}</b></div>`).join('')}</div>
  ${vBoard()}
  <div class="row">${host ? `<button data-a="back">← Tilbage til rettelserne</button>` : ''}<span class="spacer"></span><button data-a="fw">Fyr det af igen 🎆</button></div>`],
  ['res', !host && ws.length ? `<h2 style="margin-top:22px">Dine svar</h2>${vMine(ws)}` : '']];
}

function qrSvg(text){
  if (typeof qrcode !== 'function') return '';
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
  return q.createSvgTag({cellSize: 6, margin: 3, scalable: true});
}

function renderRules(){
  const lab = c => c.k === 'aar' ? 'Årgang<small>1 p ved ±1 år</small>' : c.k === 'type' ? 'Type<small>kvalitetsbetegnelse</small>' : c.l;
  $('rules').innerHTML = CATS.map(c => `<div class="rule"><b>${c.p} p</b>${lab(c)}</div>`).join('');
}

// ---------- Handlinger ----------
async function act(a, b){
  try{
    if (a === 'join') return join(clean($('joinCode').value));
    if (a === 'claim') return claim();
    if (a === 'newHost'){setup = {n: 4, names: [], me: 0, wines: 4}; return setupView()}
    if (a === 'home'){setup = null; return home()}
    if (a === 'inc' && setup.n < 30){setup.n++; return setupView()}
    if (a === 'dec' && setup.n > 1){setup.n--; if (setup.me >= setup.n) setup.me = 0; return setupView()}
    if (a === 'create'){b.disabled = true; return create()}
    if (a === 'showPin'){ui.showPin = true; return render()}
    if (a === 'pick') return F.setDoc(tRef('players', uid), {slot: +b.dataset.i, submitted: false});
    if (a === 'pickMe'){ui.pick = true; return render()}
    if (a === 'unpick') return F.deleteDoc(tRef('players', uid));
    if (a === 'submit'){
      ensureDraft();
      const me = mine();
      await F.setDoc(tRef('bids', uid), {slot: me.slot, wines: draft.wines, at: F.serverTimestamp()});
      await F.setDoc(tRef('players', uid), {slot: me.slot, submitted: true});
      return scrollTo(0, 0);
    }
    if (a === 'edit'){ui.step = {w: 0, q: 0, sum: true}; store(`bs-step-${sess.code}`, ui.step); return F.setDoc(tRef('players', uid), {slot: mine().slot, submitted: false})}
    if (a === 'revealAsk'){ui.revealConfirm = true; return render()}
    if (a === 'revealNo'){ui.revealConfirm = false; return render()}
    if (a === 'reveal'){
      // Budrunden lukkes. Facit og rettelser gemmes et sted, kun værten kan læse.
      ui.revealConfirm = false; openOther.clear(); ui.gw = 0;
      await F.setDoc(tRef('private', 'grade'), {key: {}, hit: {}}, {merge: true});
      await F.updateDoc(tRef(), {phase: 'reveal', shown: 0}); return scrollTo(0, 0);
    }
    if (a === 'tog'){
      const s = +b.dataset.s, k = b.dataset.k, w = ui.gw, m = mark(s, w, k), l = m.l;
      const n = m.unset ? 2 : k === 'aar' ? (l === 2 ? 1 : l === 1 ? 0 : 2) : (l === 2 ? 0 : 2);
      await F.updateDoc(tRef('private', 'grade'), {[`hit.${s}_${w}_${k}`]: n}); return republish(w);
    }
    if (a === 'gw'){ui.gw = +b.dataset.w; ui.showConfirm = false; openOther.clear(); render(); return scrollTo(0, 0)}
    if (a === 'show'){
      const n = (T.shown || 0) + 1;
      if (unsetCount(n - 1) && !ui.showConfirm){ui.showConfirm = true; return render()}
      ui.showConfirm = false; b.disabled = true;
      await publishNow(n); await F.updateDoc(tRef(), {shown: n});
      if (n < W()){ui.gw = n; openOther.clear()} render(); return scrollTo(0, 0);
    }
    if (a === 'showNo'){ui.showConfirm = false; return render()}
    if (a === 'finish'){
      b.disabled = true; await publishNow(W());
      await F.updateDoc(tRef(), {phase: 'final', board: Object.fromEntries(Array.from({length: N()}, (_, s) => [s, scoresOf(s)]))});
      return scrollTo(0, 0);
    }
    if (a === 'back'){ui.gw = W() - 1; return F.updateDoc(tRef(), {phase: 'reveal', shown: W(), board: F.deleteField()})}
    if (a === 'retry'){if (sess?.code){ui.conn = T ? ui.conn : 'wait'; listen(sess.code); render()} return}
    if (a === 'leaveAsk'){ui.leaveConfirm = true; return render()}
    if (a === 'leaveNo'){ui.leaveConfirm = false; return render()}
    if (a === 'leave'){store('bs-session', null); sess = null; ui.delConfirm = false; ui.leaveConfirm = false; return home()}
    if (a === 'delAsk'){ui.delConfirm = true; return render()}
    if (a === 'delNo'){ui.delConfirm = false; return render()}
    if (a === 'delete'){b.disabled = true; return deleteTasting(sess.code)}
    if (a === 'claimDel') return claim(true);
    if (a === 'fw') return party();
    if (a === 'qNext') return qNext();
    if (a === 'qBack') return qBack();
    if (a === 'goQ') return goStep({w: +b.dataset.w, q: +b.dataset.q, back: true});
    if (a === 'briefOk'){store('bs-brief-' + sess.code, 1); render(); return scrollTo(0, 0)}
  }catch(e){fail(e)}
}

// Felt-ændringer: p = 'me' (mit bud), 'k' (facit)
function target(p, w){
  if (p === 'me'){ensureDraft(); return draft.wines[w]}
  return {...keyOf(w)};
}
function setField(p, w, k, v){
  const o = target(p, w);
  if (k === 'land' && o.land !== v){
    o.region = ''; if (o.type && !(TYPES[v] || SWEET).includes(o.type)) o.type = '';
    openOther.delete(`${w}:${p}-region`); openOther.delete(`${w}:${p}-type`);
  }
  if (p === 'me'){o[k] = v; saveDraft(); return Promise.resolve()}
  // Facit gemmes felt for felt, så hurtige ændringer i flere felter ikke overskriver hinanden.
  const upd = {[`key.${w}.${k}`]: v};
  if (k === 'land' && keyOf(w).land !== v){upd[`key.${w}.region`] = ''; if (o.type !== keyOf(w).type) upd[`key.${w}.type`] = o.type}
  return F.updateDoc(tRef('private', 'grade'), upd).then(() => republish(w));
}
function fieldIds(t){const m = t.id.match(/^f-(\d+)-(me|k)-(\w+?)(-o)?$/); return m && {w: +m[1], p: m[2], k: m[3]}}

app.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (b) act(b.dataset.a, b);
});
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'joinCode') act('join');
  if (e.target.id === 'claimPin') act('claim');
});
app.addEventListener('input', e => {
  const t = e.target;
  if ('sn' in t.dataset){setup.names[+t.dataset.sn] = t.value; return}
  if (t.tagName !== 'INPUT' || t.dataset.combo) return;    // søgefelter gemmes først ved valg eller når man forlader feltet
  const f = fieldIds(t); if (!f) return;
  setField(f.p, f.w, f.k, t.value).then(nextLabel).catch(fail);
});
// Et valg i en drop-down aflæses bare. Drop-downen selv tegnes ikke om (så den ikke springer op igen);
// kun felter, der afhænger af valget, opdateres: region og type, når landet skifter, og "Andet"-tekstfeltet.
function redrawField(p, w, k, o){
  const el = $(`f-${w}-${p}-${k}`)?.closest('label');
  if (el) el.outerHTML = field(CATS.find(c => c.k === k), o, p, w, oo(w));
}
app.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'setupMe'){setup.me = +t.value; return setupView()}
  if (t.id === 'setupWines'){setup.wines = +t.value; return}
  if (t.tagName !== 'SELECT') return;
  const f = fieldIds(t); if (!f) return;
  const key = `${f.w}:${f.p}-${f.k}`;
  const other = t.value === '__o', wasOther = !!$(`f-${f.w}-${f.p}-${f.k}-o`);
  const v = other ? '' : t.value;
  if (other) openOther.add(key); else openOther.delete(key);
  const o = {...target(f.p, f.w)};
  if (f.k === 'land' && o.land !== v){o.region = ''; if (o.type && !(TYPES[v] || SWEET).includes(o.type)) o.type = ''}
  o[f.k] = v;
  if (f.k === 'land'){redrawField(f.p, f.w, 'region', o); redrawField(f.p, f.w, 'type', o)}
  if (other !== wasOther){
    redrawField(f.p, f.w, f.k, o);
    if (other) $(`f-${f.w}-${f.p}-${f.k}-o`)?.focus();
  }
  t.blur?.();
  setField(f.p, f.w, f.k, v).then(nextLabel).catch(fail);
});

// ---------- Søgefelter kombineret med drop-down (land, region, druer, årgang, type) ----------
// Trykker man i feltet, vises hele listen. Skriver man, filtreres den, også på synonymer.
// Et tryk på et svar vælger det og lukker listen. Skriver man et navn, der findes, rettes det til listens
// stavemåde, når man forlader feltet; ellers gælder det, man har skrevet, som eget svar.
function comboItems(inp){
  const f = fieldIds(inp); if (!f) return {f, groups: []};
  if (f.k === 'drue' || f.k === 'drue2') return {f, groups: [['Røde', RED], ['Hvide', WHITE]]};
  return {f, groups: [['', listFor(f.k, target(f.p, f.w).land || '') || []]]};
}
const canon = (inp, v) => {
  const n = norm(v); if (!n) return null;
  for (const [, l] of comboItems(inp).groups) for (const o of l) if (norm(o) === n || o.split('/').some(x => norm(x) === n)) return o;
  return null;
};
function comboOpen(inp){
  const ul = $(inp.id + '-l'); if (!ul) return;
  const {groups} = comboItems(inp), q = norm(inp.value);
  if (!ul.hidden && ul.dataset.q === q) return;          // allerede åben med samme søgning: behold scroll-positionen
  ul.dataset.q = q;
  const hit = o => !q || norm(o).includes(q) || o.split('/').some(x => norm(x).includes(q));
  let html = groups.map(([t, l]) => {const m = l.filter(hit); return m.length ? (t ? `<li class="cg" role="presentation">${t}</li>` : '') + m.map(o => `<li role="option" data-opt="${esc(o)}" class="${o === inp.value ? 'on' : ''}">${esc(o)}</li>`).join('') : ''}).join('');
  const own = inp.value.trim();
  if (own && !groups.some(([, l]) => l.includes(own))) html += `<li role="option" data-opt="${esc(own)}" class="own">Brug “${esc(own)}”</li>`;
  if (!html) html = '<li class="cg">Ingen svar passer</li>';
  ul.innerHTML = html; ul.hidden = false; inp.setAttribute('aria-expanded', 'true');
}
function comboClose(inp){const ul = $(inp.id + '-l'); if (ul){ul.hidden = true; ul.innerHTML = ''; delete ul.dataset.q} inp.setAttribute('aria-expanded', 'false')}
function comboSave(inp, v){
  const f = fieldIds(inp); if (!f) return;
  inp.value = v; inp.dataset.last = v;
  const before = target(f.p, f.w).land;
  setField(f.p, f.w, f.k, v).then(nextLabel).catch(fail);
  // Skifter landet, får region og type på samme skærm (værtens facit) nye lister
  if (f.k === 'land' && before !== v){const o = {...target(f.p, f.w), land: v, region: ''}; redrawField(f.p, f.w, 'region', o); redrawField(f.p, f.w, 'type', o)}
}
function comboPick(inp, v){comboClose(inp); comboSave(inp, v); inp.blur()}
app.addEventListener('focusin', e => {if (e.target.dataset?.combo){comboOpen(e.target); e.target.select?.()}});
app.addEventListener('focusout', e => {
  const t = e.target; if (!t.dataset?.combo) return;
  const f = fieldIds(t), v = t.value.trim(), saved = f ? target(f.p, f.w)[f.k] || '' : '';
  const c = canon(t, v) || v;
  if (c !== saved && c !== t.dataset.last) comboSave(t, c); else if (t.value !== c) t.value = c;
  setTimeout(() => {if (document.activeElement !== t && Date.now() - inList > 1500) comboClose(t)}, 350);
});
app.addEventListener('input', e => {
  const t = e.target; if (!t.dataset?.combo) return;
  comboOpen(t);
  const b = $('qNext'); if (b && !ui.step?.back) b.textContent = t.value.trim() ? 'Næste →' : 'Spring over →';
});
// Et svar vælges først ved et rigtigt tryk (click), så man kan trække og scrolle i listen med fingeren.
// Med mus holdes fokus i feltet, mens man klikker i listen.
// Rører man listen (fx for at scrolle), må feltet gerne miste fokus, uden at listen lukker.
// Listen lukker ved et valg, eller når man rører noget uden for feltet og listen.
let inList = 0;
document.addEventListener('pointerdown', e => {
  if (e.target.closest?.('.combol')){inList = Date.now(); if (e.pointerType === 'mouse') e.preventDefault()}
}, true);
// Lukkes efter klikket (ikke ved berøring), så knapper under listen ikke flytter sig under fingeren.
document.addEventListener('click', e => {
  const c = e.target.closest?.('.combo');
  document.querySelectorAll('.combol:not([hidden])').forEach(ul => {if (!c || !c.contains(ul)) comboClose(ul.closest('.combo').querySelector('input'))});
});
app.addEventListener('click', e => {
  if (!e.target.closest?.('.combol')) return;
  e.preventDefault();
  const li = e.target.closest('[data-opt]');
  if (li) comboPick(li.closest('.combo').querySelector('input'), li.dataset.opt);
});
app.addEventListener('keydown', e => {
  const t = e.target; if (!t.dataset?.combo) return;
  const ul = $(t.id + '-l'), items = ul ? [...ul.querySelectorAll('[data-opt]')] : [];
  if (e.key === 'Escape'){comboClose(t); return}
  if (ul?.hidden && e.key === 'ArrowDown'){comboOpen(t); return}
  if (!items.length) return;
  let i = items.findIndex(li => li.classList.contains('act'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    e.preventDefault(); items[i]?.classList.remove('act');
    i = e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1);
    items[i].classList.add('act'); items[i].scrollIntoView({block: 'nearest'});
  }
  if (e.key === 'Enter'){e.preventDefault(); comboPick(t, i >= 0 ? items[i].dataset.opt : canon(t, t.value) || t.value.trim())}
});

// Når telefonen vågner (skærmen låses op, man skifter tilbage til browseren) eller får net igen,
// forbindes der på ny, så man ser den aktuelle status, fx at en vin er blevet vist.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden){hiddenAt = Date.now(); return}
  if (sess?.code && db && Date.now() - hiddenAt > 3000) listen(sess.code);
});
addEventListener('online', () => {if (sess?.code && db) listen(sess.code)});

init().catch(e => {app.innerHTML = `<section class="card"><h2>Siden kunne ikke starte</h2><p class="lead">${esc(e.message)}</p></section>`});

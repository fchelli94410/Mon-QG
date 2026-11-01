// Voix directe dans Mon QG : on parle normalement, la réponse revient à voix haute, sans quitter l'appli.
// Moteur : Gemini Live (Google, offre gratuite). Les actions (tâches, projets, journal, relances)
// passent par /api/voix, qui réutilise exactement celles du connecteur Claude.
import { etireur } from './etire.js?v=1';
// Réglages de la voix (Réglages > Voix) : nom de la voix Google et débit.
// « accéléré » = son accéléré après coup (×1,25, sans effet canard) ; « naturel » = la voix parle vite elle-même, intonations intactes.
const pref = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const RATE_OF = () => (pref('qg_vx_debit', 'accelere') === 'naturel' ? 1 : 1.25);
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';

let S = null; // session en cours
// Micro gardé ouvert un moment après « Terminer » : sur iPhone, l'appli installée redemande l'autorisation
// à chaque nouvelle ouverture du micro. On le réutilise donc pendant 15 min, puis on le coupe.
let MIC = null, MIC_TIMER = null;
const MIC_KEEP = 15 * 60000;
function getMic() {
  clearTimeout(MIC_TIMER);
  if (MIC && MIC.getAudioTracks().some((t) => t.readyState === 'live')) {
    MIC.getAudioTracks().forEach((t) => { t.enabled = true; });
    return Promise.resolve(MIC);
  }
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then((st) => (MIC = st));
}
function releaseMic() {
  if (!MIC) return;
  MIC.getAudioTracks().forEach((t) => { t.enabled = false; });
  clearTimeout(MIC_TIMER);
  MIC_TIMER = setTimeout(() => { try { MIC.getTracks().forEach((t) => t.stop()); } catch { /* rien */ } MIC = null; }, MIC_KEEP);
}
document.addEventListener('visibilitychange', () => {
  // appli quittée : on coupe vraiment le micro
  if (document.hidden && !S && MIC) { clearTimeout(MIC_TIMER); try { MIC.getTracks().forEach((t) => t.stop()); } catch { /* rien */ } MIC = null; }
});

const CAPTURE = `class Cap extends AudioWorkletProcessor{constructor(o){super();this.r=o.processorOptions.rate/16000;this.b=[];this.t=0}
process(i){const c=i[0]&&i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){this.t+=1;if(this.t>=this.r){this.t-=this.r;const s=Math.max(-1,Math.min(1,c[k]));this.b.push(s<0?s*32768:s*32767)}}
if(this.b.length>=1600){this.port.postMessage(Int16Array.from(this.b).buffer,[]);this.b=[]}return true}}registerProcessor('cap',Cap)`;

const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

function ui() {
  let el = document.getElementById('voix');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'voix';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Parler à Mon QG');
  el.innerHTML = `<div class="vx-box">
    <div class="vx-bar">
      <button class="vx-orb" type="button" aria-label="Couper la parole"><span></span></button>
      <p class="vx-state">Connexion…</p>
      <button class="vx-size" type="button" aria-label="Réduire la bulle">–</button>
      <button class="vx-end" type="button">Terminer</button>
    </div>
    <div class="vx-log" aria-live="polite"></div>
  </div>`;
  document.body.appendChild(el);
  el.querySelector('.vx-end').addEventListener('click', () => stopVoice());
  // grande bulle par défaut (lire un mail, valider) ; « – » la réduit à 2 lignes pour voir le tableau de bord, choix gardé
  const setSize = (small) => { el.classList.toggle('vx-small', small); const b = el.querySelector('.vx-size'); b.textContent = small ? '+' : '–'; b.setAttribute('aria-label', small ? 'Agrandir la bulle' : 'Réduire la bulle'); try { localStorage.setItem('qg_vx_small', small ? '1' : ''); } catch { /* rien */ } const log = el.querySelector('.vx-log'); log.scrollTop = log.scrollHeight; };
  let small0 = false; try { small0 = localStorage.getItem('qg_vx_small') === '1'; } catch { /* rien */ }
  setSize(small0);
  el.querySelector('.vx-size').addEventListener('click', () => setSize(!el.classList.contains('vx-small')));
  el.querySelector('.vx-orb').addEventListener('click', () => S && stopPlayback());
  if (!document.getElementById('voix-css')) {
    const st = document.createElement('style');
    st.id = 'voix-css';
    st.textContent = `#voix{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:999;width:min(440px,calc(100% - 32px));pointer-events:none}
@media (min-width:900px){#voix{left:auto;right:24px;transform:none;bottom:24px;width:460px}}
#voix .vx-box{pointer-events:auto;display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:22px;background:var(--card);color:var(--text);box-shadow:0 10px 32px rgba(0,0,0,.18),0 0 0 1px color-mix(in srgb,var(--text) 8%,transparent)}
#voix .vx-bar{display:flex;align-items:center;gap:12px}
#voix .vx-orb{flex:none;width:48px;height:48px;border-radius:50%;border:0;background:var(--accent);box-shadow:0 0 0 0 var(--accent-soft);cursor:pointer;display:grid;place-items:center}
#voix .vx-orb span{width:16px;height:16px;border-radius:50%;background:#fff;opacity:.9}
#voix .vx-orb{transition:transform 80ms linear,box-shadow 80ms linear}
#voix[data-s=parle] .vx-orb{animation:vxt .5s ease-in-out infinite alternate}
#voix[data-s=reflechit] .vx-orb{opacity:.6}
@keyframes vxp{0%{box-shadow:0 0 0 0 var(--accent-soft)}70%{box-shadow:0 0 0 14px transparent}100%{box-shadow:0 0 0 0 transparent}}
@keyframes vxt{from{transform:scale(1)}to{transform:scale(1.1)}}
#voix .vx-state{flex:1;margin:0;font-weight:800;font-size:16px}
#voix .vx-log{height:min(52vh,460px);overflow:auto;display:flex;flex-direction:column;gap:10px;font-size:17px;line-height:1.45;padding:2px 2px 4px;-webkit-overflow-scrolling:touch}
@media (min-width:900px){#voix .vx-log{height:min(62vh,560px)}}
#voix.vx-small .vx-log{height:auto;max-height:84px;font-size:15px;gap:4px}
#voix .vx-size{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:var(--card-2);color:var(--text);font:inherit;font-weight:800;font-size:20px;line-height:1;cursor:pointer}
#voix .vx-log:empty{display:none}
#voix .vx-log p{margin:0;color:var(--text);max-width:88%;align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere}
#voix .vx-log p.moi{align-self:flex-end;background:var(--card-2);padding:8px 12px;border-radius:16px 16px 4px 16px;color:var(--muted)}
#voix.vx-small .vx-log p{max-width:100%}
#voix.vx-small .vx-log p.moi{background:none;padding:0}
#voix .vx-end{flex:none;border:0;border-radius:999px;padding:10px 16px;font:inherit;font-weight:800;font-size:14px;background:var(--text);color:var(--bg);cursor:pointer}
.vx-hl{position:relative;z-index:2;outline:3px solid var(--accent)!important;outline-offset:3px;border-radius:14px;animation:vxhl 1.2s ease-in-out 3}
@keyframes vxhl{0%,100%{outline-color:var(--accent)}50%{outline-color:transparent}}
@media (prefers-reduced-motion:reduce){#voix .vx-orb,.vx-hl{animation:none!important}}`;
    document.head.appendChild(st);
  }
  return el;
}

function setState(s, label) {
  const el = document.getElementById('voix');
  if (!el) return;
  el.dataset.s = s;
  el.querySelector('.vx-state').textContent = label;
}

function addLine(who, text) {
  const log = document.querySelector('#voix .vx-log');
  if (!log || !text) return;
  let last = log.lastElementChild;
  if (!last || last.dataset.who !== who || last.dataset.done) {
    last = document.createElement('p');
    last.dataset.who = who;
    if (who === 'moi') last.className = 'moi';
    log.appendChild(last);
    while (log.children.length > 40) log.firstElementChild.remove();
  }
  last.textContent += text;
  log.scrollTop = log.scrollHeight;
  // mémoire : on garde tout le fil de la conversation (pas seulement les 2 lignes affichées)
  if (S) {
    const fil = S.fil;
    const l = fil[fil.length - 1];
    if (l && l.qui === who && !l.fini) l.texte += text; else fil.push({ qui: who, texte: text });
  }
}
function closeLine() {
  const last = document.querySelector('#voix .vx-log p:last-child'); if (last) last.dataset.done = '1';
  if (S && S.fil.length) S.fil[S.fil.length - 1].fini = true;
}

// Le rond du micro suit la voix de Franck : il grossit quand il parle, plus il parle fort, plus il grossit.
function vumetre(ctx, src) {
  const an = ctx.createAnalyser();
  an.fftSize = 512;
  src.connect(an);
  const data = new Float32Array(an.fftSize);
  let lvl = 0;
  const tick = () => {
    const el = document.getElementById('voix');
    const orb = el && el.querySelector('.vx-orb');
    if (!S || S.src !== src || !orb) return;
    an.getFloatTimeDomainData(data);
    let s = 0;
    for (let i = 0; i < data.length; i++) s += data[i] * data[i];
    const v = Math.min(1, Math.sqrt(s / data.length) * 10);
    lvl = v > lvl ? lvl * 0.4 + v * 0.6 : lvl * 0.85; // monte vite, redescend en douceur
    if (el.dataset.s === 'parle') { orb.style.transform = ''; orb.style.boxShadow = ''; }
    else { orb.style.transform = `scale(${(1 + lvl * 0.5).toFixed(3)})`; orb.style.boxShadow = `0 0 0 ${Math.round(lvl * 18)}px var(--accent-soft)`; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function stopPlayback() {
  if (!S) return;
  for (const src of S.playing) { try { src.stop(); } catch { /* déjà fini */ } }
  S.playing = [];
  S.playAt = 0;
  S.etire.reset();
}

const vxVolume = () => { const v = Number(pref('qg_vx_vol', '100')); return Math.max(0, Math.min(100, isNaN(v) ? 100 : v)) / 100; };
window.qgVxVolume = (v) => { if (S && S.gain) S.gain.gain.value = v / 100; };
function play(buf) {
  const pcm = new Int16Array(buf);
  const f = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) f[i] = pcm[i] / 32768;
  playF(S.etire.push(f));
}
function playEnd() { if (S) playF(S.etire.flush()); } // fin du tour : le reste du son
function playF(f) {
  if (!f.length) return;
  const ctx = S.out;
  const ab = ctx.createBuffer(1, f.length, 24000);
  ab.getChannelData(0).set(f);
  const src = ctx.createBufferSource();
  src.buffer = ab;
  // volume choisi dans Réglages (0 à 100 %) : sur iPhone, les boutons ne descendent pas sous un certain niveau quand le micro est ouvert
  if (!S.gain) { S.gain = ctx.createGain(); S.gain.connect(ctx.destination); }
  S.gain.gain.value = vxVolume();
  src.connect(S.gain);
  const at = Math.max(ctx.currentTime + 0.03, S.playAt || 0);
  src.start(at);
  S.playAt = at + ab.duration;
  S.playing.push(src);
  src.onended = () => {
    if (!S) return;
    S.playing = S.playing.filter((x) => x !== src);
    if (!S.playing.length && S.ws && S.ws.readyState === 1) setState('ecoute', 'Je t’écoute…');
  };
  setState('parle', 'Je te réponds…');
}

// --- Ce que Franck voit à l'écran ---
const SEL = '.card, .wcard, .rdv-row, .hproj, .proj, .pstep, .idea, .tri, article.mail, article.rel-item';
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const label = (el) => norm(el.innerText || el.textContent).slice(0, 160);
function visibleItems() {
  const h = window.innerHeight;
  return [...document.querySelectorAll(SEL)].filter((el) => el.offsetParent && !el.closest('#voix'))
    .map((el) => { const r = el.getBoundingClientRect(); return { el, txt: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140), vu: r.bottom > 0 && r.top < h }; });
}
function screenTool() {
  const items = visibleItems();
  const zone = (el) => { const sec = el.closest('section, .block'); const t = sec && sec.querySelector('h1, h2'); return t ? t.textContent.trim() : ''; };
  const list = items.sort((a, b) => b.vu - a.vu).slice(0, 30).map((x) => ({ bloc: zone(x.el), texte: x.txt, a_l_ecran: x.vu }));
  return { ecran: (document.querySelector('h1') || {}).textContent || 'Mon QG', elements: list };
}
let HL = null;
function applyHL() {
  if (!HL || Date.now() > HL.until) { HL = null; return; }
  const want = norm(HL.texte).split(' ').filter((w) => w.length > 2);
  if (!want.length) return;
  let best = null, score = 0;
  for (const { el } of visibleItems()) {
    const t = label(el);
    const sc = want.filter((w) => t.includes(w)).length / want.length;
    if (sc > score) { score = sc; best = el; }
  }
  document.querySelectorAll('.vx-hl').forEach((e) => e !== best && e.classList.remove('vx-hl'));
  if (!best || score < 0.5) return false;
  if (!best.classList.contains('vx-hl')) {
    best.classList.add('vx-hl');
    if (!HL.scrolled) { HL.scrolled = true; best.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }
  return true;
}
let OBS = null;
function showTool(args) {
  HL = { texte: args.texte || '', until: Date.now() + 9000, scrolled: false };
  const ok = applyHL();
  if (!OBS) { OBS = new MutationObserver(() => { if (HL) applyHL(); }); OBS.observe(document.getElementById('app') || document.body, { childList: true, subtree: true }); }
  setTimeout(() => { if (HL && Date.now() > HL.until) { document.querySelectorAll('.vx-hl').forEach((e) => e.classList.remove('vx-hl')); HL = null; } }, 9200);
  return ok === false ? { result: 'Pas trouvé à l’écran.' } : { result: 'Surligné.' };
}
// « Terminer » à la voix : on laisse la voix finir son au revoir, puis on coupe comme le bouton Terminer.
function endTool() {
  const st = S;
  setTimeout(() => { if (S && S === st) stopVoice(); }, 2600);
  return { result: 'Conversation fermée dans 2 secondes. Ne dis plus rien d’autre que ton au revoir.' };
}
const LOCAL = { ce_que_je_vois: () => ({ result: screenTool() }), montrer: showTool, terminer: endTool };

// ---------- Claude au fil de l'eau ----------
// La voix (Gemini) ne fait que lire : dès que Claude a écrit une phrase, on la lui envoie à lire mot pour mot,
// pendant que Claude continue d'écrire la suite. Premier mot entendu en quelques secondes au lieu d'attendre la fin.
const LIRE = 'Dis ceci à voix haute, comme un coach plein d’énergie, vite, avec des intonations vivantes et de l’émotion, en gardant exactement le sens, les noms, les dates et les chiffres, sans rien ajouter avant ni après : ';
function claudeFlux(question) {
  if (!S) return;
  const st = { buf: '', parts: [], done: false, sent: 0, err: null, ctl: new AbortController() };
  if (S.claude) S.claude.ctl.abort(); // nouvelle question : on arrête la réponse d'avant
  S.claude = st;
  setState('reflechit', 'Claude réfléchit…');
  // Découpe : la 1re phrase seule (pour parler vite), ensuite par paquets de 2 phrases.
  // Une phrase n'est finie que si la ponctuation est suivie d'un espace (évite de couper « 3.200 »).
  const cut = (final) => {
    for (;;) {
      const want = st.sent === 0 ? 1 : 2;
      const re = final ? /[^.!?…]*[.!?…]+["»)]?(?:\s+|$)/g : /[^.!?…]*[.!?…]+["»)]?\s+/g;
      let m, n = 0, end = 0;
      while (n < want && (m = re.exec(st.buf)) && m[0]) { n++; end = re.lastIndex; }
      if (n < want) {
        if (final && st.buf.trim()) { st.parts.push(st.buf.trim()); st.buf = ''; st.sent++; }
        return;
      }
      const chunk = st.buf.slice(0, end).trim();
      st.buf = st.buf.slice(end);
      if (chunk) { st.parts.push(chunk); st.sent++; }
    }
  };
  const pump = () => {
    if (!S || S.claude !== st) return;
    if (S.busy || !S.ws || S.ws.readyState !== 1) return;
    const next = st.parts.shift();
    if (next) {
      S.busy = true;
      S.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: LIRE + next }] }], turnComplete: true } }));
      return;
    }
    if (st.done) {
      S.claude = null;
      if (st.err) {
        S.busy = true;
        S.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: st.sent ? "Dis seulement : « Claude a été coupé, repose-moi la question si besoin. »" : "Dis seulement : « Claude ne répond pas pour le moment, repose-moi la question dans un instant. »" }] }], turnComplete: true } }));
      }
    }
  };
  st.pump = pump;
  (async () => {
    try {
      const r = await fetch('/api/voix', { method: 'POST', credentials: 'same-origin', signal: st.ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claude_flux', question, fil: S.fil.slice(-10) }) });
      if (!r.ok || !r.body) throw new Error('injoignable');
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let line = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        line += dec.decode(value, { stream: true });
        let k;
        while ((k = line.indexOf('\n')) >= 0) {
          const l = line.slice(0, k); line = line.slice(k + 1);
          let m; try { m = JSON.parse(l); } catch { continue; }
          if (m.t) { st.buf += m.t; cut(false); pump(); }
          if (m.erreur) st.err = m.erreur;
          if (m.fin && m.modif && S && typeof S.onChange === 'function') S.onChange(); // Claude a changé une tâche : l'écran suit
        }
      }
    } catch (e) { st.err = e.message || 'injoignable'; }
    cut(true);
    st.done = true;
    pump();
  })();
}

async function runTools(calls) {
  // Claude : réponse immédiate à la voix, puis lecture au fil de l'eau (voir claudeFlux).
  const viaClaude = calls.filter((c) => c.name === 'demander_a_claude');
  if (viaClaude.length) {
    if (S && S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ toolResponse: { functionResponses: viaClaude.map((c) => ({ id: c.id, name: c.name, response: { result: { statut: "Claude est en train de répondre. Ne dis RIEN maintenant : sa réponse va t'arriver morceau par morceau, et tu la liras mot pour mot." } } })) } }));
    claudeFlux(String((viaClaude[0].args || {}).question || ''));
    calls = calls.filter((c) => c.name !== 'demander_a_claude');
    if (!calls.length) return;
  }
  setState('reflechit', 'Je regarde…');
  const responses = await Promise.all(calls.map(async (fc) => {
    let response;
    if (LOCAL[fc.name]) { try { response = LOCAL[fc.name](fc.args || {}); } catch (e) { response = { error: 'Écran indisponible.' }; } return { id: fc.id, name: fc.name, response }; }
    try {
      // jamais d'attente sans fin : au bout de 25 s, on rend la main à la voix avec un message d'erreur
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), fc.name === 'demander_a_claude' ? 62000 : 25000);
      const r = await fetch('/api/voix', { method: 'POST', credentials: 'same-origin', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'outil', name: fc.name, args: fc.args || {} }) }).finally(() => clearTimeout(timer));
      const d = await r.json();
      response = d.error ? { error: d.message || d.error } : { result: d.result };
    } catch (e) { response = { error: e && e.name === 'AbortError' ? 'Trop long, pas de réponse : dis-le à Franck.' : 'Mon QG ne répond pas.' }; }
    return { id: fc.id, name: fc.name, response };
  }));
  if (S && S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
  if (S && typeof S.onChange === 'function' && calls.some((c) => !LOCAL[c.name])) S.onChange();
}

function onMessage(raw) {
  if (!S) return;
  let m;
  try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
  if (m.setupComplete) {
    S.ready = true;
    setState('ecoute', 'Je t’écoute…');
    // démarrage avec une demande toute prête (ex. bouton « Faire mon bilan »)
    if (S.debut && S.ws && S.ws.readyState === 1) {
      S.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: S.debut }] }], turnComplete: true } }));
      if (!/^Lis-moi mon brief/.test(S.debut)) addLine('moi', S.debut);
      S.debut = '';
    }
    return;
  }
  if (m.toolCall && m.toolCall.functionCalls) { runTools(m.toolCall.functionCalls); return; }
  const sc = m.serverContent;
  if (!sc) return;
  if (sc.modelTurn) S.busy = true;
  if (sc.interrupted) {
    stopPlayback(); setState('ecoute', 'Je t’écoute…');
    if (S.claude) { S.claude.parts = []; S.claude.pump = null; S.claude.ctl.abort(); S.claude = null; } // Franck a coupé la parole : on arrête Claude
  }
  if (sc.inputTranscription && sc.inputTranscription.text) addLine('moi', sc.inputTranscription.text);
  if (sc.outputTranscription && sc.outputTranscription.text) addLine('qg', sc.outputTranscription.text);
  if (sc.modelTurn && sc.modelTurn.parts) {
    for (const p of sc.modelTurn.parts) if (p.inlineData && p.inlineData.data) play(unb64(p.inlineData.data));
  }
  if (sc.turnComplete) {
    playEnd();
    closeLine();
    S.busy = false;
    if (S.claude && S.claude.pump) S.claude.pump();
  }
}

// Fin de conversation : le serveur en fait un petit résumé dans le Journal (la voix s'en souviendra la prochaine fois).
// Envoyé en arrière-plan (keepalive) : Franck ne l'attend pas, même s'il ferme l'appli.
function memoriser(fil) {
  const lignes = (fil || []).map((l) => ({ qui: l.qui, texte: String(l.texte || '').trim().slice(0, 600) })).filter((l) => l.texte);
  if (!lignes.some((l) => l.qui === 'moi')) return;
  let body = JSON.stringify({ action: 'memoriser', lignes });
  while (body.length > 60000 && lignes.length > 2) { lignes.shift(); body = JSON.stringify({ action: 'memoriser', lignes }); }
  try { fetch('/api/voix', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {}); } catch { /* rien */ }
}

export function voiceActive() { return !!S; }

// Démarre la conversation. Doit être appelée directement depuis le geste (appui sur le gros micro).
// onFail(raison) : appelée si la voix ne peut pas démarrer (on repasse alors par l'appli Claude).
export function startVoice({ onFail, onChange, debut } = {}) {
  if (S) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !navigator.mediaDevices || !window.WebSocket) { onFail && onFail('navigateur'); return; }
  // créés pendant le geste : obligatoire sur iPhone pour avoir le son
  let out;
  try { out = new AC({ sampleRate: 24000 }); } catch { out = new AC(); }
  const inp = new AC();
  out.resume(); inp.resume();
  S = { out, inp, etire: etireur(RATE_OF()), playing: [], playAt: 0, ready: false, onChange, fil: [], debut: debut || '' };
  ui();
  setState('connexion', 'Connexion…');
  const fail = (why) => { stopVoice(); onFail && onFail(why); };

  const micP = getMic();
  const tokP = fetch('/api/voix', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'token' }) })
    .then((r) => r.json().then((d) => { if (!r.ok || !d.token) throw new Error(d.message || 'jeton'); return d; }));

  Promise.all([micP, tokP]).then(async ([stream, cfg]) => {
    if (!S) { releaseMic(); return; }
    S.stream = stream;
    const url = URL.createObjectURL(new Blob([CAPTURE], { type: 'application/javascript' }));
    await inp.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    if (!S) return;
    const ws = new WebSocket(WS + encodeURIComponent(cfg.token));
    ws.binaryType = 'arraybuffer';
    S.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({
        setup: {
          model: cfg.model,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { languageCode: 'fr-FR', voiceConfig: { prebuiltVoiceConfig: { voiceName: pref('qg_vx_nom', '') || cfg.voice || 'Charon' } } }
          },
          systemInstruction: { parts: [{ text: cfg.instructions }] },
          tools: [{ functionDeclarations: cfg.tools }],
          inputAudioTranscription: {},
          outputAudioTranscription: {}
        }
      }));
      const src = inp.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(inp, 'cap', { processorOptions: { rate: inp.sampleRate } });
      node.port.onmessage = (e) => {
        if (S && S.ready && ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(e.data), mimeType: 'audio/pcm;rate=16000' } } }));
      };
      src.connect(node);
      S.node = node; S.src = src;
      vumetre(inp, src);
    };
    ws.onmessage = (e) => onMessage(e.data);
    ws.onerror = () => {};
    ws.onclose = (e) => {
      if (!S) return;
      if (!S.ready) { console.warn('Voix : connexion refusée', e.code, e.reason); fail('connexion'); return; }
      setState('fin', e.code === 1000 ? 'Conversation terminée' : 'Coupé : ' + (e.reason || 'réseau'));
      setTimeout(() => stopVoice(), 1500);
    };
  }).catch((e) => { console.warn('Voix :', e && e.message); fail(e && e.name === 'NotAllowedError' ? 'micro' : 'connexion'); });
}

export function stopVoice() {
  if (!S) return;
  const s = S;
  S = null;
  if (s.claude) s.claude.ctl.abort();
  try { s.ws && s.ws.close(1000); } catch { /* rien */ }
  try { s.src && s.src.disconnect(); } catch { /* rien */ }
  releaseMic();
  for (const src of s.playing) { try { src.stop(); } catch { /* rien */ } }
  try { s.inp.close(); s.out.close(); } catch { /* rien */ }
  memoriser(s.fil);
  const el = document.getElementById('voix');
  if (el) el.remove();
  document.querySelectorAll('.vx-hl').forEach((e) => e.classList.remove('vx-hl')); HL = null;
  if (typeof s.onChange === 'function') s.onChange();
}

// Banc de mesure de la voix Mon QG (à lancer sur le PC, dans le dossier MonQG-Pont) :
//   node banc.js [app|vercel|direct] banc/q1.wav banc/q2.wav ...
// Joue chaque phrase enregistrée comme si Franck parlait au micro (Gemini Live, mêmes réglages et même
// logique que public/voix.js), puis mesure chaque étape à partir de la fin de la phrase :
//   outil = Gemini transmet à Claude ; attente = 1er son de « Je regarde » ; texte = 1er mot de Claude ;
//   son = 1er son de la réponse de Claude ; fin = fin de la lecture. Référence : Claude seul (1er mot, en local).
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const KEY = fs.readFileSync(path.join(DIR, 'cle.txt'), 'utf8').trim();
const QG = 'https://mon-qg.vercel.app/api/voix';
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
const LIRE = 'Lis ceci à voix haute, mot pour mot, sans rien ajouter avant ni après : ';
const ATTENTE = 'Je regarde.';
const mode = process.argv[2] || 'app'; // app = comme le navigateur (pont en direct avec le passe signé)
let PONT = null;
const files = process.argv.slice(3);
const tunnel = () => (fs.readFileSync(path.join(DIR, 'pont.log'), 'utf8').match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g) || []).pop();

async function flux(question, onText) {
  const r = mode === 'app' && PONT
    ? await fetch(PONT.url + '/flux', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-passe': PONT.passe }, body: JSON.stringify({ question }) })
    : mode === 'direct'
    ? await fetch(tunnel() + '/flux', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-key': KEY }, body: JSON.stringify({ question }) })
    : await fetch(QG, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-key': KEY }, body: JSON.stringify({ action: 'claude_flux', question }) });
  const reader = r.body.getReader(); const dec = new TextDecoder(); let line = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    line += dec.decode(value, { stream: true }); let k;
    while ((k = line.indexOf('\n')) >= 0) { const l = line.slice(0, k); line = line.slice(k + 1); try { const m = JSON.parse(l); if (m.t) onText(m.t); if (m.erreur) throw new Error(m.erreur); } catch (e) { if (e.message && !/JSON/.test(e.message)) throw e; } }
  }
}

async function reference(question) {
  const t0 = Date.now(); let first = 0;
  const r = await fetch('http://127.0.0.1:8787/flux', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-key': KEY }, body: JSON.stringify({ question }) });
  const reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; if (!first && /"t"/.test(Buffer.from(value).toString())) first = Date.now() - t0; }
  return { premier_mot: first, fin: Date.now() - t0 };
}

function run(file) {
  return new Promise(async (resolve) => {
    const pcm = fs.readFileSync(file).subarray(44);
    const cfg = await fetch(QG, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-key': KEY }, body: JSON.stringify({ action: 'token' }) }).then((r) => r.json());
    PONT = cfg.pont;
    if (mode === 'app' && PONT) await fetch(PONT.url + '/sante', { headers: { 'x-pont-passe': PONT.passe } }); // comme le navigateur : connexion réchauffée
    const ws = new WebSocket(WS + encodeURIComponent(cfg.token));
    const T = {}; let t0 = 0; const S = { heard: '', asked: false, lecture: false, busy: false, parts: [], done: false, dit: '', libre: 0, claudeTxt: '' };
    const at = (k) => { if (!T[k] && t0) T[k] = Date.now() - t0; };
    let silence = null;
    const finish = () => { clearInterval(silence); try { ws.close(); } catch { /* rien */ } resolve({ question: S.heard.trim(), etapes: T, lu: S.dit.trim(), claude: S.claudeTxt.trim(), gemini_seul_audio: S.libre }); };
    const pump = () => {
      if (S.busy || ws.readyState !== 1) return;
      const next = S.parts.shift();
      if (next) { (T.envois = T.envois || []).push((Date.now() - t0) + 'ms:' + next.length + 'car'); S.busy = true; S.lecture = true; S.reading = next; ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: LIRE + next }] }], turnComplete: true } })); return; }
      if (S.done) { at('fin'); setTimeout(finish, 300); }
    };
    const demander = (g, intro) => {
      if (S.asked) return false; S.asked = true;
      const q = S.heard.trim() || g; at('envoi_claude'); at('attente'); // « Je regarde » joué sur place
      let buf = '', sent = 0;
      const take = (end) => { const c = buf.slice(0, end).trim(); buf = buf.slice(end); if (!c) return; if (sent && S.parts.length) S.parts[S.parts.length - 1] += ' ' + c; else S.parts.push(c); sent++; };
      const cut = (final) => {
        if (!sent) { const m = /^[^.!?…]*[.!?…]+["»)]?\s+/.exec(buf); if (m) take(m[0].length); else { if (final) take(buf.length); return; } }
        if (final) return take(buf.length);
        const re = /[^.!?…]*[.!?…]+["»)]?\s+/g; let m, end = 0; while ((m = re.exec(buf)) && m[0]) end = re.lastIndex; if (end) take(end);
      };
      flux(q, (t) => { at('texte'); (T.morceaux = T.morceaux || []).length < 12 && T.morceaux.push((Date.now() - t0) + ':' + JSON.stringify(t)); S.claudeTxt += t; buf += t; cut(false); pump(); }).catch((e) => { T.erreur = e.message; }).finally(() => { cut(true); S.done = true; pump(); });
      return true;
    };
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: cfg.model, generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: 'fr-FR', voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice } } } }, systemInstruction: { parts: [{ text: cfg.instructions }] }, tools: [{ functionDeclarations: cfg.tools }], realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH', silenceDurationMs: 500 } }, inputAudioTranscription: {}, outputAudioTranscription: {} } }));
    ws.onmessage = async (e) => {
      const m = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(await e.data.arrayBuffer ? await e.data.arrayBuffer() : e.data).toString());
      if (m.setupComplete) {
        // la phrase au rythme réel (100 ms par paquet), puis du silence comme un vrai micro
        let i = 0; const step = 3200;
        const send = (buf) => ws.readyState === 1 && ws.send(JSON.stringify({ realtimeInput: { audio: { data: buf.toString('base64'), mimeType: 'audio/pcm;rate=16000' } } }));
        const tick = setInterval(() => {
          if (i < pcm.length) { send(pcm.subarray(i, i + step)); i += step; if (i >= pcm.length) t0 = Date.now(); return; }
          clearInterval(tick); silence = setInterval(() => send(Buffer.alloc(step)), 100);
        }, 100);
        setTimeout(() => { T.erreur = T.erreur || 'délai dépassé'; finish(); }, 60000);
        return;
      }
      if (m.toolCall) {
        at('outil');
        const c = m.toolCall.functionCalls.find((x) => x.name === 'demander_a_claude');
        if (c) demander((c.args || {}).question);
        ws.send(JSON.stringify({ toolResponse: { functionResponses: m.toolCall.functionCalls.map((x) => ({ id: x.id, name: x.name, response: { result: 'Transmis à Claude. Ne dis rien.' }, scheduling: 'SILENT' })) } }));
        return;
      }
      const sc = m.serverContent; if (!sc) return;
      if (sc.modelTurn) S.busy = true;
      if (sc.inputTranscription && sc.inputTranscription.text) { if (S.asked && S.done) { /* rien */ } else S.heard += sc.inputTranscription.text; }
      const audio = sc.modelTurn && sc.modelTurn.parts && sc.modelTurn.parts.some((p) => p.inlineData);
      if (audio) {
        if (!S.lecture) S.libre++;
        else at('son');
      }
      if (S.lecture && sc.outputTranscription && sc.outputTranscription.text) S.dit += sc.outputTranscription.text;
      if (sc.turnComplete) {
        (T.tours = T.tours || []).push((S.lecture ? 'lu@' : 'libre@') + (Date.now() - t0));
        const lisait = S.lecture; S.busy = false; S.lecture = false;
        if (!lisait && !S.asked && S.heard.trim()) demander('');
        pump();
      }
    };
    ws.onclose = (e) => { if (!T.fin) { T.erreur = T.erreur || ('fermé ' + e.code + ' ' + e.reason); finish(); } };
  });
}

(async () => {
  for (const f of files) {
    const r = await run(f);
    const txt = fs.readFileSync(f.replace(/\.wav$/, '.txt'), 'utf8').replace(/^﻿/, '').trim();
    r.reference_claude_seul = await reference(txt);
    console.log(JSON.stringify(r, null, 1));
  }
})();

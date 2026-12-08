// ORA1 (cahier, spec É6 et É9, plan de tests § 4.1) : le micro ne coupe pas pendant une pause. Un faux
// webkitSpeechRecognition imite Safari : il s'arrête seul après 5 s sans un mot. L'écoute doit être relancée seule tant
// que « Fini » n'est pas touché, et le texte déjà dicté gardé : 0 mot perdu. Entrée ne valide pas une dictée.
// Playwright et Chromium ne sont pas installés sur ce poste (plan § 6) : la logique du micro est isolée dans un module
// pur (public/micro.js), chargé ici tel quel, sans navigateur ; l'écran (public/jour.js) ne fait que le brancher.
// Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerDictee, entreeValide, joindre, brancherChamp, SILENCE_MAX_MS } from '../public/micro.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// Horloge virtuelle : rien n'attend vraiment.
function horloge() {
  let t = 0; let taches = [];
  return {
    get t() { return t; },
    plusTard(f, ms) { const tache = { quand: t + ms, f }; taches.push(tache); return tache; },
    annuler(tache) { taches = taches.filter((x) => x !== tache); },
    avancer(ms) {
      const fin = t + ms;
      for (;;) {
        taches.sort((a, b) => a.quand - b.quand);
        const prochaine = taches[0];
        if (!prochaine || prochaine.quand > fin) break;
        taches.shift(); t = prochaine.quand; prochaine.f();
      }
      t = fin;
    },
  };
}

// Faux webkitSpeechRecognition à la manière de Safari : coupe après 5 s de silence ; le dernier mot peut rester
// « provisoire » au moment de la coupure ; stop() rend le dernier résultat puis la fin.
function fauxSafari(h, { silenceMs = 5000, coupeTout = false, stopMuet = false } = {}) {
  const instances = [];
  let active = null;
  class FauxReco {
    constructor() { this.resultats = []; this.vivante = false; instances.push(this); }
    start() {
      if (active) throw new Error('InvalidStateError : déjà en écoute');
      this.vivante = true; active = this;
      this.minuterie = h.plusTard(() => this.couper(), coupeTout ? 10 : silenceMs);
    }
    entendre(mot, definitif) {
      const dernier = this.resultats[this.resultats.length - 1];
      if (dernier && !dernier.isFinal) this.resultats.pop();
      const r = [{ transcript: mot }]; r.isFinal = definitif;
      this.resultats.push(r);
      this.onresult?.({ results: this.resultats });
      h.annuler(this.minuterie);
      this.minuterie = h.plusTard(() => this.couper(), silenceMs);
    }
    couper() { if (!this.vivante) return; this.vivante = false; active = null; this.onend?.(); }
    stop() {
      if (stopMuet) return; // Safari qui ne répond pas
      h.annuler(this.minuterie);
      h.plusTard(() => {
        const dernier = this.resultats[this.resultats.length - 1];
        if (dernier && !dernier.isFinal) { dernier.isFinal = true; this.onresult?.({ results: this.resultats }); }
        this.couper();
      }, 100);
    }
    abort() { h.annuler(this.minuterie); this.vivante = false; if (active === this) active = null; }
    erreur(code) { this.onerror?.({ error: code }); this.couper(); }
  }
  return {
    FauxReco, instances,
    get active() { return active; },
    // On dit une phrase : chaque mot arrive d'abord provisoire puis définitif. Un mot dit sans écoute est perdu.
    dire(phrase, { dernierProvisoire = false } = {}) {
      const mots = phrase.split(' ');
      mots.forEach((mot, i) => {
        h.avancer(300);
        if (!active) return;
        const deja = active.resultats.filter((r) => r.isFinal).map((r) => r[0].transcript);
        const texte = (deja.length ? ' ' : '') + mot;
        active.entendre(texte, !(dernierProvisoire && i === mots.length - 1));
      });
    },
  };
}

function monter(options = {}) {
  const h = horloge();
  const safari = fauxSafari(h, options);
  const vu = { textes: [], ecoute: [], fini: null, erreur: null };
  let ouvert = true;
  const d = creerDictee({
    Reco: safari.FauxReco,
    quandTexte: (t) => vu.textes.push(t),
    quandEcoute: (oui) => vu.ecoute.push(oui),
    quandFini: (t) => { vu.fini = t; },
    quandErreur: (c) => { vu.erreur = c; },
    continuer: () => ouvert,
    maintenant: () => h.t,
    minuterie: (f, ms) => h.plusTard(f, ms),
  });
  return { h, safari, vu, d, fermer: () => { ouvert = false; } };
}

test('ORA1 : pause de 5 s, Safari coupe, l’écoute reprend seule ; « Fini » rend la phrase entière (0 mot perdu)', () => {
  const { h, safari, vu, d } = monter();
  d.demarrer('');
  safari.dire('[essai] acheter du pain');
  h.avancer(6000); // on se tait : Safari coupe après 5 s
  assert.ok(safari.instances.length >= 2, 'l’écoute a été relancée seule');
  assert.ok(safari.active, 'le micro écoute encore');
  assert.equal(d.enCours, true);
  assert.deepEqual(vu.ecoute, [true], 'le micro n’a jamais paru éteint');
  safari.dire('demain matin');
  d.fini();
  h.avancer(500);
  assert.equal(vu.fini, '[essai] acheter du pain demain matin');
  assert.deepEqual(vu.ecoute, [true, false]);
  assert.equal(d.enCours, false);
  assert.equal(safari.active, null, 'plus d’écoute après « Fini »');
  h.avancer(20000);
  assert.equal(safari.instances.filter((r) => r.vivante).length, 0, 'aucune relance après « Fini »');
});

test('ORA1 : plusieurs longues pauses, le texte s’accumule et reste à l’écran', () => {
  const { h, safari, vu, d } = monter();
  d.demarrer('');
  const morceaux = ['appeler le plombier', 'vendredi', 'pour la fuite', 'de la cuisine'];
  for (const m of morceaux) { safari.dire(m); h.avancer(7000); }
  assert.equal(vu.textes.at(-1), morceaux.join(' '), 'le texte déjà dit reste affiché pendant la pause');
  assert.ok(safari.instances.length >= 5);
  d.fini(); h.avancer(500);
  assert.equal(vu.fini, morceaux.join(' '));
});

test('ORA1 : un mot encore provisoire quand Safari coupe est gardé', () => {
  const { h, safari, vu, d } = monter();
  d.demarrer('');
  safari.dire('rdv demain 15 h dentiste', { dernierProvisoire: true });
  h.avancer(6000);
  safari.dire('au centre');
  d.fini(); h.avancer(500);
  assert.equal(vu.fini, 'rdv demain 15 h dentiste au centre');
});

test('ORA1 : le texte déjà écrit dans le champ est gardé', () => {
  const { h, safari, vu, d } = monter();
  d.demarrer('  relance l’agence ');
  safari.dire('dans 5 jours');
  d.fini(); h.avancer(500);
  assert.equal(vu.fini, 'relance l’agence dans 5 jours');
});

test('ORA1 : « Fini » termine même si Safari ne répond pas à stop()', () => {
  const { h, safari, vu, d } = monter({ stopMuet: true });
  d.demarrer('');
  safari.dire('acheter du pain');
  d.fini();
  assert.equal(vu.fini, null);
  h.avancer(2000);
  assert.equal(vu.fini, 'acheter du pain');
  assert.equal(d.enCours, false);
});

test('ORA1 : micro refusé = arrêt et message ; « no-speech » = l’écoute reprend', () => {
  const a = monter();
  a.d.demarrer('');
  a.safari.active.erreur('not-allowed');
  assert.equal(a.vu.erreur, 'not-allowed');
  assert.equal(a.d.enCours, false);
  assert.equal(a.safari.instances.length, 1, 'pas de relance si le micro est refusé');
  const b = monter();
  b.d.demarrer('');
  b.h.avancer(2000);
  b.safari.active.erreur('no-speech');
  assert.equal(b.vu.erreur, null);
  assert.ok(b.safari.active, 'reprise après « no-speech »');
});

test('ORA1 : feuille fermée = plus de relance, rien n’est ajouté ; pas de boucle folle si la dictée coupe tout de suite', () => {
  const a = monter();
  a.d.demarrer('');
  a.safari.dire('essai');
  a.fermer();
  a.h.avancer(6000);
  assert.equal(a.safari.instances.length, 1);
  assert.equal(a.vu.fini, null);
  assert.equal(a.d.enCours, false);
  const b = monter({ coupeTout: true });
  b.d.demarrer('');
  b.h.avancer(5000);
  assert.equal(b.d.enCours, false, 'arrêt après quelques relances vides');
  assert.ok(b.safari.instances.length <= 6);
  assert.equal(b.vu.erreur, 'relances');
});

test('ORA1 : Entrée ne valide pas une dictée ; hors dictée, Entrée valide', () => {
  assert.equal(entreeValide({ key: 'Enter', shiftKey: false }, true), false);
  assert.equal(entreeValide({ key: 'Enter', shiftKey: false }, false), true);
  assert.equal(entreeValide({ key: 'Enter', shiftKey: true }, false), false);
  assert.equal(entreeValide({ key: 'Enter', shiftKey: false, isComposing: true }, false), false);
  assert.equal(joindre(' a ', ''), 'a');
  // l'écran utilise bien cette règle et le module, avec des numéros de version tenus dans sw.js
  const js = lire('public/jour.js');
  const sw = lire('public/sw.js');
  const html = lire('public/index.html');
  assert.match(lire('public/micro.js'), /entreeValide\(e, dictee\.enCours\)/, 'la touche Entrée passe par entreeValide');
  assert.match(js, /brancherChamp\(\{/, 'l’écran branche la dictée par brancherChamp');
  assert.doesNotMatch(js, /reco\.onend = \(\) => \{ reco = null;[^\n]*quandFini/, 'l’ancienne fin automatique au silence a disparu');
  const vMicro = js.match(/from '\.\/micro\.js\?v=(\d+)'/)?.[1];
  assert.ok(vMicro, 'jour.js importe micro.js avec un numéro de version');
  assert.ok(sw.includes(`'/micro.js?v=${vMicro}'`), 'sw.js garde la même version de micro.js');
  const vJour = html.match(/\/jour\.js\?v=(\d+)/)?.[1];
  assert.ok(sw.includes(`'/jour.js?v=${vJour}'`), 'index.html et sw.js ont la même version de jour.js');
  const vCss = html.match(/\/jour\.css\?v=(\d+)/)?.[1];
  assert.ok(sw.includes(`'/jour.css?v=${vCss}'`), 'index.html et sw.js ont la même version de jour.css');
});

// ---------- Relecture du 08/12 : le texte tapé au clavier gagne toujours sur la dictée ----------
// Faux champ de l'écran : textarea dans un formulaire ; la dictée écrit value sans produire d'événement « input »
// (comme le navigateur) ; taper au clavier en produit un.
function fauxEcran(h, safari, { quandFini = null } = {}) {
  const ecoute = {};
  const sur = (cible) => (type, f) => { (cible.ecoute[type] ||= []).push(f); };
  const form = { ecoute: {}, envois: [], onsubmit: null };
  form.addEventListener = sur(form);
  form.onsubmit = () => { form.envois.push(champ.value); };
  form.requestSubmit = () => {
    const ev = { arrete: false, preventDefault() {}, stopImmediatePropagation() { this.arrete = true; } };
    for (const f of form.ecoute.submit || []) { f(ev); if (ev.arrete) return; }
    form.onsubmit(ev);
  };
  const champ = { value: '', form, ecoute };
  champ.addEventListener = sur(champ);
  champ.taper = (t) => { champ.value += t; for (const f of ecoute.input || []) f({}); };
  champ.touche = (key, shiftKey = false) => { for (const f of ecoute.keydown || []) f({ key, shiftKey, preventDefault() {} }); };
  const micro = { classList: { ecoute: false, toggle(_, oui) { this.ecoute = oui; } }, onclick: null };
  const boutonFini = { hidden: true, onclick: null };
  const messages = [];
  const ajouts = [];
  const dictee = brancherChamp({
    champ, micro, boutonFini, Reco: safari.FauxReco, message: (t) => messages.push(t),
    quandFini: quandFini === 'ajouter' ? () => { ajouts.push(champ.value); form.requestSubmit(); } : null,
    maintenant: () => h.t, minuterie: (f, ms) => h.plusTard(f, ms),
  });
  return { champ, form, micro, boutonFini, messages, ajouts, dictee };
}

test('ORA1 (relecture) : texte tapé pendant l’écoute puis Entrée = ajouté tel quel', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari, { quandFini: 'ajouter' });
  e.micro.onclick(); // « Ajouter » ouvre le micro tout seul
  assert.equal(e.dictee.enCours, true);
  e.champ.taper('appeler le plombier vendredi');
  assert.equal(e.dictee.enCours, false, 'une frappe arrête la dictée');
  assert.equal(e.boutonFini.hidden, true);
  e.champ.touche('Enter');
  assert.deepEqual(e.form.envois, ['appeler le plombier vendredi']);
});

test('ORA1 (relecture) : texte tapé puis bouton « Ajouter » = ajouté tel quel, rien d’effacé', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari, { quandFini: 'ajouter' });
  e.micro.onclick();
  e.champ.taper('relance l’agence dans 5 jours');
  e.form.requestSubmit();
  assert.deepEqual(e.form.envois, ['relance l’agence dans 5 jours']);
  assert.equal(e.champ.value, 'relance l’agence dans 5 jours');
});

test('ORA1 (relecture) : un bruit reconnu après la frappe n’efface rien', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari);
  e.micro.onclick();
  const ecouteDAvant = safari.instances.at(-1);
  e.champ.taper('déposer le dossier à la mairie');
  ecouteDAvant.entendre('euh', true); // résultat tardif de la reconnaissance arrêtée
  safari.dire('bruit de fond');
  h.avancer(20000);
  assert.equal(e.champ.value, 'déposer le dossier à la mairie');
  assert.equal(safari.instances.length, 1, 'pas de relance après la frappe');
});

test('ORA1 (relecture) : pendant la dictée, Entrée ne valide pas ; le bouton du formulaire vaut « Fini » puis valide', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari);
  e.micro.onclick();
  safari.dire('appeler le plombier');
  e.champ.touche('Enter');
  assert.deepEqual(e.form.envois, [], 'Entrée ne valide pas une dictée');
  assert.equal(e.dictee.enCours, true);
  e.form.requestSubmit();
  assert.deepEqual(e.form.envois, [], 'on attend le dernier mot');
  h.avancer(500);
  assert.deepEqual(e.form.envois, ['appeler le plombier']);
});

test('ORA1 (relecture) : « Fini » sans rien dicté ne touche pas au champ', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari, { quandFini: 'ajouter' });
  e.champ.value = 'acheter du pain ';
  e.micro.onclick();
  e.boutonFini.onclick();
  h.avancer(500);
  assert.equal(e.champ.value, 'acheter du pain ', 'le champ est laissé tel quel');
  assert.deepEqual(e.ajouts, ['acheter du pain ']);
});

test('ORA1 (relecture) : 2 min sans un mot = arrêt propre, texte gardé, rien validé', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari, { quandFini: 'ajouter' });
  e.micro.onclick();
  safari.dire('acheter du pain');
  h.avancer(SILENCE_MAX_MS - 10000);
  assert.equal(e.dictee.enCours, true, 'une longue pause ne coupe pas');
  h.avancer(15000);
  assert.equal(e.dictee.enCours, false);
  assert.equal(e.champ.value, 'acheter du pain');
  assert.deepEqual(e.ajouts, []);
  assert.deepEqual(e.form.envois, []);
});

test('ORA1 (relecture) : relance refusée par l’iPhone = texte gardé et « Touche le micro pour continuer »', () => {
  const h = horloge(); const safari = fauxSafari(h);
  const e = fauxEcran(h, safari);
  e.micro.onclick();
  safari.dire('acheter du pain');
  h.avancer(6000); // Safari coupe, relance
  safari.active.erreur('not-allowed');
  assert.equal(e.dictee.enCours, false);
  assert.equal(e.champ.value, 'acheter du pain');
  assert.deepEqual(e.messages, ['Touche le micro pour continuer']);
});

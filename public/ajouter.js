// Mon QG — lot 2 de la refonte : feuille « Ajouter » (spec É6, maquette v4 écran 05, cahier ORA1, ORA3, TAC1, AGE1, DOS5, P3, P4,
// P9, P14 ; décisions Q4, Q5). Poignée ; ✕ Fermer / « Ajouter » / ✓ ; la zone de saisie ; « Je le range ainsi » et ses puces
// (bleu pâle, l'une après l'autre) ; le micro « Touche pour parler » (l'écoute dure jusqu'à « Fini », public/micro.js) ; la
// ligne Siri. Une pause de 600 ms dans la saisie, ou « Fini », demande au serveur comment il rangerait la phrase (« comprendre »,
// qui n'écrit rien). ✓ écrit pour de bon (« ajouter », avec le fuseau de l'appareil : l'heure dictée est celle de l'appareil,
// convertie en heure de Paris par le serveur), puis bandeau « Rangé : … » + Changer 8 s. Jamais d'Annuler après un rendez-vous
// dicté : l'appli ne supprime pas un rendez-vous d'Outlook (Q5). Hors ligne : pas d'aperçu, la phrase part au retour du réseau.
// Rendu pur (tests sans navigateur) ; les échanges passent par les outils de jour.js.
import { esc, ic, pastille, doux } from './accueil.js?v=17';
import { creerDictee, entreeValide } from './micro.js?v=2';

export const PAUSE_MS = 600;
export const DUREE_RANGE = 8000; // spec É6 : « Rangé : … » + Changer, 8 s
const FIN_DITE = /[\s,.]*\bfini[.!]?\s*$/i; // ORA1 : « … fini » dit à la fin de la phrase vaut « Fini »
export const sansFini = (t) => String(t || '').replace(FIN_DITE, '').trim();
export const fuseauAppareil = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } };

// C78 (09/12) : « idee » revient (critères de rangement du 03/11) : puce Idée, jamais « Un jour »
const GENRES = { tache: ['liste', 'Tâche'], idee: ['idee', 'Idée'], rdv: ['agenda', 'Rendez-vous'], relance: ['attente', 'J’attends'], faite: ['ok', 'Je coche'], pour_claude: ['idee', 'Pour Claude'], inconnu: ['liste', 'Tâche'] };
const majuscule = (t) => String(t || '').replace(/^./, (x) => x.toUpperCase());
const heureLisible = (h) => { const [a, b] = String(h).split(':'); return `${Number(a)} h${b && b !== '00' ? ' ' + b : ''}`; };

/** Les puces d'une phrase comprise : genre, quand, heure (et l'heure de Paris si elle diffère), dossier (DOS5 : « dossier »). */
export function pucesHTML(r) {
  const puces = [];
  for (const p of (r && r.puces) || []) {
    const [icone, mot] = GENRES[p.genre] || GENRES.inconnu;
    puces.push([icone, mot]);
    if (p.date_lisible) puces.push(['lever', majuscule(p.date_lisible)]);
    else if (p.genre === 'tache' || p.genre === 'inconnu') puces.push(['unjour', 'Un jour']);
    if (p.heure) puces.push(['horloge', heureLisible(p.heure) + (p.heure_paris && p.heure_paris !== p.heure ? ` (${heureLisible(p.heure_paris)} à Paris)` : '')]);
    if (p.dossier && p.dossier.nom) puces.push(['dossier', `Dossier ${p.dossier.nom}`]);
  }
  return puces.map(([icone, mot], i) => `<span class="puce indigo" style="--d:${i}">${ic(icone)}${esc(mot)}</span>`).join('');
}

/** É6 : la feuille (dans #feuille). */
export function feuilleAjouter() {
  return '<div class="poignee" aria-hidden="true"></div>'
    + `<div class="f-tete"><button class="rond-b f-fermer" aria-label="Fermer">${ic('croix')}</button><h2 id="f-titre">Ajouter</h2><button class="rond-b ok" aria-label="Ajouter">${ic('ok')}</button></div>`
    + '<form class="f-form"><label class="annonce" for="a-texte">Ce que tu veux ajouter</label><textarea id="a-texte" class="saisie" rows="3" autocomplete="off" placeholder="Une tâche, un rendez-vous, une attente…"></textarea></form>'
    + '<div class="range" hidden><div class="range-tete"><span>Je le range ainsi</span><button class="btn-texte" data-changer>Changer</button></div><div class="puces" role="status" aria-live="polite"></div></div>'
    + '<button class="btn-plein ajout-tel" type="button">Ajouter</button>' // C123 (J2) : sur le téléphone, le ✓ devient ce bouton pleine largeur (caché ailleurs ; Siri passe dans « Plus »)
    + `<div class="micro-zone"><button class="micro4" type="button" aria-label="Touche pour parler">${ic('micro')}</button><span class="micro-t">Touche pour parler</span><button class="btn-texte fini4" type="button" hidden>Fini</button></div>`
    + `<div class="siri-ligne">${pastille('onde')}<span class="nom"><small>Ajouter avec Siri</small>« Dis Siri, ajoute à Mon QG… »</span><a class="btn-texte" href="/siri.html">Raccourci</a></div>`;
}

/** Bandeau après l'écriture : ce qui a été rangé, en clair. */
export function texteRange(r) {
  const x = r && Array.isArray(r.range) ? r.range[0] : null;
  if (x && x.genre === 'idee') return `Rangé : idée « ${x.titre} »`; // C78 : on la revoit à la revue des idées (IDE1)
  if (!x || x.genre !== 'tache') return r && r.message ? r.message : 'C’est fait';
  const quand = x.date ? `, le ${x.date.slice(8, 10)}/${x.date.slice(5, 7)}` : ', un jour';
  return `Rangé : tâche « ${x.titre} »${quand}${x.dossier ? `, dossier ${x.dossier}` : ''}`;
}

/**
 * Le bouton « Changer » du bandeau. Q4 : la fiche de la tâche rangée ; C78 : l'idée, en grand dans la revue (tâche, dossier,
 * je la garde, plus utile ; public/idees.js) ; Q5 : rien sur un rendez-vous (null).
 * @param {any} r réponse de « ajouter » @param {any} o outils de jour.js
 */
export function actionChanger(r, o) {
  const range = r && Array.isArray(r.range) ? r.range : [];
  const x = range.find((y) => y && y.genre === 'tache' && y.id);
  const idee = range[0] && range[0].genre === 'idee' ? range[0] : null;
  if (idee) {
    return () => {
      if (o.etat) o.etat.revueIdee = idee.notion_id ? { id: idee.notion_id, titre: idee.titre } : null;
      globalThis.scrollTo?.(0, 0);
      // page lue ou non : la demande ne reste jamais en attente (elle ouvrirait la revue plus tard, par surprise)
      return Promise.resolve().then(() => o.charger('idees')).catch(() => {}).finally(() => { if (o.etat) o.etat.revueIdee = null; });
    };
  }
  return x ? () => o.ouvrirFiche(x.id) : null;
}

/**
 * Ouvre la feuille Ajouter.
 * @param {any} o outils de jour.js (feuille, fermerFeuille, api, action, toast, charger, mettreEnFile, ouvrirFiche)
 */
export function ouvrirAjouter(o, { jour = null, parler = false } = {}) { // C145 : parler = le micro écoute tout de suite (bouton du milieu de la barre)
  // C123 (P1) : « + Ajouter une action » d'une page de jour range la carte ce jour-là (ECR26)
  const retour = document.activeElement;
  o.feuille(feuilleAjouter());
  const f = document.getElementById('feuille');
  f.classList.add('f4');
  f.setAttribute('aria-labelledby', 'f-titre');
  [...document.body.children].forEach((x) => { if (x !== f && !x.inert && !['fond', 'toast', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertFeuille = '1'; } });
  const champ = f.querySelector('#a-texte'), ok = f.querySelector('.ok'), range = f.querySelector('.range'), puces = f.querySelector('.puces');
  const micro = f.querySelector('.micro4'), fini = f.querySelector('.fini4'), dit = f.querySelector('.micro-t');
  const horsligne = () => navigator.onLine === false;
  let minuterie = null, numero = 0, compris = '', envoi = false, dictee = null;
  // fermeture (✕, Échap, fond, balayage vers le bas, ou toute autre fermeture de la feuille) : tout se remet
  const nettoyer = () => {
    obs.disconnect(); clearTimeout(minuterie); dictee?.arreter();
    document.removeEventListener('keydown', echap, true);
    f.classList.remove('f4'); f.removeAttribute('aria-labelledby');
    document.querySelectorAll('[data-inert-feuille]').forEach((x) => { x.inert = false; delete x.dataset.inertFeuille; });
    const plus = document.querySelector('#contenu .a4 .plus') || document.getElementById('ajouter');
    (retour && retour.isConnected && retour !== document.body ? retour : plus)?.focus?.();
  };
  const obs = new MutationObserver(() => { if (f.hidden || !f.classList.contains('f4')) nettoyer(); });
  obs.observe(f, { attributes: true, attributeFilter: ['hidden', 'class'] });
  const fermer = () => o.fermerFeuille();
  const echap = (e) => { if (e.key === 'Escape') { e.preventDefault(); fermer(); } };
  document.addEventListener('keydown', echap, true);
  f.querySelector('.f-fermer').onclick = fermer;
  // balayage vers le bas depuis la poignée ou l'en-tête
  let y0 = null;
  const tete = [f.querySelector('.poignee'), f.querySelector('.f-tete')];
  tete.forEach((z) => z.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) y0 = e.clientY; }));
  f.addEventListener('pointermove', (e) => { if (y0 != null && doux()) f.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
  f.addEventListener('pointerup', (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; f.style.transform = ''; if (dy > 80) fermer(); });
  f.addEventListener('pointercancel', () => { y0 = null; f.style.transform = ''; });

  // « Je le range ainsi » : demandé au serveur après une pause (lecture seule)
  const comprendre = async () => {
    clearTimeout(minuterie);
    const texte = sansFini(champ.value);
    if (!texte) { range.hidden = true; compris = ''; return; }
    if (horsligne()) { range.hidden = true; return; } // P4 : pas d'aperçu hors ligne
    if (texte === compris) return;
    compris = texte;
    const n = ++numero;
    range.hidden = false; puces.innerHTML = '<span class="en-cours">En cours…</span>';
    try {
      const r = await o.api('', { action: 'comprendre', texte, fuseau: fuseauAppareil() });
      if (n !== numero || !f.classList.contains('f4')) return;
      puces.innerHTML = r && r.ok && r.puces && r.puces.length ? pucesHTML(r) : '<span class="en-cours">Je n’ai pas compris, je le range en tâche</span>';
    } catch (e) {
      if (n !== numero || e.message === 'connexion') return;
      compris = '';
      puces.innerHTML = '<span class="en-cours">Je n’ai pas compris, je le range en tâche</span>';
    }
  };
  const plusTard = () => { clearTimeout(minuterie); minuterie = setTimeout(comprendre, PAUSE_MS); };
  champ.addEventListener('input', () => { if (dictee && dictee.enCours) dictee.arreter(); plusTard(); });
  f.querySelector('[data-changer]').onclick = () => { champ.focus(); champ.setSelectionRange(champ.value.length, champ.value.length); o.toast('Corrige la phrase : je la relis à chaque pause'); };

  // ✓ : un seul envoi (P3) ; hors ligne, la phrase part au retour du réseau (P4)
  const valider = async () => {
    if (envoi) return;
    if (dictee && dictee.enCours) { dictee.fini(); return; } // « Fini » d'abord : le texte complet part ensuite
    const texte = sansFini(champ.value);
    if (!texte) { champ.focus(); o.toast('Écris ou dis ce que tu veux ajouter'); return; }
    envoi = true; ok.disabled = true; ok.setAttribute('aria-busy', 'true');
    const corps = { action: 'ajouter', texte, fuseau: fuseauAppareil(), ...(jour ? { jour } : {}) };
    if (horsligne() && o.mettreEnFile(corps)) { fermer(); o.toast('Pas de réseau : je le rangerai dès le retour du réseau'); return; }
    const r = await o.action(corps, null);
    if (!r || r.ok === false) { envoi = false; ok.disabled = false; ok.removeAttribute('aria-busy'); return; } // le message est déjà dit
    fermer();
    if (r.horsligne) { o.toast('Pas de réseau : je le rangerai dès le retour du réseau'); return; }
    await o.charger();
    o.toast(texteRange(r), actionChanger(r, o), { duree: DUREE_RANGE, bouton: 'Changer' });
  };
  ok.onclick = valider; f.querySelector('.ajout-tel').onclick = valider;
  f.querySelector('.f-form').onsubmit = (e) => { e.preventDefault(); valider(); };
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (entreeValide(e, dictee && dictee.enCours)) valider(); } });

  // le micro : écoute jusqu'à « Fini » (bouton, ou le mot « fini » dit à la fin) ; ensuite, l'aperçu
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Reco) micro.onclick = () => { champ.focus(); o.toast('Touche le micro du clavier pour dicter'); };
  else {
    dictee = creerDictee({
      Reco,
      continuer: () => f.classList.contains('f4') && !f.hidden,
      quandTexte: (t) => { if (FIN_DITE.test(t)) { champ.value = sansFini(t); dictee.fini(); } else champ.value = t; },
      quandEcoute: (oui) => { micro.classList.toggle('ecoute', oui); fini.hidden = !oui; dit.textContent = oui ? 'Je t’écoute… touche « Fini »' : 'Touche pour parler'; },
      quandFini: (t, aDicte) => { if (aDicte) champ.value = sansFini(t); comprendre(); },
      quandErreur: (code) => o.toast(code === 'reprise-refusee' ? 'Touche le micro pour continuer' : 'Dictée indisponible : utilise le micro du clavier'),
    });
    micro.onclick = () => { if (dictee.enCours) dictee.fini(); else dictee.demarrer(champ.value); };
    fini.onclick = () => dictee.fini();
  }
  if (parler && dictee) dictee.demarrer(''); else setTimeout(() => champ.focus(), 30);
}

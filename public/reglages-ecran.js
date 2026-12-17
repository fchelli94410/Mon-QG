// Mon QG — lot 7 de la refonte : page « Réglages » (maquette v4, page Réglages ; cahier ECR20, ECR15, ECR4, MES1).
// Six réglages, gardés sur l'appareil (mémoire qg_reglages, la même que lit public/accueil.js) : apparence (Auto, Clair,
// Sombre), contraste, taille du texte (100, 150, 200 %), animations, délai pour annuler (4, 8 ou 12 s) et son à la validation.
// Chaque réglage change l'écran tout de suite et reste après la réouverture. Mémoire effacée = valeurs par défaut
// (Auto, contraste normal, 100 %, animations normales, 4 s, son oui). Rendu pur (tests sans navigateur).
import { esc, ic, tailleCran } from './accueil.js?v=17';
import { tete6, pied6 } from './reponses.js?v=4';

const CLE = 'qg_reglages';
export const DELAIS_ANNULER = [4, 8, 12];

/** Les réglages de l'appareil ({} si la mémoire est vide ou illisible). */
export function lireReglages(stockage = globalThis.localStorage) {
  try { const r = JSON.parse((stockage && stockage.getItem(CLE)) || '{}'); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; } catch { return {}; }
}
/** Écrit un ou plusieurs réglages ; une valeur null remet le réglage par défaut. Renvoie les réglages à jour. */
export function ecrireReglages(patch, stockage = globalThis.localStorage) {
  const r = { ...lireReglages(stockage) };
  for (const [k, v] of Object.entries(patch || {})) { if (v === null || v === undefined) delete r[k]; else r[k] = v; }
  try { stockage.setItem(CLE, JSON.stringify(r)); } catch { /* mémoire pleine ou interdite : l'écran change quand même */ }
  return r;
}
/** MES1 / ECR20 : durée du bandeau « Annuler » en millisecondes (4, 8 ou 12 s ; 4 s par défaut ou si la valeur est fausse). */
export function dureeAnnuler(stockage = globalThis.localStorage) {
  const n = Number(lireReglages(stockage).annuler);
  return (DELAIS_ANNULER.includes(n) ? n : 4) * 1000;
}
/** ECR20 : le son à la validation est permis (oui par défaut). */
export const sonPermis = (stockage = globalThis.localStorage) => lireReglages(stockage).son !== false;

let audio = null;
/** iOS : l'AudioContext ne s'ouvre que pendant le geste. À appeler tout de suite dans le geste (avant le premier await). */
export function reveillerSon() {
  try {
    if (!sonPermis()) return;
    const AC = globalThis.AudioContext || /** @type {any} */ (globalThis).webkitAudioContext;
    if (!AC) return;
    audio = audio || new AC();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { /* sans son */ }
}
/** Petit son doux quand c'est fait (deux notes, 0,25 s, très bas) ; rien si le réglage est coupé ou si le navigateur refuse. */
export function sonFait({ forcer = false } = {}) {
  try {
    if (!forcer && !sonPermis()) return false;
    const AC = globalThis.AudioContext || /** @type {any} */ (globalThis).webkitAudioContext;
    if (!AC) return false;
    audio = audio || new AC();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const t = audio.currentTime;
    [[660, 0], [880, 0.09]].forEach(([f, d]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.05, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16);
      o.connect(g); g.connect(audio.destination); o.start(t + d); o.stop(t + d + 0.18);
    });
    return true;
  } catch { return false; }
}

/** Taille du texte ramenée au cran le plus proche (100, 150 ou 200 %) ; illisible = 100. */
export const tailleProche = tailleCran; // une seule règle, dans public/accueil.js (appliquerReglages)

// [clé, titre, aide, [[valeur, mot], ...], valeur par défaut]
const REGLAGES = [
  ['apparence', 'Apparence', 'Auto suit le réglage de l’iPhone.', [['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']], 'auto'],
  ['contraste', 'Contraste', 'Renforcé : un texte plus foncé, plus facile à lire.', [[false, 'Normal'], [true, 'Renforcé']], false],
  ['taille', 'Taille du texte', '100 % suit la taille choisie sur l’iPhone.', [[100, '100 %'], [150, '150 %'], [200, '200 %']], 100],
  ['anim', 'Animations', 'Réduites : rien ne bouge, seules les couleurs changent.', [['normales', 'Normales'], ['reduites', 'Réduites']], 'normales'],
  ['annuler', 'Délai pour annuler', 'Le temps pour toucher « Annuler » après un geste.', [[4, '4 s'], [8, '8 s'], [12, '12 s']], 4],
  ['son', 'Son à la validation', 'Un petit son doux quand c’est fait.', [[true, 'Oui'], [false, 'Non']], true]
];
const valeurDe = (reg, cle, defaut) => {
  const v = reg[cle];
  if (cle === 'contraste') return !!v;
  if (cle === 'son') return v !== false;
  if (cle === 'taille') return tailleProche(v);
  if (cle === 'annuler') return DELAIS_ANNULER.includes(Number(v)) ? Number(v) : 4;
  if (cle === 'apparence') return v === 'clair' || v === 'sombre' ? v : 'auto';
  if (cle === 'anim') return v === 'reduites' ? 'reduites' : 'normales';
  return defaut;
};
// valeur écrite dans qg_reglages (les valeurs par défaut ne sont pas écrites : mémoire effacée = même écran)
const versMemoire = (cle, v) => ((cle === 'apparence' && v === 'auto') || (cle === 'anim' && v === 'normales') || (cle === 'taille' && v === 100) || (cle === 'contraste' && !v) || (cle === 'annuler' && v === 4) || (cle === 'son' && v === true) ? null : v);

/**
 * Page « Réglages ».
 * @param {{ aujourdhui?: string }} d vue « reglages » du cœur (la date seulement) @param {any} [stockage]
 */
export function pageReglages(d, stockage = globalThis.localStorage) {
  const reg = lireReglages(stockage);
  const ligne = ([cle, titre, aide, choix, defaut]) => {
    const v = valeurDe(reg, cle, defaut);
    return `<div class="section petite"><h2 id="rg-${cle}">${esc(titre)}</h2></div><div class="carte rg-carte"><div class="rg-choix n${choix.length}" role="group" aria-labelledby="rg-${cle}">`
      + choix.map(([val, mot]) => `<button class="rg-btn" data-rg="${cle}" data-val="${esc(JSON.stringify(val))}" aria-pressed="${String(val === v)}">${esc(mot)}</button>`).join('')
      + `</div><p class="rg-aide">${esc(aide)}</p></div>`;
  };
  return `<div class="a4 p6 p7 reglages7" data-aujourdhui="${esc((d && d.aujourdhui) || '')}">${tete6()}`
    + '<h1 class="titre"><span>Réglages</span></h1><p class="sous-titre">Gardés sur cet appareil.</p>'
    + REGLAGES.map(ligne).join('')
    + '<div class="section petite"><h2>Alertes</h2></div><div class="carte rg-carte"><a class="btn-texte" href="/notifications.html">Recevoir les alertes sur ce téléphone</a><p class="rg-aide">Le contrôle de chaque nuit t’envoie une notification s’il trouve un problème.</p></div>'
    + `<button class="btn-texte rg-defaut" data-rg-defaut>${ic('actualiser')}Remettre les réglages d’origine</button>`
    + pied6 + '<div class="annonce rg-annonce" role="status" aria-live="polite"></div></div>';
}
export const squeletteReglages = () => '<div class="a4 p6 p7 reglages7 charge" aria-busy="true" aria-label="Chargement"><div class="nav"><span class="rond-b"></span></div><h1 class="titre"><span class="sq" style="width:150px;height:30px"></span></h1></div>';

const DIT = { apparence: 'Apparence', contraste: 'Contraste', taille: 'Taille du texte', anim: 'Animations', annuler: 'Délai pour annuler', son: 'Son' };

/**
 * @param {HTMLElement} racine la page (.reglages7)
 * @param {{ appliquer?: Function, quandChange?: Function }} o appliquer = appliquerReglages de public/accueil.js
 */
export function brancherReglages(racine, o = {}) {
  if (!racine || racine.dataset.branche) return;
  racine.dataset.branche = '1';
  // une taille gardée hors des 3 crans est montrée et appliquée au cran le plus proche (appliquerReglages), sans rien réécrire
  const annonce = (t) => { const a = racine.querySelector('.rg-annonce'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = t; }, 30); } };
  racine.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('[data-rg]') : null);
    if (b) {
      const cle = b.dataset.rg || '';
      let v; try { v = JSON.parse(b.dataset.val || 'null'); } catch { return; }
      ecrireReglages({ [cle]: versMemoire(cle, v) });
      racine.querySelectorAll(`[data-rg="${cle}"]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (o.appliquer) o.appliquer();
      if (o.quandChange) o.quandChange(cle, v);
      if (cle === 'son' && v === true) sonFait({ forcer: true }); // on entend tout de suite le son choisi
      annonce(`${DIT[cle]} : ${b.textContent}. Gardé.`);
      return;
    }
    if (e.target instanceof Element && e.target.closest('[data-rg-defaut]')) {
      try { globalThis.localStorage.removeItem(CLE); } catch { /* rien */ }
      racine.querySelectorAll('[data-rg]').forEach((x) => {
        const r = REGLAGES.find((y) => y[0] === /** @type {HTMLElement} */ (x).dataset.rg);
        x.setAttribute('aria-pressed', String(!!r && JSON.stringify(r[4]) === /** @type {HTMLElement} */ (x).dataset.val));
      });
      if (o.appliquer) o.appliquer();
      if (o.quandChange) o.quandChange(null, null);
      annonce('Réglages d’origine remis.');
    }
  });
}

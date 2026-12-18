// Porte d'écriture compta (05/12/2026, exigence SEC1 ; spécifications techniques ST2) : une écriture sur les vraies données
// (registre LMNP, décisions, chiffres notés, fiches des pièces) est refusée si la dernière sauvegarde réussie de la base a plus
// de 26 h. La sauvegarde de nuit (.github/workflows/sauvegarde.yml) écrit sa date dans qg_etat (clé « sauvegarde ») une fois la
// restauration vérifiée (api/_garde.js sauvegardeFaite). Sans base branchée (tests, machine de travail), rien à sauvegarder :
// la porte laisse passer. Base illisible = refus (on ne sait pas). tests/porte-ecriture.test.js.

import { IDS_SOCIETES, PRENOM } from './_config.js';
export const SAUVEGARDE_MAX_H = 26;

/** @param {string|null|undefined} derniere @param {number} [maintenant] */
export function sauvegardeRecente(derniere, maintenant = Date.now()) {
  const t = Date.parse(String(derniere || ''));
  if (Number.isNaN(t)) return { ok: false, age_h: null, raison: 'aucune sauvegarde réussie connue' };
  const age = (maintenant - t) / 3600e3;
  return age <= SAUVEGARDE_MAX_H ? { ok: true, age_h: Math.round(age * 10) / 10 } : { ok: false, age_h: Math.round(age * 10) / 10, raison: `dernière sauvegarde réussie il y a ${Math.round(age)} h (plus de ${SAUVEGARDE_MAX_H} h)` };
}

// 18/12 (étape 0 de docs/PLAN-RECONSTRUCTION.md, ordre de Franck) : en production, plus aucune écriture compta d'une période
// (registre, décisions, pointage, entrées, sociétés, perso) : la compta est refaite depuis la banque. Hors production (tests) inchangé.
export const ecritureComptaCoupee = (env = process.env) => !!env.VERCEL;
/** Refuse (423) une écriture compta en production ; appelé aussi par les écritures compta qui n'ont pas de période. */
export function refuserEcritureCompta(env = process.env) {
  if (ecritureComptaCoupee(env)) throw Object.assign(new Error('Écriture compta coupée : comptabilité en reconstruction depuis la banque (docs/PLAN-RECONSTRUCTION.md).'), { status: 423 });
}

/** Lève une erreur (status 423) si l'écriture n'est pas permise. V6 : avec `periode` ({ decl, an, ans? }), une période validée
 * (feuille signée) exige un motif écrit ; la réponse porte alors `verrou` (à passer à avecVersion, qui fait l'écriture).
 * ans = toutes les années que l'écriture touche (une décision « une fois » vaut aussi pour les années voisines).
 * @param {{ env?: any, lire?: () => Promise<any>, maintenant?: number, periode?: { decl: string, an: number, ans?: number[] }, motif?: string, lireEtat?: (k: string) => Promise<any> }} [o] */
export async function porteEcriture({ lire, maintenant = Date.now(), periode, motif, lireEtat, env } = {}) {
  if (periode) refuserEcritureCompta(env);
  let v;
  try {
    v = await (lire || (async () => (await import('./_souvenirs.js')).etatLire('sauvegarde')))();
  } catch (e) {
    if (e && e.pasBranchee && !lire) return { ok: true, sansBase: true };
    throw Object.assign(new Error('Enregistrement refusé : impossible de vérifier la dernière sauvegarde (' + String((e && e.message) || e).slice(0, 80) + '). Réessaie dans quelques minutes.'), { status: 423, lecture: true });
  }
  const s = sauvegardeRecente(v && v.quand, maintenant);
  if (!s.ok) throw Object.assign(new Error(`Enregistrement refusé : ${s.raison}. Relance la sauvegarde (robot « Sauvegarde de la base ») puis réessaie.`), { status: 423, lecture: true });
  if (!periode) return { ok: true };
  const verrou = await verrouPeriode({ decl: periode.decl, an: periode.an, ans: periode.ans, motif, lireEtat });
  return { ok: true, verrou };
}

// V6 (06/12/2026) : période validée = verrouillée. Une période (déclaration + année) est validée quand Franck a signé sa feuille
// (qg_etat `signature:<decl>:<an>`, api/_signature.js). Ensuite, toute écriture qui touche cette période passe par la même porte :
//  - sans motif écrit (10 caractères au moins) : refusée (423) AVANT toute écriture ;
//  - avec motif : avecVersion garde la modification « en attente » dans qg_etat `versions:<decl>:<an>` (avant, après, motif,
//    qui, quand, empreinte de la signature), fait l'écriture, puis la confirme. Écriture en échec = version retirée (jamais de
//    version fantôme) ; écriture réussie mais confirmation en échec = « à confirmer » (jamais d'erreur rendue : la décision
//    est écrite) ; la nuit, reconcilierVersions compare chaque version « en attente » ou « à confirmer » au fichier réel.
//    Numéro = n-ième modification confirmée depuis CETTE signature (repart à 1 à chaque nouvelle signature).
//  - l'ancienne décision reste lisible (versionsDe : toutes les versions, avec leur état).
// Les robots de nuit ne posent plus de question sur une période signée : alerte (alerteVerrou) à la place, une par anomalie.
// Sans base branchée (tests, machine de travail), aucune signature n'existe : rien n'est verrouillé.
// Écritures LMNP : api/_lmnp_decisions.js ; sociétés : api/_gestion.js (lot vérifié ici : verifierLotGestion).
// tests/periodes-verrouillees.test.js. Reste (docs/MATRICE-EXIGENCES.md V6) : plusieurs serveurs en même temps (file d'attente locale).
export const MOTIF_MIN = 10;
export const motifValide = (m) => String(m || '').trim().length >= MOTIF_MIN;
export const MESSAGE_VERROU = 'Année validée : demande la correction à Claude avec un motif';

const etatParDefaut = async () => (await import('./_souvenirs.js')).etatLire;
const hash = (s) => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const memeValeur = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

// Années que touche une décision LMNP : « …|unique » et « fic|… → ignore » valent aussi pour l'année d'avant et d'après
// (decisionsCorrigees de api/_lmnp.js, lues par etatLMNP) ; une année voisine signée est donc verrouillée elle aussi.
// L'ANCIENNE valeur compte aussi : retirer un « ignore » change aussi les années voisines.
/** @param {string} cle @param {string} decision @param {number} an @param {any} [ancienne] */
export function anneesTouchees(cle, decision, an, ancienne) {
  const vaut = (d) => /\|unique$/.test(String(cle)) || (/^fic\|/.test(String(cle)) && d === 'ignore');
  return vaut(decision) || vaut(ancienne) ? [an - 1, an, an + 1] : [an];
}

/** Années signées parmi `ans` (lecture seule). Lève si la base est illisible ; sans base : [].
 * @param {string} decl @param {number[]} ans @param {((k: string) => Promise<any>) | null} [lireEtat] @param {any} [configLmnp] */
export async function anneesSignees(decl, ans, lireEtat = null, configLmnp = null) {
  const lit = lireEtat || await etatParDefaut();
  const { valeurEtat } = await import('./_etat.js');
  const lm = decl === 'lmnp' ? (configLmnp || (await import('./_config.js')).LMNP || {}) : null;
  const out = [];
  let sansBase = false;
  for (const a of [...new Set(ans.map(Number))].sort()) {
    const def = lm ? anneeDefinitive(lm, a) : null; // D88 : liasse corrigée du cabinet déposée = année signée (la base n'est pas lue)
    if (def) { out.push(def); continue; }
    let s = null;
    if (!sansBase) { try { s = await lit(`signature:${decl}:${a}`); } catch (e) { if (e && e.pasBranchee && !lireEtat) sansBase = true; else throw e; } }
    const sig = s ? valeurEtat(s) : null;
    if (sig && sig.empreinte) out.push({ an: a, quand: sig.quand || null, qui: sig.qui || null, empreinte: sig.empreinte });
  }
  return out;
}

/** D88 (Franck, 09/12/2026, « comme un expert-comptable ») : année close (anneesCloses) dont la liasse corrigée du cabinet est déposée
 * (plaquettesCorrigees.<an>.fichier, lue) = année signée : verrou V6 sans signature dans Mon QG. null sinon.
 * @param {any} lm config/lmnp.json @param {number} a */
export function anneeDefinitive(lm, a) {
  const pc = ((lm && lm.plaquettesCorrigees) || {})[a], close = ((lm && lm.anneesCloses) || {})[a];
  if (!close || !pc || !pc.fichier) return null;
  return { an: Number(a), quand: null, qui: 'liasse corrigée déposée', empreinte: `liasse:${hash(pc.fichier)}`, definitive: true, fichier: String(pc.fichier) };
}

/** Période verrouillée ? Lève 423 si une année touchée est signée et que le motif manque.
 * @param {{ decl: string, an: number, ans?: number[], motif?: string, lireEtat?: (k: string) => Promise<any>, configLmnp?: any }} o */
export async function verrouPeriode({ decl, an, ans, motif, lireEtat, configLmnp }) {
  let signes;
  try { signes = await anneesSignees(decl, ans && ans.length ? [an, ...ans] : [an], lireEtat || null, configLmnp || null); }
  catch (e) { throw Object.assign(new Error(`Enregistrement refusé : impossible de savoir si ${decl} ${an} est validée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true }); }
  if (!signes.length) return { verrouillee: false, decl, an }; // D472 : decl et an servent à la trace
  if (!motifValide(motif)) throw Object.assign(new Error(`${MESSAGE_VERROU} (${decl} ${signes.map((x) => x.an).join(', ')}, ${/** @type {any} */ (signes[0]).definitive ? 'liasse corrigée déposée' : `signée le ${String(signes[0].quand || '').slice(0, 10) || '?'}`}).`), { status: 423, verrou: true, annees: signes.map((x) => x.an) });
  return { verrouillee: true, decl, an, motif: String(motif).trim(), signes, signature: signes[0] };
}

// File d'attente par nom (un serveur) : lire-modifier-écrire l'un après l'autre. Partagée par toutes les écritures compta
// (fichier de décisions, pointage, registre, listes de versions) : deux réponses en même temps ne s'effacent plus.
const files = new Map();
/** @template T @param {string} k @param {() => Promise<T>} fn @returns {Promise<T>} */
export function enFile(k, fn) {
  const p = (files.get(k) || Promise.resolve()).then(fn, fn);
  files.set(k, p.catch(() => {}));
  return p;
}

async function modifierListe(k, fn, lireEtat, ecrireEtat) {
  return enFile(k, async () => {
    const lit = lireEtat || await etatParDefaut();
    const ecrit = ecrireEtat || (await import('./_souvenirs.js')).etatEcrire;
    const { listeDe } = await import('./_etat.js');
    const liste = listeDe(await lit(k));
    const { liste: nouvelle, valeur } = fn(liste);
    if (nouvelle !== liste) await ecrit(k, nouvelle);
    return valeur;
  });
}

/** Passe la version `id` à « confirmée » ; numéro = n-ième confirmée de cette clé depuis la même signature. */
const confirmer = (l, id) => {
  let trouvee = null;
  const liste = l.map((x) => {
    if (!x || x.id !== id) return x;
    const n = l.filter((y) => y && y.etat === 'confirmée' && y.cle === x.cle && y.signature === x.signature).length + 1;
    const { reel: _r, ...reste } = x;
    return (trouvee = { ...reste, etat: 'confirmée', version: n });
  });
  return { liste, valeur: trouvee };
};
const changerEtat = (id, champs) => (l) => ({ liste: l.map((x) => (x && x.id === id ? { ...x, ...champs } : x)) });
const retirerId = (id) => (l) => ({ liste: l.filter((x) => !x || x.id !== id) });

/** Ajoute une ligne (« AAAA : … ») au détail d'une tâche sans jamais la perdre : au-delà de `max` caractères, la ligne de la
 * même année est remplacée, puis les plus anciennes sont retirées et résumées en tête (l'historique complet est dans les
 * versions). La nouvelle ligne est toujours la dernière. @param {string} avant @param {string} ligne @param {number} [max] */
export function ajouterLigne(avant, ligne, max = 1900) {
  if (avant.includes(ligne)) return avant;
  const RESUME = /^\((\d+) lignes? plus anciennes? retirées?/;
  let lignes = avant ? avant.split(' · ') : [];
  let retirees = 0;
  if (lignes.length && RESUME.test(lignes[0])) retirees = Number(RESUME.exec(lignes[0])?.[1]) || 0;
  lignes = lignes.filter((x) => !RESUME.test(x));
  const texte = () => {
    const resume = retirees ? [`(${retirees} ligne${retirees > 1 ? 's' : ''} plus ancienne${retirees > 1 ? 's' : ''} retirée${retirees > 1 ? 's' : ''} : historique complet dans les versions)`] : [];
    return [...resume, ...lignes, ligne].join(' · ');
  };
  const annee = /^\d{4} : /.exec(ligne);
  if (texte().length > max && annee) {
    const avantFiltre = lignes.length;
    lignes = lignes.filter((x) => !x.startsWith(annee[0]));
    retirees += avantFiltre - lignes.length;
  }
  while (texte().length > max && lignes.length) {
    lignes.shift();
    retirees++;
  }
  return texte().slice(-max); // la nouvelle ligne (900 caractères au plus) reste entière
}

/** Tâche Mon QG du robot « garde » (null = cœur pas branché, à réessayer). Tâche déjà là (même source) : mode « remplacer » =
 * le nouveau détail la remplace (nouvelle réponse de Franck) ; mode « ajouter » = le détail est ajouté s'il n'y est pas
 * (autre année). Détail changé sur une tâche close : elle est rouverte (la nouvelle information reste visible).
 * @param {{ titre: string, detail: string, source_id: string }} t @param {'remplacer' | 'ajouter' | null} [mode]
 * @param {any} [coeurTest] cœur imposé (tests) */
export async function tacheGarde(t, mode = null, coeurTest = null) {
  let c = coeurTest;
  if (!c) {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (!coeurActif()) return null;
    c = (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
  }
  const r = await c.creerTache({ ...t, date: new Date().toISOString().slice(0, 10), source: 'garde', forcer: true });
  if (!mode || !r || r.action !== 'maj' || !r.tache) return r;
  const avant = String(r.tache.detail || '');
  let detail = t.detail;
  if (mode === 'ajouter') detail = ajouterLigne(avant, t.detail);
  if (detail === avant) return r;
  let tache = r.tache;
  if (tache.statut !== 'ouverte') tache = (await c.rouvrirTache(tache.id)).tache;
  await c.base.modifier('qg_taches', tache.id, { detail }, tache.version);
  return r;
}

/**
 * Fait l'écriture `ecrire` en gardant la version si la période est verrouillée : « en attente » avant (dans chaque année signée
 * touchée ; une liste en échec = les autres retirées, rien n'est écrit), confirmée après succès, retirée si l'écriture échoue
 * (exception ou { erreur }). Confirmation en échec après une écriture réussie : « à confirmer », pas d'erreur. → { resultat, version }
 * @param {{ verrou: any, cle: string, avant: any, apres: any, qui?: string, quand?: string, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any> }} o
 * @param {() => Promise<any>} ecrire
 */
export async function avecVersion(o, ecrire) {
  const v = o.verrou;
  if (!v || !v.decl) return avecVersionSeule(o, ecrire);
  // D472 (B4) : trace chaînée, année signée ou non ; pas de trace possible = rien d'écrit
  const T = await import('./_trace.js');
  const S = o.ecrireEtat ? null : await import('./_souvenirs.js');
  const lit = o.lireEtat || await etatParDefaut(), ecrit = o.ecrireEtat || /** @type {any} */ (S).etatEcrire, ecritSi = S ? S.etatEcrireSi : null;
  const k = T.CLE_TRACE(v.decl, v.an), quand = o.quand || new Date().toISOString();
  const tracer = (/** @type {any} */ e) => enFile(k, () => T.ajouterTrace(k, e, lit, ecrit, ecritSi));
  /** @type {any} */ let dem;
  try { dem = await tracer({ id: `${quand}|${Math.random().toString(36).slice(2, 10)}`, etat: 'demandée', cle: o.cle, avant: T.valeurTrace(o.avant), apres: T.valeurTrace(o.apres), motif: v.motif || null, qui: o.qui || `${PRENOM}`, quand }); }
  catch (e) {
    if (e && e.pasBranchee && !o.lireEtat) return avecVersionSeule(o, ecrire); // sans base (machine de travail) : rien à tracer, comme porteEcriture
    throw Object.assign(new Error(`Enregistrement refusé : trace du changement non gardée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true }); }
  const issue = (/** @type {string} */ etat) => tracer({ ref: dem.id, etat, quand: new Date().toISOString() }).catch((e) => console.warn('trace : issue non gardée', k, (e && e.message) || e));
  let r;
  try { r = await avecVersionSeule(o, ecrire); }
  catch (e) { await issue('échouée'); throw e; }
  await issue(r.resultat && r.resultat.erreur ? 'échouée' : 'écrite');
  return r;
}

/** @param {{ verrou: any, cle: string, avant: any, apres: any, qui?: string, quand?: string, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any> }} o @param {() => Promise<any>} ecrire */
async function avecVersionSeule({ verrou, cle, avant, apres, qui = `${PRENOM}`, quand = new Date().toISOString(), lireEtat, ecrireEtat }, ecrire) {
  if (!verrou || !verrou.verrouillee) return { resultat: await ecrire(), version: null };
  const id = `${quand}|${Math.random().toString(36).slice(2, 10)}`;
  const base = { id, cle, avant: avant === undefined ? null : avant, apres, motif: verrou.motif, qui, quand, ecritDans: verrou.an, decl: verrou.decl };
  const cles = verrou.signes.map((s) => ({ k: `versions:${verrou.decl}:${s.an}`, s }));
  const retirer = async (ks) => {
    for (const { k } of ks) await modifierListe(k, retirerId(id), lireEtat, ecrireEtat).catch(() => {});
  };
  const faites = [];
  for (const c of cles) {
    const nouvelle = { ...base, etat: 'en attente', signature: c.s.empreinte };
    try {
      await modifierListe(c.k, (l) => ({ liste: [...l, nouvelle] }), lireEtat, ecrireEtat);
      faites.push(c);
    } catch (e) {
      await retirer(faites);
      throw Object.assign(new Error(`Enregistrement refusé : version non gardée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true });
    }
  }
  let resultat;
  try {
    resultat = await ecrire();
  } catch (e) {
    await retirer(cles);
    throw e;
  }
  if (resultat && resultat.erreur) {
    await retirer(cles);
    return { resultat, version: null };
  }
  let premiere = null;
  for (const { k } of cles) {
    let v = null;
    try {
      v = await modifierListe(k, (l) => confirmer(l, id), lireEtat, ecrireEtat);
    } catch (e) {
      console.warn('version à confirmer', k, (e && e.message) || e);
      await modifierListe(k, changerEtat(id, { etat: 'à confirmer' }), lireEtat, ecrireEtat).catch(() => {});
      v = { ...base, etat: 'à confirmer' };
    }
    if (!premiere) premiere = v;
  }
  return { resultat, version: premiere };
}

/** Versions d'une période (toutes, ou celles d'une clé), avec leur état (confirmée, en attente, à confirmer, divergente),
 * de la plus ancienne à la plus récente.
 * @param {string} decl @param {number} an @param {string|null} [cle] @param {((k: string) => Promise<any>) | null} [lireEtat] */
export async function versionsDe(decl, an, cle = null, lireEtat = null) {
  const { listeDe } = await import('./_etat.js');
  const liste = listeDe(await (lireEtat || await etatParDefaut())(`versions:${decl}:${an}`)).filter((v) => v && v.etat);
  return cle ? liste.filter((v) => v.cle === cle) : liste;
}

/** Une version plus récente de la même clé est partie de la valeur que `v` écrivait : l'écriture de `v` a bien eu lieu. */
const suivie = (v, toutes) => toutes.some((w) => w.id !== v.id
  && w.cle === v.cle
  && w.ecritDans === v.ecritDans // même fichier (une même clé peut être écrite dans deux années)
  && String(w.quand) > String(v.quand)
  && memeValeur(w.avant, v.apres));

/** Tâche « décision changée hors Mon QG » : une seule par clé, toutes années confondues (même source) ; chaque année
 * concernée ajoute sa ligne au détail. */
function tacheDivergence(decl, an, v, reel) {
  const ecrit = JSON.stringify(v.apres), lu = JSON.stringify(reel === undefined ? null : reel);
  return {
    titre: `${decl.toUpperCase()} : année validée, valeur changée hors Mon QG (${String(v.cle).slice(0, 80)})`.slice(0, 160),
    detail: `${an} : la modification du ${String(v.quand).slice(0, 10)} (motif : ${v.motif}) devait écrire ${ecrit} ; le fichier contient ${lu}. À regarder avec Claude.`.slice(0, 900),
    source_id: `versions-divergente:${decl}:${v.cle}`
  };
}

/**
 * Nuit : chaque version « en attente », « à confirmer » ou « divergente » est comparée au fichier réel. valeur(v) = valeur
 * actuelle de v.cle dans le fichier où elle a été écrite (undefined = absente ; exception = illisible, rien ne change).
 *  - égale à « après », ou suivie d'une correction de la même clé partie de cette valeur → confirmée (l'écriture a eu lieu) ;
 *  - « en attente » de plus d'une heure, différente et jamais suivie → retirée (l'écriture n'a pas eu lieu) ;
 *  - « à confirmer » différente → « divergente » (le fichier a changé hors Mon QG) : une tâche pour Franck, une seule par clé,
 *    réessayée la nuit suivante tant qu'elle n'est pas créée. → { confirmees, retirees, divergentes, taches }
 * @param {{ decl: string, an: number, valeur: (v: any) => Promise<any>, maintenant?: number, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any>, tache?: ((t: any) => Promise<any>) | null }} o
 */
export async function reconcilierVersions({ decl, an, valeur, maintenant = Date.now(), lireEtat, ecrireEtat, tache }) {
  const k = `versions:${decl}:${an}`;
  const r = { confirmees: 0, retirees: 0, divergentes: 0, taches: 0 };
  const creer = tache !== undefined ? tache : (t) => tacheGarde(t, 'ajouter');
  const toutes = await versionsDe(decl, an, null, lireEtat || null);
  const clesAvecTache = new Set(); // clés déjà signalées CETTE nuit (un appel par clé et par nuit)
  for (const v of toutes.filter((x) => ['en attente', 'à confirmer', 'divergente'].includes(x.etat))) {
    let reel;
    try {
      reel = await valeur(v);
    } catch {
      continue;
    }
    if (memeValeur(reel, v.apres) || suivie(v, toutes)) {
      await modifierListe(k, (l) => confirmer(l, v.id), lireEtat, ecrireEtat);
      r.confirmees++;
      continue;
    }
    if (v.etat === 'en attente') {
      if (maintenant - Date.parse(v.quand) > 3600e3) {
        await modifierListe(k, retirerId(v.id), lireEtat, ecrireEtat);
        r.retirees++;
      }
      continue;
    }
    if (v.etat === 'divergente' && v.tacheFaite) continue; // déjà signalée
    if (v.etat === 'à confirmer') r.divergentes++;
    // chaque nouvelle divergence est signalée (tâche de la clé rouverte, ligne ajoutée), même si une ancienne l'a déjà été
    let tacheFaite = clesAvecTache.has(v.cle) || creer === null;
    if (!tacheFaite && creer) {
      tacheFaite = await creer(tacheDivergence(decl, an, v, reel)).then((x) => Boolean(x), (e) => {
        console.warn('tâche version divergente', (e && e.message) || e);
        return false;
      });
      if (tacheFaite) r.taches++;
    }
    if (tacheFaite) clesAvecTache.add(v.cle);
    const champs = { etat: 'divergente', reel: reel === undefined ? null : reel, tacheFaite };
    await modifierListe(k, changerEtat(v.id, champs), lireEtat, ecrireEtat);
  }
  return r;
}

/** Valeur réelle d'une version, relue là où elle a été écrite (fichier de décisions, ou cellule du registre LMNP). */
function lecteurNuit(at) {
  const lus = new Map();
  const chemin = async (decl, y) => (decl === 'lmnp'
    ? (await import('./_lmnp.js')).decisionsChemin(y)
    : (await import('./_gestion.js')).SOCIETES[decl].decisions(y));
  const lireDec = (decl, y) => {
    const c = `${decl}|${y}`;
    if (!lus.has(c)) lus.set(c, chemin(decl, y).then(async (ch) => (await import('./_jsonsur.js')).lireJsonStrict(at, ch)));
    return lus.get(c);
  };
  return (decl, y) => async (v) => {
    if (/^(charge|report)\|/.test(v.cle)) return (await import('./_lmnp_decisions.js')).valeurRegistre(at, v);
    return (await lireDec(v.decl || decl, v.ecritDans || y))[v.cle];
  };
}

/** Nuit (api/_garde.js papiers, au début) : réconcilie les versions des 4 dernières années de chaque déclaration avec les
 * fichiers de décisions et le registre LMNP, puis réessaie les alertes « année validée » dont la tâche n'est pas créée. */
export async function reconcilierNuit(at, an = new Date().getFullYear()) {
  const valeurDe = lecteurNuit(at);
  const out = {};
  for (const decl of ['lmnp', ...IDS_SOCIETES, 'perso']) {
    for (const y of [an - 3, an - 2, an - 1, an]) {
      const r = /** @type {any} */ (await reconcilierVersions({ decl, an: y, valeur: valeurDe(decl, y) }).catch((e) => ({ erreur: e.message })));
      if (r.erreur || r.confirmees || r.retirees || r.divergentes || r.taches) out[`${decl}:${y}`] = r;
    }
  }
  const alertes = /** @type {any} */ (await relancerAlertes().catch((e) => ({ erreur: e.message })));
  if (alertes.erreur || alertes.faites || alertes.restantes) out.alertes = alertes;
  return out;
}

// Alertes « année validée » : une réponse ou une question de la nuit toucherait une période signée.
const reponsesDe = (x) => x.reponses || (x.reponse ? [x.reponse] : []);
/** Tâche d'une alerte : texte, pièces et toutes les réponses de Franck (la correction avec motif ne redemande rien). */
function tacheAlerte(x) {
  const sujet = x.sujet || String(x.id || '').split(':')[2] || ''; // anciennes alertes : sujet lu dans l'identifiant
  const genre = x.genre || (/^rien-en-trop/.test(sujet) ? 'débit' : 'fichier');
  const noms = (x.pieces || []).map((p) => p.nom || p.id);
  const reps = reponsesDe(x);
  const morceaux = [`Une réponse ou une question touchait une année dont la feuille est signée : rien n'a été écrit. ${MESSAGE_VERROU}.`];
  if (noms.length) morceaux.push(`${genre[0].toUpperCase() + genre.slice(1)}s : ${noms.join(', ')}.`);
  if (reps.length) morceaux.push(`Réponse${reps.length > 1 ? 's' : ''} de ${PRENOM} : ${reps.map((rep) => JSON.stringify(rep)).join(' ; ')}.`);
  return { titre: String(x.texte).slice(0, 160), detail: morceaux.join(' ').slice(0, 1900), source_id: `verrou:${x.id}` };
}

/** Crée (ou met à jour) la tâche d'une alerte puis la marque faite. Ne lève jamais : un échec = réessayé la nuit.
 * @param {any} x @param {{ lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any>, tache?: ((t: any) => Promise<any>) | null }} [deps]
 * @returns {Promise<boolean>} tâche créée ou à jour */
async function envoyerAlerte(x, { lireEtat, ecrireEtat, tache } = {}) {
  const creer = tache !== undefined ? tache : (t) => tacheGarde(t, 'remplacer');
  if (creer === null) return true; // aucune tâche voulue : rien à réessayer
  const faite = await creer(tacheAlerte(x)).then((r) => Boolean(r), (e) => {
    console.warn('alerte verrou', (e && e.message) || e);
    return false;
  });
  if (!faite) return false;
  await modifierListe('verrou-alertes', changerEtat(x.id, { faite: true }), lireEtat, ecrireEtat).catch((e) => {
    console.warn('alerte verrou : marquage « faite » à refaire', (e && e.message) || e); // la nuit recrée la tâche : même source, sans doublon
  });
  return true;
}

/**
 * Alerte lisible quand une réponse ou une question de la nuit toucherait une période signée : rien n'est écrit, rien ne tourne
 * en boucle. Une alerte par anomalie : identifiant = déclaration, année, sujet, empreinte de la signature et pièces concernées
 * (une nouvelle pièce = une nouvelle alerte). Gardée dans qg_etat « verrou-alertes » (reste visible après la question close) ;
 * marquée faite seulement quand la tâche Mon QG est créée, sinon réessayée la nuit (reconcilierNuit). reponse = la réponse de
 * Franck (décision demandée, clés, fichiers), recopiée dans la tâche ; une 2e réponse différente sur la même alerte est
 * ajoutée (alerte et tâche mises à jour).
 * @param {{ decl: string, an: number, sujet: string, pieces?: { id: string, nom?: string }[], genre?: string, reponse?: any, signature?: string }} a
 * @param {{ lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any>, tache?: ((t: any) => Promise<any>) | null }} [deps]
 * @returns {Promise<{ nouvelle: boolean, faite: boolean, texte: string, id: string }>}
 */
export async function alerteVerrou({ decl, an, sujet, pieces = [], genre = 'fichier', reponse = null, signature }, deps = {}) {
  const { lireEtat, ecrireEtat } = deps;
  const emp = signature || ((await anneesSignees(decl, [an], lireEtat || null).catch(() => []))[0] || {}).empreinte || 'inconnue';
  const ids = pieces.map((p) => String(p.id)).sort();
  const id = `${decl}:${an}:${sujet}:${String(emp).slice(0, 12)}:${hash(ids.join(','))}`;
  const noms = pieces.map((p) => p.nom || p.id);
  const liste = pieces.length ? ` (${pieces.length} ${genre}${pieces.length > 1 ? 's' : ''} : ${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '…' : ''})` : '';
  const texte = `${decl.toUpperCase()} ${an} : année validée : à corriger avec un motif via Claude${liste}`;
  const etat = await modifierListe('verrou-alertes', (l) => {
    const x = l.find((y) => y && y.id === id);
    if (!x) {
      const n = { id, sujet, texte, le: new Date().toISOString(), faite: false, pieces, genre, reponses: reponse ? [reponse] : [] };
      return { liste: [...l, n].slice(-500), valeur: { nouvelle: true, entree: n } };
    }
    const reps = reponsesDe(x);
    if (!reponse || reps.some((rep) => memeValeur(rep, reponse))) return { liste: l, valeur: { nouvelle: false, entree: x } };
    const n = { ...x, reponses: [...reps, reponse], faite: false }; // nouvelle réponse : tâche à mettre à jour
    return { liste: l.map((y) => (y === x ? n : y)), valeur: { nouvelle: false, entree: n } };
  }, lireEtat, ecrireEtat);
  if (etat.entree.faite) return { nouvelle: false, faite: true, texte, id };
  const faite = await envoyerAlerte(etat.entree, deps);
  return { nouvelle: etat.nouvelle, faite, texte, id };
}

/** Nuit : réessaie les alertes dont la tâche n'a pas été créée (cœur en panne, marquage perdu). → { faites, restantes }
 * @param {{ lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any>, tache?: ((t: any) => Promise<any>) | null }} [deps] */
export async function relancerAlertes(deps = {}) {
  const r = { faites: 0, restantes: 0 };
  for (const x of (await alertesVerrou(deps.lireEtat || null)).filter((y) => y && y.id && !y.faite)) {
    if (await envoyerAlerte(x, deps)) r.faites++;
    else r.restantes++;
  }
  return r;
}

/** Alertes « année validée » gardées (faites ou à réessayer). @param {((k: string) => Promise<any>) | null} [lireEtat] */
export async function alertesVerrou(lireEtat = null) {
  const { listeDe } = await import('./_etat.js');
  return listeDe(await (lireEtat || await etatParDefaut())('verrou-alertes'));
}

// Sociétés (écran Gestion, outil decider_gestion). « doc|…|unique » vaut aussi pour les années qui lisent celle-ci
// (decisionsAvecUniques de api/_gestion.js : an-3 à an+1).
/** @param {string} cle @param {number} an */
export const anneesGestion = (cle, an) => (/^doc\|.*\|unique$/.test(String(cle)) ? [an - 1, an, an + 1, an + 2, an + 3] : [an]);

/** Lot de l'écran (plusieurs clés) vérifié EN ENTIER avant la première écriture : une clé illisible, ou une année signée (toutes
 * les années touchées par toutes les clés) sans motif = tout est refusé, rien n'est écrit.
 * @param {string} societe @param {any} an @param {string[]} cles @param {string} decision
 * @param {{ motif?: string, lire?: () => Promise<any>, lireEtat?: (k: string) => Promise<any>, libelles?: Record<string, string> }} [o] */
export async function verifierLotGestion(societe, an, cles, decision, { motif = '', lire, lireEtat, libelles = {} } = {}) { // D208 : libelles = { clé d'entrée : libellé } (revue unique)
  const { societeDe, decisionGestionValide, libelleDecision } = await import('./_gestion.js');
  const { anValide } = await import('./_lmnp_dates.js');
  const soc = societeDe(societe);
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const illisible = (c) => !soc || !decisionGestionValide(c, decision, soc) || (libelleDecision(c, libelles[c] || '') || {}).erreur;
  const mauvaise = (cles || []).find(illisible);
  if (!soc || !cles || !cles.length || mauvaise !== undefined) {
    return { erreur: `décision illisible${mauvaise ? ` (${String(mauvaise).slice(0, 60)})` : ''} : rien n'est écrit` };
  }
  const ans = cles.flatMap((c) => anneesGestion(c, an));
  await porteEcriture({ periode: { decl: soc.id, an, ans }, motif, ...(lire ? { lire } : {}), ...(lireEtat ? { lireEtat } : {}) });
  return { ok: true };
}

// Porte d'écriture compta (05/12/2026, exigence SEC1 ; spécifications techniques ST2) : une écriture sur les vraies données
// (registre LMNP, décisions, chiffres notés, fiches des pièces) est refusée si la dernière sauvegarde réussie de la base a plus
// de 26 h. La sauvegarde de nuit (.github/workflows/sauvegarde.yml) écrit sa date dans qg_etat (clé « sauvegarde ») une fois la
// restauration vérifiée (api/_garde.js sauvegardeFaite). Sans base branchée (tests, machine de travail), rien à sauvegarder :
// la porte laisse passer. Base illisible = refus (on ne sait pas). tests/porte-ecriture.test.js.

export const SAUVEGARDE_MAX_H = 26;

/** @param {string|null|undefined} derniere @param {number} [maintenant] */
export function sauvegardeRecente(derniere, maintenant = Date.now()) {
  const t = Date.parse(String(derniere || ''));
  if (Number.isNaN(t)) return { ok: false, age_h: null, raison: 'aucune sauvegarde réussie connue' };
  const age = (maintenant - t) / 3600e3;
  return age <= SAUVEGARDE_MAX_H ? { ok: true, age_h: Math.round(age * 10) / 10 } : { ok: false, age_h: Math.round(age * 10) / 10, raison: `dernière sauvegarde réussie il y a ${Math.round(age)} h (plus de ${SAUVEGARDE_MAX_H} h)` };
}

/** Lève une erreur (status 423) si l'écriture n'est pas permise. V6 : avec `periode` ({ decl, an, ans? }), une période validée
 * (feuille signée) exige un motif écrit ; la réponse porte alors `verrou` (à passer à avecVersion, qui fait l'écriture).
 * ans = toutes les années que l'écriture touche (une décision « une fois » vaut aussi pour les années voisines).
 * @param {{ lire?: () => Promise<any>, maintenant?: number, periode?: { decl: string, an: number, ans?: number[] }, motif?: string, lireEtat?: (k: string) => Promise<any> }} [o] */
export async function porteEcriture({ lire, maintenant = Date.now(), periode, motif, lireEtat } = {}) {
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
 * @param {string} decl @param {number[]} ans @param {((k: string) => Promise<any>) | null} [lireEtat] */
export async function anneesSignees(decl, ans, lireEtat = null) {
  const lit = lireEtat || await etatParDefaut();
  const { valeurEtat } = await import('./_etat.js');
  const out = [];
  for (const a of [...new Set(ans.map(Number))].sort()) {
    let s;
    try { s = await lit(`signature:${decl}:${a}`); } catch (e) { if (e && e.pasBranchee && !lireEtat) return []; throw e; }
    const sig = valeurEtat(s);
    if (sig && sig.empreinte) out.push({ an: a, quand: sig.quand || null, qui: sig.qui || null, empreinte: sig.empreinte });
  }
  return out;
}

/** Période verrouillée ? Lève 423 si une année touchée est signée et que le motif manque.
 * @param {{ decl: string, an: number, ans?: number[], motif?: string, lireEtat?: (k: string) => Promise<any> }} o */
export async function verrouPeriode({ decl, an, ans, motif, lireEtat }) {
  let signes;
  try { signes = await anneesSignees(decl, ans && ans.length ? [an, ...ans] : [an], lireEtat || null); }
  catch (e) { throw Object.assign(new Error(`Enregistrement refusé : impossible de savoir si ${decl} ${an} est validée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true }); }
  if (!signes.length) return { verrouillee: false };
  if (!motifValide(motif)) throw Object.assign(new Error(`${MESSAGE_VERROU} (${decl} ${signes.map((x) => x.an).join(', ')}, signée le ${String(signes[0].quand || '').slice(0, 10) || '?'}).`), { status: 423, verrou: true, annees: signes.map((x) => x.an) });
  return { verrouillee: true, decl, an, motif: String(motif).trim(), signes, signature: signes[0] };
}

// File d'attente par nom (un serveur) : lire-modifier-écrire l'un après l'autre. Partagée par toutes les écritures compta
// (fichier de décisions, registre, listes de versions) : deux réponses en même temps ne s'effacent plus.
const files = new Map();
/** @template T @param {string} k @param {() => Promise<T>} fn @returns {Promise<T>} */
export function enFile(k, fn) { const p = (files.get(k) || Promise.resolve()).then(fn, fn); files.set(k, p.catch(() => {})); return p; }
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
const confirmer = (l, id) => {
  let trouvee = null;
  const liste = l.map((x) => {
    if (!x || x.id !== id) return x;
    const n = l.filter((y) => y && y.etat === 'confirmée' && y.cle === x.cle && y.signature === x.signature).length + 1;
    return (trouvee = { ...x, etat: 'confirmée', version: n });
  });
  return { liste, valeur: trouvee };
};

/**
 * Fait l'écriture `ecrire` en gardant la version si la période est verrouillée : « en attente » avant (dans chaque année signée
 * touchée ; une liste en échec = les autres retirées, rien n'est écrit), confirmée après succès, retirée si l'écriture échoue
 * (exception ou { erreur }). Confirmation en échec après une écriture réussie : « à confirmer », pas d'erreur. → { resultat, version }
 * @param {{ verrou: any, cle: string, avant: any, apres: any, qui?: string, quand?: string, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any> }} o
 * @param {() => Promise<any>} ecrire
 */
export async function avecVersion({ verrou, cle, avant, apres, qui = 'Franck', quand = new Date().toISOString(), lireEtat, ecrireEtat }, ecrire) {
  if (!verrou || !verrou.verrouillee) return { resultat: await ecrire(), version: null };
  const id = `${quand}|${Math.random().toString(36).slice(2, 10)}`;
  const cles = verrou.signes.map((s) => ({ k: `versions:${verrou.decl}:${s.an}`, s }));
  const retirer = async (ks) => { for (const { k } of ks) await modifierListe(k, (l) => ({ liste: l.filter((v) => !v || v.id !== id) }), lireEtat, ecrireEtat).catch(() => {}); };
  const faites = [];
  for (const c of cles) {
    try { await modifierListe(c.k, (l) => ({ liste: [...l, { id, cle, etat: 'en attente', avant: avant === undefined ? null : avant, apres, motif: verrou.motif, qui, quand, signature: c.s.empreinte, ecritDans: verrou.an, decl: verrou.decl }] }), lireEtat, ecrireEtat); faites.push(c); }
    catch (e) { await retirer(faites); throw Object.assign(new Error(`Enregistrement refusé : version non gardée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true }); }
  }
  let resultat;
  try { resultat = await ecrire(); } catch (e) { await retirer(cles); throw e; }
  if (resultat && resultat.erreur) { await retirer(cles); return { resultat, version: null }; }
  let premiere = null;
  for (const { k } of cles) {
    let v = null;
    try { v = await modifierListe(k, (l) => confirmer(l, id), lireEtat, ecrireEtat); }
    catch (e) {
      console.warn('version à confirmer', k, (e && e.message) || e);
      await modifierListe(k, (l) => ({ liste: l.map((x) => (x && x.id === id ? { ...x, etat: 'à confirmer' } : x)) }), lireEtat, ecrireEtat).catch(() => {});
      v = { id, cle, etat: 'à confirmer', avant: avant === undefined ? null : avant, apres, motif: verrou.motif, qui, quand, ecritDans: verrou.an };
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

/**
 * Nuit : chaque version « en attente » ou « à confirmer » est comparée au fichier réel. valeur(v) = valeur actuelle de v.cle
 * dans le fichier où elle a été écrite (undefined = absente ; exception = illisible, rien ne change).
 * Égale à « après » → confirmée ; « en attente » de plus d'une heure et différente → retirée (l'écriture n'a pas eu lieu) ;
 * « à confirmer » différente → « divergente » (le fichier a changé depuis : à regarder). → { confirmees, retirees, divergentes }
 * @param {{ decl: string, an: number, valeur: (v: any) => Promise<any>, maintenant?: number, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any> }} o
 */
export async function reconcilierVersions({ decl, an, valeur, maintenant = Date.now(), lireEtat, ecrireEtat }) {
  const k = `versions:${decl}:${an}`, r = { confirmees: 0, retirees: 0, divergentes: 0 };
  for (const v of (await versionsDe(decl, an, null, lireEtat || null)).filter((x) => x.etat === 'en attente' || x.etat === 'à confirmer')) {
    let reel;
    try { reel = await valeur(v); } catch { continue; }
    if (memeValeur(reel, v.apres)) { await modifierListe(k, (l) => confirmer(l, v.id), lireEtat, ecrireEtat); r.confirmees++; }
    else if (v.etat === 'en attente' && maintenant - Date.parse(v.quand) > 3600e3) { await modifierListe(k, (l) => ({ liste: l.filter((x) => !x || x.id !== v.id) }), lireEtat, ecrireEtat); r.retirees++; }
    else if (v.etat === 'à confirmer') { await modifierListe(k, (l) => ({ liste: l.map((x) => (x && x.id === v.id ? { ...x, etat: 'divergente', reel: reel === undefined ? null : reel } : x)) }), lireEtat, ecrireEtat); r.divergentes++; }
  }
  return r;
}

/** Nuit (api/_garde.js) : réconcilie les versions des 4 dernières années de chaque déclaration avec les fichiers de décisions.
 * Les versions du registre (charge|…, report|…) ne sont pas comparées ici (restent « à confirmer », visibles). */
export async function reconcilierNuit(at, an = new Date().getFullYear()) {
  const { lireJsonStrict } = await import('./_jsonsur.js');
  const lus = new Map();
  const chemin = async (decl, y) => (decl === 'lmnp' ? (await import('./_lmnp.js')).decisionsChemin(y) : (await import('./_gestion.js')).SOCIETES[decl].decisions(y));
  const lireDec = (decl, y) => { const c = `${decl}|${y}`; if (!lus.has(c)) lus.set(c, chemin(decl, y).then((ch) => lireJsonStrict(at, ch))); return lus.get(c); };
  const out = {};
  for (const decl of ['lmnp', 'fci', 'chelsy', 'perso']) for (const y of [an - 3, an - 2, an - 1, an]) {
    const r = /** @type {any} */ (await reconcilierVersions({ decl, an: y, valeur: async (v) => { if (/^(charge|report)\|/.test(v.cle)) throw new Error('registre : non comparé'); return (await lireDec(v.decl || decl, v.ecritDans || y))[v.cle]; } })
      .catch((e) => ({ erreur: e.message })));
    if (r.erreur || r.confirmees || r.retirees || r.divergentes) out[`${decl}:${y}`] = r;
  }
  return out;
}

/**
 * Alerte lisible quand une réponse ou une question de la nuit toucherait une période signée : rien n'est écrit, rien ne tourne
 * en boucle. Une alerte par anomalie : identifiant = déclaration, année, sujet, empreinte de la signature et pièces concernées
 * (une nouvelle pièce = une nouvelle alerte). Gardée dans qg_etat « verrou-alertes » (reste visible après la question close) ;
 * marquée faite seulement quand la tâche Mon QG est créée, sinon réessayée au prochain appel. reponse = la réponse de Franck
 * (décision demandée, clés, fichiers) recopiée dans la tâche, pour que la correction avec motif ne redemande rien.
 * @param {{ decl: string, an: number, sujet: string, pieces?: { id: string, nom?: string }[], genre?: string, reponse?: any, signature?: string }} a
 * @param {{ lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any>, tache?: ((t: any) => Promise<any>) | null }} [deps]
 * @returns {Promise<{ nouvelle: boolean, faite: boolean, texte: string, id: string }>}
 */
export async function alerteVerrou({ decl, an, sujet, pieces = [], genre = 'fichier', reponse = null, signature }, { lireEtat, ecrireEtat, tache } = {}) {
  const emp = signature || ((await anneesSignees(decl, [an], lireEtat || null).catch(() => []))[0] || {}).empreinte || 'inconnue';
  const ids = pieces.map((p) => String(p.id)).sort();
  const id = `${decl}:${an}:${sujet}:${String(emp).slice(0, 12)}:${hash(ids.join(','))}`;
  const noms = pieces.map((p) => p.nom || p.id);
  const texte = `${decl.toUpperCase()} ${an} : année validée : à corriger avec un motif via Claude${pieces.length ? ` (${pieces.length} ${genre}${pieces.length > 1 ? 's' : ''} : ${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '…' : ''})` : ''}`;
  const etat = await modifierListe('verrou-alertes', (l) => {
    const x = l.find((y) => y && y.id === id);
    if (x) return { liste: l, valeur: { nouvelle: false, faite: !!x.faite } };
    return { liste: [...l, { id, texte, le: new Date().toISOString(), faite: false, pieces, ...(reponse ? { reponse } : {}) }].slice(-500), valeur: { nouvelle: true, faite: false } };
  }, lireEtat, ecrireEtat);
  if (etat.faite) return { nouvelle: false, faite: true, texte, id };
  const rep = reponse ? ` Réponse de Franck : ${JSON.stringify(reponse)}.` : '';
  const t = { titre: texte.slice(0, 160), detail: `Une réponse ou une question touchait une année dont la feuille est signée : rien n'a été écrit. ${MESSAGE_VERROU}.${noms.length ? ` ${genre[0].toUpperCase() + genre.slice(1)}s : ${noms.join(', ')}.` : ''}${rep}`.slice(0, 1900), source_id: `verrou:${id}` };
  const creer = tache !== undefined ? tache : async (x) => {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (!coeurActif()) return null;
    return (await import('./_coeur/index.js')).coeur({ qui: 'garde' }).creerTache({ ...x, date: new Date().toISOString().slice(0, 10), source: 'garde', forcer: true });
  };
  let faite = creer === null; // aucune tâche voulue : rien à réessayer
  if (creer) faite = await creer(t).then((r) => Boolean(r), (e) => { console.warn('alerte verrou', e.message); return false; });
  if (faite) await modifierListe('verrou-alertes', (l) => ({ liste: l.map((x) => (x && x.id === id ? { ...x, faite: true } : x)) }), lireEtat, ecrireEtat);
  return { nouvelle: etat.nouvelle, faite, texte, id };
}

/** Alertes « année validée » gardées (faites ou à réessayer). @param {((k: string) => Promise<any>) | null} [lireEtat] */
export async function alertesVerrou(lireEtat = null) {
  const { listeDe } = await import('./_etat.js');
  return listeDe(await (lireEtat || await etatParDefaut())('verrou-alertes'));
}

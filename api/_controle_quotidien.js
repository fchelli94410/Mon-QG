// Contrôle quotidien sans connexion aux sites (06/12/2026, exigence V4 ; docs/MATRICE-EXIGENCES.md).
// Chaque nuit (robot « bilan-nuit », api/_bilan_nuit.js), l'outil est comparé à ce qui est déjà rangé, sans ouvrir aucun site
// de banque ni d'impôts :
//  - outil : lignes « Charge » et « À amortir » de l'onglet Charges du registre LMNP (année N, et N-1 jusqu'au 31 mai) ;
//  - banque : débits des pointages bancaires déposés par le robot du pointage (« Pointage bancaire.json » de chaque année lue :
//    un débit de début janvier N+1 paie une ligne de fin décembre N) ;
//  - pièces rangées : fiches des pièces (qg_pieces, api/_pieces.js) et, si la liste a pu être lue, fichiers du dossier LMNP.
// Règles (relecture du 06/12) :
//  - un débit ne sert qu'à une ligne du bien : compte LMNP de ce bien (config/pointage.json › biensCompte), ou compte mixte
//    si le tiers concorde ; jamais un compte perso ;
//  - tiers exigé : le fournisseur de la ligne se retrouve dans le libellé du débit ou dans la pièce citée, ou la pièce citée est
//    le fichier de la ligne (règle unique `tiersConcorde`, api/_rien_en_trop.js) ;
//  - « décidé » / « sans facture » ne couvrent une ligne que si la décision dit LMNP et le même bien ; « justifié » seulement si
//    la pièce citée est celle de la ligne (même fournisseur ou même fichier) ;
//  - appariement global : d'abord les paires sûres (montant + tiers + pièce de la ligne), puis montant + tiers par écart de date
//    minimal, puis les paiements en 2 ou 3 débits du même tiers dont la somme est exacte ;
//  - écart « grave » seulement avec le même tiers (montant différent) ou une pièce citée qui manque vraiment (absente de la liste
//    du dossier lue cette nuit) ; pièce pas encore lue ou rangée ailleurs (autre année) = non vérifiable ;
//  - sources absentes ou vides = « contrôle impossible », dit, jamais « 0 / 0 » ; le témoin du jour échoue alors aussi.
// Un seul résumé par jour (`controle-quotidien:<date>`, remplacé si relancé le même jour) avec sa durée. Le jour sans rapport est
// vu par le passage SUIVANT (`rapportVeille`, appelé par le bilan avant le contrôle), jamais par celui qui écrit le rapport.
// Règles pures + orchestrateur à dépendances injectables (tests/controle-quotidien.test.js).
import { centimes, dateRegistre, traitementDe } from './_lmnp_calculs.js';
import { valeurEtat } from './_etat.js';
import { tiersConcorde, sertDeJustif } from './_rien_en_trop.js';
import { POINTAGE } from './_config.js';

export const FENETRE_JOURS = 15;
export const FIN_ANNEE_PRECEDENTE = '05-31'; // l'année N-1 est contrôlée jusqu'à la date limite de déclaration (mai)
export const DELAI_CONTROLE_MS = 25000; // le bilan entier reste sous 60 s (contrôle en parallèle des archives, 20 s)
export const GRAVITES = ['grave', 'moyenne'];
const JOUR = 86400000;
const p2 = (n) => String(n).padStart(2, '0');
const jourDe = (iso) => Date.parse(String(iso) + 'T12:00:00Z') / JOUR;
const base = (chemin) => (String(chemin || '').split('/').pop() || '').normalize('NFC').toLowerCase().trim();
const parts = (j) => String(j || '').split(' + ').map((x) => x.trim()).filter(Boolean);
const eur = (c) => (c / 100).toFixed(2);
export const dateParis = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(ms));
const veilleDe = (date) => new Date(Date.parse(date + 'T12:00:00Z') - JOUR).toISOString().slice(0, 10);
const fiche = (p) => (typeof p === 'string' ? { nom: p.split('/').pop(), dossier: p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '' } : p || {});

/**
 * Ligne de l'onglet Charges → ligne contrôlée, ou null (hors contrôle : Perso, Exclu, À venir…).
 * @param {any} c @param {number} i
 * @returns {null | { illisible: true, libelle: string, ou: string } | { illisible?: false, date: string, montant: number, libelle: string, ou: string, fournisseur: string, bien: string, justificatif: string }}
 */
function ligneOutil(c, i) {
  const t = traitementDe(c && c.Traitement);
  if (t !== 'Charge' && t !== 'À amortir') return null;
  const d = dateRegistre(c.Date), m = centimes(c['Montant TTC']);
  const libelle = `${c.Fournisseur || ''} ${c.Objet || ''}`.trim() || `Charges ligne ${i + 2}`, ou = `Charges ligne ${i + 2}`;
  if (!d || d.vide || !d.jour || m === null || m <= 0) return { illisible: true, libelle, ou };
  return { date: `${d.an}-${p2(d.mois)}-${p2(d.jour)}`, montant: m, libelle, ou, fournisseur: String(c.Fournisseur || ''), bien: String(c.Bien || ''), justificatif: String(c.Justificatif || c['Pièce'] || '') };
}

/** Le compte du débit peut-il payer ce bien ? 'lmnp' (compte du bien), 'mixte' (si tiers), null (jamais). */
function compteDuBien(compte, bien) {
  const bc = (POINTAGE.biensCompte || []).find(([re]) => re.test(String(compte || '')));
  if (bc) return !bien || bc[1].test(bien) ? 'lmnp' : null;
  return POINTAGE.comptesMixtes && POINTAGE.comptesMixtes.test(String(compte || '')) ? 'mixte' : null;
}

/**
 * Compare l'outil à la banque et aux pièces rangées. Pur, sans réseau.
 * fichiers : liste du dossier LMNP lue cette nuit ({ nom, dossier }) ; absente (null) = une pièce non trouvée reste « non vérifiable ».
 * @param {{ outil?: any[], banque?: any[], pieces?: any[], fichiers?: any[] | null }} s
 * @returns {{ lignes: number, verifiees: number, nonVerifiables: { ou: string, libelle: string, raison: string }[], ecarts: { gravite: string, ou: string, libelle: string, raison: string }[] }}
 */
export function comparer({ outil = [], banque = [], pieces = [], fichiers = null } = {}) {
  const debits = (banque || []).filter((l) => l && l.sens !== 'credit' && /^\d{4}-\d\d-\d\d$/.test(String(l.date || '')))
    .map((l, k) => ({ ...l, k, c: Math.round(Number(l.montant) * 100) }));
  const fs = (pieces || []).map(fiche), liste = Array.isArray(fichiers) ? fichiers.map(fiche) : null;
  // état d'une pièce citée par la banque : présente, ailleurs (même nom, autre dossier ou année), non lue, absente (vraiment)
  const etatPiece = (p) => {
    if ((liste || []).some((f) => sertDeJustif(p, f)) || fs.some((f) => sertDeJustif(p, f))) return 'présente';
    if ([...(liste || []), ...fs].some((f) => base(f.nom) === base(p))) return 'ailleurs';
    const dossier = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    if (liste && dossier && liste.some((f) => String(f.dossier || '').endsWith(dossier))) return 'absente';
    return 'non lue';
  };
  const lignes = [], ecarts = [], nonVerifiables = [];
  (outil || []).forEach((c, i) => {
    const l = ligneOutil(c, i);
    if (!l) return;
    if (l.illisible) ecarts.push({ gravite: 'moyenne', ou: l.ou, libelle: l.libelle, raison: 'date ou montant illisible dans l’outil' });
    else lignes.push({ ...l, i: lignes.length });
  });
  const memeFichier = (l, p) => Boolean(l.justificatif) && base(l.justificatif) === base(p);
  const pieceDeLaLigne = (l, d) => parts(d.justif).length > 0 && parts(d.justif).every((p) => tiersConcorde(l.fournisseur, p) || memeFichier(l, p));
  const tiers = (l, d) => tiersConcorde(l.fournisseur, d.libelle || '') || pieceDeLaLigne(l, d);
  const eligible = (l, d) => { const k = compteDuBien(d.compte, l.bien); return k === 'lmnp' || (k === 'mixte' && tiers(l, d)); };
  const proche = (l, d) => Math.abs(jourDe(d.date) - jourDe(l.date)) <= FENETRE_JOURS;
  // couverture d'un débit pour la ligne : ok, incertain (pièce pas lue / rangée ailleurs), absente (grave), non
  const couverture = (l, d) => {
    if (d.statut === 'justifié' && pieceDeLaLigne(l, d)) {
      const e = parts(d.justif).map(etatPiece);
      return e.includes('absente') ? 'absente' : e.every((x) => x === 'présente') ? 'ok' : 'incertain';
    }
    if (d.statut === 'décidé' || d.statut === 'sans facture') {
      const txt = `${d.raison || ''} ${d.destination || ''}`;
      const bc = (POINTAGE.biensCompte || []).find(([re]) => re.test(String(d.compte || '')));
      return /\blmnp\b/i.test(txt) && (!l.bien || txt.toLowerCase().includes(l.bien.toLowerCase()) || Boolean(bc && bc[1].test(txt) && bc[1].test(l.bien))) ? 'ok' : 'non';
    }
    return 'non';
  };
  const cov = (l, ds) => { const e = ds.map((d) => couverture(l, d)); return e.includes('absente') ? 'absente' : e.every((x) => x === 'ok') ? 'ok' : e.includes('non') ? 'non' : 'incertain'; };
  // 1. paires d'un débit, appariées globalement (jamais dans l'ordre du registre)
  const paires = [];
  for (const l of lignes) for (const d of debits) if (d.c === l.montant && proche(l, d) && eligible(l, d) && tiers(l, d)) paires.push({ l, ds: [d], fichier: parts(d.justif).some((p) => memeFichier(l, p)), sure: cov(l, [d]) === 'ok', ecart: Math.abs(jourDe(d.date) - jourDe(l.date)) });
  // le fichier même de la ligne d'abord, puis montant + tiers + pièce, puis l'écart de date le plus petit
  paires.sort((a, b) => Number(b.fichier) - Number(a.fichier) || Number(b.sure) - Number(a.sure) || a.ecart - b.ecart);
  const pris = new Set(), lie = new Map();
  for (const p of paires) if (!lie.has(p.l.i) && !pris.has(p.ds[0].k)) { lie.set(p.l.i, p.ds); pris.add(p.ds[0].k); }
  // 2. paiement en plusieurs fois, prélèvement groupé : 2 ou 3 débits du même tiers dont la somme est exacte
  for (const l of lignes) {
    if (lie.has(l.i)) continue;
    const c = debits.filter((d) => !pris.has(d.k) && d.c > 0 && d.c < l.montant && eligible(l, d) && tiers(l, d) && Math.abs(jourDe(d.date) - jourDe(l.date)) <= 3 * FENETRE_JOURS).slice(0, 12);
    let trouve = null;
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) {
      if (c[a].c + c[b].c === l.montant) trouve = [c[a], c[b]];
      for (let e = b + 1; e < c.length && !trouve; e++) if (c[a].c + c[b].c + c[e].c === l.montant) trouve = [c[a], c[b], c[e]];
    }
    if (trouve) { lie.set(l.i, trouve); trouve.forEach((d) => pris.add(d.k)); }
  }
  // 3. verdicts
  let verifiees = 0;
  for (const l of lignes) {
    const ds = lie.get(l.i), nv = (raison) => nonVerifiables.push({ ou: l.ou, libelle: l.libelle, raison }), ec = (gravite, raison) => ecarts.push({ gravite, ou: l.ou, libelle: l.libelle, raison });
    if (ds) {
      const v = cov(l, ds), quand = ds.map((d) => d.date).join(' + ');
      if (v === 'ok') verifiees++;
      else if (v === 'incertain') nv(`payé le ${quand} ; pièce citée pas encore lue ou rangée ailleurs`);
      else if (v === 'absente') ec('grave', `payé le ${quand} ; pièce citée absente du dossier : ${ds.flatMap((d) => parts(d.justif)).filter((p) => etatPiece(p) === 'absente').join(', ')}`);
      else ec('moyenne', `payé le ${quand} mais aucune pièce ni décision LMNP de ce bien ne le couvre`);
      continue;
    }
    const duBien = debits.filter((d) => compteDuBien(d.compte, l.bien) === 'lmnp').map((d) => d.date).sort();
    if (!duBien.length) { nv('aucun relevé pointé pour le compte de ce bien'); continue; }
    if (l.date < duBien[0] || jourDe(l.date) > jourDe(duBien[duBien.length - 1]) - FENETRE_JOURS) { nv('banque pas encore pointée à cette date'); continue; }
    const memeTiers = debits.filter((d) => !pris.has(d.k) && proche(l, d) && eligible(l, d) && tiers(l, d) && Math.abs(d.c - l.montant) <= Math.max(100, l.montant * 0.02))
      .sort((a, b) => Math.abs(a.c - l.montant) - Math.abs(b.c - l.montant))[0];
    if (memeTiers) { ec('grave', `montant différent de la banque : ${eur(l.montant)} € dans l’outil, ${eur(memeTiers.c)} € au relevé du ${memeTiers.date} (même tiers)`); continue; }
    if (debits.some((d) => !pris.has(d.k) && d.c === l.montant && proche(l, d) && compteDuBien(d.compte, l.bien) === 'lmnp')) { nv('débit du même montant, tiers non reconnu dans le libellé'); continue; }
    ec('moyenne', `aucun débit de ${eur(l.montant)} € du même tiers à ${FENETRE_JOURS} jours près sur les comptes du bien`);
  }
  // 4. la banque (comptes LMNP) cite une pièce qui manque vraiment
  for (const d of debits) if (d.statut === 'justifié' && !pris.has(d.k) && compteDuBien(d.compte, '') === 'lmnp') {
    const manquants = parts(d.justif).filter((p) => etatPiece(p) === 'absente');
    if (manquants.length) ecarts.push({ gravite: 'grave', ou: `${d.compte} ${d.date}`, libelle: String(d.libelle || '').slice(0, 80), raison: `pièce citée par la banque absente du dossier : ${manquants.join(', ')}` });
  }
  ecarts.sort((a, b) => GRAVITES.indexOf(a.gravite) - GRAVITES.indexOf(b.gravite));
  return { lignes: lignes.length, verifiees, nonVerifiables, ecarts };
}

/** Texte du résumé : jamais « 100 % » tant qu'il reste une ligne non vérifiable ou un écart. @param {{ verifiees: number, nonVerifiables: any[], ecarts: any[], impossible?: string }} r */
export function texteResume(r) {
  if (r.impossible) return `contrôle impossible : ${r.impossible}`;
  const nv = r.nonVerifiables.length, graves = r.ecarts.filter((e) => e.gravite === 'grave').length;
  const tout = !nv && !r.ecarts.length && r.verifiees > 0;
  return `${r.verifiees} vérifiée${r.verifiees > 1 ? 's' : ''} / ${nv} non vérifiable${nv > 1 ? 's' : ''}${r.ecarts.length ? ` ; ${r.ecarts.length} écart${r.ecarts.length > 1 ? 's' : ''} (dont ${graves} grave${graves > 1 ? 's' : ''})` : ''}${tout ? ' : 100 % vérifié' : ''}`;
}

// ---------- Témoin : jeu fixe dont le résultat est connu d'avance ----------
const A = 'Arles';
export const TEMOIN = Object.freeze({
  outil: [
    { Date: '2026-03-02', 'Montant TTC': '12,50', Fournisseur: 'Leroy Merlin', Objet: 'payé et rangé', Traitement: 'Charge', Bien: A },
    { Date: '2026-03-10', 'Montant TTC': '40,01', Fournisseur: 'Bricorama', Objet: 'un centime de trop', Traitement: 'Charge', Bien: A },
    { Date: '2026-09-01', 'Montant TTC': '8,00', Fournisseur: 'Darty', Objet: 'après le dernier relevé', Traitement: 'Charge', Bien: A }
  ],
  banque: [
    { compte: 'bunq Arles', date: '2026-03-03', montant: 12.5, libelle: 'CARTE LEROY MERLIN ARLES', sens: 'debit', statut: 'justifié', justif: 'Arles/2026/2026-03-02 Leroy Merlin 12,50 €.pdf' },
    { compte: 'bunq Arles', date: '2026-03-10', montant: 40, libelle: 'CARTE BRICORAMA ARLES', sens: 'debit', statut: 'à justifier' },
    { compte: 'bunq Arles', date: '2026-04-05', montant: 9.99, libelle: 'CARTE GIFI ARLES', sens: 'debit', statut: 'justifié', justif: 'Arles/2026/2026-04-05 Gifi 9,99 €.pdf' }
  ],
  pieces: [{ nom: '2026-03-02 Leroy Merlin 12,50 €.pdf', dossier: 'LMNP/Arles/2026' }],
  fichiers: [{ nom: '2026-03-02 Leroy Merlin 12,50 €.pdf', dossier: 'LMNP/Arles/2026' }]
});
export const TEMOIN_ATTENDU = Object.freeze({ verifiees: 1, nonVerifiables: 1, graves: 2, ecarts: 2 });

/** Lance le témoin. ok = le contrôle trouve exactement ce qu'il doit trouver. @param {typeof comparer} [f] @returns {{ ok: boolean, raison: string }} */
export function lancerTemoin(f = comparer) {
  let r;
  try { r = f(JSON.parse(JSON.stringify(TEMOIN))); } catch (e) { return { ok: false, raison: `le contrôle a planté : ${e.message}` }; }
  const obtenu = { verifiees: r?.verifiees ?? 0, nonVerifiables: r?.nonVerifiables?.length ?? 0, graves: (r?.ecarts || []).filter((e) => e.gravite === 'grave').length, ecarts: r?.ecarts?.length ?? 0 };
  const ok = Object.entries(TEMOIN_ATTENDU).every(([k, v]) => obtenu[k] === v);
  return ok ? { ok: true, raison: '' } : { ok: false, raison: `témoin attendu ${JSON.stringify(TEMOIN_ATTENDU)}, obtenu ${JSON.stringify(obtenu)}` };
}

/** Lecture de l'état avec nouvel essai (une panne d'un instant n'est pas une absence). @returns {Promise<{ lu: boolean, v: any }>} */
async function lireSur(lire, k, essais = 3) {
  for (let n = 0; n < essais; n++) {
    try { return { lu: true, v: valeurEtat(await lire(k)) }; } catch { /* nouvel essai */ }
  }
  return { lu: false, v: null };
}

/**
 * Le témoin du jour (après le contrôle) : échoue si le rapport du jour manque (contrôle pas lancé), si son témoin a raté, ou si
 * les sources n'ont rien rendu. lecture = faux : l'état n'a pas pu être lu (pas une preuve d'échec : nouvel essai au passage suivant).
 * @param {{ lire: (k: string) => Promise<any>, date: string }} o @returns {Promise<{ ok: boolean, raison: string, lecture: boolean }>}
 */
export async function verifierTemoin({ lire, date }) {
  const { lu, v: r } = await lireSur(lire, `controle-quotidien:${date}`);
  if (!lu) return { ok: false, lecture: false, raison: `rapport du ${date} illisible pour l’instant (nouvel essai au prochain passage)` };
  if (!r || r.date !== date) return { ok: false, lecture: true, raison: `aucun rapport du contrôle quotidien le ${date} : le contrôle n’a pas tourné` };
  if (!r.temoin || !r.temoin.ok) return { ok: false, lecture: true, raison: `témoin raté le ${date} : ${(r.temoin && r.temoin.raison) || 'résultat inconnu'}` };
  if (r.impossible) return { ok: false, lecture: true, raison: `témoin : les sources n’ont rien rendu le ${date} (${r.impossible})` };
  return { ok: true, lecture: true, raison: '' };
}

/**
 * Jour sans rapport, vu par le passage SUIVANT : le rapport de la veille manque alors qu'un contrôle a déjà tourné.
 * Premier passage (aucun rapport connu) : rien. Lecture en panne : signal mineur (nouvel essai), jamais bloquant.
 * @param {{ lire: (k: string) => Promise<any>, date: string }} o @returns {Promise<{ decl: string, message: string, bloquant: boolean }[]>}
 */
export async function rapportVeille({ lire, date }) {
  const veille = veilleDe(date);
  const [r, dernier] = [await lireSur(lire, `controle-quotidien:${veille}`), await lireSur(lire, 'controle-quotidien:dernier')];
  if (!r.lu || !dernier.lu) return [{ decl: 'contrôle quotidien', message: `rapport de la veille illisible pour l’instant (nouvel essai au prochain passage)`, bloquant: false }];
  if (r.v && r.v.date === veille) return [];
  if (!dernier.v || !dernier.v.date || dernier.v.date >= date) return []; // premier passage, ou déjà relancé aujourd'hui
  const jours = Math.round(jourDe(date) - jourDe(dernier.v.date)) - 1;
  return [{ decl: 'contrôle quotidien', message: `aucun rapport le ${veille.split('-').reverse().join('/')} (dernier le ${dernier.v.date.split('-').reverse().join('/')}, ${jours} jour${jours > 1 ? 's' : ''} sans rapport)`, bloquant: true }];
}

// Sources réelles : registre et pointage dans OneDrive, fiches des pièces dans Supabase. Aucun site de banque ni d'impôts.
// null = absent (onglet, fichier) : le contrôle le dit (« contrôle impossible »).
async function sourcesParDefaut({ an }) {
  if (!(await import('./_souvenirs.js')).memoireActive()) throw new Error('base pas branchée');
  const at = await (await import('./_tri.js')).jetonServeur('Files.Read offline_access');
  if (!at) throw new Error('OneDrive indisponible');
  const L = await import('./_lmnp.js'), { LMNP: CONFIG_LMNP } = await import('./_config.js');
  // liste du dossier LMNP : bornée à part (trop lente = pièces non trouvées « non vérifiables », jamais tout le contrôle perdu)
  let mt; const borne = new Promise((ok) => { mt = setTimeout(() => ok(null), 12000); mt.unref?.(); });
  const [pointage, charges, pieces, liste] = await Promise.all([L.contenuJson(at, L.pointageChemin(an)), L.lireOnglet(at, L.registreChemin(an), 'Charges'),
    (await import('./_pieces.js')).depotSupabase().toutes(), Promise.race([L.fichiersDe(at, CONFIG_LMNP.chemins.LMNP).catch(() => null), borne]).finally(() => clearTimeout(mt))]);
  return { outil: charges, banque: pointage && Array.isArray(pointage.lignes) ? pointage.lignes : null, pieces: pieces || [], fichiers: liste && !liste.absent ? liste.fichiers : null };
}

/**
 * Contrôle du jour : compare (N, et N-1 jusqu'au 31 mai), écrit LE résumé du jour, rend les signaux pour le bilan de nuit.
 * @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any>, sources?: (o: { an: number }) => Promise<{ outil: any[] | null, banque: any[] | null, pieces?: any[], fichiers?: any[] | null }>, comparerFn?: typeof comparer, delaiMs?: number, maintenant?: number }} o
 * @returns {Promise<{ rapport: any, signaux: { decl: string, message: string, bloquant: boolean }[] }>}
 */
export async function controleQuotidien({ lire, ecrire, sources, comparerFn = comparer, delaiMs = DELAI_CONTROLE_MS, maintenant = Date.now() }) {
  const debut = Date.now(), date = dateParis(maintenant), an = Number(date.slice(0, 4));
  const annees = date.slice(5) <= FIN_ANNEE_PRECEDENTE ? [an - 1, an] : [an];
  const signaux = [];
  const temoin = lancerTemoin(comparerFn);
  if (!temoin.ok) signaux.push({ decl: 'contrôle quotidien', message: temoin.raison, bloquant: true });
  const lireAn = (y) => Promise.resolve({ an: y }).then(sources || sourcesParDefaut);
  let minuterie;
  const delai = new Promise((_, non) => { minuterie = setTimeout(() => non(new Error(`délai de ${Math.round(delaiMs / 1000)} s dépassé`)), delaiMs); });
  // une source en panne d'un instant : un nouvel essai, dans la même limite de temps
  const lus = await Promise.race([Promise.all(annees.map((y) => lireAn(y).catch(() => lireAn(y)).then((s) => ({ y, s, erreur: '' }), (e) => ({ y, s: null, erreur: e.message || 'erreur inconnue' })))), delai])
    .catch((e) => annees.map((y) => ({ y, s: null, erreur: e.message }))).finally(() => clearTimeout(minuterie));
  const manques = [];
  for (const { y, s, erreur } of lus) {
    if (erreur) manques.push(`${y} : ${erreur}`);
    else if (!s || !Array.isArray(s.outil) || !s.outil.length) manques.push(`${y} : registre (onglet Charges) absent ou vide`);
    else if (!Array.isArray(s.banque) || !s.banque.length) manques.push(`${y} : pointage bancaire absent ou vide`);
  }
  const vus = new Set(), banque = lus.flatMap((x) => (x.s && Array.isArray(x.s.banque) ? x.s.banque : []))
    .filter((l) => { const k = `${l.compte}|${l.date}|${l.montant}|${l.libelle}`; return !vus.has(k) && vus.add(k); });
  const pieces = (lus.find((x) => x.s && Array.isArray(x.s.pieces)) || { s: { pieces: [] } }).s?.pieces || [];
  const fichiers = (lus.find((x) => x.s && Array.isArray(x.s.fichiers)) || { s: null }).s?.fichiers || null;
  const total = { lignes: 0, verifiees: 0, nonVerifiables: /** @type {any[]} */ ([]), ecarts: /** @type {any[]} */ ([]) };
  for (const { y, s } of lus) {
    if (!s || !Array.isArray(s.outil) || !s.outil.length || !banque.length) continue;
    const r = comparerFn({ outil: s.outil, banque, pieces, fichiers });
    total.lignes += r.lignes ?? 0; total.verifiees += r.verifiees;
    total.nonVerifiables.push(...r.nonVerifiables.map((x) => ({ ...x, ou: `${y} ${x.ou}` })));
    total.ecarts.push(...r.ecarts.map((x) => ({ ...x, ou: `${y} ${x.ou}` })));
  }
  total.ecarts.sort((a, b) => GRAVITES.indexOf(a.gravite) - GRAVITES.indexOf(b.gravite));
  const impossible = total.lignes || total.ecarts.length ? '' : (manques.join(' ; ') || 'aucune ligne de l’outil à contrôler');
  const rapport = { date, quand: new Date(maintenant).toISOString(), annees, dureeMs: Date.now() - debut, verifiees: total.verifiees, nonVerifiables: total.nonVerifiables.length,
    ecarts: total.ecarts.slice(0, 200), detailNonVerifiables: total.nonVerifiables.slice(0, 200), texte: texteResume({ ...total, impossible }), temoin, ...(impossible ? { impossible } : {}), ...(manques.length ? { manques } : {}) };
  await ecrire(`controle-quotidien:${date}`, rapport); // un seul résumé par jour : relancé le même jour, il est remplacé
  await ecrire('controle-quotidien:dernier', { date, quand: rapport.quand });
  if (impossible) signaux.push({ decl: 'contrôle quotidien', message: `contrôle impossible : ${impossible}`, bloquant: false });
  else if (manques.length) signaux.push({ decl: 'contrôle quotidien', message: `en partie seulement : ${manques.join(' ; ')}`, bloquant: false });
  for (const g of GRAVITES) {
    const ls = total.ecarts.filter((e) => e.gravite === g);
    if (ls.length) signaux.push({ decl: 'contrôle quotidien', message: `${ls.length} écart${ls.length > 1 ? 's' : ''} ${g}${ls.length > 1 ? 's' : ''} (${ls.slice(0, 3).map((e) => `${e.ou} : ${e.raison}`).join(' ; ')}${ls.length > 3 ? ' ; …' : ''})`, bloquant: false });
  }
  return { rapport, signaux };
}

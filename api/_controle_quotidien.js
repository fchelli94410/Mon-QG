// Contrôle quotidien sans connexion aux sites (06/12/2026, exigence V4 ; docs/MATRICE-EXIGENCES.md).
// Chaque nuit (robot « bilan-nuit », api/_bilan_nuit.js), l'outil est comparé à ce qui est déjà rangé, sans ouvrir aucun site
// de banque ni d'impôts :
//  - outil : lignes « Charge » et « À amortir » de l'onglet Charges du registre LMNP ;
//  - banque : débits du dernier pointage bancaire déposé par le robot du pointage (« Pointage bancaire.json ») ;
//  - pièces rangées : fiches des pièces (qg_pieces, api/_pieces.js).
// Une ligne de l'outil est « vérifiée » si un débit du même montant (au centime, à 15 jours près) existe ET qu'une pièce rangée
// (ou une décision « sans facture ») le couvre ; « non vérifiable » si la banque n'est pas encore pointée pour sa date ; sinon écart.
// Un débit « justifié » par un fichier absent des pièces rangées est aussi un écart.
// Un seul résumé par jour (`controle-quotidien:<date>`, remplacé si relancé le même jour), classé par gravité.
// Un jour sans rapport = alerte bloquante le jour suivant ; un témoin (jeu fixe avec écarts connus) tourne à chaque passage :
// s'il ne trouve pas exactement ses écarts, ou si le rapport du jour manque (contrôle pas lancé), alerte bloquante.
// Règles pures + orchestrateur à dépendances injectables (tests/controle-quotidien.test.js).
import { centimes, dateRegistre, traitementDe } from './_lmnp_calculs.js';
import { valeurEtat } from './_etat.js';

export const FENETRE_JOURS = 15;
export const GRAVITES = ['grave', 'moyenne'];
const JOUR = 86400000;
const p2 = (n) => String(n).padStart(2, '0');
const jourDe = (iso) => Date.parse(String(iso) + 'T12:00:00Z') / JOUR;
const base = (chemin) => (String(chemin || '').split('/').pop() || '').normalize('NFC').toLowerCase().trim();
export const dateParis = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(ms));
const veilleDe = (date) => new Date(Date.parse(date + 'T12:00:00Z') - JOUR).toISOString().slice(0, 10);

/**
 * Ligne de l'onglet Charges → { date, montant (centimes), libelle } ou null (hors contrôle).
 * @param {any} c @param {number} i @returns {null | { illisible: true, libelle: string, ou: string } | { illisible?: false, date: string, montant: number, libelle: string, ou: string }}
 */
function ligneOutil(c, i) {
  const t = traitementDe(c && c.Traitement);
  if (t !== 'Charge' && t !== 'À amortir') return null;
  const d = dateRegistre(c.Date), m = centimes(c['Montant TTC']);
  const libelle = `${c.Fournisseur || ''} ${c.Objet || ''}`.trim() || `Charges ligne ${i + 2}`;
  if (!d || d.vide || !d.jour || m === null || m <= 0) return { illisible: true, libelle, ou: `Charges ligne ${i + 2}` };
  return { date: `${d.an}-${p2(d.mois)}-${p2(d.jour)}`, montant: m, libelle, ou: `Charges ligne ${i + 2}` };
}

/**
 * Compare l'outil à la banque et aux pièces rangées. Pur, sans réseau.
 * @param {{ outil?: any[], banque?: any[], pieces?: (string | { nom?: string, montant_centimes?: number | null })[] }} s
 * @returns {{ verifiees: number, nonVerifiables: { ou: string, libelle: string, raison: string }[], ecarts: { gravite: string, ou: string, libelle: string, raison: string }[] }}
 */
export function comparer({ outil = [], banque = [], pieces = [] } = {}) {
  const debits = (banque || []).filter((l) => l && l.sens !== 'credit' && /^\d{4}-\d\d-\d\d$/.test(String(l.date || '')))
    .map((l, k) => ({ ...l, k, c: Math.round(Number(l.montant) * 100) }));
  const noms = new Set((pieces || []).map((p) => base(typeof p === 'string' ? p : p && p.nom)).filter(Boolean));
  const montantsPieces = new Set((pieces || []).map((p) => (p && typeof p === 'object' ? p.montant_centimes : null)).filter((x) => Number.isInteger(x)));
  const piecesLues = noms.size > 0;
  const dates = debits.map((d) => d.date).sort(), debut = dates[0], fin = dates[dates.length - 1];
  const fichiersDe = (d) => String(d.justif || '').split(' + ').map(base).filter(Boolean);
  const couvert = (d) => d.statut === 'décidé' || d.statut === 'sans facture' || (d.statut === 'justifié' && fichiersDe(d).length > 0 && fichiersDe(d).every((f) => noms.has(f)));
  let verifiees = 0;
  const nonVerifiables = [], ecarts = [], pris = new Set();
  (outil || []).forEach((c, i) => {
    const l = ligneOutil(c, i);
    if (!l) return;
    if (l.illisible) { ecarts.push({ gravite: 'moyenne', ou: l.ou, libelle: l.libelle, raison: 'date ou montant illisible dans l’outil' }); return; }
    if (!debits.length) { nonVerifiables.push({ ou: l.ou, libelle: l.libelle, raison: 'aucun relevé pointé' }); return; }
    const cands = debits.filter((d) => !pris.has(d.k) && d.c === l.montant && Math.abs(jourDe(d.date) - jourDe(l.date)) <= FENETRE_JOURS)
      .sort((a, b) => Math.abs(jourDe(a.date) - jourDe(l.date)) - Math.abs(jourDe(b.date) - jourDe(l.date)));
    const d = cands[0];
    // pas de débit trouvé hors des relevés pointés (ou dans les 15 derniers jours, débit peut-être sur le relevé suivant) : non vérifiable
    if (!d && (l.date < debut || jourDe(l.date) > jourDe(fin) - FENETRE_JOURS)) { nonVerifiables.push({ ou: l.ou, libelle: l.libelle, raison: 'banque pas encore pointée à cette date' }); return; }
    if (!d) {
      const proche = debits.find((x) => !pris.has(x.k) && x.c !== l.montant && Math.abs(x.c - l.montant) <= 100 && Math.abs(jourDe(x.date) - jourDe(l.date)) <= FENETRE_JOURS);
      ecarts.push(proche
        ? { gravite: 'grave', ou: l.ou, libelle: l.libelle, raison: `montant différent de la banque : ${(l.montant / 100).toFixed(2)} € dans l’outil, ${(proche.c / 100).toFixed(2)} € au relevé du ${proche.date}` }
        : { gravite: 'moyenne', ou: l.ou, libelle: l.libelle, raison: `aucun débit de ${(l.montant / 100).toFixed(2)} € à ${FENETRE_JOURS} jours près dans la banque` });
      return;
    }
    pris.add(d.k);
    if (couvert(d) || montantsPieces.has(l.montant)) { verifiees++; return; }
    if (!piecesLues) { nonVerifiables.push({ ou: l.ou, libelle: l.libelle, raison: 'pièces rangées illisibles' }); return; }
    ecarts.push({ gravite: 'moyenne', ou: l.ou, libelle: l.libelle, raison: `payé le ${d.date} mais aucune pièce rangée ne le couvre` });
  });
  // la banque cite une pièce qui n'est pas (ou plus) rangée
  if (piecesLues) for (const d of debits) if (d.statut === 'justifié') {
    const manquants = fichiersDe(d).filter((f) => !noms.has(f));
    if (manquants.length) ecarts.push({ gravite: 'grave', ou: `${d.compte || 'banque'} ${d.date}`, libelle: String(d.libelle || '').slice(0, 80), raison: `pièce citée par la banque absente des pièces rangées : ${manquants.join(', ')}` });
  }
  ecarts.sort((a, b) => GRAVITES.indexOf(a.gravite) - GRAVITES.indexOf(b.gravite));
  return { verifiees, nonVerifiables, ecarts };
}

/** Texte du résumé : jamais « 100 % » tant qu'il reste une ligne non vérifiable ou un écart. @param {{ verifiees: number, nonVerifiables: any[], ecarts: any[] }} r */
export function texteResume(r) {
  const nv = r.nonVerifiables.length, graves = r.ecarts.filter((e) => e.gravite === 'grave').length;
  const tout = !nv && !r.ecarts.length && r.verifiees > 0;
  return `${r.verifiees} vérifiée${r.verifiees > 1 ? 's' : ''} / ${nv} non vérifiable${nv > 1 ? 's' : ''}${r.ecarts.length ? ` ; ${r.ecarts.length} écart${r.ecarts.length > 1 ? 's' : ''} (dont ${graves} grave${graves > 1 ? 's' : ''})` : ''}${tout ? ' : 100 % vérifié' : ''}`;
}

// ---------- Témoin : jeu fixe dont le résultat est connu d'avance ----------
export const TEMOIN = Object.freeze({
  outil: [
    { Date: '2026-03-02', 'Montant TTC': '12,50', Fournisseur: 'Témoin', Objet: 'payé et rangé', Traitement: 'Charge', Bien: 'X' },
    { Date: '2026-03-10', 'Montant TTC': '40,01', Fournisseur: 'Témoin', Objet: 'un centime de trop', Traitement: 'Charge', Bien: 'X' },
    { Date: '2026-09-01', 'Montant TTC': '8,00', Fournisseur: 'Témoin', Objet: 'après le dernier relevé', Traitement: 'Charge', Bien: 'X' }
  ],
  banque: [
    { compte: 'Témoin', date: '2026-03-03', montant: 12.5, libelle: 'TEMOIN 1', sens: 'debit', statut: 'justifié', justif: 'X/2026-03-02 Témoin 12,50 €.pdf' },
    { compte: 'Témoin', date: '2026-03-10', montant: 40, libelle: 'TEMOIN 2', sens: 'debit', statut: 'à justifier' },
    { compte: 'Témoin', date: '2026-04-05', montant: 9.99, libelle: 'TEMOIN 3', sens: 'debit', statut: 'justifié', justif: 'X/2026-04-05 fichier disparu 9,99 €.pdf' }
  ],
  pieces: [{ nom: '2026-03-02 Témoin 12,50 €.pdf' }]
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

/**
 * Le témoin du jour : échoue si le rapport du jour manque (contrôle pas lancé) ou si son témoin a raté.
 * @param {{ lire: (k: string) => Promise<any>, date: string }} o @returns {Promise<{ ok: boolean, raison: string }>}
 */
export async function verifierTemoin({ lire, date }) {
  const r = await lire(`controle-quotidien:${date}`).then(valeurEtat).catch(() => null);
  if (!r || r.date !== date) return { ok: false, raison: `aucun rapport du contrôle quotidien le ${date} : le contrôle n’a pas tourné` };
  if (!r.temoin || !r.temoin.ok) return { ok: false, raison: `témoin raté le ${date} : ${(r.temoin && r.temoin.raison) || 'résultat inconnu'}` };
  return { ok: true, raison: '' };
}

/**
 * Jour sans rapport : le dernier rapport date d'avant la veille. Premier passage (aucun rapport connu) : rien.
 * @param {{ date: string, quand?: string } | null} dernier @param {string} date
 */
export function rapportManquant(dernier, date) {
  if (!dernier || !dernier.date) return null;
  const veille = veilleDe(date);
  if (dernier.date >= veille) return null;
  const jours = Math.round(jourDe(veille) - jourDe(dernier.date));
  return `contrôle quotidien sans rapport depuis le ${dernier.date.split('-').reverse().join('/')} (${jours} jour${jours > 1 ? 's' : ''} sans rapport)`;
}

// Sources réelles : registre et pointage dans OneDrive, fiches des pièces dans Supabase. Aucun site de banque ni d'impôts.
async function sourcesParDefaut({ an }) {
  if (!(await import('./_souvenirs.js')).memoireActive()) throw new Error('base pas branchée');
  const at = await (await import('./_tri.js')).jetonServeur('Files.Read offline_access');
  if (!at) throw new Error('OneDrive indisponible');
  const L = await import('./_lmnp.js');
  const [pointage, charges, pieces] = await Promise.all([L.contenuJson(at, L.pointageChemin(an)), L.lireOnglet(at, L.registreChemin(an), 'Charges'), (await import('./_pieces.js')).depotSupabase().toutes()]);
  return { outil: charges || [], banque: (pointage && pointage.lignes) || [], pieces: pieces || [] };
}

/**
 * Contrôle du jour : compare, écrit LE résumé du jour, rend les signaux pour le bilan de nuit.
 * @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any>, sources?: (o: { an: number }) => Promise<{ outil: any[], banque: any[], pieces: any[] }>, comparerFn?: typeof comparer, delaiMs?: number, maintenant?: number }} o
 * @returns {Promise<{ rapport: any, signaux: { decl: string, message: string, bloquant: boolean }[] }>}
 */
export async function controleQuotidien({ lire, ecrire, sources, comparerFn = comparer, delaiMs = 20000, maintenant = Date.now() }) {
  const date = dateParis(maintenant), an = Number(date.slice(0, 4));
  const signaux = [];
  const dernier = await lire('controle-quotidien:dernier').then(valeurEtat).catch(() => null);
  const manque = rapportManquant(dernier, date);
  if (manque) signaux.push({ decl: 'contrôle quotidien', message: manque, bloquant: true });
  const temoin = lancerTemoin(comparerFn);
  if (!temoin.ok) signaux.push({ decl: 'contrôle quotidien', message: temoin.raison, bloquant: true });
  let minuterie;
  const delai = new Promise((_, non) => { minuterie = setTimeout(() => non(new Error(`délai de ${Math.round(delaiMs / 1000)} s dépassé`)), delaiMs); });
  const lu = await Promise.race([Promise.resolve({ an }).then(sources || sourcesParDefaut), delai]).then((s) => ({ s, erreur: null }), (e) => ({ s: null, erreur: e.message || 'erreur inconnue' })).finally(() => clearTimeout(minuterie));
  const r = lu.s ? comparerFn(lu.s) : { verifiees: 0, nonVerifiables: [{ ou: 'sources', libelle: 'registre, banque, pièces', raison: `non lues : ${lu.erreur}` }], ecarts: [] };
  const rapport = { date, quand: new Date(maintenant).toISOString(), verifiees: r.verifiees, nonVerifiables: r.nonVerifiables.length, ecarts: r.ecarts.slice(0, 200), detailNonVerifiables: r.nonVerifiables.slice(0, 200), texte: texteResume(r), temoin, ...(lu.erreur ? { erreur: lu.erreur } : {}) };
  await ecrire(`controle-quotidien:${date}`, rapport); // un seul résumé par jour : relancé le même jour, il est remplacé
  await ecrire('controle-quotidien:dernier', { date, quand: rapport.quand });
  if (lu.erreur) signaux.push({ decl: 'contrôle quotidien', message: `non vérifié : ${lu.erreur}`, bloquant: false });
  for (const g of GRAVITES) {
    const ls = r.ecarts.filter((e) => e.gravite === g);
    if (ls.length) signaux.push({ decl: 'contrôle quotidien', message: `${ls.length} écart${ls.length > 1 ? 's' : ''} ${g}${ls.length > 1 ? 's' : ''} (${ls.slice(0, 3).map((e) => `${e.ou} : ${e.raison}`).join(' ; ')}${ls.length > 3 ? ' ; …' : ''})`, bloquant: false });
  }
  return { rapport, signaux };
}

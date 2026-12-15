// Écritures LMNP de Franck (06/12/2026, sortie de api/_lmnp.js, fichier au plafond) : décision sur un débit du pointage,
// réponse sur un document ou un fichier, dépense ajoutée au registre, report mis à jour.
// Toutes passent par la porte d'écriture (api/_porte.js) : sauvegarde de moins de 26 h (SEC1) et, si l'année est validée
// par Franck (feuille signée), motif écrit et nouvelle version (V6). Chaque fichier écrit a sa file d'attente (enFile) :
// la lecture, la modification et la réécriture d'un même fichier se font l'une après l'autre (aucune réponse perdue).
// Tests : tests/periodes-verrouillees.test.js, tests/porte-ecriture.test.js, tests/audit-docs.test.js.
import { porteEcriture, avecVersion, anneesTouchees, verrouPeriode, enFile } from './_porte.js';
import { fichesPour } from './_pieces.js';
import { regleDepuisDecision } from './_boite_arrivee.js';
import { cheminApi, lireJsonStrict } from './_jsonsur.js';
import { anValide } from './_lmnp_dates.js';
import { dateRegistre, isoRegistre } from './_lmnp_calculs.js';
import { refuserHorsFormat, montantEnNombre } from './_formats.js'; // V8
import * as L from './_lmnp.js';
import { statutJuge } from './_banque_juge.js'; // V3 : un « justifié » sans papier se décide aussi
import { SOCIETES_TENUES, IDS_SOCIETES } from './_config.js';
import { lignesTrouvees } from './_lmnp_registre_lignes.js'; // D226

const G = 'https://graph.microsoft.com/v1.0';

/** PUT d'un fichier JSON sur OneDrive ; refus = erreur. */
async function ecrireJson(at, chemin, obj) {
  const r = await fetch(`${G}${cheminApi(chemin)}:/content`, {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
    body: JSON.stringify(obj)
  });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
}

/** PATCH d'une plage d'un onglet du registre ; refus = erreur. */
async function ecrirePlage(at, ws, adresse, valeurs) {
  const r = await fetch(`${ws}/range(address='${adresse}')`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
    body: JSON.stringify({ values: valeurs })
  });
  if (!r.ok) throw new Error('Écriture du registre refusée (' + r.status + ')');
}

/** Lignes utilisées d'un onglet du registre (null = registre introuvable). */
async function lignesOnglet(at, ws) {
  const u = await fetch(`${ws}/usedRange(valuesOnly=true)?$select=address,values`, { headers: { Authorization: 'Bearer ' + at } });
  if (u.status === 404) return null;
  if (!u.ok) throw new Error('OneDrive a répondu ' + u.status);
  return u.json();
}
const onglet = (chemin, nom) => `${G}${cheminApi(chemin)}:/workbook/worksheets('${nom}')`;

/** La ligne du pointage passe « décidé » tout de suite (la question disparaît) ; refaite au prochain passage du robot. */
export function appliquerAuPointage(p, cle, decision) {
  for (const l of p.lignes) {
    if (l.cle === cle && (statutJuge(l) === 'à justifier' || l.parDefaut)) { // 06/12 : remplace aussi un défaut (course Bolt ou Uber)
      l.statut = 'décidé';
      l.raison = decision;
      delete l.parDefaut;
      delete l.destination;
    }
  }
  if (p.depenses) {
    p.depenses.ecarts = (p.depenses.ecarts || []).filter((x) => x.cle !== cle);
    for (const l of p.depenses.lignes || []) {
      if (l.cle !== cle) continue;
      l.statut = 'décidé';
      l.raison = decision;
      delete l.parDefaut;
      const soc = SOCIETES_TENUES.find((x) => decision.toLowerCase().startsWith(x.id.toLowerCase())); // 07/12 (T13)
      l.societe = soc ? soc.court : 'hors sociétés';
    }
  }
  p.compte = {};
  for (const l of p.lignes) { const st = statutJuge(l); p.compte[st] = (p.compte[st] || 0) + 1; }
}

/**
 * Arbitrage de Franck sur un débit (ex. « perso ») : gardé dans les décisions, appliqué tout de suite au dernier pointage.
 * 06/12 (V6) : motif écrit obligatoire si l'année LMNP est validée ; l'ancienne décision est gardée.
 * @returns {Promise<any>}
 */
export async function deciderPointage(at, an, cle, decision, { motif } = /** @type {{ motif?: string }} */ ({})) {
  an = anValide(an);
  if (!an) return { erreur: 'année illisible' };
  const cleLue = /^[^|]+\|20\d\d-\d\d-\d\d\|\d+,\d\d(\|r\d{1,2})?$/.test(String(cle || '')); // 06/12 : « |r2 » = 2e paiement PayPal identique du jour
  const decisionLue = new RegExp(`^(perso|lmnp.{0,40}|(?:${IDS_SOCIETES.join('|') || '(?!)'})(?:: ?[^|]{1,80})?)$`, 'i').test(String(decision || ''));
  if (!cleLue || !decisionLue) return { erreur: 'décision illisible' };
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an }, motif }); // SEC1 ; V6 : année validée = motif écrit
  const cheminDec = L.decisionsChemin(an), cheminPointage = L.pointageChemin(an);
  const { version } = await enFile(`decisions|${cheminDec}`, async () => {
    const decisions = await lireJsonStrict(at, cheminDec);
    return avecVersion({ verrou, cle, avant: decisions[cle], apres: decision }, async () => {
      decisions[cle] = decision;
      await ecrireJson(at, cheminDec, decisions);
    });
  });
  // le pointage : relu, modifié et réécrit dans sa propre file (deux décisions en même temps ne s'effacent plus)
  await enFile(`fichier|${cheminPointage}`, async () => {
    const p = await L.contenuJson(at, cheminPointage).catch((e) => { if (e.reconnect) throw e; return null; }); // décision déjà gardée : mise à jour au prochain passage
    if (!p || !Array.isArray(p.lignes)) return;
    appliquerAuPointage(p, cle, decision);
    await ecrireJson(at, cheminPointage, p);
  });
  L.oublierEtat();
  return version ? { ok: true, version } : { ok: true };
}

/**
 * Réponse de Franck sur un document manquant (doc|…) ou un fichier à classer (fic|…).
 * 06/12 (V6) : année validée (et années voisines que la décision touche, ancienne valeur comprise) = motif écrit.
 * @returns {Promise<any>}
 */
export async function deciderDoc(at, an, cle, decision, { motif } = /** @type {{ motif?: string }} */ ({})) {
  an = anValide(an);
  if (!an) return { erreur: 'année illisible' };
  if (!L.decisionValide(cle, decision)) return { erreur: 'décision illisible' };
  const ans = anneesTouchees(cle, decision, an);
  let { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an, ans }, motif }); // SEC1 ; V6
  const chemin = L.decisionsChemin(an);
  return enFile(`decisions|${chemin}`, async () => {
    const decisions = await lireJsonStrict(at, chemin);
    const valeur = decision === 'depose' || decision === 'suivre' ? `${decision}|${L.aujourdhuiParis()}` : decision;
    const avant = decisions[cle];
    const ans2 = anneesTouchees(cle, decision, an, avant);
    if (ans2.length > ans.length) verrou = await verrouPeriode({ decl: 'lmnp', an, ans: ans2, motif }); // retirer un « ignore » touche aussi les années voisines
    decisions[cle] = valeur;
    // 05/12 (COL4) : la réponse sur un fichier est retenue pour son fournisseur (fiche lue) ; fiche absente ou base en panne = rien appris
    if (cle.startsWith('fic|')) {
      const { fiches } = await fichesPour([cle.slice(4)]).catch(() => ({ fiches: null }));
      const regle = regleDepuisDecision(cle, decision, fiches && fiches.get(cle.slice(4)));
      if (regle) decisions[regle.cle] = regle.valeur;
    }
    const { version } = await avecVersion({ verrou, cle, avant, apres: valeur }, () => ecrireJson(at, chemin, decisions));
    L.oublierEtat();
    return version ? { ok: true, version } : { ok: true };
  });
}

/** Une dépense oubliée ajoutée à l'onglet Charges du registre (ligne suivante ; jamais deux fois la même). @returns {Promise<any>} */
export async function ajouterChargeLMNP(at, an, l) {
  const v = /** @type {{ erreur?: string, valeurs: any[] }} */ (L.ligneChargeValide(l)); // valeurs présent dès qu'il n'y a pas d'erreur
  if (v.erreur) return v;
  const anR = Number(an) || Number(String(l.date).slice(0, 4));
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an: anR }, motif: l.motif }); // SEC1 ; V6
  if (verrou && verrou.verrouillee && !/^\d{4}-\d\d-\d\d$/.test(String(v.valeurs[0]))) {
    return { erreur: 'Année validée : la date doit avoir le jour (AAAA-MM-JJ).' }; // un mois seul ne se compare pas sûrement
  }
  const chemin = L.registreChemin(anR), ws = onglet(chemin, 'Charges');
  return enFile(`registre|${chemin}|Charges`, async () => { // deux ajouts en même temps n'écrivent plus sur la même ligne
    const used = await lignesOnglet(at, ws);
    if (!used) return { erreur: 'Registre introuvable : ' + chemin };
    if (ligneDeCharge(used.values, v.valeurs)) return { erreur: 'Cette ligne existe déjà dans le registre.' };
    const derniere = Number((/(\d+)$/.exec(String(String(used.address || '').split(':').pop())) || [])[1]) || (used.values || []).length;
    const n = derniere + 1;
    const cle = `charge|${v.valeurs[0]}|${v.valeurs[1]}|${v.valeurs[4]}`;
    const { version } = await avecVersion({ verrou, cle, avant: null, apres: v.valeurs }, () => ecrirePlage(at, ws, `A${n}:J${n}`, [v.valeurs]));
    L.oublierChiffres();
    L.oublierEtat(); // les commissions classent les entrées de l'état LMNP
    return { ok: true, registre: chemin, ligne: n, valeurs: v.valeurs, ...(version ? { version } : {}) };
  });
}
/** Même date : Excel peut rendre un numéro de série (45809 = 2025-06-01) ; les deux sont lues par dateRegistre. Une date
 * sans jour (« 2025-06 ») ou sans mois se compare au mois ou à l'année. */
function memeDate(a, b) {
  const x = isoRegistre(dateRegistre(a)), y = isoRegistre(dateRegistre(b));
  if (!x || !y) return String(a) === String(b);
  const n = Math.min(x.length, y.length);
  return x.slice(0, n) === y.slice(0, n);
}
const memeTexte = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/** Ligne du registre qui a la même date, le même bien et le même objet. */
function ligneDeCharge(/** @type {any[]} */ lignes, /** @type {any[]} */ [date, bien, , , objet]) {
  return (lignes || []).find((r) => memeDate(r[0], date) && r[1] === bien && memeTexte(r[4], objet)) || null;
}

/**
 * 03/12 : UNE ligne de l'onglet Reports (déficits ou amortissements reportés) quand Fideliance renvoie sa liasse. Seules les
 * colonnes Montant et Remarque de la ligne trouvée par sa Nature sont écrites. 06/12 (V6) : dans la file du registre, pour
 * que « avant » soit la vraie valeur au moment de l'écriture.
 * @returns {Promise<any>}
 */
export async function majReportLMNP(at, an, nature, montant, remarque, { motif = '' } = {}) {
  const hf = refuserHorsFormat({ montant }, { montant: 'montant' }); // V8 : hors format = refusé, jamais corrigé en silence
  if ('erreur' in hf) return { erreur: hf.erreur };
  const m = montantEnNombre(montant);
  if (!isFinite(m) || m < 0) return { erreur: 'Montant illisible.' };
  if (!String(nature || '').trim() || !String(remarque || '').trim()) return { erreur: 'Nature et remarque (source du chiffre) obligatoires.' };
  const anR = Number(an) || Number(L.aujourdhuiParis().slice(0, 4));
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an: anR }, motif }); // SEC1 ; V6
  const chemin = L.registreChemin(anR), ws = onglet(chemin, 'Reports');
  const cle = String(nature).trim().toLowerCase();
  return enFile(`registre|${chemin}|Reports`, async () => {
    const used = await lignesOnglet(at, ws);
    if (!used) return { erreur: 'Registre introuvable : ' + chemin };
    const idx = (used.values || []).findIndex((r, i) => i > 0 && String(r[0]).trim().toLowerCase() === cle);
    if (idx < 0) return { erreur: 'Ligne introuvable dans Reports : ' + nature };
    const n = idx + 1;
    const avant = { montant: used.values[idx][1], remarque: used.values[idx][2] };
    const apres = { montant: m, remarque: String(remarque) };
    const { version } = await avecVersion({ verrou, cle: `report|${cle}`, avant, apres }, () => ecrirePlage(at, ws, `B${n}:C${n}`, [[m, String(remarque)]]));
    L.oublierChiffres();
    return { ok: true, registre: chemin, ligne: n, avant, apres, ...(version ? { version } : {}) };
  });
}

/**
 * V6 (nuit) : valeur réelle d'une version du registre LMNP, relue dans la cellule (réconciliation, api/_porte.js).
 * charge|date|bien|objet : la ligne relue (date lue par dateRegistre, montants en nombres), comparée telle quelle à « après »
 * (un montant changé dans Excel = divergente) ; report|nature : { montant, remarque } de la ligne.
 * undefined = absente. @param {any} at @param {{ cle: string, ecritDans: number, apres: any }} v
 */
export async function valeurRegistre(at, v) {
  const chemin = L.registreChemin(v.ecritDans);
  if (v.cle.startsWith('report|')) {
    const used = await lignesOnglet(at, onglet(chemin, 'Reports'));
    const r = ((used && used.values) || []).find((x, i) => i > 0 && String(x[0]).trim().toLowerCase() === v.cle.slice(7));
    return r ? { montant: Number(r[1]), remarque: String(r[2] ?? '') } : undefined;
  }
  // D226 : recette ajoutée et ligne corrigée relues dans leur onglet
  if (v.cle.startsWith('recette|') || v.cle.startsWith('corr|')) {
    const [, o0, d, b, ...ob] = v.cle.split('|'), recette = v.cle.startsWith('recette|'), nom = recette ? 'Recettes' : o0;
    const date = recette ? o0 : d, bien = recette ? d : b, objet = (recette ? [b, ...ob] : ob).join('|');
    const used = await lignesOnglet(at, onglet(chemin, nom));
    const t = lignesTrouvees(used && used.values, nom, { date, bien, objet: recette ? objet : (v.apres && v.apres.objet) || objet });
    if (t.length !== 1) return undefined;
    const r = t[0].r;
    if (recette) return [memeDate(r[0], v.apres[0]) ? v.apres[0] : isoRegistre(dateRegistre(r[0])) || String(r[0] ?? ''), r[1], String(r[2] ?? ''), String(r[3] ?? ''), Number(r[4]), String(r[5] ?? ''), String(r[6] ?? '')];
    const k = nom === 'Charges' ? { objet: 4, montant: 5, deductible: 6 } : { objet: 3, montant: 4 };
    return Object.fromEntries(Object.keys(v.apres || {}).map((x) => [x, x === 'objet' ? String(r[k[x]] ?? '') : Number(r[k[x]])]));
  }
  const used = await lignesOnglet(at, onglet(chemin, 'Charges'));
  const r = ligneDeCharge(used && used.values, v.apres);
  return r ? ligneRelue(r, v.apres) : undefined;
}
/** Ligne Charges relue sous la forme écrite (ligneChargeValide) : date au format écrit si c'est la même, textes, nombres. */
function ligneRelue(r, apres) {
  const texte = (x) => String(x ?? '');
  const date = memeDate(r[0], apres[0]) ? apres[0] : isoRegistre(dateRegistre(r[0])) || texte(r[0]);
  return [date, r[1], texte(r[2]), texte(r[3]), texte(r[4]), Number(r[5]), Number(r[6]), texte(r[7]), texte(r[8]), texte(r[9])];
}

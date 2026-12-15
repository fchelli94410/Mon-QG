// D225 (coordinateur pour Franck, 15/12/2026 13 h : « un outil ou une route pour écrire dans Recettes et corriger une ligne ») :
// deux écritures du registre LMNP de l'année, par la même porte que ajouterChargeLMNP (api/_lmnp_decisions.js) :
// - ajouterRecetteLMNP : UNE recette oubliée ajoutée à l'onglet Recettes (Date, Bien, Source, Objet, Montant, Compté, Remarque),
//   ligne suivante, jamais deux fois la même (date, bien, objet) ; la remarque (source lue) est obligatoire ;
// - corrigerLigneLMNP : UNE ligne trouvée par date + bien + objet (une seule, sinon refus) ; seuls le montant (et le déductible
//   des Charges) et l'objet changent ; l'ancienne valeur et la raison sont écrites dans la Remarque (trace), et dans la version
//   (api/_porte.js avecVersion). Rien d'autre n'est jamais touché ; aucune ligne effacée.
// Porte d'écriture (SEC1 : sauvegarde < 26 h ; année validée = motif et nouvelle version, V6) ; file d'attente par onglet (enFile).
// Tests : tests/registre-lignes.test.js (validations, pur).
import { porteEcriture, avecVersion, enFile } from './_porte.js';
import { cheminApi } from './_jsonsur.js';
import { dateRegistre, isoRegistre } from './_lmnp_calculs.js';
import { refuserHorsFormat, montantEnNombre } from './_formats.js';
import * as L from './_lmnp.js';

const G = 'https://graph.microsoft.com/v1.0';
const ws = (chemin, nom) => `${G}${cheminApi(chemin)}:/workbook/worksheets('${nom}')`;
const biens = () => L.ORDRE_BIENS; // même liste que ajouter_charge_lmnp (D72)
// colonnes (lettre) de chaque onglet : objet, montant, déductible (Charges seulement), remarque
const COL = { Charges: { date: 0, bien: 1, objet: 4, montant: 5, deductible: 6, remarque: 9, de: 4, a: 9, lettres: ['E', 'J'] },
  Recettes: { date: 0, bien: 1, objet: 3, montant: 4, remarque: 6, de: 3, a: 6, lettres: ['D', 'G'] } }; // de..a : bloc écrit en UN envoi (relecture D226)

const dateOk = (d) => /^20\d\d-\d\d(-\d\d)?$/.test(String(d || '')) && !(dateRegistre(String(d)) || { vide: true }).vide;
const memeDate = (a, b) => { const x = isoRegistre(dateRegistre(a)), y = isoRegistre(dateRegistre(b)); if (!x || !y) return String(a) === String(b); const n = Math.min(x.length, y.length); return x.slice(0, n) === y.slice(0, n); };
const memeTexte = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/** Recette valide → valeurs à écrire (A:G), ou { erreur } (pur). */
export function ligneRecetteValide(l, listeBiens = biens()) {
  if (!listeBiens.includes(String(l.bien || ''))) return { erreur: 'Bien inconnu : ' + listeBiens.join(', ') };
  if (!dateOk(l.date)) return { erreur: 'Date AAAA-MM ou AAAA-MM-JJ.' };
  const hf = refuserHorsFormat(l, { montant: 'montant', ...(String(l.date).length === 10 ? { date: 'date' } : {}) });
  if ('erreur' in hf) return { erreur: hf.erreur };
  const m = montantEnNombre(l.montant);
  if (!isFinite(m)) return { erreur: 'Montant illisible.' };
  if (!String(l.source || '').trim() || !String(l.objet || '').trim()) return { erreur: 'Source et objet obligatoires.' };
  if (String(l.remarque || '').trim().length < 10) return { erreur: 'Remarque obligatoire : la pièce lue (relevé du gérant, virement…).' };
  const compte = String(l.compte ?? ''); // relecture D226 : jamais « Oui » supposé
  if (!/^(Oui|Non)$/.test(compte)) return { erreur: 'Compté : Oui ou Non (obligatoire).' };
  return { valeurs: [String(l.date), String(l.bien), String(l.source), String(l.objet), m, compte, String(l.remarque)] };
}

/** Correction valide (pur) : onglet, ligne cherchée, ce qui change, raison. */
export function correctionValide(c, listeBiens = biens()) {
  if (!COL[c.onglet]) return { erreur: 'Onglet : Charges ou Recettes.' };
  if (!listeBiens.includes(String(c.bien || ''))) return { erreur: 'Bien inconnu : ' + listeBiens.join(', ') };
  if (!dateOk(c.date)) return { erreur: 'Date de la ligne : AAAA-MM ou AAAA-MM-JJ, comme au registre.' };
  if (!String(c.objet || '').trim()) return { erreur: 'Objet actuel de la ligne obligatoire (pour la trouver).' };
  const ch = /** @type {Record<string, any>} */ ({});
  for (const k of ['montant', 'deductible']) if (c[k] != null && c[k] !== '') {
    if (k === 'deductible' && c.onglet !== 'Charges') return { erreur: 'Déductible : onglet Charges seulement.' };
    const hf = refuserHorsFormat(c, { [k]: 'montant' }); if ('erreur' in hf) return { erreur: hf.erreur };
    ch[k] = montantEnNombre(c[k]); if (!isFinite(ch[k])) return { erreur: 'Montant illisible.' };
  }
  if (String(c.nouvel_objet || '').trim()) ch.objet = String(c.nouvel_objet).trim();
  if (!Object.keys(ch).length) return { erreur: 'Rien à changer : montant, deductible ou nouvel_objet.' };
  if (ch.montant != null && c.onglet === 'Charges' && ch.deductible == null) return { erreur: 'Charges : donner aussi le déductible (part déductible du nouveau montant).' };
  if (ch.deductible != null && Math.abs(ch.deductible) > Math.abs(ch.montant ?? Infinity) + 0.01) return { erreur: 'Déductible ≤ montant.' };
  if (String(c.raison || '').trim().length < 10) return { erreur: 'Raison obligatoire : la pièce qui prouve la correction.' };
  if (ch.deductible != null && ch.montant == null) return { erreur: 'Déductible : donner aussi le montant (le déductible ne dépasse jamais le montant).' }; // relecture D226
  return { onglet: c.onglet, cherche: { date: String(c.date), bien: String(c.bien), objet: String(c.objet) }, ch, raison: String(c.raison).trim() };
}

/** Lignes du registre qui ont cette date, ce bien et cet objet (pur). */
export function lignesTrouvees(values, onglet, { date, bien, objet }) {
  const k = COL[onglet];
  return (values || []).map((r, i) => ({ r, i })).filter(({ r, i }) => i > 0 && memeDate(r[k.date], date) && r[k.bien] === bien && memeTexte(r[k.objet], objet));
}

/** N° de la 1re ligne de la plage lue (« Recettes!A1:G120 » → 1) (pur). */
export const premiereLigne = (adresse) => Number((/!?[A-Z]+(\d+)/.exec(String(adresse || '').split('!').pop() || '') || [])[1]) || 1;
async function lignes(at, url) {
  const u = await fetch(`${url}/usedRange(valuesOnly=true)?$select=address,values`, { headers: { Authorization: 'Bearer ' + at } });
  if (u.status === 404) return null;
  if (!u.ok) throw new Error('OneDrive a répondu ' + u.status);
  return u.json();
}
async function ecrire(at, url, adresse, valeurs) {
  const r = await fetch(`${url}/range(address='${adresse}')`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ values: valeurs }) });
  if (!r.ok) throw new Error('Écriture du registre refusée (' + r.status + ')');
}

/** Une recette oubliée ajoutée à l'onglet Recettes (ligne suivante ; jamais deux fois la même). @returns {Promise<any>} */
export async function ajouterRecetteLMNP(at, an, l) {
  const v = /** @type {any} */ (ligneRecetteValide(l));
  if (v.erreur) return v;
  const anR = Number(an) || Number(String(l.date).slice(0, 4));
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an: anR }, motif: l.motif });
  if (verrou && verrou.verrouillee && !/^\d{4}-\d\d-\d\d$/.test(String(v.valeurs[0]))) return { erreur: 'Année validée : la date doit avoir le jour (AAAA-MM-JJ).' };
  const chemin = L.registreChemin(anR), url = ws(chemin, 'Recettes');
  return enFile(`registre|${chemin}|Recettes`, async () => {
    const used = await lignes(at, url);
    if (!used) return { erreur: 'Registre introuvable : ' + chemin };
    if (lignesTrouvees(used.values, 'Recettes', { date: v.valeurs[0], bien: v.valeurs[1], objet: v.valeurs[3] }).length) return { erreur: 'Cette ligne existe déjà dans le registre.' };
    const n = (Number((/(\d+)$/.exec(String(String(used.address || '').split(':').pop())) || [])[1]) || (used.values || []).length) + 1;
    const { version } = await avecVersion({ verrou, cle: `recette|${v.valeurs[0]}|${v.valeurs[1]}|${v.valeurs[3]}`, avant: null, apres: v.valeurs }, () => ecrire(at, url, `A${n}:G${n}`, [v.valeurs]));
    L.oublierChiffres(); L.oublierEtat();
    return { ok: true, registre: chemin, ligne: n, valeurs: v.valeurs, ...(version ? { version } : {}) };
  });
}

/** Une ligne corrigée (montant, déductible, objet), l'ancienne valeur et la raison gardées dans la Remarque. @returns {Promise<any>} */
export async function corrigerLigneLMNP(at, an, c, { jour = L.aujourdhuiParis() } = {}) {
  const v = /** @type {any} */ (correctionValide(c));
  if (v.erreur) return v;
  const anR = Number(an) || Number(String(c.date).slice(0, 4));
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an: anR }, motif: c.motif });
  if (verrou && verrou.verrouillee && !/^\d{4}-\d\d-\d\d$/.test(v.cherche.date)) return { erreur: 'Année validée : la date doit avoir le jour (AAAA-MM-JJ).' };
  const chemin = L.registreChemin(anR), url = ws(chemin, v.onglet), k = COL[v.onglet];
  return enFile(`registre|${chemin}|${v.onglet}`, async () => {
    const used = await lignes(at, url);
    if (!used) return { erreur: 'Registre introuvable : ' + chemin };
    const t = lignesTrouvees(used.values, v.onglet, v.cherche);
    if (t.length !== 1) return { erreur: t.length ? `${t.length} lignes ont cette date, ce bien et cet objet : rien changé` : 'Ligne introuvable (date, bien et objet exacts du registre).' };
    const { r, i } = t[0], n = premiereLigne(used.address) + i;
    const avant = Object.fromEntries(Object.keys(v.ch).map((x) => [x, r[k[x]]]));
    const trace = `corrigé le ${jour.split('-').reverse().join('/')} : ${Object.keys(v.ch).map((x) => `${x} ${avant[x]} → ${v.ch[x]}`).join(', ')} (${v.raison})`;
    const remarque = [String(r[k.remarque] ?? '').trim(), trace].filter(Boolean).join(' ; ');
    const { version } = await avecVersion({ verrou, cle: `corr|${v.onglet}|${v.cherche.date}|${v.cherche.bien}|${v.cherche.objet}`, avant, apres: v.ch }, async () => {
      const bloc = r.slice(k.de, k.a + 1).map((x) => x ?? '');
      for (const x of Object.keys(v.ch)) bloc[k[x] - k.de] = v.ch[x];
      bloc[k.remarque - k.de] = remarque;
      await ecrire(at, url, `${k.lettres[0]}${n}:${k.lettres[1]}${n}`, [bloc]); // un seul envoi : montant et trace ensemble
    });
    L.oublierChiffres(); L.oublierEtat();
    return { ok: true, registre: chemin, onglet: v.onglet, ligne: n, avant, apres: v.ch, remarque, ...(version ? { version } : {}) };
  });
}

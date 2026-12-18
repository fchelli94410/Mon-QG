// Verrou des écritures, option B « instantané signé » (05/12/2026, étape 6 ; S2, RS12, CP27 ; spécifications techniques § 3,
// décision D20). Aucune table nouvelle, aucun changement de structure Supabase.
//  - Clôture d'un exercice (quand Franck signe la feuille de la société) : instantané des comptes de l'exercice (comptes et
//    soldes au centime, cases de la liasse) écrit dans OneDrive SANS écraser (nom pris = refus), empreinte SHA-256 gardée
//    dans qg_etat `cloture:<societe>:<an>`.
//  - Chaque nuit (bilan-nuit) : instantané recalculé et comparé ; un centime de différence = alerte bloquante
//    « exercice clos modifié », avec les comptes en cause. Une correction après clôture = écriture inverse sur l'exercice suivant.
import { createHash } from 'node:crypto';
import { porteEcriture, refuserEcritureCompta } from './_porte.js';
import { valeurEtat } from './_etat.js';
import { IDS_SOCIETES, chiffresSociete } from './_config.js';

export const SOCIETES_CLOTURE = IDS_SOCIETES; // 07/12 (T13) : config/gestion.json

/** Instantané d'un exercice : comptes (soldes en centimes) et cases de la liasse, triés ; null si l'exercice n'est pas arrêté. */
export async function instantane(op, an) {
  const cfg = /** @type {any} */ (chiffresSociete(op));
  const annee = cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an)];
  if (!annee || !annee.balance) return null;
  const { balanceVersComptes, liasseIS } = await import('./_liasse_is.js');
  const fec = balanceVersComptes(annee.balance);
  const l = liasseIS(fec, { fiscal: annee.fiscal, societe: cfg.societe });
  const comptes = Object.entries(fec.comptes).map(([num, x]) => { const c = /** @type {any} */ (x); return [num, `${c.debit - c.credit}|${c.ouverture.debit - c.ouverture.credit}`]; }).sort((a, b) => a[0].localeCompare(b[0])); // solde fin | ouverture, en centimes
  const cases = ['a', 'b'].flatMap((k) => Object.entries((/** @type {any} */ (l))[k].cases).map(([c, v]) => [`${k}.${c}`, v])).sort((a, b) => a[0].localeCompare(b[0]));
  const contenu = { societe: op, an, comptes, cases };
  const texte = JSON.stringify(contenu);
  return { contenu, texte, empreinte: createHash('sha256').update(texte).digest('hex') };
}

/** Comptes et cases qui diffèrent entre deux instantanés (comparaison ligne à ligne). */
export function differences(avant, apres) {
  const out = [];
  for (const k of ['comptes', 'cases']) {
    const a = new Map(avant[k]), b = new Map(apres[k]);
    for (const c of new Set([...a.keys(), ...b.keys()])) if (a.get(c) !== b.get(c)) out.push(`${k === 'comptes' ? 'compte' : 'case'} ${c} : ${a.get(c) ?? 'absent'} → ${b.get(c) ?? 'absent'}`);
  }
  return out;
}

/**
 * Clôture : refus si l'exercice est déjà clos (jamais d'écrasement), ou si la sauvegarde n'est pas récente.
 * @param {{ op: string, an: number, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, deposer?: (chemin: string, texte: string) => Promise<any>, maintenant?: string, env?: any }} o
 */
export async function cloturer({ op, an, lire, ecrire, deposer, maintenant = new Date().toISOString(), env }) {
  refuserEcritureCompta(env); // 18/12 : étape 0 du plan de reconstruction (clôture = écriture compta)
  if (!SOCIETES_CLOTURE.includes(op)) throw Object.assign(new Error(`société inconnue : ${op}`), { status: 400 });
  const s = lire && ecrire ? null : await import('./_souvenirs.js');
  const lit = /** @type {(k: string) => Promise<any>} */ (lire || s?.etatLire), ecrit = /** @type {(k: string, v: any) => Promise<any>} */ (ecrire || s?.etatEcrire);
  await porteEcriture(lire ? { lire: () => lire('sauvegarde') } : {});
  // etatLire rend {} pour un exercice pas clos : valeurEtat le ramène à null (api/_etat.js)
  if (valeurEtat(await lit(`cloture:${op}:${an}`).catch(() => null))) throw Object.assign(new Error(`exercice ${an} de ${op} déjà clos : rien n’est réécrit`), { status: 409 });
  const i = await instantane(op, an);
  if (!i) throw Object.assign(new Error(`exercice ${an} de ${op} pas encore arrêté (pas de balance de clôture)`), { status: 409 });
  const chemin = `${(/** @type {any} */ (chiffresSociete(op))).dossierBilans}/${an}/cloture-${an}.json`;
  if (deposer) await deposer(chemin, JSON.stringify(i.contenu, null, 1));
  const v = { empreinte: i.empreinte, date: maintenant, nbComptes: i.contenu.comptes.length, fichier: chemin, contenu: i.contenu };
  await ecrit(`cloture:${op}:${an}`, v);
  return { ok: true, societe: op, an, empreinte: i.empreinte, fichier: chemin };
}

/** Bilan de nuit : chaque exercice clos recalculé ; différence = alerte bloquante. */
export async function verifierClotures({ lire, annees = [new Date().getFullYear() - 2, new Date().getFullYear() - 1] } = /** @type {any} */ ({})) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const alertes = [];
  for (const op of SOCIETES_CLOTURE) for (const an of annees) {
    const c = valeurEtat(await lit(`cloture:${op}:${an}`).catch(() => null)); // etatLire rend {} pour un exercice pas clos (api/_etat.js)
    if (!c) continue;
    const i = await instantane(op, an);
    if (!i) { alertes.push({ decl: `${op} ${an}`, message: 'exercice clos : balance de clôture disparue de la configuration', bloquant: true }); continue; }
    if (i.empreinte !== c.empreinte) alertes.push({ decl: `${op} ${an}`, message: `exercice clos modifié : ${differences(c.contenu, i.contenu).slice(0, 5).join(' ; ')}`, bloquant: true });
  }
  return alertes;
}

/** Dépôt OneDrive sans écraser (conflictBehavior=fail : un nom déjà pris est refusé). */
export async function deposerSansEcraser(at, chemin, texte) {
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/content?@microsoft.graph.conflictBehavior=fail`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: texte });
  if (r.status === 409) throw Object.assign(new Error(`${chemin} existe déjà : rien n’est réécrit`), { status: 409 });
  if (!r.ok) throw new Error(`OneDrive a refusé l’instantané (${r.status})`);
  return true;
}

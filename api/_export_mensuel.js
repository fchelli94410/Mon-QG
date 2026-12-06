// Export mensuel dans OneDrive (06/12/2026, exigence CON2 ; docs/MATRICE-EXIGENCES.md). Le robot de nuit
// (.github/workflows/pieces.yml, op=export-mensuel) dépose une fois par mois les CSV (exportComplet de api/_conservation.js,
// relus) et le PDF (api/_export_pdf.js, structure relue) dans OneDrive « Exports Mon QG/AAAA-MM », avec l'écriture OneDrive déjà
// présente (deposerSansEcraser de api/_cloture.js : un fichier déjà déposé ce mois-ci n'est jamais réécrit). Mois noté fait
// (qg_etat « export-mensuel:AAAA-MM ») seulement si tout est déposé et relu ; sinon refait la nuit suivante. Ce qui n'a pas pu
// être lu (FEC absent, décisions illisibles) est dit dans le PDF et le LISEZ-MOI (manques), jamais remplacé par une valeur.

import { exportComplet, fusionRegistres, PREFIXE } from './_conservation.js';
import { exportPDF, verifierPDF } from './_export_pdf.js';
import { valeurEtat } from './_etat.js';

export const DOSSIER = 'Exports Mon QG';
const moisParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d).slice(0, 7);

/** Données réelles de l'export : fiches et empreintes (base), décisions et FEC (OneDrive). Ce qui manque est dit (manques). @param {any} at @param {number} an */
export async function donneesReelles(at, an) {
  const S = await import('./_souvenirs.js');
  const manques = [], fiches = [];
  for (let p = 0; p < 50; p++) {
    const l = (await S.lireMemoire(`qg_pieces?select=*&order=id&limit=1000&offset=${p * 1000}`)) || [];
    fiches.push(...l);
    if (l.length < 1000) break;
  }
  const registre = fusionRegistres(((await S.lireMemoire(`qg_etat?select=valeur&cle=like.${encodeURIComponent(PREFIXE + '*')}`)) || []).map((/** @type {any} */ l) => l.valeur));
  const [G, L, C] = await Promise.all([import('./_gestion.js'), import('./_lmnp.js'), import('./_compta.js')]);
  const chemins = [...Object.entries(G.SOCIETES).flatMap(([id, s]) => [an - 1, an].map((a) => ({ source: `gestion-${id}-${a}`, chemin: /** @type {any} */ (s).decisions(a) }))),
    ...[an - 1, an].map((a) => ({ source: `lmnp-${a}`, chemin: L.decisionsChemin(a) }))];
  const decisions = [];
  for (const c of chemins) {
    const r = await G.lireDecisions(at, c.chemin);
    if (r.erreur) manques.push(`décisions ${c.source} non lues (${r.erreur})`); else if (Object.keys(r.decisions).length) decisions.push({ source: c.source, decisions: r.decisions });
  }
  const fec = [];
  for (const [societe, entite] of [['lmnp', 'LMNP'], ['fci', 'FCI'], ['chelsy', 'Chelsy']]) {
    const f = /** @type {any} */ (await C.fecAnnee(at, an - 1, { entite, garderTexte: true }));
    if (f && f.texte) fec.push({ societe, an: an - 1, texte: f.texte });
    else manques.push(`FEC ${an - 1} ${societe} : ${!f ? 'absent de OneDrive' : f.rejete ? `refusé (${(f.anomalies || []).slice(0, 2).map((/** @type {any} */ a) => a.detail).join(' ; ')})` : `non lu (${f.erreur})`}`);
  }
  return { fec, fiches, registre, decisions, manques };
}

/**
 * @param {any} at
 * @param {{ donnees?: (at: any, an: number) => Promise<any>, deposer?: (at: any, chemin: string, contenu: any) => Promise<any>, etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, maintenant?: () => Date }} [deps]
 */
export async function exportMensuel(at, deps = {}) {
  const maintenant = (deps.maintenant || (() => new Date()))(), mois = moisParis(maintenant), dossier = `${DOSSIER}/${mois}`, cle = `export-mensuel:${mois}`;
  const S = deps.etatLire && deps.etatEcrire ? null : await import('./_souvenirs.js');
  const etatLire = deps.etatLire || /** @type {any} */ (S).etatLire, etatEcrire = deps.etatEcrire || /** @type {any} */ (S).etatEcrire;
  const deja = valeurEtat(await etatLire(cle));
  if (deja && deja.ok) return { ok: true, deja: true, dossier, le: deja.le };
  const le = maintenant.toISOString();
  const d = { ...(await (deps.donnees || donneesReelles)(at, Number(mois.slice(0, 4)))), le };
  const manques = d.manques || [];
  const csv = exportComplet(d);
  if (!csv.relu.ok) return { ok: false, dossier, erreurs: csv.relu.ecarts };
  const { pdf, resume } = exportPDF({ ...d, manques });
  const v = verifierPDF(pdf);
  if (!v.ok) return { ok: false, dossier, erreurs: v.ecarts.map((e) => `PDF : ${e}`) };
  const fichiers = /** @type {Record<string, any>} */ ({ ...csv.fichiers, 'export-compta.pdf': pdf });
  fichiers['LISEZ-MOI.txt'] += ['- export-compta.pdf : le même contenu à lire ou imprimer (écritures, pièces avec empreinte, décisions).', ...manques.map((m) => `Manque : ${m}`), ''].join('\r\n');
  const deposer = deps.deposer || (async (a, chemin, contenu) => (await import('./_cloture.js')).deposerSansEcraser(a, chemin, contenu));
  const erreurs = [], deposes = [];
  for (const [nom, contenu] of Object.entries(fichiers)) {
    try { await deposer(at, `${dossier}/${nom}`, contenu); deposes.push(nom); } catch (e) {
      if (e && /** @type {any} */ (e).status === 409) { deposes.push(nom); continue; } // déjà déposé ce mois-ci (nuit coupée) : gardé tel quel
      erreurs.push(`${nom} : ${(e && /** @type {any} */ (e).message) || e}`);
    }
  }
  if (erreurs.length) return { ok: false, dossier, erreurs, fichiers: deposes };
  await etatEcrire(cle, { ok: true, le, fichiers: deposes, resume, manques });
  return { ok: true, dossier, fichiers: deposes, resume, manques };
}

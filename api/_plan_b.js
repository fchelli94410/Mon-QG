// Plan B d'une déclaration (06/12/2026, exigence FC4 ; docs/SPECIFICATIONS-COMPTA.md FCR7 ; docs/PLAN-B-DECLARATIONS.md).
// Un seul fichier texte (Markdown) qui suffit sans Mon QG : où déposer, étapes dans l'ordre, chaque case à taper avec son montant,
// sa pièce source et ses contrôles, les totaux à retrouver sur impots.gouv, les points à vérifier et une colonne vide « relu »
// pour cocher à la main. Il se garde dans OneDrive ou s'imprime ; un comptable peut reprendre le dossier avec lui.
// Règle pure (tests/plan-b.test.js) ; la route « planb » (api/_ops_compta.js) le sert en téléchargement.
import { PLAN_B, LMNP } from './_config.js';

const fr = (n) => (n == null ? '—' : `${Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ')} €`);
const cellule = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');

/** @returns {string[]} déclarations qui ont un mode d'emploi */
export const declarationsPlanB = () => Object.keys(PLAN_B.declarations);

/**
 * @param {string} decl lmnp, fci, chelsy ou perso
 * @param {any} feuille feuille de contrôle (api/_feuille.js), ou null si elle n'a pas pu être calculée
 * @param {{ an: number, maintenant?: string }} o
 */
export function exporterPlanB(decl, feuille, { an, maintenant = new Date().toISOString() }) {
  const g = /** @type {any} */ (PLAN_B.declarations)[decl];
  if (!g) throw Object.assign(new Error(`pas de mode d'emploi pour « ${decl} »`), { status: 400 });
  const dossier = /** @type {Record<string, string>} */ (LMNP.collecteMails.dossiersCompta)[g.dossier] || g.dossier;
  const l = [`# Plan B : ${g.titre} (${an})`, '',
    `Exporté le ${maintenant.slice(0, 10)} par Mon QG. Ce fichier suffit sans Mon QG : avec lui et les pièces du dossier OneDrive, on dépose la déclaration à la main.`, ''];
  if (feuille) l.push(`Feuille de contrôle : version du ${String(feuille.version || '').slice(0, 16).replace('T', ' ')}, empreinte ${String(feuille.empreinte || '').slice(0, 12)}${feuille.signature ? `, ${feuille.signature.etat}` : ''}.`, '');
  l.push('## Où déposer', '', g.ou, '', '## Étapes', '', ...g.etapes.map((e, i) => `${i + 1}. ${e}`), '');
  l.push('## Cases à saisir, dans l’ordre de l’écran', '');
  if (!feuille) l.push('**Feuille non calculée** (registre ou OneDrive illisible). Reprendre la dernière feuille signée gardée dans le dossier de l’année, ou recalculer depuis les pièces.', '');
  else {
    l.push('| N° | Formulaire | Case | En clair | Montant | Pièce source | Contrôles | Relu sur impots.gouv |', '|---|---|---|---|---|---|---|---|');
    for (const x of feuille.lignes) {
      const ctr = (x.controles || []).map((c) => `${c.ok ? 'OK' : 'ROUGE'} ${c.nom}`).join(' ; ');
      l.push(`| ${x.n} | ${cellule(x.formulaire)} | ${cellule(x.case)} | ${cellule(x.clair)} | ${fr(x.montant)} | ${cellule((x.sources || []).map((s) => s.nom).join(' + ') || 'SANS PIÈCE')} | ${cellule(ctr)} | ☐ |`);
    }
    l.push('');
    if ((feuille.totaux || []).length) l.push('## Totaux à retrouver sur impots.gouv après la saisie', '', ...feuille.totaux.map((t) => `- ${t.nom} : ${fr(t.montant)} ☐`), '', 'Un total différent = une case mal tapée : relire les lignes ci-dessus une par une.', '');
  }
  const rouges = feuille ? (feuille.raisons || []) : [];
  l.push('## À vérifier avant de signer', '', ...(rouges.length ? rouges.map((r) => `- **${r}**`) : ['- Aucun contrôle rouge dans la feuille.']), ...g.aVerifier.map((r) => `- ${r}`), '');
  l.push('## Pièces', '', `Dossier OneDrive : « ${dossier} » (année ${an}). Après le dépôt : y ranger le PDF de la déclaration et l’accusé de réception, puis l’avis quand il arrive.`, '');
  l.push('Mode d’emploi complet : docs/PLAN-B-DECLARATIONS.md (dépôt Mon QG).', '');
  return l.join('\n');
}

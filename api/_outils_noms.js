// DOS5 (G48) : on dit « dossier » partout, jamais « projet » ni « sujet ». Les outils du connecteur Claude sont renommés ici,
// à l'endroit où mcp.js les rassemble (filet : _outils_journee.js est déjà corrigé à la source, mes_dossiers et dans_dossier) :
//   - l'outil « mes_projets » devient « mes_dossiers » (titre « Mes dossiers », réponse « dossiers » au lieu de « projets ») ;
//   - le champ « projet » (dossier parent, dans ajouter_tache et ajouter_relance) devient « dans_dossier », en entrée comme en
//     réponse (« dossier » est déjà pris dans ajouter_relance : c'est ce qu'on attend).
// Les anciens appels marchent encore (spec technique § 6 : alias gardé 30 jours) : l'outil « mes_projets » et le champ « projet »
// restent acceptés en entrée jusqu'au FIN_ALIAS ; rien ne change dans les données en base ni dans Notion.

import { finAliasOutils } from './_reglages_ecran.js';

export const FIN_ALIAS = finAliasOutils(); // config/organisation.json › ecran.finAliasOutils : 30 jours après la mise en ligne (DECISIONS-AGENDA C18)
export const ANCIENS_NOMS = { mes_projets: 'mes_dossiers' };
export const CHAMP = 'dans_dossier';
const MOT = /\bprojet(s?)\b/gi;
const dossierDit = (s) => String(s || '').replace(MOT, (m, s1) => (m[0] === 'P' ? 'Dossier' : 'dossier') + s1);

// réponse : « projet » / « projet_non_trouve » → « dans_dossier » / « dans_dossier_non_trouve »
function reponse(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) || !('projet' in r || 'projet_non_trouve' in r)) return r;
  const { projet, projet_non_trouve, ...reste } = r;
  return { ...reste, ...(projet !== undefined ? { [CHAMP]: projet } : {}), ...(projet_non_trouve !== undefined ? { [CHAMP + '_non_trouve']: projet_non_trouve } : {}) };
}

function renommerChamp(t) {
  const props = (t.inputSchema && t.inputSchema.properties) || {};
  if (!('projet' in props)) return t;
  const { projet, ...autres } = props;
  const req = (t.inputSchema.required || []).map((x) => (x === 'projet' ? CHAMP : x));
  const desc = projet.description ? dossierDit(projet.description) : 'Nom (ou début du nom) du dossier dont cela fait partie.';
  const run = t.run;
  return { ...t, inputSchema: { ...t.inputSchema, properties: { ...autres, [CHAMP]: { ...projet, description: desc } }, ...(t.inputSchema.required ? { required: req } : {}) },
    // le code de l'outil lit encore « projet » : « dans_dossier » lui est passé sous ce nom ; « projet » seul (ancien appel) passe tel quel
    run: async (/** @type {any} */ args = {}) => { const { [CHAMP]: d, ...reste } = /** @type {any} */ (args || {}); return reponse(await run(d != null && reste.projet == null ? { ...reste, projet: d } : reste)); } };
}

/** Les outils, avec le mot « dossier » dans leurs noms, titres et champs. */
export function renommerOutils(outils) {
  return outils.map((t0) => {
    let t = renommerChamp(t0);
    if (ANCIENS_NOMS[t.name]) {
      const run = t.run;
      t = { ...t, name: ANCIENS_NOMS[t.name], title: dossierDit(t.title), run: async (args) => { const r = await run(args); if (r && r.projets && !r.dossiers) { const { projets, ...reste } = r; return { ...reste, dossiers: projets }; } return r; } };
    }
    if (t.title && /\bprojet/i.test(t.title)) t = { ...t, title: dossierDit(t.title) };
    // descriptions lues par Claude : « mes_projets » et « projet » y deviennent « mes_dossiers » et « dossier »
    if (t.description && /projet/i.test(t.description)) t = { ...t, description: dossierDit(t.description.replace(/\bmes_projets\b/g, 'mes_dossiers')) };
    const props = (t.inputSchema && t.inputSchema.properties) || {};
    if (Object.values(props).some((p) => p && /projet/i.test(p.description || ''))) {
      t = { ...t, inputSchema: { ...t.inputSchema, properties: Object.fromEntries(Object.entries(props).map(([k, p]) => [k, p && p.description ? { ...p, description: dossierDit(p.description) } : p])) } };
    }
    return t;
  });
}

/** Nom d'outil demandé → nom actuel (ancien nom accepté jusqu'au FIN_ALIAS). @param {string} nom @param {string} [jour] AAAA-MM-JJ */
export const nomOutil = (nom, jour = new Date().toISOString().slice(0, 10)) => (ANCIENS_NOMS[nom] && FIN_ALIAS && jour <= FIN_ALIAS ? ANCIENS_NOMS[nom] : nom);

// Production des livrables.
// Pour l'instant : un brouillon structuré, sans IA, qui ne contient que les réponses du client
// et des [À COMPLÉTER]. La rédaction par Claude (API) sera branchée ici après accord sur le coût.

import { ETAPES, etape } from './etapes.js';

const AC = '[À COMPLÉTER]';

function statut(mission, code) {
  const e = mission.etapes[code];
  if (e.valideeLe) return 'Validé';
  if (mission.etapeCourante === code) return 'En cours';
  if (e.livrable || Object.keys(e.reponses).length) return 'Commencé';
  return 'À faire';
}

function brouillonA(mission) {
  const lignes = ['| Étape | Document | Avancement |', '|---|---|---|'];
  for (const e of ETAPES) {
    for (const l of e.livrables) lignes.push(`| ${e.code}. ${e.titre} | ${l} | ${statut(mission, e.code)} |`);
  }
  return [
    `# A. S'orienter — ${mission.client} / ${mission.projet}`,
    '',
    '## Tableau des documents à produire',
    '',
    ...lignes,
    '',
    '## Schéma des étapes',
    '',
    ETAPES.filter((e) => !e.facultative).map((e) => `${e.code}. ${e.titre}`).join(' → '),
    '',
    ...ETAPES.filter((e) => e.facultative).map((e) => `En plus, si besoin : ${e.code}. ${e.titre}`),
  ].join('\n');
}

export function reponseDe(mission, questionId) {
  for (const code of Object.keys(mission.etapes)) {
    const r = mission.etapes[code].reponses[questionId];
    if (r) return r;
  }
  return null;
}

export function brouillon(mission, code) {
  if (code === 'A') return brouillonA(mission);
  const e = etape(code);
  const out = [`# ${e.code}. ${e.titre} — ${mission.client} / ${mission.projet}`, '', '_Brouillon automatique : il reprend seulement les réponses du client. Rien n’est inventé ; les parties « à compléter » sont à remplir._', ''];
  for (const [titre, sous] of Object.entries(e.sections)) {
    out.push(`## ${titre}`, '');
    if (sous.length) for (const s of sous) out.push(`- **${s}** : ${AC}`);
    else out.push(AC);
    out.push('');
  }
  out.push('## Ce que le client a dit', '');
  for (const q of e.questions) {
    const r = reponseDe(mission, q.id) || (q.reprend || []).map((id) => reponseDe(mission, id)).find(Boolean);
    const texte = !r || r.inconnue || !r.texte ? AC : r.texte;
    out.push(`- **${q.texte}**`, `  ${texte}`);
  }
  return out.join('\n');
}

export function aCompleter(texte) {
  return (texte.match(/\[À COMPLÉTER\]/g) || []).length;
}

// Un document est « vide » tant qu'aucune de ses parties n'a été remplie à la main :
// toutes les parties (avant « Ce que le client a dit ») sont encore « [À COMPLÉTER] ».
export function documentVide(code, texte) {
  if (!texte || !texte.trim()) return true;
  const e = etape(code);
  const parties = Object.values(e.sections || {}).reduce((n, sous) => n + Math.max(1, sous.length), 0);
  if (!parties) return false;
  const corps = texte.split('## Ce que le client a dit')[0];
  return aCompleter(corps) >= parties;
}

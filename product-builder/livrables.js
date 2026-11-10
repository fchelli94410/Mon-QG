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
  const lignes = ['| Étape | Livrable | Statut |', '|---|---|---|'];
  for (const e of ETAPES) {
    for (const l of e.livrables) lignes.push(`| ${e.code}. ${e.titre} | ${l} | ${statut(mission, e.code)} |`);
  }
  const noeuds = ETAPES.map((e) => `  ${e.code}["${e.code}. ${e.titre}"]`).join('\n');
  const liens = ETAPES.slice(0, -1).map((e, i) => `  ${e.code} --> ${ETAPES[i + 1].code}`).join('\n');
  return [
    `# A. S'orienter — ${mission.client} / ${mission.projet}`,
    '',
    '## Carte des livrables',
    '',
    ...lignes,
    '',
    '## Schéma global',
    '',
    '```mermaid',
    'flowchart LR',
    noeuds,
    liens,
    '```',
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
  const out = [`# ${e.code}. ${e.titre} — ${mission.client} / ${mission.projet}`, '', '_Brouillon : rédaction par Claude à brancher. Rien n’est inventé._', ''];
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

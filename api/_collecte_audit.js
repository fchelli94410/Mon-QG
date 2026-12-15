// Point 38 (V9, 14/12/2026, D184) : chaque papier attendu a un moyen de récupération écrit et testé.
// Règle pure, sans réseau, relue par tests/v9-collecte.test.js et par scripts/audit-collecte.mjs :
//  - toutes les cases de config/*.json qui portent un champ « collecte » sont passées en revue (LMNP, sociétés, perso) ;
//  - « mail » : une règle de tri écrite (mots.re) ; « robot:x » : x est un robot GitHub (.github/workflows/robot-x.yml) ou un site
//    connu ; « pc:x » (D188) : x est un site du robot du PC (pc/sites-factures.json) ; « outil » : produit par Mon QG ; « comptable » : demandé à l'expert-comptable ;
//  - « toi » (à la main) : papier unique (freq « unique ») accepté ; sinon accepté seulement si aucun site du robot du PC ne correspond à « ou » ; sinon c'est un TROU (le robot
//    sait se connecter à ce site, la case doit passer en « pc:x » une fois le téléchargement de ce papier prouvé, point 4).
// Rien n'est deviné : la correspondance site ↔ case se fait sur le nom du site écrit dans pc/sites-factures.json (sans accents,
// en mots entiers), retrouvé tel quel dans le texte « ou » de la case.

/** Texte en mots simples séparés par une espace, avec une espace devant et derrière (« francetravail.fr » → « francetravail fr »). */
const net = (s) => ` ${String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

/**
 * Le nom court d'un site : ses deux premiers mots avant « ( » ou « / » (« Crédit Agricole FCI » → « creditagricole »,
 * « Free (box) » → « free », « Orange / Sosh » → « orange »), pour que les 3 comptes d'une même banque se reconnaissent.
 */
export const nomCourt = (nom) => net(net(String(nom || '').split(/[(/]/)[0]).trim().split(' ').slice(0, 2).join(' '));

/**
 * Toutes les cases avec un champ « collecte » d'un fichier de config, avec leur chemin.
 * @param {any} o contenu JSON
 * @param {string} fichier nom du fichier (pour la clé)
 */
export function casesDe(o, fichier) {
  const out = [];
  const tour = (v, chemin) => {
    if (Array.isArray(v)) v.forEach((x, i) => tour(x, `${chemin}[${x && x.id ? x.id : i}]`));
    else if (v && typeof v === 'object') {
      if (typeof v.collecte === 'string') out.push({ cle: `${fichier}:${chemin}`, ...v });
      for (const [k, x] of Object.entries(v)) if (k !== 'mots') tour(x, chemin ? `${chemin}.${k}` : k);
    }
  };
  tour(o, '');
  return out;
}

/**
 * @param {any[]} cases issues de casesDe
 * @param {{ sites: {id: string, nom: string}[], robotsGithub: string[], an?: number }} moyens an = année en cours (D191)
 * @returns {{ cle: string, nom: string, collecte: string, ou: string, etat: 'ok'|'trou', pourquoi: string, site?: string }[]}
 */
export function auditCollecte(cases, { sites, robotsGithub, an = new Date().getFullYear() }) {
  const ids = new Set(sites.map((s) => s.id)), gh = new Set(robotsGithub);
  const noms = sites.map((s) => ({ id: s.id, n: nomCourt(s.nom) })).filter((s) => s.n.trim().length >= 3);
  return cases.map((c) => {
    const base = { cle: c.cle, nom: String(c.nom || c.id || ''), collecte: c.collecte, ou: String(c.ou || '') };
    const m = /^robot:([a-z0-9-]+)$/.exec(c.collecte);
    const p = /^pc:([a-z0-9-]+)$/.exec(c.collecte); // D188 : robot du PC (le robot GitHub garde « robot:x », COL13)
    if (p) return ids.has(p[1]) ? { ...base, etat: 'ok', pourquoi: `robot du PC ${p[1]}` } : { ...base, etat: 'trou', pourquoi: `site « ${p[1]} » absent de pc/sites-factures.json` };
    if (m) return ids.has(m[1]) || gh.has(m[1]) ? { ...base, etat: 'ok', pourquoi: `robot ${m[1]}` } : { ...base, etat: 'trou', pourquoi: `robot « ${m[1]} » inconnu (ni pc/sites-factures.json ni .github/workflows/robot-${m[1]}.yml)` };
    if (c.collecte === 'mail') return (typeof c.mots === 'string' ? c.mots.length > 1 : c.mots && c.mots.re) ? { ...base, etat: 'ok', pourquoi: 'règle de tri des mails' } : { ...base, etat: 'trou', pourquoi: 'collecte par mail sans règle de tri (mots)' };
    if (c.collecte === 'outil') return { ...base, etat: 'ok', pourquoi: 'produit par Mon QG' };
    if (c.collecte === 'comptable') return { ...base, etat: 'ok', pourquoi: 'demandé à l’expert-comptable (brouillon de demande)' };
    if (c.collecte === 'toi') {
      const ans = Object.entries(c.parAn || {}).filter(([, v]) => v && v.absent === false).map(([a]) => Number(a));
      // D191 : case « absent » partout sauf des années déjà passées : plus rien à collecter (papiers de ces années lus à part, vue de l'année)
      if (c.absent === true && ans.length && ans.every((a) => a < an)) return { ...base, etat: 'ok', pourquoi: `case des années closes seulement (${ans.join(', ')}) : plus rien à collecter` };
      if (c.freq === 'unique') return { ...base, etat: 'ok', pourquoi: 'papier unique (acte, offre, contrat) : à la main, justifié (audit de la collecte, « À la main, justifié »)' };
      const o = net(c.ou);
      const s = noms.find((x) => o.includes(x.n) || o.includes(` ${x.n.replace(/ /g, '')} `)); // mots entiers ; « France Travail » = « francetravail.fr »
      return s ? { ...base, etat: 'trou', site: s.id, pourquoi: `à la main alors que le robot du PC sait aller sur ce site (${s.id}) : passer en pc:${s.id} une fois le téléchargement prouvé` } : { ...base, etat: 'ok', pourquoi: 'à la main : aucun site du robot pour cette source' };
    }
    return { ...base, etat: 'trou', pourquoi: `collecte « ${c.collecte} » inconnue` };
  });
}

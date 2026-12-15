// D209 (15/12/2026) : rangement des PDF de banque pris par le robot du PC (pc/banque-cragr.mjs, pc/banque-n26.mjs). Le nom du
// fichier dit de quel site il vient : c'est ce site qui décide du dossier, jamais un mot trouvé dans le texte (à l'essai, deux
// relevés N26 partaient chez Société Générale et LCL, cités dans les virements). Dossiers et noms : pc/sites-factures.json (« rangement »).

const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const p2 = (n) => String(n).padStart(2, '0');
const propre = (t) => sansAccents(String(t)).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '');

/** Place d'un PDF de banque : { site, dossier, nom, an, mensuel }, ou null (autre fichier, site sans « rangement », date absente). */
export function rangementBanque(fichier, sites) {
  const m = String(fichier).match(/^([a-z0-9]+) - (.+)\.pdf$/i), s = m && (sites || []).find((x) => x.id === m[1] && x.rangement);
  if (!s) return null;
  const r = s.rangement, place = (an, nom, mensuel) => ({ site: s.id, an, dossier: r.dossier.split('{AAAA}').join(String(an)), nom: `${nom}.pdf`, mensuel });
  // D217 : site qui n'est pas une banque (rapports Airbnb et Abritel) : l'année, et le mois s'il y est, lus dans le nom par « motif »
  if (r.motif) {
    const g = m[2].match(new RegExp(r.motif, 'u'))?.groups, mois = g?.mois ? MOIS.indexOf(sansAccents(g.mois).toLowerCase()) + 1 : 0;
    if (!g?.an || (g.mois && !mois)) return null;
    const mettre = (t) => t.split('{AAAA}').join(g.an).split('{AA}').join(g.an.slice(2)).split('{MM}').join(p2(mois));
    return { site: s.id, an: +g.an, dossier: mettre(r.dossier), nom: `${mettre(r.nom)}.pdf`, mensuel: false };
  }
  const rel = m[2].match(/^releve (\d{4})-(\d{2}) - /);
  if (rel) return place(+rel[1], `${rel[1]}-${rel[2]}-${p2(new Date(Date.UTC(+rel[1], +rel[2], 0)).getUTCDate())} - ${r.releve}`, true);
  const d = m[2].match(/^(\d{4})-(\d{2})-(\d{2}) (.+?)(?: \((\d+)\))?$/);
  if (!d) return null;
  let reste = d[4], compte = '';
  // « Relevé n°002 du 09-02-2026 - CCHQ 44552960001 M. X » : la banque écrit le type de compte, son numéro et le titulaire à la fin
  const c = reste.match(/^(.*) - ([A-Z][A-Z ]*?) (\d{11}) .+$/);
  if (c) { reste = c[1]; compte = (r.comptes || {})[c[2]] || `${c[2]} ${c[3].slice(-4)}`; }
  // date écrite par la banque dans le titre (arrêté du relevé) ; sinon le jour où elle a déposé le document
  const t = reste.match(/(\d{2})-(\d{2})-(20\d{2})/);
  const [an, mois, jour] = t ? [t[3], t[2], t[1]] : [d[1], d[2], d[3]];
  const titre = propre(reste.replace(/\(?\s*\d{2}-\d{2}-20\d{2}\s*\)?/, ' ').replace(/n[°º]\s*/i, 'n').replace(/\bdu\s*$/i, '').replace(/\bdu\s+-?\s*$/i, ''));
  return place(+an, [`${an}-${mois}-${jour}`, propre(`${r.banque} ${compte}`), titre, r.entite].filter(Boolean).join(' - '), false);
}

/** Même document ? Textes lus identiques, assez longs pour le prouver (un avis presque vide ne prouve rien). */
export function memeTexte(a, b) {
  const n = (t) => String(t || '').replace(/\s+/g, '').slice(0, 3000), x = n(a);
  return x.length >= 300 && x === n(b);
}

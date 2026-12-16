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

/**
 * D281 : papier de banque qui sert aussi à un bien loué (attestation d'assurance, intérêts du prêt) : copies en plus, décidées
 * par le texte lu. Règles « aussi » du fichier regles.json de OneDrive (numéros de contrat jamais dans le code) :
 * { site, si: [motifs], date: [motifs à groupes a, m, j], annee: motif (groupe a : année du document, {ANNEE}), dossier, nom }.
 * Date ou année pas lue = pas de copie. @returns {{ dossier: string, nom: string }[]}
 */
export function copiesAussi(regles, site, texte) {
  const t = sansAccents(String(texte || '')).replace(/\s+/g, ' ');
  return (regles || []).filter((r) => r.site === site && (r.si || []).length && r.si.every((x) => new RegExp(x, 'i').test(t))).flatMap((r) => {
    const g = (r.date || []).map((x) => new RegExp(x, 'i').exec(t)?.groups).find(Boolean), a = r.annee ? new RegExp(r.annee, 'i').exec(t)?.groups?.a : g?.a;
    const mois = g?.m ? +g.m : g?.mois ? MOIS.indexOf(g.mois.toLowerCase()) + 1 : 0;
    if (!g?.a || !g.j || mois < 1 || mois > 12 || !a) return [];
    const mettre = (x) => x.split('{ANNEE}').join(a).split('{ANNEE2}').join(a.slice(2)).split('{AAAA}').join(g.a).split('{AA}').join(g.a.slice(2)).split('{MM}').join(p2(mois)).split('{JJ}').join(p2(+g.j));
    return [{ dossier: mettre(r.dossier), nom: `${mettre(r.nom)}.pdf` }];
  });
}

/** D281 : relevé de compte mensuel repris à la banque : le nom dit le compte et le mois ; déjà là = même relevé, même si la banque l'a remis en page. */
export const releveDejaLa = (regle, deLaBanque, existe) => !!deLaBanque && (regle.si || []).includes('releve de comptes') && existe;

/** Texte brouillé (police du PDF sans correspondance, ex. Pacifica) : moins d'un caractère sur deux est une lettre ou un chiffre. */
export function texteBrouille(t) {
  const s = String(t || '').replace(/\s/g, '');
  return s.length >= 50 && (s.match(/[0-9a-zà-öø-ÿœ]/gi) || []).length / s.length < 0.5;
}

/** Même document ? Textes lus identiques, assez longs pour le prouver (un avis presque vide ne prouve rien). */
export function memeTexte(a, b) {
  const n = (t) => String(t || '').replace(/\s+/g, '').slice(0, 3000), x = n(a);
  return x.length >= 300 && x === n(b);
}

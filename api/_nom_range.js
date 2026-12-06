// Nom unique d'une pièce rangée (06/12/2026, exigence COL19, DC12 de docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md) :
//   « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » (entité = bien, FCI, Chelsy Invest ou Perso, TOUJOURS en dernier).
// Montant inconnu : omis. Utilisé par le serveur (nomDoc de _boite.js, pièces envoyées à la boîte) et par le robot du PC
// (pc/ranger.mjs, règles qui donnent « type ») pour les pièces NOUVELLES ; les fichiers déjà rangés ne sont jamais renommés.
// Les lecteurs de noms (lireNom du robot, dateDuNom de _lmnp_dates.js, montantsDuNom de _banque_societe.js, fin du nom
// = entité dans trouverAilleurs de _lmnp.js) lisent les anciens noms « AAAA-MM - Type - Entité » ET les nouveaux.
// Module pur, sans aucun import : le robot du PC le charge tel quel.

const p2 = (n) => String(n).padStart(2, '0');
// morceau de nom propre : pas de caractère interdit par OneDrive ni de « - » isolé (il couperait le nom en morceaux)
const net = (x, n = 70) => String(x == null ? '' : x).replace(/[\\/:*?"<>|#%]/g, '-').replace(/\s+-+\s+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^-+|-+$/g, '').trim().slice(0, n).trim();

// Montant (nombre en euros, ou texte « 1 234,56 € », « 12.34 », « 45,12 EUR ») → centimes entiers, ou null
export function centimesDe(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v).replace(/[\s  €]|eur(os?)?/gi, '');
  if (!/\d/.test(s)) return null;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  const n = Number(s);
  return s && isFinite(n) ? Math.round(n * 100) : null;
}
// centimes → « 1234,56 EUR » (sans séparateur de milliers : une espace se confondrait avec le découpage du nom)
export const montantEcrit = (c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${p2(Math.abs(c) % 100)} EUR`;

// Date : « AAAA-MM-JJ » (ou « AAAA-MM »), ou { an, mois, jour } → « AAAA-MM-JJ » / « AAAA-MM » ; illisible → null
export function dateEcrite(d) {
  if (d && typeof d === 'object') return d.an ? `${d.an}${d.mois ? '-' + p2(d.mois) + (d.jour ? '-' + p2(d.jour) : '') : ''}` : null;
  const m = /^(20\d\d|19\d\d)(?:-(\d\d)(?:-(\d\d))?)?/.exec(String(d || '').trim());
  return m ? m[0] : null;
}

/** @param {{ date: any, emetteur?: string, type?: string, montant?: any, centimes?: number | null, entite?: string, ext?: string }} o */
export function nomRange({ date, emetteur, type, montant, centimes, entite, ext = '' }) {
  const c = centimes != null ? centimes : centimesDe(montant);
  const morceaux = [dateEcrite(date), net(emetteur, 40), net(type, 70), c != null ? montantEcrit(c) : '', net(entite, 40)];
  return morceaux.filter(Boolean).join(' - ') + (ext || '');
}

// Lecture d'un nom rangé, ancien (« AAAA-MM - Type - Entité ») ou nouveau (« AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité »).
// entites : liste des entités connues (dernier morceau). → { date, jour?, emetteur?, type, centimes?, entite } ou null
export const MONTANT_NOM = /^(-?\d+(?:[ . ]\d{3})*),(\d{2}) ?(?:EUR|€)$/i;
export function lireNomRange(nom, entites = []) {
  const base = String(nom || '').replace(/\.[a-z0-9]{2,5}$/i, '');
  const m = /^(20\d\d|19\d\d)(?:-(\d{2}))?(?:-(\d{2}))? - (.+)$/.exec(base);
  if (!m) return null;
  const parts = m[4].split(' - ');
  const dernier = parts[parts.length - 1].toLowerCase();
  const entite = entites.find((e) => e.toLowerCase() === dernier) || '';
  let milieu = entite ? parts.slice(0, -1) : parts, centimes = null;
  const mt = milieu.length ? MONTANT_NOM.exec(milieu[milieu.length - 1].trim()) : null;
  if (mt) { const e = mt[1].replace(/[ . ]/g, ''); centimes = (e.startsWith('-') ? -1 : 1) * (Math.abs(Number(e)) * 100 + Number(mt[2])); milieu = milieu.slice(0, -1); }
  return { date: m[1] + (m[2] ? '-' + m[2] : '') + (m[3] ? '-' + m[3] : ''), ...(m[3] ? { jour: Number(m[3]) } : {}), ...(m[3] && milieu.length >= 2 ? { emetteur: milieu[0] } : {}), type: milieu.join(' - '), ...(centimes != null ? { centimes } : {}), entite };
}

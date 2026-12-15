// Cœur de Mon QG — C153 (15/12/2026) : chaque carte se comprend toute seule. Les robots écrivent des titres et des détails faits
// pour eux (« RIB à changer : X payé par Y », « N papiers à demander… ») : ici, on les redit à l'affichage avec un verbe d'action,
// de quoi il s'agit et ce qu'il y a à faire. Rien n'est inventé : tout vient du titre et du détail de la tâche. Le texte gardé en
// base ne change pas (les robots retrouvent leurs tâches par ce texte) ; un titre corrigé à la main ne correspond plus et reste tel quel.
// Le travail de Claude n'est pas une carte (horsListe, technique.js) : Claude le lit dans lire_en_premier.
import { horsListe } from './technique.js';

const propre = (s) => String(s ?? '').replace(/\s*[<(][^<>()]*@[^<>()]*[>)]/g, '').replace(/\s+/g, ' ').trim();
const point = (s) => (/[.!?…»]$/.test(s) ? s : s + '.');
const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// « RIB à changer : <marchand> payé par <moyen> » (contrôle des moyens de paiement)
function rib(t) {
  const m = /^RIB à changer : (.+) payé par (.+)$/.exec(t.titre || '');
  if (!m) return null;
  const s = (/Doit être payé par (.+?)\.(?= Dernier paiement| Mets la carte|$)/.exec(t.detail || '') || [])[1], d = /Dernier paiement le ([\d/]+) : ([\d\s.,]+€)/.exec(t.detail || '');
  if (!s) return null;
  return { titre: `Mettre la carte ${s} sur ${m[1]}`, fixe: true,
    infos: [`C’est ${s} qui doit payer « ${m[1]} », mais c’est payé par ${m[2]}.`, ...(d ? [`Dernier paiement : ${d[2].trim()} le ${d[1]}.`] : [])],
    faire: `Va sur le site de ${m[1]}, mets la carte ou le RIB de ${s}, et ${s} comme nom sur les factures. La carte partira toute seule au prochain paiement par ${s}.` };
}

// « N papiers à demander… » : seulement ceux que l'utilisateur est seul à pouvoir télécharger (site à lui) ; le reste est le travail de Claude
const TOI = / : à récupérer toi-même \((.*)\)$/;
export const papiersATelecharger = (detail) => String(detail || '').replace(/\.?\s*Dire à Claude : «[\s\S]*$/, '').split(/ ; (?=\d{4} · |… et )/).filter((x) => TOI.test(x.trim()))
  .map((x) => { const [, ou] = /** @type {string[]} */ (/** @type {any} */ (TOI.exec(x.trim()))); return { quoi: x.trim().replace(TOI, '').replace(/^\d{4} · /, ''), ou: ou === '?' ? '' : ou }; });
function papiers(t) {
  if (!/^(\d{4} : )?\d+ papiers? à /.test(t.titre || '')) return null;
  const l = papiersATelecharger(t.detail), an = (/^(\d{4}) : /.exec(t.titre || '') || [])[1];
  if (!l.length) return null;
  // détail coupé (« … et N autres ») et que des papiers à lui avant la coupure : il peut en rester à lui, on le dit (jamais un faux nombre)
  const coupe = / ; … et \d+ autres?/.test(t.detail || '') && !String(t.detail).split(/ ; (?=\d{4} · |… et )/).some((x) => !TOI.test(x.trim()) && !/^… et /.test(x));
  return { titre: coupe ? `Télécharger tes papiers de compta${an ? ' ' + an : ''}` : `Télécharger ${l.length} papier${l.length > 1 ? 's' : ''} de compta${an ? ' ' + an : ''}`, fixe: true,
    infos: [`${l.length > 1 ? 'Ces papiers manquent' : 'Ce papier manque'} dans ta compta. Toi seul peux te connecter au site :`, ...l.map((x) => `• ${x.quoi}${x.ou ? ` → ${x.ou}` : ''}`), ...(coupe ? ['Il peut en rester d’autres : la liste est refaite chaque nuit.'] : [])],
    faire: 'Connecte-toi à chaque site et télécharge le papier. Claude s’occupe des autres papiers.' };
}

// Tâche née d'un mail : « Mail de X <adresse> : « objet » · Pourquoi : … »
function mail(t) {
  const m = /^Mail de (.*?)\s*<[^>]*> : « ([\s\S]*?) »(?= · |$)/.exec(t.detail || '');
  if (!m || t.groupe || / · Mail de /.test(t.detail)) return null; // plusieurs mails sur la carte : chaque ligne telle quelle (autre)
  const qui = propre(m[1]).replace(/^\S+@\S+$/, '') || (/<[^@>]*@([^>]+)>/.exec(t.detail || '') || [])[1] || 'l’expéditeur', objet = m[2].replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').trim();
  const suite = String(t.detail).slice(m[0].length), pourquoi = (/ · Pourquoi : ([^·]+)/.exec(suite) || [])[1], limite = (/ · date limite le ([\d/]+)/.exec(suite) || [])[1];
  const ajouts = suite.split(' · ').map(propre).filter((x) => x && !/^(Pourquoi : |date limite le [\d/]+$|Prévu à \d{1,2} h( \d\d)?$)/.test(x)); // notes ajoutées ensuite : jamais perdues
  const brut = /^(Traiter le mail « |Mail pas lu par l’IA)/.test(t.titre || '');
  return { ...(brut ? { titre: `Lire le mail de ${qui} : ${objet || 'sans objet'}`.slice(0, 160) } : {}),
    infos: [...(pourquoi ? [point(maj(pourquoi.trim()))] : []), `Mail de ${qui}${objet ? ` : « ${objet} »` : ''}`, ...(limite ? [`Date limite : ${limite}.`] : []), ...ajouts.map(maj)].map(point),
    faire: brut ? 'Ouvre le mail. S’il n’y a rien à faire, coche la carte.' : null };
}

// Document déposé sur un site (api/_coeur/sites.js)
function depot(t) {
  const m = /^Récupérer le document déposé par (.+)$/.exec(t.titre || ''), o = /^Mail « ([\s\S]*?) » · lien dans le mail/.exec(t.detail || '');
  if (!m || !o) return null;
  return { titre: `Télécharger le document de ${m[1]}`, infos: [`${m[1]} a déposé un document sur son site. Son mail : « ${o[1]} ».`], faire: 'Ouvre le mail, suis le lien, connecte-toi et télécharge le document.' };
}

// Tout le reste : le détail, une idée par ligne, sans les redites ni les consignes pour Claude
function autre(t) {
  const l = [];
  for (const x of String(t.detail || '').replace(/\.?\s*Dire à Claude : «[^»]*»[^·]*/g, '').split(/ · |\n+/).map(propre)) {
    if (!x || /^Prévu à \d{1,2} h( \d\d)?$/.test(x) || l.some((y) => y === x || x.endsWith(' : ' + y))) continue;
    l.push(x);
  }
  return { infos: l.map((x) => (/^https?:\S+$/.test(x) ? x : point(maj(x)))) };
}

/** @param {any} t tâche du cœur @returns {{ titre: string, infos: string[], faire: string | null, fixe: boolean }} fixe : titre calculé, pas modifiable */
export function carteClaire(t) {
  const x = /** @type {any} */ ((t.source === 'garde' && (rib(t) || papiers(t))) || depot(t) || mail(t) || autre(t));
  return { titre: x.titre || t.titre, infos: x.infos || [], faire: x.faire || null, fixe: !!x.fixe };
}
/** Le titre tel que l'écran le montre. @param {any} t */
export const eclaircir = (t) => { const titre = carteClaire(t).titre; return titre === t.titre ? t : { ...t, titre }; };
/** Les tâches que l'utilisateur voit : sans le travail des robots ni de Claude, titres clairs. @template T @param {T} l @returns {T} */
export const cartesVisibles = (l) => /** @type {any} */ (Array.isArray(l) ? l.filter((t) => !horsListe(t)).map(eclaircir) : l);

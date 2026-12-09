// Cœur de Mon QG — DC09 (ECR27, ECR38 à ECR41 ; spec É10 « Fiche » ; spec technique § 15.1) : la fiche d'une carte des 8 jours,
// déjà remplie par Claude. Franck n'a rien à saisir : chaque rubrique est tirée des données (tâche ou attente, journal Mon QG,
// fiches des dossiers, mémoire des fichiers OneDrive), avec sa source écrite dessous ({ texte, source }) ; une rubrique sans
// information n'est pas envoyée (ECR39 : jamais un champ vide, jamais rien d'inventé). « Ton mot » (ECR40) est gardé tel quel
// dans le cœur (qg_etat « mot:<id> ») : seul l'écran l'écrit, ni Claude ni un robot ne le réécrivent.
// Lecture : GET ?op=coeur&vue=fiche8&id=… ; écriture du mot : POST { action: 'mot', id, texte }. Test : tests/fiche-claude.test.js.
import { lienMail, heureDe, prochaineRelanceParDefaut } from './regles.js';
import { ecartJours, ajouterJours } from './dates.js';
import { cleDossier } from './dossiersVue.js';

export const MOT = 'mot:';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const long = (j) => { const d = new Date(String(j).slice(0, 10) + 'T12:00:00Z'); return Number.isNaN(d.getTime()) ? '' : `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
const jjmm = (j) => (j ? `${String(j).slice(8, 10)}/${String(j).slice(5, 7)}` : '');
const ORIGINES = { oral: 'Ajoutée par toi (voix ou écrit)', ecran: 'Ajoutée dans Mon QG', mail: 'Ajoutée par le tri des mails', tri: 'Ajoutée par le tri des mails', transfert: 'Venue de Notion', claude: 'Ajoutée par Claude', robot: 'Ajoutée par un robot' };
const MOTS_VIDES = new Set('avec dans pour chez sans mais elle elles leur leurs nous vous votre notre cette faire refaire appeler envoyer relancer payer prendre demander répondre repondre mettre voir aller acheter'.split(' '));
/** Les mots qui comptent dans un titre (3 au plus, les plus longs), pour chercher les documents. */
export const motsCles = (t) => [...new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((m) => m.length >= 4 && !MOTS_VIDES.has(m)))].sort((a, b) => b.length - a.length).slice(0, 3);
/** @param {string} cle @param {string} titre @param {any} texte @param {string} source @param {any} [lien] */
const rub = (cle, titre, texte, source, lien = null) => (texte && String(texte).trim() ? { cle, titre, texte: String(texte).trim(), source, ...(lien ? { lien } : {}) } : null);

/**
 * Documents qui portent les mots du titre (au moins 2 mots, ou 1 seul mot s'il n'y en a qu'un) : jamais un document au hasard.
 * @param {string} titre @param {(q: string) => Promise<any[]>} chercher @returns {Promise<any[] | null>}
 */
export async function documentsDe(titre, chercher) {
  const mots = motsCles(titre);
  if (!mots.length || !chercher) return null;
  let minuteur = null; // 2,5 s au plus : la fiche s'ouvre toujours vite, sans cette rubrique si la mémoire tarde
  const l = await Promise.race([Promise.resolve().then(() => chercher(mots.join(' '))).catch(() => null), new Promise((ok) => { minuteur = setTimeout(() => ok(null), 2500); })]).finally(() => clearTimeout(minuteur));
  if (!Array.isArray(l)) return null;
  const net = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const besoin = Math.min(2, mots.length);
  return l.filter((x) => x && x.nom && mots.filter((m) => net(x.nom).includes(m)).length >= besoin).slice(0, 3);
}

/**
 * @param {any} c le cœur @param {string} id @param {string} auj
 * @param {{ chercher?: ((q: string) => Promise<any[]>) | null, etatDocs?: (() => Promise<any>) | null }} [deps]
 */
export async function ficheClaude(c, id, auj, { chercher = null, etatDocs = null } = {}) {
  const t = id ? await c.base.un('qg_taches', 'id', id).catch(() => null) : null;
  const r = t ? null : id ? await c.base.un('qg_relances', 'id', id).catch(() => null) : null;
  const el = t || r;
  if (!el || (t && t.statut === 'supprimee')) return { id, introuvable: true, message: 'Cette carte n’existe plus' };
  const genre = t ? 'tache' : r.genre === 'echeance' ? 'echeance' : 'relance';
  const [historique, mots, noublie, fiches, liens] = await Promise.all([
    c.base.lire('qg_historique', { element_id: id }).catch(() => []), c.base.etats(MOT + id).catch(() => ({})),
    c.base.etats('noublie:' + id).catch(() => ({})), c.base.etats('fiche:').catch(() => ({})), c.base.etats('brouillon:').catch(() => ({}))
  ]);
  const cree = (historique || []).find((h) => h.action === 'creee');
  const quandCree = (el.cree_le || (cree && cree.quand) || '').slice(0, 10);
  const rubriques = [];
  // D'où ça vient (ECR27) : le mail avec « Ouvrir le mail », sinon qui l'a ajoutée et quand
  const mail = t ? lienMail(t) : r.mail_lien || null;
  const origine = mail ? (t ? 'Un mail' : 'Ton mail envoyé') + (r && r.envoye_le ? ` du ${long(r.envoye_le)}` : '') : ORIGINES[el.source] || null;
  rubriques.push(rub('origine', 'D’où ça vient', origine, mail ? 'lien du mail gardé avec la carte' : quandCree ? `journal Mon QG, création le ${jjmm(quandCree)}` : 'journal Mon QG', mail ? { genre: 'mail', href: mail } : null));
  // Quand
  const date = t ? t.date : r.prochaine;
  const retard = date && el.statut === 'ouverte' && date < auj ? ecartJours(date, auj) : 0;
  const heure = t ? heureDe(t.detail) : null;
  const quand = !date ? (t ? 'Un jour (sans date)' : '') : `${long(date)}${heure ? ` à ${heure.replace(':', ' h ')}` : ''}${retard ? ` · ${retard} j de retard` : ''}${genre === 'echeance' ? ' · date limite' : ''}`;
  rubriques.push(rub('quand', 'Quand', quand, genre === 'tache' ? 'Mon QG, date de la tâche' : genre === 'echeance' ? 'Mon QG, date limite de l’échéance' : 'Mon QG, date de la relance'));
  // Dossier (lien vers sa fiche, ECR41)
  const fiche = el.dossier_id ? Object.values(fiches || {}).find((f) => f && f.id && cleDossier(f.id) === cleDossier(el.dossier_id)) : null;
  const nomDossier = fiche ? ((((fiche.properties || {})['Élément'] || {}).title || []).map((x) => x.plain_text ?? ((x.text && x.text.content) || '')).join('').trim()) : null;
  rubriques.push(rub('dossier', 'Dossier', nomDossier, 'fiche du dossier dans Mon QG', nomDossier ? { genre: 'dossier', id: el.dossier_id } : null));
  // Contact
  const adresse = t ? (String(t.detail || '').match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [null])[0] : null;
  rubriques.push(rub('contact', 'Contact', r ? r.contact : adresse, r ? 'attente gardée dans Mon QG' : 'texte de la tâche', r && genre === 'relance' ? { genre: 'attente', id } : null)); // ECR41 : la page de l'attente
  // Documents trouvés (D2) : la mémoire des fichiers OneDrive ; inventaire périmé dit en clair (DON2)
  const [docs, etat] = await Promise.all([(chercher ? documentsDe(el.titre || el.objet, chercher) : Promise.resolve(null)), etatDocs ? etatDocs().catch(() => null) : null]);
  if (docs && docs.length) {
    const r0 = rub('documents', 'Documents trouvés', docs.map((x) => x.nom).join('\n'), `liste des fichiers OneDrive de Mon QG${etat && etat.perime && etat.texte ? ` (${etat.texte})` : ''}`);
    if (r0) rubriques.push({ ...r0, liens: docs.map((x) => ({ genre: 'document', texte: x.nom, href: x.lien || null })) });
  }
  // Dates
  const dates = r ? [r.envoye_le ? `envoyé le ${jjmm(r.envoye_le)}` : '', r.nb_relances ? `déjà relancé ${r.nb_relances} fois` : '', quandCree ? `suivie depuis le ${jjmm(quandCree)}` : ''].filter(Boolean).join(' ; ')
    : quandCree ? `créée le ${jjmm(quandCree)}` : '';
  rubriques.push(rub('dates', 'Dates', dates, 'journal Mon QG'));
  // Déjà fait : ce que le journal a noté (commentaires, reports, relances), les 3 derniers
  const DIT = { commentaire: (h) => h.apres && h.apres.texte, deplacee: (h) => h.apres && h.apres.date ? `déplacée au ${jjmm(h.apres.date)}` : null, relancee: () => 'relance envoyée', reportee: (h) => h.apres && h.apres.prochaine ? `relance repoussée au ${jjmm(h.apres.prochaine)}` : null, rouverte: () => 'remise à faire' };
  const faits = (historique || []).filter((h) => DIT[h.action]).sort((a, b) => String(a.quand).localeCompare(String(b.quand))).map((h) => [String(h.quand || '').slice(0, 10), DIT[h.action](h)]).filter(([, x]) => x).slice(-3);
  if (faits.length) rubriques.push(rub('fait', 'Déjà fait', faits.map(([q, x]) => `${jjmm(q)} : ${x}`).join('\n'), `journal Mon QG, ${faits.map(([q]) => jjmm(q)).join(', ')}`));
  // Prochaine étape : une règle de Mon QG, jamais une invention
  const brouillon = t && Object.values(liens || {}).some((l) => l && l.tache === t.id && !l.traite && !l.abandonne);
  const prochaine = brouillon ? 'Relire la réponse prête dans Outlook, puis l’envoyer' : genre === 'relance' ? `Relancer le ${jjmm(r.prochaine || prochaineRelanceParDefaut(auj))} si rien n’arrive (brouillon préparé par Mon QG, jamais envoyé seul)`
    : genre === 'echeance' ? `Régler avant le ${jjmm(r.prochaine)} ; sinon « Continuer » redonne une tâche demain` : null;
  rubriques.push(rub('prochaine', 'Prochaine étape', prochaine, brouillon ? 'brouillon Outlook lié à la tâche' : 'règle des relances et échéances de Mon QG'));
  // N'oublie pas (ECR7) et le mot de Franck (ECR40)
  const n = t ? (noublie || {})[''] : null; // ECR7 : seulement les tâches
  rubriques.push(rub('noublie', 'N’oublie pas', n && n.texte, n && n.le ? `ta note du ${jjmm(String(n.le).slice(0, 10))}` : 'ta note'));
  const mot = (mots || {})[''];
  return {
    id: el.id, genre, titre: t ? t.titre : (genre === 'echeance' ? r.objet : `Relancer${r.contact ? ' ' + String(r.contact).replace(/\s*\(.*\)\s*/, '').trim() : ''} : ${r.objet}`),
    statut: el.statut, faite: t ? t.statut === 'faite' : r.statut !== 'ouverte', date: date || null, mail,
    due: genre === 'echeance' && !!r.prochaine && r.prochaine <= auj,
    rubriques: rubriques.filter(Boolean), mot: mot && mot.texte ? { texte: mot.texte, le: mot.le } : null,
    aujourdhui: auj, demain: ajouterJours(auj, 1)
  };
}

/** ECR40 : le mot de Franck, gardé tel quel (aucun nettoyage du texte, 2 000 caractères au plus). */
export async function noterMot(base, id, texte) {
  if (!id || typeof texte !== 'string') return { ok: false, message: 'Mot vide' };
  await base.etatEcrire(MOT + id, { texte: texte.slice(0, 2000), le: new Date().toISOString(), par: 'ecran' });
  return { ok: true, message: texte.trim() ? 'Mot gardé' : 'Mot effacé' };
}

// Cœur de Mon QG — DC09 (ECR27, ECR38 à ECR41 ; spec É10 « Fiche » ; spec technique § 15.1) : la fiche d'une carte des 8 jours,
// déjà remplie par Claude. Franck n'a rien à saisir : chaque rubrique est tirée des données (tâche ou attente, journal Mon QG,
// fiches des dossiers, mémoire des fichiers OneDrive), avec sa source écrite dessous ({ texte, source }) ; une rubrique sans
// information n'est pas envoyée (ECR39 : jamais un champ vide, jamais rien d'inventé). « Ton mot » (ECR40) est gardé tel quel
// dans le cœur (qg_etat « mot:<id> ») : seul l'écran l'écrit, ni Claude ni un robot ne le réécrivent.
// Lecture : GET ?op=coeur&vue=fiche8&id=… ; écriture du mot : POST { action: 'mot', id, texte }. Test : tests/fiche-claude.test.js.
import { carteClaire } from './carteClaire.js'; // C153
import { lienMail, heureDe, prochaineRelanceParDefaut } from './regles.js';
import { ecartJours, ajouterJours } from './dates.js';
import { cleDossier } from './dossiersVue.js';

export const MOT = 'mot:';
export const DESC = 'desc:'; // ECR43 (C105) : la description écrite ou corrigée par Franck, gardée telle quelle (qg_etat)
/** C107 (maquette) : jamais d'adresse mail dans un titre, seulement le nom (« Bruno Exemple <b@x.fr> » → « Bruno Exemple »). */
export const sansAdresse = (t) => String(t ?? '').replace(/\s*[<(][^<>()]*@[^<>()]*[>)]/g, '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').trim();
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
  const [historique, mots, noublie, fiches, liens, descs] = await Promise.all([
    c.base.lire('qg_historique', { element_id: id }).catch(() => []), c.base.etats(MOT + id).catch(() => ({})),
    c.base.etats('noublie:' + id).catch(() => ({})), c.base.etats('fiche:').catch(() => ({})), c.base.etats('brouillon:').catch(() => ({})), c.base.etats(DESC + id).catch(() => ({}))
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
  const prochaine = brouillon ? 'Relire la réponse prête dans Outlook, puis l’envoyer' : genre === 'relance' ? `Relancer le ${jjmm(r.prochaine || prochaineRelanceParDefaut(auj))} si rien n’arrive (bouton « Préparer la relance » : brouillon Outlook, jamais envoyé seul)`
    : genre === 'echeance' ? `Régler avant le ${jjmm(r.prochaine)} ; sinon « Continuer » redonne une tâche demain` : null;
  rubriques.push(rub('prochaine', 'Prochaine étape', prochaine, brouillon ? 'brouillon Outlook lié à la tâche' : 'règle des relances et échéances de Mon QG'));
  // N'oublie pas (ECR7) et le mot de Franck (ECR40)
  const n = t ? (noublie || {})[''] : null; // ECR7 : seulement les tâches
  rubriques.push(rub('noublie', 'N’oublie pas', n && n.texte, n && n.le ? `ta note du ${jjmm(String(n.le).slice(0, 10))}` : 'ta note'));
  // C153 : de quoi il s'agit et ce qu'il y a à faire, lus dans la tâche (avant : le détail n'était montré nulle part)
  const cl = t ? carteClaire(t) : null;
  if (cl) rubriques.push(rub('sujet', 'De quoi il s’agit', cl.infos.join('\n'), 'texte de la tâche'), rub('faire', 'À faire', cl.faire, 'règle de Mon QG pour ce genre de carte'));
  const mot = (mots || {})[''];
  const lesRub = rubriques.filter(Boolean);
  const sienne = (descs || {})[''];
  const claude = descriptionClaude(lesRub, genre);
  return {
    id: el.id, genre, titre: sansAdresse(t ? /** @type {any} */ (cl).titre : (genre === 'echeance' ? r.objet : `Relancer${r.contact ? ' ' + String(r.contact).replace(/\s*\(.*\)\s*/, '').trim() : ''} : ${r.objet}`)),
    statut: el.statut, faite: t ? t.statut === 'faite' : r.statut !== 'ouverte', date: date || null, mail,
    due: genre === 'echeance' && !!r.prochaine && r.prochaine <= auj,
    rubriques: lesRub, mot: mot && mot.texte ? { texte: mot.texte, le: mot.le } : null,
    // ECR43, C105 : la description (celle de Franck si elle existe, sinon celle de Claude) ; le titre d'une relance ou échéance est calculé : pas modifiable
    description: sienne && String(sienne.texte || '').trim() ? { texte: sienne.texte, par: 'moi', le: sienne.le || null, claude } : { texte: claude, par: 'claude', claude },
    titre_modifiable: genre === 'tache' && el.statut === 'ouverte' && !(cl && cl.fixe), dossier_id: el.dossier_id || null,
    mail_perdu: !mail && (el.source === 'mail' || el.source === 'tri' || genre === 'relance'), // C101 : « mail introuvable », jamais un lien mort
    activite: activiteDe(historique, el),
    aujourdhui: auj, demain: ajouterJours(auj, 1)
  };
}

/** C105 : la description écrite par Claude, en quelques phrases, à partir des rubriques déjà calculées (rien d'inventé). */
export function descriptionClaude(rubs, genre) {
  const de = (cle) => { const x = rubs.find((r) => r && r.cle === cle); return x ? x.texte : ''; };
  const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const p = [];
  // C153 : d'abord de quoi il s'agit et quoi faire ; l'origine, le contact et la création ne sont dits que s'il n'y a rien d'autre
  const dit = !!de('sujet');
  if (dit) p.push(...de('sujet').split('\n'));
  if (de('faire')) p.push(`À faire : ${de('faire')}`);
  if (genre === 'tache' && !dit) p.push('Pas d’explication gardée pour cette carte : écris ici ce que tu en sais.');
  if (!dit && de('origine')) p.push(`${de('origine')}.`);
  if (de('quand')) p.push(genre === 'echeance' ? `À régler : ${de('quand')}.` : `Prévue ${de('quand').replace(/^Un jour/, '« un jour »')}.`);
  if (!dit && de('contact')) p.push(`${genre === 'tache' ? 'Contact' : 'Tu attends'} : ${sansAdresse(de('contact')) || de('contact')}.`);
  if (!dit && de('dates')) p.push(`${maj(de('dates'))}.`);
  if (de('fait')) p.push(`Déjà fait : ${de('fait').replace(/\n/g, ' ; ')}.`);
  if (de('noublie')) p.push(`N’oublie pas : ${de('noublie')}`);
  return p.join('\n');
}

const FORMAT_QUAND = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const QUAND = (q) => { const d = new Date(q); return q && !Number.isNaN(d.getTime()) ? FORMAT_QUAND.format(d) : ''; }; // « 10 déc. 2026, 08:02 »
/** C105 : « Commentaires et activité » : ce que le journal a noté, daté, le plus récent en haut (10 au plus). */
export function activiteDe(historique, el) {
  const DIT = { creee: () => ORIGINES[el.source] || 'Créée', faite: () => 'Cochée : faite', deplacee: (h) => (h.apres && h.apres.date ? `Déplacée au ${jjmm(h.apres.date)}` : 'Rangée dans « Un jour »'), reportee: (h) => (h.apres && h.apres.prochaine ? `Relance repoussée au ${jjmm(h.apres.prochaine)}` : null),
    relancee: () => 'Relance envoyée', rouverte: () => 'Remise à faire', renommee: () => 'Titre corrigé', supprimee: () => 'Archivée', fermee: () => 'Close', commentaire: (h) => (h.apres && h.apres.texte) || null };
  return (historique || []).filter((h) => h && DIT[h.action]).sort((a, b) => String(b.quand).localeCompare(String(a.quand)))
    .map((h) => ({ quand: QUAND(h.quand), qui: h.par === 'ecran' ? 'Toi' : 'Claude', texte: DIT[h.action](h) })).filter((x) => x.texte).slice(0, 10);
}

/**
 * ECR43 (C100) : écrire sur place dans la fiche. « titre » : tâche seulement, par le cœur puis Notion par _cascade.modifierItem
 * (miroir.js) ; « description » : gardée telle quelle dans le cœur (qg_etat « desc:<id> »), vide = celle de Claude revient.
 * @param {any} c @param {{ action: string, id?: any, texte?: any }} a
 */
export async function agirFiche(c, a) {
  const id = String(a.id || ''), texte = typeof a.texte === 'string' ? a.texte : '';
  if (a.action === 'description') {
    if (!id) return { ok: false, message: 'Carte introuvable' };
    await c.base.etatEcrire(DESC + id, { texte: texte.slice(0, 4000), le: new Date().toISOString(), par: 'ecran' });
    return { ok: true, message: texte.trim() ? 'Description gardée' : 'Description de Claude remise' };
  }
  if (!texte.trim()) return { ok: false, message: 'Titre vide : rien changé' };
  const t = id ? await c.base.un('qg_taches', 'id', id).catch(() => null) : null;
  if (!t) return { ok: false, message: 'Le titre d’une relance ou d’une échéance ne se change pas ici' };
  if (t.statut === 'supprimee') return { ok: false, message: 'Cette carte n’existe plus' };
  if (t.statut !== 'ouverte') return { ok: false, message: 'Une action faite ne se renomme pas : remets-la à faire d’abord' }; // relecture : Notion n’est plus à jour d’une page archivée
  let x;
  try { x = await c.renommerTache(id, texte); } catch (e) { return { ok: false, message: String((e && e.message) || 'Titre non enregistré') }; } // relecture : doublon = refus propre, pas une erreur 500
  const { copierTache } = await import('./miroir.js');
  await copierTache(x && x.tache, 'renommee');
  return { ok: true, message: 'Titre enregistré', titre: x && x.tache ? x.tache.titre : texte.trim() };
}

/** ECR40 : le mot de Franck, gardé tel quel (aucun nettoyage du texte, 2 000 caractères au plus). */
export async function noterMot(base, id, texte) {
  if (!id || typeof texte !== 'string') return { ok: false, message: 'Mot vide' };
  await base.etatEcrire(MOT + id, { texte: texte.slice(0, 2000), le: new Date().toISOString(), par: 'ecran' });
  return { ok: true, message: texte.trim() ? 'Mot gardé' : 'Mot effacé' };
}

// Règles des dominos de Mon QG — UN SEUL fichier, utilisé par l'écran (effet immédiat) ET par le serveur (effet réel).
// Quand un élément change (fait, reporté, retiré, renommé…), on calcule ici tout ce qui doit changer avec lui.
// Fonctions pures : elles ne lisent ni n'écrivent rien, elles rendent une liste d'effets. Testées dans tests/dominos.test.js.
//
// Effet = { k: 'relance' | 'item', id, set: {...}, pourquoi }  (set relance : statut, prochaine, projet, note ; set item : archived)
// Jamais de suppression : « fermer » = Archivé (fiche) ou Statut « Clos » (relance).

export const OUVERTE = (r) => r && (r.statut === 'En attente' || r.statut === 'Relancé' || !r.statut);
export const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
const jour = (d) => (d && d.start ? String(d.start).slice(0, 10) : null);

// Mots qui disent « j'attends quelqu'un » dans le titre d'une tâche (10/11, relecture : PAS « devis », « réponse »,
// « répondre » : « Signer le devis Dupont » ou « Répondre à Dupont » sont des actions de Franck, pas une attente)
const VERBE_ATTENTE = /\b(relancer|relance|rappeler|recontacter|attendre|nouvelles)\b/;
// Mots trop courants pour reconnaître un contact (fonctions, services, morceaux d'adresse mail)
const VIDES = new Set(['monsieur', 'madame', 'mme', 'mlle', 'societe', 'agence', 'cabinet', 'service', 'equipe', 'contact', 'mail', 'appel', 'banque', 'notaire', 'syndic', 'mairie', 'avec', 'pour', 'dans', 'chez', 'sans', 'reponse', 'attendue',
  'gmail', 'hotmail', 'outlook', 'yahoo', 'orange', 'wanadoo', 'free', 'icloud', 'live', 'info', 'contact', 'noreply', 'support']);
const motsContact = (c) => sansAcc(String(c || '').replace(/@.*$/, '')).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !VIDES.has(w));

// Une tâche et une relance parlent-elles de la même attente ?
// 1) lien écrit (colonne « Lien QG » de la relance), 2) sinon règle prudente : le titre de la tâche contient
// le nom du contact ET un mot d'attente (« relancer Dupont », « réponse de Dupont »…), ou le même texte que le dossier.
export function lies(tache, relance) {
  if (!tache || !relance) return false;
  const lien = String(relance.lienQG || '');
  if (lien && lien.replace(/-/g, '').toLowerCase().includes(String(tache.id).replace(/-/g, '').toLowerCase())) return true;
  const t = sansAcc(tache.title);
  if (!t || /^lire la reponse/.test(t)) return false; // la carte « Lire la réponse » est la suite, pas l'attente
  const dos = sansAcc(relance.dossier);
  if (dos && dos.length >= 8 && (t === dos || t.replace(/^(relancer|attendre|rappeler)\s+/, '') === dos)) return true;
  if (!VERBE_ATTENTE.test(t)) return false;
  // le NOM (mot le plus long du contact, souvent le nom de famille) doit être dans le titre ; un prénom seul ne suffit pas
  const mots = motsContact(relance.contact).sort((a, b) => b.length - a.length);
  return mots.length > 0 && new RegExp('\\b' + mots[0] + '\\b').test(t);
}

// Dossier (Projet) dont parle une relance : nom exact (sans accents)
export const projetDeRelance = (relance, projets) => {
  const n = sansAcc(relance && relance.projet);
  return n ? (projets || []).find((p) => sansAcc(p.title) === n) || null : null;
};

const ferme = (x) => !!x.archived;
const estTacheLike = (x) => ['Tâche', 'Agenda', 'À trier'].includes(x.type);

// ---------- un élément de la liste (tâche, rendez-vous, dossier, idée…) vient de changer ----------
// monde = { items: [fiches non archivées], relances: [relances], aujourdhui: 'AAAA-MM-JJ' }
export function effetsItem(avant, apres, monde = {}) {
  const out = [];
  if (!avant || !apres) return out;
  const relances = monde.relances || [];
  const items = monde.items || [];
  const vientDeFermer = !ferme(avant) && ferme(apres);
  const vientDeRouvrir = ferme(avant) && !ferme(apres);
  const marque = 'Fermée avec « ' + String(apres.title || '').slice(0, 60) + ' » [' + apres.id + ']';

  // 1. Tâche / rendez-vous faits ou retirés -> l'attente liée est close (rien supprimé, note gardée)
  if (estTacheLike(apres) && vientDeFermer) {
    for (const r of relances) if (OUVERTE(r) && lies(apres, r)) out.push({ k: 'relance', id: r.id, set: { statut: 'Clos', note: marque }, pourquoi: 'tâche liée réglée' });
  }
  // 2. Tâche remise (décochée) -> les attentes fermées avec elle se rouvrent
  if (vientDeRouvrir) {
    for (const r of relances) if (r.statut === 'Clos' && String(r.notes || '').includes('[' + apres.id + ']')) out.push({ k: 'relance', id: r.id, set: { statut: r.nombre_relances ? 'Relancé' : 'En attente' }, pourquoi: 'tâche liée remise' });
  }
  // 3. Tâche reportée à un autre jour -> la relance liée suit (même jour)
  if (estTacheLike(apres) && !ferme(apres) && jour(apres.date) && jour(avant.date) !== jour(apres.date)) {
    for (const r of relances) if (OUVERTE(r) && lies(apres, r) && r.prochaine_relance !== jour(apres.date)) out.push({ k: 'relance', id: r.id, set: { prochaine: jour(apres.date) }, pourquoi: 'tâche liée reportée' });
  }
  // 4. Dossier fini ou plus utile -> ses tâches ouvertes et ses attentes sont rangées
  if (apres.type === 'Projet' && vientDeFermer) {
    for (const x of items) if (x.parent === apres.id && !x.archived && x.id !== apres.id) out.push({ k: 'item', id: x.id, set: { archived: true }, pourquoi: 'dossier rangé' });
    for (const r of relances) if (OUVERTE(r) && sansAcc(r.projet) && sansAcc(r.projet) === sansAcc(apres.title)) out.push({ k: 'relance', id: r.id, set: { statut: 'Clos', note: marque }, pourquoi: 'dossier rangé' });
  }
  // 5. Dossier renommé -> les attentes qui citent son nom suivent
  if (apres.type === 'Projet' && avant.title !== apres.title && sansAcc(avant.title)) {
    for (const r of relances) if (sansAcc(r.projet) === sansAcc(avant.title)) out.push({ k: 'relance', id: r.id, set: { projet: apres.title }, pourquoi: 'dossier renommé' });
  }
  return out;
}

// ---------- une attente (relance) vient de changer ----------
// Réponse reçue, close ou « jamais » -> la tâche « relancer X » liée n'a plus lieu d'être : rangée (Archivé, pas « fait »).
export function effetsRelance(avant, apres, monde = {}) {
  const out = [];
  if (!avant || !apres) return out;
  const fin = OUVERTE(avant) && !OUVERTE(apres);
  if (fin) {
    for (const x of monde.items || []) if (x.type === 'Tâche' && !x.archived && lies(x, { ...apres, lienQG: apres.lienQG || avant.lienQG })) out.push({ k: 'item', id: x.id, set: { archived: true }, pourquoi: 'attente terminée' });
  }
  return out;
}

// ---------- appliquer des effets à l'état de l'écran (même résultat que le serveur, tout de suite) ----------
export function appliquerEffets(etat, effets) {
  for (const e of effets || []) {
    if (e.k === 'item') {
      const x = (etat.items || []).find((y) => y.id === e.id);
      if (x) Object.assign(x, e.set);
    } else if (e.k === 'relance' && etat.home && etat.home.relances) {
      const R = etat.home.relances;
      const maj = (l) => (l || []).map((r) => (r.id === e.id ? { ...r, ...(e.set.statut ? { statut: e.set.statut } : {}), ...('prochaine' in e.set ? { prochaine_relance: e.set.prochaine || null } : {}), ...(e.set.projet ? { projet: e.set.projet } : {}) } : r));
      const avantDues = (R.dues || []).length;
      const etaitDue = (R.dues || []).some((r) => r.id === e.id), etaitLa = (R.toutes || []).some((r) => r.id === e.id);
      R.toutes = maj(R.toutes); R.dues = maj(R.dues);
      if (e.set.statut && !OUVERTE({ statut: e.set.statut })) { R.toutes = R.toutes.filter((r) => r.id !== e.id); R.dues = R.dues.filter((r) => r.id !== e.id); }
      if ('prochaine' in e.set && !e.set.prochaine) R.dues = R.dues.filter((r) => r.id !== e.id); // 10/11 : échéance « sans date » = sort du compteur, reste dans J'attends
      if (e.set.prochaine && etat.aujourdhui) R.dues = R.dues.filter((r) => r.id !== e.id || String(r.prochaine_relance).slice(0, 10) <= etat.aujourdhui);
      const sortiesDues = avantDues - R.dues.length;
      if (typeof R.nb_dues === 'number') R.nb_dues = Math.max(R.dues.length, R.nb_dues - sortiesDues); else R.nb_dues = R.dues.length;
      // « attente » = en cours mais pas encore à relancer
      const estDue = R.dues.some((r) => r.id === e.id), estLa = R.toutes.some((r) => r.id === e.id);
      if (typeof R.attente === 'number') R.attente = Math.max(0, R.attente + (estLa && !estDue ? 1 : 0) - (etaitLa && !etaitDue ? 1 : 0));
    }
  }
  return etat;
}

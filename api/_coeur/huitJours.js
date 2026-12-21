// Cœur de Mon QG — DC09 (cahier § 7, ECR21 à ECR42, TAC11 à TAC16 ; spec É10 ; spec technique § 15.1) : vue « huit » de
// l'ordinateur : le Résumé (nombres par genre et par période, accès aux onglets) et les 8 jours glissants (une colonne par jour,
// d'aujourd'hui à J+7, jour de Paris : AGE5). Aucune route nouvelle : GET /api/home?op=coeur&vue=huit (api.js).
// Règles :
//   - une colonne = les cartes de SON jour (tâches, relances dues, échéances, rendez-vous, réponses prêtes) ; aujourd'hui = la
//     liste de ma_journee (retards et échéances de la veille compris, E3), jamais ailleurs ; cartes faites gardées à leur place
//     (ECR24) ; archivées jamais ;
//   - ordre : la règle unique trierListe (TAC8 : à la main, retard, date limite, puis TAC13), rendez-vous posés par heure dans
//     la partie automatique ; une échéance due ou en retard ne se glisse pas (GAR2, ECR37) ; un rendez-vous change de place dans son jour, jamais de jour (C183) ;
//   - écritures (action « glisser », « archiver », « desarchiver ») : le cœur puis Notion par api/_cascade.js (miroir.js :
//     modifierItem, changerRelance), jamais d'écriture directe dans Notion ; rien n'est jamais supprimé (ECR25) ;
//   - une source qui manque donne null (« ? » à l'écran), jamais 0 (DON1, ECR21).
// Tests : tests/huit-jours.test.js, tests/resume.test.js, tests/ecrans-8jours.mjs.
import { maJournee, trierListe, placeMain, codeOrdre, sorteTache, lienMail, heureDe } from './regles.js';
import { ajouterJours, ecartJours, jourParis } from './dates.js';
import { horsListe, attentesVisibles } from './technique.js';
import { eclaircir } from './carteClaire.js'; // C153
import { rdvTouche } from './rdvJour.js';
import { formeRdv } from './agendaVue.js';
import { attentesOuvertes, reponsesPretes } from './accueilVue.js';
import { placerRelance } from './estimations.js';
import { sansAdresse } from './ficheClaude.js';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const NB_JOURS = 8;
export const GENRES = [['tache', 'Tâches'], ['relance', 'Relances'], ['echeance', 'Échéances'], ['rdv', 'Rendez-vous'], ['mail', 'Mails à répondre']];
const JOUR_OK = /^\d{4}-\d{2}-\d{2}$/;
const jourDe = (iso) => (iso ? jourParis(new Date(iso)) : null);
const hhmm = (h) => { const [a, b] = String(h).split(':'); return `${Number(a)} h${b && b !== '00' ? ' ' + b : ''}`; };
/** « mercredi 9 » */
export const nomJour = (j) => { const d = new Date(j + 'T12:00:00Z'); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}`; };
const dateLongue = (j) => { const d = new Date(j + 'T12:00:00Z'); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };

/** Brouillons Outlook liés à une tâche (qg_etat « brouillon: ») : id de la tâche → vrai. Illisible : null. */
export function tachesAvecReponse(liens) {
  if (!liens || typeof liens !== 'object') return null;
  return new Set(Object.values(liens).filter((l) => l && l.tache && !l.abandonne).map((l) => l.tache));
}

// Une carte telle que l'écran la dessine : un titre et au plus une ligne de détail (ECR29).
function carteDe(l, j, auj, { faite = false, reponse = false } = {}) {
  const retard = !faite && Number(l.retard) > 0 ? Number(l.retard) : 0;
  const genre = l.genre === 'tache' && reponse ? 'mail' : l.genre;
  const detail = retard ? `${retard} j de retard`
    : genre === 'relance' ? (l.attente_jours != null ? `attend depuis ${l.attente_jours} jour${l.attente_jours > 1 ? 's' : ''}` : '') // C122 (H4) : le mot « Relance » est sur la barre de couleur
      : genre === 'echeance' ? (l.echeance_le && l.echeance_le < auj && !faite ? 'date limite dépassée' : 'Date limite')
        : genre === 'mail' ? 'Réponse prête'
          : l.heure ? hhmm(l.heure) : (l.dossier || '');
  const due = l.genre === 'echeance' && !!l.echeance_le && l.echeance_le <= auj;
  return { id: l.id, genre, sorte: l.sorte || null, titre: sansAdresse(l.titre) || l.titre, detail, retard, faite, ordre: l.ordre ?? null, heure: l.heure || null, priorite: l.priorite || null, duree_min: l.duree_min ?? null,
    // C137 : sorte « mail » = tâche née d'un mail (compteur Mails à traiter). C142 : ce commentaire avait avalé ordre, heure, priorite, duree_min
    date: l.genre === 'tache' ? (l.date || null) : (l.prochaine || null), mail: l.mail || null, glissable: !due && !faite, echeance_le: l.echeance_le || null, cree_le: l.cree_le || null, jour: j };
}
// Une tâche ou relance (ouverte ou faite) mise au format des lignes de maJournee pour le jour j (même règle de tri).
function ligneTache(t, j) {
  return { genre: 'tache', sorte: sorteTache(t), id: t.id, ordre: t.ordre ?? null, titre: eclaircir(t).titre, detail: t.detail || '', date: t.date || null, retard: t.date ? Math.max(0, ecartJours(t.date, j)) : 0,
    mail: lienMail(t), cree_le: t.cree_le || null, heure: heureDe(t.detail), priorite: t.priorite || null, duree_min: t.duree_min ?? null };
}
function ligneRelance(r, j) {
  const e = r.genre === 'echeance';
  return { genre: e ? 'echeance' : 'relance', id: r.id, ordre: r.ordre ?? null, titre: e ? r.objet : `Relancer${r.contact ? ' ' + String(r.contact).replace(/\s*\(.*\)\s*/, '').trim() : ''} : ${r.objet}`.slice(0, 90),
    retard: r.prochaine ? Math.max(0, ecartJours(r.prochaine, j)) : 0, echeance_le: e ? r.prochaine : null, prochaine: r.prochaine, mail: r.mail_lien || null,
    attente_jours: r.envoye_le ? Math.max(0, ecartJours(r.envoye_le, j)) : null, cree_le: r.cree_le || null };
}
const estDefaut = (l, j) => placeMain(l, j) == null && !(Number(l.retard) > 0) && !l.echeance_le;
// Rendez-vous posés dans la partie automatique, par heure (TAC13 : ce qui a une heure d'abord) ; jamais une place à la main.
function avecRdv(lignes, rdvs, j) {
  const res = [...lignes];
  for (const e of rdvs) {
    const h = e.journee ? '' : e.debut || '';
    const k = res.findIndex((l) => l.genre !== 'rdv' && estDefaut(l, j) && (!l.heure || (h && l.heure > h)));
    const pos = k < 0 ? res.length : k;
    res.splice(pos, 0, e);
  }
  return res;
}

/**
 * Les 8 colonnes, fonction pure (tests).
 * @param {{ taches: any[], relances: any[] }} d tâches et relances OUVERTES (avec rangs : estimations.js)
 * @param {{ faites?: any[] | null, fermees?: any[] | null, evenements?: any[], liens?: any, rdvTache?: Record<string, any>, ordres?: Record<string, any> | null }} x
 * @param {string} auj jour de Paris
 */
export function colonnes(d, { faites = [], fermees = [], evenements = [], liens = null, rdvTache = {}, ordres = null }, auj) {
  const avecRep = tachesAvecReponse(liens) || new Set();
  const ouvertes = new Set((d.taches || []).map((t) => t.id));
  const fin = ajouterJours(auj, NB_JOURS - 1);
  const rdvCaches = new Set(Object.entries(rdvTache || {}).filter(([, v]) => v && ouvertes.has(v.tache)).map(([k]) => k)); // même chose qu'une tâche : la tâche seule
  const ja = maJournee(d, auj); // aujourd'hui : exactement ma_journee (ECR22)
  const vusAuj = new Set(ja.lignes.map((l) => l.id));
  const demain = ajouterJours(auj, 1);
  // une carte cochée aujourd'hui reste dans la colonne où elle était (ECR24) : son jour, ou aujourd'hui (retard, échéance de la veille)
  const colT = (t) => (!t.date || t.date <= auj || t.date > fin ? auj : t.date);
  const colR = (r) => (!r.prochaine || r.prochaine <= (r.genre === 'echeance' ? demain : auj) || r.prochaine > fin ? auj : r.prochaine);
  const faitesAuj = (faites || []).filter((t) => t && !horsListe(t) && jourDe(t.fait_le) === auj);
  const fermeesAuj = (fermees || []).filter((r) => r && r.ferme_raison === 'reponse' && r.ferme_le === auj);
  const res = [];
  for (let i = 0; i < NB_JOURS; i++) {
    const j = ajouterJours(auj, i);
    let lignes;
    if (i === 0) {
      lignes = [...ja.lignes,
        ...faitesAuj.filter((t) => colT(t) === auj).map((t) => ({ ...ligneTache(t, auj), faite: true })),
        ...fermeesAuj.filter((r) => colR(r) === auj).map((r) => ({ ...ligneRelance(r, auj), faite: true }))];
    } else {
      lignes = [
        ...(d.taches || []).filter((t) => t.statut === 'ouverte' && t.date === j && !vusAuj.has(t.id)).map((t) => ligneTache(t, j)),
        // C139 (utilisateur, 14/12 : « que la relance ou l'échéance n'apparaisse que le jour concerné… pas plein de choses réglées avant ») :
        // une relance ou une échéance à venir n'est dans aucune colonne future ; elle arrive dans Aujourd'hui le jour venu (E3 : la veille pour une échéance)
        ...faitesAuj.filter((t) => colT(t) === j).map((t) => ({ ...ligneTache(t, j), faite: true })),
        ...fermeesAuj.filter((r) => colR(r) === j).map((r) => ({ ...ligneRelance(r, j), faite: true }))];
    }
    const triees = trierListe(lignes, j);
    const rdvs = (evenements || []).filter((e) => rdvTouche(e, j) && !rdvCaches.has(e.id)).map(formeRdv).sort((a, b) => (a.journee === b.journee ? String(a.debut || '').localeCompare(String(b.debut || '')) : a.journee ? -1 : 1));
    const cartes = avecRdv(triees, rdvs.map((e) => ({ ...e, genre: 'rdv' })), j).map((l) => (l.genre === 'rdv' ? carteRdv(l, j) : carteDe(l, j, auj, { faite: !!l.faite, reponse: avecRep.has(l.id) })));
    const cochables = cartes.filter((c) => c.genre !== 'rdv');
    res.push({ date: j, nom: nomJour(j), long: dateLongue(j), quand: i === 0 ? 'aujourd’hui' : i === 1 ? 'demain' : null, cartes, n: cartes.length, faites: cochables.filter((c) => c.faite).length, cochables: cochables.length, ordre_rdv: (ordres && Array.isArray(ordres[j]) && ordres[j]) || null }); // C183
  }
  return res;
}
function carteRdv(e, j) {
  const titre = e.journee ? e.titre : `${hhmm(e.debut)} · ${e.titre}`;
  return { id: e.id, genre: 'rdv', titre, detail: e.lieu || (e.journee ? 'toute la journée' : ''), heure: e.journee ? null : e.debut, faite: false, glissable: true, calendrier: e.calendrier || null, bureau: e.bureau || null, jour: j };
}

/**
 * ECR21 : nombres par genre (5) et par période (Aujourd'hui = jour de Paris ; Semaine = J à J+6 ; Mois = mois civil ; Année =
 * année civile). Ouvertes et faites comptent, archivées jamais. null = source illisible (« ? »), jamais 0.
 * C122 (R1, audit des écrans du 14/12) : ce qui est en retard compte aujourd'hui, comme dans la colonne du jour (ECR22) ;
 * jour0 = les cartes de la colonne Aujourd'hui : la période « Aujourd'hui » du Résumé = exactement ces cartes, par genre.
 * @param {{ taches: any[] | null, relances: any[] | null, evenements: any[] | null, liens: any, mailsLus?: boolean, jour0?: any[] | null }} x
 */
export function nombres({ taches, relances, evenements, liens, mailsLus = true, jour0 = null }, auj) {
  const sem = ajouterJours(auj, 6), mois = auj.slice(0, 7), an = auj.slice(0, 4);
  const dans = (j) => [j === auj, j >= auj && j <= sem, j.slice(0, 7) === mois, j.slice(0, 4) === an];
  const vide = () => [0, 0, 0, 0];
  const n = { tache: vide(), relance: vide(), echeance: vide(), rdv: vide(), mail: vide() };
  const ajoute = (g, j) => { if (!j || !JOUR_OK.test(j)) return; dans(j).forEach((b, i) => { if (b) n[g][i]++; }); };
  const rep = tachesAvecReponse(liens);
  for (const t of taches || []) {
    if (!t || t.statut === 'supprimee' || horsListe(t)) continue;
    let j = t.date || (t.statut === 'faite' ? jourDe(t.fait_le) : null);
    if (j && j < auj && (t.statut === 'ouverte' || jourDe(t.fait_le) === auj)) j = auj; // C122 (R1) : en retard = à faire aujourd'hui (comme la colonne)
    ajoute(rep && rep.has(t.id) ? 'mail' : 'tache', j);
  }
  for (const r of relances || []) {
    if (!r || (r.statut !== 'ouverte' && ['abandon', 'tache_liee'].includes(r.ferme_raison))) continue; // archivée (abandonnée, ou close avec sa tâche : C121) : jamais comptée
    let j = r.prochaine;
    if (j && j < auj && (r.statut === 'ouverte' || r.ferme_le === auj)) j = auj; // C122 (R1) : relance due en retard = aujourd'hui
    ajoute(r.genre === 'echeance' ? 'echeance' : 'relance', j);
  }
  for (const e of evenements || []) if (e && !e.annule && e.debut) ajoute('rdv', String(e.debut).slice(0, 10));
  if (Array.isArray(jour0)) for (const g of Object.keys(n)) n[g][0] = jour0.filter((k) => k && k.genre === g).length; // C122 (R1) : Aujourd'hui = la colonne du jour, par genre
  const illisible = { tache: !Array.isArray(taches), relance: !Array.isArray(relances), echeance: !Array.isArray(relances), rdv: !Array.isArray(evenements), mail: !Array.isArray(taches) || !rep || !mailsLus };
  return GENRES.map(([cle, nom]) => ({ cle, nom, valeurs: illisible[cle] ? [null, null, null, null] : n[cle] }));
}

const avant = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(null), ms))]);

/**
 * C152 : l'agenda de l'année en 3 lectures simultanées (Outlook le rend par pages de 100, l'une après l'autre) ; un rendez-vous à
 * cheval sur deux morceaux n'est gardé qu'une fois. Un morceau illisible = agenda illisible (jamais une année incomplète).
 * @param {(a: string, b: string) => Promise<any>} rdv @param {string} debut @param {string} fin
 */
export async function rdvAnnee(rdv, debut, fin) {
  const an = debut.slice(0, 4);
  const r = await Promise.all([[debut, `${an}-04-30`], [`${an}-05-01`, `${an}-08-31`], [`${an}-09-01`, fin]].map(([a, b]) => rdv(a, b)));
  const ko = r.find((x) => !x || x.agenda !== 'ok');
  if (ko !== undefined) return ko || { evenements: [], agenda: 'erreur' };
  const vus = new Set();
  return { agenda: 'ok', evenements: r.flatMap((x) => x.evenements || []).filter((e) => { const k = e.id || `${e.debut}|${e.titre}`; return vus.has(k) ? false : !!vus.add(k); }) };
}

/** C183 : l'ordre complet d'un jour, rendez-vous compris (ids), quand Franck l'a changé à la main ; Outlook n'est jamais modifié.
 *  « * » en tête = il a déplacé un rendez-vous ce jour-là : les rendez-vous restés en haut gardent son ordre, sinon ils se rangent par heure. */
const ORDRE_RDV = 'huit-ordre:';
const garderOrdre = async (c, jour, l, rdv = false) => {
  if (!Array.isArray(l)) return;
  const deja = rdv ? null : Object.values(await c.base.etats(ORDRE_RDV + jour).catch(() => ({})))[0], ids = l.slice(0, 300).filter((x) => typeof x === 'string' && x && x !== '*').map((x) => x.slice(0, 400));
  await c.base.etatEcrire(ORDRE_RDV + jour, [...new Set([...(rdv || (Array.isArray(deja) && deja[0] === '*') ? ['*'] : []), ...ids])]);
};

/** C166 : une carte cochée puis archivée reste faite ; elle sort seulement des 8 jours (repère du jour dans qg_etat, aucun statut changé). */
const RANGEE = 'huit-range:';
const repere = (x, auj) => `${auj}|${x.fait_le || ''}`; // recochée plus tard : un autre repère, elle se voit de nouveau
const cochee = (t, r) => (t ? t.statut === 'faite' : r.statut !== 'ouverte' && r.ferme_raison === 'reponse');

/**
 * La vue « huit » : Résumé et 8 jours. deps : rdv (lecture d'Outlook), sources (D1, D6), q (question du jour), idees.
 * C152 : d peut être une promesse (les autres lectures partent sans l'attendre) ; ch = chrono du journal Vercel (vueJour.js).
 * @param {any} c @param {{ taches: any[], relances: any[] } | Promise<{ taches: any[], relances: any[] }>} dP @param {string} auj
 * @param {{ rdv: (a: string, b: string) => Promise<any>, sources: () => Promise<any>, q: any, idees?: (() => Promise<any[]>) | null, ch?: any }} deps
 */
export async function vueHuit(c, dP, auj, { rdv, sources, q, idees = null, ch = null }) {
  const debutAn = `${auj.slice(0, 4)}-01-01`, finAn = `${auj.slice(0, 4)}-12-31`, fin8 = ajouterJours(auj, NB_JOURS - 1);
  /** @type {(p: () => any) => Promise<any>} */
  const lire = (p) => Promise.resolve().then(p).catch(() => null);
  /** @type {(nom: string, p: Promise<any>) => Promise<any>} */
  const et = (nom, p) => (ch ? ch.etape(nom, p) : p);
  const pD = et('donnees', Promise.resolve(dP));
  const [d, rv, lusT, lusR, liens, rdvTache, s, dossiersN, faitSeul, lesIdees, preps, rangees, ordres] = await Promise.all([
    pD, et('agenda', rdvAnnee(rdv, debutAn, fin8 > finAn ? fin8 : finAn).catch(() => ({ evenements: [], agenda: 'erreur' }))),
    et('taches', lire(() => c.base.lire('qg_taches'))), et('relances', lire(() => c.base.lire('qg_relances').then(attentesVisibles))), lire(() => c.base.etats('brouillon:')), lire(() => c.base.etats('rdv-tache:')),
    et('sources', sources()), et('dossiers', lire(async () => (await import('./dossiersCoeur.js')).nombreEnCours(c.base, (await pD).taches))),
    et('fait_seul', lire(async () => (await import('./faitSeul.js')).faitsSeulsVue(c.base, auj))), et('idees', idees ? avant(lire(idees), 2500) : Promise.resolve(null)),
    et('preparations', avant(lire(async () => (await import('./rdvPreparation.js')).preparationsGardees(c.base)), 2500)), // AGE14 (C95), en même temps que le reste
    lire(() => c.base.etats(RANGEE)), lire(() => c.base.etats(ORDRE_RDV))
  ]);
  const sortie = (x, faite) => faite && !!rangees && rangees[x.id] === repere(x, auj); // C166
  const toutesT = lusT && lusT.filter((t) => !sortie(t, cochee(t, null))), toutesR = lusR && lusR.filter((r) => !sortie(r, cochee(null, r)));
  const agendaOk = rv.agenda === 'ok';
  const faites = toutesT ? toutesT.filter((t) => t.statut === 'faite') : null;
  const fermees = toutesR ? toutesR.filter((r) => r.statut !== 'ouverte') : null;
  if (toutesT) await (await import('./estimations.js')).avecRangs(c.base, { taches: faites || [] }); // cartes faites rangées comme avant
  const jours = colonnes(d, { faites, fermees, evenements: rv.evenements, liens, rdvTache: rdvTache || {}, ordres }, auj);
  // AGE14 (C95) : un rendez-vous avec d'autres invités dont Claude a gardé la préparation porte le lien « Préparé par Claude »
  if (preps) for (const j of jours) for (const k of j.cartes) if (k.genre === 'rdv' && preps[k.id]) k.prepare = true;
  const manque = [...(agendaOk ? [] : [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }]), ...s.manque,
    ...(toutesT ? [] : [{ source: 'D3', texte: 'Tâches faites : illisibles pour l’instant (« ? » à l’écran, jamais un faux 0).' }])];
  if (ch) ch.fin();
  const mailsLus = !s.manque.some((m) => m && m.source === 'D1');
  const auJour = jours[0];
  const nbRdv8 = agendaOk ? jours.reduce((n, j) => n + j.cartes.filter((x) => x.genre === 'rdv').length, 0) : null;
  return {
    aujourdhui: auj, date: dateLongue(auj), jours, agenda: rv.agenda,
    resume: { genres: nombres({ taches: lusT, relances: lusR, evenements: agendaOk ? rv.evenements : null, liens, mailsLus, jour0: auJour.cartes }, auj), faites_jour: auJour.faites, prevues_jour: auJour.cochables,
      retard_jour: auJour.cartes.filter((k) => k.retard > 0 && !k.faite).length }, // C122 (R2) : « dont N en retard »
    tuiles: { attends: attentesOuvertes(d.relances), reponses: reponsesPretes(liens, d.taches), agenda: nbRdv8, dossiers: dossiersN, idees: Array.isArray(lesIdees) ? lesIdees.length : null,
      unjour: d.taches.filter((t) => !t.date && !horsListe(t)).length, asavoir: manque.length + s.alertes.length, faitseul: Array.isArray(faitSeul) ? faitSeul.length : null },
    manque, alertes_robots: s.alertes, pannes_robots: s.pannes ?? null, ...q // D398 : bandeau rouge (robots en panne)
  };
}

// Le jour où une carte est affichée : tâche en retard ou du jour = aujourd'hui ; relance due = aujourd'hui ; échéance due demain = aujourd'hui (E3).
export function colonneDe(t, r, auj) {
  if (t) return !t.date || t.date <= auj ? auj : t.date;
  const borne = r.genre === 'echeance' ? ajouterJours(auj, 1) : auj;
  return r.prochaine && r.prochaine <= borne ? auj : r.prochaine;
}
// 2e relecture DC09 : cartes lues en parallèle ; une échéance due ou en retard (GAR2, même règle que protegee de regles.js)
// n'a jamais de place à la main et ne compte pas dans les places : trierListe la remet en tête, les autres gardent leur ordre.
async function placerTout(c, ids, jour, auj) {
  const lus = await Promise.all(ids.map(async (x) => {
    const tt = await c.base.un('qg_taches', 'id', x).catch(() => null);
    return tt ? { x, tt } : { x, rr: await c.base.un('qg_relances', 'id', x).catch(() => null) };
  }));
  const libres = lus.filter((l) => l.tt || (l.rr && !(l.rr.genre === 'echeance' && l.rr.prochaine && l.rr.prochaine <= auj)));
  await Promise.all(libres.map(({ x, tt }, i) => (tt ? (tt.ordre !== codeOrdre(jour, i) ? c.ordonnerTache(x, codeOrdre(jour, i)) : null) : placerRelance(c.base, x, codeOrdre(jour, i)))));
}

/**
 * Écritures des 8 jours (TAC11, TAC12, ECR25). Le cœur, puis Notion par miroir.js (api/_cascade.js).
 * - glisser { id, jour, ids? } : nouvelle date si le jour change (tâche : deplacerTache ; relance ou échéance future :
 *   reporterRelance), puis place à la main dans ce jour (ids = les cartes du jour dans l'ordre, sans les rendez-vous) ;
 *   ordre? = toutes les cartes du jour, rendez-vous compris ; { rdv: true } = c'est un rendez-vous qui change de place (C183) ;
 * - archiver { id } : tâche Archivée (« effacée, pas faite »), relance close ; carte déjà cochée : elle reste faite et sort de l'écran (C166) ; desarchiver { id } : remise ouverte.
 * @param {any} c @param {any} a @param {string} auj
 */
export async function agirHuit(c, a, auj) {
  const { copierTache, copierRelance } = await import('./miroir.js');
  const id = String(a.id || '');
  if (a.action === 'glisser' && a.rdv === true) { // C183 : la place seulement, jamais l'heure ni le jour (Outlook)
    const jour = String(a.jour || '');
    const jours8 = Array.from({ length: NB_JOURS }, (_, i) => ajouterJours(auj, i));
    if (!id || !jours8.includes(jour) || !Array.isArray(a.ordre) || !a.ordre.includes(id)) return { ok: false, message: 'Déplacement refusé' };
    if (await c.base.un('qg_taches', 'id', id).catch(() => null) || await c.base.un('qg_relances', 'id', id).catch(() => null)) return { ok: false, message: 'Ce n’est pas un rendez-vous' };
    if (Array.isArray(a.ids)) await placerTout(c, [...new Set(a.ids.slice(0, 300).map(String))], jour, auj);
    await garderOrdre(c, jour, a.ordre, true);
    return { ok: true, message: '' };
  }
  const t = id ? await c.base.un('qg_taches', 'id', id).catch(() => null) : null;
  const r = t ? null : id ? await c.base.un('qg_relances', 'id', id).catch(() => null) : null;
  if (!t && !r) return { ok: false, message: 'Cette carte n’existe plus' };
  if (a.action === 'glisser') {
    const jour = String(a.jour || '');
    if (!JOUR_OK.test(jour) || jour < auj) return { ok: false, message: 'Jour refusé' };
    if (r && r.genre === 'echeance' && r.prochaine && r.prochaine <= auj) return { ok: false, message: 'Une échéance due ou en retard reste en tête : elle ne se déplace pas' }; // GAR2, ECR37
    if (t ? t.statut !== 'ouverte' : r.statut !== 'ouverte') return { ok: false, message: 'Une carte faite ne se déplace pas' };
    const dateAvant = t ? t.date : r.prochaine;
    // relecture DC09 (GRAVE 1) : comparer au jour où la carte est AFFICHÉE ; une échéance de demain, montrée aujourd'hui (E3), posée
    // aujourd'hui ou demain ne change jamais de date (sa date limite ne recule pas d'un geste)
    const affiche = colonneDe(t, r, auj);
    const change = jour !== affiche && (t || jour !== r.prochaine);
    if (change && t) { const x = await c.deplacerTache(id, jour); await copierTache(x && x.tache, 'deplacee'); }
    if (change && r) { const x = await c.reporterRelance(id, jour); await copierRelance(x && x.relance, 'reportee'); }
    const ids = Array.isArray(a.ids) ? [...new Set(a.ids.slice(0, 300).map(String))] : null;
    if (ids && ids.includes(id)) { await placerTout(c, ids, jour, auj); await garderOrdre(c, jour, a.ordre); } // relecture DC09 (3) : toutes les places du jour réécrites (0..n), ordre stable ; C183
    else if (change && t && t.ordre != null) await c.ordonnerTache(id, null); // TAC14 : une ancienne place ne suit pas la carte
    return { ok: true, message: change ? `Déplacée à ${nomJour(jour)}` : '', avant: dateAvant || null };
  }
  if (a.action === 'archiver') {
    if (cochee(t, r)) { await c.base.etatEcrire(RANGEE + id, repere(t || r, auj)); return { ok: true, message: 'Archivée (elle reste faite)' }; } // C166
    if (t ? t.statut !== 'ouverte' : r.statut !== 'ouverte') return { ok: false, message: 'Déjà archivée' };
    if (r && r.genre === 'echeance' && r.prochaine && r.prochaine <= auj) return { ok: false, message: 'Une échéance due ne s’archive pas : règle-la' }; // relecture DC09 (11), GAR2
    if (t) { const x = await c.supprimerTache(id); await copierTache(x && x.tache, 'supprimee'); }
    else { const x = await c.fermerRelance(id, 'abandon'); await copierRelance(x && x.relance, 'abandon'); }
    return { ok: true, message: 'Archivée (rien n’est supprimé)' };
  }
  if (a.action === 'desarchiver') {
    if (cochee(t, r) && (await c.base.etats(RANGEE))[id]) { await c.base.etatEcrire(RANGEE + id, ''); return { ok: true, message: 'Remise' }; } // C166 : elle revient cochée
    if (t) { const x = await c.rouvrirTache(id); await copierTache(x && x.tache, 'rouverte'); return { ok: true, message: 'Remise' }; }
    const avantR = await c.base.un('qg_relances', 'id', id);
    if (avantR.statut === 'ouverte') return { ok: true, message: 'Déjà ouverte' };
    if (!['abandon', 'tache_liee'].includes(avantR.ferme_raison)) return { ok: false, message: 'Réponse déjà reçue : c’est fait' }; // C97 : seul « Archiver » se défait ; C121 (M4) : une attente close avec sa tâche aussi
    const apres = await c.base.modifier('qg_relances', id, { statut: 'ouverte', ferme_raison: null, ferme_par: null, ferme_le: null }, avantR.version);
    await (await import('./dominosCoeur.js')).attenteRouverte(c.base, id, auj); // C121 (D7) : les tâches rangées avec elle reviennent (cœur ; Notion par _cascade)
    if (apres && apres.notion_id) {
      const { changerRelance } = await import('../_cascade.js');
      await changerRelance(apres.notion_id, 'retour', { avant: { statut: apres.nb_relances ? 'Relancé' : 'En attente', envoye_le: apres.envoye_le || null, prochaine_relance: apres.prochaine || null, nombre_relances: apres.nb_relances || 0 } }).catch((e) => console.warn('relance remise', e.message));
    }
    return { ok: true, message: avantR.ferme_raison === 'tache_liee' ? 'Remise : tu attends de nouveau (sa tâche reste réglée)' : 'Remise' };
  }
  return { ok: false, message: 'Action inconnue' };
}

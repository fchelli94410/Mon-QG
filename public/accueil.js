// Mon QG — accueil v4 (maquette validée le 08/12 ; cahier v1.5 : ECR1, ECR2, ECR4, ECR8 à ECR11, ECR15 à ECR18, ECR20, DON1, MES1, MES4, TAC8).
// En haut : la date, « Aujourd'hui » et l'étoile, « Encore N à faire. » ; la carte de la journée (anneau N/M « faites »,
// 3 compteurs : Aujourd'hui, En retard (leur somme = reste à faire), J'attends) teintée selon le moment (heure de Paris), verte quand tout est fait ;
// le prochain rendez-vous ; « À savoir (n) » en bleu (DON1, MES4) ; « À faire » (toutes les tâches du jour, ordre TAC8 du serveur),
// puis « Faites » ; la question du jour, petite ; les accès ; le bouton + rond.
// Une valeur illisible (null) s'affiche « ? », jamais 0 (ECR11). La série « N jours de suite » viendra au lot 7.
// Rendu pur (lu par les tests sans navigateur) ; les effets (volets, anneau, +1, étoile, fête, balayage, tirer) ne tournent que dans une page.
import { departBord } from './bord.js?v=1'; // ECR20 point 5 (C80) : la bande du bord gauche est au retour, pas au balayage d'une ligne

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const dateLongue = (j) => { if (!j) return ''; const d = new Date(j + 'T12:00:00'); const t = `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`; return t.charAt(0).toUpperCase() + t.slice(1); };
const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
/** Un chiffre lisible, ou « ? » quand la donnée n'a pas pu être lue (jamais un faux 0). */
export const chiffre = (n) => (n == null || Number.isNaN(Number(n)) ? '?' : String(n));
const connu = (n) => n != null && !Number.isNaN(Number(n));

// ---------- icônes au trait (maquette) ----------
const P = {
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.6 7.2 12 13l8.4-5.8"/>',
  attente: '<circle cx="12" cy="12" r="8.75"/><path d="M12 7.5V12l3 2"/>',
  dossier: '<path d="M3.5 7.75A2.25 2.25 0 0 1 5.75 5.5h3.6l2 2h6.9a2.25 2.25 0 0 1 2.25 2.25v7.5a2.25 2.25 0 0 1-2.25 2.25H5.75a2.25 2.25 0 0 1-2.25-2.25Z"/>',
  agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.75"/><path d="M3.5 9.75h17M8 3v4M16 3v4"/>',
  chevD: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  ok: '<path d="m6 12.5 4 4 8-9"/>',
  liste: '<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><circle cx="5" cy="6.5" r=".9" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="5" cy="17.5" r=".9" fill="currentColor" stroke="none"/>',
  points: '<circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  actualiser: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  faitseul: '<circle cx="12" cy="12" r="8.75"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
  alerte: '<path d="M12 8v5M12 16.5v.2"/><circle cx="12" cy="12" r="8.75"/>',
  lever: '<path d="M4 18h16M7 14.5a5 5 0 0 1 10 0M12 4.5v3M5.2 8.2l1.6 1.6M18.8 8.2l-1.6 1.6"/>',
  nuage: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.1 4.75 4.75 0 0 0 7 18.5Z"/><path d="M4 4.5l16 16"/>',
  boite: '<path d="M3.5 13.5 6 6.5h12l2.5 7v4a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/><path d="M3.5 13.5h5l1 2h5l1-2h5"/>',
  // lot 2 (Tout voir, fiche, Ajouter : maquette v4)
  chevG: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', monter: '<path d="M12 19V5M6 11l6-6 6 6"/>', descendre: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  micro: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.75 11.5a6.25 6.25 0 0 0 12.5 0M12 17.75v2.75"/>', croix: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  horloge: '<circle cx="12" cy="12" r="8.75"/><path d="M12 7.5V12l3 2"/>', signet: '<path d="M7 3.75h10v16.5l-5-3.75-5 3.75Z"/>',
  idee: '<path d="M9.5 18h5M10.5 21h3M12 3.25a5.75 5.75 0 0 0-3.4 10.4c.6.45.9 1.1.9 1.85V16h5v-.5c0-.75.3-1.4.9-1.85A5.75 5.75 0 0 0 12 3.25Z"/>',
  unjour: '<rect x="3.5" y="4.5" width="17" height="5" rx="1.5"/><path d="M5 9.5v8.25a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5M10 13h4"/>', onde: '<path d="M4 10.5v3M8 7.5v9M12 4.5v15M16 8.5v7M20 10.5v3"/>',
  note: '<path d="M6.5 3.5h11v17h-11z"/><path d="M9.5 8.5h5M9.5 12h5M9.5 15.5h3"/>', lien: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
  archive: '<rect x="3.5" y="4.5" width="17" height="4.5" rx="1.2"/><path d="M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4"/>'
};
export const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
export const etoile = (cls = '') => `<svg class="i etoile ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.2 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7Z"/></svg>`;
export const pastille = (n) => `<span class="pastille">${ic(n)}</span>`;
/** Ce que VoiceOver lit sur la case ronde (une échéance se « règle », une tâche se « coche »). */
export const etiquetteCase = (titre, faite, genre) => (faite ? `Faite : ${titre}. Remettre à faire` : genre === 'echeance' ? `Régler l’échéance : ${titre}` : `Cocher : ${titre}`);
export const caseRonde = (titre, retard, faite, genre) => `<button class="rond case${retard ? ' retard' : ''}" aria-label="${esc(etiquetteCase(titre, faite, genre))}"${faite ? ' aria-pressed="true"' : ''}><span class="anneau-eclat"></span><svg viewBox="0 0 28 28" aria-hidden="true"><circle class="anneau-c" cx="14" cy="14" r="13"/><circle class="plein" cx="14" cy="14" r="14"/><path class="coche" d="M8.4 14.4l3.7 3.7 7.4-8"/></svg></button>`;
/** Chiffre à volet : data-n = la valeur visée (compte de 0 à N à l'ouverture) ; « ? » sans data-n. */
const volet = (n) => (connu(n) ? `<span class="volet" data-n="${Number(n)}" aria-hidden="true"><b class="av"></b><b class="nv">${Number(n)}</b></span>` : '<span class="volet" aria-hidden="true"><b class="av"></b><b class="nv">?</b></span>');

// ---------- textes ----------
/** ECR8 : la phrase de la journée, en 2 morceaux (le gras, puis la suite). 5 cas ; le prénom vient des données, jamais du code. */
export function texteJournee(reste, faites, total, prenom) {
  if (!connu(reste)) return ['', ''];
  if (reste === 0 && total > 0) return ['Tout est fait.', prenom ? `Belle journée, ${prenom}.` : 'Belle journée.'];
  if (reste === 0) return ['Rien à faire aujourd’hui.', ''];
  if (reste === 1) return ['Plus qu’une !', ''];
  const suite = !connu(faites) ? '' : faites === 0 ? 'On commence ?' : faites >= total / 2 ? 'La moitié est faite.' : 'Bon début.';
  return [`Encore ${reste} à faire.`, suite];
}

const HEURE_PARIS = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Minutes depuis minuit, heure de Paris (l'iPhone peut être à une autre heure). */
export const minutesDeParis = (quand) => { const p = Object.fromEntries(HEURE_PARIS.formatToParts(quand).map((x) => [x.type, x.value])); return Number(p.hour) * 60 + Number(p.minute); };
/** Teinte de la carte : matin 5 h – 12 h, après-midi 12 h – 18 h, soir sinon (heure de Paris). */
export function momentParis(quand = new Date()) {
  const h = Math.floor(minutesDeParis(quand) / 60);
  return h >= 5 && h < 12 ? 'matin' : h >= 12 && h < 18 ? 'apres-midi' : 'soir';
}
const minutesIso = (iso) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
const hhmm = (iso) => iso.slice(11, 16);
const dans = (m) => (m < 60 ? `Dans ${m} min` : `Dans ${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`);

// ---------- morceaux ----------
const GENRE = { mail: 'Mail', relance: 'Relance', echeance: 'Échéance' };
const sorte = (l) => (l.genre === 'tache' ? (l.sorte || 'action') : l.genre);
// lot 2 (retour de l’utilisateur, 08/12 : « comme Things, Todoist, Rappels ») : UNE sous-ligne courte, retard · heure · dossier, avec
// une petite icône ; JAMAIS la description d'une tâche (elle reste dans la fiche). Échéance : sa date butoir ; relance : le contact.
const heureCourte = (h) => { const [a, b] = String(h).split(':'); return `${Number(a)} h ${b || '00'}`; };
export function sousLigne(l, { enRetard = false } = {}) {
  // façon Things (décision du 08/12, relecture DA du 09/12) : l'heure, le dossier, puis le genre ou le contact ; le retard en
  // rouge discret, sans redire « En retard » dans la section « En retard ». Jamais la description (elle est dans la carte).
  const bouts = [];
  const k = sorte(l);
  if (l.heure) bouts.push(esc(heureCourte(l.heure)));
  if (l.dossier) bouts.push(esc(l.dossier));
  if (GENRE[k]) bouts.push(GENRE[k]);
  if (l.genre === 'relance' && l.contact) bouts.push(esc(l.contact));
  else if (l.genre === 'echeance' && l.detail) bouts.push(esc(l.detail));
  if (l.retard > 0) bouts.push(`<span class="retard">${enRetard ? `Depuis ${l.retard} ${pluriel(l.retard, 'jour')}` : `En retard de ${l.retard} ${pluriel(l.retard, 'jour')}`}</span>`);
  return bouts.join(' · ');
}
/** Petite icône note ou lien, discrète, APRÈS le titre (la note elle-même est dans la carte dépliée). */
export const iconeNote = (l) => (l.genre === 'tache' && (String(l.detail || '').trim() || l.mail) ? ic(/https?:\/\//.test(l.detail || '') || l.mail ? 'lien' : 'note', 'note-ic') : '');
const titreDe = (l) => String((l.genre === 'relance' ? (l.objet || l.titre) : l.titre) || '').trim() || 'Sans titre';
const FONDS = `<span class="fonds" aria-hidden="true"><span class="f-fait">${ic('ok')}Fait</span><span class="f-tard">Plus tard${ic('lever')}</span></span>`;
// une échéance n'a pas de « Plus tard » par balayage : sa date butoir ne bouge jamais d'un geste (regles.js E3)
const FONDS_FAIT = `<span class="fonds" aria-hidden="true"><span class="f-fait">${ic('ok')}Fait</span></span>`;
/** Une tâche du jour (façon Things, 08/12) : titre sur une ligne, en entier dans la carte dépliée ; la case ronde coche ; glisser = Fait / Plus tard. */
export function ligneTache(l, o) {
  const titre = titreDe(l), s = sousLigne(l, { enRetard: !!(o && o.enRetard) }); // o : un index quand appelé par map (ignoré)
  const date = l.genre === 'tache' ? l.date : l.genre === 'relance' ? l.prochaine : l.echeance_le; // la vraie date d'avant, remise par « Annuler »
  return `<li class="ligne tache" data-id="${esc(l.id)}" data-genre="${esc(l.genre)}" data-retard="${Number(l.retard) > 0 ? Number(l.retard) : 0}"${date ? ` data-date="${esc(date)}"` : ''}${l.mail ? ` data-mail="${esc(l.mail)}"` : ''}>${l.genre === 'echeance' ? FONDS_FAIT : FONDS}`
    + `<span class="tache-in">${caseRonde(titre, l.retard > 0, false, l.genre)}<span class="corps" role="button" tabindex="0" aria-expanded="false"><span class="t">${esc(titre)}${iconeNote(l)}</span>${s ? `<span class="s">${s}</span>` : ''}</span></span></li>`;
}
const ligneFaite = (t) => `<li class="tache faite" data-faite="${esc(t.id)}"><span class="tache-in">${caseRonde(t.titre, false, true, 'tache')}<span class="corps"><span class="t">${esc(t.titre)}</span></span></span></li>`;

const R = 52, C = 2 * Math.PI * R;
/** Décalage du trait de l'anneau pour faites / total. */
export const decalage = (faites, total) => (C * (1 - (total > 0 && connu(faites) ? Math.min(1, faites / total) : 0))).toFixed(1);
const etiquetteAnneau = (faites, total) => (connu(faites) ? `${faites} ${pluriel(faites, 'tâche')} ${pluriel(faites, 'faite')} sur ${total}` : `Tâches faites : inconnu, ${total} au moins`);
function anneau(faites, total) {
  const complet = total > 0 && faites >= total;
  return `<div class="anneau${complet ? ' complet' : ''}" data-anneau role="img" aria-label="${esc(etiquetteAnneau(faites, total))}">`
    + `<svg viewBox="0 0 124 124" aria-hidden="true"><defs><linearGradient id="a4-bleu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B9BFF"/><stop offset="1" stop-color="#2A6FE0"/></linearGradient></defs>`
    + `<circle class="piste" cx="62" cy="62" r="${R}"/><circle class="jauge" cx="62" cy="62" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-cible="${decalage(faites, total)}"/></svg>`
    + `<span class="plus-un" aria-hidden="true">+1</span><div class="centre" aria-hidden="true"><span class="frac">${volet(faites)}<span class="sur">/${connu(total) ? total : '?'}</span></span><small>faites</small></div>`
    + `<div class="bravo" aria-hidden="true">${etoile()}</div></div>`;
}
const compteur = (cle, n, mot, parle) => `<div class="cpt ${cle}${n === 0 ? ' zero' : ''}" data-cpt="${cle}" role="img" aria-label="${esc(connu(n) ? parle(n) : `${mot} : inconnu`)}">${volet(n)}<span aria-hidden="true">${mot}</span></div>`;

const JOUR_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });
/** Le jour de Paris (AAAA-MM-JJ) à cet instant : sert aussi à « demain » quand la vue affichée est d'un autre jour (M-1). */
export const jourParis = (quand = new Date()) => JOUR_PARIS.format(quand);
/** Le prochain rendez-vous à heure fixe d'aujourd'hui (jour de Paris), pas encore commencé (heure de Paris). */
export function prochainRdv(rdvs, maintenant = new Date()) {
  const now = minutesDeParis(maintenant), jour = JOUR_PARIS.format(maintenant);
  return (rdvs || []).filter((e) => e && e.debut && e.debut.length > 10 && !e.journee && e.debut.slice(0, 10) === jour && minutesIso(e.debut) >= now)
    .sort((a, b) => minutesIso(a.debut) - minutesIso(b.debut))[0] || null;
}
function carteRdv(e, maintenant) {
  if (!e) return '';
  const m = minutesIso(e.debut) - minutesDeParis(maintenant);
  return `<button class="rdv arrive" style="--d:2" data-vue="rdv" aria-label="${esc(`Prochain rendez-vous : ${e.titre}, à ${hhmm(e.debut)}, ${dans(m).toLowerCase()}`)}">${pastille('agenda')}<span class="rdv-txt"><b>${esc(e.titre)}</b><small>${dans(m)}</small></span><span class="h">${hhmm(e.debut)}</span></button>`;
}

// DON1, MES4 : les alertes en clair (donnée manquante, robot en panne) derrière « À savoir (n) »
const texteManque = (m) => (typeof m === 'string' ? m : (m && (m.texte || m.message || m.titre)) || (m && m.source ? `${m.source} : pas lu` : ''));
// lot 6 (MES4) : « J'ai tout vu » sur la page À savoir garde les textes vus aujourd'hui ; la ligne bleue passe alors après la question
export const CLE_ALERTES_VUES = 'qg_alertes_vues';
export const alertesToutesVues = (alertes, jour, stockage = globalThis.localStorage) => { try { const v = JSON.parse(stockage.getItem(CLE_ALERTES_VUES) || 'null'); return !!(v && v.jour === jour && alertes.length && alertes.every((t) => v.textes.includes(t))); } catch { return false; } };
// D398 (17/12, ordre écrit de l'utilisateur) : robot en panne = bandeau ROUGE en haut de l'accueil, toujours visible (jamais caché
// derrière « À savoir », jamais marqué « vu ») ; il part tout seul quand le robot repasse au vert (api/_coeur/technique.js › pannesEcran).
const jjmm = (iso) => /^\d{4}-\d\d-\d\d/.test(String(iso || '')) ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}` : '';
export const bandeauPannes = (d) => {
  // null = journal des pannes illisible : dit en rouge aussi (jamais « aucune panne » muet) ; absent (ancienne réponse) = rien
  if (d && d.pannes_robots === null) return `<div class="bandeau-rouge" role="alert">${ic('alerte')}<div><b>État des robots illisible</b><ul><li>Un robot en panne pourrait ne pas s’afficher.</li></ul></div></div>`;
  const p = Array.isArray(d && d.pannes_robots) ? d.pannes_robots.filter((x) => x && x.robot) : [];
  if (!p.length) return '';
  // 23/12 : un robot arrêté exprès ou un état à régler n'est pas « un robot en panne » ; genre absent ou inconnu = panne
  const genre = (x) => (x.genre === 'arrete' || x.genre === 'regler' ? x.genre : 'panne');
  const n = (g) => p.filter((x) => genre(x) === g).length, [panne, arrete, regler] = ['panne', 'arrete', 'regler'].map(n);
  const que = (x) => ({ arrete: ' : arrêté exprès, raté', regler: ' : à régler,', panne: '' })[genre(x)];
  const ligne = (x) => `<li>« ${esc(x.robot)} »${jjmm(x.depuis) ? `${que(x)} depuis le ${jjmm(x.depuis)}` : que(x).replace(/,.*$/, '')}</li>`;
  const titre = panne === p.length ? (panne > 1 ? `${panne} robots en panne` : 'Robot en panne')
    : [panne && `${panne} robot${panne > 1 ? 's' : ''} en panne`, arrete && `${arrete} robot${arrete > 1 ? 's' : ''} arrêté${arrete > 1 ? 's' : ''} exprès`, regler && `${regler} point${regler > 1 ? 's' : ''} à régler`].filter(Boolean).join(', ');
  return `<div class="bandeau-rouge" role="alert">${ic('alerte')}<div><b>${titre}</b><ul>${p.map(ligne).join('')}</ul></div></div>`;
};
export const alertesDe = (d) => [...(Array.isArray(d.manque) ? d.manque : []), ...(Array.isArray(d.alertes_robots) ? d.alertes_robots : d.alertes_robots ? [d.alertes_robots] : [])].map(texteManque).filter(Boolean);

// ECR10 (capture de l’utilisateur, 13/12) : jamais une adresse mail à lire ; le nom de la personne ou de la société.
// « jean.dupont@gmail.com » → « Jean Dupont » ; « contact-serris@agence-inventee.fr » → « Agence Inventee Serris » ; « contact@x.fr » → « X ».
const ADRESSE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const GENERIQUE = /^(contact|info|infos|noreply|no|reply|ne|pas|repondre|bonjour|hello|service|services|client|clients|clientele|support|admin|mail|mails|newsletter|notification|notifications|accueil|secretariat|compta|comptabilite|facture|factures|facturation|direction|equipe|team|webmaster|postmaster|\d+)$/i;
const mots = (t) => String(t || '').split(/[._+-]+/).filter(Boolean);
const capitale = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export function nomLisible(qui) {
  const s = String(qui || '').trim();
  const avant = s.replace(/\s*<[^>]*>.*$/, '').replace(/^["']|["']$/g, '').trim(); // « Jean Dupont <jean@x.fr> » → le nom
  if (avant && !avant.includes('@')) return avant;
  const m = /([\w.+-]+)@([\w-]+(?:\.[\w-]+)+)/.exec(s);
  if (!m) return s;
  const etiquettes = m[2].split('.'); let i = Math.max(0, etiquettes.length - 2);
  if (i > 0 && /^(gouv|co|com|asso|org|net|ac)$/i.test(etiquettes[i])) i--; // impots.gouv.fr → « Impots »
  const societe = etiquettes[i];
  const local = mots(m[1]), restent = local.filter((w) => !GENERIQUE.test(w));
  const nomSociete = mots(societe).map((w) => (w.length <= 4 ? w.toUpperCase() : capitale(w))).join(' '); // nom court en capitales
  if (restent.length === local.length) return restent.map(capitale).join(' '); // une personne (prénom.nom), même chez une messagerie
  return [nomSociete, ...restent.map(capitale)].join(' ');
}
const minusculeDebut = (t) => (/^[A-ZÀ-Ý][a-zà-ÿ’']/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const cleTexte = (t) => String(t || '').toLowerCase().replace(/[«»"'’.,:;!?()·]/g, ' ').replace(/\s+/g, ' ').trim();
/** ECR10 : la question entière, une phrase qui se comprend seule (qui, quoi, quand + la question), noms à la place des adresses. */
export function phraseQuestion(q) {
  if (!q) return '';
  const net = (t) => String(t || '').replace(ADRESSE, (a) => nomLisible(a)).replace(/\bde (?=[AEIOUYÉÈÊÀÂÎÔ])/g, 'd’').replace(/\s+/g, ' ').trim(); // « de Agence » → « d’Agence »
  const titre = net(q.titre || q.texte), sous = net(q.sous);
  if (!sous) return titre;
  if (!titre || cleTexte(sous).includes(cleTexte(titre)) || (/^(mail d(e |’)|fichier reçu)/i.test(titre) && /^ce mail d(e |’)/i.test(sous))) return sous;
  if (/^fichier reçu/i.test(titre)) return `${titre}${q.objet ? ` (« ${net(q.objet)} »)` : ''} : ${minusculeDebut(sous)}`;
  if (/^mail d(e |’)/i.test(titre)) return `${titre} : ${minusculeDebut(sous)}`;
  return `« ${titre.replace(/ \?$/, '')} » : ${minusculeDebut(sous)}`;
}
/** Ce que fait un bouton, en petit sous lui (« c’est réglé… » → « C’est réglé… »). */
const ditBouton = (t) => (t ? `<small class="q-dit">${esc(String(t).charAt(0).toUpperCase() + String(t).slice(1))}</small>` : '');

/** ECR10 : sur l'accueil, qui (et l'objet) en petit, puis la question entière en grand ; Oui en bleu plein, Non en texte, chacun avec ce
 * qu'il fait en petit dessous ; « En savoir plus » ouvre les 4 éléments en grand. */
// C130 (14/12, décision de l’utilisateur : « je comprends pas les questions », puis « 1 » = Claude répond à sa place) : plus aucune
// question à l'écran ; Claude les lit et y répond lui-même (repondre_question, avec le mail). Remettre à true pour les revoir.
export const QUESTIONS_A_L_ECRAN = false;
export function questionDuJour(q) {
  if (!q) return '';
  const de = [nomLisible(q.qui) || 'Mon QG', q.objet ? `«\u00a0${q.objet}\u00a0»` : ''].filter(Boolean).join(' · ');
  const effets = [q.oui, q.non];
  const choix = (q.choix || ['Oui', 'Non']).slice(0, 2).map((c, i) => `<div class="choix-un"><button class="${i ? 'btn-texte' : 'btn-plein'}" data-choix="${esc(c)}">${esc(c)}</button>${ditBouton(effets[i])}</div>`).join('');
  return `<div class="section petite arrive" style="--d:5"><h2>Question du jour</h2></div>`
    + `<div class="carte question a4-q arrive" style="--d:5" data-q="${esc(q.id)}"><p class="q-de">${esc(de)}</p><p class="q-texte">${esc(phraseQuestion(q))}</p>${q.avertissement ? `<p class="qs">${esc(q.avertissement)}</p>` : ''}<div class="choix">${choix}</div><button class="plus-info" data-ouvrir-q>En savoir plus</button></div>`;
}

const ligneAcces = (attr, icone, nom, n) => `<button class="a-ligne" ${attr}>${pastille(icone)}<span class="nom">${nom}</span>${n === undefined ? '' : `<span class="nb">${esc(chiffre(n))}</span>`}${ic('chevD', 'chev')}</button>`;

// ---------- l'accueil ----------
/**
 * @param {any} d la vue « jour » du cœur
 * @param {{ maintenant?: Date }} [o]
 */
export function accueil(d, { maintenant = new Date(), luLe = null, retardOuvert = null } = {}) {
  d = d || {};
  const lignes = Array.isArray(d.lignes) ? d.lignes : [];
  const faitesJour = Array.isArray(d.faites_jour) ? d.faites_jour : null;
  const fait = connu(d.fait) ? Number(d.fait) : faitesJour ? faitesJour.length : null;
  const reste = lignes.length, total = reste + (fait || 0);
  const [tb, tp] = texteJournee(reste, fait, total, d.prenom);
  const fini = total > 0 && reste === 0;
  const alertes = alertesDe(d), fs = (d.fait_seul || []).length, vues = alertesToutesVues(alertes, d.aujourdhui);
  const ligneBleue = alertes.length ? `<button class="ligne-bleue arrive${vues ? ' vue' : ''}" style="--d:${vues ? 5 : 2}" data-alertes>${ic('alerte')}<span>À savoir (${alertes.length})</span></button>` : '';
  const rdvAuj = Array.isArray(d.rendez_vous) && (!d.agenda || d.agenda === 'ok') ? d.rendez_vous.length : null;
  const vide = total === 0
    ? `<div class="tout-fait">${ic('boite')}<b>Rien à faire ici</b><p>${alertes.length ? 'Rien à faire ici pour l’instant.' : 'Tout est à jour. Mon QG te prévient dès qu’il y a du nouveau.'}</p></div>` // C90 (F1) : jamais « à jour » avec une panne
    : `<div class="tout-fait"><b>Tout est fait pour aujourd’hui</b><p>${total > 1 ? `Les ${total} tâches sont cochées.` : 'La tâche est cochée.'}</p></div>`;
  return `<div class="a4${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc(d.aujourdhui || '')}" data-fait="${connu(fait) ? fait : ''}" data-total="${total}" data-prenom="${esc(d.prenom || '')}">`
    + `<div class="nav coin"><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button>`
    + `<div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button><button role="menuitem" data-vue="faire">${ic('liste')}Tout voir</button></div></div>`
    + `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}. Tes gestes partiront au retour du réseau.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span>`
    + `${luLe ? `<span class="hl-maj">${esc(luLeTexte(luLe))} · mise à jour…</span>` : ''}</div>` // M-b : vue gardée, réseau revenu
    + `<p class="date arrive">${esc(dateLongue(d.aujourdhui))}</p>`
    + `<h1 class="titre arrive">${etoile()}<span>Aujourd’hui</span></h1>`
    + bandeauPannes(d)
    + `<p class="encourage arrive"><b data-jt>${esc(tb)}</b> <span data-jp>${esc(tp)}</span></p>`
    + `<div class="journee arrive${fini ? ' fini' : ''}" style="--d:1" data-moment="${momentParis(maintenant)}"><div class="journee-haut">${anneau(fait, total)}<div class="compteurs">`
    + compteur('jour', connu(d.en_retard) ? lignes.filter((l) => !(Number(l.retard) > 0)).length : null, 'Aujourd’hui', (n) => `${n} pour aujourd’hui`)
    + compteur('retard', d.en_retard, 'En retard', (n) => `${n} en retard`)
    + compteur('attends', d.attends, 'J’attends', (n) => `J’attends ${n} ${pluriel(n, 'réponse')}`)
    + '</div></div></div>'
    + carteRdv(prochainRdv(d.rendez_vous, maintenant), maintenant)
    + (vues ? '' : ligneBleue)
    + '<div class="section arrive" style="--d:3"><h2>À faire</h2></div>'
    + `<div class="carte taches arrive${reste === 0 ? ' vide' : ''}" style="--d:4">${vide}`
    + listeAFaire(lignes, retardOuvert)
    + (faitesJour && faitesJour.length ? `<div class="faites-tete">${ic('faitseul')}<span>Faites</span></div>` : '<div class="faites-tete" hidden>' + ic('faitseul') + '<span>Faites</span></div>')
    + `<ul class="faites-liste" aria-label="Faites aujourd’hui">${(faitesJour || []).map(ligneFaite).join('')}</ul></div>`
    + '<div class="a4-cote">' // lot 8 (écran 18) : colonne de droite sur l'ordinateur ; sur le téléphone, rien ne change (display: contents)
    + (QUESTIONS_A_L_ECRAN ? questionDuJour((d.questions || [])[0]) : '') + (vues ? ligneBleue : '')
    + '<div class="section petite arrive" style="--d:6"><h2>Accès</h2></div>'
    + '<nav class="carte acces arrive" style="--d:6" aria-label="Accès">'
    + ligneAcces('data-reponses', 'mail', 'Réponses prêtes', d.reponses_pretes)
    + ligneAcces('data-attends', 'attente', 'J’attends', d.attends)
    + ligneAcces('data-vue="projets"', 'dossier', 'Dossiers', d.dossiers_en_cours) // lot 5 (DOS1, ECR11) : dossiers en cours, lus dans le cœur ; null = « ? » ; absent (vieille vue gardée) = sans nombre
    + ligneAcces('data-vue="rdv"', 'agenda', 'Agenda', rdvAuj)
    + ligneAcces('data-vue="faire"', 'liste', 'Tout voir', reste)
    + (fs ? ligneAcces('data-vue="faitseul"', 'faitseul', 'Fait seul', fs) : '')
    + '</nav></div>'
    + `<button class="plus" data-ajouter aria-label="Ajouter">${ic('plus')}</button>`
    + '<div class="tirer" aria-hidden="true"><span class="roue"></span></div>'
    + '<div class="annonce" role="status" aria-live="polite"></div></div>';
}

// lot 2 (retours de l’utilisateur, 08/12) : les retards à part, dans « En retard (n) » repliable (fermé d'office au-delà de 3, choix
// gardé sur l'appareil) ; puis 8 tâches au plus, dans l'ordre TAC8, et « Voir les N autres » qui déplie la suite sur place.
// Les tâches repliées restent dans la liste (compteurs, Annuler, cases inchangés).
export const MAX_A_FAIRE = 8, RETARD_REPLIE_AU_DELA = 3, CLE_RETARD = 'qg_retard_ouvert';
export const retardOuvertGarde = (stockage = globalThis.localStorage) => { try { const v = stockage.getItem(CLE_RETARD); return v === null ? null : v === '1'; } catch { return null; } };
export function listeAFaire(lignes, retardOuvert = null) {
  const retard = lignes.filter((l) => Number(l.retard) > 0), jour = lignes.filter((l) => !(Number(l.retard) > 0));
  const ouvert = retardOuvert == null ? retard.length <= RETARD_REPLIE_AU_DELA : retardOuvert;
  const autres = jour.length - MAX_A_FAIRE;
  return (retard.length ? `<button class="sec-retard" data-retard-bascule aria-expanded="${ouvert}">${ic('alerte')}<span class="nom">En retard</span><span class="n">${retard.length}</span>${ic('chevD', 'chev')}</button>`
    + `<ul class="liste afaire-liste retard-liste" aria-label="En retard"${ouvert ? '' : ' hidden'}>${retard.map((l) => ligneTache(l, { enRetard: true })).join('')}</ul>` : '')
    + `<ul class="liste afaire-liste jour-liste${autres > 0 ? ' repliee' : ''}" aria-label="À faire aujourd’hui">${jour.map((l, i) => (i >= MAX_A_FAIRE ? ligneTache(l).replace('<li class="ligne tache"', '<li class="ligne tache au-dela"') : ligneTache(l))).join('')}</ul>`
    + (autres > 0 ? `<button class="voir-plus" data-voir-plus>Voir ${autres === 1 ? 'l’autre' : `les ${autres} autres`}</button>` : '');
}

/** M-2 : « Lu le lundi 7 décembre à 9 h 05 » (heure de Paris), pour la vue gardée sur l'appareil. */
export function luLeTexte(iso) {
  const q = new Date(iso);
  if (Number.isNaN(q.getTime())) return '';
  const m = minutesDeParis(q);
  return `Lu le ${dateLongue(jourParis(q)).toLowerCase()} à ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Chargement : la forme de l'accueil en gris pâle, sans chiffre (jamais un faux 0). */
export function squeletteAccueil() {
  const l = (w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span><span class="sq" style="width:${w - 90}px;height:16px;margin-top:6px"></span></span></div>`;
  return '<div class="a4 charge" aria-busy="true" aria-label="Chargement"><p class="date"><span class="sq" style="width:150px;height:19px"></span></p>'
    + '<h1 class="titre"><span class="sq" style="width:210px;height:34px"></span></h1>'
    + '<div class="journee"><div class="journee-haut"><span class="sq sq-anneau"></span><div class="compteurs">'
    + [0, 1, 2].map(() => '<div class="cpt"><i class="sq sq-chiffre"></i><span class="sq" style="width:110px;height:16px"></span></div>').join('')
    + '</div></div></div><div class="section"><span class="sq" style="width:96px;height:22px"></span></div>'
    + `<div class="carte">${[200, 160, 220].map(l).join('')}</div></div>`;
}
/** Erreur de lecture : le message en clair (DON1) et « Réessayer ». */
export const etatErreur = (message) => `<div class="a4"><div class="etat" role="alert"><span class="rond-etat">${ic('alerte')}</span><h2>Je n’arrive pas à lire tes données</h2><p>${esc(message || 'Ce n’est pas toi. Vérifie le réseau, puis réessaie.')}</p><button class="btn-plein reessayer" data-reessayer>${ic('actualiser')}Réessayer</button></div></div>`;

// ---------- réglages de l'appareil (qg_reglages) ----------
/** Classes posées sur <html> d'après qg_reglages et la taille du texte (grand dès 22 px de base, ECR15). */
export function classesReglages(reg, taillePx) {
  const r = reg || {};
  return { grand: taillePx >= 22, contraste: !!r.contraste, sombre: r.apparence === 'sombre', clair: r.apparence === 'clair', reduit: r.anim === 'reduites' };
}
/** Taille du texte ramenée au cran le plus proche (100, 150 ou 200 %) ; illisible = 100 (lot 7, même règle que la page Réglages). */
export const tailleCran = (v) => { const n = Number(v); return !(n > 0) ? 100 : [100, 150, 200].reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); };
export function appliquerReglages(doc = document) {
  let reg = {};
  try { reg = JSON.parse(localStorage.getItem('qg_reglages') || '{}') || {}; } catch { reg = {}; }
  const html = doc.documentElement;
  const cran = tailleCran(reg.taille); // lot 7 : même cran que la page Réglages (100, 150 ou 200 %)
  html.style.fontSize = cran > 100 ? `${Math.round(cran * 17 / 100)}px` : ''; // retour à 100 % : la taille de l'iPhone
  const taille = parseFloat(getComputedStyle(html).fontSize) || 17;
  for (const [k, v] of Object.entries(classesReglages(reg, taille))) html.classList.toggle(k, v);
  html.classList.toggle('hors-ligne', typeof navigator !== 'undefined' && navigator.onLine === false);
}
/** Les animations sont permises (ni l'iPhone ni l'appli ne demandent moins de mouvement). */
export const doux = () => typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('reduit');
// lot 8 (ECR19, C75) : la colonne de droite de l'ordinateur ne montre qu'une fiche à la fois (tâche, attente, dossier, question) ;
// chaque fiche s'inscrit ici ; Échap, « Retour » et le changement de page ferment celle qui est ouverte, quel que soit son type
const FICHES = new Map();
export const inscrireFiche = (nom, fermer, ligne = () => null) => { FICHES.set(nom, { fermer, ligne }); };
export const fermerFiches = ({ sauf = [], focus = false } = {}) => { for (const [nom, { fermer }] of FICHES) if (!sauf.includes(nom)) fermer({ focus }); };
// relecture du lot 8 : une ligne cochée ou sortie de la liste ferme sa fiche (sinon un 2e « faite » partirait de la fiche)
export const fermerFichesDe = (li) => {
  for (const { fermer, ligne } of FICHES.values()) { const l = ligne(); if (l && li && (l === li || (l.dataset && l.dataset.id && l.dataset.id === li.dataset.id))) fermer({ focus: false }); }
};
export const colonneDroite = () => typeof matchMedia === 'function' && matchMedia('(min-width: 1000px)').matches;
// le mode (colonne de droite ou page entière) est choisi à l'ouverture : passer d'un côté à l'autre des 1 000 px ferme les fiches ;
// C80 (ECR19, ECR20 point 7) : comme Échap ou ✕, le focus clavier revient sur la ligne qui avait ouvert la fiche,
// seulement s'il était dans la fiche ou nulle part (body) : jamais volé à un autre endroit de la page (relecture C80, F6)
const focusDansFiche = () => { const a = document.activeElement; return !a || a === document.body || !!(a.closest && a.closest('.fiche4')); };
if (typeof matchMedia === 'function') matchMedia('(min-width: 1000px)').addEventListener?.('change', () => fermerFiches({ focus: focusDansFiche() }));

// ---------- gestes hors ligne : gardés sur l'appareil, envoyés au retour du réseau (ECR20) ----------
const CLE_FILE = 'qg_file';
export function mettreEnFile(corps, stockage = globalThis.localStorage) {
  try { const f = JSON.parse(stockage.getItem(CLE_FILE) || '[]'); f.push(corps); stockage.setItem(CLE_FILE, JSON.stringify(f.slice(-50))); return true; } catch { return false; }
}
/** M-4 : envoi qui survit à la page (keepalive) ; la file seulement sans réseau, en panne, 401 ou 5xx (jamais envoyé ET en file). */
export const envoyerOuFile = (url, corps) => (navigator.onLine === false ? Promise.resolve(mettreEnFile(corps))
  : fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin', keepalive: true })
    .then((r) => { if (r.status === 401 || r.status >= 500) mettreEnFile(corps); }, () => mettreEnFile(corps)));
const lireFile = (stockage) => { try { const f = JSON.parse(stockage.getItem(CLE_FILE) || '[]'); return Array.isArray(f) ? f : []; } catch { return []; } };
/**
 * Envoie la file dans l'ordre. Un geste refusé par le serveur (4xx, sauf 401) en est retiré. Au premier 401, panne réseau
 * ou 5xx, on s'arrête (F-4, F-5) : ce geste et les suivants restent, dans l'ordre, devant ceux ajoutés pendant l'envoi.
 */
export async function viderFile(envoyer, stockage = globalThis.localStorage) {
  const f = lireFile(stockage);
  if (!f.length) return 0;
  stockage.setItem(CLE_FILE, '[]');
  let n = 0;
  for (let i = 0; i < f.length; i++) {
    try { await envoyer(f[i]); n++; } catch (e) {
      const st = Number(e && e.status);
      if (st >= 400 && st < 500 && st !== 401) continue; // refusé pour de bon : on ne le renvoie plus
      try { stockage.setItem(CLE_FILE, JSON.stringify([...f.slice(i), ...lireFile(stockage)].slice(-50))); } catch { /* plein */ }
      break;
    }
  }
  return n;
}

// ---------- M5, F-6 : la dernière vue « jour » lue, gardée 3 jours au plus avec sa date de lecture ----------
const CLE_JOUR = 'qg_dernier_jour', TROIS_JOURS = 3 * 864e5;
export const oublierJour = (stockage = globalThis.localStorage) => { try { stockage.removeItem(CLE_JOUR); } catch { /* rien */ } };
export const garderJour = (d, stockage = globalThis.localStorage, lu = new Date()) => { try { stockage.setItem(CLE_JOUR, JSON.stringify({ lu: lu.toISOString(), d })); } catch { /* plein : tant pis */ } };
/** { d, lu } ou null (absente, illisible, sans date ou lue il y a plus de 3 jours : alors effacée). */
export function dernierJour(stockage = globalThis.localStorage, maintenant = Date.now()) {
  let x = null;
  try { x = JSON.parse(stockage.getItem(CLE_JOUR) || 'null'); } catch { x = null; }
  const age = x && x.d && x.lu ? maintenant - new Date(x.lu).getTime() : NaN;
  if (age >= 0 && age <= TROIS_JOURS) return x;
  if (x) oublierJour(stockage);
  return null;
}
// Ouverture rapide (13/12, retour de l’utilisateur : « l'ouverture prend au moins 20 secondes ») : la journée gardée s'affiche tout de suite si elle
// est d'aujourd'hui (jour de l'appareil), puis la lecture du serveur la remplace. Les gestes faits depuis (Fait, Plus tard, Effacer…)
// sont notés avec leur heure : appliqués à toute vue lue AVANT eux (gardée ou lecture partie avant le geste), jamais une tâche
// cochée qui revient. Une lecture partie après un geste le contient déjà : la note est alors oubliée.
const CLE_GESTES = 'qg_gestes_jour';
const pad2 = (n) => String(n).padStart(2, '0');
export const jourAppareil = (q = new Date()) => `${q.getFullYear()}-${pad2(q.getMonth() + 1)}-${pad2(q.getDate())}`;
export const gestesNotes = (stockage = globalThis.localStorage) => { try { const g = JSON.parse(stockage.getItem(CLE_GESTES) || '[]'); return Array.isArray(g) ? g : []; } catch { return []; } };
const ecrireGestes = (g, stockage) => { try { stockage.setItem(CLE_GESTES, JSON.stringify(g.slice(-100))); } catch { /* plein */ } };
/** Note un geste réussi sur une ligne : fait = elle passe dans « Faites », sinon elle quitte seulement la liste. */
export function noterGeste(id, fait, stockage = globalThis.localStorage, quand = Date.now()) {
  if (id == null || id === '') return;
  ecrireGestes([...gestesNotes(stockage).filter((x) => x.id !== String(id)), { id: String(id), fait: !!fait, quand }], stockage);
}
/** « Annuler » : la ligne revient, sa note part. */
export const oublierGeste = (id, stockage = globalThis.localStorage) => ecrireGestes(gestesNotes(stockage).filter((x) => x.id !== String(id)), stockage);
/** Les notes plus anciennes qu'une lecture réussie ne servent plus (cette lecture les contient). */
export const oublierGestesAvant = (t, stockage = globalThis.localStorage) => ecrireGestes(gestesNotes(stockage).filter((x) => Number(x.quand) >= t), stockage);
/** La vue « jour » corrigée des gestes notés depuis `depuis` (ms) : lignes retirées, faites ajoutées, compteurs justes. */
export function avecGestes(d, gestes, depuis = 0) {
  const g = new Map((gestes || []).filter((x) => x && Number(x.quand) >= depuis).map((x) => [String(x.id), x]));
  const lignes = Array.isArray(d && d.lignes) ? d.lignes : [];
  const parties = lignes.filter((l) => g.has(String(l.id)));
  if (!parties.length) return d;
  const faites = parties.filter((l) => g.get(String(l.id)).fait);
  return { ...d, lignes: lignes.filter((l) => !g.has(String(l.id))),
    en_retard: connu(d.en_retard) ? Math.max(0, Number(d.en_retard) - parties.filter((l) => Number(l.retard) > 0).length) : d.en_retard,
    fait: connu(d.fait) ? Number(d.fait) + faites.length : d.fait,
    faites_jour: Array.isArray(d.faites_jour) ? [...d.faites_jour, ...faites] : d.faites_jour };
}
/** La journée gardée, seulement si elle est d'aujourd'hui (jour de l'appareil), corrigée des gestes notés depuis sa lecture. */
export function journeeGardeeDuJour(stockage = globalThis.localStorage, maintenant = new Date()) {
  const x = dernierJour(stockage, maintenant.getTime());
  if (!x || !x.d || x.d.aujourdhui !== jourAppareil(maintenant)) return null;
  return { lu: x.lu, d: avecGestes(x.d, gestesNotes(stockage), new Date(x.lu).getTime()) };
}
/** Le geste envoyé au cœur → la note à prendre : { fait } (la ligne quitte la liste), 'oublier' (Annuler) ou null (rien). */
export function noteDuGeste(corps, aujourdhui) {
  const a = corps && corps.action;
  if (!corps || !corps.id) return null;
  if (a === 'annuler') return 'oublier';
  if (a === 'faite' || a === 'faite_attente') return { fait: true };
  if (['relance_reponse', 'effacer', 'relance_abandon', 'relance_faite'].includes(a)) return { fait: false };
  if ((a === 'deplacer' || a === 'relance_reporter') && (!corps.date || !aujourdhui || String(corps.date) > aujourdhui)) return { fait: false };
  return null;
}

// ---------- effets (dans une page seulement) ----------
/** À l'ouverture : les chiffres comptent de 0 à N en 600 ms pendant que l'anneau se remplit. */
export function compter(v, n) {
  const b = v.querySelector('.nv');
  if (!doux() || !n) { b.textContent = String(n); return; }
  const t0 = performance.now();
  const pas = (t) => { const k = Math.min(1, (t - t0) / 600); b.textContent = String(Math.max(1, Math.round(n * (1 - Math.pow(1 - k, 3))))); if (k < 1) requestAnimationFrame(pas); };
  requestAnimationFrame(pas);
}
export function animerOuverture(racine) {
  // relecture d'un accueil déjà affiché (journée gardée puis serveur) : rien ne remonte ni ne recompte, l'écran ne saute pas
  if (racine.classList.contains('sans-entree')) { racine.querySelectorAll('[data-cible]').forEach((c) => { c.style.transition = 'none'; c.style.strokeDashoffset = c.dataset.cible; }); return; }
  requestAnimationFrame(() => setTimeout(() => {
    racine.querySelectorAll('[data-cible]').forEach((c) => { c.style.strokeDashoffset = c.dataset.cible; });
    racine.querySelectorAll('.volet[data-n]').forEach((v) => compter(v, Number(v.dataset.n)));
  }, doux() ? 250 : 0));
}
/** Un chiffre tourne comme un volet vers sa nouvelle valeur. */
export function tourner(v, val) {
  if (!v) return;
  const nv = v.querySelector('.nv');
  if (nv.textContent === String(val)) return;
  v.querySelector('.av').textContent = nv.textContent; nv.textContent = String(val); v.dataset.n = String(val);
  v.classList.remove('tourne'); void v.offsetWidth; if (doux()) v.classList.add('tourne');
}
/** Petite fête : étincelles fines autour de l'anneau, 1,5 s au plus, jamais sur le texte ; rien si moins d'animations. */
export function fete(racine) {
  if (!doux()) return;
  const an = racine.querySelector('[data-anneau]');
  if (!an) return;
  const r = an.getBoundingClientRect(), x0 = r.left + r.width / 2 + scrollX, y0 = r.top + r.height / 2 + scrollY;
  const coul = ['#F2A91A', '#2E9E62', '#2A6FE0'];
  for (let i = 0, n = 22; i < n; i++) {
    const c = document.createElement('span'); c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
    c.style.background = coul[i % 3]; c.style.left = (x0 - 2) + 'px'; c.style.top = (y0 - 5) + 'px';
    if (i % 3 === 0) { c.style.width = '6px'; c.style.height = '6px'; c.style.borderRadius = '50%'; }
    document.body.appendChild(c);
    const ang = (i / n) * Math.PI * 2, d1 = 54 + (i % 3) * 4, d2 = d1 + 6, rot = (i * 47) % 360;
    c.animate([{ transform: 'translate(0,0) rotate(0) scale(.4)', opacity: 0 },
      { transform: `translate(${Math.cos(ang) * d1}px,${Math.sin(ang) * d1}px) rotate(${rot}deg) scale(1)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${Math.cos(ang) * d2}px,${Math.sin(ang) * d2 + 10}px) rotate(${rot + 90}deg) scale(.8)`, opacity: 0 }],
    { duration: 1300 + (i % 4) * 50, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).onfinish = () => c.remove();
  }
}
const annoncer = (racine, texte) => { const a = racine.querySelector('.annonce'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = texte; }, 30); } };

/** Après un changement (Fait, Annuler, Plus tard) : anneau, volets, phrase, teinte verte ; renvoie le nombre restant. */
export function majJournee(racine, { plus = 0, retardEnMoins = 0, totalEnMoins = 0 } = {}) {
  const reste = racine.querySelectorAll('.afaire-liste > .tache:not(.faite):not(.partie)').length;
  const faitAvant = racine.dataset.fait === '' ? null : Number(racine.dataset.fait);
  const fait = faitAvant == null ? null : Math.max(0, faitAvant + plus);
  const total = Math.max(0, Number(racine.dataset.total) - totalEnMoins);
  racine.dataset.total = String(total);
  if (fait != null) racine.dataset.fait = String(fait);
  const an = racine.querySelector('[data-anneau]');
  if (an) {
    an.setAttribute('aria-label', etiquetteAnneau(fait, total));
    const j = an.querySelector('.jauge'); j.style.strokeDashoffset = decalage(fait, total);
    if (fait != null) tourner(an.querySelector('.volet'), fait);
    const sur = an.querySelector('.sur'); if (sur) sur.textContent = '/' + total;
    const complet = total > 0 && reste === 0;
    j.classList.toggle('verte', complet);
    clearTimeout(an._t); if (complet) an._t = setTimeout(() => an.classList.add('complet'), doux() ? 700 : 0); else an.classList.remove('complet');
  }
  racine.querySelector('.journee')?.classList.toggle('fini', total > 0 && reste === 0);
  const [tb, tp] = texteJournee(reste, fait, total, racine.dataset.prenom);
  const jt = racine.querySelector('[data-jt]'), jp = racine.querySelector('[data-jp]');
  if (jt) jt.textContent = tb; if (jp) jp.textContent = tp;
  const cj = racine.querySelector('[data-cpt="jour"]'), vj = cj && cj.querySelector('.volet[data-n]'); if (vj) { const n = racine.querySelectorAll('.jour-liste > .tache:not(.faite):not(.partie)').length; if (String(n) !== vj.dataset.n) tourner(vj, n); cj.classList.toggle('zero', n === 0); cj.setAttribute('aria-label', `${n} pour aujourd’hui`); }
  const rt = racine.querySelector('[data-cpt="retard"]'), v = rt && rt.querySelector('.volet[data-n]');
  if (v && retardEnMoins) { const n = Math.max(0, Number(v.dataset.n) - retardEnMoins); tourner(v, n); rt.classList.toggle('zero', n === 0); rt.setAttribute('aria-label', `${n} en retard`); }
  racine.querySelector('.carte.taches')?.classList.toggle('vide', reste === 0);
  const sr = racine.querySelector('[data-retard-bascule]');
  if (sr) { const k = racine.querySelectorAll('.retard-liste > .tache:not(.faite):not(.partie)').length; sr.querySelector('.n').textContent = String(k); sr.hidden = k === 0; }
  // « Voir les N autres » recompté : toujours 8 tâches visibles tant que la liste est repliée (relecture DA, 09/12)
  const jl = racine.querySelector('.jour-liste.repliee');
  if (jl) {
    const vivantes = [...jl.querySelectorAll(':scope > .tache:not(.faite):not(.partie)')];
    vivantes.forEach((li, i) => li.classList.toggle('au-dela', i >= MAX_A_FAIRE));
    const n = vivantes.length - MAX_A_FAIRE, vp = racine.querySelector('[data-voir-plus]');
    if (vp) { if (n > 0) vp.textContent = `Voir ${n === 1 ? 'l’autre' : `les ${n} autres`}`; else { vp.remove(); jl.classList.remove('repliee'); } }
  }
  return reste;
}

/** Cocher sur l'accueil : rebond, éclair vert, la ligne glisse dans « Faites », l'anneau et les chiffres avancent, +1, l'étoile saute. */
export function cocher(li) {
  li.classList.remove('ouverte'); li.querySelector('.pli')?.remove(); li.querySelector('.corps')?.setAttribute('aria-expanded', 'false');
  const racine = li.closest('.a4'), c = li.querySelector('.case');
  li.classList.add('faite', 'eclair');
  c.classList.remove('rebond'); void c.offsetWidth; c.classList.add('rebond'); c.setAttribute('aria-pressed', 'true');
  setTimeout(() => li.classList.remove('eclair'), 560);
  const retard = Number(li.dataset.retard) > 0 ? 1 : 0;
  const reste = racine.querySelectorAll('.afaire-liste > .tache:not(.faite):not(.partie)').length;
  clearTimeout(li._t1); clearTimeout(li._t2);
  // les minuteurs restent sur la ligne : « Annuler » les arrête (decocher) ; une ligne décochée entre-temps ne bouge plus
  li._t1 = setTimeout(() => {
    if (!li.classList.contains('faite')) return;
    li.classList.add('part');
    li._t2 = setTimeout(() => {
      if (!li.classList.contains('faite')) return;
      const faites = racine.querySelector('.faites-liste'), tete = racine.querySelector('.faites-tete');
      li.classList.remove('part', 'glisse-d', 'glisse-g', 'arme'); li.querySelector('.tache-in').style.transform = '';
      if (faites) { faites.prepend(li); if (tete) tete.hidden = false; }
      // dans « Faites », la case remet à faire (même geste que les lignes déjà faites à l'ouverture)
      li.dataset.faite = li.dataset.id; c.setAttribute('aria-label', etiquetteCase(li.querySelector('.t')?.textContent || '', true));
      li._compte = true;
      majJournee(racine, { plus: 1, retardEnMoins: retard });
      if (doux()) {
        racine.querySelector('.titre .etoile')?.animate([{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(1.2) rotate(12deg)', offset: 0.45 }, { transform: 'scale(1) rotate(0)' }], { duration: 350, easing: 'cubic-bezier(.3,1.4,.5,1)' });
        racine.querySelector('.plus-un')?.animate([{ transform: 'translate(-50%,0)', opacity: 0 }, { transform: 'translate(-50%,-6px)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-16px)', opacity: 0 }], { duration: 700, easing: 'ease-out' });
      }
      if (reste === 0) setTimeout(() => fete(racine), 500);
      annoncer(racine, reste === 0 ? 'Tout est fait.' : `Fait. Encore ${reste}.`);
    }, doux() ? 420 : 0);
  }, doux() ? 600 : 0);
  return reste;
}
/** Annuler un Fait : la ligne revient dans « À faire », les chiffres reculent. */
export function decocher(li, liste) {
  const racine = liste && liste.closest('.a4');
  if (!racine) return;
  clearTimeout(li._t1); clearTimeout(li._t2);
  const compte = !!li._compte; li._compte = false; // les chiffres n'avaient avancé que si la ligne était arrivée dans « Faites »
  li.classList.remove('faite', 'part', 'eclair'); li.querySelector('.tache-in').style.transform = '';
  delete li.dataset.faite; delete li.dataset.envoi;
  const c = li.querySelector('.case');
  if (c) { c.setAttribute('aria-pressed', 'false'); c.setAttribute('aria-label', etiquetteCase(li.querySelector('.t')?.textContent || '', false, li.dataset.genre)); }
  if (li.parentElement !== liste) liste.prepend(li);
  li.classList.add('revient');
  const tete = racine.querySelector('.faites-tete'); if (tete && !racine.querySelector('.faites-liste > .tache')) tete.hidden = true;
  majJournee(racine, compte ? { plus: -1, retardEnMoins: Number(li.dataset.retard) > 0 ? -1 : 0 } : {});
}

/**
 * Gestes de l'accueil : menu « … », balayage d'une tâche (droite = Fait, gauche = Plus tard, seuil 35 % de la largeur),
 * tirer vers le bas pour actualiser, réseau.
 * @param {HTMLElement} racine @param {{ fait: (li: HTMLElement) => void, plusTard: (li: HTMLElement) => void, actualiser: () => Promise<void> | void }} f
 */
export function brancherAccueil(racine, f) {
  const menu = racine.querySelector('.menu'), bouton = racine.querySelector('.ouvrir-menu');
  const fermerMenu = () => { menu.classList.remove('vu'); bouton.setAttribute('aria-expanded', 'false'); };
  bouton.onclick = (e) => { e.stopPropagation(); const vu = menu.classList.toggle('vu'); bouton.setAttribute('aria-expanded', String(vu)); if (vu) menu.querySelector('button')?.focus(); };
  racine.addEventListener('click', (e) => { if (menu.classList.contains('vu') && !e.target.closest('.menu')) fermerMenu(); });
  racine.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('vu')) { fermerMenu(); bouton.focus(); } });
  menu.querySelector('[data-actualiser]').onclick = async () => { fermerMenu(); await actualiser(); };
  // « En retard (n) » se replie ou se déplie (choix gardé sur l'appareil) ; « Voir les N autres » déplie la suite sur place
  const sr = racine.querySelector('[data-retard-bascule]');
  if (sr) sr.onclick = () => { const l = racine.querySelector('.retard-liste'), ouvert = l.hidden; l.hidden = !ouvert; sr.setAttribute('aria-expanded', String(ouvert)); try { localStorage.setItem(CLE_RETARD, ouvert ? '1' : '0'); } catch { /* rien */ } };
  const vp = racine.querySelector('[data-voir-plus]');
  if (vp) vp.onclick = () => { const l = racine.querySelector('.jour-liste'); l.classList.remove('repliee'); vp.remove(); l.querySelector(':scope > .tache.au-dela .corps')?.focus?.(); };
  const actualiser = async () => {
    const ind = racine.querySelector('.tirer'); ind.style.opacity = '1'; ind.classList.add('tourne');
    try { await f.actualiser(); } finally { ind.style.opacity = '0'; ind.classList.remove('tourne'); }
  };
  // balayage d'une ligne
  let gl = null, glClic = false;
  racine.addEventListener('pointerdown', (e) => {
    const ti = e.target.closest('.afaire-liste .tache-in');
    if (!ti || e.button > 0 || e.target.closest('.case')) return;
    if (!document.body.classList.contains('v-jour') && departBord({ x: e.clientX, type: e.pointerType, doux: doux() })) return; // C80 : bande du retour (public/bord.js)
    const li = ti.closest('.tache');
    if (li.classList.contains('faite') || li.classList.contains('partie') || li.dataset.envoi) return; // un geste déjà parti ne repart pas
    gl = { ti, li, x0: e.clientX, y0: e.clientY, dx: 0, actif: false, arme: false, id: e.pointerId };
  });
  racine.addEventListener('pointermove', (e) => {
    if (!gl) return;
    const dx = e.clientX - gl.x0, dy = e.clientY - gl.y0;
    if (!gl.actif) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) { gl.actif = true; try { gl.ti.setPointerCapture(gl.id); } catch { /* rien */ } } else { if (Math.abs(dy) > 10) gl = null; return; }
    }
    gl.dx = dx;
    const genre = gl.li.dataset.genre;
    const droite = dx > 0 && (genre === 'tache' || genre === 'echeance'); // Fait par balayage : tâches et échéances (Annuler possible)
    const gauche = dx < 0 && genre !== 'echeance'; // Plus tard : jamais pour une échéance (sa date butoir ne bouge pas)
    gl.li.classList.toggle('glisse-d', droite); gl.li.classList.toggle('glisse-g', gauche);
    const effectif = (dx > 0 && !droite) || (dx < 0 && !gauche) ? 0 : dx;
    if (doux()) gl.ti.style.transform = `translateX(${effectif}px)`;
    const arme = Math.abs(effectif) >= gl.ti.offsetWidth * 0.35;
    if (arme !== gl.arme) { gl.arme = arme; gl.li.classList.toggle('arme', arme); if (arme && navigator.vibrate) navigator.vibrate(6); }
    glClic = true;
  });
  const finGlisse = () => {
    if (!gl) return;
    const g = gl; gl = null;
    if (!g.actif) return;
    setTimeout(() => { glClic = false; }, 0);
    const remettre = () => { g.li.classList.remove('glisse-d', 'glisse-g', 'arme'); g.ti.style.transform = ''; };
    if (!g.arme) { g.ti.classList.add('retour-elastique'); g.ti.style.transform = ''; setTimeout(() => { g.ti.classList.remove('retour-elastique'); remettre(); }, doux() ? 360 : 0); return; }
    const droite = g.dx > 0, w = g.ti.offsetWidth;
    const agir = () => { if (droite) { remettre(); f.fait(g.li); } else f.plusTard(g.li); };
    if (doux()) { g.ti.classList.add('retour-elastique'); g.ti.style.transform = `translateX(${droite ? w : -w}px)`; setTimeout(() => { g.ti.classList.remove('retour-elastique'); agir(); }, 260); } else agir();
  };
  racine.addEventListener('pointerup', finGlisse);
  racine.addEventListener('pointercancel', () => { if (gl) { gl.li.classList.remove('glisse-d', 'glisse-g', 'arme'); gl.ti.style.transform = ''; gl = null; } });
  racine.addEventListener('click', (e) => { if (glClic) { glClic = false; e.stopPropagation(); e.preventDefault(); } }, true);
  // tirer vers le bas pour actualiser (en haut de la page seulement)
  let tir = null;
  const ind = racine.querySelector('.tirer');
  // relecture C80 (F4) : un doigt posé dans la bande du retour (hors accueil) ne tire pas aussi pour actualiser
  const bordTir = (e) => !document.body.classList.contains('v-jour') && departBord({ x: e.touches[0].clientX, type: 'touch', doux: doux() });
  racine.addEventListener('touchstart', (e) => { if (scrollY <= 0 && !gl && !document.querySelector('#feuille:not([hidden])') && !bordTir(e)) tir = { y0: e.touches[0].clientY, p: 0, arme: false }; }, { passive: true });
  racine.addEventListener('touchmove', (e) => {
    if (!tir || gl) return;
    const dy = e.touches[0].clientY - tir.y0;
    if (dy < 8 && tir.p === 0) return;
    tir.p = Math.max(0, Math.min(110, dy * 0.5));
    ind.style.opacity = String(Math.min(1, tir.p / 64));
    if (doux()) ind.style.transform = `translateY(${tir.p}px)`;
    if (tir.p >= 64 && !tir.arme) { tir.arme = true; if (navigator.vibrate) navigator.vibrate(6); }
  }, { passive: true });
  racine.addEventListener('touchend', async () => {
    if (!tir) return;
    const arme = tir.arme; tir = null; ind.style.transform = '';
    if (arme) await actualiser(); else ind.style.opacity = '0';
  });
  const reseau = () => document.documentElement.classList.toggle('hors-ligne', navigator.onLine === false);
  if (!brancherAccueil.reseau) { addEventListener('online', reseau); addEventListener('offline', reseau); brancherAccueil.reseau = true; }
  reseau();
  // façon Things (08/12) : toucher une ligne (hors case) la déplie en carte ; les actions de la carte passent par f.agirCarte
  if (f.carte) {
    racine.addEventListener('click', (e) => {
      const b = e.target.closest('.pli [data-p]');
      if (b) { e.stopPropagation(); e.preventDefault(); f.agirCarte(b); return; }
      if (e.target.closest('.pli')) { e.stopPropagation(); return; } // un lien de la note s'ouvre, rien d'autre
      const corps = e.target.closest('.afaire-liste .corps');
      if (corps) { e.stopPropagation(); f.carte(corps.closest('.tache')); }
    }, true);
    racine.addEventListener('keydown', (e) => { const corps = e.target.closest && e.target.closest('.afaire-liste .corps'); if (corps && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); f.carte(corps.closest('.tache')); } });
  }
  animerOuverture(racine);
}

// 03/12 (Franck) : certaines réponses n'arrivent jamais par mail : elles sont déposées sur un site (impots.gouv, Ameli,
// AG2R, CAF, Urssaf, ANTAI…). Deux cas, une tâche claire à chaque fois (jamais en double : source_id) :
//   A. un mail « nouveau message / document disponible dans votre espace » arrive d'un de ces organismes et une attente
//      est ouverte avec lui → tâche « Lire sur <site> la réponse : … » (l'attente est repoussée de 5 jours ouvrés, REL11) ;
//   B. une attente envers un de ces organismes arrive à sa date sans réponse → tâche « Vérifier sur <site> : … »
//      au lieu d'une relance par mail qui ne sert à rien (l'attente est repoussée de 5 jours ouvrés, REL11).
import { ajouterJoursOuvres } from './dates.js';
import { TRI } from '../_config.js';
import { prochaineRelanceParDefaut } from './regles.js'; // REL11 : 5 jours ouvrés, fériés compris, comme une relance

const COMMUNS = [
  { nom: 'impots.gouv', url: 'https://www.impots.gouv.fr', adr: /dgfip|impots\.gouv/i, mots: /imp[oô]ts?\b|dgfip|\bsip\b|\bsie\b|fisc|taxe/i },
  { nom: 'Ameli', url: 'https://assure.ameli.fr', adr: /ameli|assurance-maladie/i, mots: /ameli|cpam|s[ée]curit[ée] sociale/i },
  { nom: 'la CAF', url: 'https://caf.fr', adr: /caf\.fr/i, mots: /\bcaf\b/i },
  { nom: 'l’ANTAI', url: 'https://www.antai.gouv.fr', adr: /antai/i, mots: /antai|amende|contravention|avis de contravention/i }
];
// C88 (IND1) : organismes propres à l'utilisateur (assureur, caisse…), lus dans config/tri.json › sitesReponse. L'ordre compte
// (le premier qui reconnaît l'attente gagne) : un organisme du réglage passe avant les organismes communs, ou juste avant celui
// que nomme sa clé « avant » (ancienne place gardée pour les réglages de Franck).
/** @param {any[]} communs @param {any[]} reglage */
export function ordreSites(communs, reglage) {
  const ok = (reglage || []).filter((x) => x && x.nom && x.url && x.adr instanceof RegExp && x.mots instanceof RegExp);
  const out = [...ok.filter((x) => !communs.some((c) => c.nom === x.avant))];
  for (const c of communs) out.push(...ok.filter((x) => x.avant === c.nom), c);
  return out.map(({ avant, ...s }) => s);
}
export const SITES = ordreSites(COMMUNS, TRI.sitesReponse);

const AVIS = /(nouveau|un) (message|document|courrier)|messagerie s[ée]curis[ée]e|disponible dans votre espace|(consulter|connectez-vous [àa]) votre espace|r[ée]ponse .{0,40}(espace|en ligne)/i;

export const siteDeMail = (de) => SITES.find((s) => s.adr.test(String(de || ''))) || null;
export const estAvisSite = (mail) => !!siteDeMail(mail && mail.de) && AVIS.test(`${mail.objet || ''} ${mail.texte || ''}`);
export function siteDeAttente(a) {
  const adresses = (a.destinataires || []).join(' ');
  return SITES.find((s) => s.adr.test(adresses) || s.mots.test(`${a.contact || ''} ${a.objet || ''}`)) || null;
}
const court = (s, n = 60) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

// A. k : le cœur ; mail : { id, de, objet, texte, lien }. Renvoie les tâches créées.
export async function avisDeSite(k, mail, aujourdhui) {
  if (!estAvisSite(mail)) return [];
  const site = /** @type {NonNullable<ReturnType<typeof siteDeMail>>} */ (siteDeMail(mail.de)); // non nul : estAvisSite
  const ouvertes = (await k.base.lire('qg_relances', { statut: 'ouverte' })).filter((a) => a.genre === 'attente' && siteDeAttente(a) === site);
  const faites = [];
  for (const a of ouvertes) {
    const r = await k.creerTache({
      titre: `Lire sur ${site.nom} la réponse : ${court(a.objet)}`, detail: `${site.url} · mail « ${court(mail.objet, 80)} »`,
      date: aujourdhui, source: 'site', source_id: `site:${mail.id}:${a.id}`, mail_lien: mail.lien || null, dossier_id: a.dossier_id || null
    });
    if (r.tache && r.action !== 'maj') { await k.reporterRelance(a.id, prochaineRelanceParDefaut(aujourdhui)); faites.push(r.tache.titre); }
  }
  return faites;
}

// B. Attentes arrivées à leur date envers un site : une tâche « Vérifier sur… » par échéance.
export async function verifierSites(k, aujourdhui) {
  const dues = (await k.base.lire('qg_relances', { statut: 'ouverte' })).filter((a) => a.genre === 'attente' && a.prochaine && a.prochaine <= aujourdhui);
  const faites = [];
  for (const a of dues) {
    const site = siteDeAttente(a);
    if (!site) continue;
    const r = await k.creerTache({
      titre: `Vérifier sur ${site.nom} : ${court(a.objet)}`, detail: `${site.url} · pas de réponse par mail, elle est peut-être déposée sur le site`,
      date: aujourdhui, source: 'site', source_id: `verifier:${a.id}:${a.prochaine}`, dossier_id: a.dossier_id || null
    });
    if (r.tache && r.action !== 'maj') { await k.reporterRelance(a.id, prochaineRelanceParDefaut(aujourdhui)); faites.push(r.tache.titre); }
  }
  return faites;
}

// C. 03/12 soir (Franck, exemple du syndic YS Immobilier) : n'importe quel expéditeur qui annonce un document déposé sur son
// extranet / espace en ligne (syndic, agence, banque, assurance…) → tâche « Récupérer le document … » dans 3 jours ouvrés
// (pas aujourd'hui : Franck l'a vu, ce n'est pas urgent ; mais il ne doit pas être oublié). Mon QG ne se connecte pas au site
// (pas d'identifiants) : la tâche donne le lien. Jamais en double (source_id).
const DOC_DEPOSE = /nouveau(\(?x\)?)? document|document\(?s?\)? (est |sont )?(disponible|en ligne)|(mis|mise) [àa] (votre )?disposition|d[ée]pos[ée]e? (sur|dans) (votre )?(extranet|espace)|disponible sur votre (extranet|espace)/i;
export const estDocumentDepose = (mail) => DOC_DEPOSE.test(`${mail.objet || ''} ${String(mail.texte || '').slice(0, 600)}`);
export function lienExtranet(texte) {
  const urls = String(texte || '').match(/https?:\/\/[^\s<>"')]+/g) || [];
  const bon = urls.find((u) => /extranet|espace|client|portail|connexion|login/i.test(u) && !/\.(png|jpe?g|gif)|logo|image/i.test(u)) || urls.find((u) => !/\.(png|jpe?g|gif)|logo|image|piwik|sendgrid|unsubscribe/i.test(u));
  return bon ? bon.replace(/[.,;]+$/, '') : null;
}
export async function documentDepose(k, mail, aujourdhui) {
  if (!estDocumentDepose(mail)) return null;
  const qui = court(mail.de_nom || mail.de || 'l’expéditeur', 40);
  const lien = lienExtranet(mail.texte);
  const r = await k.creerTache({
    titre: court(`Récupérer le document déposé par ${qui}`, 60),
    detail: [`Mail « ${court(mail.objet, 80)} »`, lien ? `site : ${lien}` : 'lien dans le mail', 'à ranger ensuite dans OneDrive et sur la fiche du dossier'].join(' · '),
    date: ajouterJoursOuvres(aujourdhui, 3), source: 'site', source_id: `doc:${mail.id}`, mail_lien: mail.lien || null, forcer: true
  });
  return r.tache && r.action === 'cree' ? r.tache.titre : null;
}

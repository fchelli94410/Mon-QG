// Fiches de passage par site (V7, 07/12/2026 ; docs/MATRICE-EXIGENCES.md) : ce que le robot de séance doit aller chercher sur
// chaque site ouvert. Elles sont tirées de LA liste des documents attendus (listeAttendue de api/_sites.js), la même que l'onglet
// « Ce qu'on va chercher » et le contrôle quotidien (api/_controle_quotidien.js) : un site ajouté, retiré (« compte clos ») ou
// modifié change les trois à la fois.
// Règles de sécurité (SEC3, SEC4, DC20) :
//  - aucun mot de passe ni code : seuls site, adresse de connexion, identifiant, mode, module sont recopiés ; une valeur qui
//    ressemble à un secret est masquée (même règle que la saisie, api/_secret.js) ;
//  - Impôts (impots.gouv, FranceConnect) : la ligne reste, le robot ne s'y connecte jamais (« à faire par Franck », sans adresse) ;
//  - connexion via Google, Apple, Facebook, Microsoft ou FranceConnect : jamais par le robot (« à faire par Franck ») ;
//  - banques : lecture seule stricte (jamais « Valider ») ; ailleurs, lecture seule aussi (seulement des téléchargements de PDF).
// Jamais de faux vert : un site « non vérifié » (ou à revérifier, contrôle impossible) n'est jamais vert ; un document non lu
// (contrôle impossible) ou non vérifié est à chercher, jamais compté trouvé. Fonctions pures (tests/fiche-passage.test.js).
import { ADRESSES_INTERDITES, TIERS } from '../pc/sites.mjs';
import { secretDeSaisie } from './_secret.js';

export const IMPOTS = /imp[oô]ts?\b|impots\.gouv|dgfip|franceconnect/i;
export const BANQUE = /banque|\bbank\b|cr[ée]dit agricole|\blcl\b|\bbred\b|soci[ée]t[ée] g[ée]n[ée]rale|\bbunq\b|\bn26\b|trade republic|boursorama|fortuneo|qonto|revolut|caisse d.[ée]pargne|cr[ée]dit mutuel|\bbnp\b|banque postale|\bcic\b|hello ?bank|shine|binance|paypal/i;
export const REGLES = Object.freeze([
  'Aucun mot de passe ni code dans cette fiche : ils restent dans le gestionnaire de mots de passe de Franck.',
  'Lecture seule : seulement télécharger des PDF ; jamais payer, valider, virer, signer, modifier ni supprimer.',
  'Jamais de connexion via Google, Apple, Facebook, Microsoft ou FranceConnect : ces sites sont « à faire par Franck ».',
  'Impôts (impots.gouv) : le robot ne s’y connecte jamais ; la ligne reste pour Franck.'
]);
// documents à chercher : seul un état lu « complet », « à venir », « aucun document attendu » ou « introuvable (décidé) » en dispense
const A_CHERCHER = { manque: 'manquant', 'non vérifié': 'non vérifié (jamais compté trouvé)', 'contrôle impossible': 'non lu (contrôle impossible)' };
const propre = (v) => { const t = String(v ?? ''); return secretDeSaisie(t) ? '[masqué : secret]' : t; };

/**
 * Accès du robot à un site : 'robot' ou 'franck' (avec les raisons). @param {any} s fiche du site @param {any[]} docs lignes de la liste
 * @returns {{ acces: 'robot' | 'franck', raisons: string[], impots: boolean, banque: boolean }}
 */
export function accesRobot(s, docs = []) {
  const raisons = [];
  const impots = IMPOTS.test(String(s.site || '')) || ADRESSES_INTERDITES.test(String(s.connexion || '')) || /impots\.gouv/i.test(String(s.connexion || ''));
  if (impots) raisons.push('impôts : le robot ne s’y connecte jamais');
  const tiers = String(s.mode || '').match(TIERS) || String(s.connexion || '').match(/franceconnect/i);
  if (tiers) raisons.push(`connexion via ${tiers[0]} : jamais par le robot`);
  if (!String(s.connexion || '').trim() || /^mailto:/i.test(String(s.connexion))) raisons.push('pas d’adresse de connexion https sur la fiche');
  const banque = BANQUE.test(String(s.site || '')) || docs.some((d) => String(d.cle || '').split('|')[1] === 'banque');
  return { acces: raisons.length ? 'franck' : 'robot', raisons, impots, banque };
}

/**
 * Fiche de passage d'un site : documents attendus encore à chercher (manquants, non vérifiés, non lus), avec période, module,
 * fréquence et date du prochain passage ; mode de connexion ; jamais de mot de passe ni code.
 * @param {any} ligne site de listeAttendue (id, site, module, statut, docs, champsManquants) @param {any} s fiche du site (liste)
 * @param {number} an
 */
export function fichePassage(ligne, s, an) {
  const a = accesRobot(s, ligne.docs);
  const aChercher = ligne.docs.filter((d) => A_CHERCHER[d.etat]).map((d) => ({
    cle: d.cle, type: d.type, module: d.module, moduleNom: d.moduleNom, frequence: d.frequence,
    periode: (d.prochainPassage && d.prochainPassage.periode) || `${d.frequence} ${an}`, passage: (d.prochainPassage && d.prochainPassage.date) || null,
    attendus: d.attendus, manquants: d.manquants, pourquoi: A_CHERCHER[d.etat], etat: d.etat
  }));
  const compte = (e) => ligne.docs.filter((d) => d.etat === e).length;
  const toutLu = ligne.docs.every((d) => ['complet', 'à venir', 'aucun document attendu', 'introuvable (décidé)'].includes(d.etat));
  return {
    id: ligne.id, site: propre(ligne.site), module: ligne.module, statut: ligne.statut,
    // adresse donnée au robot seulement s'il a le droit d'y aller (impôts, FranceConnect, Google… : aucune adresse)
    connexion: a.acces === 'robot' ? propre(s.connexion) : null, identifiant: propre(s.identifiant), mode: propre(s.mode),
    acces: a.acces, aFaireParFranck: a.acces === 'franck', raisons: a.raisons, banque: a.banque, lectureSeule: true,
    lecture: a.banque ? 'banque : lecture seule stricte, jamais « Valider »' : 'lecture seule : téléchargements de PDF seulement',
    champsManquants: ligne.champsManquants, aChercher,
    compte: { aChercher: aChercher.length, manquants: compte('manque'), nonVerifies: compte('non vérifié'), nonLus: compte('contrôle impossible') },
    // vert seulement si le site est vérifié ET tous ses documents lus sont trouvés ou pas encore dus
    vert: ligne.statut === 'vérifié' && toutLu,
    ...(ligne.statut !== 'vérifié' ? { avertissement: `site « ${ligne.statut} » : jamais compté vert ; identifiant et mode à confirmer au passage` } : {})
  };
}

/**
 * Fiches de tous les sites ouverts, depuis LA liste (listeAttendue). Les comptes clos n'ont pas de fiche ; leurs cases passent
 * « sans site » (à rattacher, jamais oubliées). @param {any} o résultat de listeAttendue @param {any[]} liste
 */
export function fichesDePassage(o, liste) {
  const parId = new Map(liste.map((s) => [s.id, s]));
  const fiches = o.sites.map((x) => fichePassage(x, parId.get(x.id) || {}, o.an));
  return {
    an: o.an, regles: REGLES, fiches, erreurs: o.erreurs || [],
    sansSite: o.sansSite.map((d) => ({ cle: d.cle, type: d.type, module: d.module, raison: 'aucun site ne porte cette case : à rattacher dans l’outil' })),
    total: { sites: fiches.length, robot: fiches.filter((f) => f.acces === 'robot').length, franck: fiches.filter((f) => f.aFaireParFranck).length, aChercher: fiches.reduce((n, f) => n + f.aChercher.length, 0), verts: fiches.filter((f) => f.vert).length, nonVerifies: fiches.filter((f) => f.statut !== 'vérifié').length }
  };
}

/**
 * Résumé de LA liste pour le contrôle quotidien : chiffres de l'année, sites non vérifiés, cases sans site ; vert seulement si
 * tout est lu, trouvé ou pas encore dû, chaque site vérifié et chaque case rattachée. @param {any} o résultat de listeAttendue
 */
export function resumeAttendus(o) {
  const t = o.total, nonVerifies = o.sites.filter((s) => s.statut !== 'vérifié');
  const vert = !t.manquants && !t.nonVerifies && !t.nonControles && !t.casesSansSite && !nonVerifies.length && !(o.erreurs || []).length && o.sites.length > 0;
  const texte = `documents attendus ${t.attendus} : ${t.trouves} trouvé${t.trouves > 1 ? 's' : ''}, ${t.manquants} manquant${t.manquants > 1 ? 's' : ''}, ${t.nonVerifies} non vérifié${t.nonVerifies > 1 ? 's' : ''}, ${t.nonControles} non contrôlé${t.nonControles > 1 ? 's' : ''}`
    + `${t.casesSansSite ? ` ; ${t.casesSansSite} case${t.casesSansSite > 1 ? 's' : ''} sans site` : ''}${nonVerifies.length ? ` ; ${nonVerifies.length} site${nonVerifies.length > 1 ? 's' : ''} pas vérifié${nonVerifies.length > 1 ? 's' : ''}` : ''}${(o.erreurs || []).length ? ` ; ${o.erreurs.join(', ')}` : ''}`;
  return {
    an: o.an, total: t, vert, texte,
    sites: o.sites.map((s) => ({ id: s.id, site: s.site, statut: s.statut, manquants: s.docs.reduce((n, d) => n + (d.manquants || 0), 0), nonLus: s.docs.filter((d) => d.etat === 'contrôle impossible').length })),
    sitesNonVerifies: nonVerifies.map((s) => s.site)
  };
}

/** LA liste du jour lue en base (sites, états des outils, agenda) pour le contrôle quotidien ; etats injectable (essais). @param {{ lire: any, auj: string, etats?: (an: number) => Promise<any> }} o */
export async function attendusDuJour({ lire, auj, etats: lireEtats }) {
  const S = await import('./_sites.js'), A = await import('./_agenda_collecte.js');
  const an = Number(auj.slice(0, 4)), { liste } = await S.lireSites(lire);
  const etats = lireEtats ? await lireEtats(an) : await S.etatsParDefaut(an, (await import('./_tri.js')).jetonServeur);
  return S.listeAttendue({ liste, an, auj, etats, prochains: A.agendaCollecte({ auj }).prochains });
}

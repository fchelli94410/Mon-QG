// Fiches de passage par site (V7, 07/12/2026 ; docs/MATRICE-EXIGENCES.md) : ce que le robot de séance doit aller chercher sur
// chaque site ouvert. Elles sont tirées de LA liste des documents attendus (listeAttendue de api/_sites.js), la même que l'onglet
// « Ce qu'on va chercher » et le contrôle quotidien (api/_controle_quotidien.js) : un site ajouté, retiré (« compte clos ») ou
// modifié change les trois à la fois.
// Règles de sécurité (SEC3, SEC4, DC20) :
//  - aucun mot de passe ni code : seuls site, adresse de connexion, identifiant, mode, module sont recopiés ; une valeur qui
//    ressemble à un secret est masquée (même règle que la saisie, api/_secret.js) ;
//  - Impôts (impots.gouv, FranceConnect) : la ligne reste, le robot ne s'y connecte jamais (« à faire par Franck », sans adresse) ;
//  - connexion via Google, Apple, Facebook, Microsoft ou FranceConnect : jamais par le robot (« à faire par Franck ») ;
//  - banques : lecture seule stricte (jamais « Valider ») ; ailleurs, lecture seule aussi (seulement des téléchargements de PDF) ;
//  - décision de Franck du 07/12/2026 : une banque (ou crypto, courtage) n'est JAMAIS « robot » tout court ; elle est
//    « robot + validation de Franck » (Franck valide sur son téléphone, SMS ou appli ; toujours en lecture seule ; le robot ne
//    s'y connecte jamais sans cette validation ; passage codé sur la branche agent/banques-validation) ; de même pour tout site
//    dont le mode demande un code (SMS, mail, téléphone) : le robot ne tape jamais un code lui-même.
// Jamais de faux vert : un site « non vérifié » (ou à revérifier, contrôle impossible) n'est jamais vert ; un document non lu
// (contrôle impossible) ou non vérifié est à chercher, jamais compté trouvé. Fonctions pures (tests/fiche-passage.test.js).
import { createRequire } from 'node:module';
import { ADRESSES_INTERDITES, TIERS } from '../pc/sites.mjs';
import { secretDeSaisie } from './_secret.js';
import { PRENOM } from './_config.js';

// Texte comparé sans majuscules ni accents (« Impôts », « FRANCE-CONNECT », « via France Connect + » se lisent pareil).
const sansAccents = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const IMPOTS = /impot|dgfip|franceconnect/;
// Banques, néobanques, paiement, crypto et courtage reconnus par leur nom (relecture du 07/12 : « shine » seul mot, jamais « Sunshine »)
export const BANQUE = /banque|\bbank\b|boursobank|credit agricole|\blcl\b|\bbred\b|societe generale|\bsg\b|\bbunq\b|\bn26\b|trade ?republic|boursorama|fortuneo|\bqonto\b|revolut|caisse d.epargne|credit mutuel|\bbnp\b|\bcic\b|hello ?bank|\bshine\b|\bing\b|monabanq|\betoro\b|\bwise\b|\bnickel\b|\bledger\b|bitstack|\blydia\b|sumeria|binance|paypal|coinbase|kraken|bitpanda|crypto|degiro|bourse direct|saxo|interactive brokers|courtage|bforbank|\bbourso\b|\bamex\b|american express|younited|cetelem|cofidis|\bfloa\b|\boney\b|klarna|\balma\b|\bstripe\b|sumup|skrill|bitvavo|bybit|\bokx\b|coinhouse|\bmeria\b|bitget|kucoin|\bxtb\b|trading ?212|\bibkr\b|scalable|linxea|yomoni|ramify|\bswan\b|\bblank\b/;
// Connexion par un autre compte (relecture du 07/12) : cherchée dans le mode collé (sans espaces, tirets ni ponctuation, « + »
// gardé) pour les noms longs, et mot par mot pour les noms courts (« Live », « Meta », « FC+ », « SSO ») ; en plus de TIERS
// (pc/sites.mjs, règle du robot des factures).
const TIERS_COLLES = ['google', 'gmail', 'apple', 'icloud', 'facebook', 'microsoft', 'outlook', 'hotmail', 'office365', 'azure', 'franceconnect', 'linkedin', 'github', 'yahoo', 'openid', 'oauth', 'windowslive', 'liveid', 'fc+'];
const TIERS_MOTS = ['meta', 'office', 'live', 'sso', 'fc', 'fc+', 'twitter', 'msn', 'xbox'];
// Connexion propre (identifiant et mot de passe sur le site lui-même, avec ou sans code SMS, mail ou validation sur le téléphone)
const PROPRE_COLLE = /motdepasse|codesms|validationtel|codemail|codesurmail|codeparmail|codeenvoye/; // « Espace client » seul ne dit pas comment : à faire par Franck
const PROPRE_MOTS = ['code', 'sms', 'mdp', 'password', 'otp'];
export const REGLES = Object.freeze([
  `Aucun mot de passe ni code dans cette fiche : ils restent dans le gestionnaire de mots de passe de ${PRENOM}.`,
  'Lecture seule : seulement télécharger des PDF ; jamais payer, valider, virer, signer, modifier ni supprimer.',
  `Jamais de connexion via Google, Apple, Facebook, Microsoft ou FranceConnect : ces sites sont « à faire par ${PRENOM} ».`,
  `Le robot ne va que sur une adresse https avec une connexion propre au site (identifiant et mot de passe) ; tout autre mode est « à faire par ${PRENOM} ».`,
  `Banque, crypto, courtage ou site qui demande un code : « robot + validation de ${PRENOM} » ; le robot ne s’y connecte jamais sans la validation de ${PRENOM} sur son téléphone et n’y tape jamais un code.`,
  `Impôts (impots.gouv) : le robot ne s’y connecte jamais ; la ligne reste pour ${PRENOM}.`
]);
// documents à chercher : seul un état lu « complet », « à venir », « aucun document attendu » ou « introuvable (décidé) » en dispense
const A_CHERCHER = { manque: 'manquant', 'non vérifié': 'non vérifié (jamais compté trouvé)', 'contrôle impossible': 'non lu (contrôle impossible)' };
const propre = (v) => { const t = String(v ?? ''); return secretDeSaisie(t) ? '[masqué : secret]' : t; };

/**
 * Mode de connexion lu par la règle sûre : `tiers` = compte d'un autre (Google, Apple, Facebook, Microsoft, FranceConnect…) ;
 * `propre` = connexion reconnue comme propre au site ET sans tiers. Tout mode qui n'est pas propre = « à faire par Franck ».
 * Même règle à la saisie (api/_sites.js marque le site) et dans la fiche de passage. @param {string} mode
 * @returns {{ tiers: string | null, propre: boolean, raison: string | null }}
 */
export function modeConnexion(mode) {
  const n = sansAccents(mode), colle = n.replace(/[^a-z0-9+]+/g, ''), mots = n.split(/[^a-z0-9+]+/).filter(Boolean);
  const tiers = TIERS_COLLES.find((m) => colle.includes(m)) || mots.find((m) => TIERS_MOTS.includes(m)) || (TIERS.exec(n) || [null])[0];
  if (tiers) return { tiers, propre: false, raison: `connexion via ${tiers} : jamais par le robot` };
  const propreAuSite = PROPRE_COLLE.test(colle) || mots.some((m) => PROPRE_MOTS.includes(m));
  return { tiers: null, propre: propreAuSite, raison: propreAuSite ? null : `mode « ${String(mode || '').trim() || 'vide'} » non reconnu comme connexion propre au site (identifiant et mot de passe) : jamais par le robot` };
}

// Noms des fiches « banque » du robot des factures (pc/sites-factures.json, type « banque ») : une fiche de l'outil qui porte ce
// nom est une banque même si BANQUE ne la reconnaît pas.
const req = createRequire(import.meta.url); // pc/sites-factures.json est aussi dans includeFiles (vercel.json)
const BANQUES_FACTURES = (req('../pc/sites-factures.json').sites || []).filter((/** @type {any} */ x) => x.type === 'banque').map((/** @type {any} */ x) => sansAccents(x.nom).replace(/[^a-z0-9]+/g, ' ').trim()).filter(Boolean);
const motsSeuls = (t) => ` ${sansAccents(t).replace(/[^a-z0-9]+/g, ' ').trim()} `;
// Banque, plateforme crypto ou de courtage : nom du site (BANQUE), fiche « banque » de pc/sites-factures.json, module
// « …:banques » (lmnp:banques) ou case de collecte « banque » rattachée au site (docs ou cases de la fiche).
export const estBanque = (s, docs = []) => BANQUE.test(sansAccents(s.site)) || BANQUES_FACTURES.some((n) => motsSeuls(s.site).includes(` ${n} `))
  || /(^|:)banques?$/.test(sansAccents(s.module))
  || [...docs.map((d) => d && d.cle), ...(s.cases || [])].some((c) => /^banques?$/.test(String(c || '').split('|')[1] || ''));
// Mode qui demande un code (SMS, mail, validation par téléphone ou dans l'appli, double authentification)
export const MODE_CODE = /sms|valid|\btel\b|telephone|phone|appli|\bcode|2fa|otp|double auth|authentification forte|cle digitale|securipass|deux etapes|2 etapes|\ba2f\b|\bmfa\b|verification par e-?mail|one-?time|cle de securite|passkey|notification/;
// Mode qui réserve le site à Franck (jamais, appli seule, pas de site, courrier papier, vide) : « à faire par Franck », même banque
const P_PLIE = sansAccents(PRENOM).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // 07/12 (T13) : prénom lu dans config/profil.json
export const MODE_FRANCK = new RegExp(`jamais|${P_PLIE ? `${P_PLIE} seul|seul(ement)? (par )?${P_PLIE}|` : ''}appli(cation)? seule(ment)?|seulement (par |sur )?l?.?appli|uniquement (par |sur )?l?.?appli|pas de site|sans site|courrier|papier`);
export const BANQUE_CODE = MODE_CODE; // ancien nom (07/12)
// 4e relecture du 07/12 : sur une banque, liste blanche des modes permis (connexion propre reconnue par modeConnexion, ou
// moyen bancaire connu) ; tout autre mode (« Reçu par mail », « Espace client »…) = « à faire par Franck »
export const MODE_BANQUE_PERMIS = /cle digitale|securipass|clavier virtuel|validation (sur |dans |par )?(l.?)?appli/;
export const LIBELLE_VALIDATION = `robot + validation de ${PRENOM}`;
const HOTES_TIERS =/(^|\.)(google\.[a-z.]+|apple\.com|icloud\.com|facebook\.com|microsoft(online)?\.com|live\.com|outlook\.com|office\.com|franceconnect\.gouv\.fr)$/;
/**
 * Accès du robot à un site (avec les raisons) : 'franck' (le robot n'y va jamais : impôts, autre compte, pas d'https, mode non
 * reconnu hors banque), 'validation' (« robot + validation de Franck » : toute banque, crypto ou courtage, et tout site dont le
 * mode demande un code ; le robot ne s'y connecte jamais sans la validation de Franck sur son téléphone) ou 'robot'.
 * @param {any} s fiche du site @param {any[]} docs lignes de la liste (ou cases de collecte)
 * @returns {{ acces: 'robot' | 'validation' | 'franck', libelle: string, validation: string | null, raisons: string[], impots: boolean, banque: boolean }}
 */
export function accesRobot(s, docs = []) {
  const raisons = [], adr = String(s.connexion || '').trim();
  let hote = '';
  try { hote = /^https?:/i.test(adr) ? new URL(adr).hostname.toLowerCase() : ''; } catch { hote = ''; }
  const impots = IMPOTS.test(sansAccents(s.site)) || ADRESSES_INTERDITES.test(adr) || /impots\.gouv|franceconnect/i.test(adr);
  if (impots) raisons.push('impôts : le robot ne s’y connecte jamais');
  const m = modeConnexion(s.mode), banque = estBanque(s, docs);
  // une banque passe par la validation de Franck seulement avec un mode de la liste blanche (4e relecture) ; sinon à faire par Franck
  const permisBanque = banque && (m.propre || MODE_BANQUE_PERMIS.test(sansAccents(s.mode)));
  const dejaRefuse = Boolean(m.raison && (m.tiers || !permisBanque));
  if (dejaRefuse) raisons.push(banque && !m.tiers ? `banque : mode « ${String(s.mode || '').trim() || 'vide'} » hors de la liste des modes permis (identifiant et mot de passe, code ou validation) : à faire par ${PRENOM}` : String(m.raison));
  const modeVide = !String(s.mode || '').replace(/[\s—–\-.]/g, '');
  if (!dejaRefuse && (modeVide || MODE_FRANCK.test(sansAccents(s.mode)))) raisons.push(`mode « ${String(s.mode || '').trim() || 'vide'} » : à faire par ${PRENOM} (le robot n’y va pas, même pour une banque)`);
  if (HOTES_TIERS.test(hote)) raisons.push(`adresse d’un autre compte (${hote}) : jamais par le robot`);
  if (!/^https:\/\/[^\s]+$/i.test(adr) || !hote) raisons.push(adr ? 'adresse de connexion pas en https : jamais par le robot' : 'pas d’adresse de connexion https sur la fiche');
  // décision de Franck du 07/12 : jamais « robot » tout court sur une banque, ni sur un site qui demande un code
  const validation = banque ? `banque : le robot n’y va qu’avec la validation de ${PRENOM} sur son téléphone (SMS ou appli), en lecture seule`
    : MODE_CODE.test(sansAccents(s.mode)) ? `code demandé (SMS, mail ou téléphone) : le robot n’y va qu’avec la validation de ${PRENOM}, il ne tape jamais le code` : null;
  const acces = raisons.length ? 'franck' : validation ? 'validation' : 'robot';
  return { acces, libelle: acces === 'franck' ? `à faire par ${PRENOM}` : acces === 'validation' ? LIBELLE_VALIDATION : 'robot', validation: acces === 'validation' ? validation : null, raisons, impots, banque };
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
    an: d.an || an, periode: (d.prochainPassage && d.prochainPassage.periode) || `${d.frequence} ${d.an || an}`, passage: (d.prochainPassage && d.prochainPassage.date) || null,
    attendus: d.attendus, manquants: d.manquants, pourquoi: A_CHERCHER[d.etat], etat: d.etat
  }));
  const compte = (e) => ligne.docs.filter((d) => d.etat === e).length;
  const toutLu = ligne.docs.every((d) => ['complet', 'à venir', 'aucun document attendu', 'introuvable (décidé)'].includes(d.etat));
  return {
    id: ligne.id, site: propre(ligne.site), module: ligne.module, statut: ligne.statut,
    // adresse donnée au robot seulement s'il a le droit d'y aller (impôts, FranceConnect, Google… : aucune adresse)
    connexion: a.acces !== 'franck' ? propre(s.connexion) : null, identifiant: propre(s.identifiant), mode: propre(s.mode),
    acces: a.acces, libelle: a.libelle, aFaireParFranck: a.acces === 'franck', validationFranck: a.acces === 'validation', validation: a.validation, raisons: a.raisons, banque: a.banque, lectureSeule: true,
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
    an: o.an, annees: o.annees || [o.an], regles: REGLES, fiches, erreurs: o.erreurs || [],
    sansSite: o.sansSite.map((d) => ({ cle: d.cle, an: d.an || o.an, type: d.type, module: d.module, raison: 'aucun site ne porte cette case : à rattacher dans l’outil' })),
    total: { sites: fiches.length, robot: fiches.filter((f) => f.acces === 'robot').length, validation: fiches.filter((f) => f.acces === 'validation').length, franck: fiches.filter((f) => f.aFaireParFranck).length, aChercher: fiches.reduce((n, f) => n + f.aChercher.length, 0), verts: fiches.filter((f) => f.vert).length, nonVerifies: fiches.filter((f) => f.statut !== 'vérifié').length }
  };
}

/**
 * Résumé de LA liste pour le contrôle quotidien : chiffres de l'année, sites non vérifiés, cases sans site ; vert seulement si
 * tout est lu, trouvé ou pas encore dû, chaque site vérifié et chaque case rattachée. @param {any} o résultat de listeAttendue
 */
export function resumeAttendus(o) {
  const t = o.total, nonVerifies = o.sites.filter((s) => s.statut !== 'vérifié');
  const vert = !t.manquants && !t.nonVerifies && !t.nonControles && !t.casesSansSite && !nonVerifies.length && !(o.erreurs || []).length && o.sites.length > 0;
  const annees = o.annees || [o.an];
  const parAn = annees.length > 1 && t.parAn ? ` (${annees.map((a) => { const x = t.parAn[a]; return `${a} : ${x.manquants} manquant${x.manquants > 1 ? 's' : ''}, ${x.nonVerifies} non vérifié${x.nonVerifies > 1 ? 's' : ''}, ${x.nonControles} non contrôlé${x.nonControles > 1 ? 's' : ''}`; }).join(' ; ')})` : '';
  const texte = `documents attendus ${annees.join(' et ')} : ${t.attendus} attendu${t.attendus > 1 ? 's' : ''}, ${t.trouves} trouvé${t.trouves > 1 ? 's' : ''}, ${t.manquants} manquant${t.manquants > 1 ? 's' : ''}, ${t.nonVerifies} non vérifié${t.nonVerifies > 1 ? 's' : ''}, ${t.nonControles} non contrôlé${t.nonControles > 1 ? 's' : ''}`
    + `${t.casesSansSite ? ` ; ${t.casesSansSite} case${t.casesSansSite > 1 ? 's' : ''} sans site` : ''}${nonVerifies.length ? ` ; ${nonVerifies.length} site${nonVerifies.length > 1 ? 's' : ''} pas vérifié${nonVerifies.length > 1 ? 's' : ''}` : ''}${(o.erreurs || []).length ? ` ; ${o.erreurs.join(', ')}` : ''}${parAn}`;
  return {
    an: o.an, annees, total: t, vert, texte,
    sites: o.sites.map((s) => ({ id: s.id, site: s.site, statut: s.statut, manquants: s.docs.reduce((n, d) => n + (d.manquants || 0), 0), nonLus: s.docs.filter((d) => d.etat === 'contrôle impossible').length })),
    sitesNonVerifies: nonVerifies.map((s) => s.site)
  };
}

/**
 * LA liste du jour lue en base (sites, états des outils, agenda) pour le contrôle quotidien : années N-1 et N de janvier à fin mai
 * (anneesControlees, la même règle que le contrôle), lues l'une après l'autre ; arrêtée par `signal` (délai du contrôle) entre deux
 * lectures. etats injectable (essais). @param {{ lire: any, auj: string, annees?: number[], etats?: (an: number) => Promise<any>, signal?: AbortSignal }} o
 */
export async function attendusDuJour({ lire, auj, annees, etats: lireEtats, signal }) {
  const S = await import('./_sites.js'), A = await import('./_agenda_collecte.js');
  const ans = annees || (await import('./_controle_quotidien.js')).anneesControlees(auj), { liste } = await S.lireSites(lire);
  /** @type {Record<number, any>} */
  const etatsParAn = {};
  for (const an of ans) {
    if (signal && signal.aborted) throw new Error('lecture arrêtée par le délai');
    etatsParAn[an] = lireEtats ? await lireEtats(an) : await S.etatsParDefaut(an, (await import('./_tri.js')).jetonServeur);
  }
  return S.listeAttendueAnnees({ liste, annees: ans, auj, etatsParAn, prochains: A.agendaCollecte({ auj }).prochains });
}

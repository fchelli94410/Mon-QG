// Liste de départ des sites (config/sites-depart.json, tableau de Franck du 06/12/2026, sans mot de passe) et action
// « completer » (07/12) : sortis de api/_sites.js (plafond de 700 lignes), réexportés par lui.
import { createRequire } from 'node:module';
import { controlerEnregistrement } from './_verite.js';
import { controlerMail, mailDeDepart } from './_sites_preuves.js';
import { ajouterSite, CHAMPS_OUTIL, plat, historique } from './_sites.js';
import { garder, poser } from './_prive.js';

const req = createRequire(import.meta.url);

/** Étape 72 : seule lecture des fiches de config/sites-depart.json (identifiants et adresses posés depuis la base). Copie propre à chaque appel. */
export const departLu = () => garder('sites-depart.json', structuredClone(poser('sites-depart.json', req('../config/sites-depart.json'))));

/** Liste de départ (config/sites-depart.json : tableau de Franck du 06/12/2026, sans mot de passe), mise dans l'outil
 * par la même fonction que l'ajout à la main ; une fiche refusée par les contrôles est laissée de côté. */
export function listeDeDepart(depart = departLu()) {
  let liste = []; const descriptions = {};
  for (const x of depart.sites || []) {
    const r = ajouterSite(liste, x.fiche, depart.ajouteLe || new Date().toISOString()); // 07/12 (T13) : date lue dans config/sites-depart.json
    if ('erreur' in r) continue;
    const sources = sourcesDeDepart(x, r.site), m = mailDeDepart(x);
    const plus = { ...(Object.keys(sources).length ? { sources } : {}), ...('mail' in m ? { mail: m.mail } : { mail_vide: m.mailVide }) };
    liste = r.liste.map((s) => (s.id === r.site.id ? { ...s, ...plus } : s));
    if (x.description) descriptions[r.site.id] = x.description;
  }
  return { liste, descriptions };
}

/**
 * 07/12 (V1) : sources des champs d'une fiche de départ (« sources.<champ> » : valeur, source = lecture de site datée, date,
 * méthode). Gardée seulement si c'est une preuve (controlerEnregistrement) ET si sa valeur est celle du champ de la fiche.
 * @param {any} x entrée de config/sites-depart.json @param {any} site site mis dans l'outil
 * @returns {Record<string, { valeur: string, source: any, date: string, methode: string }>}
 */
export function sourcesDeDepart(x, site) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [k, e] of Object.entries((x && x.sources) || {})) {
    if (!CHAMPS_OUTIL.includes(k)) continue; // « connexion_vide » (raison d'un champ laissé vide) : gardée dans le fichier seulement
    const c = controlerEnregistrement(e);
    if ('enregistrement' in c && String(c.enregistrement.valeur) === String(site[k] || '')) out[k] = c.enregistrement;
  }
  return out;
}

/**
 * 07/12 : la liste de départ n'est chargée que tant que la base est vide (lireSites). Pour qu'un champ rempli plus tard dans
 * config/sites-depart.json arrive dans la liste déjà en base : action « completer » (Franck). Règles : site de même nom
 * seulement, champ VIDE dans l'outil seulement (jamais une valeur écrasée), champ de départ avec sa source (V1) seulement,
 * jamais la Description ni un compte clos ; le site complété repasse « à revérifier » s'il était vérifié (modifie_le).
 * @param {any[]} liste @param {any[]} depart liste rendue par listeDeDepart().liste @param {string} le
 * @returns {{ liste: any[], completes: { id: string, site: string, champs: string[] }[] }}
 */
export function completerDepuisDepart(liste, depart, le) {
  const completes = [];
  const nouvelle = liste.map((s) => {
    if (s.clos) return s;
    const d = depart.find((x) => plat(x.site) === plat(s.site));
    if (!d) return s;
    const champs = Object.keys(d.sources || {}).filter((k) => CHAMPS_OUTIL.includes(k) && k !== 'site' && !String(s[k] || '').trim() && String(d[k] || '').trim() && d.sources[k].valeur === d[k]);
    // « Mail qui reçoit » : rempli seulement s'il est vide dans l'outil et prouvé par un mail reçu dans la liste de départ
    const mail = !(s.mail && 'enregistrement' in controlerMail(s.mail, s)) && d.mail && 'enregistrement' in controlerMail(d.mail, d) ? d.mail : null;
    if (!champs.length && !mail) return s;
    completes.push({ id: s.id, site: s.site, champs: [...champs, ...(mail ? ['mail'] : [])] });
    const valeurs = Object.fromEntries(champs.map((k) => [k, d[k]]));
    const quoi = [...champs.map((k) => `${k} « ${d[k]} » (source ${typeof d.sources[k].source === 'object' ? d.sources[k].source.site : d.sources[k].source}, ${d.sources[k].date})`), ...(mail ? [`mail qui reçoit « ${mail.valeur} » (mail de ${mail.source.de} reçu le ${mail.source.recu_le})`] : [])];
    const sansVide = mail ? (({ mail_vide: _v, ...r }) => r)(s) : s;
    return { ...sansVide, ...valeurs, ...(champs.length ? { sources: { ...(s.sources || {}), ...Object.fromEntries(champs.map((k) => [k, d.sources[k]])) } } : {}), ...(mail ? { mail } : {}), modifie_le: le,
      historique: historique(s, le, `complété depuis la liste de départ : ${quoi.join(', ')}`) };
  });
  return { liste: nouvelle, completes };
}

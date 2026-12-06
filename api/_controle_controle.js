// Contrôle du contrôle (V8 du cahier des charges, DC17 du 06/12/2026).
//  - Formats contrôlés : SIRET (14 chiffres + clé de Luhn), IBAN (clé 97), e-mail, date (vraie date du calendrier),
//    montant à 2 décimales exactement. Une valeur hors format est REFUSÉE (message clair), jamais corrigée en silence.
//  - Tirage mensuel : une fois par mois, 10 informations « vérifiées » (faits des sites au statut « vérifié » : identifiant
//    et mode de connexion) sont tirées au hasard (graine = le mois, donc le tirage se refait à l'identique pour le relire) et
//    revérifiées par un SECOND MOYEN, indépendant du calcul du statut : l'historique du site doit porter le passage du
//    robot à la date de vérification, la valeur doit être la même que celle de la fiche, et son format doit être bon.
//  - Règles de chaque site relues au moins tous les 12 mois : liste des sites ouverts sans passage depuis plus de 12 mois
//    (ou jamais), écrite dans la trace du mois.
//  - Restauration : la sauvegarde de nuit est restaurée dans une base vide puis notée (qg_etat « sauvegarde », écrite
//    seulement après une restauration réussie, sauvegarde.yml) ; la trace du mois exige une restauration de moins de 35 jours.
//  - Trace : qg_etat « controle-du-controle » › tirages › « AAAA-MM » (un seul tirage par mois, jamais réécrit).
// Fonctions pures testées par tests/controle-du-controle.test.js ; op garde quoi=controle-du-controle (robot de sauvegarde).
import { statutSite, dateParis } from './_sites.js';
import { valeurEtat } from './_etat.js';

export const CLE_TRACE = 'controle-du-controle';
export const NB_TIRAGE = 10;
export const JOURS_RESTAURATION = 35;

// ---------- Formats ----------
const luhn = (ch) => { let s = 0; for (let i = 0; i < ch.length; i++) { let d = Number(ch[ch.length - 1 - i]); if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; } return s % 10 === 0; };
const LONGUEURS_IBAN = { FR: 27, MC: 27, DE: 22, BE: 16, ES: 24, IT: 27, LU: 20, NL: 18, PT: 25, CH: 21, GB: 22, IE: 22, AT: 20 };
function cleIban(t) {
  const r = t.slice(4) + t.slice(0, 4);
  let reste = 0;
  for (const c of r) { const v = /\d/.test(c) ? c : String(c.charCodeAt(0) - 55); for (const d of v) reste = (reste * 10 + Number(d)) % 97; }
  return reste === 1;
}
const dateReelle = (a, m, j) => { const d = new Date(Date.UTC(a, m - 1, j)); return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j; };

/** Contrôles par type : rendent null si la valeur est bonne, sinon la raison du refus. */
export const FORMATS = {
  /** @param {string} v */
  siret(v) {
    const t = String(v ?? '').replace(/[\s.]/g, '');
    if (!/^\d{14}$/.test(t)) return 'un SIRET a 14 chiffres';
    // La Poste (SIREN 356000000) : somme des chiffres multiple de 5 ; sinon clé de Luhn
    const ok = t.startsWith('356000000') ? [...t].reduce((s, d) => s + Number(d), 0) % 5 === 0 : luhn(t);
    return ok ? null : 'clé du SIRET fausse (chiffre mal recopié ?)';
  },
  /** @param {string} v */
  iban(v) {
    const t = String(v ?? '').replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t)) return 'un IBAN commence par 2 lettres et 2 chiffres (FR76…)';
    const lg = LONGUEURS_IBAN[t.slice(0, 2)];
    if (lg && t.length !== lg) return `un IBAN ${t.slice(0, 2)} a ${lg} caractères`;
    return cleIban(t) ? null : 'clé de l’IBAN fausse (caractère mal recopié ?)';
  },
  /** @param {string} v */
  email(v) {
    const t = String(v ?? '').trim();
    return /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/.test(t) && t.length <= 254 ? null : 'adresse e-mail mal écrite (nom@domaine.fr)';
  },
  /** AAAA-MM-JJ ou JJ/MM/AAAA, date qui existe. @param {string} v */
  date(v) {
    const t = String(v ?? '').trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t), fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
    const [a, mo, j] = iso ? [iso[1], iso[2], iso[3]] : fr ? [fr[3], fr[2], fr[1]] : [];
    if (!a) return 'date à écrire AAAA-MM-JJ ou JJ/MM/AAAA';
    return dateReelle(Number(a), Number(mo), Number(j)) ? null : 'cette date n’existe pas';
  },
  /** Montant à 2 décimales exactement : 1234.56, 1 234,56, -12,30. @param {string | number} v */
  montant(v) {
    if (typeof v === 'number') return Number.isFinite(v) && Math.abs(Math.round(v * 100) - v * 100) < 1e-6 ? null : 'montant au centime près (2 décimales au plus)';
    const t = String(v ?? '').trim().replace(/ | /g, ' ');
    return /^-?(\d{1,3}( \d{3})+|\d+)[.,]\d{2}$/.test(t) ? null : 'montant à écrire avec 2 décimales (ex. 1 234,56)';
  }
};
export const TYPES_FORMAT = Object.keys(FORMATS);

/** Raison du refus, ou null. Type inconnu = refusé (jamais « bon par défaut »). @param {string} type @param {any} valeur */
export function controlerFormat(type, valeur) {
  const f = FORMATS[type];
  if (!f) return `format « ${String(type).slice(0, 40)} » inconnu`;
  if (valeur == null || String(valeur).trim() === '') return 'valeur vide';
  return f(valeur);
}

/**
 * Fiche contrôlée champ par champ selon un schéma { champ: type } : la première valeur hors format est refusée.
 * @param {Record<string, any>} fiche @param {Record<string, string>} schema
 * @returns {{ erreur: string, champ: string } | { valeurs: Record<string, any> }}
 */
export function refuserHorsFormat(fiche, schema) {
  for (const [champ, type] of Object.entries(schema)) {
    if (!fiche || !(champ in fiche)) continue;
    const r = controlerFormat(type, fiche[champ]);
    if (r) return { erreur: `${champ} refusé : ${r}`, champ };
  }
  return { valeurs: { ...fiche } };
}

/** Identifiant de site qui se présente comme une adresse e-mail (un seul mot avec une arobase) : doit être une vraie adresse. @param {any} t */
export const identifiantHorsFormat = (t) => (/^[^\s]*@[^\s]*$/.test(String(t || '').trim()) ? FORMATS.email(t) : null);

// ---------- Tirage au hasard reproductible ----------
/** Graine du mois (FNV-1a de « AAAA-MM ») : le même mois redonne le même tirage. @param {string} mois */
export function graineDuMois(mois) {
  let h = 0x811c9dc5;
  for (const c of String(mois)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
function hasard(graine) { let a = graine >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** n éléments tirés sans remise (Fisher-Yates partiel), ordre stable des entrées. @template T @param {T[]} liste @param {number} n @param {number} graine @returns {T[]} */
export function tirer(liste, n, graine) {
  const l = [...liste], r = hasard(graine), k = Math.min(n, l.length);
  for (let i = 0; i < k; i++) { const j = i + Math.floor(r() * (l.length - i)); [l[i], l[j]] = [l[j], l[i]]; }
  return l.slice(0, k);
}

// ---------- Informations vérifiées et second moyen ----------
/** Faits « vérifiés » des sites (identifiant, mode) : la population du tirage. @param {any[]} sites @param {string} auj */
export function informationsVerifiees(sites, auj) {
  const l = [];
  for (const s of sites || []) {
    if (statutSite(s, auj) !== 'vérifié') continue;
    for (const champ of ['identifiant', 'mode']) l.push({ id: `site:${s.id}:${champ}`, site: s.id, nom: s.site, champ, valeur: String(s[champ] || ''), verifie_le: s.verifie_le });
  }
  return l.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Second moyen, indépendant du calcul du statut : relu dans l'historique du site et dans la fiche actuelle.
 * @param {any} info @param {any[]} sites @returns {{ resultat: 'confirmé' | 'écart', raison: string }}
 */
export function secondMoyen(info, sites) {
  const s = (sites || []).find((x) => x.id === info.site);
  if (!s) return { resultat: 'écart', raison: 'site disparu de la liste' };
  if (s.clos) return { resultat: 'écart', raison: 'compte clos depuis le tirage' };
  if (String(s[info.champ] || '') !== info.valeur) return { resultat: 'écart', raison: `${info.champ} différent de la fiche` };
  if (!String(info.valeur).trim()) return { resultat: 'écart', raison: `${info.champ} vide` };
  const passage = (s.historique || []).some((h) => h && h.le === s.verifie_le && /^passage : identifiant et mode de connexion vérifiés/.test(String(h.quoi || '')));
  if (!passage) return { resultat: 'écart', raison: 'aucun passage du robot dans l’historique à la date « vérifié » (statut posé autrement ?)' };
  const f = info.champ === 'identifiant' ? identifiantHorsFormat(info.valeur) : null;
  if (f) return { resultat: 'écart', raison: `identifiant hors format : ${f}` };
  return { resultat: 'confirmé', raison: 'passage du robot daté dans l’historique, valeur identique à la fiche' };
}

/** Sites ouverts dont les règles n'ont pas été relues depuis plus de 12 mois (ou jamais). @param {any[]} sites @param {string} auj */
export function reglesARelire(sites, auj) {
  // seule la date du dernier passage compte ici (un écart ou une modification sont déjà « à revérifier » à l'écran)
  return (sites || []).filter((s) => !s.clos && statutSite({ verifie_le: s.verifie_le }, auj) !== 'vérifié')
    .map((s) => ({ id: s.id, site: s.site, derniere_lecture: s.verifie_le ? dateParis(s.verifie_le) : null }));
}

/**
 * Tirage du mois (pur). Jamais vert sans information tirée ni restauration récente.
 * @param {{ sites: any[], auj: string, quand: string, restauration?: string | null, n?: number }} o
 */
export function tirageMensuel({ sites, auj, quand, restauration = null, n = NB_TIRAGE }) {
  const mois = String(auj).slice(0, 7), graine = graineDuMois(mois);
  const population = informationsVerifiees(sites, auj);
  const tirees = tirer(population, n, graine).map((i) => ({ id: i.id, nom: i.nom, champ: i.champ, ...secondMoyen(i, sites) }));
  const ecarts = tirees.filter((t) => t.resultat !== 'confirmé');
  const regles = reglesARelire(sites, auj);
  const joursRest = restauration ? Math.floor((Date.parse(auj) - Date.parse(dateParis(restauration))) / 864e5) : null;
  const restOk = joursRest !== null && joursRest >= 0 && joursRest <= JOURS_RESTAURATION;
  const problemes = [
    ...(population.length ? [] : ['aucune information « vérifiée » à tirer : contrôle impossible']),
    ...(population.length && population.length < n ? [`seulement ${population.length} information(s) « vérifiée(s) » (${n} attendues)`] : []),
    ...ecarts.map((e) => `${e.nom} · ${e.champ} : ${e.raison}`),
    ...(restOk ? [] : [restauration ? `dernière restauration de sauvegarde il y a ${joursRest} jours (plus de ${JOURS_RESTAURATION})` : 'aucune restauration de sauvegarde notée']),
    ...(regles.length ? [`${regles.length} site(s) aux règles non relues depuis 12 mois`] : [])
  ];
  return {
    mois, graine, tire_le: quand, population: population.length, tirees, ecarts: ecarts.length,
    regles_a_relire: regles, restauration: { le: restauration || null, ok: restOk },
    ok: population.length > 0 && !ecarts.length && restOk && !regles.length, problemes
  };
}

/** Le tirage du mois manque-t-il ? (à partir du 3 du mois). @param {any} journal valeur de qg_etat « controle-du-controle » @param {string} auj */
export function tirageManquant(journal, auj) {
  const mois = String(auj).slice(0, 7);
  if (journal && journal.tirages && journal.tirages[mois]) return null;
  return Number(String(auj).slice(8, 10)) >= 3 ? `aucun tirage du contrôle du contrôle tracé pour ${mois}` : null;
}

/**
 * Tirage du mois tracé une seule fois (le 2e appel du mois rend la trace existante, jamais réécrite).
 * @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any>, lireSites: () => Promise<any[]>, maintenant?: Date }} o
 */
export async function controleDuControle({ lire, ecrire, lireSites, maintenant = new Date() }) {
  const quand = maintenant.toISOString(), auj = dateParis(quand), mois = auj.slice(0, 7);
  const journal = valeurEtat(await lire(CLE_TRACE)) || {};
  const tirages = journal.tirages && typeof journal.tirages === 'object' ? journal.tirages : {};
  if (tirages[mois]) return { deja: true, ...tirages[mois] };
  const sauvegarde = valeurEtat(await lire('sauvegarde'));
  const trace = tirageMensuel({ sites: await lireSites(), auj, quand, restauration: (sauvegarde && sauvegarde.quand) || null });
  // les 24 derniers mois gardés
  const garde = Object.fromEntries(Object.entries({ ...tirages, [mois]: trace }).sort(([a], [b]) => a.localeCompare(b)).slice(-24));
  await ecrire(CLE_TRACE, { tirages: garde });
  return { deja: false, ...trace };
}

/** Branchement serveur (op garde quoi=controle-du-controle). */
export async function controleDuControleServeur() {
  const { etatLire, etatEcrire } = await import('./_souvenirs.js');
  const { lireSites } = await import('./_sites.js');
  return controleDuControle({ lire: etatLire, ecrire: etatEcrire, lireSites: async () => (await lireSites(etatLire)).liste });
}

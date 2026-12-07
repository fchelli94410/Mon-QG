// Formats contrôlés (V8 du cahier des charges, DC17 du 06/12/2026). Fonctions pures, sans dépendance.
// SIRET (14 chiffres, clé de Luhn, ou somme des chiffres multiple de 5 pour La Poste, SIREN 356000000), IBAN (clé 97,
// longueur du pays, espaces ou tirets admis), e-mail, date (vraie date du calendrier, AAAA-MM-JJ ou JJ/MM/AAAA), montant
// (centimes au plus : « 1 840,00 € », « 12,5 », « +12,30 », « −12,30 », 1234.5 en nombre). Une valeur hors format est REFUSÉE avec
// sa raison, jamais corrigée en silence. Branché aux points de saisie : identifiant des sites (api/_sites.js), registre
// LMNP (api/_lmnp.js ligneChargeValide, api/_lmnp_decisions.js majReportLMNP), chiffres notés (api/_gestion.js noterChiffre).
// Tests : tests/controle-du-controle.test.js.

const luhn = (ch) => { let s = 0; for (let i = 0; i < ch.length; i++) { let d = Number(ch[ch.length - 1 - i]); if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; } return s % 10 === 0; };
const LONGUEURS_IBAN = { FR: 27, MC: 27, DE: 22, BE: 16, ES: 24, IT: 27, LU: 20, NL: 18, PT: 25, CH: 21, GB: 22, IE: 22, AT: 20 };
function cleIban(t) {
  let reste = 0;
  for (const c of t.slice(4) + t.slice(0, 4)) { const v = /\d/.test(c) ? c : String(c.charCodeAt(0) - 55); for (const d of v) reste = (reste * 10 + Number(d)) % 97; }
  return reste === 1;
}
const dateReelle = (a, m, j) => { const d = new Date(Date.UTC(a, m - 1, j)); return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j; };
const MONTANT_MAX = 1e12; // mille milliards d'euros : au-delà, c'est une erreur de lecture (1e21…)

/** Contrôles par type : null si la valeur est bonne, sinon la raison du refus. */
export const FORMATS = {
  /** @param {any} v */
  siret(v) {
    const t = String(v ?? '').replace(/[\s.]/g, '');
    if (!/^\d{14}$/.test(t)) return 'un SIRET a 14 chiffres';
    const ok = luhn(t) || (t.startsWith('356000000') && [...t].reduce((s, d) => s + Number(d), 0) % 5 === 0);
    return ok ? null : 'clé du SIRET fausse (chiffre mal recopié ?)';
  },
  /** @param {any} v */
  iban(v) {
    const t = String(v ?? '').replace(/[\s-]/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t)) return 'un IBAN commence par 2 lettres et 2 chiffres (FR76…)';
    const lg = LONGUEURS_IBAN[t.slice(0, 2)];
    if (lg && t.length !== lg) return `un IBAN ${t.slice(0, 2)} a ${lg} caractères`;
    return cleIban(t) ? null : 'clé de l’IBAN fausse (caractère mal recopié ?)';
  },
  /** @param {any} v */
  email(v) {
    const t = String(v ?? '').normalize('NFC').trim();
    // lettres accentuées admises (prénom@orange.fr, domaines internationaux)
    return t.length <= 254 && /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*@[\p{L}\p{N}]([\p{L}\p{N}-]*[\p{L}\p{N}])?(\.[\p{L}\p{N}]([\p{L}\p{N}-]*[\p{L}\p{N}])?)*\.\p{L}{2,}$/u.test(t) ? null : 'adresse e-mail mal écrite (nom@domaine.fr)';
  },
  /** AAAA-MM-JJ ou JJ/MM/AAAA, date qui existe. @param {any} v */
  date(v) {
    const t = String(v ?? '').trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t), fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
    const p = iso ? [iso[1], iso[2], iso[3]] : fr ? [fr[3], fr[2], fr[1]] : null;
    if (!p) return 'date à écrire AAAA-MM-JJ ou JJ/MM/AAAA';
    return dateReelle(Number(p[0]), Number(p[1]), Number(p[2])) ? null : 'cette date n’existe pas';
  },
  /** Montant au centime : 1234.56, 1 234,56, 1840,00 €, 12,5, +12,30, −12,30 (2 décimales au plus). @param {any} v */
  montant(v) {
    if (typeof v === 'number') {
      if (!Number.isFinite(v) || Math.abs(v) >= MONTANT_MAX) return 'montant illisible ou démesuré';
      return Math.abs(Math.round(v * 100) - v * 100) < 1e-6 ? null : 'montant au centime près (2 décimales au plus)';
    }
    const t = String(v ?? '').trim().replace(/[  ]/g, ' ');
    if (!/^[+\-−]?(\d{1,3}( \d{3})+|\d+)([.,]\d{1,2})?( ?€)?$/.test(t)) return 'montant au centime près (ex. 1 234,56 ou 12,5)';
    return Math.abs(montantEnNombre(t)) >= MONTANT_MAX ? 'montant démesuré' : null;
  }
};
export const TYPES_FORMAT = Object.keys(FORMATS);

/** Montant écrit (déjà contrôlé) en nombre : « −1 840,00 € » → -1840. @param {any} v */
export function montantEnNombre(v) {
  if (typeof v === 'number') return v;
  return Number(String(v ?? '').trim().replace(/[\s  €]/g, '').replace('−', '-').replace(',', '.'));
}

/** Raison du refus, ou null. Type inconnu = refusé (jamais « bon par défaut »). @param {string} type @param {any} valeur */
export function controlerFormat(type, valeur) {
  const f = FORMATS[type];
  if (!f) return `format « ${String(type).slice(0, 40)} » inconnu`;
  if (valeur == null || String(valeur).trim() === '') return 'valeur vide';
  return f(valeur);
}

/**
 * Fiche contrôlée champ par champ selon un schéma { champ: type } : la première valeur hors format est refusée.
 * Un champ absent (ou vide si `facultatifs` le cite) n'est pas contrôlé.
 * @param {Record<string, any>} fiche @param {Record<string, string>} schema @param {{ facultatifs?: string[] }} [o]
 * @returns {{ erreur: string, champ: string } | { valeurs: Record<string, any> }}
 */
export function refuserHorsFormat(fiche, schema, { facultatifs = [] } = {}) {
  for (const [champ, type] of Object.entries(schema)) {
    if (!fiche || !(champ in fiche)) continue;
    if (facultatifs.includes(champ) && (fiche[champ] == null || fiche[champ] === '')) continue;
    const r = controlerFormat(type, fiche[champ]);
    if (r) return { erreur: `${champ} refusé : ${r}`, champ };
  }
  return { valeurs: { ...fiche } };
}

/** Identifiant de site écrit comme une adresse e-mail (texte avant et après l'arobase, un seul mot) : doit en être une vraie.
 * « @pseudo » n'est pas une adresse. @param {any} t */
export const identifiantHorsFormat = (t) => { const x = String(t || '').normalize('NFC').trim(); return /^[^\s@]+@[^\s]*$/.test(x) ? FORMATS.email(x) : null; };

/** Règle de comparaison UNIQUE des valeurs lues (identifiant, mode…) : NFC, accents retirés, minuscules, espaces de bout
 * retirés (« Frédéric@Orange.fr » = « frederic@orange.fr »). Partagée par api/_sites.js et api/_controle_controle.js. @param {any} v */
export const normaliser = (v) => String(v ?? '').normalize('NFC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Vrai si deux valeurs sont les mêmes selon la règle unique. @param {any} a @param {any} b */
export const memeValeur = (a, b) => normaliser(a) === normaliser(b);

/** V8 (07/12) : liste FERMÉE des modes de connexion équivalents (écrits en forme normalisée). Le robot du PC n'affirme que
 * « Mot de passe seul » ; la fiche peut dire « Mot de passe seul / site » ou « Mot de passe » : même mode. */
export const MODES_EQUIVALENTS = [['mot de passe seul', 'mot de passe seul / site', 'mot de passe']];
const cleMode = (v) => normaliser(v).replace(/\s*\/\s*/g, ' / ').replace(/\s+/g, ' ');
/**
 * Comparaison d'une valeur vue à la fiche, par champ. Identifiant : règle unique memeValeur (« même » ou « différent »).
 * Mode : « même » si memeValeur ou même groupe de la liste fermée ; « différent » seulement si les deux modes sont dans la
 * liste fermée et dans deux groupes différents ; sinon « non comparable » (= contrôle impossible, jamais vert ni rouge).
 * @param {string} champ @param {any} vu @param {any} fiche @returns {'même' | 'différent' | 'non comparable'}
 */
export function comparerChamp(champ, vu, fiche) {
  if (memeValeur(vu, fiche)) return 'même';
  if (champ !== 'mode') return 'différent';
  const g = (v) => MODES_EQUIVALENTS.findIndex((l) => l.includes(cleMode(v)));
  const a = g(vu), b = g(fiche);
  return a < 0 || b < 0 ? 'non comparable' : a === b ? 'même' : 'différent';
}

// Lot recherche-immo-2 (28/12/2026, plan de reconstruction, étape 77, D2) : recherche des papiers d'achat de chaque bien (acte,
// décompte du notaire) dans les fichiers déjà listés par l'op piecesbiens (robot « Classement »), par leur chemin et leur nom,
// SANS les ouvrir. Règle et mots : config/papiers-achat.json. Par bien et par type : « trouve » (identifiants OneDrive, aucun
// choisi : un papier à rattacher, jamais une preuve), « absent-des-dossiers » (dossiers de la portée tous listés en entier, rien
// ne correspond ; mails non fouillés), « non-cherche » sinon. Le mot « manquant » n'est jamais écrit ici. Module partagé par le
// robot (construire, envoyer) et le serveur (contrôler, api/_compta_recherche.js › recherche-immo:<an>). Aucun nom de fichier
// n'est rangé ni écrit au journal : identifiants, comptes et codes seulement.

export const VERSION_RECHERCHE_IMMO = 1;
export const CAUSES = ['erreur', 'non-parcouru', 'archive-non-ouverte'];
export const ETATS = ['trouve', 'absent-des-dossiers', 'non-cherche'];
const CODES = ['schema', 'sauvegarde', 'refuse', 'ecriture', 'muet'];
const SANS_REESSAI = ['schema', 'sauvegarde', 'refuse'];
const BIENS_MAX = 50, IDS_MAX = 50, INCOMPLETS_MAX = 100;

const nfc = (/** @type {any} */ s) => String(s ?? '').normalize('NFC');
/** mots d'un texte : minuscules sans accents, découpé sur tout caractère hors [a-z0-9] @param {string} t @returns {string[]} */
export const motsDe = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * le fichier est-il de ce type ? groupes cherchés dans le chemin et le nom (ou le nom seul), mots exclus dans le nom seul
 * @param {{ champ: string, variantes: string[][][], exclus: string[] }} type @param {{ chemin?: string, nom: string }} f
 */
export function correspond(type, f) {
  const nom = new Set(motsDe(f.nom));
  if (type.exclus.some((m) => nom.has(m))) return false;
  const mots = type.champ === 'nom' ? nom : new Set(motsDe(`${f.chemin || ''}/${f.nom}`));
  return type.variantes.some((v) => v.every((groupe) => groupe.some((m) => mots.has(m))));
}

const premier = (/** @type {any} */ chemin) => nfc(String(chemin || '').split('/')[0]);
const ext = (/** @type {string} */ nom) => { const m = /\.([^./]+)$/.exec(String(nom)); return m ? m[1].toLowerCase() : ''; };

/**
 * @param {{ an: number, lp: { pieces?: any[], horsNom?: any[], sousIncomplets?: any[] }, config: any, autres: { bien: string, sous: string[] }[], biens: string[] }} o
 */
export function construireRechercheImmo({ an, lp, config, autres, biens }) {
  const fichiers = [...(lp.pieces || []), ...(lp.horsNom || [])];
  const achats = new Map(Object.entries(config.achat || {}).map(([b, s]) => [nfc(b), /** @type {string[]} */ (s).map(nfc)]));
  return {
    v: VERSION_RECHERCHE_IMMO, an, mots: config.version, mails: 'non-fouilles',
    biens: biens.map((brut) => {
      const bien = nfc(brut), sous = achats.get(bien) || [];
      const lus = new Set((autres.find((a) => nfc(a.bien) === bien)?.sous || []).map(nfc));
      const configOk = sous.length > 0 && sous.every((s) => lus.has(s));
      const siens = fichiers.filter((x) => nfc(x.dossier) === bien);
      const achat = siens.filter((x) => sous.includes(premier(x.chemin)));
      /** @type {{ sous: string, cause: string }[]} */ const incomplets = [];
      const noter = (/** @type {string} */ s, /** @type {string} */ cause) => { if (!incomplets.some((x) => x.sous === s && x.cause === cause)) incomplets.push({ sous: s, cause }); };
      for (const x of lp.sousIncomplets || []) if (nfc(x.bien) === bien) noter(nfc(x.sous), CAUSES.includes(x.cause) ? x.cause : 'erreur'); // cause inconnue : comptée incomplète, jamais ignorée
      for (const x of achat) if ((config.archives || []).includes(ext(x.nom))) noter(premier(x.chemin), 'archive-non-ouverte');
      const types = config.types.map((/** @type {any} */ t) => {
        if (!configOk) return { type: t.id, etat: 'non-cherche', ids: [] };
        const ids = [...new Set((t.portee === 'achat' ? achat : siens).filter((x) => correspond(t, x)).map((x) => String(x.id)))].sort();
        const complet = t.portee === 'achat' ? !incomplets.some((x) => sous.includes(x.sous)) : incomplets.length === 0;
        return { type: t.id, etat: ids.length ? 'trouve' : complet ? 'absent-des-dossiers' : 'non-cherche', ids };
      });
      return { bien, achat: configOk ? sous : [], incomplets, types };
    }),
  };
}

const exact = (/** @type {any} */ o, /** @type {string[]} */ cles) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === cles.length && cles.every((k) => Object.hasOwn(o, k));
const texte = (/** @type {any} */ s, max = 200) => typeof s === 'string' && s.length > 0 && s.length <= max;

/** schéma fermé ; dernière barrière contre un faux « absent-des-dossiers » @param {any} v @param {any} config @returns {boolean} */
export function controlerRechercheImmo(v, config) {
  if (!exact(v, ['v', 'an', 'mots', 'mails', 'biens']) || v.v !== VERSION_RECHERCHE_IMMO || !Number.isInteger(v.an) || v.an < 2000 || v.an > 2100) return false;
  if (v.mots !== config?.version || v.mails !== 'non-fouilles' || !Array.isArray(v.biens) || v.biens.length === 0 || v.biens.length > BIENS_MAX) return false;
  // relecture du lot (MOYEN 2) : noms déjà en NFC ; sous-dossiers d'achat = ceux de la configuration du bien, ou aucun (tout « non-cherche »)
  const enNfc = (/** @type {any} */ s) => typeof s === 'string' && s === s.normalize('NFC');
  const achats = new Map(Object.entries(config.achat || {}).map(([b, l]) => [nfc(b), JSON.stringify(/** @type {string[]} */ (l).map(nfc))]));
  const ids = config.types.map((/** @type {any} */ t) => t.id);
  const bienOk = (/** @type {any} */ b) => {
    if (!exact(b, ['bien', 'achat', 'incomplets', 'types']) || !texte(b.bien, 100) || !Array.isArray(b.achat) || b.achat.length > 10 || !b.achat.every((/** @type {any} */ s) => texte(s))) return false;
    if (!enNfc(b.bien) || !b.achat.every(enNfc) || (b.achat.length > 0 && JSON.stringify(b.achat) !== achats.get(b.bien))) return false;
    if (!Array.isArray(b.incomplets) || b.incomplets.length > INCOMPLETS_MAX || !b.incomplets.every((/** @type {any} */ x) => exact(x, ['sous', 'cause']) && texte(x.sous) && enNfc(x.sous) && CAUSES.includes(x.cause))) return false;
    if (!Array.isArray(b.types) || b.types.length !== ids.length) return false;
    return b.types.every((/** @type {any} */ t, /** @type {number} */ i) => {
      if (!exact(t, ['type', 'etat', 'ids']) || t.type !== ids[i] || !ETATS.includes(t.etat) || !Array.isArray(t.ids) || t.ids.length > IDS_MAX) return false;
      if (!t.ids.every((/** @type {any} */ x) => texte(x)) || new Set(t.ids).size !== t.ids.length || (t.etat === 'trouve') !== (t.ids.length > 0)) return false;
      if (t.etat !== 'absent-des-dossiers') return true;
      const portee = config.types[i].portee;
      return b.achat.length > 0 && (portee === 'achat' ? !b.incomplets.some((/** @type {any} */ x) => b.achat.includes(x.sous)) : b.incomplets.length === 0);
    });
  };
  return v.biens.every(bienOk) && new Set(v.biens.map((/** @type {any} */ b) => b.bien)).size === v.biens.length;
}

/**
 * Envoi du robot : 3 essais au plus, chacun borné ; jamais d'exception ; code en liste fermée, jamais le texte du serveur.
 * @param {{ an: number, resultat: any, config: any, appel: (q: string, corps?: any) => Promise<any>, delais?: { essai?: number, pauses?: number[] } }} o
 * @returns {Promise<{ ok: boolean, code: string | null }>}
 */
export async function envoyerRechercheImmo({ an, resultat, config, appel, delais = {} }) {
  if (!controlerRechercheImmo(resultat, config)) return { ok: false, code: 'schema' };
  const pauses = delais.pauses || [3000, 6000];
  let code = 'muet';
  for (let essai = 0; essai <= pauses.length; essai++) {
    if (essai) await new Promise((ok) => setTimeout(ok, pauses[essai - 1]));
    /** @type {any} */ let minuterie;
    const limite = new Promise((ok) => { minuterie = setTimeout(() => ok(null), delais.essai || 60000); });
    const r = /** @type {any} */ (await Promise.race([Promise.resolve().then(() => appel('op=rechercheimmo', { an, resultat })).catch(() => null), limite]));
    clearTimeout(minuterie);
    if (r?.ok === true && r.biens === resultat.biens.length) return { ok: true, code: null };
    code = r?.ok === false && CODES.includes(r.code) ? r.code : 'muet';
    if (SANS_REESSAI.includes(code)) break;
  }
  return { ok: false, code };
}

/**
 * Étape du robot, après la liste des pièces des biens : rien n'est envoyé sans liste ; journal = comptes et code seulement.
 * @param {{ an: number, lp: any, appel: (q: string, corps?: any) => Promise<any>, log?: (l: string) => void, delais?: any, config?: any, autres?: any[], biens?: string[] }} o
 */
export async function etapeRechercheImmo({ an, lp, appel, log = (l) => console.log(l), delais, config, autres, biens }) {
  if (!lp || lp.ok !== true) return null;
  const { readFileSync } = await import('node:fs');
  const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../config/${f}`, import.meta.url), 'utf8'));
  const cfg = config || lire('papiers-achat.json');
  const resultat = construireRechercheImmo({ an, lp, config: cfg, autres: autres || lire('intermediaires.json').piecesBiens?.autres || [], biens: biens || Object.keys(lire('plan-comptable-lmnp.json').immobilisations?.Constructions || {}) });
  const r = await envoyerRechercheImmo({ an, resultat, config: cfg, appel, delais });
  const compte = (/** @type {string} */ e) => resultat.biens.reduce((n, b) => n + b.types.filter((t) => t.etat === e).length, 0);
  log(r.ok ? `recherche des papiers d'achat rangée en base : ${resultat.biens.length} bien(s), ${compte('trouve')} trouvé(s), ${compte('absent-des-dossiers')} absent(s) des dossiers, ${compte('non-cherche')} non cherché(s)` : `recherche des papiers d'achat non rangée en base (${r.code})`);
  return r;
}

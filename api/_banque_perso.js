// Banque perso, fin de COL5 (06/12/2026) : PayPal perso, comptes non repris, ligne de la feuille de contrôle perso.
// - PayPal n'est pas lu par le robot du pointage : un relevé PayPal de l'année est cherché dans OneDrive
//   (config/perso.json › releves.paypal.dossier) et lu. Sans relevé : « relevé PayPal à fournir ». OneDrive en panne ou relevé
//   illisible : « non vérifié ». « lu » seulement pour un relevé au nom de Franck (sans nom de société) qui couvre les 12 mois ;
//   sinon « relevé partiel, mois manquants : … ». Le relevé de l'année N n'est demandé qu'à partir du 15/01/N+1 (avant : « à venir »).
// - Années déposées ou closes (avant 2026, déclaration déposée, année close) : pas de ligne banque rouge (feuille signée intacte).
// - La feuille de contrôle perso porte une ligne « banque » : débits perso jugés, « à justifier » de plus de 45 jours,
//   sans statut, PayPal, comptes non repris (LCL, bunq) avec leur raison. Bloquante si un point n'est pas vert.
// - 06/12 (suite) : l'export CSV d'activité PayPal est lu au format réel et chaque dépense est jugée (api/_paypal.js) ;
//   période du relevé prise dans son nom (« (2026-01-03 au 2026-12-01) ») : un mois pas couvert en entier manque (« partiel »).
import { PERSO, LMNP, PRENOM } from './_config.js';
import { lireCsvPaypal, depensesPaypal, textePaypalJuge, dossierRecusDons } from './_paypal.js';

const G = 'https://graph.microsoft.com/v1.0';
const LISIBLE = /\.(pdf|csv|xlsx|txt)$/i;

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const cfgPaypal = () => /** @type {any} */ ((PERSO.releves && PERSO.releves.paypal) || {});
const re = (v, defaut) => (v instanceof RegExp ? v : v && v.re ? new RegExp(v.re, 'i') : defaut);

/** Opérations datées de l'année `an` (une ligne = une date et un montant), débits (montants négatifs) et mois couverts
 * (période écrite « 01/01/AAAA - 31/12/AAAA » ou « du … au … », sinon mois des opérations). */
export function operationsPaypal(texte, an) {
  let operations = 0, debits = 0;
  const mois = new Set();
  const date = new RegExp(`(?:\\b\\d{1,2}[/.](\\d{1,2})[/.]${an}\\b|\\b${an}-(\\d{2})-\\d{2}\\b)`);
  const t = String(texte || '');
  const per = new RegExp(`\\b\\d{1,2}[/.](\\d{1,2})[/.]${an}\\s*(?:-|–|au|à)\\s*\\d{1,2}[/.](\\d{1,2})[/.]${an}\\b`).exec(t);
  if (per) for (let m = Number(per[1]); m <= Number(per[2]); m++) mois.add(m);
  for (const l of t.split('\n')) {
    const d = date.exec(l);
    if (!d) continue;
    const m = /(-|−)?\s?\d{1,3}(?:[  .]\d{3})*,\d{2}\b/.exec(l.replace(d[0], ''));
    if (!m) continue;
    operations++;
    mois.add(Number(d[1] || d[2]));
    if (m[1]) debits++;
  }
  return { operations, debits, mois: [...mois].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b) };
}

const fr = (d) => String(d).split('-').reverse().join('/');
const finMois = (an, m) => new Date(Date.UTC(an, m, 0)).toISOString().slice(0, 10);
const jours = (a, b) => (Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000;
// Période d'un export CSV, ramenée à l'année. Celle écrite dans le nom (« (2026-01-03 au 2026-12-01) ») n'est crue que si toutes
// les opérations de l'année sont dedans ; sinon de la 1re à la dernière opération. Relecture du 06/12 : une 1re opération à plus de
// 45 jours du début, ou une dernière à plus de 45 jours de la fin, raccourcit la période (mois non couverts = « partiel », raison dite).
// Un mois n'est couvert que si la période contient tous ses jours (03/01 → 01/12 : janvier et décembre manquent).
function periodeCsv(nom, rows, an) {
  const m = /(\d{4}-\d{2}-\d{2})\s*(?:au|à|-|_)\s*(\d{4}-\d{2}-\d{2})/.exec(String(nom));
  const dates = rows.map((r) => r.date).filter((d) => String(d).startsWith(String(an))).sort();
  if (!dates.length) return null;
  const raisons = [];
  let du, au;
  if (m && dates[0] >= m[1] && dates.at(-1) <= m[2]) { du = m[1]; au = m[2]; } else {
    du = dates[0]; au = dates.at(-1);
    if (m) raisons.push(`opérations hors de la période écrite dans le nom (${fr(m[1])} au ${fr(m[2])}) : période prise dans le contenu`);
  }
  du = du < `${an}-01-01` ? `${an}-01-01` : du; au = au > `${an}-12-31` ? `${an}-12-31` : au;
  if (jours(du, dates[0]) > 45) { raisons.push(`1re opération le ${fr(dates[0])}, plus de 45 jours après le début annoncé (${fr(du)})`); du = dates[0]; }
  if (jours(dates.at(-1), au) > 45) { raisons.push(`dernière opération le ${fr(dates.at(-1))}, plus de 45 jours avant la fin annoncée (${fr(au)})`); au = dates.at(-1); }
  return { du, au, raisons };
}
const moisCouverts = ({ du, au }) => Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => { const an = Number(du.slice(0, 4)), d = `${an}-${String(m).padStart(2, '0')}-01`; return du <= d && au >= finMois(an, m); });

/** Date (AAAA-MM-JJ) à partir de laquelle le relevé PayPal de l'année `an` est demandé : 15/01/N+1. */
export const paypalDemandeLe = (an) => `${an + 1}-${cfgPaypal().demandeLe || '01-15'}`;

/**
 * État du relevé PayPal perso de l'année.
 * @param {number} an
 * @param {{ lister: () => Promise<{ nom: string, dossier: string }[]>, lire: (f: { nom: string, dossier: string }) => Promise<string>, aujourdhui?: string }} deps
 */
export async function etatPaypal(an, { lister, lire, aujourdhui = new Date().toISOString().slice(0, 10) }) {
  const du = aujourdhui >= paypalDemandeLe(an), jj = paypalDemandeLe(an).split('-').reverse().join('/');
  const aVenir = (detail) => ({ etat: 'à venir', du: false, texte: `relevé PayPal ${an} à demander à partir du ${jj}${detail ? ` (${detail})` : ''}` });
  let fichiers;
  try { fichiers = await lister(); } catch (e) { return { etat: 'non vérifié', du, erreur: `relevé PayPal non vérifié : ${/** @type {any} */ (e).message}` }; }
  const de = (fichiers || []).filter((f) => LISIBLE.test(f.nom) && /paypal/i.test(`${f.dossier}/${f.nom}`) && String(f.nom).includes(String(an)));
  if (!de.length) return du ? { etat: 'à fournir', du, alerte: `relevé PayPal à fournir : aucun relevé ${an} dans « ${cfgPaypal().dossier || 'PayPal'} » (PayPal › Activité › Relevés)` } : aVenir('');
  const titulaire = re(cfgPaypal().titulaire, /$^/), societes = re(cfgPaypal().societes, /$^/);
  const erreurs = [], mois = new Set(), releves = [], periodes = [], lignes = [], ids = new Set();
  let pdf = /** @type {{ operations: number, debits: number } | null} */ (null), sansNom = false;
  for (const f of de) {
    try {
      const texte = await lire(f);
      // 06/12 (format réel) : l'export CSV d'activité ne porte ni le nom ni l'adresse du titulaire : retenu s'il est rangé dans le
      // dossier PayPal perso (config/perso.json › releves.paypal.dossier), à prouver par son contenu (dépenses, financements
      // retrouvés sur un compte perso : api/_paypal.js › preuvePaypal) ; un relevé PDF doit porter le nom de Franck
      const csv = lireCsvPaypal(texte), dossierPerso = !!cfgPaypal().dossier && `${f.dossier}/`.startsWith(`${cfgPaypal().dossier}/`), nomEcrit = titulaire.test(texte);
      if (!nomEcrit && !(csv && dossierPerso)) { erreurs.push(`${f.nom} : titulaire non reconnu (ni le nom ni l'adresse de ${PRENOM})`); continue; }
      if (societes.test(texte)) { erreurs.push(`${f.nom} : relevé d'une société, pas le PayPal perso`); continue; }
      if (csv) {
        const p = periodeCsv(f.nom, csv, an);
        if (!p && !csv.some((r) => r.illisible)) { erreurs.push(`${f.nom} : aucune opération ${an} lue`); continue; }
        if (p) { periodes.push(p); moisCouverts(p).forEach((m) => mois.add(m)); }
        // plusieurs exports : une opération vue deux fois (même numéro de transaction) ne compte qu'une fois
        for (const r of csv) { if (r.id && ids.has(r.id)) continue; if (r.id) ids.add(r.id); lignes.push(r); }
        releves.push(`${f.dossier}/${f.nom}`); sansNom = sansNom || !nomEcrit;
        continue;
      }
      const o = operationsPaypal(texte, an);
      if (!o.operations) { erreurs.push(`${f.nom} : aucune opération ${an} lue`); continue; }
      o.mois.forEach((m) => mois.add(m));
      releves.push(`${f.dossier}/${f.nom}`);
      pdf = pdf ? { operations: pdf.operations + o.operations, debits: pdf.debits + o.debits } : o;
    } catch (e) { erreurs.push(`${f.nom} : ${/** @type {any} */ (e).message}`); }
  }
  if (!releves.length) return { etat: 'non vérifié', du, erreur: `relevé PayPal illisible (${erreurs.join(' ; ')})` };
  const lu = /** @type {any} */ ({ releve: releves[0], ...(releves.length > 1 ? { releves } : {}), operations: pdf ? pdf.operations : 0, debits: pdf ? pdf.debits : 0, ...(erreurs.length ? { erreurs } : {}) });
  if (lignes.length) {
    // remboursements cherchés dans tous les exports à la fois
    const d = depensesPaypal(lignes, an);
    Object.assign(lu, { operations: lu.operations + d.operations, debits: lu.debits + d.depenses.length, depenses: d.depenses, annulees: d.annulees, ...(d.illisibles.length ? { illisibles: d.illisibles } : {}) });
    // relecture du 06/12 : export sans nom de titulaire et sans aucune dépense (ex. PayPal d'une société, que des recettes) : jamais « lu »
    if (sansNom && !d.depenses.length) return { etat: 'à vérifier', du, ...lu, alerte: `export PayPal sans nom de titulaire et sans aucune dépense : rien ne prouve que c'est le PayPal perso (export d'une société ?) : à vérifier` };
    if (sansNom) lu.preuve = 'à prouver';
  }
  if (periodes.length) lu.periode = { du: periodes.map((p) => p.du).sort()[0], au: periodes.map((p) => p.au).sort().at(-1) };
  const raisons = periodes.flatMap((p) => p.raisons);
  const manquants = MOIS.filter((_, i) => !mois.has(i + 1));
  if (!manquants.length) return { etat: 'lu', du, ...lu };
  const dates = lu.periode ? ` (relevé du ${fr(lu.periode.du)} au ${fr(lu.periode.au)}${raisons.length ? ` ; ${raisons.join(' ; ')}` : ''})` : '';
  return du ? { etat: 'partiel', du, ...lu, manquants, alerte: `relevé partiel, mois manquants : ${manquants.join(', ')}${dates}` } : { ...aVenir(`relevé partiel lu, mois manquants : ${manquants.join(', ')}${dates}`), ...lu };
}

// Résultat PayPal partagé par les appels proches (feuille, plan B, saisie, etat) : 60 s ; une panne n'est jamais gardée.
const PARTAGE = new Map();
/** @param {number} an @param {() => Promise<any>} calcul */
export function paypalPartage(an, calcul) {
  const c = PARTAGE.get(an);
  if (c && c.exp > Date.now()) return c.p;
  const p = Promise.resolve().then(calcul);
  PARTAGE.set(an, { p, exp: Date.now() + 60000 });
  p.then((r) => { if (!r || r.etat === 'non vérifié') PARTAGE.delete(an); }, () => PARTAGE.delete(an));
  return p;
}

/** Lecture réelle dans OneDrive : dossier PayPal et ses sous-dossiers de l'année (et de l'année suivante). */
export function paypalOneDrive(at, an) {
  const dossier = PERSO.releves && PERSO.releves.paypal && PERSO.releves.paypal.dossier;
  const enfants = async (chemin) => {
    const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/children?$top=999&$select=name,folder,file`, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 404) return null;
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès OneDrive refusé'), { reconnect: true });
    if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
    return /** @type {{ name: string, folder?: any, file?: any }[]} */ ((await r.json()).value || []);
  };
  return {
    lister: async () => {
      if (!dossier) throw new Error('dossier PayPal absent de config/perso.json › releves.paypal');
      const haut = await enfants(dossier);
      if (!haut) return [];
      const out = haut.filter((x) => x.file).map((x) => ({ nom: x.name, dossier }));
      for (const d of haut.filter((x) => x.folder && [String(an), String(an + 1)].includes(x.name))) out.push(...((await enfants(`${dossier}/${d.name}`)) || []).filter((x) => x.file).map((x) => ({ nom: x.name, dossier: `${dossier}/${d.name}` })));
      return out;
    },
    lire: async (f) => (await import('./_compta.js')).texteDe(at, f)
  };
}

/** 06/12 (COL5, règle perso des dons) : fichiers du dossier des reçus fiscaux de l'année (« 31 - Impôts/Revenus AAAA »,
 * sous-dossiers compris sur un niveau). Dossier absent = aucun reçu ; OneDrive en panne = erreur (reçus « non vérifié »). */
export async function recusDonsOneDrive(at, an) {
  const lister = async (chemin) => {
    const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/children?$top=999&$select=name,folder,file`, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 404) return [];
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès OneDrive refusé'), { reconnect: true });
    if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
    return /** @type {{ name: string, folder?: any, file?: any }[]} */ ((await r.json()).value || []);
  };
  const dossier = dossierRecusDons(an), haut = await lister(dossier);
  const out = haut.filter((x) => x.file).map((x) => ({ nom: x.name, dossier }));
  for (const d of haut.filter((x) => x.folder)) out.push(...(await lister(`${dossier}/${d.name}`)).filter((x) => x.file).map((x) => ({ nom: x.name, dossier: `${dossier}/${d.name}` })));
  return out;
}

const s = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Ligne « banque » de la feuille de contrôle perso, depuis le résultat de debitsSociete (perso).
 * @param {{ juge?: any, erreurs?: string[], exemptee?: string } | null | undefined} banque
 * @returns {{ texte: string, bloquant: boolean, exemptee?: boolean, paypal: any, nonRepris: any[] }}
 */
export function ligneBanquePerso(banque) {
  if (banque && banque.exemptee) return { texte: `Banque perso non contrôlée sur cette feuille : ${banque.exemptee}`, bloquant: false, exemptee: true, paypal: null, nonRepris: [] };
  const j = banque && banque.juge;
  if (!j) {
    const err = (banque && banque.erreurs && banque.erreurs.length) ? banque.erreurs.join(' ; ') : 'banque perso non lue';
    return { texte: `Banque perso non vérifiée : ${err}`, bloquant: true, paypal: null, nonRepris: [] };
  }
  const retard = j.enRetard.length + ((j.voirLmnp && j.voirLmnp.enRetard) || 0), p = j.paypal || { etat: 'non vérifié', erreur: 'PayPal non cherché' };
  const morceaux = [
    `${s(j.total, 'débit')} perso jugé${j.total > 1 ? 's' : ''}`,
    `${retard} « à justifier » de plus de 45 jours`,
    ...(j.sansStatut.length ? [`${j.sansStatut.length} sans statut`] : []),
    ...(j.etat === 'contrôle impossible' ? [`contrôle impossible : ${j.raison}`] : []), // V3 : mois attendu sans relevé lu
    p.etat === 'lu' ? `PayPal : relevé lu, 12 mois (${s(p.operations, 'opération')} en ${p.releve ? p.releve.split('/').at(-1) : '?'}, dont ${s(p.debits, 'débit')})` : `PayPal : ${p.alerte || p.erreur || p.texte || p.etat}`,
    // 06/12 (COL5, PayPal jugé) : chaque dépense PayPal jugée comme un débit perso (api/_paypal.js) ; relevé lu sans export CSV = non jugé
    ...(p.juge ? [textePaypalJuge(p.juge)] : p.etat === 'lu' ? ['dépenses PayPal non jugées une à une (relevé sans export CSV d\'activité : PayPal › Activité › Télécharger)'] : []),
    // relecture du 06/12 : lignes illisibles (bloquant) et fichiers PayPal non lus dits même si un autre relevé est lu
    ...((p.illisibles || []).length ? [`PayPal : ${s(p.illisibles.length, 'ligne')} illisible${p.illisibles.length > 1 ? 's' : ''} (${p.illisibles.join(' ; ')})`] : []),
    ...((p.erreurs || []).length ? [`PayPal, fichiers non lus : ${p.erreurs.join(' ; ')}`] : []),
    ...((j.nonRepris || []).length ? [`non repris : ${j.nonRepris.map((n) => `${n.compte} (${n.raison})`).join(', ')}`] : [])
  ];
  return { texte: `Banque perso : ${morceaux.join(' ; ')}`, bloquant: !!j.bloquant || p.etat !== 'lu' || !p.juge || !!p.juge.bloquant || !!(p.illisibles || []).length, paypal: p, nonRepris: j.nonRepris || [] };
}

/** Raison d'exempter une année de la ligne banque (déposée ou close), ou null si l'année est suivie.
 * @param {number} an @param {any} [cfg] config perso (tests) */
export function banqueExemptee(an, cfg = PERSO) {
  const r = cfg.releves || {}, a = cfg[`annee${an}`], clos = /** @type {any} */ (LMNP.anneesCloses || {})[an];
  const dep = a && a.cases2042 && /^(\d{4})-(\d{2})-(\d{2}) - d[ée]claration/i.exec(String(a.cases2042.source || ''));
  if (dep) return `déclaration des revenus ${an} déposée le ${dep[3]}/${dep[2]}/${dep[1]}`;
  if (clos) return `année ${an} close (${clos})`;
  if (r.feuilleDepuis && an < r.feuilleDepuis) return `revenus ${an} déposés avant le suivi de la banque perso (à partir de ${r.feuilleDepuis})`;
  return null;
}

/** Banque perso pour la feuille de contrôle : pointage LMNP + PayPal ; OneDrive absent = non vérifiée ; année déposée = exemptée (aucune lecture). */
export async function banquePersoFeuille(an, jeton) {
  const ex = banqueExemptee(an);
  if (ex) return { exemptee: ex };
  const at = await Promise.resolve().then(jeton).catch(() => null);
  if (!at) return { juge: null, erreurs: ['OneDrive indisponible : débits perso non jugés'] };
  const { debitsSociete, SOCIETES } = await import('./_gestion.js');
  return debitsSociete(at, Object.values(SOCIETES).find((x) => x.id === 'perso'), an, new Map(), {});
}

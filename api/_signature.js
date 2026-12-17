// « Je signe » la feuille de contrôle (05/12/2026, étape 6 ; FC1, FCR3, FCR4 ; spécifications techniques § 4).
// La feuille est recalculée ici, côté serveur (jamais celle envoyée par l'écran) : signée seulement si elle est signable
// (toutes les cases avec pièce, aucun contrôle rouge). On garde qui, quand, l'empreinte de la version (état
// `signature:<decl>:<an>`), la version elle-même (`feuille:<decl>:<an>:<empreinte courte>`) et une ligne « H4 » au journal.
// Un chiffre qui change ensuite change l'empreinte : la feuille passe « à resigner ».
import { signer, etatSignature } from './_feuille.js';
import { porteEcriture } from './_porte.js';
import { valeurEtat } from './_etat.js';
import { IDS_SOCIETES, PRENOM } from './_config.js';

export const DECLARATIONS = ['lmnp', ...IDS_SOCIETES, 'perso']; // 07/12 (T13) : config/gestion.json

/** Feuille perso : cases 2042 préparées (config/perso.json › anneeAAAA.cases2042), contrôles rouges de « Avant dépôt ».
 * 06/12 (COL5 perso) : ligne « banque » (api/_banque_perso.js) ; banque non fournie = « non vérifiée », bloquante ;
 * année déposée ou close (2024, 2025) : exemptée, jamais de ✖ sous une feuille signée. cfg : config perso (tests). */
export async function feuillePerso(an, banque = /** @type {any} */ (null), cfg = /** @type {any} */ (null), lmnp = /** @type {any} */ (undefined)) {
  const { PERSO: P, EFI } = await import('./_config.js');
  const PERSO = cfg || P, a = /** @type {any} */ (PERSO)[`annee${an}`];
  if (!a) return null; // année inconnue des réglages
  if (!a.cases2042) return a.avis ? null : feuillePreparee(an, a, PERSO, banque, lmnp && lmnp.lmnp, lmnp && lmnp.gerance); // 08/12 : année pas encore déposée = cases préparées par Mon QG
  const { etatPerso } = await import('./_perso.js'); const { construireFeuille } = await import('./_feuille.js');
  const ad = (etatPerso().avantDepot || []).find((x) => x.annee === an);
  const controles = ad ? ad.blocs.flatMap((b) => b.points.filter((p) => p.niveau === 'rouge').map((p) => ({ nom: `${b.nom} : ${p.texte}`, ok: false }))) : [];
  // 08/12 (n° 5) : cases EN VIGUEUR (déposée + dernière corrective lue) : la relecture sur impots.gouv montre la corrective
  const { casesEnVigueur } = await import('./_comparer_cases.js');
  const cases = Object.fromEntries(Object.entries(casesEnVigueur(a.cases2042)).map(([k, v]) => [k, v === true ? 1 : v === false ? 0 : v])); // case cochée = 1
  const bp = await import('./_banque_perso.js'), ex = bp.banqueExemptee(an, PERSO);
  const lb = bp.ligneBanquePerso(ex ? { exemptee: ex } : banque);
  if (lb.bloquant) controles.push({ nom: lb.texte.replace(/^Banque perso/, 'banque perso'), ok: false });
  return { ...construireFeuille(/** @type {any} */ (EFI).perso, { cases, controles }, { an, sources: { declaration: [{ nom: a.cases2042.source }, ...(a.cases2042.corrective ? [{ nom: a.cases2042.corrective.source }] : [])] } }), banque: lb };
}

/**
 * 08/12 (déclaration de l'année en cours) : feuille perso préparée AVANT le dépôt (api/_perso.js › casesPreparees). Chaque case a sa
 * source ; une case sans source est « manquante » (liste f.manquants, montrée à l'écran) et ne bloque pas le calcul des autres ;
 * la feuille n'est signable que complète (FCR1). lmnp : { d2042, debut, source } lus dans le registre, ou { erreur }.
 */
async function feuillePreparee(an, a, PERSO, banque, lmnp, gerance) {
  const { EFI } = await import('./_config.js'); const { construireFeuille } = await import('./_feuille.js');
  const { casesPreparees, etatPerso } = await import('./_perso.js');
  const p = casesPreparees({ an, annee: a, lmnp: lmnp || null, gerance: gerance || null });
  const efi = /** @type {any} */ (EFI).perso, cases = Object.fromEntries(Object.entries(p.cases).map(([k, v]) => [k, v === true ? 1 : v === false ? 0 : v]));
  const parCase = { ...efi, lignes: efi.lignes.map((x) => ({ ...x, source: `case:${x.case}` })) };
  const sources = Object.fromEntries(Object.entries(p.sources).map(([k, v]) => [`case:${k}`, [{ nom: v }]]));
  const bp = await import('./_banque_perso.js'), lb = bp.ligneBanquePerso(banque);
  // contrôles rouges de « Avant dépôt » de l'année (relecture 08/12) + banque
  const ad = (etatPerso().avantDepot || []).find((x) => x.annee === an);
  const controles = ad ? ad.blocs.flatMap((b) => b.points.filter((x) => x.niveau === 'rouge').map((x) => ({ nom: `${b.nom} : ${x.texte}`, ok: false }))) : [];
  if (lb.bloquant) controles.push({ nom: lb.texte.replace(/^Banque perso/, 'banque perso'), ok: false });
  const f = construireFeuille(parCase, { cases, controles }, { an, sources });
  const raisons = [...(p.manquants.length ? [`${p.manquants.length} case(s) manquante(s) : ${p.manquants.map((m) => m.case).join(', ')}`] : []), ...f.raisons];
  return { ...f, preparee: true, provisoire: p.provisoire, manquants: p.manquants, signable: f.signable && !p.manquants.length, raisons, banque: lb };
}

/** Feuille de contrôle recalculée pour une déclaration et une année. */
export async function feuilleDe(decl, an, jeton) {
  if (decl === 'lmnp') {
    const at = await jeton();
    if (!at) throw new Error('OneDrive indisponible : feuille non recalculée');
    const ch = await (await import('./_lmnp.js')).chiffresLMNP(at, { an });
    return ch.feuille ? { ...ch.feuille, e39: ch.e39 } : ch.feuille;
  }
  if (decl === 'perso') return feuillePerso(an, await (await import('./_banque_perso.js')).banquePersoFeuille(an, jeton), null, await lmnpPourPerso(an, jeton));
  return (await (await import('./_liasse_is.js')).declarationSociete(decl, String(an), jeton)).feuille;
}

/** 08/12 : liasse LMNP de l'année (5NA, 5NY) et registre des déficits (5GA à 5GJ) pour la feuille perso préparée ; panne = { erreur }. */
async function lmnpPourPerso(an, jeton) {
  const { PERSO } = await import('./_config.js');
  const a = /** @type {any} */ (PERSO)[`annee${an}`];
  if (!a || a.cases2042 || a.avis) return undefined; // déclaration déposée : cases lues, pas de liasse à relire
  const [lmnp, gerance] = await Promise.all([lmnpDeLAnnee(an, jeton), geranceDeLAnnee(an, jeton)]);
  return { lmnp, gerance };
}
/**
 * Rémunération et cotisations de gérant d'une société tenue (comptaTenue), opérations RÉELLES de l'année seulement : t.reelles
 * (relevés lus, hors estimation EST et hors reprise de la coupure EXT : GRAVE 1 de la relecture F1+F4, 14/12/2026). Pur (testé
 * dans tests/coupure-extournes.test.js). Montants en euros arrondis ; erreur dite, jamais un 0 tiré de comptes incomplets.
 * @param {any} t sortie de comptaTenue @param {{ remuneration: string[], cotisations: string[] }} comptes préfixes @param {number} [an]
 */
export function geranceDepuisTenue(t, { remuneration: rem, cotisations: cot }, an = t && t.fec ? t.fec.annee : undefined) {
  const reelles = t && t.reelles;
  if (!reelles) return { remuneration: 0, cotisations: 0, erreur: `relevés ${an} non lus` };
  // comptes incomplets (relecture 08/12) : opérations à classer ou comptes pas encore lus = pas de « 0 tiré des comptes »
  const nc = t.releves && Array.isArray(t.releves.aClasser) ? t.releves.aClasser.length : 0;
  if (nc) return { remuneration: 0, cotisations: 0, erreur: `${nc} opération(s) ${an} à classer (compte d’attente 471000)` };
  if ((t.points || []).some((/** @type {any} */ x) => x.titre === 'Comptes pas encore lus')) return { remuneration: 0, cotisations: 0, erreur: `comptes bancaires ${an} pas tous lus` };
  const somme = (/** @type {string[]} */ p) => reelles.reduce((/** @type {number} */ s, /** @type {any} */ o) => s + (p.some((x) => String(o.debit).startsWith(x)) ? Number(o.montant) || 0 : 0) - (p.some((x) => String(o.credit).startsWith(x)) ? Number(o.montant) || 0 : 0), 0);
  return { remuneration: Math.round(somme(rem)), cotisations: Math.round(somme(cot)), jusquau: t.releves && t.releves.jusquau ? String(t.releves.jusquau).split('-').reverse().join('/') : undefined };
}
/** 08/12 : rémunération (644) et cotisations (646) de gérant de chaque société tenue, opérations RÉELLES de l'année (relevés lus). */
async function geranceDeLAnnee(an, jeton) {
  const { IDS_SOCIETES, chiffresSociete, societeTenue, PERSO } = await import('./_config.js');
  const cg = /** @type {any} */ (PERSO).comptesGerance || {};
  const pref = (l) => (Array.isArray(l) && l.length ? l.map(String) : null);
  const rem = pref(cg.remuneration), cot = pref(cg.cotisations);
  const at = await Promise.resolve().then(jeton).catch(() => null);
  return Promise.all(IDS_SOCIETES.map(async (op) => {
    const societe = (societeTenue(op) || { court: op }).court;
    if (!rem || !cot) return { societe, remuneration: 0, cotisations: 0, erreur: 'comptes de gérance absents des réglages (config/perso.json › comptesGerance)' };
    if (!at) return { societe, remuneration: 0, cotisations: 0, erreur: 'OneDrive indisponible' };
    try {
      const cfg = /** @type {any} */ (chiffresSociete(op));
      const releves = cfg && cfg.releves ? await (await import('./_releves.js')).relevesComptes(at, cfg.releves, an) : null;
      const t = await (await import('./_ecritures.js')).comptaTenue(op, an, { releves }); // G4/G5 (relecture) : pièces de TVA non lues ici (seuls 644/646 servent, TVA sans effet sur eux)
      if (!t) return { societe, remuneration: 0, cotisations: 0, erreur: `comptes ${an} non tenus par Mon QG` };
      return { societe, ...geranceDepuisTenue(t, { remuneration: rem, cotisations: cot }, an) };
    } catch (e) { return { societe, remuneration: 0, cotisations: 0, erreur: `comptes illisibles (${e.message})` }; }
  }));
}
/** Liasse LMNP de l'année (5NA, 5NY) et registre des déficits (5GA à 5GJ). */
async function lmnpDeLAnnee(an, jeton) {
  try {
    const at = await jeton();
    if (!at) return { erreur: 'OneDrive indisponible' };
    const ch = await (await import('./_lmnp.js')).chiffresLMNP(at, { an });
    if (ch.absent) return { erreur: `registre LMNP ${an} introuvable` };
    return { d2042: ch.liasse ? ch.liasse.d2042 : null, debut: (ch.fiscal && ch.fiscal.deficitsParAn && ch.fiscal.deficitsParAn.debut) || null, source: `liasse LMNP ${an} calculée par Mon QG (registre ${ch.registre || ''})`.replace(/ \(registre \)$/, ''), ...(ch.liasse ? {} : { erreur: 'liasse LMNP bloquée' }) };
  } catch (e) { return { erreur: `liasse LMNP illisible (${e.message})` }; }
}

/** Ajoute à la feuille l'état de sa signature (signée / à resigner / non signée). */
export async function avecSignature(feuille, decl, an, lire) {
  if (!feuille) return feuille;
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const s = valeurEtat(await lit(`signature:${decl}:${an}`).catch(() => null)); // {} = pas signée (api/_etat.js)
  return { ...feuille, signature: { etat: etatSignature(feuille, s), quand: s ? s.quand : null, qui: s ? s.qui : null } };
}

/**
 * @param {{ decl: string, an: number, qui?: string, jeton: () => Promise<string|null>, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, journal?: (l: any) => Promise<any>, feuille?: any, maintenant?: string }} o
 */
export async function signerDeclaration({ decl, an, qui = `${PRENOM}`, jeton, lire, ecrire, journal, feuille, maintenant = new Date().toISOString() }) {
  if (!DECLARATIONS.includes(decl)) throw Object.assign(new Error(`déclaration inconnue : ${decl}`), { status: 400 });
  await porteEcriture(lire ? { lire: () => lire('sauvegarde') } : {});
  const f = feuille || (await feuilleDe(decl, an, jeton));
  if (!f) throw Object.assign(new Error('feuille absente (chiffres illisibles)'), { status: 409 });
  let sig;
  try { sig = signer(f, { qui, quand: maintenant }); } catch (e) { throw Object.assign(e, { status: 409 }); }
  // 07/12 (L5, DC24) : registre 39 C calculé avant toute écriture ; un bien sans date de mise en location refuse la signature
  let reg39 = null;
  if (decl === 'lmnp' && f.e39) {
    const r = await import('./_registre39c.js');
    reg39 = r.registreDe(f.e39, an, await r.datesMiseEnLocation(), await r.cumulDuRegistre(an, lire)); // D423 (A9) : registre illisible = signature refusée, jamais un cumul vide // 06/12 (L6) : cumul déduit par bien
    if (reg39.sansDate.length) throw Object.assign(new Error(`registre 39 C : date de mise en location à fournir pour ${reg39.sansDate.join(', ')} (config/lmnp.json › cumulOuverture.parBien[].debutAmortissement)`), { status: 409 });
  }
  const ecrit = ecrire || (await import('./_souvenirs.js')).etatEcrire;
  await ecrit(`feuille:${decl}:${an}:${f.empreinte.slice(0, 12)}`, { lignes: f.lignes, totaux: f.totaux, empreinte: f.empreinte, creee: f.version });
  await ecrit(`signature:${decl}:${an}`, sig);
  const note = journal || (async (l) => (await import('./_coeur/guichetProd.js')).noterJournal(l));
  await note({ type: 'Décision', titre: `H4 : feuille ${f.titre} ${an} signée par ${qui}`, resume: `Empreinte ${f.empreinte.slice(0, 12)} ; ${f.lignes.length} cases. Un chiffre qui change annule la signature.` }).catch(() => {});
  // L5 : feuille LMNP signée = registre 39 C de l'année gardé (B de l'an prochain par bien)
  if (reg39) await ecrit(`registre39c:${an}`, reg39);
  // S2 : feuille d'une société signée pour un exercice passé = clôture (instantané signé, sans écraser)
  let cloture = null;
  if (IDS_SOCIETES.includes(decl) && an < new Date().getFullYear()) {
    const c = await import('./_cloture.js');
    const deposer = ecrire ? undefined : async (chemin, texte) => { const at = await (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access'); if (!at) throw new Error('OneDrive indisponible'); return c.deposerSansEcraser(at, chemin, texte); };
    cloture = await c.cloturer({ op: decl, an, lire, ecrire, deposer }).catch((e) => ({ ok: false, message: e.message }));
  }
  return { ok: true, signature: sig, cloture };
}

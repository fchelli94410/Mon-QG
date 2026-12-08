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
export async function feuillePerso(an, banque = /** @type {any} */ (null), cfg = /** @type {any} */ (null)) {
  const { PERSO: P, EFI } = await import('./_config.js');
  const PERSO = cfg || P, a = /** @type {any} */ (PERSO)[`annee${an}`];
  if (!a || !a.cases2042) return null; // cases pas encore préparées (revenus de l'année pas encore connus)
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

/** Feuille de contrôle recalculée pour une déclaration et une année. */
export async function feuilleDe(decl, an, jeton) {
  if (decl === 'lmnp') {
    const at = await jeton();
    if (!at) throw new Error('OneDrive indisponible : feuille non recalculée');
    const ch = await (await import('./_lmnp.js')).chiffresLMNP(at, { an });
    return ch.feuille ? { ...ch.feuille, e39: ch.e39 } : ch.feuille;
  }
  if (decl === 'perso') return feuillePerso(an, await (await import('./_banque_perso.js')).banquePersoFeuille(an, jeton));
  return (await (await import('./_liasse_is.js')).declarationSociete(decl, String(an), jeton)).feuille;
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
    reg39 = r.registreDe(f.e39, an, await r.datesMiseEnLocation(), await r.cumulDuRegistre(an, lire).catch(() => ({}))); // 06/12 (L6) : cumul déduit par bien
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

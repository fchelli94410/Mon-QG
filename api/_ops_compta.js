// Opérations « compta » de l'écran (05/12/2026, étape 6) sorties de api/home.js (taille plafonnée) :
//  - feux   (SUI4) : les 3 feux de « terminé » en haut de « Mes comptes » ;
//  - feuille (FC1) : feuille de contrôle d'une déclaration avec l'état de sa signature ;
//  - signer (FCR3) : « Je signe », POST, feuille recalculée côté serveur ;
//  - suivi  (SUI1) : tableau d'avancement d'une année d'imposition (an=AAAA, sinon l'année suivie à ce jour) ;
//  - saisie (FC3, 06/12) : montants relus sur impots.gouv (recopiés, ou lus dans le PDF de la déclaration), comparés case par case ;
//  - deficits (P7, 06/12) : déficits LMNP préremplis (5GA à 5GJ) comparés au registre ;
//  - archives (P9, 06/12) : PDF de la déclaration et de l'avis de l'année trouvés dans OneDrive, ou signalés manquants ;
//  - planb (FC4, 06/12) : mode d'emploi manuel + feuille, en un fichier Markdown téléchargé (suffit sans Mon QG).
// Toutes les routes avec une année la prennent par api/_calendrier.js › anneeDemandee (même défaut, mêmes bornes).
import { guard, send, readBody } from './_lib.js';

export const OPS = ['feux', 'feuille', 'signer', 'suivi', 'saisie', 'deficits', 'archives', 'planb'];
const AVEC_ANNEE = ['feuille', 'suivi', 'saisie', 'deficits', 'archives', 'planb'];
const centimesEnEuros = (l) => (Array.isArray(l) ? l.map((x) => ({ an: x.an ?? null, montant: Math.round((x.montant || 0) / 100) })) : null);

/** P7 : déficits LMNP du registre (début de l'année des revenus) contre les cases 5GA à 5GJ relues ou déclarées. */
async function deficits(at, an, lire, chiffres) {
  const { PERSO } = await import('./_config.js');
  const sr = await import('./_saisie_relue.js');
  const a = /** @type {any} */ (PERSO)[`annee${an}`];
  const choix = sr.casesPourDeficits(a && a.cases2042 ? (await import('./_comparer_cases.js')).casesEnVigueur(a.cases2042) : null, sr.saisieEffective(await lire(`saisie:perso:${an}`).catch(() => null)));
  if (!choix) return { rienRelu: true, ok: null, lignes: [], ecarts: [], points: [], message: `Déclaration des revenus ${an} pas encore relue : cases 5GA à 5GJ à recopier depuis impots.gouv.` };
  const ch = await (chiffres || (await import('./_lmnp.js')).chiffresLMNP)(at, { an });
  if (ch.absent) return { erreur: `registre LMNP ${an} introuvable (${ch.registre})` };
  const { verifierDeficitsPreremplis } = await import('./_declaration_controles.js');
  // D140 (14/12) : même source que la 2042 C PRO produite (api/_lmnp_pieces.js › deficitsAvecOrigine) : l'année d'origine écrite
  // dans config/lmnp.json › deficitsParOrigine n'est reprise que si son total = les déficits sans année du registre
  const { LMNP } = await import('./_config.js');
  const origine = (/** @type {any} */ (LMNP).deficitsParOrigine || {})[String(an)] || null;
  const brut = ch.fiscal && ch.fiscal.deficitsParAn && ch.fiscal.deficitsParAn.debut;
  // registre non lu = null (« Registre des déficits non lu »), jamais une liste vide qui vaudrait 0 €
  const debut = Array.isArray(brut) ? (await import('./_lmnp_pieces.js')).deficitsAvecOrigine(ch, origine) : null;
  const r = verifierDeficitsPreremplis({ revenus: an, registre: centimesEnEuros(debut), declare: choix.declare });
  const repris = origine && Array.isArray(brut) && debut !== brut;
  return { source: choix.source, ...r, ...(repris ? { origine: origine.source } : {}) };
}

/** FC3 : cases lues dans le PDF de la déclaration des revenus de l'année (perso), rangé dans OneDrive (P9). */
async function casesDuPdf(at, an, codes, coches = []) {
  const ar = await import('./_declaration_archives.js');
  const trouve = ar.archivesAnnee(await ar.fichiersImpots(at), an, { aujourdhui: '9999-12-31' }).declarations.find((p) => !/foncier/i.test(p));
  if (!trouve) throw Object.assign(new Error(`PDF de la déclaration des revenus ${an} introuvable`), { status: 404 });
  const i = trouve.lastIndexOf('/');
  const texte = await (await import('./_compta.js')).texteDe(at, { dossier: trouve.slice(0, i), nom: trouve.slice(i + 1) });
  return { pdf: trouve, ...(await import('./_declaration_controles.js')).casesDuTexte(texte, codes, coches) };
}
/** Cases cherchées dans le PDF : celles de la feuille, plus les 10 cases de déficits et les cases surveillées par P7. */
export async function codesPdf(feuille) {
  const c = await import('./_declaration_controles.js');
  return [...new Set([...feuille.lignes.map((x) => x.case), ...Object.keys(c.casesDeficitsLMNP(2000)), ...c.CASES_BIC_AUTRES, ...c.CASES_NON_GEREES])];
}

/**
 * @param {string} op @param {any} req @param {any} res
 * @param {{ jeton?: () => Promise<string|null>, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, chiffres?: any, aujourdhui?: string, texteDe?: any, env?: any }} [deps] (tests)
 */
export async function traiter(op, req, res, deps = {}) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const jeton = deps.jeton || (async () => (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access').catch(() => null));
  try {
    if (op === 'feux') {
      const arrivee = String(q.get('arrivee') || '').split(',').filter(Boolean).map((x) => { const [nom, p] = x.split(':'); return { nom, pct: !p || p === '-' ? null : Number(p) }; });
      return send(res, 200, await (await import('./_bilan_nuit.js')).feuxEcran({ arrivee, vieuxManques: Number(q.get('vieux')) || 0, an: Number(q.get('an')) || null }));
    }
    // même année par défaut et mêmes bornes partout (api/_calendrier.js › anneeDemandee)
    const aujourdhui = deps.aujourdhui || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    const demande = (await import('./_calendrier.js')).anneeDemandee(q.get('an'), aujourdhui);
    if (AVEC_ANNEE.includes(op) && 'erreur' in demande) return send(res, 400, { error: 'année', message: demande.erreur });
    const an = 'an' in demande ? demande.an : 0;
    if (op === 'suivi') return send(res, 200, await (await import('./_suivi.js')).tableauSuivi({ an, aujourdhui }));
    const s = await import('./_signature.js');
    if (op === 'signer') {
      if (req.method !== 'POST') return send(res, 405, { error: 'POST attendu' });
      const b = await readBody(req);
      return send(res, 200, await s.signerDeclaration({ decl: String(b.decl || ''), an: Number(b.an), jeton }));
    }
    const sv = deps.lire && deps.ecrire ? null : await import('./_souvenirs.js');
    const etatLire = deps.lire || /** @type {any} */ (sv).etatLire, etatEcrire = deps.ecrire || /** @type {any} */ (sv).etatEcrire;
    if (op === 'archives' || op === 'deficits') {
      const at = await jeton();
      if (!at) return send(res, 503, { error: 'onedrive' });
      if (op === 'deficits') return send(res, 200, { an, ...(await deficits(at, an, etatLire, deps.chiffres)) });
      const { CALENDRIER } = await import('./_config.js');
      return send(res, 200, await (await import('./_declaration_archives.js')).archivesIR(at, an, { calendrier: CALENDRIER, aujourdhui }));
    }
    const sr = await import('./_saisie_relue.js');
    const corps = req.method === 'POST' ? await readBody(req) : {};
    const saisie = op === 'saisie' && req.method === 'POST' ? sr.validerSaisie(corps) : null;
    const decl = String(corps.decl || q.get('decl') || '');
    if (!s.DECLARATIONS.includes(decl)) return send(res, 400, { error: 'déclaration inconnue' });
    if (op === 'feuille') return send(res, 200, { an, feuille: await s.avecSignature(await s.feuilleDe(decl, an, jeton), decl, an, deps.lire), ...(decl === 'perso' ? { casesDeficits: (await import('./_declaration_controles.js')).casesDeficitsLMNP(an) } : {}) }); // an : l'écran l'affiche (règle unique)
    if (op === 'planb') {
      const feuille = await s.feuilleDe(decl, an, jeton).then((f) => s.avecSignature(f, decl, an, deps.lire)).catch(() => null);
      const texte = (await import('./_plan_b.js')).exporterPlanB(decl, feuille, { an });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`Plan B - ${decl} ${an}.md`)}`);
      return res.end(texte);
    }
    if (op === 'saisie') {
      const feuille = await s.feuilleDe(decl, an, jeton);
      if (!feuille) return send(res, 409, { error: 'feuille absente (chiffres illisibles)' });
      let gardee = await etatLire(`saisie:${decl}:${an}`).catch(() => null);
      if (saisie) {
        // 07/12 (V6, point 35) : la 1re saisie d'une source (recopie ou PDF) est un relevé, pas une modification ; REMPLACER une
        // saisie déjà gardée d'une période signée exige un motif écrit, et la version (avant, après, motif, qui, quand) est gardée
        const porte = await import('./_porte.js');
        porte.refuserEcritureCompta(deps.env); // 18/12 : étape 0 du plan de reconstruction (1re saisie comprise)
        const remplace = gardee && (saisie.depuisPdf ? gardee.pdf : gardee.manuel);
        const { verrou } = await porte.porteEcriture({ ...(deps.lire ? { lire: () => etatLire('sauvegarde') } : {}), ...(remplace ? { periode: { decl, an }, motif: corps && corps.motif, lireEtat: etatLire } : {}) });
        let ajout = /** @type {any} */ ({ cases: saisie.cases, totaux: saisie.totaux });
        if (saisie.depuisPdf) {
          if (decl !== 'perso') return send(res, 400, { error: 'lecture du PDF : déclaration perso seulement' });
          const at = await jeton();
          if (!at) return send(res, 503, { error: 'onedrive' });
          const coches = (await import('./_config.js')).EFI.perso.lignes.filter((/** @type {any} */ x) => x.coche === true).map((/** @type {any} */ x) => x.case); // D145 : cases à cocher (« : X »)
          const lu = await casesDuPdf(at, an, await codesPdf(feuille), coches);
          ajout = { pdf: lu.pdf, cases: lu.cases, nonTrouvees: lu.nonTrouvees };
        }
        const avantS = gardee ? (saisie.depuisPdf ? gardee.pdf : gardee.manuel) : null;
        gardee = sr.fusionnerSaisie(gardee, ajout);
        const g = gardee;
        await porte.avecVersion({ verrou, cle: `saisie|${saisie.depuisPdf ? 'pdf' : 'manuel'}`, avant: avantS || null, apres: saisie.depuisPdf ? g.pdf : g.manuel, lireEtat: etatLire, ecrireEtat: etatEcrire }, () => etatEcrire(`saisie:${decl}:${an}`, g));
      }
      const eff = sr.saisieEffective(gardee);
      if (!eff) return send(res, 200, { an, saisie: null, message: 'Rien de relu sur impots.gouv pour cette déclaration.' });
      const comparaison = (await import('./_declaration_controles.js')).comparerSaisie(feuille, eff);
      return send(res, 200, { an, saisie: { quand: eff.quand, source: eff.source, nonTrouvees: eff.nonTrouvees }, comparaison });
    }
    return send(res, 404, { error: 'opération inconnue' });
  } catch (e) {
    console.warn(op, e.message);
    return send(res, e.status || 500, { error: e.status === 423 ? 'lecture seule' : e.status === 413 ? 'trop gros' : e.status === 400 ? 'saisie' : 'serveur', message: e.message });
  }
}

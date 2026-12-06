// Opérations « compta » de l'écran (05/12/2026, étape 6) sorties de api/home.js (taille plafonnée) :
//  - feux   (SUI4) : les 3 feux de « terminé » en haut de « Mes comptes » ;
//  - feuille (FC1) : feuille de contrôle d'une déclaration avec l'état de sa signature ;
//  - signer (FCR3) : « Je signe », POST, feuille recalculée côté serveur ;
//  - saisie (FC3, 06/12) : montants relus sur impots.gouv (recopiés, ou lus dans le PDF de la déclaration), comparés case par case ;
//  - deficits (P7, 06/12) : déficits LMNP préremplis (5GA à 5GJ) comparés au registre ;
//  - archives (P9, 06/12) : PDF de la déclaration et de l'avis de l'année trouvés dans OneDrive, ou signalés manquants ;
//  - planb (FC4, 06/12) : mode d'emploi manuel + feuille, en un fichier Markdown téléchargé (suffit sans Mon QG).
import { guard, send, readBody } from './_lib.js';

export const OPS = ['feux', 'feuille', 'signer', 'saisie', 'deficits', 'archives', 'planb'];
// etatLire rend {} quand rien n'est gardé : une saisie relue a toujours sa date
const relue = (x) => (x && x.quand ? x : null);
const centimesEnEuros = (l) => (l || []).map((x) => ({ an: x.an ?? null, montant: Math.round((x.montant || 0) / 100) }));

/** P7 : déficits LMNP du registre (début de l'année des revenus) contre les cases 5GA à 5GJ relues ou déclarées. */
async function deficits(at, an, lire, chiffres) {
  const { PERSO } = await import('./_config.js');
  const ch = await (chiffres || (await import('./_lmnp.js')).chiffresLMNP)(at, { an });
  if (ch.absent) return { erreur: `registre LMNP ${an} introuvable (${ch.registre})` };
  const saisie = relue(await lire(`saisie:perso:${an}`).catch(() => null));
  const a = /** @type {any} */ (PERSO)[`annee${an}`];
  const declare = (saisie && saisie.cases) || (a && a.cases2042 && a.cases2042.cases) || {};
  const { verifierDeficitsPreremplis } = await import('./_declaration_controles.js');
  const debut = ch.fiscal && ch.fiscal.deficitsParAn && ch.fiscal.deficitsParAn.debut;
  return { source: saisie ? 'relu sur impots.gouv' : 'déclaration déposée (config/perso.json)', ...verifierDeficitsPreremplis({ revenus: an, registre: centimesEnEuros(debut), declare }) };
}

/** FC3 : cases lues dans le PDF de la déclaration des revenus de l'année (perso), rangé dans OneDrive (P9). */
async function casesDuPdf(at, an, codes) {
  const ar = await import('./_declaration_archives.js');
  const trouve = ar.archivesAnnee(await ar.fichiersImpots(at), an, { aujourdhui: '9999-12-31' }).declarations.find((p) => !/foncier/i.test(p));
  if (!trouve) throw Object.assign(new Error(`PDF de la déclaration des revenus ${an} introuvable`), { status: 404 });
  const i = trouve.lastIndexOf('/');
  const texte = await (await import('./_compta.js')).texteDe(at, { dossier: trouve.slice(0, i), nom: trouve.slice(i + 1) });
  return { pdf: trouve, ...(await import('./_declaration_controles.js')).casesDuTexte(texte, codes) };
}

/**
 * @param {string} op @param {any} req @param {any} res
 * @param {{ jeton?: () => Promise<string|null>, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, chiffres?: any }} [deps] (tests)
 */
export async function traiter(op, req, res, deps = {}) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const jeton = deps.jeton || (async () => (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access').catch(() => null));
  const an = Number(q.get('an')) || new Date().getFullYear() - 1;
  try {
    if (op === 'feux') {
      const arrivee = String(q.get('arrivee') || '').split(',').filter(Boolean).map((x) => { const [nom, p] = x.split(':'); return { nom, pct: !p || p === '-' ? null : Number(p) }; });
      return send(res, 200, await (await import('./_bilan_nuit.js')).feuxEcran({ arrivee, vieuxManques: Number(q.get('vieux')) || 0, an: Number(q.get('an')) || null }));
    }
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
      if (op === 'deficits') return send(res, 200, await deficits(at, an, etatLire, deps.chiffres));
      const { CALENDRIER } = await import('./_config.js');
      return send(res, 200, await (await import('./_declaration_archives.js')).archivesIR(at, an, { calendrier: CALENDRIER }));
    }
    const corps = req.method === 'POST' ? await readBody(req) : {};
    const decl = String(corps.decl || q.get('decl') || '');
    if (!s.DECLARATIONS.includes(decl)) return send(res, 400, { error: 'déclaration inconnue' });
    if (op === 'feuille') return send(res, 200, { feuille: await s.avecSignature(await s.feuilleDe(decl, an, jeton), decl, an, deps.lire) });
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
      let saisis = relue(await etatLire(`saisie:${decl}:${an}`).catch(() => null));
      if (req.method === 'POST') {
        await (await import('./_porte.js')).porteEcriture(deps.lire ? { lire: () => etatLire('sauvegarde') } : {});
        let lu = null;
        if (corps.depuisPdf && decl === 'perso') {
          const at = await jeton();
          if (!at) return send(res, 503, { error: 'onedrive' });
          lu = await casesDuPdf(at, an, feuille.lignes.map((x) => x.case));
        }
        saisis = { cases: lu ? lu.cases : corps.cases || {}, totaux: corps.totaux || {}, quand: new Date().toISOString(), source: lu ? `PDF ${lu.pdf}` : 'recopié par Franck', ...(lu ? { nonTrouvees: lu.nonTrouvees } : {}) };
        await etatEcrire(`saisie:${decl}:${an}`, saisis);
      }
      if (!saisis) return send(res, 200, { saisie: null, message: 'Rien de relu sur impots.gouv pour cette déclaration.' });
      const comparaison = (await import('./_declaration_controles.js')).comparerSaisie(feuille, saisis);
      return send(res, 200, { saisie: { quand: saisis.quand, source: saisis.source, nonTrouvees: saisis.nonTrouvees || [] }, comparaison });
    }
    return send(res, 404, { error: 'opération inconnue' });
  } catch (e) {
    console.warn(op, e.message);
    return send(res, e.status || 500, { error: e.status === 423 ? 'lecture seule' : 'serveur', message: e.message });
  }
}

// Opérations « compta » de l'écran (05/12/2026, étape 6) sorties de api/home.js (taille plafonnée) :
//  - feux   (SUI4) : les 3 feux de « terminé » en haut de « Mes comptes » ;
//  - feuille (FC1) : feuille de contrôle d'une déclaration avec l'état de sa signature ;
//  - signer (FCR3) : « Je signe », POST, feuille recalculée côté serveur ;
//  - suivi  (SUI1) : tableau d'avancement d'une année d'imposition (an=AAAA, sinon l'année suivie à ce jour).
import { guard, send, readBody } from './_lib.js';

export const OPS = ['feux', 'feuille', 'signer', 'suivi'];
export async function traiter(op, req, res) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const jeton = async () => (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access').catch(() => null);
  try {
    if (op === 'feux') {
      const arrivee = String(q.get('arrivee') || '').split(',').filter(Boolean).map((x) => { const [nom, p] = x.split(':'); return { nom, pct: !p || p === '-' ? null : Number(p) }; });
      return send(res, 200, await (await import('./_bilan_nuit.js')).feuxEcran({ arrivee, vieuxManques: Number(q.get('vieux')) || 0, an: Number(q.get('an')) || null }));
    }
    // feuille et suivi : même année par défaut et mêmes bornes (api/_calendrier.js › anneeDemandee)
    const aujourdhui = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    const demande = (await import('./_calendrier.js')).anneeDemandee(q.get('an'), aujourdhui);
    if ((op === 'suivi' || op === 'feuille') && 'erreur' in demande) return send(res, 400, { error: 'année', message: demande.erreur });
    const an = 'an' in demande ? demande.an : 0;
    if (op === 'suivi') return send(res, 200, await (await import('./_suivi.js')).tableauSuivi({ an, aujourdhui }));
    const s = await import('./_signature.js');
    if (op === 'feuille') {
      const decl = String(q.get('decl') || '');
      if (!s.DECLARATIONS.includes(decl)) return send(res, 400, { error: 'déclaration inconnue' });
      return send(res, 200, { an, feuille: await s.avecSignature(await s.feuilleDe(decl, an, jeton), decl, an) }); // an : l'écran l'affiche (règle unique)
    }
    if (op === 'signer') {
      if (req.method !== 'POST') return send(res, 405, { error: 'POST attendu' });
      const b = await readBody(req);
      return send(res, 200, await s.signerDeclaration({ decl: String(b.decl || ''), an: Number(b.an), jeton }));
    }
    return send(res, 404, { error: 'opération inconnue' });
  } catch (e) {
    console.warn(op, e.message);
    return send(res, e.status || 500, { error: e.status === 423 ? 'lecture seule' : 'serveur', message: e.message });
  }
}

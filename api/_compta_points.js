// Fichier préfixé « _compta » (rangé avec la compta, tests/independance.test.js).
// D215 (Franck, 15/12/2026 : « il faut imaginer que quelqu'un se sert de l'application sans l'avoir créée et ne doit pas repasser
// par Claude ») : les boutons des points « à vérifier » de l'écran compta.
//  - op=point-regle (POST { ent:'lmnp', an, empreintes[], sujet, decision }) : note le point réglé dans « Points réglés.json » de
//    l'année (api/_reglees_ecrire.js) ; seules les empreintes des points de trésorerie (document « tresorerie ») sont permises :
//    un bouton ne masque jamais un écart de calcul ni un papier manquant.
//  - op=ouvrir-registre (GET ?an=) : ouvre le registre LMNP de l'année dans OneDrive (lien du fichier, redirection 302).
export const EMPREINTE_POINT = /^[a-z0-9 '’.()&/-]{1,60}\|tresorerie\|20\d\d(-(0[1-9]|1[0-2]))?\|[a-z_ 0-9]{3,60}\|$/;
export const MAX_EMPREINTES = 24;

/** Contrôle du corps (pur, testé). @returns {{ erreur: string } | { an: number, entrees: any[] }} */
export function pointsValides(b, auj) {
  const an = Number(b && b.an);
  if (!Number.isInteger(an) || an < 2015 || an > 2100) return { erreur: 'année illisible' };
  if (!b || b.ent !== 'lmnp') return { erreur: 'entité non prise en charge' };
  const E = Array.isArray(b.empreintes) ? b.empreintes.map(String) : [];
  if (!E.length || E.length > MAX_EMPREINTES || E.some((e) => !EMPREINTE_POINT.test(e) || !e.split('|')[2].startsWith(String(an)))) return { erreur: 'point refusé' };
  const sujet = String(b.sujet || '').trim().slice(0, 200), decision = String(b.decision || '').trim().slice(0, 200);
  if (sujet.length < 3 || decision.length < 3) return { erreur: 'sujet ou réponse absents' };
  const date = String(auj).slice(0, 10);
  return { an, entrees: E.map((empreinte) => ({ id: `ecran-${empreinte.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70)}`, empreinte, sujet: `${sujet} (${empreinte.split('|')[2]})`, decision, par: 'écran Compta (bouton)', date, preuve: `réponse donnée à l’écran Compta le ${date}` })) };
}

/** @param {string} op @param {any} req @param {any} res @param {any} o */
export async function opPoints(op, req, res, { send, guard, jetonServeur }) {
  if (!guard(req, res)) return;
  const L = await import('./_lmnp.js');
  if (op === 'ouvrir-registre') {
    const an = Number(new URL(req.url, 'http://x').searchParams.get('an'));
    if (!Number.isInteger(an) || an < 2015 || an > 2100) return send(res, 400, { error: 'année illisible' });
    const at = await jetonServeur('Files.Read.All offline_access');
    if (!at) return send(res, 503, { error: 'onedrive', message: 'OneDrive ne répond pas, réessaie.' });
    const { g, cheminApi } = await import('./_jsonsur.js');
    const it = await g(at, cheminApi(L.registreChemin(an)) + '?$select=webUrl').catch(() => null);
    if (it && /^https:\/\//.test(String(it.webUrl || ''))) { res.statusCode = 302; res.setHeader('Location', it.webUrl); return res.end(); }
    return send(res, 404, { error: 'registre', message: `Registre ${an} introuvable dans OneDrive.` });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'POST attendu' });
  const v = pointsValides(req.body && typeof req.body === 'object' ? req.body : {}, L.aujourdhuiParis());
  if ('erreur' in v) return send(res, 400, { erreur: v.erreur });
  try {
    const at = await jetonServeur('Files.ReadWrite offline_access');
    if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
    const r = await (await import('./_reglees_ecrire.js')).noterPointsRegles(at, v.an, v.entrees);
    return send(res, r.erreur ? 400 : 200, r);
  } catch (e) {
    console.warn('point-regle', /** @type {Error} */ (e).message);
    return send(res, 500, { error: 'serveur', message: 'Enregistrement impossible, réessaie.' });
  }
}

// Page /compta (D47, maquettes validées par Franck le 09/12) : état d'une entité, lu en direct par le même moteur que
// les outils MCP etat_lmnp / etat_gestion. Lecture seule, rien n'est calculé ici. La liste des entités vient des réglages.
import { anValide } from './_lmnp.js';

/** Années de premiere à fin (la plus récente d'abord) ; premiere absente ou plus tard que fin = l'année en cours seule.
 * @param {any} premiere @param {number} fin @param {Record<string, any>} closes */
export function anneesDe(premiere, fin, closes) {
  const p = Number(premiere), d = Number.isInteger(p) && p > 1900 && p <= fin ? p : fin, L = [];
  for (let a = fin; a >= d; a--) L.push({ an: a, close: !!closes[a] });
  return L;
}

/** @param {any} req @param {any} res @param {{send: Function, guard: Function}} o */
export async function opComptaEtat(req, res, { send, guard }) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const s = String(q.get('s') || 'lmnp');
  const { SOCIETES_TENUES: ST, IDS_SOCIETES: IDS, LMNP: CL, GESTION: CG } = await import('./_config.js');
  if (s === 'liste') {
    // Années proposées (D54) : de premiereAnnee des réglages (config/lmnp.json, config/gestion.json) à l'année en cours ;
    // close = anneesCloses de config/lmnp.json (les sociétés n'en ont pas). Rien d'écrit en dur.
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const annees = (/** @type {any} */ c, /** @type {any} */ closes) => anneesDe(c && c.premiereAnnee, Number(aujourdhuiParis().slice(0, 4)), closes || {});
    const soc = annees(CG, {}); // Perso : pas de premiereAnnee dans ses réglages, donc pas de liste (jamais reprise d'un autre fichier)
    return send(res, 200, { entites: [{ id: 'lmnp', nom: 'Location meublée', annees: annees(CL, CL && CL.anneesCloses) }, ...ST.map((x) => ({ id: x.id, nom: x.nom, annees: soc })), { id: 'perso', nom: 'Perso' }] });
  }
  if (s !== 'lmnp' && s !== 'perso' && !IDS.includes(s)) return send(res, 400, { erreur: 'entité inconnue' });
  if (q.get('an') != null && !anValide(q.get('an'))) return send(res, 400, { erreur: 'année illisible' });
  if (q.get('vue') === 'photo') return send(res, 200, await photo(s, q, send)); // D53 : état des lieux (appartements, rendez-vous)
  // Copie datée de la dernière lecture réussie (D43, D52) : renvoyée tout de suite, la relecture en direct (OneDrive, lente) suit.
  const ce = await import('./_copie_ecran.js');
  const cle = ce.cleCopie('compta', s, q.get('an') || '');
  if (q.get('copie') === '1') return send(res, 200, await ce.copieLue(cle));
  try {
    const { OUTILS } = await import('./_outils_notes.js');
    const outil = OUTILS.find((o) => o.name === (s === 'lmnp' ? 'etat_lmnp' : 'etat_gestion'));
    if (!outil) return send(res, 500, { erreur: 'outil introuvable' });
    const an = q.get('an') ? Number(q.get('an')) : undefined;
    const d = await /** @type {any} */ (outil).run(s === 'lmnp' ? { an } : { societe: s, an });
    if (d && !d.erreur && !d.depuisCache) await ce.copieGardee(cle, d); // gardée pour l'ouverture suivante
    return send(res, d && d.erreur ? 400 : 200, d);
  } catch (e) { console.warn('compta-etat', /** @type {Error} */ (e).message); return send(res, 500, { erreur: /** @type {Error} */ (e).message }); }
}

/**
 * État des lieux de la 1re page (D53, demande de Franck du 09/12 12 h 35) : l'économie de chaque bien, lue dans le registre
 * de la location meublée (même moteur que l'onglet Chiffres de /lmnp : recettes, charges, amortissements par bien), et les
 * prochains rendez-vous de l'agenda Outlook. Rien n'est calculé ici ; une source absente est dite, jamais remplacée par 0.
 * Copie datée gardée comme pour l'état (D52).
 * @param {string} s @param {URLSearchParams} q
 */
/** Déclarations et paiements de l'année pour une entité (D58) : calendrier fiscal déjà dans l'appli (config/calendrier.json,
 * api/_calendrier.js, sources citées), filtré sur le nom de l'entité ; les faites et « sans objet » sont retirées.
 * @param {string} s entité @param {any} deps */
export async function calendrierDe(s, deps = {}) {
  try {
    const { CALENDRIER, PERSO, SOCIETES_TENUES, PRENOM } = deps.config || (await import('./_config.js'));
    const { echeances } = deps.calendrier || (await import('./_calendrier.js'));
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const nom = s === 'lmnp' ? 'LMNP' : s === 'perso' ? PRENOM : ((SOCIETES_TENUES || []).find((x) => x.id === s) || {}).court;
    // D63 : qui fait chaque tâche (config/calendrier.json › quiFait) : règle par id « <clé>-AAAA », puis par obligation ; sans règle = rien
    // (l'écran dit « à vérifier »). Jamais deviné ici : la règle est recopiée telle qu'écrite dans la configuration.
    const qf = (CALENDRIER && CALENDRIER.quiFait) || null;
    const regle = (/** @type {any} */ e) => {
      if (!qf) return null;
      const id = String(e.id || ''), parId = qf.parId || {};
      const k = Object.keys(parId).find((x) => id.length === x.length + 5 && id.startsWith(x + '-') && /^\d{4}$/.test(id.slice(-4)));
      return (k && parId[k]) || (e.obligation && (qf.parObligation || {})[e.obligation]) || null;
    };
    if (!nom) return { calendrier: [], calendrierErreur: 'entité absente du calendrier', ...(qf ? { quiFait: { libelles: qf.libelles || {}, taches: qf.taches || {} } } : {}) };
    const r = echeances(CALENDRIER, deps.auj || aujourdhuiParis(), { perso: PERSO });
    return { calendrier: r.echeances.filter((e) => e.etat !== 'faite' && Array.isArray(e.qui) && e.qui.includes(nom)).map((e) => { const q = regle(e); return { date: e.date, quoi: e.quoi, etat: e.etat, confirmee: !!e.confirmee, source: e.source || null, ...(e.aConfirmer ? { aConfirmer: e.aConfirmer } : {}), ...(q ? { quiFait: q } : {}) }; }),
      ...(qf ? { quiFait: { libelles: qf.libelles || {}, taches: qf.taches || {} } } : {}) };
  } catch (e) { return { calendrier: [], calendrierErreur: /** @type {Error} */ (e).message }; }
}

/** Prochains rendez-vous Outlook (60 jours), à partir de l'heure de Paris du moment ; les 3 premiers. @param {any} deps */
async function rendezVousFrais(deps) {
  try {
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const auj = aujourdhuiParis(), fin = new Date(Date.parse(auj + 'T12:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
    const maint = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T').slice(0, 16);
    const r = await (deps.rendezVous || (await import('./_coeur/api.js')).rendezVous)(auj, fin);
    const futur = (/** @type {any} */ e) => e && e.debut && (String(e.debut).length > 10 && !e.journee ? String(e.debut).slice(0, 16) >= maint : String(e.debut).slice(0, 10) >= auj);
    return { agenda: r.agenda, rdv: r.agenda === 'ok' ? r.evenements.filter(futur).slice(0, 3).map((e) => ({ titre: e.titre || '', debut: e.debut, journee: !!e.journee, lieu: e.lieu || null })) : [] };
  } catch { return { agenda: 'erreur', rdv: [] }; }
}

export async function photo(s, q, _send, deps = {}) {
  const ce = deps.ce || (await import('./_copie_ecran.js'));
  const cle = ce.cleCopie('compta-photo', s, q.get('an') || '');
  if (q.get('copie') === '1') return ce.copieLue(cle);
  // Année close (config/lmnp.json anneesCloses) : chiffres figés. Une fois gardés, ils ne sont plus relus (demande de Franck
  // du 09/12 : « pour des années déjà écoulées, cette page ne bouge plus »).
  const { ANNEES_CLOSES } = deps.closes ? { ANNEES_CLOSES: deps.closes } : await import('./_lmnp.js');
  const anQ = Number(q.get('an')) || 0, close = !!(anQ && ANNEES_CLOSES[anQ]);
  // Seule une copie gardée quand l'année était déjà close est figée ; les rendez-vous, eux, sont toujours relus.
  if (close) { const g = await ce.copieLue(cle); if (g && !g.copieAbsente && g.close === true && g.total && 'avantAmort' in g.total) return { ...g, ...(await rendezVousFrais(deps)), ...(await calendrierDe(s, deps)), close: true, figee: true }; }
  const out = /** @type {any} */ ({ entite: s, ...(close ? { close: true } : {}) });
  Object.assign(out, await rendezVousFrais(deps), await calendrierDe(s, deps));
  if (s === 'lmnp') {
    try {
      const at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
      if (!at) out.biensErreur = 'Connexion OneDrive indisponible';
      else {
        const ch = await (deps.chiffres || (await import('./_lmnp.js')).chiffresLMNP)(at, { an: q.get('an') || undefined });
        if (ch.absent) out.biensErreur = `registre absent : ${ch.registre || ''}`;
        else {
          out.close = !!ANNEES_CLOSES[ch.an]; // année close (config/lmnp.json) : chiffres finalisés, une rectification suit V6 (nouvelle version avec motif)
          out.an = ch.an; out.registre = ch.registre || null; out.lu_le = ch.maj || null;
          out.biens = (Array.isArray(ch.biens) ? ch.biens : []).map((b) => ({ nom: b.nom, recettes: b.recettes, charges: b.charges, amort: b.amort }));
          out.total = ch.total ? { recettes: ch.total.recettes, charges: ch.total.charges, avantAmort: ch.total.avantAmort, amort: ch.total.amort } : null;
          // Résultat de la location meublée tel que calculé par le moteur (fiscalite, règle de l'article 39 C : l'amortissement
          // ne crée jamais de déficit, le surplus est reporté). Lu tel quel, jamais recalculé à l'écran (D55).
          const f = ch.fiscal, et = (/** @type {number} */ i) => (f && Array.isArray(f.etapes) && f.etapes[i] ? -Number(f.etapes[i].montant) || 0 : null);
          if (f && typeof f.imposable === 'number') out.fiscal = { amortDeduit: et(0), ardUtilise: et(1), defUtilise: et(2), imposable: f.imposable, ardFin: f.reportsFin ? f.reportsFin.ard : null, deficitsFin: f.reportsFin ? f.reportsFin.deficits : null };
          if (Array.isArray(ch.sourcesNonLues) && ch.sourcesNonLues.length) out.sourcesNonLues = ch.sourcesNonLues;
          if (Array.isArray(ch.erreurs) && ch.erreurs.length) out.erreursRegistre = ch.erreurs.length;
        }
      }
    } catch (e) { out.biensErreur = /** @type {Error} */ (e).message; }
  }
  if (!out.biensErreur && !out.sourcesNonLues && !out.erreursRegistre && out.agenda === 'ok') await ce.copieGardee(cle, out); // copie complète seulement
  return out;
}

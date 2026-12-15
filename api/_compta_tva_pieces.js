// G4 et G5 (audit expert-comptable du 15/12) : pièces lues pour la TVA et les ventes d'une société tenue (réseau ; règles pures
// dans api/_compta_tva_ventes.js). Rien n'est deviné :
//  - achats : pour chaque ligne de relevé à ventiler (charge ou immobilisation), papiers de la société de l'année (et de l'an
//    d'avant pour janvier) dont la fiche ou le nom porte ce montant au centime, datés à 45 jours au plus ; chaque candidat est lu
//    (texte du PDF) et retenu seulement si HT + TVA = TTC = montant de la ligne ; un seul papier retenu par ligne et une ligne
//    par papier, sinon rien (la ligne part « à prouver ») ;
//  - ventes : factures émises des dossiers de la configuration (« ventes › dossiers », {an} remplacé), de l'année et de l'an
//    d'avant (créances d'ouverture), lues par lireFactureEmise.
// Toute panne de lecture est dite (erreurs) : jamais une TVA ou une vente inventée.
import { aVentiler, cleLigne, lireFactureEmise, lireMontantsFacture } from './_compta_tva_ventes.js';

const FENETRE_JOURS = 45;
const jour = (/** @type {string} */ d) => Math.floor(Date.parse(String(d).slice(0, 10) + 'T12:00:00Z') / 864e5);
const montantsDuNom = (/** @type {string} */ nom) => [...String(nom).matchAll(/(?<![\d,.-])(\d{1,3}(?:[  .]\d{3})*|\d+)[,.](\d{2})\s*(?:€|eur\b)/gi)].map((m) => Number(m[1].replace(/[  .]/g, '')) * 100 + Number(m[2]));

/**
 * @param {string} at jeton OneDrive
 * @param {{ op: string, an: number, cfg: any, operations: any[] }} o operations : écritures de relevé de l'année (classées)
 * @param {{ fichiers?: (an: number) => Promise<any[]>, fiches?: (ids: string[]) => Promise<Map<string, any>>, texte?: (f: any) => Promise<string>, lister?: (dossier: string) => Promise<any[]> }} [deps]
 */
// relecture (MOYEN 7) : résultat gardé 15 min par société, année et lignes du relevé (même calcul relancé = pas relu)
const MEMO = new Map(), MEMO_MS = 15 * 60e3;
export async function piecesTVA(at, { op, an, cfg, operations }, deps = {}) {
  const cle = `${op}|${an}|${(operations || []).length}|${(operations || []).reduce((s, o) => s + Math.round(Number(o.montant) * 100), 0)}`;
  const m = !Object.keys(deps).length && MEMO.get(cle);
  if (m && Date.now() - m.t < MEMO_MS) return m.r;
  const r = await lirePieces(at, { op, an, cfg, operations }, deps);
  if (!Object.keys(deps).length && !r.erreurs.length) { MEMO.set(cle, { t: Date.now(), r }); if (MEMO.size > 20) MEMO.delete(MEMO.keys().next().value); }
  return r;
}
/** @param {string} at @param {{ op: string, an: number, cfg: any, operations: any[] }} o @param {any} deps */
async function lirePieces(at, { op, an, cfg, operations }, deps) {
  const erreurs = [];
  const P = await import('./_pieces.js');
  const fichiersDe = deps.fichiers || (async (/** @type {number} */ a) => P.fichiersGestion(at, op, a));
  const fichesDe = deps.fiches || (async (/** @type {string[]} */ ids) => { const r = await P.fichesPour(ids); if (r.erreur) erreurs.push(`fiches des pièces non lues : ${r.erreur}`); return r.fiches; });
  const texteDe = deps.texte || (async (/** @type {any} */ f) => String(await (await import('./_compta.js')).texteDe(at, { nom: f.nom, dossier: f.dossier, modifie: f.modifie })));
  // dossier lu : { fichiers, absent } (absent = dossier introuvable : jamais « aucune vente »)
  const lister = deps.lister || (async (/** @type {string} */ d) => (await import('./_lmnp.js')).fichiersDe(at, d));
  const { lireParLots } = await import('./_releves.js');

  // ---------- achats ----------
  const achats = /** @type {Record<string, any>} */ ({});
  const aLire = /** @type {{ o: any, v: { compte: string, banque: string, sens: string } }[]} */ ((operations || []).map((o) => ({ o, v: aVentiler(o) })).filter((x) => x.v));
  if (aLire.length) {
    let fichiers = [];
    // l'an d'avant n'est listé que pour les lignes du début d'année (fenêtre de 45 jours)
    const debut = aLire.some(({ o }) => jour(o.date) - jour(`${an}-01-01`) < FENETRE_JOURS);
    try { fichiers = (await Promise.all([fichiersDe(an), debut ? fichiersDe(an - 1) : Promise.resolve([])])).flat().filter((f) => f && f.id && /\.(pdf|xml)$/i.test(String(f.nom))); } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; erreurs.push(`papiers de la société non listés : ${/** @type {any} */ (e).message}`); }
    const vus = new Set(); fichiers = fichiers.filter((f) => !vus.has(f.id) && vus.add(f.id));
    const fiches = fichiers.length ? await fichesDe(fichiers.map((f) => f.id)).catch((e) => { erreurs.push(`fiches des pièces non lues : ${e.message}`); return new Map(); }) : new Map();
    const dateDe = (/** @type {any} */ f) => { const fi = fiches.get(f.id); if (fi && fi.date_piece) return fi.date_piece; const j = /(\d{4})-(\d\d)-(\d\d)/.exec(String(f.nom)), m = /(\d{4})-(\d\d)/.exec(String(f.nom)); return j ? j[0] : m ? `${m[0]}-15` : null; };
    const textes = new Map();
    const lire = async (/** @type {any} */ f) => { if (!textes.has(f.id)) textes.set(f.id, texteDe(f).catch((e) => { erreurs.push(`${f.nom} : ${e.message}`); return ''; })); return textes.get(f.id); };
    const trouves = await lireParLots(aLire, 4, async ({ o, v }) => {
      const m = Math.round(Number(o.montant) * 100);
      const cands = fichiers.filter((f) => { const fi = fiches.get(f.id); const d = dateDe(f); return d && Math.abs(jour(d) - jour(o.date)) <= FENETRE_JOURS && ((fi && fi.montant_centimes === m) || montantsDuNom(f.nom).includes(m)); }).slice(0, 4);
      const bons = [];
      for (const f of cands) { const x = lireMontantsFacture(await lire(f)); if (x && x.ttc === m) bons.push({ ...x, nom: String(f.nom).replace(/\.(pdf|xml)$/i, ''), id: f.id }); }
      return { cle: cleLigne(v.banque, o.date, o.montant), bons };
    });
    const parPapier = new Map();
    for (const t of trouves) if (t.status === 'fulfilled' && t.value.bons.length === 1) { const b = t.value.bons[0]; parPapier.set(b.id, [...(parPapier.get(b.id) || []), t.value.cle]); }
    for (const t of trouves) {
      if (t.status === 'rejected') { if (t.reason && t.reason.reconnect) throw t.reason; erreurs.push(`pièce non lue : ${String(t.reason && t.reason.message)}`); continue; }
      const { cle, bons } = t.value;
      if (bons.length === 1 && parPapier.get(bons[0].id).length === 1) achats[cle] = bons[0]; // un papier = une ligne
    }
  }

  // ---------- ventes ----------
  // relecture (GRAVE 1) : ventesCompletes seulement si chaque dossier de l'année est présent, lu sans erreur, sans facture illisible
  const vcfg = cfg && cfg.ventes;
  const lues = /** @type {Record<string, any[]>} */ ({ [an]: [], [an - 1]: [] }), illisibles = [];
  let ventesCompletes = !!(vcfg && Array.isArray(vcfg.dossiers) && vcfg.dossiers.length), ventesRaison = ventesCompletes ? null : 'aucun dossier de factures émises dans les réglages (ventes › dossiers)';
  if (ventesCompletes) {
    for (const a of [an, an - 1]) {
      for (const d0 of vcfg.dossiers) {
        const d = typeof d0 === 'function' ? String(/** @type {any} */ (d0)(a)) : String(d0).replace('{an}', String(a)); // le chargeur de réglages change un texte à « {an} » en fonction (api/_config.js)
        let fs = [];
        try {
          const l = await lister(d);
          if (!l || l.absent) { if (a === an) { ventesCompletes = false; ventesRaison = `dossier introuvable : ${d}`; } continue; }
          fs = (l.fichiers || []).filter((/** @type {any} */ f) => /\.pdf$/i.test(String(f.nom)));
        } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; erreurs.push(`factures émises non listées (${d}) : ${/** @type {any} */ (e).message}`); if (a === an) { ventesCompletes = false; ventesRaison = `dossier non lu : ${d}`; } continue; }
        const r = await lireParLots(fs, 4, async (f) => lireFactureEmise({ nom: String(f.nom).replace(/\.pdf$/i, ''), texte: await texteDe(f) }));
        r.forEach((x, i) => {
          const ko = x.status === 'rejected' ? `illisible : ${x.reason && x.reason.message}` : x.value.erreur || null;
          if (ko) { illisibles.push({ nom: fs[i].nom, raison: ko }); if (a === an) ventesCompletes = false; } else lues[a].push(/** @type {any} */ (x).value);
        });
      }
    }
  }
  return { achats, ventes: lues[an], anterieures: lues[an - 1], illisibles, erreurs, ventesCompletes, ventesRaison };
}

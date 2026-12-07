// Export mensuel dans OneDrive (06/12/2026, exigence CON2 ; docs/MATRICE-EXIGENCES.md). Le robot de nuit
// (.github/workflows/pieces.yml, op=export-mensuel) dépose une fois par mois les CSV (exportComplet de api/_conservation.js,
// relus) et le PDF (api/_export_pdf.js, structure relue) dans OneDrive « Exports Mon QG/AAAA-MM », avec l'écriture OneDrive déjà
// présente (deposerSansEcraser de api/_cloture.js : un fichier déjà déposé ce mois-ci n'est jamais réécrit). Mois noté fait
// (qg_etat « export-mensuel:AAAA-MM ») seulement si tout est déposé, relu dans le dossier OneDrive (nom et taille) et relu en CSV ;
// sinon ok: false et refait la nuit suivante. Seul un FEC vraiment ABSENT (toutes les recherches ont répondu, rien trouvé) est
// accepté comme « manque », dit dans le PDF et le LISEZ-MOI. Une lecture en échec (OneDrive 429/5xx, réseau, base, décisions
// illisibles, FEC illisible ou refusé) = ok: false (pannes), jamais un export incomplet donné pour bon. Un fichier déjà là
// (409, nuit coupée) n'est compté déposé qu'après relecture de sa taille ; taille différente = remplacé. Arrêt propre à 40 s.

import { exportComplet, fusionRegistres, PREFIXE } from './_conservation.js';
import { exportPDF, verifierPDF } from './_export_pdf.js';
import { valeurEtat } from './_etat.js';
import { SOCIETES_TENUES } from './_config.js';

export const DOSSIER = 'Exports Mon QG';
const moisParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d).slice(0, 7);

export const BUDGET_MS = 40000; // la fonction du serveur est coupée à 60 s : arrêt propre avant, « à reprendre »

/**
 * Données réelles de l'export : fiches et empreintes (base), décisions et FEC (OneDrive). manques = FEC absent seulement ;
 * pannes = toute lecture en échec (l'export n'est alors pas fait). fin : instant (ms) où il faut s'arrêter.
 * @param {any} at @param {number} an @param {{ fin?: number, horloge?: () => number }} [o]
 */
export async function donneesReelles(at, an, { fin = Infinity, horloge = Date.now } = {}) {
  const S = await import('./_souvenirs.js');
  const manques = [], pannes = [], fiches = [], decisions = [], fec = [];
  let registre = {};
  const message = (e) => String((e && e.message) || e).slice(0, 160);
  try {
    for (let p = 0; p < 50; p++) {
      const l = await S.lireMemoire(`qg_pieces?select=*&order=id&limit=1000&offset=${p * 1000}`);
      if (!Array.isArray(l)) throw new Error('réponse illisible');
      fiches.push(...l);
      if (l.length < 1000) break;
    }
    const e = await S.lireMemoire(`qg_etat?select=valeur&cle=like.${encodeURIComponent(PREFIXE + '*')}`);
    if (!Array.isArray(e)) throw new Error('empreintes : réponse illisible');
    registre = fusionRegistres(e.map((/** @type {any} */ l) => l.valeur));
  } catch (e) { pannes.push(`base des pièces non lue (${message(e)})`); return { fec, fiches, registre, decisions, manques, pannes }; }
  const [G, L, C] = await Promise.all([import('./_gestion.js'), import('./_lmnp.js'), import('./_compta.js')]);
  const chemins = [...Object.entries(G.SOCIETES).flatMap(([id, s]) => [an - 1, an].map((a) => ({ source: `gestion-${id}-${a}`, chemin: /** @type {any} */ (s).decisions(a) }))),
    ...[an - 1, an].map((a) => ({ source: `lmnp-${a}`, chemin: L.decisionsChemin(a) }))];
  for (const c of chemins) {
    // fichier absent (404) = aucune décision ; toute autre erreur (panne, contenu illisible) = panne
    const r = await G.lireDecisions(at, c.chemin).catch((e) => ({ decisions: {}, erreur: message(e) }));
    if (r.erreur) pannes.push(`décisions ${c.source} non lues (${r.erreur})`); else if (Object.keys(r.decisions).length) decisions.push({ source: c.source, decisions: r.decisions });
  }
  for (const [societe, entite] of [['lmnp', 'LMNP'], ...SOCIETES_TENUES.map((x) => [x.id, x.court])]) { // 07/12 (T13) : config/gestion.json
    if (horloge() > fin) { pannes.push('arrêté à 40 s pendant la lecture des FEC : à reprendre'); break; }
    const f = /** @type {any} */ (await C.fecAnnee(at, an - 1, { entite, garderTexte: true }).catch((e) => ({ nonLu: true, erreur: message(e) })));
    if (f && f.texte) fec.push({ societe, an: an - 1, texte: f.texte });
    else if (!f) manques.push(`FEC ${an - 1} ${societe} : absent de OneDrive`); // null = toutes les recherches ont répondu, rien trouvé
    else pannes.push(`FEC ${an - 1} ${societe} : ${f.rejete ? `refusé (${(f.anomalies || []).slice(0, 2).map((/** @type {any} */ a) => a.detail).join(' ; ')})` : `non lu (${f.erreur})`}`);
  }
  return { fec, fiches, registre, decisions, manques, pannes };
}

const octets = (c) => (Buffer.isBuffer(c) ? c.length : Buffer.byteLength(String(c), 'utf8'));
// Écriture et relecture OneDrive (mêmes appels que le reste du code : deposerSansEcraser, g, cheminApi)
const ONEDRIVE = {
  deposer: async (/** @type {any} */ at, /** @type {string} */ chemin, /** @type {any} */ contenu) => (await import('./_cloture.js')).deposerSansEcraser(at, chemin, contenu),
  taille: async (/** @type {any} */ at, /** @type {string} */ chemin) => { const J = await import('./_jsonsur.js'); const m = await J.g(at, J.cheminApi(chemin) + '?$select=size'); return m ? Number(m.size) : null; },
  remplacer: async (/** @type {any} */ at, /** @type {string} */ chemin, /** @type {any} */ contenu) => {
    const J = await import('./_jsonsur.js');
    const r = await fetch(`https://graph.microsoft.com/v1.0${J.cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at }, body: contenu });
    if (!r.ok) throw new Error(`OneDrive a refusé le remplacement (${r.status})`);
  },
  lister: async (/** @type {any} */ at, /** @type {string} */ dossier) => { const J = await import('./_jsonsur.js'); const r = await J.g(at, J.cheminApi(dossier) + ':/children?$select=name,size&$top=200'); return (r && r.value) || []; }
};

/**
 * @param {any} at
 * @param {{ racines?: Record<string, string>, donnees?: (at: any, an: number, o: { fin: number, horloge: () => number }) => Promise<any>, deposer?: (at: any, chemin: string, contenu: any) => Promise<any>, taille?: (at: any, chemin: string) => Promise<number | null>, remplacer?: (at: any, chemin: string, contenu: any) => Promise<any>, lister?: (at: any, dossier: string) => Promise<{ name: string, size: number }[]>, etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, maintenant?: () => Date, horloge?: () => number, budgetMs?: number }} [deps]
 */
export async function exportMensuel(at, deps = {}) {
  const horloge = deps.horloge || Date.now, fin = horloge() + (deps.budgetMs ?? BUDGET_MS);
  const maintenant = (deps.maintenant || (() => new Date()))(), mois = moisParis(maintenant), dossier = `${DOSSIER}/${mois}`, cle = `export-mensuel:${mois}`;
  const S = deps.etatLire && deps.etatEcrire ? null : await import('./_souvenirs.js');
  const etatLire = deps.etatLire || /** @type {any} */ (S).etatLire, etatEcrire = deps.etatEcrire || /** @type {any} */ (S).etatEcrire;
  const deja = valeurEtat(await etatLire(cle));
  if (deja && deja.ok) return { ok: true, deja: true, dossier, le: deja.le };
  const aReprendre = (fichiers = []) => ({ ok: false, a_reprendre: true, dossier, erreurs: ['arrêté à 40 s : à reprendre la nuit suivante'], fichiers });
  const le = maintenant.toISOString();
  const d = { ...(await (deps.donnees || donneesReelles)(at, Number(mois.slice(0, 4)), { fin, horloge })), le };
  if (d.pannes && d.pannes.length) return { ok: false, dossier, erreurs: d.pannes };
  if (horloge() > fin) return aReprendre();
  const manques = d.manques || [];
  const csv = exportComplet(d);
  if (!csv.relu.ok) return { ok: false, dossier, erreurs: csv.relu.ecarts };
  const { pdf, resume } = exportPDF({ ...d, manques });
  const v = verifierPDF(pdf);
  if (!v.ok) return { ok: false, dossier, erreurs: v.ecarts.map((e) => `PDF : ${e}`) };
  const fichiers = /** @type {Record<string, any>} */ ({ ...csv.fichiers, 'export-compta.pdf': pdf });
  // 07/12 : + un PDF récapitulatif par année et par société (ou LMNP), structure relue (api/_export_tables.js)
  const T = await import('./_export_tables.js');
  const rec = T.recapitulatifs({ ...d, manques, racines: deps.racines || T.racinesDe((await import('./_config.js')).GESTION.chemins || {}) });
  for (const [nom, b] of Object.entries(rec.fichiers)) {
    const ko = verifierPDF(b);
    if (!ko.ok) return { ok: false, dossier, erreurs: ko.ecarts.map((e) => `${nom} : ${e}`) };
    fichiers[nom.replace('recapitulatifs/', '')] = b;
  }
  fichiers['LISEZ-MOI.txt'] += ['- export-compta.pdf : le même contenu à lire ou imprimer (écritures, pièces avec empreinte, décisions).',
    '- recap-<année>-<société>.pdf : récapitulatif par année et par société (totaux et soldes par compte, pièces par type).', ...manques.map((m) => `Manque : ${m}`), ''].join('\r\n');
  const od = { deposer: deps.deposer || ONEDRIVE.deposer, taille: deps.taille || ONEDRIVE.taille, remplacer: deps.remplacer || ONEDRIVE.remplacer, lister: deps.lister || ONEDRIVE.lister };
  const erreurs = [], deposes = [];
  for (const [nom, contenu] of Object.entries(fichiers)) {
    if (horloge() > fin) return aReprendre(deposes);
    const chemin = `${dossier}/${nom}`;
    try { await od.deposer(at, chemin, contenu); deposes.push(nom); } catch (e) {
      if (!(e && /** @type {any} */ (e).status === 409)) { erreurs.push(`${nom} : ${(e && /** @type {any} */ (e).message) || e}`); continue; }
      // déjà là (nuit coupée) : compté déposé seulement si sa taille est la bonne ; sinon remplacé par celui-ci
      try {
        if ((await od.taille(at, chemin)) !== octets(contenu)) await od.remplacer(at, chemin, contenu);
        deposes.push(nom);
      } catch (e2) { erreurs.push(`${nom} : déjà là, relecture ou remplacement impossible (${(e2 && /** @type {any} */ (e2).message) || e2})`); }
    }
  }
  if (erreurs.length) return { ok: false, dossier, erreurs, fichiers: deposes };
  if (horloge() > fin) return aReprendre(deposes);
  // relecture du dossier : chaque fichier présent, avec la bonne taille
  let liste;
  try { liste = new Map((await od.lister(at, dossier)).map((x) => [x.name, Number(x.size)])); } catch (e) { return { ok: false, dossier, erreurs: [`dossier OneDrive non relu (${(e && /** @type {any} */ (e).message) || e})`], fichiers: deposes }; }
  for (const [nom, contenu] of Object.entries(fichiers)) {
    if (!liste.has(nom)) erreurs.push(`${nom} : absent du dossier après dépôt`);
    else if (liste.get(nom) !== octets(contenu)) erreurs.push(`${nom} : ${liste.get(nom)} octets dans OneDrive au lieu de ${octets(contenu)}`);
  }
  if (erreurs.length) return { ok: false, dossier, erreurs, fichiers: deposes };
  await etatEcrire(cle, { ok: true, le, fichiers: deposes, resume, manques });
  return { ok: true, dossier, fichiers: deposes, resume, manques };
}

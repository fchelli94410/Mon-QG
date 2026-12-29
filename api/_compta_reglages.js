// D135 (14/12/2026, lot R1, maquettes Réglages validées par Franck le 14/12 à 16 h 59) : écran /reglages-compta, lecture seule.
// Mes comptes (REG1-REG4) : registre unique config/comptes.json ; biens, prêts, entités, dossier des relevés et dates LUS dans les
// réglages existants, jamais recopiés (D72). Collecte (REG5) : toutes les sources et « qui fait » selon une règle écrite
// (config/collecte.json) ; le dernier passage vient de la fraîcheur (vue=fraicheur), relié sur l'écran. Rien n'est deviné :
// une valeur absente reste null (« à renseigner » ou « — » à l'écran).
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
/** Chemins écrits en entier : Vercel voit les fichiers et les embarque (comme api/_config.js). */
const lireOpt = (/** @type {() => any} */ f, /** @type {any} */ defaut) => { try { return f(); } catch { return defaut; } };
// relecture R1 : un registre absent ou illisible n'est jamais montré comme « 0 compte » : il remonte un problème (« incomplet » à l'écran)
const ILLISIBLE = Symbol('illisible');
const REG_LU = lireOpt(() => req('../config/comptes.json'), ILLISIBLE);
const COL_LU = lireOpt(() => req('../config/collecte.json'), ILLISIBLE);
export const REGISTRE = REG_LU === ILLISIBLE ? { comptes: [] } : REG_LU;
export const REGLES_COLLECTE = COL_LU === ILLISIBLE ? { quiFait: {}, suivi: {} } : COL_LU;
/** Problèmes de lecture des 2 fichiers du registre (vide = lus). @param {{ registre?: boolean, collecte?: boolean }} [lu] */
export function problemesLecture(lu = { registre: REG_LU !== ILLISIBLE, collecte: COL_LU !== ILLISIBLE }) {
  return [...(lu.registre ? [] : ['registre illisible : config/comptes.json absent ou mal formé']), ...(lu.collecte ? [] : ['registre illisible : config/collecte.json absent ou mal formé'])];
}
const SITES_PC = lireOpt(() => req('../pc/sites-factures.json'), { sites: [] });

/** REG1 : contrôle du registre (liste des problèmes, vide = bon). @param {any} reg */
export function verifierRegistre(reg) {
  const pb = [];
  const ids = new Set();
  for (const c of (reg && Array.isArray(reg.comptes) ? reg.comptes : [])) {
    const n = c && c.id ? c.id : '?';
    if (!c || !c.id || !c.banque || !c.nom) pb.push(`${n} : id, banque et nom obligatoires`);
    if (ids.has(n)) pb.push(`${n} : id en double`);
    ids.add(n);
    const l = (c && c.lien) || {};
    if (!(Array.isArray(l.pointage) && l.pointage.length) && !l.societe) pb.push(`${n} : lien vers les réglages existants obligatoire (pointage ou societe)`);
    if (c && c.iban != null && !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(String(c.iban))) pb.push(`${n} : IBAN mal formé (lettres et chiffres collés, ou null)`);
    for (const k of (c && Array.isArray(c.cartes) ? c.cartes : [])) if (k && k.fin != null && !/^\d{4}$/.test(String(k.fin))) pb.push(`${n} : une carte se note par ses 4 derniers chiffres seulement`);
  }
  return pb;
}

/** REG1-REG2 : fiches résolues ; mois = AAAA-MM du jour (prêts finis écartés). @param {{ reg: any, lmnp: any, perso: any, societes: { id: string, nom?: string, releves?: any }[], mois?: string }} o */
export function registre({ reg, lmnp, perso, societes, mois = new Date().toISOString().slice(0, 7) }) {
  const cp = ((lmnp && lmnp.comptesPointes) || []).map((/** @type {any} */ x) => (Array.isArray(x) ? { dossier: x[0], compte: x[1] } : { dossier: x.dossier || x.compte, compte: x.compte, ouvert: x.ouvert, ferme: x.ferme }));
  const banques = (lmnp && lmnp.chemins && lmnp.chemins.BANQUES) || '';
  const persoComptes = new Set(((perso && perso.releves && perso.releves.comptes) || []).map((/** @type {any} */ x) => (typeof x === 'string' ? x : x && x.compte)));
  const biens = ((lmnp && lmnp.biens) || []).filter((/** @type {any} */ b) => Array.isArray(b.prets));
  const comptes = ((reg && reg.comptes) || []).map((/** @type {any} */ c) => {
    const noms = (c.lien && c.lien.pointage) || [];
    const soc = c.lien && c.lien.societe ? (societes || []).find((s) => s.id === c.lien.societe) : null;
    const entites = [];
    if (noms.some((/** @type {string} */ n) => cp.some((x) => x.compte === n))) entites.push('lmnp');
    if (noms.some((/** @type {string} */ n) => persoComptes.has(n))) entites.push('perso');
    if (c.lien && c.lien.societe) entites.push(c.lien.societe);
    // biens et prêts : prêts des biens prélevés sur ce compte (config/lmnp.json › biens[].prets[].compte)
    // un prêt dont la fin (« fin » : dernier mois prélevé) est passée n'est plus prélevé (ex. ancien numéro de dossier du même prêt, D73)
    const prets = biens.flatMap((/** @type {any} */ b) => b.prets.filter((/** @type {any} */ p) => noms.includes(p.compte) && !(p.fin && String(p.fin) < mois)).map((/** @type {any} */ p) => ({ bien: b.nom, numero: p.numero || null })));
    const biensServis = [...new Set(prets.map((p) => p.bien))];
    // dossier des relevés : premier dossier de pointage du compte ; société : dossier de ses relevés
    const premier = cp.find((x) => noms.includes(x.compte) || noms.includes(x.dossier));
    const dossier = soc ? (soc.releves && soc.releves.dossier ? String(soc.releves.dossier).replace(/\/\{an\}$/, '') : null) : premier && banques ? `${banques}/${premier.dossier}` : null;
    // sous-comptes : comptes du pointage rangés dans le même dossier sous un autre nom (ex. un compte par bien) ; société : ses comptes
    const sousComptes = soc
      ? ((soc.releves && soc.releves.comptes) || []).map((/** @type {any} */ x) => ({ nom: x.nom || x.compte }))
      : cp.filter((x) => noms.includes(x.dossier) && !noms.includes(x.compte)).map((x) => Object.fromEntries(Object.entries({ nom: x.compte, ouvert: x.ouvert, ferme: x.ferme }).filter(([, v]) => v !== undefined)));
    const lu = noms.some((/** @type {string} */ n) => cp.some((x) => x.compte === n || x.dossier === n)) || !!soc;
    return {
      id: c.id, banque: c.banque, nom: c.nom, societe: soc ? soc.id : null, entites, biens: biensServis, prets, dossier, sousComptes, site: c.site || null,
      iban: c.iban || null, cartes: (c.cartes || []).map((/** @type {any} */ k) => ({ usage: k.usage || 'carte', fin: k.fin || null })), cartesNote: c.cartesNote || null,
      organisation: c.organisation || null, pointage: noms, lu,
      sources: ['config/comptes.json (registre)', ...(noms.length ? ['config/lmnp.json › comptesPointes et biens[].prets', 'config/perso.json › releves.comptes'] : []), ...(soc ? [`relevés de la société ${soc.nom || soc.id}`] : [])],
    };
  });
  return { comptes, source: reg && reg._sourceOrganisation ? reg._sourceOrganisation : null };
}

/** « Qui fait » d'un site du robot du PC. @param {any} s @param {any} regles */
function quiSite(s, regles) {
  const ex = s && regles && regles.quiFait ? regles.quiFait[s.id] : null;
  if (ex && ex.qui) return ex.qui;
  return s && s.connexionSeule === false ? 'connexion' : 'appli';
}

/** REG5 : lignes de la Collecte. @param {{ sites: any[], boites: any, regles: any, comptes: any[] }} o */
export function collecte({ sites, boites, regles, comptes }) {
  const R = regles || { quiFait: {}, suivi: {} };
  const suivi = R.suivi || {};
  const lignes = [];
  for (const s of sites || []) {
    const ex = R.quiFait && R.quiFait[s.id];
    lignes.push({ id: `site:${s.id}`, nom: s.nom, type: 'site', qui: quiSite(s, R), comment: quiSite(s, R) !== 'appli' && s.remarque ? String(s.remarque).split(/ ; |\. /)[0] : 'robot du PC', source: ex && ex.source ? ex.source : null, suivi: null, detail: '/sites' });
  }
  const B = boites || {};
  for (const b of B.boites || []) {
    const qui = b.lecture === 'jamais' ? 'jamais' : 'appli';
    const robot = suivi[`boite:${b.lecture}`] || null;
    lignes.push({ id: `boite:${b.id}`, nom: b.adresse, type: 'mail', qui, comment: b.lecture === 'tri' ? 'lue par le tri des mails' : b.lecture === 'imap' ? 'lue en lecture seule plusieurs fois par jour' : (b.consigne || 'jamais lue par l’appli'), suivi: robot ? { robot } : null });
  }
  const rg = B.rangement || {};
  if (rg.adresse) lignes.push({ id: 'depot', nom: rg.adresse, type: 'dépôt', qui: 'transfert', comment: 'un mail transféré ici est rangé tout seul', suivi: null });
  const racines = [
    ...(rg.lmnp ? [{ nom: 'Location meublée', racine: String(rg.lmnp).split('/<')[0] }] : []),
    ...(rg.entites || []).map((/** @type {any} */ e) => ({ nom: e.entite, racine: e.racine })),
    ...(rg.perso && rg.perso.racine ? [{ nom: rg.perso.entite || 'Perso', racine: rg.perso.racine }] : []),
  ];
  for (const r of racines) lignes.push({ id: `onedrive:${r.nom}`, nom: `Dossier OneDrive ${r.nom}`, type: 'OneDrive', qui: 'appli', comment: r.racine, suivi: suivi.onedrive ? { robot: suivi.onedrive } : null });
  const parId = new Map((sites || []).map((s) => [s.id, s]));
  for (const c of comptes || []) {
    const s = c.site ? parId.get(c.site) : null;
    lignes.push({ id: `releve:${c.id}`, nom: `Relevés ${c.nom}`, type: 'relevés', qui: s ? quiSite(s, R) : 'inconnu', comment: s ? `robot du PC (${s.nom})` : 'site de la banque à relier', suivi: c.pointage && c.pointage.length ? { releves: [...c.pointage, ...c.sousComptes.map((/** @type {any} */ x) => x.nom)] } : null });
  }
  const aRegler = lignes.filter((l) => l.qui === 'toi' || l.qui === 'jamais' || l.qui === 'inconnu').length;
  return { lignes, chiffres: { sites: (sites || []).length, boites: (B.boites || []).length, depot: rg.adresse ? 1 : 0, aRegler } };
}

/** Réponse de /api/compta-etat?s=reglages&r=comptes|collecte (garde déjà passée par l'appelant). @param {string|null} r */
export async function etatReglages(r) {
  const { LMNP, PERSO, BOITES, SOCIETES_TENUES, chiffresSociete } = await import('./_config.js');
  const auj = (await import('./_lmnp.js')).aujourdhuiParis();
  const an = Number(auj.slice(0, 4));
  // dossier des relevés d'une société : gabarit compilé par api/_config.js ; « {an} » gardé puis retiré (registre) : la lecture
  // essaie l'année du jour puis la précédente (relecture D136 : en janvier, pas de relevé de l'année)
  const societes = SOCIETES_TENUES.map((/** @type {any} */ s) => {
    const rel = (lireOpt(() => chiffresSociete(s.id), {}) || {}).releves;
    return { id: s.id, nom: s.nom, releves: rel ? { ...rel, dossier: typeof rel.dossier === 'function' ? rel.dossier('{an}') : rel.dossier } : undefined };
  });
  // mois du jour en heure de Paris (relecture R1 : pas en UTC, faux la 1re heure d'un mois)
  const reg = registre({ reg: REGISTRE, lmnp: LMNP, perso: PERSO, societes, mois: auj.slice(0, 7) });
  const pb = [...problemesLecture(), ...verifierRegistre(REGISTRE)];
  const incomplet = problemesLecture().length > 0;
  if (r === 'collecte') {
    const col = collecte({ sites: SITES_PC.sites || [], boites: BOITES, regles: REGLES_COLLECTE, comptes: reg.comptes });
    // D136 (REG7) : dernier passage du robot du PC par site (qg_etat « sites:releves ») ; panne = rien de plus (« pas encore suivi ici »)
    try {
      const L = await import('./_compta_reglages_lus.js'), S = await import('./_sites.js'), { etatLire } = await import('./_souvenirs.js'), { valeurEtat } = await import('./_etat.js');
      const [{ liste }, rel] = await Promise.all([S.lireSites(etatLire), etatLire(S.CLE_RELEVES)]);
      const releves = valeurEtat(rel) || {};
      const parId = new Map((SITES_PC.sites || []).map((/** @type {any} */ s) => [s.id, s]));
      for (const l of col.lignes) if (l.type === 'site') { const d = L.passageSite(parId.get(String(l.id).slice(5)), liste, releves, SITES_PC.sites || []); if (d) /** @type {any} */ (l).suivi = { date: d }; }
    } catch { /* passages des sites illisibles : les lignes gardent « pas encore suivi ici » */ }
    return { collecte: col, problemes: pb, incomplet };
  }
  // D136 (REG6) : IBAN et cartes lus sur le dernier relevé de chaque compte (OneDrive), jamais écrits nulle part
  let comptes = reg.comptes;
  try {
    const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
    const { g, cheminApi } = await import('./_lmnp.js'), { texteDe } = await import('./_compta.js'), L = await import('./_compta_reglages_lus.js');
    const lister = async (/** @type {string} */ d) => { const x = await g(at, cheminApi(d) + ':/children?$top=999'); return x && Array.isArray(x.value) ? x.value.map((/** @type {any} */ it) => ({ ...it, dossier: d })) : null; };
    const texte = async (/** @type {any} */ it) => texteDe(at, { nom: it.name, dossier: it.dossier, modifie: it.lastModifiedDateTime });
    comptes = L.fusionnerLus(reg.comptes, await L.lireComptes(reg.comptes, { an, lister, texte, societes, codesBanques: REGISTRE.codesBanques || {} }));
  } catch (e) {
    const raison = e && /** @type {any} */ (e).reconnect ? 'OneDrive à reconnecter : relevés non lus' : 'relevés non lus (OneDrive indisponible)';
    comptes = reg.comptes.map((/** @type {any} */ c) => ({ ...c, ibanLu: null, ibanRaison: raison, cartesLues: [] }));
  }
  return { ...reg, comptes, problemes: pb, incomplet };
}

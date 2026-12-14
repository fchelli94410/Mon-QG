// Demandes de papiers préparées seules (06/12/2026, exigences COL6, COL8 et COL11 ; docs/MATRICE-EXIGENCES.md).
// - COL6 : un papier SANS paiement (acte, bail, IFU, attestation, bilan, PV…) dont la date limite est passée, jamais demandé
//   (ou demandé il y a plus de 30 jours sans réponse) → un brouillon de demande { a, objet, corps } prêt dans Outlook.
// - COL11 : la 2072 de chaque SCI (exercice N-1) : brouillon de relance du gérant à partir du 1er avril, alerte (tâche) à
//   partir du 30 avril si elle n'est toujours pas là.
// - COL8 : veille : un fournisseur jamais vu en banque, ou un nouvel expéditeur qui envoie une pièce jointe → une question
//   « nouveau papier à suivre ? » ; en janvier, une question pour l'année.
// Règles pures, sans réseau (tests/papiers-demandes.test.js). Seule creerBrouillons écrit dans Outlook, et seulement des
// BROUILLONS (POST /me/messages) : jamais d'envoi. Réglages : config/demandes.json.
// Réutilise : les cases du moteur « Ce qui manque » (limite, aDemander, demande), le style des relances
// (api/_coeur/relanceBrouillon.js), le nom de fournisseur comparable (api/_boite_arrivee.js), le guichet des questions (clé unique).

import { DEMANDES, LMNP, PRENOM } from './_config.js';
import { texteParDefaut, enHtml } from './_coeur/relanceBrouillon.js';
import { normFournisseur } from './_boite_arrivee.js';

// 07/12 (4e relecture) : « temps dépassé » (avantEcriture d'api/_garde.js) n'est jamais avalé : il remonte jusqu'au bilan
export const tempsDepasse = (/** @type {any} */ e) => /^temps dépassé/.test(String((e && e.message) || e));
export const relancerTemps = (/** @type {any} */ e) => { if (tempsDepasse(e)) throw e; };

const G = 'https://graph.microsoft.com/v1.0';
const fr = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
const jours = (a, b) => Math.round((Date.parse(`${String(a).slice(0, 10)}T12:00:00Z`) - Date.parse(`${String(b).slice(0, 10)}T12:00:00Z`)) / 864e5);
const MAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
export const MAX_QUESTIONS = Number(DEMANDES.veille.maxQuestions) || 3; // questions de veille posées au plus par passage
const minuscule = (s) => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);

// ---------- COL6 : papiers sans paiement en retard ----------

// Un papier « sans paiement » : aucun débit en banque ne le réclame (la banque ne le verra jamais manquer).
/** @param {any} doc @param {any} [cfg] */
export const estSansPaiement = (doc, cfg = DEMANDES) => !!doc && (doc.sansPaiement === true || (doc.sansPaiement !== false && cfg.sansPaiement.test(`${doc.nom || ''} ${doc.id || ''}`)));

// À qui demander : la personne de la dernière demande (relance au même endroit), sinon le comptable si c'est lui qui le fournit.
// 06/12 (relecture) : le comptable déclaré (Fideliance) ne fait que FCI et Chelsy Invest (contacts.comptable.societes) ; un papier
// « comptable » d'une société de « Sociétés (contrôle) » (son propre expert-comptable) → brouillon adressé à Franck lui-même,
// avec la mention « à envoyer à l'expert-comptable de la société ».
/** @param {any} doc @param {any} c @param {any} [cfg] @param {string} [societe] */
export function destinataire(doc, c, cfg = DEMANDES, societe = '') {
  const deja = c && c.demande && String(c.demande.a || '').split(',').map((x) => x.trim()).find((x) => MAIL.test(x));
  if (deja) return { a: deja.match(MAIL)[0], nom: deja.replace(/<[^>]*>/, '').trim() || null, vers: 'contact' };
  if (doc.collecte === 'comptable') {
    const k = cfg.contacts.comptable || {};
    if ((k.societes || []).includes(societe)) return { a: k.mail || '', nom: k.nom || null, vers: 'comptable' };
    return { a: (cfg.franck && cfg.franck.mail) || '', nom: null, vers: 'moi' };
  }
  return null; // « à récupérer toi-même » (site, espace client) : personne à qui écrire
}

// Nom commun d'un papier suivi à plusieurs endroits (06/12, relecture : bilan Les 3M côté Chelsy « SCI détenues » avec memeQue
// « les3m|bilan » ET côté « Sociétés (contrôle) » → 2 brouillons). Comme papiersJamaisDemandes (api/_garde.js) : memeQue comparé
// à « groupe|document » dans les deux sens ; un document visé par un memeQue garde « groupe|document » pour nom commun.
/** @param {any[]} etats */
export function nomsCommuns(etats) {
  const vises = new Set(), alias = new Map();
  for (const d of etats || []) for (const g of (d && !d.erreur && d.groupes) || []) for (const doc of g.docs || []) {
    if (!doc.memeQue) continue;
    vises.add(doc.memeQue);
    if (`${g.id}|${doc.id}` !== doc.memeQue) alias.set(`${g.id}|${doc.id}`, doc.memeQue);
  }
  /** @param {any} d @param {any} g @param {any} doc */
  return (d, g, doc) => {
    let n = doc.memeQue || (vises.has(`${g.id}|${doc.id}`) ? `${g.id}|${doc.id}` : null);
    for (let i = 0; n && alias.has(n) && i < 5; i++) n = alias.get(n);
    return n || `${d.societe}|${g.id}|${doc.id}`;
  };
}

// 06/12 : sociétés que Franck ne suit plus (sci2072[].suivi = false, ex. Boost Invest : journal du 04/12/2026) : rien du tout.
/** @param {any} [cfg] */
export const groupesNonSuivis = (cfg = DEMANDES) => new Set((cfg.sci2072 || []).filter((s) => s.suivi === false).map((s) => s.groupe));

// 07/12 (2e relecture F-e) : destinataire du dernier recours d'un papier « à retrouver » : le comptable déclaré si « ou » le nomme
// et qu'il tient la société (Fideliance : FCI et Chelsy Invest) ; sinon personne (Claude cherche encore, ligne de la garde).
/** @param {any} doc @param {any} [cfg] @param {string} [societe] */
export function dernierRecoursDe(doc, cfg = DEMANDES, societe = '') {
  const k = (cfg.contacts && cfg.contacts.comptable) || {};
  const nom = String(k.nom || '').trim();
  if (!nom || !(k.societes || []).includes(societe)) return null; // adresse absente de la config : brouillon sans destinataire, à compléter
  return new RegExp(nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(String(doc.ou || '')) ? { a: k.mail || '', nom, vers: 'comptable' } : null;
}

// Préférence quand un même papier sort deux fois : relance > demande à une vraie personne > brouillon à Franck lui-même.
const poids = (p) => (p.type === 'relance' ? 3 : p.vers === 'moi' ? 1 : 2); // dernier recours : 2 (au comptable)

// Papiers sans paiement en retard, dans les états du moteur (etatGestion de chaque société).
// → [{ cle, commun, type: 'demande' | 'relance', societe, groupe, doc, periode, libelle, limite, retard, a, contact, vers, ou }]
/** @param {any[]} etats @param {string} auj AAAA-MM-JJ @param {any} [cfg] */
export function papiersEnRetard(etats, auj, cfg = DEMANDES) {
  const parPapier = new Map();
  const commun = nomsCommuns(etats);
  const relanceAvant = new Date(Date.parse(auj) - (cfg.relanceApresJours || 30) * 864e5).toISOString().slice(0, 10);
  const nonSuivis = groupesNonSuivis(cfg);
  for (const d of etats || []) {
    if (!d || d.erreur) continue;
    for (const g of d.groupes || []) for (const doc of g.docs || []) {
      if (d.societe === 'participations' && nonSuivis.has(g.id)) continue; // société que Franck ne suit plus (Boost Invest)
      const sansPaiement = estSansPaiement(doc, cfg);
      for (const c of doc.cases || []) {
        if (c.etat !== 'manque' || (c.limite && c.limite >= auj)) continue;
        // 07/12 (2e relecture F-e) : papier « à retrouver » toujours introuvable 30 jours (relanceApresJours) après sa date attendue :
        // demande en dernier recours, au comptable seulement si « ou » le nomme (Fideliance) pour une société qu'il tient ;
        // brouillon seulement, jamais envoyé (creerBrouillons) ; vaut aussi pour un papier payé (le paiement ne prouve pas le papier)
        const dernierRecours = c.aRetrouver && c.limite && String(c.limite) < relanceAvant ? dernierRecoursDe(doc, cfg, d.societe) : null;
        if (!sansPaiement && !dernierRecours) continue;
        const type = dernierRecours ? 'dernier-recours' : c.aDemander ? 'demande' : c.demande && !c.malAdresse && String(c.demande.date) < relanceAvant ? 'relance' : null;
        if (!type) continue;
        const qui = dernierRecours || destinataire(doc, c, cfg, d.societe);
        if (!qui) continue;
        const nc = commun(d, g, doc);
        const cle = `papier:${nc}|${c.periode}|${type}${type === 'relance' ? '|' + c.demande.date : ''}`;
        const p = { cle, commun: `${nc}|${c.periode}`, type, societe: d.nom, groupe: d.societe === 'participations' ? g.nom : null, doc: doc.nom, periode: c.periode, libelle: c.libelle || c.periode,
          limite: c.limite || null, retard: c.limite ? jours(auj, c.limite) : null, a: qui.a, contact: qui.nom, vers: qui.vers, ou: doc.ou || '', ...(c.demande ? { demandeLe: c.demande.date } : {}) };
        const avant = parPapier.get(p.commun);
        if (!avant || poids(p) > poids(avant)) parPapier.set(p.commun, p);
      }
    }
  }
  return [...parPapier.values()];
}

const A_TRANSFERER = 'À envoyer à l’expert-comptable de la société';
// Brouillon de demande (pur) : { a, objet, corps }, dans le style de Franck (« Sincères Salutations. » puis « Franck »).
// p.avec2072 : la 2072 (et son annexe) demandée dans le même mail que le bilan de la SCI (un seul brouillon, pas deux).
/** @param {any} p entrée de papiersEnRetard */
export function brouillonDemande(p) {
  const qui = p.groupe || p.societe;
  const plus = p.avec2072 ? `, avec la déclaration 2072 ${p.avec2072} et son annexe (2072-A)` : '';
  const quoi = `${minuscule(p.doc)} (${p.libelle})${qui ? ` de ${qui}` : ''}${plus}`;
  const pourMoi = p.vers === 'moi';
  const tete = pourMoi ? `${A_TRANSFERER}${qui ? ` (${qui})` : ''} : mets son adresse à la place de la tienne avant d'envoyer.\n\n` : '';
  const finObjet = pourMoi ? ` (${minuscule(A_TRANSFERER)})` : '';
  if (p.type === 'dernier-recours') {
    const corps = `Bonjour,\n\nPouvez-vous me renvoyer ${quoi} ?\nJe ne le retrouve ni dans mes mails ni dans mes dossiers${p.limite ? ` (attendu au plus tard le ${fr(p.limite)})` : ''}.\n\nSincères Salutations.\n${PRENOM}`;
    return { a: p.a || '', objet: `Demande (dernier recours) : ${p.doc} ${p.libelle}${qui ? ` – ${qui}` : ''}`.slice(0, 200), corps };
  }
  if (p.type === 'relance') {
    const corps = texteParDefaut({ contact: p.contact, objet: `${quoi}, demandé le ${fr(p.demandeLe)}`, nb_relances: 1 });
    // la date de la demande dans l'objet : deux relances du même papier n'ont jamais le même objet (recherche par objet)
    return { a: p.a || '', objet: `Relance : ${p.doc} ${p.libelle}${qui ? ` – ${qui}` : ''} (demande du ${fr(p.demandeLe)})${finObjet}`.slice(0, 200), corps: tete + corps };
  }
  const corps = `Bonjour,\n\nPouvez-vous m'envoyer ${quoi} ?\nJe ne l'ai pas encore reçu${p.limite ? ` et je l'attendais au plus tard le ${fr(p.limite)}` : ''}.\n\nSincères Salutations.\n${PRENOM}`;
  return { a: p.a || '', objet: `Demande : ${p.doc} ${p.libelle}${qui ? ` – ${qui}` : ''}${finObjet}`.slice(0, 200), corps: tete + corps };
}

// ---------- COL11 : 2072 des SCI ----------

// Régime de chaque SCI : config (sci2072[].regime) sinon réponse de Franck (qg_etat « regime-sci:<groupe> »). null = inconnu.
// 06/12 (2e relecture) : seuls « IR » et « IS » explicites comptent ; toute autre valeur = inconnu (question reposée).
/** @param {any} r */
export const regimeValide = (r) => (/^(IR|IS)$/.test(String(r || '').trim().toUpperCase()) ? String(r).trim().toUpperCase() : null);
/** @param {any} s @param {Record<string, string | null>} [regimes] */
const regimeDe = (s, regimes = {}) => regimeValide(s.regime) || regimeValide(regimes[s.groupe]);

// État de la 2072 de l'exercice an (déposée par le gérant avant mai de l'année an+1). La 2072 arrive avec la liasse de la SCI :
// elle est reçue quand la case « Bilan et liasse » de l'exercice est remplie dans « Sociétés (contrôle) ».
// 06/12 (relecture) : bilan trouvé mais « à vérifier » = reçu pour la 2072 (pas de relance), seulement listé « à vérifier ».
// SCI à l'IS : pas de 2072. Régime inconnu (Boost Invest) : pas de brouillon, une question à Franck (regimeInconnu).
// → { an, phase: 'tot' | 'relance' | 'alerte' | 'hors', manquantes: [{ groupe, nom, a, gerant }], aVerifier: [...], regimeInconnu: [...] }
/** @param {any[]} etats @param {string} auj @param {any} [cfg] @param {Record<string, string | null>} [regimes] */
export function etat2072(etats, auj, cfg = DEMANDES, regimes = {}) {
  const y = Number(String(auj).slice(0, 4)), an = y - 1, md = String(auj).slice(5, 10);
  const phase = md < '04-01' ? 'tot' : md < '04-30' ? 'relance' : 'alerte';
  const part = (etats || []).find((d) => d && d.societe === 'participations');
  const manquantes = [], aVerifier = [], regimeInconnu = [];
  for (const s of cfg.sci2072 || []) {
    if (s.suivi === false) continue; // plus suivie : ni 2072, ni brouillon, ni question
    const r = regimeDe(s, regimes);
    if (r === 'IS') continue;
    if (!r) { regimeInconnu.push({ groupe: s.groupe, nom: s.nom }); continue; }
    const g = part && (part.groupes || []).find((x) => x.id === s.groupe);
    const bilan = g && (g.docs || []).find((x) => x.id === 'bilan');
    const c = bilan && (bilan.cases || []).find((x) => String(x.periode) === String(an));
    if (c && c.etat === 'ok') continue;
    if (c && c.etat === 'a_verifier') { aVerifier.push({ groupe: s.groupe, nom: s.nom }); continue; }
    if (!part || !g) continue; // société non lue : jamais « absente » au hasard
    manquantes.push(/** @type {any} */ ({ groupe: s.groupe, nom: s.nom, a: s.mail || '', gerant: s.gerant || null }));
  }
  return { an, phase: part ? phase : 'hors', manquantes, aVerifier, regimeInconnu };
}

// Brouillon de relance du gérant (pur).
/** @param {{ nom: string, a?: string, gerant?: string | null }} s @param {number} an */
export function brouillon2072(s, an) {
  const prenom = String(s.gerant || '').trim().split(/\s+/)[0];
  return {
    a: s.a || '',
    objet: `Déclaration 2072 ${an} – ${s.nom}`,
    corps: `${prenom ? `Bonjour ${prenom},` : 'Bonjour,'}\n\nPouvez-vous m'envoyer la déclaration 2072 de ${s.nom} pour ${an}, avec l'annexe des associés (2072-A) ?\nJ'en ai besoin pour les déclarations de mai.\n\nSincères Salutations.\n${PRENOM}`
  };
}

// Brouillon vraiment créé (clé enregistrée avec l'id Outlook), pas seulement « en cours ».
/** @param {Record<string, any>} faits @param {string} cle */
export const brouillonFait = (faits, cle) => !!(faits && faits[cle] && faits[cle].id);

// Alerte du 30 avril (pure). 06/12 (relecture) : « brouillons prêts dans Outlook » seulement si la clé est enregistrée avec l'id
// du brouillon ; sinon « brouillon à préparer ».
/** @param {{ an: number, manquantes: any[] }} e @param {Record<string, any>} [faits] */
export function alerte2072(e, faits = {}) {
  const noms = e.manquantes.map((s) => s.nom).join(', ');
  const prets = e.manquantes.filter((s) => brouillonFait(faits, `2072:${s.groupe}:${e.an}`) || (s.cleBilan && brouillonFait(faits, s.cleBilan)));
  const aFaire = e.manquantes.filter((s) => !prets.includes(s));
  const morceaux = [
    prets.length ? `brouillon${prets.length > 1 ? 's' : ''} prêt${prets.length > 1 ? 's' : ''} dans Outlook pour ${prets.map((s) => s.nom).join(', ')}` : '',
    aFaire.length ? `brouillon à préparer pour ${aFaire.map((s) => s.nom).join(', ')}` : ''
  ].filter(Boolean).join(' ; ');
  return {
    titre: `2072 ${e.an} pas reçue au 30 avril : ${noms}`.slice(0, 120),
    detail: `Relancer les gérants (${morceaux}). Sans la 2072, la part de résultat des SCI ne peut pas être déclarée en mai.`,
    source_id: `2072:${e.an}`
  };
}

// Brouillons à préparer pour la 2072 (du 1er avril à la fin de l'année) et alerte (à partir du 30 avril).
// faits : clés déjà préparées (texte de l'alerte) ; regimes : réponses de Franck (IR / IS).
/** @param {any[]} etats @param {string} auj @param {any} [cfg] @param {{ faits?: Record<string, any>, regimes?: Record<string, string | null> }} [o] */
export function suivi2072(etats, auj, cfg = DEMANDES, { faits = {}, regimes = {} } = {}) {
  const e = etat2072(etats, auj, cfg, regimes);
  if (e.phase === 'tot' || e.phase === 'hors' || !e.manquantes.length) return { ...e, brouillons: [], alerte: null };
  const brouillons = e.manquantes.map((s) => ({ cle: `2072:${s.groupe}:${e.an}`, groupe: s.groupe, ...brouillon2072(s, e.an) }));
  return { ...e, brouillons, alerte: e.phase === 'alerte' ? alerte2072(e, faits) : null };
}

// Question « IR ou IS ? » pour une SCI au régime inconnu (une seule fois : clé unique ; la réponse va dans qg_etat).
// essai : réponse déjà donnée mais illisible (ni IR ni IS) → nouvelle clé, la question est reposée.
/** @param {{ groupe: string, nom: string }} s @param {string | null} [essai] */
export const questionRegime = (s, essai = null) => ({
  cle: `regime-sci:${s.groupe}${essai ? `:${essai}` : ''}`,
  texte: `${s.nom} est-elle à l'IR (2072) ou à l'IS ?`,
  action: { type: 'regime_sci', groupe: s.groupe, nom: s.nom },
  contexte: { titre: `${s.nom} : IR ou IS ?`, sous: `${s.nom} est-elle à l’IR (elle dépose une déclaration 2072 chaque année) ?`, source: 'veille',
    oui: 'à l’IR : je prépare la demande de sa 2072 au gérant chaque avril', non: 'à l’IS : pas de 2072 à demander' }
});

// ---------- Outlook : brouillons seulement, jamais d'envoi ----------

export const MAX_BROUILLONS = Number(DEMANDES.maxBrouillons) || 5; // brouillons créés au plus par passage (limite de 60 s de Vercel)
const PERIME_MS = 10 * 60 * 1000; // « en cours » plus vieux que 10 min : le passage a été coupé

// deja : clés déjà préparées (un brouillon par clé, jamais deux). f : fetch (remplacé dans les tests).
// 06/12 (relecture) : noter(cle, valeur) enregistre chaque clé tout de suite : « en cours » AVANT le brouillon, puis l'id APRÈS.
// Si la mémoire ne s'écrit pas, on s'arrête (aucun brouillon sans trace). Coupure (Vercel 60 s) entre les deux : au passage
// suivant, la clé « en cours » périmée est cherchée dans Outlook (même objet) avant d'en refaire un. Au plus max par passage.
/** @param {string} at @param {{ cle: string, a: string, objet: string, corps: string }[]} brouillons
 *  @param {{ deja?: Record<string, any>, f?: typeof fetch, noter?: ((cle: string, v: any) => Promise<any>) | null, max?: number, maintenant?: number }} [o] */
export async function creerBrouillons(at, brouillons, { deja = {}, f = fetch, noter = null, max = MAX_BROUILLONS, maintenant = Date.now() } = {}) {
  const crees = [], erreurs = [], retrouves = [];
  let reste = 0;
  const H = { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' };
  const note = async (cle, v) => { if (v) deja[cle] = v; else delete deja[cle]; if (noter) await noter(cle, v); };
  for (const b of brouillons || []) {
    if (!b || !b.cle) continue;
    const d = deja[b.cle];
    if (d && (d.id || d.etat !== 'en_cours')) continue;
    if (d && maintenant - Date.parse(d.depuis || 0) < PERIME_MS) continue; // un autre passage est peut-être en train de le faire
    if (crees.length >= max) { reste++; continue; }
    try {
      if (d) { // coupé au milieu la dernière fois : le brouillon existe-t-il déjà ?
        const filtre = `subject eq '${String(b.objet).replace(/'/g, "''")}'`;
        const r = await f(`${G}/me/messages?$filter=${encodeURIComponent(filtre)}&$select=id,webLink&$top=1`, { headers: H });
        if (!r.ok) { erreurs.push(`${b.objet} : Outlook ${r.status}`); continue; }
        const m = ((await r.json()).value || [])[0];
        if (m) { await note(b.cle, { le: new Date(maintenant).toISOString().slice(0, 10), id: m.id }); retrouves.push(b.cle); continue; }
      }
      await note(b.cle, { etat: 'en_cours', depuis: new Date(maintenant).toISOString() });
    } catch (e) { erreurs.push(`mémoire des brouillons : ${e.message}`); break; }
    const corps = { subject: b.objet, body: { contentType: 'HTML', content: enHtml(b.corps) }, toRecipients: MAIL.test(b.a || '') ? [{ emailAddress: { address: b.a } }] : [] };
    let m = null, refuse = false;
    try {
      const r = await f(`${G}/me/messages`, { method: 'POST', headers: H, body: JSON.stringify(corps) });
      if (!r.ok) { erreurs.push(`${b.objet} : Outlook ${r.status}`); refuse = r.status >= 400 && r.status < 500; } // 4xx : refus net, rien créé
      else m = await r.json();
    } catch (e) { erreurs.push(`${b.objet} : ${e.message}`); }
    try {
      // 06/12 (2e relecture) : refus clair (4xx) → la clé est rendue, il sera refait ; erreur réseau, délai ou 5xx → le brouillon a
      // peut-être été créé : la clé reste « en cours », la recherche par objet tranchera au passage suivant
      if (!m) { if (refuse) await note(b.cle, null); continue; }
      crees.push({ cle: b.cle, id: m.id, lien: m.webLink || null, objet: b.objet });
      await note(b.cle, { le: new Date(maintenant).toISOString().slice(0, 10), id: m.id });
    } catch (e) { erreurs.push(`mémoire des brouillons : ${e.message}`); break; }
  }
  return { crees, erreurs, reste, retrouves };
}

// ---------- COL8 : veille « nouveau papier à suivre ? » ----------

const BRUIT = /^(vers|prlv|prelevement|prelvt|sepa|europeen|carte|cb|vir|virement|inst|instantane|recu|emis|de|du|des|le|la|les|from|pour|par|ech|web|paiement|paiements|achat|facture|fact|ref|mandat|retrait|dab|fr|france|cedex|x\d+|\d+.*)$/;
// 06/12 (relecture) : villes et lieux des libellés de carte (« CB SNCF CONNECT 06/11 PARIS ») : retirés du nom
const VILLES_FR = /^(paris|lyon|marseille|toulouse|nice|nantes|strasbourg|montpellier|bordeaux|lille|rennes|reims|toulon|grenoble|dijon|angers|nimes|villeurbanne|clermont|ferrand|aix|provence|brest|tours|amiens|limoges|annecy|perpignan|metz|besancon|orleans|rouen|mulhouse|caen|nancy|avignon|cannes|antibes|versailles|boulogne|billancourt|montreuil|creteil|vincennes|nanterre|neuilly|levallois|issy|moulineaux|saint|st|ste|sainte|denis|chessy|serris|marne|vallee|roissy|orly|cdg|idf|london|londres|bruxelles|amsterdam|dublin|luxembourg|internet|online|www|com|net)$/;
// 07/12 (T13) : villes des biens de l'utilisateur lues dans config/lmnp.json (mots du nom court), plus les grandes villes ci-dessus
const VILLES_BIENS = new Set((LMNP.biens || []).filter((b) => b.type === 'bien').flatMap((b) => String(b.nomCourt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3)));
const VILLES = { test: (/** @type {string} */ w) => VILLES_FR.test(w) || VILLES_BIENS.has(w) };
// Fournisseur lu dans un libellé de relevé (« PRLV SEPA OHM ENERGIE REF 123 » → « ohm energie »). Le libellé est coupé aux dates
// (jj/mm) : le premier morceau qui garde un mot utile donne le nom (« CB SNCF CONNECT 06/11 PARIS » et « CARTE X1234 SNCF CONNECT »
// → « sncf connect » ; « CARTE X1234 12/03 ZORGLUB SARL » → « zorglub »).
/** @param {string} libelle */
// 06/12 (COL20) : libellés réels du Crédit Agricole (« Prlv AXA France Vie SA / I0000922594553-CONTRAT… ») : chaque morceau est
// coupé au premier « / » (la suite est une référence), mots contenant un chiffre et formes sociales étrangères retirés
// (« Vercel Inc » = « vercel ») ; même nom pour la veille de la banque et les débits récurrents (une seule question).
const ETRANGER = /(\s(inc|ltd|llc|limited|gmbh|bv|corp|co|plc|ag|eu|europe|ireland|usa|us|uk))+$/;
export function fournisseurDuLibelle(libelle) {
  const t = String(libelle || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  for (const morceau of t.split(/\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?/)) {
    const mots = morceau.split('/')[0].split(/[^a-z0-9]+/).filter((w) => w && !/\d/.test(w) && !BRUIT.test(w) && !VILLES.test(w));
    const n = mots.length ? normFournisseur(mots.slice(0, 3).join(' ')) : null;
    if (n) return n.replace(ETRANGER, '').trim() || n;
  }
  // nom vide (« Prlv O2SWITCH » perd tous ses mots) : le 1er mot d'origine qui n'est ni du bruit ni une référence
  const w = t.split('/')[0].split(/[^a-z0-9]+/).find((x) => x && /[a-z]{3}/.test(x) && !BRUIT.test(x) && !VILLES.test(x));
  return w ? normFournisseur(w) : null;
}

// Débits dont le fournisseur n'est connu nulle part (catalogue, règles du relevé, question déjà posée).
// connus : expressions (mots des documents attendus, règles du relevé) ; deja : fournisseurs déjà vus ou déjà demandés
// (retirés AVANT de garder les premiers : un fournisseur déjà demandé ne prend jamais la place d'un nouveau).
/** @param {any[]} operations [{ date, libelle, montant, sens?, compteProbable? }] @param {{ connus?: any[], deja?: Set<string> | string[] }} [o] */
export function nouveauxFournisseurs(operations, { connus = [], deja = [] } = {}) {
  const vus = new Set(deja), l = [];
  for (const o of operations || []) {
    if (!o || o.sens === 'credit' || o.compteProbable) continue;
    if (connus.some((re) => re && typeof re.test === 'function' && String(re) !== '/./i' && String(re) !== '/./' && re.test(o.libelle))) continue;
    const n = fournisseurDuLibelle(o.libelle);
    if (!n || vus.has(n)) continue;
    vus.add(n);
    l.push({ cle: `veille:banque:${n}`, fournisseur: n, texte: `Nouveau fournisseur en banque : « ${n} » (${fr(o.date)}, ${String(o.libelle).slice(0, 60)}, ${o.montant} €). Nouveau papier à suivre ?` });
  }
  return l;
}

// 06/12 (relecture) : plafond de questions de veille PAR JOUR (banque et mails ensemble), gardé dans qg_etat « veille-quota ».
// → nombre de questions encore permises aujourd'hui.
/** @param {any} memo { jour, n } @param {string} auj @param {number} [max] */
export const resteQuota = (memo, auj, max = MAX_QUESTIONS) => Math.max(0, max - (memo && memo.jour === auj ? Number(memo.n) || 0 : 0));

// Adresses mail écrites n'importe où dans un objet (toute la config : contacts, gérants, règles).
/** @param {any} v @returns {string[]} */
export function adressesDans(v, prof = 0) {
  if (prof > 12 || v == null) return [];
  if (typeof v === 'string') return (v.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).map((x) => x.toLowerCase());
  if (Array.isArray(v)) return v.flatMap((x) => adressesDans(x, prof + 1));
  if (typeof v === 'object' && !(v instanceof RegExp)) return Object.values(v).flatMap((x) => adressesDans(x, prof + 1));
  return [];
}

// Mails avec pièce jointe d'un expéditeur jamais vu (ni Franck lui-même).
// D171 (14/12) : un CV, une candidature ou une offre n'est pas un papier de compta : la question n'est posée que si l'objet ou le
// début du mail ressemble à un papier de compta (config/demandes.json › veille.compta / horsCompta).
/** @param {any} m @param {{ compta?: RegExp, hors?: RegExp }} [o] */
export const ressembleCompta = (m, { compta = DEMANDES.veille.compta, hors = DEMANDES.veille.horsCompta } = {}) => {
  const t = `${(m && m.subject) || ''} ${(m && m.bodyPreview) || ''}`;
  return !(hors && hors.test(t)) && (!compta || compta.test(t));
};
/** @param {any[]} mails messages Graph (from, hasAttachments, subject, receivedDateTime) @param {{ connus?: Set<string> | string[], moi?: RegExp }} [o] */
export function nouveauxExpediteurs(mails, { connus = [], moi = DEMANDES.veille.moi } = {}) {
  const vus = new Set([...connus].map((x) => String(x).toLowerCase())), l = [];
  for (const m of mails || []) {
    const e = (m && m.from && m.from.emailAddress) || {};
    const adr = String(e.address || '').toLowerCase();
    if (!m || !m.hasAttachments || !MAIL.test(adr) || (moi && moi.test(adr)) || vus.has(adr) || !ressembleCompta(m)) continue;
    vus.add(adr);
    l.push({ cle: `veille:mail:${adr}`, adresse: adr, mail: m, texte: `Nouvel expéditeur avec pièce jointe : ${e.name ? `${e.name} <${adr}>` : adr} (« ${String(m.subject || '').slice(0, 60)} »). Nouveau papier à suivre ?` });
  }
  return l;
}

// Adresses vues dans une liste de mails (pour la mémoire des expéditeurs connus).
/** @param {any[]} mails */
export const adressesDe = (mails) => [...new Set((mails || []).map((m) => String((((m || {}).from || {}).emailAddress || {}).address || '').toLowerCase()).filter((x) => MAIL.test(x)))];

// Question de janvier : une fois par an.
/** @param {string} auj */
export function questionJanvier(auj) {
  if (String(auj).slice(5, 7) !== '01') return null;
  const an = String(auj).slice(0, 4);
  return { cle: `veille:janvier:${an}`, texte: `Nouvelle année ${an} : un nouveau papier à suivre (nouveau contrat, bail, prêt, assurance, abonnement, compte) ?` };
}

// Question pour le guichet (clé unique : jamais posée deux fois).
/** @param {{ cle: string, texte: string }} v */
export const questionVeille = (v) => ({
  cle: v.cle, texte: v.texte, action: { type: 'info' },
  contexte: { titre: 'Nouveau papier à suivre ?', sous: v.texte, source: 'veille' }
});

// ---------- Étapes complètes (appelées par api/_tri.js et api/_garde.js ; tout ce qui touche le réseau est passé en paramètre) ----------

// Adresses de l'historique (expéditeurs des 1 000 derniers mails, destinataires des 500 derniers envois) : lues une seule fois.
// lire(chemin) : lecture Graph (gget du tri).
/** @param {(chemin: string) => Promise<any>} lire @returns {Promise<string[]>} */
export async function historiqueAdresses(lire) {
  // 06/12 (2e relecture) : une lecture ratée lève une erreur (≠ « historique lu ») : réessayée au passage suivant
  const [recus, envoyes] = await Promise.all([
    lire('/me/messages?$select=from&$top=1000'),
    lire('/me/mailFolders/sentitems/messages?$select=toRecipients,ccRecipients&$top=500')
  ]);
  const l = ((recus && recus.value) || []).map((m) => (((m || {}).from || {}).emailAddress || {}).address || '');
  for (const m of (envoyes && envoyes.value) || []) for (const x of [...(m.toRecipients || []), ...(m.ccRecipients || [])]) l.push((x.emailAddress || {}).address || '');
  return [...new Set(l.map((x) => String(x).toLowerCase()).filter((x) => MAIL.test(x)))];
}

// Veille des expéditeurs (étape « veille expéditeurs » du tri, COL8). Mémoire des adresses connues dans qg_etat « veille-expediteurs ».
// 06/12 (relecture) : pubs, newsletters et mails de connexion ignorés (ignorer) ; connus = toute la config (adresses écrites dedans)
// + historique (expéditeurs et destinataires des mails passés, lus une fois) + mémoire ; plafond de 3 questions PAR JOUR
// (qg_etat « veille-quota ») ; 1er passage : mémoire remplie sans aucune question.
// 06/12 (2e relecture) : l'adresse d'un mail ignoré (pub) n'entre jamais dans les connus ; en-têtes (désabonnement, envoi en masse)
// lus (entetes) pour un mail frais qui serait demandé, avant de poser la question ; historique raté = réessayé ; mails mis de côté
// quand l'étape a été sautée (memoriserVeille) repris ici.
/** @param {any[]} inbox
 *  @param {{ etatLire: (k: string) => Promise<any>, etatEcrire: (k: string, v: any) => Promise<any>, poser: (q: any) => Promise<any>,
 *    ignorer?: (m: any) => boolean, historique?: () => Promise<string[]>, entetes?: ((m: any) => Promise<any>) | null, config?: any, auj: string, max?: number, maxEntetes?: number }} o */
export async function veilleMails(inbox, { etatLire, etatEcrire, poser, ignorer = () => false, historique = async () => [], entetes = null, config = {}, auj, max = MAX_QUESTIONS, maxEntetes = 10 }) {
  const m = (await etatLire('veille-expediteurs')) || {};
  const connus = Array.isArray(m.adresses) ? m.adresses : null;
  const attente = Array.isArray(m.attente) ? m.attente : [];
  const mails = [...(inbox || []), ...attente].filter(Boolean);
  let hist = [], histLu = !!m.historiqueLu;
  if (!histLu) { try { hist = (await historique()).map((x) => String(x).toLowerCase()); histLu = true; } catch (e) { console.warn('historique des mails', e.message); } }
  const base = new Set([...(connus || []), ...hist, ...adressesDans(config)]);
  const gardes = mails.filter((x) => !ignorer(x));
  const candidats = connus ? nouveauxExpediteurs(gardes, { connus: base }) : [];
  const q = candidats.length ? (await etatLire('veille-quota')) || {} : {};
  const reste = candidats.length ? resteQuota(q, auj, max) : 0;
  const poses = [], ignores = new Set(), enAttente = new Set();
  let lus = 0;
  for (const c of candidats) {
    if (poses.length >= reste) { enAttente.add(c.adresse); continue; }
    if (entetes && !Array.isArray(c.mail.internetMessageHeaders)) {
      if (lus >= maxEntetes) { enAttente.add(c.adresse); continue; }
      lus++;
      const h = await entetes(c.mail).catch(() => null);
      if (!Array.isArray(h)) { enAttente.add(c.adresse); continue; } // en-têtes illisibles : demandé un autre jour
      c.mail.internetMessageHeaders = h;
    }
    if (ignorer(c.mail)) { ignores.add(c.adresse); continue; } // envoi en masse : une pub, jamais « connue »
    try { await poser(questionVeille(c)); poses.push(c); } catch (e) { console.warn('question veille', e.message); enAttente.add(c.adresse); }
  }
  if (poses.length) await etatEcrire('veille-quota', { jour: auj, n: (q.jour === auj ? Number(q.n) || 0 : 0) + poses.length });
  // pas encore demandé (plafond du jour, en-têtes pas lus, question ratée) : pas noté, il sera demandé un autre jour
  // D171 (relecture) : un expéditeur écarté parce que son mail ne ressemble pas à un papier de compta (« Scan », « Ci-joint ») n'est
  // pas noté connu : son prochain mail qui ressemble à une facture posera la question. Un CV (horsCompta) est noté connu.
  const hors = DEMANDES.veille.horsCompta, adrDe = (x) => String((((x || {}).from || {}).emailAddress || {}).address || '').toLowerCase();
  const nonCompta = new Set(gardes.filter((x) => x && x.hasAttachments && !ressembleCompta(x) && !(hors && hors.test(`${x.subject || ''} ${x.bodyPreview || ''}`))).map(adrDe));
  const nouvelles = adressesDe(gardes).filter((a) => !enAttente.has(a) && !ignores.has(a) && !nonCompta.has(a));
  const toutes = [...new Set([...(connus || []), ...hist, ...nouvelles])];
  if (!connus || histLu !== !!m.historiqueLu || attente.length || toutes.length !== connus.length) await etatEcrire('veille-expediteurs', { adresses: toutes.slice(-20000), historiqueLu: histLu, attente: [] });
  return { premier: !connus, questions: poses.length, enAttente: enAttente.size };
}

// Étape sautée faute de temps : les mails avec pièce jointe sont gardés pour le passage suivant (au plus 200).
/** @param {any[]} inbox @param {{ etatLire: (k: string) => Promise<any>, etatEcrire: (k: string, v: any) => Promise<any> }} o */
export async function memoriserVeille(inbox, { etatLire, etatEcrire }) {
  const { _maj, ...garde } = (await etatLire('veille-expediteurs')) || {};
  const court = (inbox || []).filter((x) => x && x.hasAttachments).map((x) => ({ id: x.id, from: x.from, hasAttachments: true, subject: String(x.subject || '').slice(0, 120), bodyPreview: String(x.bodyPreview || '').slice(0, 200), receivedDateTime: x.receivedDateTime }));
  const parId = new Map([...(Array.isArray(garde.attente) ? garde.attente : []), ...court].map((x) => [x.id, x]));
  await etatEcrire('veille-expediteurs', { ...garde, attente: [...parId.values()].slice(-200) });
  return parId.size;
}

// Veille de la banque (COL8) : une seule fois par nuit (qg_etat « veille-banque », le = jour), fournisseurs déjà vus ou déjà
// demandés retirés AVANT le plafond, plafond du jour partagé avec les mails ; 1er passage : mémoire remplie sans question.
/** @param {any[]} etats @param {string} quand
 *  @param {{ etatLire: (k: string) => Promise<any>, etatEcrire: (k: string, v: any) => Promise<any>, poser: (q: any) => Promise<any>, connus?: any[], max?: number, avant?: (etape: string) => void }} o */
// 07/12 (4e relecture) : avant(étape) juste avant chaque écriture d'état ; « temps dépassé » remonte (jamais un simple avertissement)
export async function veilleBanque(etats, quand, { etatLire, etatEcrire, poser, connus = [], max = MAX_QUESTIONS, avant = (/** @type {string} */ _e) => {} }) {
  const m = (await etatLire('veille-banque')) || {};
  if (m.le === quand) return { deja: true, questions: 0 };
  const ops = (etats || []).flatMap((d) => ((d && d.banque && d.banque.aJustifier) || []));
  const vus = Array.isArray(m.fournisseurs) ? m.fournisseurs : null;
  if (!vus) {
    avant('veille de la banque');
    await etatEcrire('veille-banque', { le: quand, fournisseurs: nouveauxFournisseurs(ops, { connus }).map((x) => x.fournisseur) });
    return { premier: true, questions: 0 };
  }
  const nv = nouveauxFournisseurs(ops, { connus, deja: vus });
  const q = nv.length ? (await etatLire('veille-quota')) || {} : {};
  const poses = [];
  for (const x of nv.slice(0, nv.length ? resteQuota(q, quand, max) : 0)) { try { await poser(questionVeille(x)); poses.push(x.fournisseur); } catch (e) { relancerTemps(e); console.warn('question veille', e.message); } }
  avant('veille de la banque'); // quota et mémoire de la veille
  if (poses.length) await etatEcrire('veille-quota', { jour: quand, n: (q.jour === quand ? Number(q.n) || 0 : 0) + poses.length });
  await etatEcrire('veille-banque', { le: quand, fournisseurs: [...vus, ...poses].slice(-20000) });
  return { questions: poses.length, enAttente: nv.length - poses.length };
}

// Brouillons de demande du passage (pur) : papiers en retard + 2072 ; la 2072 d'une SCI dont le bilan du même exercice est déjà
// demandé est ajoutée à CE brouillon (un seul mail, pas deux).
// faits : clés déjà préparées ; une 2072 déjà demandée (brouillon d'avril) n'est jamais remise dans le brouillon du bilan.
/** @param {any[]} etats @param {string} quand @param {boolean} anneePassee @param {any} [cfg] @param {Record<string, string | null>} [regimes] @param {Record<string, any>} [faits] */
export function brouillonsDuPassage(etats, quand, anneePassee, cfg = DEMANDES, regimes = {}, faits = {}) {
  const papiers = papiersEnRetard(etats, quand, cfg);
  const s = anneePassee ? suivi2072(etats, quand, cfg, { regimes }) : { ...etat2072(etats, quand, cfg, regimes), brouillons: [], alerte: null };
  const b2072 = [];
  for (const b of s.brouillons) {
    if (faits[b.cle]) { b2072.push(b); continue; } // déjà demandée : creerBrouillons ne la refait pas, le bilan reste seul
    const p = papiers.find((x) => x.commun === `${b.groupe}|bilan|${s.an}`);
    if (!p) { b2072.push(b); continue; }
    p.avec2072 = s.an;
    const sci = s.manquantes.find((x) => x.groupe === b.groupe);
    if (sci) sci.cleBilan = p.cle;
  }
  const brouillons = [...papiers.map((p) => ({ cle: p.cle, ...brouillonDemande(p) })), ...b2072.map(({ cle, a, objet, corps }) => ({ cle, a, objet, corps }))];
  return { brouillons, s2072: s };
}

// COL6, COL8, COL11 en une fois (appelé par papiers() dans api/_garde.js, chaque nuit).
/** @param {any[]} etats @param {string} quand @param {boolean} anneePassee
 *  @param {{ etatLire: (k: string) => Promise<any>, etatEcrire: (k: string, v: any) => Promise<any>, jeton: () => Promise<string | null>,
 *    f?: typeof fetch, poser?: ((q: any) => Promise<any>) | null, tache?: (t: any) => Promise<any>, connusBanque?: any[], cfg?: any, max?: number, avant?: (etape: string) => void }} o */
// 07/12 (3e relecture) : avant(étape) contrôle l'heure de fin de papiers() juste avant chaque écriture (chaque brouillon,
// chaque question, la tâche 2072) ; trop tard = erreur dite, rien de plus n'est écrit (api/_garde.js avantEcriture)
export async function demandesSeules(etats, quand, anneePassee, { etatLire, etatEcrire, jeton, f = fetch, poser: poserBrut = null, tache: tacheBrute = async () => {}, connusBanque = [], cfg = DEMANDES, max = MAX_BROUILLONS, avant = (/** @type {string} */ _e) => {} }) {
  const poser = poserBrut && (async (/** @type {any} */ q) => { avant('question des papiers'); return poserBrut(q); });
  const tache = async (/** @type {any} */ t) => { avant('tâche des papiers'); return tacheBrute(t); };
  const bilan = /** @type {any} */ ({ brouillons: 0, reste: 0, erreurs: [], questions: 0 });
  const regimes = /** @type {Record<string, string | null>} */ ({}), illisibles = /** @type {Record<string, string>} */ ({});
  for (const s of cfg.sci2072 || []) {
    if (s.regime || s.suivi === false) continue;
    const r = (await etatLire(`regime-sci:${s.groupe}`).catch(() => ({}))) || {};
    regimes[s.groupe] = regimeValide(r.regime);
    if (r.regime && !regimes[s.groupe]) illisibles[s.groupe] = String(r.le || 'x'); // réponse ni IR ni IS : question reposée
  }
  const { _maj, ...deja } = (await etatLire('brouillons-papiers')) || {};
  const { brouillons, s2072 } = brouillonsDuPassage(etats, quand, anneePassee, cfg, regimes, deja);
  if (brouillons.some((b) => !brouillonFait(deja, b.cle))) {
    const at = await jeton().catch(() => null);
    if (!at) bilan.erreurs.push('connexion Outlook indisponible : brouillons non préparés');
    else {
      // chaque clé écrite tout de suite (en cours, puis faite) : une coupure ne refait jamais un brouillon déjà créé.
      // 06/12 (2e relecture) : écriture par fusion (relue juste avant) : un autre passage ne perd jamais ses clés
      const noter = async (cle, v) => {
        if (v && v.etat === 'en_cours') avant('brouillon de demande'); // juste avant de commencer un brouillon (jamais après sa création)
        const { _maj: _m, ...cur } = (await etatLire('brouillons-papiers')) || {};
        if (v) cur[cle] = v; else delete cur[cle];
        await etatEcrire('brouillons-papiers', cur);
      };
      const r = await creerBrouillons(at, brouillons, { deja, f, max, noter });
      bilan.brouillons = r.crees.length; bilan.reste = r.reste; bilan.erreurs.push(...r.erreurs);
    }
  }
  // 07/12 (4e relecture) : tâche 2072 ratée = dite dans bilan.erreurs (le reste du passage continue) ; « temps dépassé » remonte
  if (s2072.alerte) { try { await tache(alerte2072(s2072, deja)); } catch (e) { relancerTemps(e); bilan.erreurs.push('tâche 2072 : ' + /** @type {any} */ (e).message); } }
  if (poser) {
    const qs = [...(s2072.regimeInconnu || []).map((x) => questionRegime(x, illisibles[x.groupe] || null)), ...(questionJanvier(quand) ? [questionVeille(/** @type {any} */ (questionJanvier(quand)))] : [])];
    for (const q of qs) { try { await poser(q); bilan.questions++; } catch (e) { bilan.erreurs.push('question : ' + e.message); } }
    if (!anneePassee) {
      // 06/12 (COL20) : débit qui revient 2 mois de suite sans case de collecte → « nouveau papier à suivre ? » (clé et quota de la veille)
      const rec = await import('./_case_generique.js').then((m) => m.poserRecurrents(etats, { poser, etatLire, etatEcrire, quand })).catch((e) => ({ questions: 0, erreurs: [e.message] }));
      bilan.questions += rec.questions || 0; bilan.erreurs.push(...(rec.erreurs || []).map((x) => 'débits récurrents : ' + x));
      const v = await veilleBanque(etats, quand, { etatLire, etatEcrire, poser, connus: connusBanque, avant }).catch((e) => { bilan.erreurs.push('veille banque : ' + e.message); return { questions: 0 }; });
      bilan.questions += v.questions || 0; bilan.veille = v;
    }
  }
  return bilan;
}

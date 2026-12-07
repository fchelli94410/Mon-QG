// Chiffres connus du pointage (sortis de api/_gestion.js le 07/12/2026, plafond de taille) : valeur connue d'une case
// (config/perso.json et chiffres notés par noter_chiffre → qg_etat « chiffres_connus »), écriture d'un chiffre noté et avis
// d'impôt à (re)lire. Règles V1 (api/_verite.js) : rien n'est vert sans preuve (pièce à vrai texte, relue, montant trouvé).
// Fonctions pures, ré-exportées par api/_gestion.js.
import { PERSO } from './_config.js';
import { noteProuvee, noteAFaireVoir, chiffresDePerso, traiteParNote, memeChiffre, montantsDuTexte, centimes, LIBELLES_AVIS } from './_verite.js';
import { A_MOI } from './_liens.js';

// doc.connu : « 1GB » (mot cherché dans les revenus de l'année) ou { cle: "avis.avance", mot, libelle, decalage }
//   (decalage -1 : l'avance de janvier AAAA figure sur l'avis des revenus AAAA-1). Cherché dans config/perso.json,
//   puis dans les chiffres notés par Claude en lisant une déclaration ou un avis (outil noter_chiffre → annee.notes).
// 04/12 (audit) : connu en liste (["1GB", "6DE"]) = TOUTES les infos doivent être connues ;
// avec une clé (avis.avance), seule la clé compte (plus de repli sur le mot : « Avance sur commission » n'est pas l'avance)
// 06/12 (V1, relectures) : prouve est faux par défaut, sur TOUS les chemins (config/perso.json compris).
//  - Un chiffre noté est prouvé seulement s'il est relu ET rattaché à une pièce à vrai texte (empreinte gardée par le serveur) où
//    figure ce montant (noter_chiffre le contrôle). Note libre, ancienne note, scan sans texte : jamais prouvé.
//  - Un chiffre de perso.json est vert seulement si une note prouvée du même montant existe ; une note prouvée d'un autre
//    montant le contredit : la valeur prouvée est montrée et la case passe « à revérifier » (rouge), avec les deux valeurs.
//  - Scan sans texte : note gardée « à faire voir à Franck » (décision proposée), plus relancée à la relecture.
const avecTexte = (v) => ({ ...v, prouve: v.prouve === true, texte: `${v.libelle} : ${v.montant} €` });
const fr = (m) => `${m} €`;
const motifDeux = (n) => `${(n.conflit.autres || []).length ? `${2 + n.conflit.autres.length} pièces prouvées disent` : 'deux pièces prouvées disent'} ${[n, n.conflit, ...(n.conflit.autres || [])].map((x) => `${fr(x.montant)} (${x.source})`).join(' et ')} : décision écrite de Franck attendue`;
export function valeurConnue(doc, an, perso = PERSO) {
  const k = doc && doc.connu;
  if (!k) return null;
  if (Array.isArray(k)) {
    const vs = k.map((x) => valeurConnue({ connu: x }, an, perso));
    if (!vs.length || vs.some((v) => !v)) return null;
    const conflits = vs.filter((v) => v.conflit);
    return { ...vs[0], texte: vs.map((v) => v.texte).join(' ; '), valeurs: vs, prouve: vs.every((v) => v.prouve), ...(conflits.length ? { conflit: { motif: conflits.map((v) => v.conflit.motif).join(' ; ') } } : {}) };
  }
  const spec = typeof k === 'string' ? { mot: k } : k;
  const a = (perso || {})[`annee${an + (Number(spec.decalage) || 0)}`] || {};
  const src = (a.sources || [])[0] || 'config/perso.json';
  const re = !spec.cle && spec.mot ? new RegExp(spec.mot, 'i') : null;
  const notesDe = (Array.isArray(a.notes) ? a.notes : []).filter((x) => x && Number.isFinite(x.montant) && ((spec.cle && x.cle === spec.cle) || (re && re.test(String(x.libelle || '')))));
  // valeur de perso.json : prouvée par une note du même montant, contredite par une note prouvée d'un autre montant
  // 3e relecture : montants comparés sans le signe ; deux pièces prouvées en désaccord = conflit (point 3) ; scan sans texte =
  // « illisible, à faire voir à Franck » (point 8)
  const dePerso = (libelle, montant, cleP) => {
    const prouvees = (Array.isArray(a.notes) ? a.notes : []).filter((x) => x && Number.isFinite(x.montant) && memeChiffre(x, { cle: cleP, libelle }) && noteProuvee(x));
    const deux = prouvees.find((x) => x.conflit && x.conflit.prouve);
    if (deux) return avecTexte({ libelle, montant: deux.montant, source: deux.source, prouve: false, conflit: { motif: motifDeux(deux) } });
    if (prouvees.some((x) => Math.abs(x.montant) === Math.abs(montant))) return avecTexte({ libelle, montant, source: src, prouve: true });
    const contraire = prouvees[0];
    if (contraire) return avecTexte({ libelle, montant: contraire.montant, source: contraire.source, prouve: false, conflit: { perso: montant, piece: contraire.montant, motif: `perso.json dit ${fr(montant)}, la pièce dit ${fr(contraire.montant)} (${contraire.source})` } });
    const voir = (Array.isArray(a.notes) ? a.notes : []).find((x) => x && memeChiffre(x, { cle: cleP, libelle }) && noteAFaireVoir(x));
    return avecTexte({ libelle, montant, source: src, prouve: false, ...(voir ? { aFaireVoir: true, ...(voir.hors_libelle ? { horsLibelle: true } : {}) } : {}) });
  };
  if (spec.cle) {
    const v = String(spec.cle).split('.').reduce((o, x) => (o && typeof o === 'object' ? o[x] : undefined), a);
    if (Number.isFinite(v)) return dePerso(spec.libelle || spec.cle, v, spec.cle);
  }
  const l = re && (Array.isArray(a.revenus) ? a.revenus : []).find((x) => x && re.test(String(x.libelle || '')) && Number.isFinite(x.montant));
  if (l) return dePerso(l.libelle, l.montant);
  const n = notesDe[0];
  if (!n) return null;
  // note prouvée qu'une lecture non prouvée a contredite (noterChiffreDans) : valeur prouvée montrée, à revérifier
  const conflit = noteProuvee(n) && n.conflit ? { motif: n.conflit.prouve ? motifDeux(n) : `valeur prouvée ${fr(n.montant)} (${n.source}), nouvelle lecture ${fr(n.conflit.montant)} sans preuve` } : null;
  return avecTexte({ libelle: n.libelle, montant: n.montant, source: n.source || 'noté par Claude', prouve: noteProuvee(n) && !conflit, ...(conflit ? { conflit } : {}), ...(noteAFaireVoir(n) ? { aFaireVoir: true, ...(n.hors_libelle ? { horsLibelle: true } : {}) } : {}) });
}
// Chiffres notés par Claude (qg_etat « chiffres_connus » : { annee2025: [{ cle, libelle, montant, source, date }] }) ajoutés à perso.json
// 05/12 (audit 9) : notes non lues (Supabase en panne) → erreur gardée dans _notesNonLues : rien n'est « à demander » à tort
export function avecNotes(perso, notes, erreur = null) {
  const sortie = { ...(perso || {}), ...(erreur ? { _notesNonLues: erreur } : {}) };
  for (const [k, l] of Object.entries(notes || {})) if (/^annee20\d\d$/.test(k) && Array.isArray(l)) sortie[k] = { ...(sortie[k] || {}), notes: l };
  return sortie;
}
// Ajoute ou remplace un chiffre (même clé, sinon même libellé) ; renvoie la nouvelle valeur à enregistrer.
// 06/12 (V1, relectures) : une écriture non prouvée ne remplace JAMAIS une valeur prouvée : même montant → la preuve (relecture,
// date) est gardée ; autre montant → la valeur prouvée est gardée et le conflit noté (à revérifier).
// 3e relecture : deux valeurs prouvées différentes = conflit (rouge), jamais un écrasement ; ni une relecture ni une 3e valeur
// prouvée (gardée dans conflit.autres, 4e relecture) ne l'effacent. 4e relecture : seule une décision écrite de Franck
// (decision = { source, reference }), qui choisit l'une des valeurs prouvées, lève le conflit ; la valeur choisie garde sa preuve.
// 6e relecture : une nouvelle décision valide remplace l'ancienne (historique_decisions garde les deux) ; une nouvelle preuve
// d'un montant ni gardé ni écarté (avis rectificatif) rouvre un conflit visible, jamais un ok silencieux.
/** @param {any} notes @param {any} entree @param {string} date */
export function noterChiffreDans(notes, { an, cle, libelle, montant, source, relu, preuve, methode, a_faire_voir, hors_libelle, decision }, date) {
  const k = `annee${an}`;
  const meme = (x) => (cle ? x.cle === cle : String(x.libelle).toLowerCase() === String(libelle).toLowerCase());
  const tous = Array.isArray((notes || {})[k]) ? notes[k] : [];
  const nouvelle = { ...(cle ? { cle } : {}), libelle, montant, source: source || 'noté par Claude', date, relu: relu === true, ...(preuve ? { preuve } : {}), ...(methode ? { methode } : {}), ...(a_faire_voir ? { a_faire_voir: true } : {}), ...(hors_libelle ? { hors_libelle: true } : {}) };
  const avant = tous.find((x) => x && meme(x) && noteProuvee(x));
  const l = tous.filter((x) => !meme(x));
  const deux = avant && avant.conflit && avant.conflit.prouve ? avant.conflit : null;
  const egal = (x) => Math.abs(x) === Math.abs(montant);
  const garde = avant ? { decision: avant.decision, historique_decisions: avant.historique_decisions } : {};
  const sansVide = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  const choix = decision && String(decision.source || '').trim() && avant && valeursAuChoix(avant).some(egal) ? valeurChoisie(avant, montant) : null;
  if (choix) {
    const ecartees = valeursPrises(avant).filter((x) => !egal(x.montant)).filter((x, i, t) => t.findIndex((y) => Math.abs(y.montant) === Math.abs(x.montant)) === i);
    const histo = avant.decision ? [...(avant.historique_decisions || []), avant.decision].slice(-10) : null;
    l.push({ ...choix, ...(cle ? { cle } : {}), libelle, decision: { par: 'Franck', source: String(decision.source).trim().slice(0, 200), ...(decision.reference ? { reference: decision.reference } : {}), date, ecarte: ecartees.map((x) => x.montant), ecartees }, ...(histo ? { historique_decisions: histo } : {}) });
  } else if (avant && avant.decision && !deux && (avant.decision.ecarte || []).some(egal)) {
    l.push(avant); // 5e relecture : montant déjà écarté par une décision écrite de Franck : la note reste, aucun conflit relancé
  } else if (avant && !noteProuvee(nouvelle)) {
    const { conflit: _c, ...reste } = avant;
    l.push(egal(avant.montant) ? { ...reste, libelle, ...(cle ? { cle } : {}), ...(deux ? { conflit: deux } : {}) } : { ...avant, conflit: deux || { montant, source: nouvelle.source, date } });
  } else if (avant && !egal(avant.montant)) {
    const autre = { montant, source: nouvelle.source, date, prouve: true, preuve, methode, relu: nouvelle.relu };
    const conflit = !deux ? autre : valeursEnConflit(avant).some(egal) ? deux : { ...deux, autres: [...(deux.autres || []), autre] };
    l.push({ ...avant, conflit });
  } else l.push({ ...nouvelle, ...(deux ? { conflit: deux } : {}), ...sansVide(garde) }); // 05/12 (A09) ; 06/12 (V1) preuve, méthode
  const { _maj, ...reste } = notes || {};
  return { ...reste, [k]: l };
}
/** Montants d'une note en conflit : la valeur gardée, l'autre valeur prouvée, et les suivantes. @param {any} n */
export const valeursEnConflit = (n) => (n ? [n.montant, ...(n.conflit ? [n.conflit.montant, ...(n.conflit.autres || []).map((x) => x.montant)] : [])] : []);
/** Valeurs prouvées connues d'une note (gardée, en conflit, écartées par une décision), chacune avec sa preuve. @param {any} n */
function valeursPrises(n) {
  const { conflit: _c, decision: _d, historique_decisions: _h, ...ici } = n;
  return [ici, ...(n.conflit ? [n.conflit, ...(n.conflit.autres || [])] : []), ...((n.decision && n.decision.ecartees) || [])].filter((x) => x && Number.isFinite(x.montant));
}
/** Montants entre lesquels Franck peut choisir : ceux d'un conflit, ou ceux d'une décision déjà prise (pour la remplacer). @param {any} n */
export const valeursAuChoix = (n) => (n && n.conflit && n.conflit.prouve ? valeursEnConflit(n) : n && n.decision ? [n.montant, ...(n.decision.ecarte || [])] : []).concat(n && n.conflit && n.conflit.prouve && n.decision ? n.decision.ecarte || [] : []);
/** Note rebâtie pour la valeur choisie par Franck (avec sa propre preuve), ou null. @param {any} n */
function valeurChoisie(n, montant) {
  const x = valeursPrises(n).find((c) => Math.abs(c.montant) === Math.abs(montant));
  if (!x) return null;
  if (x.montant === n.montant && x.preuve === n.preuve) { const { conflit: _c, decision: _d, historique_decisions: _h, ...ici } = n; return ici; }
  return { montant: x.montant, source: x.source, date: x.date, relu: x.relu !== false, ...(x.preuve ? { preuve: x.preuve } : {}), ...(x.methode ? { methode: x.methode } : {}) };
}
// 04/12 (avance de janvier 2025 loupée : l'avis 2025 était rangé depuis octobre, jamais lu) : tout avis d'impôt ou toute
// déclaration de revenus rangé dans « 31 - Impôts » dont l'année n'a aucun chiffre connu devient « à lire par Claude »,
// au lieu d'un oubli silencieux.
// 06/12 (V1, relectures) : l'avis est relancé tant qu'un chiffre de son année (perso.json compris) n'est ni prouvé ni décidé
// « à faire voir à Franck » (scan sans texte).
const DOC_IMPOT = /avis.{0,4}imp[ôo]t|avis de situation d[ée]clarative|d[ée]claration (de |des )?revenus/i;
export function impotsNonLus(fichiers, perso = PERSO) {
  const vus = new Set();
  const anDe = (f) => (/revenus\D{0,12}(20\d\d)/i.exec(String(f.nom)) || [])[1];
  const etatAn = (an) => {
    const a = (perso || {})[`annee${an}`] || {};
    const notes = Array.isArray(a.notes) ? a.notes : [];
    const chiffres = [...chiffresDePerso(a), ...notes.filter((n) => n && Number.isFinite(n.montant))];
    if (!chiffres.length) return 'jamais lu';
    return chiffres.every((c) => traiteParNote(notes, c)) ? null : 'chiffres non vérifiés : à relire avec l’empreinte de la pièce';
  };
  return (fichiers || []).filter((f) => {
    if (!f || !/31 - Imp[ôo]ts/i.test(String(f.dossier || '')) || !DOC_IMPOT.test(String(f.nom || '')) || /locataire|copie|doublon/i.test(`${f.nom} ${f.dossier}`)) return false;
    if (!anDe(f) || !etatAn(anDe(f)) || vus.has(f.nom)) return false;
    vus.add(f.nom);
    return true;
  }).map((f) => ({ nom: f.nom, dossier: f.dossier, lien: f.lien, an: Number(anDe(f)), raison: etatAn(anDe(f)) }));
}
// 6e relecture : la référence d'une décision de Franck doit EXISTER : journal:<id> se relit dans le journal Mon QG (Notion),
// mail:<id> se relit par Graph quand le jeton est là ; sinon « référence non vérifiable ». Aucune référence de pure forme.
// 7e relecture : le texte relu doit contenir le montant choisi ET la clé ou le libellé de la case ; une entrée du journal
// n'est acceptée que si une personne l'a écrite et modifiée en dernier dans Notion (tout ce qu'écrit Mon QG, noter_journal
// compris, passe par l'intégration : refusé) ; un mail seulement s'il vient d'une adresse de Franck et n'est pas un brouillon.
const plat = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Le texte relu parle-t-il de cette case et de ce montant ? @param {any} texte @param {{ montant?: any, cle?: any, libelle?: any }} att */
export function texteDeDecision(texte, att = {}) {
  if (att.montant == null) return null;
  if (!montantsDuTexte(texte).includes(centimes(att.montant))) return `le texte relu ne contient pas le montant ${att.montant} €`;
  const t = ` ${plat(texte)} `, lib = String(att.libelle || '').replace(/\([^)]*\)/g, ' ');
  const noms = [att.cle, ...((/** @type {any} */ (LIBELLES_AVIS))[att.cle] || []), lib, ...(String(att.libelle || '').match(/\b\d\s?[A-Z]{2}\b/g) || [])].map(plat).filter((x) => x.length >= 3);
  return noms.some((n) => t.includes(` ${n} `)) ? null : `le texte relu ne nomme pas la case (${noms[0] || att.cle || att.libelle})`;
}
/**
 * @param {any} ref @param {{ lireJournal?: (id: string) => Promise<any>, lireMail?: ((id: string) => Promise<any>) | null }} [outils]
 * @param {{ montant?: any, cle?: any, libelle?: any }} [attendu] case et montant choisis
 * @returns {Promise<{ ok?: boolean, type?: string, id?: string, titre?: string, erreur?: string }>}
 */
export async function verifierReference(ref, outils = {}, attendu = {}) {
  const r = String(ref ?? '').trim(), non = (x) => ({ erreur: `référence non vérifiable : ${x}` });
  const j = /^journal\s*:\s*([0-9a-f-]{32,36})$/i.exec(r), m = /^mail\s*:\s*([A-Za-z0-9+/=_-]{8,})$/.exec(r);
  if (!j && !m) return non('donne mail:<identifiant du mail> ou journal:<identifiant de l’entrée du journal Mon QG>, que Mon QG relit');
  try {
    let e, type, id;
    if (j) {
      type = 'journal'; id = j[1];
      e = await (outils.lireJournal || lireJournalNotion)(id);
      if (!e) return non(`entrée du journal ${id} introuvable`);
      if (e.ecritParFranck !== true) return non('cette entrée du journal n’a pas été écrite par Franck (Claude, robot ou noter_journal)');
    } else {
      type = 'mail'; id = String(m && m[1]);
      const lire = outils.lireMail !== undefined ? outils.lireMail : await lecteurMailGraph();
      if (!lire) return non('pas de jeton Outlook pour relire le mail');
      e = await lire(id);
      if (!e) return non(`mail ${id.slice(0, 20)}… introuvable`);
      if (e.brouillon || !A_MOI.test(String(e.de || '').trim())) return non('ce mail ne vient pas de Franck (son adresse), ou c’est un brouillon');
    }
    const pb = texteDeDecision(`${e.titre || e.objet || ''}\n${e.texte || ''}`, attendu);
    if (pb) return non(pb);
    return { ok: true, type, id, titre: String(e.titre || e.objet || '').slice(0, 120) };
  } catch (x) { return non(String((x && /** @type {any} */ (x).message) || x).slice(0, 120)); }
}
/** Entrée du journal Mon QG (page Notion de la base du journal), ou null. @param {string} id */
async function lireJournalNotion(id) {
  const { notion } = await import('./_lib.js');
  const { journalDs } = await import('./_outils_aides.js');
  let p;
  try { p = await notion(`pages/${id}`); } catch (e) { if (/404|object_not_found|validation/i.test(String((e && /** @type {any} */ (e).message) || ''))) return null; throw e; }
  if (!p || p.archived || p.in_trash) return null;
  const sans = (x) => String(x || '').replace(/-/g, ''), par = p.parent || {}, ds = sans(journalDs());
  if (sans(par.data_source_id) !== ds && sans(par.database_id) !== ds) return null;
  const props = Object.values(p.properties || {});
  const txt = (x) => (x.title || x.rich_text || []).map((y) => y.plain_text).join('');
  const t = props.find((x) => x && x.type === 'title');
  const personne = (u) => !!u && u.type === 'person';
  return { titre: t ? txt(t) : '', texte: props.filter((x) => x && (x.type === 'title' || x.type === 'rich_text')).map(txt).join('\n'), ecritParFranck: personne(p.created_by) && personne(p.last_edited_by) };
}
/** Lecteur de mail par Graph (boîte de Franck), ou null sans jeton. */
async function lecteurMailGraph() {
  const { jetonServeur } = await import('./_tri_boite.js');
  const at = await jetonServeur().catch(() => null);
  if (!at) return null;
  return async (/** @type {string} */ id) => {
    const r = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(id)}?$select=id,subject,from,isDraft,body,receivedDateTime`, { headers: { Authorization: `Bearer ${at}`, Prefer: 'outlook.body-content-type="text"' }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404 || r.status === 400) return null;
    if (!r.ok) throw new Error(`Graph ${r.status}`);
    const x = await r.json();
    return { objet: x.subject, le: x.receivedDateTime, de: x.from && x.from.emailAddress && x.from.emailAddress.address, brouillon: x.isDraft === true, texte: String((x.body && x.body.content) || '').slice(0, 20000) };
  };
}

// Fermeture automatique des attentes (04/12/2026, demande de Franck : « quand une information règle une attente,
// une tâche ou une question en cours, elle se ferme toute seule ; une question seulement en cas de vrai doute »).
// Cas qui a échoué : attente Fideliance « FEC 2025, accusé de dépôt liasse LMNP corrigée, contrat Pennylane FCI,
// réponses impôts perso » restée ouverte 9 jours alors que tout était arrivé, dans d'autres fils de mails.
// Règles (docs/REGLES.md F1-F6) :
//   F1 une attente = des éléments (« A, B et C » dans son titre), chacun cochable ;
//   F2 une preuve coche un élément sans tenir compte du fil : fichier rangé, mail ou pièce jointe de la même société,
//      daté d'après l'envoi (jamais un vieux document) ;
//   F3 ce que Franck doit faire lui-même (signer, payer) devient une tâche, jamais une attente ;
//   F4 un élément jamais envoyé (mail resté en brouillon) devient une tâche « Envoyer », jamais une attente ;
//   F5 tous les éléments réglés → l'attente se ferme seule, preuves écrites dans ses notes et au journal ;
//   F6 une question seulement si un seul élément reste avec une preuve partielle, et elle dit ce qui a été trouvé.
// La partie « décision » est pure (testée par tests/fermeture-auto.test.js) ; verifierAttentes fait les lectures et écritures.
import { motsForts } from './_dossiers.js';
import { FERMETURE as C } from './_config.js';

const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VIDES = new Set(C.motsVides.map(sansAcc));
const DOC = new Set(C.motsDocument.map(sansAcc));
const GENERIQUES = new Set(C.generiques);
const GROUPE = new Map();
C.synonymes.forEach((g, i) => g.forEach((w) => GROUPE.set(sansAcc(w), 'g' + i)));
const cle = (w) => GROUPE.get(w) || w;
const jour = (q) => String(q || '').slice(0, 10);
const jjmm = (d) => (d && d.length >= 10 ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
const court = (s, n = 70) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const domaine = (a) => String(a || '').toLowerCase().split('@')[1] || '';
export const estMoi = (a) => C.moi.test(String(a || '').trim());

// Mots d'un texte : mots forts (3 lettres et plus) + abréviations connues (AR, PV…).
export function jetons(s) {
  const out = motsForts(s);
  for (const w of sansAcc(s).split(/[^a-z0-9]+/)) if (w && GROUPE.has(w)) out.add(w);
  return out;
}
// Couverture d'un élément par un texte, comptée par idée (deux synonymes = une seule idée).
export function couverture(mots, texte) {
  const idees = [...new Set(mots.map(cle))];
  const vus = new Set([...jetons(texte)].map(cle));
  const trouves = idees.filter((x) => vus.has(x));
  return { trouves: trouves.length, total: idees.length, part: idees.length ? trouves.length / idees.length : 0 };
}

// F1 : « Fideliance : A, B et C » → qui = Fideliance, éléments A, B, C (jamais coupé dans une parenthèse).
export function elementsDe(objet) {
  let s = String(objet || '').replace(/\s+/g, ' ').trim();
  let qui = '';
  const m = s.match(/^([^:()]{2,40}) : (.+)$/);
  if (m) { qui = m[1].trim(); s = m[2]; }
  const morceaux = [];
  let prof = 0, cur = '';
  for (const t of s.split(/(\(|\)|,|;|\s\+\s|\set\s)/)) {
    if (t === '(') prof++;
    if (t === ')') prof = Math.max(0, prof - 1);
    if (prof === 0 && /^(,|;|\s\+\s|\set\s)$/.test(t)) { morceaux.push(cur); cur = ''; } else cur += t;
  }
  morceaux.push(cur);
  const sauf = new Set(jetons(qui));
  const faire = (lib) => {
    const tous = [...jetons(lib)].filter((w) => !VIDES.has(w) && !sauf.has(w));
    const type = tous.some((w) => DOC.has(w)) ? 'document' : 'reponse';
    // un montant n'aide jamais à reconnaître une réponse ; pour un document, seule l'année compte
    const mots = tous.filter((w) => !/^\d+$/.test(w) || (type === 'document' && /^(19|20)\d\d$/.test(w)));
    return { libelle: court(lib.trim(), 90), mots, type };
  };
  const els = morceaux.map((x) => x.trim()).filter(Boolean).map(faire).filter((e) => e.mots.length);
  return { qui, elements: els.length > 1 ? els : [faire(s)].filter((e) => e.mots.length) };
}

// Notes de l'attente : éléments déjà réglés (« ☑ libellé — preuve », « ➜ libellé — tâche … »).
export function reglesDansNotes(notes) {
  const out = new Map();
  for (const l of String(notes || '').split('\n')) {
    const x = l.trim().match(/^(☑|➜)\s*(.+?)\s+—\s+/);
    if (x) out.set(sansAcc(x[2]), x[1] === '☑' ? 'coche' : 'tache');
  }
  return out;
}

// Même société : adresse connue, domaine connu (hors Gmail & co), ou domaine qui porte le nom du contact (« crowe-fideliance.fr »).
export function memeSociete(adresse, ctx) {
  const a = String(adresse || '').toLowerCase();
  const d = domaine(a);
  if (!a || !d || estMoi(a)) return false;
  if ((ctx.adresses || []).includes(a)) return true;
  if (GENERIQUES.has(d)) return false;
  if ((ctx.domaines || []).includes(d)) return true;
  // nom de la société (entre parenthèses dans le contact, sinon le « Qui » du titre) = un morceau entier du nom de domaine
  // (crowe-fideliance.fr) ; un nom de personne ou de ville ne suffit pas (ville-arles.fr n'est pas « SIP Arles (impots.gouv) »)
  const morceaux = (d.split('.').slice(-2, -1)[0] || '').split('-');
  return (ctx.motsSociete || []).some((w) => w.length >= 5 && morceaux.includes(w));
}
// Contexte d'une attente : adresses et noms du contact (contact « Vanessa Soubrier (Fideliance) <v.s@x.fr> » + qui du titre).
export function contexteAttente(r, qui = '') {
  const texte = `${r.contact || ''} ${r.notes || ''}`;
  const adresses = [...new Set((texte.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig) || []).map((x) => x.toLowerCase()).filter((x) => !estMoi(x)))];
  const domaines = [...new Set(adresses.map(domaine).filter((d) => d && !GENERIQUES.has(d)))];
  const motsContact = [...jetons(`${qui} ${String(r.contact || '').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, ' ')}`)].filter((w) => !VIDES.has(w) && !/^\d+$/.test(w));
  const paren = (String(r.contact || '').match(/\(([^)]*)\)/g) || []).join(' ');
  const motsSociete = [...jetons(paren || qui)].filter((w) => !VIDES.has(w) && !/^\d+$/.test(w));
  return { adresses, domaines, motsContact, motsSociete };
}

// Le texte propre d'un mail : sans la partie citée (« De : … », « Le … a écrit »), où sont souvent les mots de la question de Franck.
export const sansCitation = (t) => { const s = String(t || ''); const m = s.match(C.citation); return m ? s.slice(0, m.index) : s; };
const piecesUtiles = (m) => (m.pieces || []).filter((p) => !C.pieceVide.test(String(p).trim()));
const texteMail = (m) => `${m.objet || ''} ${sansCitation(m.texte)}`;
// Simple accusé de réception ou promesse (« je vous l'envoie demain ») : ne règle rien.
const estAccuse = (m) => { const t = sansCitation(m.texte).trim(); return (C.accuse.test(t) && t.length < 300) || C.promesse.test(t); };
// 04/12 (audit LMNP-H8 / chain-H1) : une année citée dans l'élément doit être EXACTEMENT dans la preuve (« liasse 2025 » n'est pas
// réglée par « liasse 2024 », ni l'attestation 2025 par celle de 2026) ; sinon la preuve n'est qu'un doute (question), jamais une fermeture.
const anneesDe = (el) => el.mots.filter((w) => /^(19|20)\d\d$/.test(w));
const memesAnnees = (el, texte) => { const a = anneesDe(el); if (!a.length) return true; const vus = jetons(texte); return a.every((y) => vus.has(y)); };
// Noms propres d'un élément : mots écrits en capitales (FCI, BRED) ou avec une majuscule ailleurs qu'en tête (Urssaf, Chelsy)
export function nomsPropres(el) {
  const mots = String(el.libelle || '').split(/[^A-Za-zÀ-ÿ0-9]+/).filter(Boolean);
  return [...new Set(mots.filter((w, i) => /^[A-Z]{2,}$/.test(w) || (i > 0 && /^[A-ZÀ-Ý][a-zà-ÿ]+/.test(w))).map(sansAcc))].filter((w) => el.mots.includes(w));
}
const nomsPropresPresents = (el, texte) => { const vus = new Set([...jetons(texte)].map(cle)); return nomsPropres(el).every((w) => vus.has(cle(w))); };
const assez = (cv, el) => (el.type === 'document'
  ? cv.trouves === cv.total || (cv.trouves >= C.seuils.motsDocumentMin && cv.part >= C.seuils.partDocument)
  : cv.trouves === cv.total);
// 04/12 (Franck) : la preuve garde le vrai document (fichier ou mail, nom, expéditeur, date) pour que la question le cite
const preuveFichier = (f) => ({ genre: 'fichier', nom: f.nom || '', texte: `fichier « ${court(f.nom, 90)} »`, quand: jour(f.quand), lien: f.lien || null });
const preuveMail = (m) => ({ genre: 'mail', de: m.de_nom || m.de || '', objet: m.objet || '', texte: `mail de ${m.de_nom || m.de} « ${court(m.objet, 70)} »`, quand: jour(m.quand), lien: m.lien || null });

// Un élément : réglé (coche), à faire par Franck (tache), jamais envoyé (a_envoyer), preuve partielle (probable) ou ouvert.
export function evaluerElement(el, { depuis, fichiers = /** @type {any[]} */ ([]), mails = /** @type {any[]} */ ([]), ctx }) {
  const apres = (q) => !depuis || !jour(q) || jour(q) >= depuis;
  const recus = mails.filter((m) => apres(m.quand) && m.de && !estMoi(m.de));
  // F3 : un mail demande à Franck de signer ou payer ce qui était attendu (« votre mandat reste à signer »)
  const nomsForts = el.mots.filter((w) => w.length >= 4 && !DOC.has(w) && !/^\d+$/.test(w));
  for (const m of recus) {
    if (!C.actionFranck.test(`${m.objet || ''} ${m.texte || ''}`)) continue;
    const exp = jetons(`${m.de_nom || ''} ${domaine(m.de).split('.')[0]}`);
    if (nomsForts.some((w) => exp.has(w))) return { etat: 'tache', preuve: preuveMail(m), titre: `À faire : ${el.libelle} (${court(m.objet, 60)})` };
  }
  let partiel = null;
  // F2 : fichier rangé (documents seulement), daté d'après l'envoi
  if (el.type === 'document') {
    for (const f of fichiers.filter((x) => apres(x.quand))) {
      // 04/12 (audit LMNP-H8) : un fichier ne ferme seul que s'il porte les noms propres de l'élément (société, bien, organisme :
      // FCI, BRED, Urssaf…), dans son nom ou son dossier ; sinon c'est une question (« Attestation Urssaf 2025 - Chelsy Invest »
      // ne règle pas celle de FCI). Le seuil de mots reste celui du cas réel du 04/12 (accusé « ar lmnp … rectif »).
      const cv = couverture(el.mots, `${f.nom} ${f.dossier || ''}`);
      if (memesAnnees(el, f.nom) && nomsPropresPresents(el, `${f.nom} ${f.dossier || ''}`) && assez(cv, el)) return { etat: 'coche', preuve: preuveFichier(f) };
      if (cv.trouves && (!partiel || cv.part > partiel.part)) partiel = { part: cv.part, preuve: preuveFichier(f) };
    }
  }
  // F2 : mail ou pièce jointe de la même société, n'importe quel fil (un simple accusé de réception ne règle rien)
  //    document : le nom de la pièce jointe le prouve, ou l'objet / le texte avec une vraie pièce jointe (pas un logo)
  for (const m of recus.filter((x) => memeSociete(x.de, ctx))) {
    const pj = piecesUtiles(m);
    const bonneAnnee = memesAnnees(el, `${pj.join(' ')} ${texteMail(m)}`);
    const cvPj = el.type === 'document' && pj.length ? couverture(el.mots, pj.join(' ')) : { trouves: 0, part: 0 };
    const cvTx = couverture(el.mots, texteMail(m));
    const ok = el.type === 'document' ? assez(cvPj, el) || (pj.length > 0 && assez(cvTx, el) && !estAccuse(m)) : assez(cvTx, el) && !estAccuse(m);
    if (ok && bonneAnnee) return { etat: 'coche', preuve: preuveMail(m) };
    const cv = cvPj.part > cvTx.part ? cvPj : cvTx;
    if (cv.trouves && (!partiel || cv.part > partiel.part)) partiel = { part: cv.part, preuve: preuveMail(m) };
  }
  return partiel ? { etat: 'probable', preuve: partiel.preuve } : { etat: 'ouvert' };
}

// F4 : l'élément a-t-il été demandé ? (un mail de Franck à la même société, après la création, qui en parle)
export function demandeEnvoyee(el, { envoyes = /** @type {any[]} */ ([]), depuisEnvoi, ctx }) {
  return envoyes.some((m) => (!depuisEnvoi || jour(m.quand) >= depuisEnvoi)
    && (m.a || []).some((x) => memeSociete(x, ctx)) && couverture(el.mots, `${m.objet || ''} ${m.texte || ''} ${(m.pieces || []).join(' ')}`).trouves >= 1);
}

// Toute l'attente. r = relance Notion ({ id, dossier, contact, notes, envoye_le, nombre_relances, canal }).
// sources : { fichiers, mails, envoyes (null = pas lus), aujourdhui }.
/**
 * @param {any} r
 * @param {{ fichiers?: any[], mails?: any[], envoyes?: any[] | null, aujourdhui?: string }} [sources]
 */
export function evaluerAttente(r, { fichiers = [], mails = [], envoyes = null, aujourdhui } = {}) {
  // après la bascule (spec technique § 2.1, étape 6) : r.elements = éléments gardés dans la base (api/_coeur/ecrire2.js),
  // lus à la place du titre et des Notes
  const stock = Array.isArray(r.elements) && r.elements.length ? r.elements : null;
  const { qui, elements } = stock ? { qui: elementsDe(r.dossier).qui, elements: stock } : elementsDe(r.dossier);
  const ctx = contexteAttente(r, qui);
  const depuis = debutAttente(r);
  const deja = stock ? new Map(stock.filter((e) => ['coche', 'tache', 'a_envoyer'].includes(e.etat)).map((e) => [sansAcc(e.libelle), e.etat])) : reglesDansNotes(r.notes);
  // F4 seulement si l'attente dit elle-même que le mail est resté en brouillon : la mémoire ne voit ni les envois
  // par un site (impots.gouv), ni les lettres, ni tous les mails envoyés (rattrapage du 04/12 : 3 attentes fermées à tort)
  const parMail = /brouillon|pas (encore )?envoy|jamais envoy|non envoy/i.test(`${r.notes || ''} ${r.dossier || ''}`)
    && !/t[ée]l[ée]phone|oral|sms|whatsapp|site/i.test(r.canal || '') && !/envoi:|\bcid:/i.test(r.notes || '');
  const vieux = !!(depuis && aujourdhui && decaler(depuis, 2) <= aujourdhui);
  const res = elements.map((el) => {
    const d = deja.get(sansAcc(el.libelle));
    if (d) return { ...el, etat: d, deja: true };
    /** @type {any} */
    let v = evaluerElement(el, { depuis, fichiers, mails, ctx });
    // F4 : seulement pour une attente posée à la main (pas sur un mail envoyé repéré par le tri), après 2 jours
    if (v.etat === 'ouvert' && envoyes && parMail && vieux && !demandeEnvoyee(el, { envoyes, depuisEnvoi: decaler(depuis, -3), ctx })) {
      v = { etat: 'a_envoyer', titre: `Envoyer à ${court(r.contact || qui || 'ton contact', 40)} : ${el.libelle}` };
    }
    return { ...el, ...v };
  });
  const regle = (e) => ['coche', 'tache', 'a_envoyer'].includes(e.etat);
  const reste = res.filter((e) => !regle(e));
  const fermer = res.length > 0 && !reste.length;
  const q = reste.length === 1 && reste[0].etat === 'probable' ? reste[0] : null;
  const question = q ? {
    element: q.libelle,
    preuve: q.preuve,
    texte: `${cap(q.preuve.texte)}${q.preuve.quand ? ' le ' + jjmm(q.preuve.quand) : ''} : ça règle « ${court(q.libelle, 60)} » (attente « ${court(r.dossier, 50)} ») ?`
  } : null;
  return { qui, elements: res, fermer, question, nouveaux: res.filter((e) => regle(e) && !e.deja) };
}
// Début de l'attente : « Envoyé le » avance à chaque relance, la date de création de la fiche ne bouge pas.
export function debutAttente(r) { return [jour(r.envoye_le), jour(r.cree_le)].filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort()[0] || null; }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Le document cité par la question (jamais l'attente ni la date de la question)
export const documentDe = (p) => (p && p.genre ? { genre: p.genre, nom: p.nom || null, de: p.de || null, objet: p.objet || null, quand: p.quand || null, lien: p.lien || null } : null);
function decaler(d, n) { const x = new Date(jour(d) + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

// Ligne écrite dans les notes de l'attente pour un élément réglé (relue par reglesDansNotes : jamais refait).
export function ligneNote(e) {
  if (e.etat === 'coche') return `☑ ${e.libelle} — ${e.preuve.texte}${e.preuve.quand ? ' (' + jjmm(e.preuve.quand) + ')' : ''}`;
  if (e.etat === 'tache') return `➜ ${e.libelle} — tâche : ${court(e.titre, 90)}`;
  return `➜ ${e.libelle} — jamais demandé (pas de mail envoyé) : tâche « ${court(e.titre, 80)} »`;
}

// ---------- Lectures et écritures (tri des mails, toutes les 2 h ; rattrapage) ----------
// Résultat de la mémoire (qg_chercher) → mail ou fichier.
const EMAILS = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig;
export function depuisMemoire(x) {
  const infos = x.infos || {};
  if (x.source === 'document') return { nom: x.titre, quand: x.quand, lien: x.lien || null };
  const adr = (String(x.personnes || '').match(EMAILS) || []).map((a) => a.toLowerCase());
  const nom = (String(x.personnes || '').split(',')[0] || '').replace(/<.*$/, '').trim();
  const autres = adr.filter((a) => !estMoi(a));
  return x.source === 'mail_envoye'
    ? { objet: x.titre, texte: x.extrait, quand: x.quand, a: autres, lien: x.lien_pc || x.lien || null }
    : { objet: x.titre, texte: x.extrait, quand: x.quand, de: autres[0] || adr[0] || '', de_nom: estMoi(adr[0]) ? '' : nom, pieces: infos.pieces_jointes || [], lien: x.lien_pc || x.lien || null };
}

// Lit les preuves d'une attente dans la mémoire (fichiers OneDrive, mails reçus et envoyés), au plus `budget` recherches.
export async function preuvesDe(r, chercher, { budget = 12 } = {}) {
  const { qui, elements } = elementsDe(r.dossier);
  const ctx = contexteAttente(r, qui);
  const depuis = debutAttente(r) ? decaler(debutAttente(r), -1) : undefined;
  let reste = budget;
  // une lecture ratée des envois rend null (« on ne sait pas »), jamais [] (« rien envoyé ») : F4 ne conclut alors rien
  const lire = async (q, sources, d = depuis, limite = 20, siRate = /** @type {any[] | null} */ ([])) => { if (!q || reste-- <= 0) return siRate; const x = await chercher(q, { sources, depuis: d, limite }).catch(() => null); return x ? x.map(depuisMemoire) : siRate; };
  const nom = ctx.motsContact.filter((w) => w.length >= 5).sort((a, b) => b.length - a.length)[0] || '';
  // toutes les recherches en même temps (le tri a un temps compté)
  const pEnvois = nom ? lire(nom, ['mail_envoye'], depuis ? decaler(depuis, -2) : undefined, 50, null) : Promise.resolve(null);
  const lots = await Promise.all([
    lire(nom, ['document']), lire(nom, ['mail_recu'], depuis, 50),
    ...elements.flatMap((el) => [el.type === 'document' ? lire(el.mots.join(' '), ['document']) : Promise.resolve([]), lire(el.mots.slice(0, 3).join(' '), ['mail_recu'])])
  ]);
  const envoyes = await pEnvois;
  const tous = lots.flat();
  const fichiers = tous.filter((x) => 'nom' in x), mails = tous.filter((x) => 'de' in x);
  return { fichiers, mails, envoyes };
}

// Passe sur les attentes ouvertes. agir = { noter(r, lignes), fermer(r, resume), tache(r, el), question(r, q) }.
// Renvoie le bilan (fermées, cochées, tâches, questions) ; jamais plus de `max` attentes par passage.
export async function verifierAttentes({ ouvertes, chercher, agir, aujourdhui, max = C.seuils.relancesParPassage, vues = {}, finA = Infinity }) {
  const bilan = { vues: 0, fermees: /** @type {string[]} */ ([]), cochees: /** @type {string[]} */ ([]), taches: /** @type {any[]} */ ([]), questions: /** @type {any[]} */ ([]) };
  const ordre = [...ouvertes].sort((a, b) => String(vues[a.id] || '').localeCompare(String(vues[b.id] || '')) || String(a.envoye_le || '').localeCompare(String(b.envoye_le || '')));
  for (const r of ordre.slice(0, max)) {
    if (Date.now() > finA) break;
    vues[r.id] = new Date().toISOString();
    bilan.vues++;
    const src = await preuvesDe(r, chercher);
    const v = evaluerAttente(r, { ...src, aujourdhui });
    for (const e of v.nouveaux) {
      if (e.etat === 'coche') bilan.cochees.push(`${r.dossier} › ${e.libelle}`);
      else { await agir.tache(r, e); bilan.taches.push(e.titre); }
    }
    if (v.nouveaux.length) await agir.noter(r, v.nouveaux.map(ligneNote), v.elements);
    if (v.fermer) {
      await agir.fermer(r, v.elements.map((e) => `${e.libelle} : ${e.etat === 'coche' ? (e.preuve ? e.preuve.texte : 'déjà noté') : 'tâche'}`).join(' ; '));
      bilan.fermees.push(r.dossier);
    } else if (v.question) { await agir.question(r, v.question); bilan.questions.push(v.question.texte); }
  }
  return bilan;
}

// Branchement réel : Notion (liste des attentes que Franck voit) + cœur (tâches, questions, copie de la fermeture).
/** @param {{ max?: number, journal?: boolean, budgetMs?: number }} [opts] */
export async function passerAttentes({ max, journal = false, budgetMs = 15000 } = {}) {
  const { openRelances, reponseRecue } = await import('./_relances.js');
  const { notion, withRetry } = await import('./_lib.js');
  const { chercher } = await import('./_souvenirs.js');
  const { coeurActif } = await import('./_coeur/robots.js');
  const jourJ = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const actif = coeurActif();
  const k = actif ? (await import('./_coeur/index.js')).coeur({ qui: 'fermeture' }) : null;
  const vues = k ? ((await k.base.etats('fermeture:vues').catch(() => ({})))[''] || {}) : {};
  // Bascule (spec technique § 2.1, étapes 3, 5 et 6 ; api/_coeur/ecrire2.js attentesAVoir) : une attente copiée dans la base
  // (même notion_id) a ses éléments lus et écrits dans qg_relances.elements (fusionnés avec le titre et les Notes : rien perdu),
  // plus dans les Notes Notion ; tant que le drapeau « migration-elements » manque, une copie à `elements` vide est sautée.
  // Une attente sans copie dans la base, ou un retour arrière en cours, passe comme avant par ses Notes.
  let ouvertes = await openRelances(), versStocke = null;
  if (k) {
    const e2 = await import('./_coeur/ecrire2.js');
    versStocke = e2.versStocke;
    ouvertes = e2.attentesAVoir(ouvertes, await k.base.lire('qg_relances', { statut: 'ouverte' }), (await k.base.etats(e2.DRAPEAU))[''] || null);
  }
  const agir = {
    // une écriture ratée (colonne absente, version changée) ne coupe pas le passage : l'attente sera revue au suivant
    noter: (r, lignes, elements) => versStocke && k && r.rc_id ? k.base.modifier('qg_relances', r.rc_id, { elements: elements.map((e) => versStocke(e, jourJ)) }).catch((e) => console.error('fermeture : éléments non écrits', e.message)) : withRetry(() => notion(`pages/${r.id}`, 'PATCH', { properties: { Notes: { rich_text: [{ text: { content: [String(r.notes || ''), ...lignes].filter(Boolean).join('\n').slice(-1990) } }] } } })),
    fermer: async (r, resume) => {
      await reponseRecue(r, 'preuves', { sansCarte: true });
      if (k) { const { relanceModifiee } = await import('./_coeur/pont.js'); await relanceModifiee(r.id, 'repondu'); }
      const { noterJournal } = await import('./_coeur/guichetProd.js');
      await noterJournal({ type: 'Activité', titre: `Attente fermée seule : ${court(r.dossier, 110)}`, resume: court(resume, 1500) }).catch(() => {});
    },
    tache: async (r, e) => {
      if (!k) return;
      const t = await k.creerTache({ titre: court(e.titre, 120), detail: `Attente « ${court(r.dossier, 80)} »${e.preuve ? ' · ' + e.preuve.texte : ''}`, date: jourJ, source: 'fermeture', source_id: `fermeture:${r.id}:${sansAcc(e.libelle).slice(0, 40)}`, forcer: true });
      if (t && t.action === 'cree' && t.tache) {
        const { copierTache } = await import('./_coeur/miroir.js');
        const n = await copierTache(t.tache, 'creee');
        if (n && n.id) await k.base.modifier('qg_taches', t.tache.id, { notion_id: n.id }).catch(() => {});
      }
    },
    question: async (r, q) => {
      if (!k) return;
      const rc = (await k.base.lire('qg_relances', { notion_id: r.id }))[0];
      if (!rc || rc.statut !== 'ouverte') return;
      await k.poserQuestion({ cle: `fermeture:${rc.id}:${sansAcc(q.element).slice(0, 40)}`, texte: q.texte, action: { type: 'fermer_relance', relance: rc.id },
        contexte: { document: documentDe(q.preuve), attendu: q.element, quand: (q.preuve && q.preuve.quand) || null,
          qui: q.preuve && q.preuve.genre === 'mail' ? q.preuve.de : null, objet: q.preuve && q.preuve.genre === 'mail' ? q.preuve.objet : null,
          mail_lien: (q.preuve && q.preuve.lien) || null, echeance: rc.prochaine || null } });
    }
  };
  const bilan = await verifierAttentes({ ouvertes, chercher, agir, aujourdhui: jourJ, max, vues, finA: Date.now() + budgetMs });
  if (k) await k.base.etatEcrire('fermeture:vues', vues).catch(() => {});
  if (journal && (bilan.fermees.length || bilan.taches.length)) {
    const { noterJournal } = await import('./_coeur/guichetProd.js');
    await noterJournal({ type: 'Activité', titre: `Rattrapage des attentes : ${bilan.fermees.length} fermée(s) seule(s), ${bilan.taches.length} tâche(s), ${bilan.questions.length} question(s)`, resume: court([...bilan.fermees.map((x) => 'fermée : ' + x), ...bilan.taches.map((x) => 'tâche : ' + x), ...bilan.questions.map((x) => 'question : ' + x)].join('\n'), 1900) }).catch(() => {});
  }
  if (bilan.fermees.length || bilan.cochees.length || bilan.taches.length) console.log('fermeture auto :', JSON.stringify(bilan));
  return bilan;
}

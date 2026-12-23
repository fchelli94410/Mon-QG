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
import { FERMETURE as C, RE_MES_ADRESSES } from './_config.js';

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
export const estMoi = (a) => RE_MES_ADRESSES.test(String(a || '').trim()); // 08/12 : une seule liste, config/profil.json › adresses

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
// Sous-adresse du domaine écrit dans le champ Contact (equipe@support.exemple.fr pour support@exemple.fr ; défaut vu sur de vrais
// mails le 07/12). Un tiers peut aussi écrire depuis un sous-domaine (autre office, autre caisse : la liste des domaines
// « parapluie » ne sera jamais complète, 2e relecture du 07/12) : un tel mail ne coche jamais rien et ne vaut pas demande faite,
// il donne seulement une question.
export function sousAdresse(adresse, ctx) {
  const a = String(adresse || '').toLowerCase();
  const d = domaine(a);
  if (!a || !d || estMoi(a) || memeSociete(a, ctx)) return false;
  const parapluie = (x) => C.domainesParapluie.some((p) => x === p || x.endsWith(`.${p}`));
  return (ctx.domainesContact || []).some((x) => d.endsWith(`.${x}`) && !parapluie(x));
}
// Contexte d'une attente : adresses et noms du contact (contact « Vanessa Soubrier (Fideliance) <v.s@x.fr> » + qui du titre).
export function contexteAttente(r, qui = '') {
  const texte = `${r.contact || ''} ${r.notes || ''}`;
  const adresses = [...new Set((texte.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig) || []).map((x) => x.toLowerCase()).filter((x) => !estMoi(x)))];
  const domaines = [...new Set(adresses.map(domaine).filter((d) => d && !GENERIQUES.has(d)))];
  const motsContact = [...jetons(`${qui} ${String(r.contact || '').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, ' ')}`)].filter((w) => !VIDES.has(w) && !/^\d+$/.test(w));
  const paren = (String(r.contact || '').match(/\(([^)]*)\)/g) || []).join(' ');
  const motsSociete = [...jetons(paren || qui)].filter((w) => !VIDES.has(w) && !/^\d+$/.test(w));
  // sigles en capitales du contact (« Mme Martin (LCL) ») : liens courts mais sûrs (2e relecture du 07/12) ; formes de société écartées
  const sigles = [...new Set((String(r.contact || '').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, ' ').match(/\b[A-Z]{2,3}\b/g) || []).filter((w) => !C.formesSociete.includes(w)))];
  const domainesContact = [...new Set((String(r.contact || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig) || []).map((x) => domaine(x.toLowerCase())).filter((x) => domaines.includes(x)))];
  return { adresses, domaines, domainesContact, motsContact, motsSociete, sigles, qui, conv: r.conversation_id || null };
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
// C163 (16/12, fermeture à tort : « résiliation du contrat » réglée par le contrat lui-même, 3 mots sur 4) : un acte nommé par
// l'élément (config › actes) doit être nommé par la preuve, sinon jamais de coche.
const ACTES = (C.actes || []).map((g) => g.map(sansAcc));
const acteDit = (el, texte, ctx) => {
  const attendu = jetons(`${el.libelle || ''} ${(ctx && ctx.qui) || ''}`), vus = jetons(texte);
  return ACTES.filter((g) => g.some((w) => attendu.has(w))).every((g) => g.some((w) => vus.has(w)));
};
const assez = (cv, el) => (el.type === 'document'
  ? cv.trouves === cv.total || (cv.trouves >= C.seuils.motsDocumentMin && cv.part >= C.seuils.partDocument)
  : cv.trouves === cv.total);
// 04/12 (Franck) : la preuve garde le vrai document (fichier ou mail, nom, expéditeur, date) pour que la question le cite
const preuveFichier = (f) => ({ genre: 'fichier', nom: f.nom || '', texte: `fichier « ${court(f.nom, 90)} »`, quand: jour(f.quand), lien: f.lien || null });
// REL3 (spec § 4.10, 20 mots au plus) : doute → « Tu as déjà reçu A de X ? » ; preuve partielle par un mail (F5) → « Ce mail de X du
// 3/12 est la réponse pour A ? ». Le lien du mail ou du document va avec la question (contexte), pas dans le texte.
const nomSeul = (c) => String(c || '').replace(/\s*[(;–,<].*$/, '').trim();
export function texteDoute({ attendu, contact, preuve }) {
  const mots = (s) => String(s || '').split(/\s+/).filter(Boolean);
  const p = preuve || {};
  const qui = nomSeul(p.genre === 'mail' ? p.de : contact) || (p.genre === 'mail' ? 'ton contact' : '');
  const faire = (a) => (p.genre === 'mail' ? `Ce mail de ${qui}${p.quand ? ' du ' + jjmm(p.quand) : ''} est la réponse pour « ${a} » ?` : `Tu as déjà reçu « ${a} »${qui ? ' de ' + qui : ''} ?`);
  let a = mots(attendu);
  while (a.length > 1 && mots(faire(a.join(' '))).length > 20) a = a.slice(0, -1);
  const t = faire(a.join(' ') + (a.length < mots(attendu).length ? '…' : ''));
  return mots(t).length > 20 ? mots(t).slice(0, 19).join(' ') + ' ?' : t;
}
const preuveMail = (m) => ({ genre: 'mail', de: m.de_nom || m.de || '', objet: m.objet || '', texte: `mail de ${m.de_nom || m.de} « ${court(m.objet, 70)} »`, quand: jour(m.quand), lien: m.lien || null });

// D172 (15/12, règle de Franck) : un mail encore dans la boîte de réception (ou « À traiter ») n'a rien réglé : config/fermeture.json
// › dossiersNonRegles. Sorti de la boîte (À ranger, Archive puis rangé par le robot) : compté. Dossier inconnu (ancienne mémoire) : comme avant.
const NON_REGLES = new Set((C.dossiersNonRegles || []).map((x) => sansAcc(x).trim()));
export const DOSSIER_INCONNU = 'dossier inconnu'; // mail lu en direct dans un sous-dossier absent de la liste (api/_mails_direct.js) : jamais compté comme rangé
export const estRange = (/** @type {any} */ m) => !m || !m.dossier || (m.dossier !== DOSSIER_INCONNU && !NON_REGLES.has(sansAcc(String(m.dossier).split('/').pop()).trim()));
// Un élément : réglé (coche), à faire par Franck (tache), jamais envoyé (a_envoyer), preuve partielle (probable) ou ouvert.
export function evaluerElement(el, { depuis, fichiers = /** @type {any[]} */ ([]), mails = /** @type {any[]} */ ([]), ctx }) {
  const apres = (q) => !depuis || !jour(q) || jour(q) >= depuis;
  // fichier rangé : compte seulement s'il est daté APRÈS le jour de l'envoi (spec § 4.3, étape 3). Le jour même, c'est en général
  // la lettre envoyée elle-même (essai à blanc du 07/12 : 2 fichiers datés du jour de l'envoi) : ignoré, ni coche ni question
  // (3e relecture). Une réponse arrivée le jour même par mail reste trouvée par les étapes 1 et 2.
  const apresFichier = (q) => !depuis || !jour(q) || jour(q) > depuis;
  const recus = mails.filter((m) => apres(m.quand) && m.de && !estMoi(m.de) && estRange(m));
  // F3 : un mail demande à Franck de signer ou payer ce qui était attendu (« votre mandat reste à signer »)
  const nomsForts = el.mots.filter((w) => w.length >= 4 && !DOC.has(w) && !/^\d+$/.test(w));
  for (const m of recus) {
    if (!C.actionUtilisateur.test(`${m.objet || ''} ${m.texte || ''}`)) continue;
    const exp = jetons(`${m.de_nom || ''} ${domaine(m.de).split('.')[0]}`);
    if (nomsForts.some((w) => exp.has(w))) return { etat: 'tache', preuve: preuveMail(m), titre: `À faire : ${el.libelle} (${court(m.objet, 60)})` };
  }
  let partiel = /** @type {{ part: number, preuve: any } | null} */ (null);
  const garder = (cv, preuve) => { if (cv.trouves && (!partiel || cv.part > partiel.part)) partiel = { part: cv.part, preuve }; };
  // REL1 (spec § 4.3), dans l'ordre : 1. mail du même fil depuis l'envoi (même d'une adresse gmail, orange…) ; 2. mail de la même
  // personne, puis de la même société (F2) ; 3. document rangé ; 4. courrier postal rangé (avis de réception, raté R2).
  // Un accusé de réception par mail, une promesse ou un texte cité ne règlent rien (estAccuse, sansCitation).
  //    document : le nom de la pièce jointe le prouve, ou l'objet / le texte avec une vraie pièce jointe (pas un logo)
  const fil = (m) => !!(ctx.conv && m.conv && m.conv === ctx.conv);
  const personne = (m) => (ctx.adresses || []).includes(String(m.de || '').toLowerCase());
  const rang = (m) => (fil(m) ? 0 : personne(m) ? 1 : 2);
  for (const m of recus.filter((x) => fil(x) || memeSociete(x.de, ctx) || sousAdresse(x.de, ctx)).sort((a, b) => rang(a) - rang(b))) {
    const pj = piecesUtiles(m);
    const bonneAnnee = memesAnnees(el, `${pj.join(' ')} ${texteMail(m)}`);
    const cvPj = el.type === 'document' && pj.length ? couverture(el.mots, pj.join(' ')) : { trouves: 0, total: -1, part: 0 }; // total -1 : sans pièce jointe, jamais « assez »
    const cvTx = couverture(el.mots, texteMail(m));
    const ok = el.type === 'document' ? assez(cvPj, el) || (pj.length > 0 && assez(cvTx, el) && !estAccuse(m)) : assez(cvTx, el) && !estAccuse(m);
    if (ok && bonneAnnee && acteDit(el, `${pj.join(' ')} ${texteMail(m)}`, ctx) && (fil(m) || memeSociete(m.de, ctx))) return { etat: 'coche', preuve: preuveMail(m), etape: fil(m) ? 1 : 2 };
    garder(cvPj.part > cvTx.part ? cvPj : cvTx, preuveMail(m));
  }
  // 3. fichier rangé (documents seulement), daté d'après l'envoi
  // « Lié à l'envoi » (spec § 4.3) : un fichier porte un nom de l'élément (société, organisme), du contact ou de sa société.
  // Relecture du 07/12 (REL4) : « Bravo : devis 2025 » était coché par « devis 2025 - Alpha.pdf » ; un fichier sans lien = doute.
  const lien = [...[...(ctx.motsContact || []), ...(ctx.motsSociete || [])].filter((w) => w.length >= 4), ...(ctx.sigles || []).map(sansAcc), ...nomsPropres(el)].map(cle);
  // (les noms propres de l'élément, quand il en a, sont déjà exigés par nomsPropresPresents)
  // essai à blanc du 07/12 (vraies attentes) : « résiliation contrat Ohm Énergie » rapprochée de « Contrat bureau - Chelsy… » ;
  // le lien est un VRAI mot commun (nom de l'élément, du contact ou de sa société) présent dans le fichier
  const lie = (f) => ((vus) => lien.some((w) => vus.has(w)))(new Set([...jetons(`${f.nom} ${f.dossier || ''}`)].map(cle)));
  if (el.type === 'document') {
    for (const f of fichiers.filter((x) => apresFichier(x.quand))) {
      // 04/12 (audit LMNP-H8) : un fichier ne ferme seul que s'il porte les noms propres de l'élément (société, bien, organisme :
      // FCI, BRED, Urssaf…), dans son nom ou son dossier ; sinon c'est une question (« Attestation Urssaf 2025 - Chelsy Invest »
      // ne règle pas celle de FCI). Le seuil de mots reste celui du cas réel du 04/12 (accusé « ar lmnp … rectif »).
      if (!acteDit(el, `${f.nom} ${f.dossier || ''}`, ctx)) continue; // C163 : ni coche ni question
      const cv = couverture(el.mots, `${f.nom} ${f.dossier || ''}`);
      if (memesAnnees(el, f.nom) && nomsPropresPresents(el, `${f.nom} ${f.dossier || ''}`) && assez(cv, el) && lie(f)) return { etat: 'coche', preuve: preuveFichier(f), etape: 3 };
      if (lie(f) || !lien.length) garder(cv, preuveFichier(f)); // fichier d’une autre société : ni coche ni question (contact inconnu : doute)
    }
  }
  // 4. courrier postal rangé (avis de réception de La Poste, lettre recommandée), daté d'après l'envoi, pour un élément « accusé
  //    de réception » : il coche seulement s'il porte un nom du contact ou de la société (lié à l'envoi) ; sinon c'est un doute.
  if ([...el.mots].some((w) => cle(w) === cle('accuse'))) {
    const lienContact = [...[...(ctx.motsContact || []), ...(ctx.motsSociete || [])].filter((w) => w.length >= 4), ...(ctx.sigles || []).map(sansAcc)].map(cle);
    for (const f of fichiers.filter((x) => apresFichier(x.quand) && C.courrier.test(`${x.nom} ${x.dossier || ''}`))) {
      const vus = new Set([...jetons(`${f.nom} ${f.dossier || ''}`)].map(cle));
      if (lienContact.some((w) => vus.has(w)) && acteDit(el, `${f.nom} ${f.dossier || ''}`, ctx)) return { etat: 'coche', preuve: preuveFichier(f), etape: 4 };
      garder({ trouves: 1, total: 1, part: 0.99 }, preuveFichier(f)); // avis sans nom du contact : LE document à montrer
    }
  }
  return partiel ? { etat: 'probable', preuve: partiel.preuve } : { etat: 'ouvert' };
}

// F4 : l'élément a-t-il été demandé ? (un mail de Franck à la même société, après la création, qui en parle)
export function demandeEnvoyee(el, { envoyes = /** @type {any[]} */ ([]), depuisEnvoi, ctx }) {
  return envoyes.some((m) => (!depuisEnvoi || jour(m.quand) >= depuisEnvoi)
    && (m.a || []).some((x) => memeSociete(x, ctx)) && couverture(el.mots, `${m.objet || ''} ${m.texte || ''} ${(m.pieces || []).join(' ')}`).trouves >= 1);
}

// Toute l'attente. r = relance Notion ({ id, dossier, contact, notes, envoye_le, nombre_relances, canal }).
// sources : { fichiers, mails, envoyes (null = pas lus), aujourdhui, documentsPerimes }.
// DON2 : documentsPerimes = inventaire des documents de plus de 48 h ou de date inconnue (api/_coeur/inventaireDocs.js) :
// un document non trouvé ne décide rien (pas de F4 « à envoyer », donc jamais de fermeture sur « pas de document »).
/**
 * @param {any} r
 * @param {{ fichiers?: any[], mails?: any[], envoyes?: any[] | null, aujourdhui?: string, documentsPerimes?: boolean }} [sources]
 */
export function evaluerAttente(r, { fichiers = [], mails = [], envoyes = null, aujourdhui, documentsPerimes = false } = {}) {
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
    // un fichier daté après aujourd'hui (date de début d'un contrat dans son nom) ne prouve rien (essai à blanc du 07/12)
    let v = evaluerElement(el, { depuis, fichiers: aujourdhui ? fichiers.filter((f) => !jour(f.quand) || jour(f.quand) <= aujourdhui) : fichiers, mails, ctx });
    // REL2 : une preuve refusée par « Annuler » (r.refus, faitSeul.js) ne recoche jamais cet élément, ni ne pose de question
    if ((v.etat === 'coche' || v.etat === 'probable') && v.preuve && (r.refus || []).some((x) => sansAcc(x.libelle) === sansAcc(el.libelle) && x.texte === v.preuve.texte && (x.quand || null) === (v.preuve.quand || null) && (x.lien || null) === (v.preuve.lien || null))) v = { etat: 'ouvert' };
    // F4 : seulement pour une attente posée à la main (pas sur un mail envoyé repéré par le tri), après 2 jours
    if (v.etat === 'ouvert' && envoyes && parMail && vieux && !(documentsPerimes && el.type === 'document') && !demandeEnvoyee(el, { envoyes, depuisEnvoi: decaler(depuis, -3), ctx })) {
      v = { etat: 'a_envoyer', titre: `Envoyer à ${court(r.contact || qui || 'ton contact', 40)} : ${el.libelle}` };
    }
    return { ...el, ...v };
  });
  const regle = (e) => ['coche', 'tache', 'a_envoyer'].includes(e.etat);
  const reste = res.filter((e) => !regle(e));
  const fermer = res.length > 0 && !reste.length;
  // REL3 : une question par élément « probable » (avant : seulement s'il était le seul qui restait), jamais une fermeture
  const plusieurs = res.length > 1;
  const questions = reste.filter((e) => e.etat === 'probable' && e.preuve).map((q) => ({
    element: q.libelle, plusieurs, preuve: q.preuve,
    texte: texteDoute({ attendu: String(q.libelle).replace(/^[^:]{1,60}:\s*/, ''), contact: r.contact || qui, preuve: q.preuve })
  }));
  return { qui, elements: res, fermer, question: questions[0] || null, questions, nouveaux: res.filter((e) => regle(e) && !e.deja) };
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
    : { objet: x.titre, texte: x.extrait, quand: x.quand, de: autres[0] || adr[0] || '', de_nom: estMoi(adr[0]) ? '' : nom, pieces: infos.pieces_jointes || [], lien: x.lien_pc || x.lien || null, conv: infos.conv || null, ...(infos.dossier ? { dossier: String(infos.dossier) } : {}) };
}

// Lit les preuves d'une attente dans la mémoire (fichiers OneDrive, mails reçus et envoyés), au plus `budget` recherches.
// chercher = chercherAvecEtat (api/_souvenirs.js) : { resultats, complet } ; un simple tableau vaut « complet ».
// incomplet = une seule recherche de mails coupée, ratée ou non lancée, ou de documents ratée : envoyes = null (« on ne sait pas »), rien n'est conclu d'une absence.
export async function preuvesDe(r, chercher, { budget = 12, echeance = Infinity } = {}) {
  const { qui, elements } = elementsDe(r.dossier);
  const ctx = contexteAttente(r, qui);
  const depuis = debutAttente(r) ? decaler(debutAttente(r), -1) : undefined;
  const reste = { mails: budget, documents: budget }; let incomplet = false; // deux comptes : des documents nombreux ne privent pas les mails
  const lire = async (q, sources, d = depuis, limite = 20) => {
    const mails = sources[0] !== 'document';
    if (!q) return [];
    if (reste[mails ? 'mails' : 'documents']-- <= 0) { if (mails) incomplet = true; return []; }
    const x = await chercher(q, { sources, depuis: d, limite, echeance, elargir: !mails }).catch(() => null);
    if (!x || (mails && !Array.isArray(x) && !x.complet)) incomplet = true; // documents non lus aussi : la pièce est peut-être rangée
    return (x ? (Array.isArray(x) ? x : x.resultats) : []).map((e) => ({ ...depuisMemoire(e), source: e.source }));
  };
  const nom = ctx.motsContact.filter((w) => w.length >= 5).sort((a, b) => b.length - a.length)[0] || '';
  // toutes les recherches en même temps (le tri a un temps compté) ; les mails du contact, reçus et envoyés, en une seule recherche
  const pNom = lire(nom, ['mail_recu', 'mail_envoye'], depuis ? decaler(depuis, -2) : undefined, 100);
  const lots = await Promise.all([
    lire(nom, ['document']), pNom.then((l) => l.filter((x) => x.source !== 'mail_envoye' && (!depuis || !jour(x.quand) || jour(x.quand) >= depuis))),
    ...elements.flatMap((el) => [el.type === 'document' ? lire(el.mots.join(' '), ['document']) : Promise.resolve([]), lire(el.mots.slice(0, 3).join(' '), ['mail_recu'], depuis, 100)])
  ]);
  const envois = (await pNom).filter((x) => x.source === 'mail_envoye');
  const tous = lots.flat();
  const fichiers = tous.filter((x) => 'nom' in x), mails = tous.filter((x) => 'de' in x);
  if (mails.some((m) => m.dossier === DOSSIER_INCONNU)) incomplet = true; // une réponse est peut-être là, sans qu'on sache si elle est rangée
  return { fichiers, mails, envoyes: nom && !incomplet ? envois : null, incomplet };
}

const ESSAYEE = 'essayee:';
/** Attentes vues avec tous leurs mails lus. @param {Record<string, any>} vues */
export const verifieesDans = (vues) => Object.entries(vues).filter(([id, q]) => q && !id.startsWith(ESSAYEE) && !vues[ESSAYEE + id]);
// Passe sur les attentes ouvertes. agir = { noter(r, lignes), fermer(r, resume, elements), tache(r, el), question(r, q) }.
// Renvoie le bilan (fermées, cochées, tâches, questions) ; jamais plus de `max` attentes par passage.
// documents = etatDocuments (DON2) : périmé → aucune décision sur « pas de document », questions marquées « Documents non vérifiés … ».
export async function verifierAttentes({ ouvertes, chercher, agir, aujourdhui, max = C.seuils.relancesParPassage, vues = {}, finA = Infinity, documents = /** @type {{ perime: boolean, texte: string|null }} */ ({ perime: false, texte: null }) }) {
  const bilan = { documents: documents.perime ? documents.texte : null, vues: 0, incompletes: 0, fermees: /** @type {string[]} */ ([]), cochees: /** @type {string[]} */ ([]), taches: /** @type {any[]} */ ([]), questions: /** @type {any[]} */ ([]) };
  const ordre = [...ouvertes].sort((a, b) => String(vues[a.id] || '').localeCompare(String(vues[b.id] || '')) || String(a.envoye_le || '').localeCompare(String(b.envoye_le || '')));
  for (const r of ordre.slice(0, max)) {
    if (Date.now() > finA) break;
    vues[r.id] = new Date().toISOString();
    bilan.vues++;
    const { incomplet, ...src } = await preuvesDe(r, chercher, { echeance: finA });
    // mails lus à moitié : « essayée » (elle garde son tour), jamais « vérifiée » (pas de brouillon de relance, pas « faite »)
    if (incomplet) { bilan.incompletes++; vues[ESSAYEE + r.id] = vues[r.id]; } else delete vues[ESSAYEE + r.id];
    const v = evaluerAttente(r, { ...src, aujourdhui, documentsPerimes: documents.perime });
    for (const e of v.nouveaux) {
      if (e.etat === 'coche') bilan.cochees.push(`${r.dossier} › ${e.libelle}`);
      else { await agir.tache(r, e); bilan.taches.push(e.titre); }
    }
    if (v.nouveaux.length) await agir.noter(r, v.nouveaux.map(ligneNote), v.elements);
    if (v.fermer) {
      await agir.fermer(r, v.elements.map((e) => `${e.libelle} : ${e.etat === 'coche' ? (e.preuve ? e.preuve.texte : 'déjà noté') : 'tâche'}`).join(' ; '), v.elements);
      bilan.fermees.push(r.dossier);
    } else for (const q of v.questions) if (await agir.question(r, documents.perime ? { ...q, documents: documents.texte } : q) !== false) bilan.questions.push(q.texte); // C163 : false = pas posée (déjà répondue), pas comptée
  }
  return bilan;
}

// REL4 (cahier des charges agenda ; plan de tests REL4) : le jour de la mise en ligne, TOUTES les attentes ouvertes passent par
// REL1, par paquets (un appel serveur = un paquet), jusqu'au bout ; l'état (qg_etat « fermeture:revue ») garde celles déjà vues,
// une fermée entre deux paquets compte comme vue ; quand tout est vu, une ligne au journal (texteRevue). Une revue finie ne se
// refait pas (fini). Les doutes sont posés comme questions « mise-en-ligne » : leur étalement (5 par jour, rang 1 ou 2) est le
// travail de la file des questions (QUE2 à QUE5), pas d'ici.
export async function revueAttentes({ ouvertes, chercher, agir, aujourdhui, etat = /** @type {any} */ (null), paquet = 12, finA = Infinity, documents = /** @type {any} */ (undefined) }) {
  const e = etat || { debut: aujourdhui, faites: /** @type {string[]} */ ([]), fermees: /** @type {string[]} */ ([]), cochees: 0, taches: /** @type {any[]} */ ([]), questions: /** @type {any[]} */ ([]), fini: false };
  if (e.fini) return { etat: e, restantes: 0, fini: true, deja: true };
  const faites = new Set(e.faites);
  const reste = ouvertes.filter((r) => !faites.has(String(r.id)));
  const vues = { ...(e.essayees || {}) }; // essayées aux paquets d'avant : à la fin du tour
  const b = await verifierAttentes({ ouvertes: reste, chercher, agir, aujourdhui, max: paquet, vues, finA, documents });
  const vuesIci = verifieesDans(vues).map(([id]) => id), essayees = Object.fromEntries(Object.entries(vues).filter(([id]) => !vuesIci.includes(id)));
  const restantes = Math.max(0, reste.length - vuesIci.length);
  const neuf = { ...e, essayees, faites: [...e.faites, ...vuesIci], fermees: [...e.fermees, ...b.fermees], cochees: e.cochees + b.cochees.length,
    taches: [...e.taches, ...b.taches], questions: [...e.questions, ...b.questions], fini: restantes === 0, fin: restantes === 0 ? aujourdhui : null };
  return { etat: neuf, restantes, fini: neuf.fini, deja: false };
}
export const texteRevue = (e) => ({ type: 'Activité',
  titre: `Mise en ligne : ${e.faites.length} attente(s) vérifiée(s), ${e.fermees.length} fermée(s) seule(s), ${e.taches.length} tâche(s), ${e.questions.length} question(s)`,
  resume: court([`Toutes les attentes ouvertes ont été vérifiées (du ${jjmm(e.debut)} au ${jjmm(e.fin || e.debut)}).`, ...e.fermees.map((x) => 'fermée : ' + x), ...e.taches.map((x) => 'tâche : ' + x), ...e.questions.map((x) => 'question : ' + x)].join('\n'), 1900) });

// REL2 + REL9 : réponse sûre trouvée → le même « reçu » que le bouton et l'outil Claude (api/_coeur/recu.js), la ligne
// « Fait seul » d'abord (sans elle, base en panne, pas de fermeture : 100 % des fermetures ont leur Annuler), puis le journal.
// r = l'attente d'avant (Notion, rc_id et éléments) ; k = le cœur. Cœur absent : passerAttentes ferme Notion seul, comme avant.
export async function fermerSeule(k, r, resume, elements) {
  const h = (await (await import('./_coeur/recu.js')).recu(k, { id: r.rc_id || null, notionId: r.id, row: r, par: 'seul', faitSeul: { resume, elements } })).faitSeul;
  const { noterJournal } = await import('./_coeur/guichetProd.js');
  await noterJournal({ type: 'Activité', titre: `Attente fermée seule : ${court(r.dossier, 110)}`, resume: court(resume, 1400) + (h ? ` · Annuler : écran « Fait seul » (n° ${h.id})` : '') }).catch(() => {});
  return h;
}

// Branchement réel : Notion (liste des attentes que Franck voit) + cœur (tâches, questions, copie de la fermeture).
/** @param {{ max?: number, journal?: boolean, budgetMs?: number, revue?: boolean }} [opts] */
export async function passerAttentes({ max, journal = false, budgetMs = 15000, revue = false } = {}) {
  const { openRelances, reponseRecue } = await import('./_relances.js');
  const { notion, withRetry } = await import('./_lib.js');
  const { chercherAvecEtat: chercher } = await import('./_souvenirs.js');
  const { coeurActif } = await import('./_coeur/robots.js');
  const jourJ = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const actif = coeurActif();
  const k = actif ? (await import('./_coeur/index.js')).coeur({ qui: 'fermeture' }) : null;
  const vues = k ? ((await k.base.etats('fermeture:vues').catch(() => ({})))[''] || {}) : {};
  // DON2 : date de l'inventaire des documents du PC (fichier OneDrive, lu par Graph) ; illisible = âge inconnu = périmé
  const inv = await import('./_coeur/inventaireDocs.js');
  const maintenant = new Date().toISOString();
  const documents = await inv.lireEtatDocuments({ maintenant }); // lue une seule fois (jeton et Graph bornés dans le temps)
  const inventaireDu = documents.lu;
  const panneD2 = await inv.panneInventaire(k && k.base, documents, { jour: jourJ }).catch(() => ({ source: 'D2', texte: inv.PANNE_D2_ILLISIBLE })); // F4 : DON1, une fois par jour au journal
  // Bascule (spec technique § 2.1, étapes 3, 5 et 6 ; api/_coeur/ecrire2.js attentesAVoir) : une attente copiée dans la base
  // (même notion_id) a ses éléments lus et écrits dans qg_relances.elements (fusionnés avec le titre et les Notes : rien perdu),
  // plus dans les Notes Notion ; tant que le drapeau « migration-elements » manque, une copie à `elements` vide est sautée.
  // Une attente sans copie dans la base, ou un retour arrière en cours, passe comme avant par ses Notes.
  // RET3 (G54, C91) : organisation lue dans le cœur = la liste vient du cœur (attentes ouvertes, même forme), plus de la base Notion ;
  // éléments, fil et coches retrouvés par l'id du cœur (attentesAVoir), jamais perdus pour une attente sans copie Notion
  const coupe = !!k && (await import('./_coeur/copieNotion.js')).lectureCoeur();
  let ouvertes = coupe ? (await k.base.lire('qg_relances', { statut: 'ouverte' })).filter((x) => (x.genre || 'attente') === 'attente').map((await import('./_coeur/ecrire2.js')).ligneDuCoeur) : await openRelances(), versStocke = null;
  if (k) {
    const e2 = await import('./_coeur/ecrire2.js');
    versStocke = e2.versStocke;
    ouvertes = e2.attentesAVoir(ouvertes, await k.base.lire('qg_relances', { statut: 'ouverte' }), (await k.base.etats(e2.DRAPEAU))[''] || null); // M2 : pas de drapeau = pas migré
    const refus = await k.base.etats('fermeture:refus:').catch(() => ({})); // preuves refusées par Annuler (faitSeul.js)
    ouvertes = ouvertes.map((r) => (refus[r.id] ? { ...r, refus: refus[r.id] } : r));
  }
  const agir = {
    // une écriture ratée (colonne absente, version changée) ne coupe pas le passage : l'attente sera revue au suivant
    noter: (r, lignes, elements) => versStocke && k && r.rc_id ? k.base.modifier('qg_relances', r.rc_id, { elements: elements.map((e) => versStocke(e, jourJ)) }).catch((e) => console.error('fermeture : éléments non écrits', e.message)) : withRetry(() => notion(`pages/${r.id}`, 'PATCH', { properties: { Notes: { rich_text: [{ text: { content: [String(r.notes || ''), ...lignes].filter(Boolean).join('\n').slice(-1990) } }] } } })),
    // REL2 : r = l'attente d'avant (statut, dates, Notes, éléments) ; ligne « Fait seul » avec la preuve, Annuler la remet (faitSeul.js)
    fermer: async (r, resume, elements) => { if (k) await fermerSeule(k, r, resume, elements); else await reponseRecue(r, 'preuves', { sansCarte: true }); },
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
      if (!k) return false;
      const rc = r.rc_id ? await k.base.un('qg_relances', 'id', r.rc_id) : (await k.base.lire('qg_relances', { notion_id: r.id }))[0]; // RET3 : attente sans copie Notion aussi
      if (!rc || rc.statut !== 'ouverte' || (await import('./_coeur/technique.js')).attenteDeClaude(rc)) return false; // C157
      const { nouvelle } = await k.poserQuestion({ cle: `fermeture:${rc.id}:${sansAcc(q.element).slice(0, 120)}`, texte: q.texte, source: revue ? 'mise-en-ligne' : 'fermeture', action: { type: 'fermer_relance', relance: rc.id, ...(q.plusieurs ? { element: q.element } : {}) },
        contexte: { document: documentDe(q.preuve), attendu: q.element, quand: (q.preuve && q.preuve.quand) || null,
          qui: q.preuve && q.preuve.genre === 'mail' ? q.preuve.de : null, objet: q.preuve && q.preuve.genre === 'mail' ? q.preuve.objet : null,
          mail_lien: (q.preuve && q.preuve.lien) || null, echeance: rc.prochaine || null, ...(q.documents ? { documents: q.documents } : {}) } });
      return nouvelle;
    }
  };
  if (revue) { // REL4 : un paquet de la revue de mise en ligne (mode revue)
    if (!k) return { ok: false, message: 'cœur inactif : revue impossible' };
    const res = await revueAttentes({ ouvertes, chercher, agir, aujourdhui: jourJ, etat: (await k.base.etats('fermeture:revue'))[''] || null, paquet: max || 12, finA: Date.now() + budgetMs, documents });
    if (!res.deja) await k.base.etatEcrire('fermeture:revue', res.etat);
    if (res.fini && !res.deja) { const { noterJournal } = await import('./_coeur/guichetProd.js'); await noterJournal(texteRevue(res.etat)).catch((e) => console.error('revue : journal', e.message)); }
    return { ok: true, revue: true, ...(panneD2 ? { manque: [panneD2] } : {}), vues: res.etat.faites.length, restantes: res.restantes, fini: res.fini, deja: res.deja };
  }
  const budgetBrouillons = Math.min(12000, Math.round(budgetMs / 3)); // REL6 : budget à part pour les brouillons (relecture)
  const finA = Date.now() + budgetMs - budgetBrouillons;
  const bilan = /** @type {any} */ (await verifierAttentes({ ouvertes, chercher, agir, aujourdhui: jourJ, max, vues, finA, documents }));
  if (panneD2) bilan.manque = [panneD2];
  if (k) await k.base.etatEcrire('fermeture:vues', vues).catch(() => {});
  // REL6 : brouillon des relances dues que REL1 a vues aujourd'hui sans rien trouver de sûr, ni doute ouvert (api/_coeur/relancesDues.js)
  if (k) {
    const auj = new Set(verifieesDans(vues).filter(([, q]) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(String(q))) === jourJ).map(([id]) => id));
    const verifiees = new Set((await k.base.lire('qg_relances', { statut: 'ouverte' })).filter((x) => auj.has(String(x.notion_id || x.id))).map((x) => String(x.id))); // RET3 : id du cœur sans copie Notion
    const { preparerRelancesDues } = await import('./_coeur/relancesDues.js');
    bilan.brouillons = await preparerRelancesDues(k, { aujourdhui: jourJ, verifiees, inventaireDu, maintenant, finA: Date.now() + budgetBrouillons }).catch((e) => ({ erreur: e.message }));
  }
  if (journal && (bilan.fermees.length || bilan.taches.length)) {
    const { noterJournal } = await import('./_coeur/guichetProd.js');
    await noterJournal({ type: 'Activité', titre: `Rattrapage des attentes : ${bilan.fermees.length} fermée(s) seule(s), ${bilan.taches.length} tâche(s), ${bilan.questions.length} question(s)`, resume: court([...bilan.fermees.map((x) => 'fermée : ' + x), ...bilan.taches.map((x) => 'tâche : ' + x), ...bilan.questions.map((x) => 'question : ' + x)].join('\n'), 1900) }).catch(() => {});
  }
  if (bilan.fermees.length || bilan.cochees.length || bilan.taches.length) console.log('fermeture auto :', JSON.stringify(bilan));
  return bilan;
}

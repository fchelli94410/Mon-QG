// Outils de gestion FCI, Chelsy Invest et Compta perso (20/11, demande de Franck : « dans la même optique que l'outil LMNP »).
// Même moteur que l'outil LMNP : une liste fixe des documents attendus (le « catalogue »), comparée à OneDrive (lecture seule).
// Un document compte pour une période si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.
// Aucun calcul par l'IA : uniquement des règles écrites ici. Premier bloc = l'écran « Ce qui manque » ; les chiffres viendront ensuite.

import { porteEcriture } from './_porte.js'; // 05/12 (SEC1, ST2)
import { raisonSource, refuserStatutSaisi, raisonEmpreinte, montantDansPiece, clePiece, enFile, noteProuvee, noteAFaireVoir, chiffresDePerso, traiteParNote, chiffresARelire, chiffresAFaireVoir } from './_verite.js';
export { noteProuvee, noteAFaireVoir, chiffresDePerso, chiffresARelire, chiffresAFaireVoir }; // règles V1 des chiffres notés (api/_verite.js)
export { enFile }; // file d'attente commune (api/_verite.js) // 06/12 (V1, V2) : règle de vérité commune
import { notion, config, toItem, withRetry } from './_lib.js';
import { openRelances } from './_relances.js';
import { autocontroleGestion } from './_autocontrole.js';
import { GESTION as CONFIG_GESTION, PERSO } from './_config.js';
import { appliquerFiches, fichesPour, messageFiches } from './_pieces.js'; // 05/12 (COL2) : papiers des sociétés et du perso lus par leur contenu
import { classerParRegle, regleDepuisDecision } from './_boite_arrivee.js'; import { retirerDoublons } from './_doublons.js'; // 06/12 (COL19) // 05/12 (COL4) : réponse retenue par fournisseur
import { cases, docDeLAnnee, appliquerDecisions, nonReconnus, fichiersDe, g, cheminApi, aujourdhuiParis, dateDuNom, anValide, lireJsonStrict, EXCLU, trouverAilleurs, marquerAilleurs, periodeDuDocument, anneesDemandees } from './_lmnp.js';

const G = 'https://graph.microsoft.com/v1.0';
// 04/12 : sociétés, groupes, dossiers OneDrive et documents attendus (FCI, Chelsy Invest, perso, sociétés en contrôle) :
// config/gestion.json (décision de Franck : n'importe quelles sociétés et quels chiffres, sans toucher au code). Format : docs/CONFIGURATION.md.
export const SOCIETES = CONFIG_GESTION.societes;

// ---------- Règles (pures, testables) ----------
const p2 = (n) => String(n).padStart(2, '0');
const finMois = (an, m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`;
// Année des revenus d'un justificatif « apres » (IFU, attestations) : 20/11 (audit), le robot du tri des mails
// nomme ces papiers à la date de RÉCEPTION (« 2026-03-10 - IFU (relevé fiscal) revenus 2025 - … »).
//   « revenus AAAA » dans le nom → AAAA ; nom daté avec un mois, reçu au plus tard à la limite (mois « apres ») → année précédente ;
//   sinon l'année du nom (« 2025 - IFU … » = revenus 2025).
const dateModifIso = (iso) => (/^20\d\d-\d\d-\d\d/.test(String(iso || '')) ? { an: +iso.slice(0, 4), mois: +iso.slice(5, 7), jour: +iso.slice(8, 10) } : null);
// 04/12 (audit 2) : règle unique periodeDuDocument (_lmnp_dates.js) : année citée (« revenus 2025 », « cotisations 2025 », une seule
// année) d'abord, puis la date (reçu au plus tard fin du mois « apres » → année précédente) ; plus de règle à part ici.
export function anneeRevenus(f, apres) {
  const sorte = { freq: 'an', apres };
  const n = dateDuNom(f.nom);
  const p0 = periodeDuDocument(f.nom, n, sorte, 'nom');
  if (n || p0) return p0 ? p0.annee : null;
  // 20/11 (contre-audit) : sans date dans le nom, rangé dans « Revenus AAAA » → revenus AAAA
  const dos = /\bRevenus (20\d\d)\b/.exec(String(f.dossier || ''));
  if (dos) return +dos[1];
  const m = f.pour ? dateModifIso(f.modifie) : null;
  const p1 = m ? periodeDuDocument(f.nom, m, sorte, 'modif') : null;
  return p1 ? p1.annee : null;
}
// Période d'un fichier pour « à classer » : même règle que les cases (revenus « apres » : anneeRevenus, dossier « Revenus AAAA » compris)
const periodeGestion = (nom, d, doc, f) => {
  if (!doc.apres) return periodeDuDocument(nom, d, doc, dateDuNom(nom) ? 'nom' : 'cite');
  const a = anneeRevenus({ ...f, pour: undefined }, doc.apres);
  return a === null ? null : { annee: a };
};
// Cases d'un document : moteur LMNP, plus « apres » (document des revenus d'une année, reçu l'année suivante)
// et « siDossier » ([dossier, nom]) : dans un dossier dont le chemin dit déjà le bien, un nom plus court suffit
export function casesGestion(doc, fichiers, an, auj) {
  doc = docDeLAnnee(doc, an); // 05/12 (audit 16, m2) : même document de l'année que cases() et « à classer »
  if (doc.absent) return [];
  if (doc.siDossier) {
    const [reD, reN] = doc.siDossier;
    fichiers = fichiers.map((f) => (!f.pour && reD.test(String(f.dossier || '').normalize('NFC')) && reN.test(f.nom) && !EXCLU.test(f.nom) ? { ...f, pour: doc.id } : f));
  }
  if (!doc.apres) return cases(doc, fichiers, an, auj);
  const limite = finMois(an + 1, doc.apres);
  const t = fichiers.filter((f) => (f.pour === doc.id || (!f.pour && doc.mots.test(f.nom) && !EXCLU.test(f.nom))) && anneeRevenus(f, doc.apres) === an);
  const base = { periode: String(an), libelle: `revenus ${an}` };
  if (t.length) return [{ ...base, etat: 'ok', fichiers: t.map((f) => ({ nom: f.nom, lien: f.lien })) }];
  return [{ ...base, limite, etat: auj <= limite ? 'a_venir' : 'manque' }];
}
// Chemins lus pour un groupe ; avec docs = true, aussi les dossiers propres à certains documents (doc.dossiers)
export const cheminsGroupe = (gr, an, docs = false) => [...gr.dossiers, ...(docs ? gr.docs.flatMap((d) => d.dossiers || []) : [])].map((d) => (typeof d === 'function' ? d(an) : d));
const docDe = (soc, gid, did) => { const gr = soc.groupes.find((x) => x.id === gid); return !!(gr && gr.docs.some((d) => d.id === did)); };
// Décision de Franck sur un document manquant (doc|<groupe>|<doc>|<période>) ou un fichier non reconnu (fic|<id>) ;
// 20/11 (audit) : le groupe et le document visés doivent exister (dans la société si elle est donnée, sinon dans l'une d'elles)
export function decisionGestionValide(cle, decision, soc = null) {
  cle = String(cle || ''); decision = String(decision || '');
  const existe = (gid, did) => (soc ? [soc] : Object.values(SOCIETES)).some((x) => docDe(x, gid, did));
  // 20/11 : « depose » (mis dans A TRAITER) depuis le mode « On en est où ? », comme l'outil LMNP
  // 04/12 (audit) : chiffres permis dans l'id du groupe (décisions sur les3m, les5fantastiques refusées)
  const m = /^doc\|([a-z0-9]+)\|([a-z0-9]+)\|[\w-]+$/i.exec(cle);
  if (m) return /^(sansobjet|introuvable|depose)$/.test(decision) && existe(m[1], m[2]);
  // 05/12 (COL5) : un débit de la banque tranché (raison écrite : « sans facture : … », « perso », « papier : … »)
  // 06/12 (COL12) : + une entrée d'argent tranchée, clé terminée par « |c » (2e, 3e entrée identique du jour : « |c2 », « |c3 »)
  if (/^banque\|\d{6}\|\d{4}-\d\d-\d\d\|\d+\.\d\d(\|c([2-9]|[1-9]\d)?)?$/.test(cle)) return decision.trim().length >= 3 && decision.length <= 160 && (!soc || ['fci', 'chelsy'].includes(/** @type {any} */ (soc).id));
  if (/^fic\|[\w!.-]{4,200}$/.test(cle)) {
    if (decision === 'ignore' || decision === 'doublon' || decision === 'suivre') return true; // 05/12 (COL4) : doublon = ce fichier seul, rien appris
    const v = /^([a-z0-9]+)\|([a-z0-9]+)$/i.exec(decision);
    return !!v && existe(v[1], v[2]);
  }
  return false;
}
// 04/12 (3 trous du pointage, après la demande à Fideliance du 1GB déjà connu) : avant de dire « manquant »,
//   1) l'information est-elle déjà connue ? (doc.connu = mot cherché dans les revenus de config/perso.json de l'année) → case reçue ;
//   2) l'a-t-on déjà demandée ? (mail envoyé qui cite le document, et la société, depuis le début de l'année) → « demandé à X le JJ/MM ».
//   Une case rouge sans demande est marquée « à demander » : Claude et l'écran savent qu'il faut la demander.
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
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
  const prouvees = notesDe.filter(noteProuvee);
  // valeur de perso.json : prouvée par une note du même montant, contredite par une note prouvée d'un autre montant
  const dePerso = (libelle, montant) => {
    if (prouvees.some((x) => x.montant === montant)) return avecTexte({ libelle, montant, source: src, prouve: true });
    const contraire = prouvees[0];
    if (contraire) return avecTexte({ libelle, montant: contraire.montant, source: contraire.source, prouve: false, conflit: { perso: montant, piece: contraire.montant, motif: `perso.json dit ${fr(montant)}, la pièce dit ${fr(contraire.montant)} (${contraire.source})` } });
    return avecTexte({ libelle, montant, source: src, prouve: false });
  };
  if (spec.cle) {
    const v = String(spec.cle).split('.').reduce((o, x) => (o && typeof o === 'object' ? o[x] : undefined), a);
    if (Number.isFinite(v)) return dePerso(spec.libelle || spec.cle, v);
  }
  const l = re && (Array.isArray(a.revenus) ? a.revenus : []).find((x) => x && re.test(String(x.libelle || '')) && Number.isFinite(x.montant));
  if (l) return dePerso(l.libelle, l.montant);
  const n = notesDe[0];
  if (!n) return null;
  // note prouvée qu'une lecture non prouvée a contredite (noterChiffreDans) : valeur prouvée montrée, à revérifier
  const conflit = noteProuvee(n) && n.conflit ? { motif: `valeur prouvée ${fr(n.montant)} (${n.source}), nouvelle lecture ${fr(n.conflit.montant)} sans preuve` } : null;
  return avecTexte({ libelle: n.libelle, montant: n.montant, source: n.source || 'noté par Claude', prouve: noteProuvee(n) && !conflit, ...(conflit ? { conflit } : {}), ...(noteAFaireVoir(n) ? { aFaireVoir: true } : {}) });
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
// date) est gardée ; autre montant → la valeur prouvée est gardée et le conflit noté (à revérifier). Une écriture prouvée remplace.
export function noterChiffreDans(notes, { an, cle, libelle, montant, source, relu, preuve, methode, a_faire_voir }, date) {
  const k = `annee${an}`;
  const meme = (x) => (cle ? x.cle === cle : String(x.libelle).toLowerCase() === String(libelle).toLowerCase());
  const tous = Array.isArray((notes || {})[k]) ? notes[k] : [];
  const nouvelle = { ...(cle ? { cle } : {}), libelle, montant, source: source || 'noté par Claude', date, relu: relu === true, ...(preuve ? { preuve } : {}), ...(methode ? { methode } : {}), ...(a_faire_voir ? { a_faire_voir: true } : {}) };
  const avant = tous.find((x) => x && meme(x) && noteProuvee(x));
  const l = tous.filter((x) => !meme(x));
  if (avant && !noteProuvee(nouvelle)) {
    const { conflit: _c, ...garde } = avant;
    l.push(avant.montant === montant ? { ...garde, libelle, ...(cle ? { cle } : {}) } : { ...avant, conflit: { montant, source: nouvelle.source, date } });
  } else l.push(nouvelle); // 05/12 (A09) ; 06/12 (V1) preuve, méthode
  const { _maj, ...reste } = notes || {};
  return { ...reste, [k]: l };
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
    return chiffres.every((c) => traiteParNote(notes, c.montant)) ? null : 'chiffres non vérifiés : à relire avec l’empreinte de la pièce';
  };
  return (fichiers || []).filter((f) => {
    if (!f || !/31 - Imp[ôo]ts/i.test(String(f.dossier || '')) || !DOC_IMPOT.test(String(f.nom || '')) || /locataire|copie|doublon/i.test(`${f.nom} ${f.dossier}`)) return false;
    if (!anDe(f) || !etatAn(anDe(f)) || vus.has(f.nom)) return false;
    vus.add(f.nom);
    return true;
  }).map((f) => ({ nom: f.nom, dossier: f.dossier, lien: f.lien, an: Number(anDe(f)), raison: etatAn(anDe(f)) }));
}
// Texte écrit par Franck dans un mail envoyé, sans l'historique cité en dessous (« De : », « From: », « Le … a écrit »)
// 04/12 (audit 3) : en-tête « Le mar. 4 nov. 2026 à 10:12, X <\nx@y.fr> a écrit : » coupé sur deux lignes (Gmail, Apple Mail)
// et lignes citées « > … » : retirés aussi
// 04/12 (audit 4, B) : coupé seulement sur un VRAI en-tête de citation (« Le » + jour de la semaine ou numéro du jour … « a écrit : »,
// éventuellement sur 2 lignes) ; « Le dossier FCI n'avance pas.\nVanessa a écrit … » est du texte écrit, gardé
const EN_TETE_FR = /Le\s+(?:(?:lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?,?\s+)?\d{1,2}(?:er)?[\s/.-][^\n]{2,160}(?:\n[^\n]{0,160})?\sa\s+[ée]crit\s*:/;
const EN_TETE_EN = /On\s+(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,?\s+|\d)[^\n]{3,160}(?:\n[^\n]{0,160})?\swrote\s*:/;
const COUPE_CITATION = new RegExp(`\\n\\s*(?:De\\s*:|From\\s*:|-{3,}|_{5,}|${EN_TETE_FR.source}|${EN_TETE_EN.source})`);
export const texteEcrit = (t) => String(t || '').split(COUPE_CITATION)[0]
  .split('\n').filter((l) => !/^\s*>/.test(l)).join('\n');
// 04/12 (audit 4, B) : signature retirée avant de lire les années et les sociétés citées (« Président — FCI SASU » sous une demande
// perso, « Tél. 06 20 26 14 15 ») : tout ce qui suit « -- », « Cordialement », « Bien à vous », « Sincères salutations »… (sauf un
// « PS » écrit après), et les lignes courtes de téléphone, SIRET ou titre (Président, Gérant…) qui ne demandent rien
const FIN_MAIL = /^\s*(?:--\s*|(?:tr[eè]s\s+|bien\s+)?cordialement\b.*|bien\s+(?:[àa]\s+(?:vous|toi)|amicalement)\b.*|sinc[eè]res\s+salutations\b.*|salutations\s+distingu[ée]es\b.*|(?:je\s+vous\s+prie\s+d.agr[ée]er|veuillez\s+agr[ée]er)\b.*)$/i;
const LIGNE_SIGNATURE = /(?:\+33|(?<!\d)0)\s?[1-9](?:[\s.-]?\d\d){4}(?!\d)|\bSIRE[NT]\b|\bRCS\b|^\s*(?:Pr[ée]sidente?|G[ée]rante?|Directeur|Directrice|PDG|CEO|DG|Associ[ée]e? unique)\b/i;
export function sansSignature(t) {
  const l = String(t || '').split('\n');
  const i = l.findIndex((x) => FIN_MAIL.test(x));
  const ps = i >= 0 ? l.findIndex((x, k) => k > i && /^\s*P\.?\s?S\.?\b/i.test(x)) : -1;
  const garde = i < 0 ? l : [...l.slice(0, i), ...(ps > 0 ? l.slice(ps) : [])];
  return garde.filter((x) => !(x.trim().length <= 80 && LIGNE_SIGNATURE.test(x) && !VERBE_DEMANDE.test(sansAcc(x)))).join('\n');
}
// 04/12 (audit) : date d'un mail (quand en UTC) en date de Paris (un mail du 1er janvier 0 h 30 était daté du 31 décembre)
// 06/12 (lenteur de nuit) : un seul format créé (avant : un Intl.DateTimeFormat neuf par mail et par case, des millions d'appels)
const FMT_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });
export function jourParis(quand) {
  const s = String(quand || '');
  if (!/T\d\d:/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s.slice(0, 10) : FMT_PARIS.format(d);
}
const MOIS_MAIL = ['janvier', 'fevrier', 'mars', 'avril', '(?<![a-z])mai(?![a-z])', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
// 04/12 (audit) : réponse (RE:, « merci bien reçu ») ou transfert : une demande seulement si le texte écrit demande quelque chose
// 04/12 (audit 5, m1) : impératif compris (« Envoyez-moi », « Transmettez-moi », « Adressez-nous », « Faites-moi parvenir ») ;
// lu sur le texte écrit seul (sans citation ni signature), donc une signature ou un mail cité ne déclenche rien
const VERBE_DEMANDE = /envoyer|transmettre|peux[- ]tu|pouvez[- ]vous|pourrais[- ]tu|pourriez[- ]vous|merci de|besoin|manque|demande|\b(?:envoyez|transmettez|adressez|renvoyez|communiquez)\b|\b(?:envoie|transmets|adresse|renvoie)-(?:moi|nous)\b|\b(?:faites|fais)[- ](?:moi|nous)[- ]parvenir\b/;
// 06/12 (lenteur de nuit : « ce qui manque participations » à 20 s, contrôle raté 9 fois sur 10) : chaque case en manque relisait
// TOUS les mails envoyés de l'année (citation, signature, accents, date de Paris refaits à chaque fois : ~3 000 mails × 50 cases).
// Ce qui ne dépend que du mail est calculé une fois par mail (WeakMap : oublié avec la liste) ; les règles et le résultat sont les mêmes.
const LU_MAIL = new WeakMap();
function mailLu(e) {
  let x = LU_MAIL.get(e);
  if (x) return x;
  const dest = String(e.personnes || '').split(',').map((v) => v.trim()).filter(Boolean).slice(1);
  const avecSignature = texteEcrit(e.texte).split('\n').filter((l) => !/^\s*Pi[èe]ces? jointes?\s*:/i.test(l)).join('\n');
  const ecrit = sansSignature(avecSignature);
  const t = `${e.titre || ''} ${ecrit}`.replace(/\s+/g, ' ');
  x = { jour: jourParis(e.quand), aSoi: !dest.length || dest.every((v) => /chelli|altedis/i.test(v)), ecrit,
    reponseSansDemande: /^\s*(?:RE|TR|Fwd?|AW|WG)\s*:/i.test(String(e.titre || '')) && !VERBE_DEMANDE.test(sansAcc(ecrit)), t, tSans: sansAcc(t), annees: new WeakMap() };
  LU_MAIL.set(e, x);
  return x;
}
export function demandeDe(doc, c, envois, entite) {
  if (!doc || !c || !(c.etat === 'manque' || c.etat === 'introuvable') || !Array.isArray(envois) || !envois.length) return null;
  const re = doc.mail || doc.mots;
  if (!(re instanceof RegExp) || String(re) === '/./') return null;
  // 04/12 : un papier qui n'existe qu'après la fin de l'année (approbation, greffe, attestation annuelle) ne se demande
  // qu'à partir de l'année suivante (un mail de mars 2025 parlait de l'attestation 2024, pas de celle de 2025)
  // 04/12 (audit) : idem pour les papiers de l'exercice (freq an-1 : bilan, FEC, compte courant), période = exercice
  const periode = String(c.periode || '');
  const y = (Number(periode.slice(0, 4)) || 0) + (doc.apres || doc.cloture || doc.freq === 'an-1' ? 1 : 0);
  // 04/12 (audit) : papier du mois : le mail doit citer le mois (nom ou MM/AAAA) et dater d'après le début du mois
  const mm = /^\d{4}-\d\d$/.test(periode) ? periode.slice(5, 7) : null;
  const reMois = mm ? new RegExp(`${MOIS_MAIL[Number(mm) - 1]}|(?<!\\d)0?${Number(mm)}[/.-](?:${periode.slice(0, 4)}|${periode.slice(2, 4)})(?!\\d)|${periode}`) : null;
  const debut = mm ? `${periode}-01` : `${y}-01-01`;
  // 04/12 (audit 2) : papier du mois : mail envoyé avant le même mois de l'année suivante (« relevé de janvier » en février 2026
  // parle de janvier 2026, pas de janvier 2025)
  const fin = mm ? `${Number(periode.slice(0, 4)) + 1}-${mm}-01` : null;
  const anPeriode = Number(periode.slice(0, 4)) || null;
  const m = envois.find((e) => {
    if (!e || typeof e !== 'object') return false;
    const x = mailLu(e);
    if (x.jour < debut || (fin && x.jour >= fin)) return false;
    // un mail envoyé à soi-même (note, pense-bête) n'est pas une demande
    if (x.aSoi) return false;
    // 04/12 (audit) : la ligne « Pièces jointes : … » ajoutée par la mémoire = Franck ENVOIE le papier, pas une demande
    // 04/12 (audit 4, B) : signature retirée (années, sociétés citées, mots du papier lus sur le texte de la demande seul)
    if (x.reponseSansDemande) return false;
    // 04/12 : texte mis sur une ligne (« (?=.*urssaf)(?=.*attestation) » ne voyait pas les 2 mots sur 2 lignes) et sans accents
    const t = x.t;
    if (reMois && !reMois.test(x.tSans)) return false;
    // 04/12 (audit 2) : année citée dans le mail (même règle que les noms de fichiers) : un mail qui ne cite que d'autres années
    // (« liasse 2024 » en juin 2026) n'est pas la demande du papier de l'exercice 2025
    // 04/12 (audit 3) : seulement les années collées aux mots du papier (« bilan 2024 », « revenus 2025 »), jamais une année
    // ailleurs dans le mail (vœux, échéance « avant le 15 mai 2026 », « ma demande du 4 novembre 2026 », signature)
    // 04/12 (audit 4, B) : refus seulement si une année est collée aux mots de CE papier (doc.mail / doc.mots) et donne une autre
    // période (mêmes règles que les noms, exceptions par document : « PV de l'AGO 2026 » = exercice 2025) ; toute autre année
    // (« pour ma déclaration d'impôts 2026 », montant « 2040 € », signature) est ignorée
    // 06/12 : mots du papier testés avant les années (même résultat : les deux doivent passer), années gardées par document
    if (!(re.test(t) || re.test(x.tSans))) return false;
    // 04/12 (audit) : la société testée sur le texte brut ET sans accents (« CI » en majuscules ne se voyait pas en minuscules)
    // 04/12 (audit 5, M2) : la société visée se lit sur le titre et le texte écrit seuls, jamais dans la signature (« Président
    // FCI SASU » sous une demande pour Chelsy ne marque rien côté FCI)
    if (entite && !(entite.test(t) || entite.test(x.tSans))) return false;
    if (anPeriode) {
      let a = x.annees.get(doc);
      if (!a) { a = anneesDemandees(`${e.titre || ''}\n${x.ecrit}`, doc); x.annees.set(doc, a); }
      if (a.length && !a.includes(anPeriode)) return false;
    }
    return true;
  });
  if (!m) return null;
  const a = String(m.personnes || '').split(',').map((x) => x.trim()).filter(Boolean).slice(1).join(', ');
  return { date: jourParis(m.quand), a, objet: m.titre || '', lien: m.lien || null };
}
// 04/12 (attestation Urssaf demandée à Fideliance alors qu'elle se télécharge sur urssaf.fr) : demande au mauvais endroit
export function malAdresse(doc, d, comptable) {
  if (!d) return null;
  if (doc.collecte === 'toi') return `ce papier se récupère toi-même : ${doc.ou || '?'}`;
  if (doc.collecte === 'comptable' && comptable instanceof RegExp && !comptable.test(sansAcc(d.a))) return `demandé à ${d.a || '?'}, pas au comptable`;
  return null;
}
export function marquerConnuEtDemande(doc, c, an, envois, entite, perso = PERSO, comptable = null) {
  if (c.etat === 'manque' || c.etat === 'introuvable' || c.etat === 'a_venir') {
    const v = valeurConnue(doc, an, perso);
    if (v && v.prouve) return { ...c, etat: 'ok', connu: v, fichiers: [{ nom: `${v.texte} (déjà connu)`, lien: null }] };
    // 06/12 (V1) : preuve contraire (perso.json ou nouvelle lecture) : « à revérifier » (rouge), les deux valeurs dites
    if (v && v.conflit && c.etat === 'manque') return { ...c, etat: 'a_reverifier', connu: v, motif: `à revérifier : ${v.conflit.motif}` };
    // 06/12 (V1) : scan sans texte : décision « illisible, à faire voir à Franck »
    if (v && v.aFaireVoir && c.etat === 'manque') return { ...c, etat: 'a_verifier', connu: v, motif: `illisible, à faire voir à Franck : ${v.texte} lu sur un scan sans texte` };
    // 06/12 (V1) : note libre (sans pièce à empreinte relue) : jamais verte ; connue, donc jamais « à demander »
    if (v) return c.etat === 'manque' ? { ...c, etat: 'a_verifier', connu: v, motif: `non vérifié : ${v.texte} noté sans preuve (pièce avec empreinte, relue)` } : c;
    // 05/12 (audit 9) : chiffre peut-être déjà noté, mais notes illisibles → « à vérifier », jamais « manque / à demander »
    if (doc.connu && perso && /** @type {any} */ (perso)._notesNonLues && c.etat === 'manque') return { ...c, etat: 'a_verifier', motif: 'à vérifier (notes non lues)' };
  }
  if (c.etat !== 'manque') return c;
  const d = demandeDe(doc, c, envois, entite);
  const mal = malAdresse(doc, d, comptable);
  return d ? { ...c, demande: d, ...(mal ? { malAdresse: mal } : {}) } : { ...c, aDemander: true };
}
// 05/12 (COL12) : la banque juge aussi les entrées d'argent. doc.banque = { releve: expression du nom du relevé, op?: expression
// du libellé qui exige le papier (coupons, dividendes) }. Une case « à vérifier » d'un mois couvert par un relevé lu :
// - sans « op » (le relevé est lui-même le papier) : ok, couverte par ce relevé ;
// - avec « op » : une opération de ce mois qui répond → le papier est exigé (manque) ; aucune → sans objet, preuve = le relevé.
// Mois non couvert ou relevé illisible : la case reste « à vérifier » (jamais deviné).
/** @param {any} doc @param {any[]} cs @param {any[] | null | undefined} releves [{ nom, lien, du, au, operations }] */
export function jugerParBanque(doc, cs, releves) {
  if (!doc.banque || !Array.isArray(releves) || !releves.length) return cs;
  const fr = (d) => d.split('-').reverse().join('/');
  return cs.map((c) => {
    if (c.etat !== 'a_verifier' || !/^\d{4}-\d{2}$/.test(String(c.periode))) return c;
    const debut = `${c.periode}-01`, [a, m] = c.periode.split('-').map(Number);
    const fin = `${c.periode}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;
    // couvert : le relevé part d'avant le 1er du mois et va au moins jusqu'à sa fin (ancien solde au 31.07 → août couvert)
    const r = releves.find((x) => x && x.du && x.au && x.du < debut && x.au >= fin);
    if (!r) return c;
    const preuve = `relevé « ${r.nom} » (du ${fr(r.du)} au ${fr(r.au)})`;
    if (!doc.banque.op) return { ...c, etat: 'ok', banque: true, motif: `couvert par le ${preuve}`, fichiers: [{ nom: r.nom, lien: r.lien || null }] };
    const ops = (r.operations || []).filter((o) => String(o.date).slice(0, 7) === c.periode && doc.banque.op.test(o.libelle));
    if (ops.length) return { ...c, etat: 'manque', banque: true, motif: `exigé : ${ops.map((o) => `${o.libelle} ${Number(o.montant).toFixed(2).replace('.', ',')} € le ${fr(o.date)}`).join(' ; ')} sur le ${preuve}` };
    return { ...c, etat: 'ok', decision: 'sansobjet', banque: true, motif: `sans objet : aucun mouvement de ce type sur le ${preuve}` };
  });
}
// État d'une société à partir des fichiers déjà lus (pur, testable) : lus = Map(chemin → { fichiers, absent })
export function etatDepuisFichiers(soc, lus, an, auj, decisions = {}, partout = [], envois = [], perso = PERSO, fiches = /** @type {Map<string, any> | null} */ (null), banque = /** @type {Map<string, any[]> | null} */ (null)) {
  // 26/11 : une case rouge est d'abord cherchée dans tout OneDrive (nom qui cite la société, mêmes mots, même période)
  const entite = soc.id === 'perso' ? /finances personnelles|perso/ : soc.attendu;
  const de = (chemins) => chemins.flatMap((c) => (lus.get(c) || {}).fichiers || []);
  const tous = de([...lus.keys()]);
  // « À classer » : un fichier reconnu par un document de N'IMPORTE QUEL groupe de la société n'est pas à classer
  const docsSociete = soc.groupes.flatMap((gr) => gr.docs).filter((d) => String(d.mots) !== '/./');
  const groupes = soc.groupes.map((gr) => {
    const chemins = cheminsGroupe(gr, an);
    const classe0 = (f) => { const v = decisions[`fic|${f.id}`]; return v && v.startsWith(gr.id + '|') ? { ...f, pour: v.slice(gr.id.length + 1) } : f; };
    // 05/12 (COL2, COL4) : choix de Franck d'abord, puis sa règle apprise par fournisseur, puis la fiche sûre du contenu (bien = société:groupe)
    const docsGr = gr.docs.map((d) => docDeLAnnee(d, an)).filter((d) => !d.absent);
    const classe = (f) => (fiches ? appliquerFiches([classerParRegle(classe0(f), fiches.get(f.id), gr.id, decisions, docsGr)], fiches, `${soc.id}:${gr.id}`, docsGr)[0] : classe0(f));
    const unique = (liste) => { const vus = new Set(); return liste.filter((f) => !f.id || (!vus.has(f.id) && vus.add(f.id))); };
    // fichiers du groupe + fichiers classés par Franck dans ce groupe, où qu'ils soient rangés (« C'est quel document ? »)
    const classes = tous.filter((f) => String(decisions[`fic|${f.id}`] || '').startsWith(gr.id + '|'));
    const fichiers = unique([...de(chemins), ...classes]).map(classe);
    const autres = gr.docs.filter((d) => String(d.mots) !== '/./');
    // 04/12 (audit) : la société du groupe d'abord (Chelsy hors « sci » : chelsy/CI seulement, pas les SCI détenues)
    const entiteGr = soc.id === 'perso' ? entite : gr.attendu || soc.attendu;
    // perso : un mail qui cite une société (FCI, Chelsy, participations) n'est pas une demande pour les impôts perso
    const entiteMails = soc.id === 'perso' ? (soc.horsMails ? { test: (t) => !soc.horsMails.test(t) } : null) : gr.attendu || soc.attendu;
    const docs = gr.docs.map((d0) => {
      const doc = docDeLAnnee(d0, an); // 05/12 (audit 16, m2) : document de l'année partout (cases, décisions, demandes, ligne)
      let fs = fichiers;
      // dossiers propres au document (ex. factures Fideliance de Chelsy Invest dans 224)
      // dossiersMots : filtre des fichiers venus de ces dossiers seulement (ex. dans 211 Juridique, seules les décisions sur les comptes)
      if (doc.dossiers) fs = unique([...fs, ...de(doc.dossiers.map((d) => (typeof d === 'function' ? d(an) : d))).filter((f) => !doc.dossiersMots || f.pour || doc.dossiersMots.test(f.nom)).map(classe)]);
      // « tout fichier » (factures du mois) : sauf ceux reconnus ou classés comme un autre document du groupe (un Navigo n'est pas la note du mois)
      if (String(doc.mots) === '/./') fs = fs.filter((f) => (f.pour ? f.pour === doc.id : !autres.some((d) => d.mots.test(f.nom))));
      const cs = jugerParBanque(doc, appliquerDecisions(gr.id, doc, casesGestion(doc, fs, an, auj), decisions, auj), banque && banque.get(doc.id))
        .map((c) => { const t = partout.length ? trouverAilleurs(doc, c, partout, entiteGr, casesGestion, auj) : null; return t ? marquerAilleurs(c, t) : c; })
        // 04/12 (audit 2) : doc.horsMails false (revenu de gérant FCI demandé à Fideliance) : la demande peut citer une société
        .map((c) => marquerConnuEtDemande(doc, c, an, envois, doc.horsMails === false ? null : entiteMails, perso, soc.comptable || null));
      return { id: doc.id, nom: doc.nom, freq: doc.apres ? 'an+1' : doc.freq, collecte: doc.collecte, ou: doc.ou || '', ...(doc.memeQue ? { memeQue: doc.memeQue } : {}), ...(doc.boite ? { boite: doc.boite } : {}), cases: cs };
    }).filter((d) => d.cases.length);
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat] = (compte[c.etat] || 0) + 1; // a_reverifier (V1) : clé ajoutée seulement s'il y en a
    // « À classer » : seulement là où chaque fichier doit être un document précis (pas le dossier des factures du mois)
    // 05/12 (audit 11, M1) : ailleurs (« sansClasser », factures du mois), seul un fichier reconnu SANS période y est signalé : jamais avalé
    // les dossiers propres d'un document (doc.dossiers) aussi : un fichier reconnu sans période n'y disparaît pas
    const ids = new Set(fichiers.map((f) => f.id));
    const propres = gr.docs.filter((d) => d.dossiers).flatMap((d) => de(d.dossiers.map((x) => (typeof x === 'function' ? x(an) : x))).filter((f) => !ids.has(f.id) && (!d.dossiersMots || d.dossiersMots.test(f.nom))).map(classe));
    const aClasser = [...nonReconnus(docsSociete, fichiers, an, decisions, { reconnusSeulement: !!gr.sansClasser || gr.docs.some((d) => String(d.mots) === '/./'), periode: periodeGestion, anneesCloses: {} }),
      ...nonReconnus(docsSociete, unique(propres), an, decisions, { reconnusSeulement: true, periode: periodeGestion, anneesCloses: {} })];
    return { id: gr.id, nom: gr.nom, gestion: gr.gestion, docs, compte, dossiersAbsents: chemins.filter((c) => (lus.get(c) || {}).absent), aClasser, aSuivre: fichiers.filter((f) => /^suivre\|/.test(String(decisions[`fic|${f.id}`] || ''))).map((f) => ({ nom: f.nom, dossier: f.dossier, depuis: String(decisions[`fic|${f.id}`]).slice(7) })) }; // COL4 : nouveau papier à suivre
  });
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const gr of groupes) { for (const k of Object.keys(gr.compte)) total[k] = (total[k] || 0) + gr.compte[k]; total.a_classer += gr.aClasser.length; }
  return { societe: soc.id, nom: soc.nom, titre: soc.titre, resume: soc.resume, couleur: soc.couleur, an, aujourdhui: auj, total, groupes };
}

// ---------- OneDrive ----------
// 04/12 (audit) : fichier des décisions : absent (404) → {} ; lecture en échec ou contenu illisible → erreur dite (plus {} en silence)
export async function lireDecisions(at, chemin, lire = g) {
  try {
    const d = await lire(at, cheminApi(chemin) + ':/content');
    if (d === null || d === undefined) return { decisions: {} };
    if (typeof d !== 'object' || Array.isArray(d)) return { decisions: {}, erreur: `${chemin} : décisions illisibles` };
    return { decisions: d };
  } catch (e) { if (e.reconnect) throw e; return { decisions: {}, erreur: `${chemin} : ${e.message}` }; }
}
// 04/12 (audit) : une décision sur un document « une fois » (…|unique) vaut pour toutes les années (la lettre de l'année prime)
export function decisionsAvecUniques(decisions, autresAnnees = []) {
  const d = { ...(decisions || {}) };
  for (const o of autresAnnees) for (const [k, v] of Object.entries(o || {})) if (/^doc\|.*\|unique$/.test(k) && !(k in d)) d[k] = v;
  return d;
}

// Tâches et relances Mon QG ouvertes qui attendent un document de cette société (l'outil ne dépend pas de la mémoire de Claude)
const DOC_ATTENDU = /attestation|facture|relev[ée]|\bavis\b|bilan|liasse|\bfec\b|\bpv\b|proc[èe]s.verbal|contrat|justificatif|certificat|kbis|statuts|\bifu\b|d[ée]claration|documents?/i;
async function attendusMonQG(soc) {
  const sortie = [];
  try {
    const d = await withRetry(() => notion(`data_sources/${config().dataSource}/query`, 'POST', {
      page_size: 100, filter: { and: [{ property: 'Archivé', checkbox: { equals: false } }, { property: 'Type', select: { equals: 'Tâche' } }] }
    }));
    for (const t of (d.results || []).map(toItem)) {
      const texte = `${t.title} ${t.detail || ''}`;
      if (soc.attendu.test(texte) && DOC_ATTENDU.test(texte) && !/lmnp/i.test(texte)) sortie.push({ titre: t.title, source: 'Tâche Mon QG', date: t.date ? String(t.date.start).slice(0, 10) : null, lien: t.url });
    }
  } catch (e) { sortie.push({ titre: 'Tâches Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  try {
    for (const r of await openRelances()) {
      const texte = `${r.dossier} ${r.contact || ''} ${r.projet || ''} ${r.notes || ''}`;
      if (soc.attendu.test(texte) && DOC_ATTENDU.test(texte)) sortie.push({ titre: r.dossier, source: `Relance (${r.contact || '?'})`, date: r.prochaine_relance, lien: r.lien });
    }
  } catch (e) { sortie.push({ titre: 'Relances Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  return sortie;
}

const caches = new Map(); // société|an → { t, data }
const CACHE_DECEMBRE = new Map(); // compte|année d'avant → { t, l } : relevé de décembre lu (COL20)
// 20/11 (audit) : Object.hasOwn → « __proto__ », « constructor », « toString » sont des sociétés inconnues (pas une erreur 500)
const societeDe = (id) => (typeof id === 'string' && Object.hasOwn(SOCIETES, id) ? SOCIETES[id] : null);
// 05/12 soir : chronomètre par étape (ms depuis le début), lu par le contrôle de nuit même quand l'écran est coupé (lenteur à trouver)
export const CHRONO = /** @type {Record<string, Record<string, number>>} */ ({});
// 06/12 : lecture des mails envoyés de l'année sortie dans api/_mails_envoyes.js (plafond de taille du fichier)
import { mailsEnvoyes, ENVOIS } from './_mails_envoyes.js';
export { mailsEnvoyes, ENVOIS };
/** 05/12 (COL12) : Map(doc.id → relevés décodés) pour les documents qui ont « banque » ; relevés pris parmi les fichiers déjà lus
 * @param {any} at @param {any} soc @param {number} an @param {Map<string, any>} lus @param {any} [lire] */
export async function relevesPourBanque(at, soc, an, lus, lire = null) {
  const banque = new Map(), erreurs = [];
  const docs = soc.groupes.flatMap((gr) => gr.docs).filter((d) => d.banque && d.banque.releve);
  if (!docs.length) return { banque, erreurs };
  const tous = [...lus.values()].flatMap((v) => (v && v.fichiers) || []);
  const texteDe = lire || (await import('./_compta.js')).texteDe;
  const { lireReleveCA, lireParLots, limiteReleves } = await import('./_releves.js');
  const decodes = new Map();
  const parDoc = docs.map((doc) => tous.filter((f, i, l) => /\.pdf$/i.test(f.nom) && String(f.nom).startsWith(String(an)) && doc.banque.releve.test(f.nom) && l.findIndex((x) => x.id === f.id) === i));
  // 06/12 (lenteur de nuit : « relevés (COL12) » jusqu'à 5 s) : chaque relevé lu une fois, 4 à la fois (avant : un par un) ;
  // même résultat, et un accès refusé (reconnect) remonte dans le même ordre qu'avant
  const aLire = parDoc.flat().filter((f, i, l) => l.findIndex((x) => x.id === f.id) === i);
  const lu = await lireParLots(aLire, 4, (f) => limiteReleves(() => texteDe(at, f)).then((t) => lireReleveCA(t, { an }), (e) => { if (e && e.reconnect) throw e; return { erreurs: [e.message] }; }));
  aLire.forEach((f, i) => {
    const x = lu[i];
    if (x.status === 'rejected') throw x.reason;
    const r = /** @type {any} */ (x.value);
    decodes.set(f.id, r.erreurs && r.erreurs.length && !r.du ? { erreur: `${f.nom} : ${r.erreurs[0]}` } : { nom: f.nom, lien: f.lien || null, du: r.du, au: r.au, operations: r.operations || [] });
  });
  for (const [k, doc] of docs.entries()) {
    const fs = parDoc[k];
    const liste = [];
    for (const f of fs) {
      const x = decodes.get(f.id);
      if (x.erreur) { if (!erreurs.includes(x.erreur)) erreurs.push(x.erreur); } else liste.push(x);
    }
    banque.set(doc.id, liste);
  }
  return { banque, erreurs };
}
// décisions du pointage (« Pointage décisions.json », clé « PayPal|date|montant » posée par decider_lmnp) ; tests : deps.decisionsLmnp.
// Fichier illisible : jugé sans elles (jamais plus vert), et c'est dit.
async function jugerPaypalPerso(at, an, depenses, pointage, lire, deps, annulees = []) {
  const d0 = deps.decisionsLmnp;
  const lireDec = d0 !== undefined ? async () => (typeof d0 === 'function' ? d0() : d0) : lire ? async () => ({}) : () => import('./_lmnp.js').then((m) => m.contenuJson(at, m.decisionsChemin(Number(an))));
  let erreur;
  const decisions = await Promise.resolve().then(lireDec).then((d) => {
    if (d === null || d === undefined) return {};
    if (typeof d !== 'object' || Array.isArray(d)) { erreur = 'décisions du pointage illisibles : dépenses PayPal jugées sans elles'; return {}; }
    return d;
  }, (e) => { if (e.reconnect) throw e; erreur = `décisions du pointage non lues (${e.message}) : dépenses PayPal jugées sans elles`; return {}; });
  // 06/12 (COL5, règle perso des dons) : reçus fiscaux de l'année (tests : deps.recusDons) ; dossier non lu = reçus « non vérifié »
  // (un appelant qui passe son propre `lire` doit passer aussi deps.recusDons : sinon dossier « non lu », dons « à justifier »)
  let recus = null, erreurRecus = null;
  if (depenses.some((d) => d.don)) {
    const r0 = deps.recusDons;
    const lireRecus = r0 !== undefined ? async () => (typeof r0 === 'function' ? r0() : r0) : lire ? async () => { throw new Error('dossier des reçus non lu'); } : () => import('./_banque_perso.js').then((m) => m.recusDonsOneDrive(at, Number(an)));
    recus = await Promise.resolve().then(lireRecus).then((x) => (Array.isArray(x) ? x : (erreurRecus = 'liste des reçus illisible', null)), (e) => { if (e.reconnect) throw e; erreurRecus = e.message; return null; });
  }
  const { jugerPaypal } = await import('./_paypal.js');
  return { ...jugerPaypal(depenses, { pointage, decisions, annulees, recus, erreurRecus, maintenant: deps.aujourdhui ? Date.parse(deps.aujourdhui + 'T12:00:00Z') : Date.now() }), ...(erreur ? { erreur } : {}) };
}
/** 06/12 : dépenses PayPal perso jugées (lignes de jugerPaypal) pour la note de frais FCI du robot (robots/depenses.mjs › ajouterPaypal) ;
 * relevé absent ou illisible : aucune ligne et l'erreur dite. */
export async function paypalJugees(at, an, lire = null, deps = {}) {
  const b = await debitsSociete(at, Object.values(SOCIETES).find((s) => s.id === 'perso'), an, new Map(), {}, lire, deps);
  const j = /** @type {any} */ (b.juge), pp = (j && j.paypal) || {};
  return { lignes: (pp.juge && pp.juge.lignes) || [], erreur: b.erreurs[0] || pp.erreur || (pp.juge && pp.juge.erreur) || (pp.juge ? null : `PayPal non jugé (${pp.etat || 'relevé absent'})`) };
}
const CONSIGNE_ENTREES = 'Chaque entrée de entrees.questions est une question obligatoire : demande à Franck ce que c’est (ou prouve-le sur un papier), puis decider_gestion avec cle = entrees.questions[].cle et la réponse.';
/** 05/12 (COL5) : débits des relevés de FCI ou Chelsy jugés contre les fichiers de la société ; null = pas de relevés configurés
 * @param {any} at @param {any} soc @param {number} an @param {Map<string, any>} lus @param {Record<string, string>} decisions @param {any} [lire] */
export async function debitsSociete(at, soc, an, lus, decisions, lire = null, deps = /** @type {{ paypal?: () => Promise<any>, aujourdhui?: string, decisionsLmnp?: any, recusDons?: any }} */ ({})) {
  // 06/12 (COL5 perso) : relevés perso déjà pointés par le robot LMNP ; on reprend son résultat (lire = contenu du pointage, tests)
  if (soc.id === 'perso') {
    if (!PERSO.releves) return { juge: null, erreurs: [] };
    let p;
    try { p = await (lire || (async (a, y) => ((m) => m.contenuJson(a, m.pointageChemin(Number(y))))(await import('./_lmnp.js'))))(at, an); } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; return { juge: null, erreurs: [`débits perso non jugés : pointage LMNP ${an} non lu (${/** @type {any} */ (e).message})`] }; }
    if (!p || !Array.isArray(p.lignes)) return { juge: null, erreurs: [`débits perso non jugés : pointage LMNP ${an} pas encore déposé (robot lmnp-pointage)`] };
    const { jugerDebitsPerso } = await import('./_banque_societe.js');
    const juge = jugerDebitsPerso(p, PERSO.releves, Date.now(), { attendue: true });
    // 06/12 (fin COL5 perso) : PayPal perso (relevé lu, à fournir ou non vérifié : api/_banque_perso.js) ; jamais vert sans relevé
    const bp = await import('./_banque_perso.js');
    const auj = deps.aujourdhui || aujourdhuiParis(), lirePaypal = () => bp.etatPaypal(an, { ...(lire ? { lister: async () => { throw new Error('lecture PayPal non fournie'); }, lire: async () => '' } : bp.paypalOneDrive(at, an)), aujourdhui: auj });
    const p0 = await (deps.paypal || (() => (lire ? lirePaypal() : bp.paypalPartage(an, lirePaypal))))().catch((e) => { if (e.reconnect) throw e; return { etat: 'non vérifié', erreur: `relevé PayPal non vérifié : ${e.message}` }; });
    // relevé de l'année N demandé à partir du 15/01/N+1 seulement : avant, jamais bloquant (Ligne d'arrivée, bilan de nuit)
    const paypal = { ...p0, du: auj >= bp.paypalDemandeLe(Number(an)) };
    // 06/12 (COL5, PayPal jugé) : dépenses de l'export CSV jugées avec le pointage et ses décisions (api/_paypal.js)
    // relecture du 06/12 : export sans nom de titulaire = preuve par le contenu (financements retrouvés), sinon « à vérifier » ;
    // relevé lu sans jugement (PDF) ou lignes illisibles : bloquant, comme sur la feuille
    let pp = /** @type {any} */ (paypal);
    if (Array.isArray(p0.depenses)) { pp.juge = await jugerPaypalPerso(at, an, p0.depenses, p, lire, deps, p0.annulees); delete pp.depenses; pp = (await import('./_paypal.js')).preuvePaypal(pp); } // dépenses gardées une fois (juge.lignes)
    const pj = !!(pp.juge && pp.juge.bloquant) || !!(pp.illisibles || []).length || (pp.etat === 'lu' && !pp.juge);
    return { juge: { ...juge, lignes: undefined, paypal: pp, bloquantDebits: juge.bloquant || pj, bloquant: juge.bloquant || pj || (pp.du && pp.etat !== 'lu'), consigne: juge.voirLmnp.aJustifier ? `${juge.voirLmnp.aJustifier} débit(s) des comptes perso à justifier dans l'outil LMNP (etat_lmnp, banque) : decider_lmnp accepte « perso ».` : undefined }, erreurs: [] };
  }
  const { FCI, CHELSY } = await import('./_config.js');
  const rcfg = /** @type {any} */ ({ fci: FCI, chelsy: CHELSY })[soc.id]?.releves;
  if (!rcfg) return { juge: null, erreurs: [] };
  const { relevesComptes, lireReleveCA } = await import('./_releves.js');
  const parCompte = await (lire || relevesComptes)(at, rcfg, an);
  const erreurs = [], operations = [], regles = [], couverture = [];
  for (const c of rcfg.comptes || [{ compte: rcfg.compte }]) {
    const l = parCompte[c.compte];
    regles.push(...(c.regles || []).map((r) => ({ ...r, comptes: [c.compte] })));
    if (!l) continue;
    if (!Array.isArray(l)) { erreurs.push(`débits non jugés (compte ${c.compte}) : ${l.erreur}`); continue; }
    for (const r of l) {
      const x = /** @type {any} */ (lireReleveCA(r.texte, { an }));
      if (!x.du) { erreurs.push(`${r.nom} : ${x.erreurs[0]} (débits non jugés)`); continue; }
      operations.push(...x.operations.map((o) => ({ ...o, compte: c.compte })));
      if (!(x.erreurs || []).length) couverture.push({ compte: c.compte, du: x.du, au: x.au }); // 06/12 (COL12) : mois couverts, pour « sans objet » ; COL20 : relevé aux lignes illisibles = pas couvert
    }
  }
  const { jugerDebitsSociete } = await import('./_banque_societe.js');
  const fichiers = [...lus.values()].flatMap((v) => (v && v.fichiers) || []).filter((f, i, t) => t.findIndex((y) => y.id === f.id) === i);
  // règles propres au compte d'abord (compte-titres), puis celles de la société
  const juge = jugerDebitsSociete({ operations, fichiers, regles: [...regles, ...(rcfg.regles || [])], decisions, attendue: true });
  // 06/12 (COL12) : les entrées d'argent aussi : reconnue = classée, inconnue = question obligatoire, mois vide = sans objet
  const { jugerEntrees } = await import('./_banque_entrees.js');
  const e = jugerEntrees({ operations, regles: [...regles, ...(rcfg.regles || [])], familles: (CONFIG_GESTION.entrees && CONFIG_GESTION.entrees.familles) || [], decisions, couverture });
  const entrees = { ...e, lignes: undefined, ...(e.questions.length ? { consigne: CONSIGNE_ENTREES } : {}) };
  // 06/12 (COL20) : débits par mois pour la case générique « Factures et justificatifs du mois », débits récurrents sans case
  // récurrence décembre → janvier : s'il y a des débits en janvier, le dernier relevé du compte principal de l'année d'avant est lu
  // (un seul PDF) ; ses débits de décembre, jugés par les règles seules, ne servent qu'à la paire décembre-janvier
  const principal = ((rcfg.comptes || [])[0] || { compte: rcfg.compte }).compte;
  let precedent = /** @type {{ debits: any[], lu: boolean, erreur?: string } | null} */ (null);
  if (operations.some((o) => o.sens === 'debit' && o.compte === principal && String(o.date).startsWith(`${an}-01`))) {
    precedent = { debits: [], lu: false };
    const av = Number(an) - 1;
    try {
      // 06/12 (revue COL20) : le relevé de décembre ne change plus ; gardé 6 h en mémoire (lecture OneDrive réelle seulement)
      const cleDec = `${principal}|${av}|${JSON.stringify(rcfg.dossier || '')}`;
      const c = lire ? null : CACHE_DECEMBRE.get(cleDec);
      const l = c && Date.now() - c.t < 6 * 3600000 ? c.l : (await (lire || relevesComptes)(at, rcfg, av, { dernier: true, seulPrincipal: true }))[principal];
      if (!Array.isArray(l)) precedent.erreur = l ? `relevé de décembre ${av} non lu : ${l.erreur}` : `relevé de décembre ${av} absent : récurrence décembre → janvier non vérifiée`;
      else if (!l.length) precedent.erreur = `relevé de décembre ${av} absent : récurrence décembre → janvier non vérifiée`;
      else {
        // revue COL20 : seul un relevé vraiment lu ET qui va jusqu'en décembre compte (scan illisible ou relevé de novembre = dit)
        const ops = [], lus = [];
        for (const r of l) { const x = /** @type {any} */ (lireReleveCA(r.texte, { an: av })); if (x.du) { lus.push({ nom: r.nom, au: String(x.au) }); ops.push(...x.operations.filter((o) => String(o.date).startsWith(`${av}-12`)).map((o) => ({ ...o, compte: principal }))); } }
        const finAu = lus.map((x) => x.au).sort().pop() || '';
        if (!lus.length) precedent.erreur = `relevé de décembre ${av} illisible (${l.map((r) => r.nom).join(', ')}) : récurrence décembre → janvier non vérifiée`;
        else if (finAu < `${av}-12`) precedent.erreur = `relevé de décembre ${av} absent (dernier relevé rangé : ${lus.map((x) => x.nom).join(', ')}, jusqu'au ${finAu}) : récurrence décembre → janvier non vérifiée`;
        else {
          precedent.lu = true;
          precedent.debits = jugerDebitsSociete({ operations: ops, fichiers: [], regles: [...regles, ...(rcfg.regles || [])], decisions }).lignes;
          if (!lire) CACHE_DECEMBRE.set(cleDec, { t: Date.now(), l });
        }
      }
    } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; precedent.erreur = `relevé de décembre ${av} non lu : ${/** @type {any} */ (e).message}`; }
  }
  const generique = (await import('./_case_generique.js')).resumeGenerique({ lignes: juge.lignes, operations, couverture, rcfg, docs: soc.groupes.flatMap((gr) => gr.docs), an, societe: soc.nom, maintenant: deps.aujourdhui ? Date.parse(deps.aujourdhui + 'T12:00:00Z') : Date.now(), precedent });
  return { juge: { ...juge, lignes: undefined, entrees, generique, bloquantDebits: juge.bloquant, bloquant: juge.bloquant || e.bloquant, consigne: juge.aJustifier.length ? 'Chaque débit « à justifier » : cherche son papier (chercher_document), sinon demande-le à Franck ; débit sans facture possible : decider_gestion avec cle = aJustifier[].cle et la raison prouvée.' : undefined }, erreurs };
}
/** @param {any} at @param {{ societe?: string, an?: any, frais?: boolean }} [opts] @returns {Promise<any>} */
export async function etatGestion(at, { societe, an, frais = false } = {}) {
  const soc = societeDe(societe);
  if (!soc) return { erreur: 'société inconnue' };
  const auj = aujourdhuiParis();
  if (an == null || an === '') an = Number(auj.slice(0, 4));
  else if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const cle = `${soc.id}|${an}`;
  const c = caches.get(cle);
  if (!frais && c && Date.now() - c.t < 5 * 60000) return { ...c.data, depuisCache: true };
  const chemins = [...new Set(soc.groupes.flatMap((gr) => cheminsGroupe(gr, an, true)))];
  const lus = new Map(), t0 = Date.now(), ch = CHRONO[soc.id] = {}, top = (k) => { ch[k] = Date.now() - t0; };
  // 06/12 (lenteur de nuit : « ce qui manque participations » à 20 s, contrôle raté 9 fois sur 10) : les lectures qui ne dépendent
  // pas l'une de l'autre (dossiers OneDrive, décisions, recherche partout, mails envoyés, chiffres connus, relevés des débits,
  // années passées) partent en même temps (avant : l'une après l'autre, 10 s d'attente avant tout calcul). Même résultat ;
  // le chronomètre donne l'heure d'arrivée de chaque lecture (ms depuis le début).
  const fini = (k, p) => p.finally(() => top(k));
  const pDossiers = fini(`dossiers OneDrive (${chemins.length})`, (async () => {
    for (let i = 0; i < chemins.length; i += 8) { // 05/12 soir : 8 dossiers OneDrive à la fois (4 : 8 à 12 s)
      const lot = chemins.slice(i, i + 8);
      const r = await Promise.all(lot.map((ch) => fichiersDe(at, ch).catch((e) => { if (e.reconnect) throw e; return { fichiers: [], erreur: e.message }; })));
      lot.forEach((ch, k) => lus.set(ch, r[k]));
    }
  })());
  // 04/12 (audit) : seul un fichier absent (404) vaut « aucune décision » ; une lecture en échec est dite (erreursLecture).
  // Les décisions « une fois » (…|unique) des autres années valent aussi pour celle-ci (comme decisionsCorrigees du LMNP).
  const erreursDecisions = [];
  const lireDec = (a) => lireDecisions(at, soc.decisions(a)).then((r) => { if (r.erreur) erreursDecisions.push(r.erreur); return r.decisions; });
  const pDec = fini('décisions et attendus', Promise.all([lireDec(an), Promise.all([an - 3, an - 2, an - 1, an + 1].map(lireDec)), attendusMonQG(soc)]));
  // 03/12 : une recherche « partout » qui échoue ne se tait plus (avant : .catch(() => []) → faux « introuvable » sans le dire)
  let partoutErreur = null;
  const pPartout = fini('recherche partout', import('./_souvenirs.js').then((m) => Promise.all([an, an + 1].map((a) => m.fichiersDesAnnees([a]))).then((l) => l.flat())).catch((e) => { partoutErreur = e.message; return []; }));
  // 04/12 : mails envoyés depuis le début de l'année (mémoire) pour savoir ce qui a déjà été demandé ; en échec, on le dit
  let envoisErreur = null, envoisCoupe = false;
  const pEnvois = fini('mails envoyés', mailsEnvoyes(an).then((r) => { envoisCoupe = r.coupe; return r.l; }, (e) => { envoisErreur = e.message; return []; }));
  // 05/12 (audit 9) : avant `.catch(() => ({}))` mis en cache → un chiffre déjà connu redevenait « à demander » pendant 5 min
  let notesErreur = null;
  const pNotes = fini('chiffres connus', import('./_souvenirs.js').then((m) => m.etatLire('chiffres_connus')).catch((e) => { notesErreur = (e && e.message) || 'erreur'; return {}; }));
  // relevés bancaires des débits (COL5) : ne dépendent pas des fichiers, lus pendant ce temps (perso : pointage LMNP, inchangé)
  const rcfg = soc.id === 'perso' ? null : await import('./_config.js').then((m) => /** @type {any} */ ({ fci: m.FCI, chelsy: m.CHELSY })[soc.id]?.releves);
  const pReleves = rcfg ? import('./_releves.js').then((m) => m.relevesComptes(at, rcfg, an)) : null;
  if (pReleves) pReleves.catch(() => {}); // attendu plus bas ; jamais de rejet « non suivi » si une autre lecture casse avant
  let erreursAnciens = null;
  const pAnciens = soc.id !== 'perso' ? null : import('./_souvenirs.js').then((m) => Promise.all([1, 2, 3, 4, 5].map((k) => m.fichiersDesAnnees([an - k])))).then((l) => l.flat()).catch((e) => { erreursAnciens = `avis d'impôt des années passées non vérifiés : ${e.message}`; return []; }); // audit 9
  const [, [decisionsAn, autresDec, attendus], partout, envois, notes] = await Promise.all([pDossiers, pDec, pPartout, pEnvois, pNotes]);
  const decisions = decisionsAvecUniques(decisionsAn, autresDec);
  const persoNotes = avecNotes(PERSO, notes, notesErreur);
  // 05/12 (COL2) : fiches d'identité des papiers (contenu lu la nuit) ; base non lue → classement par le nom seulement, et c'est dit
  const { fiches, erreur: fichesErreur } = await fichesPour([...lus.values()].flatMap((x) => ((x && x.fichiers) || []).map((f) => f.id))).catch((e) => ({ fiches: null, erreur: e.message }));
  const doublons = retirerDoublons(lus, fiches, decisions); // 06/12 (COL19) : même fournisseur, date et montant = compté une fois (cases et débits), l'autre signalé
  top('fiches des pièces');
  // 05/12 (COL12) : relevés bancaires des documents jugés par la banque (doc.banque), lus et décodés ; illisible = dit, case laissée « à vérifier »
  // 05/12 (COL5) : chaque débit des relevés de la société jugé (papier, décision ou « sans facture » prouvé par la règle)
  // 06/12 : les deux en même temps (lisent les fichiers sans les changer)
  const [{ banque, erreurs: erreursBanque }, { juge: jugeBanque, erreurs: erreursDebits }] = await Promise.all([
    fini('relevés (COL12)', relevesPourBanque(at, soc, an, lus)),
    fini('débits jugés (COL5)', debitsSociete(at, soc, an, lus, decisions, pReleves ? () => pReleves : null))
  ]);
  const data = /** @type {any} */ ({ ...etatDepuisFichiers(soc, lus, an, auj, decisions, partout, envois, persoNotes, fiches, banque), ...(jugeBanque ? { banque: jugeBanque } : {}), ...(doublons.length ? { doublons } : {}), fichesPieces: fichesErreur ? { nonLu: true, erreur: fichesErreur } : { lues: fiches ? fiches.size : 0 }, ...(fichesErreur ? { sourcesNonLues: [messageFiches(fichesErreur)], fiable: false } : {}), verifDemandes: { mails: envois.length, erreur: envoisErreur, ...(envoisCoupe ? { coupe: true } : {}) }, maj: new Date().toISOString(), attendus, verifPartout: { fichiers: partout.length, erreur: partoutErreur }, ...(notesErreur ? { verifNotes: { erreur: notesErreur } } : {}) });
  if (soc.id === 'perso') {
    const anciens = await /** @type {Promise<any[]>} */ (pAnciens);
    if (erreursAnciens) data.erreursLectureAnciens = erreursAnciens; // audit 9
    data.impotsNonLus = notesErreur ? [] : impotsNonLus([...partout, ...anciens], persoNotes); // notes non lues : « à lire » non calculable
    data.chiffresARelire = chiffresARelire(notes, PERSO); // 05/12 (faille A09) ; 06/12 (V1) : perso.json compris
    data.chiffresAFaireVoir = chiffresAFaireVoir(notes);
  }
  top('calcul et années passées');
  data.erreursLecture = [...lus.entries()].filter(([, v]) => v && v.erreur).map(([ch, v]) => `${ch} : ${v.erreur}`).concat(erreursDecisions, erreursBanque, erreursDebits, data.erreursLectureAnciens || []);
  delete data.erreursLectureAnciens;
  Object.assign(data, await import('./_case_generique.js').then((m) => m.appliquerCaseGenerique(data, jugeBanque && /** @type {any} */ (jugeBanque).generique, m.idsGeneriques(soc)))); // COL20 : jamais verte seule
  data.boites = await import('./_boites.js').then((x) => x.boitesDeLEcran(data, data.groupes, { an })).catch((e) => ({ etats: [], trous: [], erreur: e.message })); if (data.boites.erreur) data.erreursLecture.push(data.boites.erreur); // COL15 : boîte de facturation non lue = cases en manque « non vérifié », source dans boites.trous ; année close jamais touchée
  data.autocontrole = autocontroleGestion(data);
  // 05/12 (audit 9) : une source de vérité en panne (notes, recherche partout, mails envoyés) → pas de cache, relu au prochain appel
  if (!notesErreur && !partoutErreur && !envoisErreur && !fichesErreur && !data.erreursLecture.length) caches.set(cle, { t: Date.now(), data }); else caches.delete(cle);
  return data;
}
// 05/12 (faille A09) : un chiffre lu dans un document n'est sûr qu'après une seconde lecture indépendante (montant_relu).
// Sans seconde lecture : noté mais marqué « à relire » ; deux lectures différentes : refusé, rien n'est enregistré.
/** @param {Record<string, any>} notes */
/** Outil noter_chiffre : enregistre un chiffre lu dans une déclaration ou un avis (année des revenus) */
export async function noterChiffre(a, souvenirs = null) {
  await porteEcriture(); // 05/12 (SEC1, ST2) : pas d'écriture compta sans sauvegarde de moins de 26 h
  const an = anValide(a.an), montant = Number(String(a.montant ?? '').replace(/\s/g, '').replace(',', '.'));
  const libelle = String(a.libelle || '').trim().slice(0, 120), cle = String(a.cle || '').trim().slice(0, 60) || null;
  if (!an || !libelle || !Number.isFinite(montant)) return { erreur: 'il faut an (année des revenus), libelle et montant' };
  // 06/12 (V1, V2) : écriture sans source refusée ; aucun statut posé à la main
  const statut = refuserStatutSaisi(a);
  if (statut) return { erreur: statut };
  const source = String(a.source || '').trim().slice(0, 200);
  if (!source) return { erreur: 'écriture sans source refusée (V1) : donne le nom du document lu (source) et son empreinte (rendue par lire_piece_jointe)' };
  if (cle && !/^[a-z0-9]+(\.[a-z0-9]+)*$/i.test(cle)) return { erreur: 'cle illisible (ex. avis.avance, revenus.1GB)' };
  const relu = a.montant_relu == null || a.montant_relu === '' ? null : Number(String(a.montant_relu).replace(/\s/g, '').replace(',', '.'));
  if (relu != null && relu !== montant) return { erreur: `les deux lectures diffèrent (${montant} puis ${a.montant_relu}) : rien n'est noté ; relis le document une troisième fois` };
  const m = souvenirs || await import('./_souvenirs.js');
  // 06/12 (V1, relectures) : seule une pièce gardée par le serveur à une lecture RÉUSSIE (lire_piece_jointe, clé « piece_lue:… »,
  // lue seule) et lue sous le nom donné en source est acceptée. « Prouvé » seulement si le montant figure dans le texte de la
  // pièce : montant absent = refusé, rien n'est écrit ; scan sans texte = noté « illisible, à faire voir à Franck », jamais prouvé.
  let preuve = null, aFaireVoir = false;
  if (a.empreinte != null && a.empreinte !== '') {
    const e = String(a.empreinte).trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(e)) return { erreur: 'empreinte refusée : empreinte illisible (64 caractères hexadécimaux)' };
    let fiche;
    try { fiche = await m.etatLire(clePiece(e)); } catch (x) { return { erreur: `empreinte non contrôlée (pièce illisible : ${/** @type {any} */ (x).message}) : rien n'est noté, réessaie` }; }
    const r = raisonEmpreinte(fiche, e, source);
    if (r) return { erreur: `empreinte refusée : ${r}` };
    const dans = montantDansPiece(fiche, montant);
    if (dans === 'non') return { erreur: `montant ${montant} absent du texte de la pièce « ${source} » : rien n'est noté ; relis la pièce (montants lus : ${(fiche.montants || []).slice(0, 15).map((c) => (c / 100).toFixed(2)).join(', ')}${(fiche.montants || []).length > 15 ? '…' : ''})` };
    aFaireVoir = dans === 'sans texte';
    preuve = { type: 'piece', nom: source, empreinte: e, lu_le: fiche.le, texte: !aFaireVoir, montant_trouve: dans === 'oui' };
    if (raisonSource(preuve)) return { erreur: `empreinte refusée : ${raisonSource(preuve)}` };
  }
  const entree = { an, cle, libelle, montant, source, relu: relu != null, preuve, methode: relu != null ? 'double lecture' : 'lecture simple', a_faire_voir: aFaireVoir };
  const memeCle = (x) => x && (cle ? x.cle === cle : String(x.libelle).toLowerCase() === libelle.toLowerCase());
  // 04/12 (audit) : 3 chiffres notés en même temps se perdaient (lire-modifier-écrire) : file d'attente dans ce serveur,
  // puis relecture après écriture (autre serveur) : on recommence, 3 fois au plus, tant que le chiffre n'y est pas
  return enFile('chiffres', async () => {
    for (let essai = 0; essai < 3; essai++) {
      const avant = await m.etatLire('chiffres_connus');
      // 06/12 (V1, relectures) : une écriture non prouvée ne remplace jamais une valeur prouvée d'un autre montant : refusée
      const prouveeAvant = ((avant || {})[`annee${an}`] || []).find((x) => memeCle(x) && noteProuvee(x));
      const nouvelle = noterChiffreDans({}, entree, aujourdhuiParis())[`annee${an}`][0];
      if (prouveeAvant && prouveeAvant.montant !== montant && !noteProuvee(nouvelle)) return { erreur: `valeur prouvée ${prouveeAvant.montant} € (pièce « ${prouveeAvant.source} ») : une lecture sans preuve (${montant} €) ne la remplace pas ; si la pièce dit autre chose, donne sa source et son empreinte`, conflit: { prouve: prouveeAvant.montant, propose: montant } };
      await m.etatEcrire('chiffres_connus', noterChiffreDans(avant, entree, aujourdhuiParis()));
      const relue = await m.etatLire('chiffres_connus');
      if (chiffrePresent(relue, entree)) {
        for (const k of [...caches.keys()]) caches.delete(k);
        const gardee = ((relue || {})[`annee${an}`] || []).find(memeCle);
        const prouve = noteProuvee(gardee); // ce qui est vraiment gardé (preuve d'avant conservée pour le même montant)
        if (noteAFaireVoir(gardee)) return { ok: true, an, libelle, montant, cle, prouve: false, decision_proposee: 'illisible, à faire voir à Franck', consigne: 'Pièce sans texte (scan) : le chiffre ne peut pas être prouvé par Mon QG. Dis à Franck de le vérifier sur la pièce ; il n’est plus relancé à la relecture.' };
        const consigne = prouve ? null : !(gardee && gardee.relu) ? CONSIGNE_RELIRE : 'Chiffre gardé « non vérifié » (V1) : rappelle noter_chiffre avec source = nom de la pièce et empreinte rendue par lire_piece_jointe, sinon il ne met aucune case au vert.';
        return { ok: true, an, libelle, montant, cle, prouve, ...(gardee && gardee.relu ? { relu: true } : { a_relire: true }), ...(consigne ? { consigne } : {}) };
      }
    }
    return { erreur: 'chiffre pas enregistré (écritures en même temps) : réessaie' };
  });
}
/** Consigne de relecture (noter_chiffre, etat_gestion) : relire, source, empreinte. */
export const CONSIGNE_RELIRE = 'Relis chacun de ces chiffres dans son document (lire_piece_jointe) et rappelle noter_chiffre avec montant_relu, source = nom de la pièce lue et empreinte rendue par la lecture : sans empreinte, ou si le montant n’est pas dans le texte de la pièce, il reste « non vérifié ».';
export const chiffrePresent = (notes, { an, cle, libelle, montant }) => ((notes || {})[`annee${an}`] || [])
  .some((x) => x && (cle ? x.cle === cle : String(x.libelle).toLowerCase() === String(libelle).toLowerCase()) && x.montant === montant);
// 06/12 (2e relecture, COL12) : une décision sur une entrée (clé …|c, …|c2) garde le libellé de l'entrée (clé libelle|<clé>) :
// sans libellé, refusée ; jugerEntrees la remet en question si le relevé dit autre chose. null = pas une entrée.
export function libelleDecision(cle, libelle) {
  if (!/^banque\|.*\|c\d*$/.test(String(cle || ''))) return null;
  const l = String(libelle || '').trim();
  if (!l || l.length > 200) return { erreur: 'libellé de l’entrée obligatoire (banque.entrees.questions[].libelle)' };
  return { cle: `libelle|${cle}`, valeur: l };
}
/** 06/12 (COL4) : apprendre = faux → la règle du fournisseur n'est pas retenue (réponse sur un fichier à fiche douteuse) */
export async function deciderGestion(at, societe, an, cle, decision, { libelle = '', apprendre = true } = {}) {
  await porteEcriture(); // 05/12 (SEC1, ST2) : pas d'écriture compta sans sauvegarde de moins de 26 h
  const soc = societeDe(societe);
  if (!soc || !decisionGestionValide(cle, decision, soc)) return { erreur: 'décision illisible' };
  const lib = libelleDecision(cle, libelle);
  if (lib && lib.erreur) return { erreur: lib.erreur };
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const chemin = soc.decisions(an);
  const valeur = decision === 'depose' || decision === 'suivre' ? `${decision}|${aujourdhuiParis()}` : decision;
  // 04/12 (audit) : même file d'attente que noter_chiffre (2 réponses de Franck en même temps : l'une effaçait l'autre)
  return enFile(`decisions|${chemin}`, async () => {
    // 20/11 (audit) : seul un fichier absent permet de partir de zéro ; une lecture en échec refuse l'écriture (lireJsonStrict)
    const decisions = await lireJsonStrict(at, chemin);
    decisions[cle] = valeur;
    if (lib && lib.cle) decisions[lib.cle] = lib.valeur;
    // 05/12 (COL4) : la réponse sur un fichier est retenue pour son fournisseur (fichiers suivants rangés seuls)
    if (apprendre && /^fic\|/.test(cle)) { const { fiches } = await fichesPour([cle.slice(4)]).catch(() => ({ fiches: null })); const rg = regleDepuisDecision(cle, decision, fiches && fiches.get(cle.slice(4))); if (rg) decisions[rg.cle] = rg.valeur; }
    const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(decisions) });
    if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
    caches.delete(`${soc.id}|${an}`);
    return { ok: true };
  });
}

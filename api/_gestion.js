// Outils de gestion FCI, Chelsy Invest et Compta perso (20/11, demande de Franck : « dans la même optique que l'outil LMNP »).
// Même moteur que l'outil LMNP : une liste fixe des documents attendus (le « catalogue »), comparée à OneDrive (lecture seule).
// Un document compte pour une période si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.
// Aucun calcul par l'IA : uniquement des règles écrites ici. Premier bloc = l'écran « Ce qui manque » ; les chiffres viendront ensuite.

import { porteEcriture, avecVersion, enFile, anneesGestion } from './_porte.js'; // 05/12 (SEC1, ST2) ; 06/12 (V6) : période validée = motif + nouvelle version
import { raisonSource, refuserStatutSaisi, raisonEmpreinte, montantDansPiece, clePiece, noteProuvee, noteAFaireVoir, chiffresDePerso, chiffresARelire, chiffresAFaireVoir, poserStatuts } from './_verite.js';
import { valeurConnue, avecNotes, noterChiffreDans, impotsNonLus, valeursEnConflit, valeursAuChoix, proposerDans } from './_chiffres_connus.js'; // 06/12 : chiffres connus (V1), sortis pour la taille
export { valeurConnue, avecNotes, noterChiffreDans, impotsNonLus };
export { noteProuvee, noteAFaireVoir, chiffresDePerso, chiffresARelire, chiffresAFaireVoir }; // règles V1 des chiffres notés (api/_verite.js)
import { refuserHorsFormat, montantEnNombre } from './_formats.js'; // V8
import { notion, config, toItem, withRetry } from './_lib.js';
import { openRelances } from './_relances.js';
import { autocontroleGestion } from './_autocontrole.js';
import { GESTION as CONFIG_GESTION, PERSO, IDS_SOCIETES, PRENOM, RE_SOI } from './_config.js';
import { appliquerFiches, fichesPour, messageFiches } from './_pieces.js'; // 05/12 (COL2) : papiers des sociétés et du perso lus par leur contenu
import { classerParRegle, regleDepuisDecision } from './_boite_arrivee.js'; import { rangementsParFiche } from './_boite_classement.js'; import { retirerDoublons } from './_doublons.js'; // 06/12 (COL19) // 05/12 (COL4) : réponse retenue par fournisseur
import { cases, docDeLAnnee, appliquerDecisions, nonReconnus, anneeDossierDe, fichiersDe, g, cheminApi, aujourdhuiParis, dateDuNom, anValide, lireJsonStrict, EXCLU, trouverAilleurs, marquerAilleurs, periodeDuDocument, anneesDemandees } from './_lmnp.js';
const G = 'https://graph.microsoft.com/v1.0';
// 04/12 : sociétés, groupes, dossiers OneDrive et documents attendus (FCI, Chelsy Invest, perso, sociétés en contrôle) :
// config/gestion.json (décision de Franck : n'importe quelles sociétés et quels chiffres, sans toucher au code). Format : docs/CONFIGURATION.md.
export const SOCIETES = CONFIG_GESTION.societes;
/** 07/12 (relecture G4) : dernier exercice tenu par le cabinet (config/gestion.json › cabinet) */
export const CABINET = /** @type {any} */ (CONFIG_GESTION).cabinet || null;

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
export function anneeRevenus(f, apres, rattache) {
  const sorte = { freq: 'an', apres, ...(rattache ? { rattache } : {}) };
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
  const a = anneeRevenus({ ...f, pour: undefined }, doc.apres, doc.rattache);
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
  const t = fichiers.filter((f) => (f.pour === doc.id || (!f.pour && doc.mots.test(f.nom) && !EXCLU.test(f.nom))) && anneeRevenus(f, doc.apres, doc.rattache) === an);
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
  if (/^banque\|\d{6}\|\d{4}-\d\d-\d\d\|\d+\.\d\d(\|c([2-9]|[1-9]\d)?)?$/.test(cle)) return decision.trim().length >= 3 && decision.length <= 160 && (!soc || IDS_SOCIETES.includes(/** @type {any} */ (soc).id));
  // 07/12 (COL21) : facture en devise sans débit libre (déjà couvert ailleurs) fermée par Franck, raison écrite
  if (/^devise\|[\w!.-]{4,200}$/.test(cle)) return decision.trim().length >= 3 && decision.length <= 160 && (!soc || IDS_SOCIETES.includes(/** @type {any} */ (soc).id));
  if (/^dbl\|[\w!.-]{4,200}\|[\w!.-]{4,200}$/.test(cle)) return decision === 'pasdoublon'; if (/^fic\|[\w!.-]{4,200}$/.test(cle)) {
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
  x = { jour: jourParis(e.quand), aSoi: !dest.length || dest.every((v) => RE_SOI.test(v)), ecrit,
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
  if (doc.collecte === 'outil') return null; // 07/12 (S5, P4) : produit par Mon QG (aPartirDe) : rien à demander, à personne
  if (doc.collecte === 'toi') return `ce papier se récupère toi-même : ${doc.ou || '?'}`;
  if (doc.collecte === 'comptable' && comptable instanceof RegExp && !comptable.test(sansAcc(d.a))) return `demandé à ${d.a || '?'}, pas au comptable`;
  return null;
}
export function marquerConnuEtDemande(doc, c, an, envois, entite, perso = PERSO, comptable = null) {
  // 9e relecture : un conflit « à revérifier » passe avant tout statut (case déposée ou décidée sans objet comprises) : compté partout
  const vc = c.etat === 'a_venir' ? null : valeurConnue(doc, an, perso);
  if (vc && vc.conflit) return { ...c, etat: 'a_reverifier', connu: vc, motif: `à revérifier : ${vc.conflit.motif}`, ...(c.etat !== 'manque' ? { etatAvant: c.etat } : {}) };
  if (c.etat === 'manque' || c.etat === 'introuvable' || c.etat === 'a_venir') {
    const v = valeurConnue(doc, an, perso);
    if (v && v.prouve) return { ...c, etat: 'ok', connu: v, fichiers: [{ nom: `${v.texte} (déjà connu)`, lien: null }] };
    // 06/12 (V1) : scan sans texte : décision « illisible, à faire voir à Franck »
    if (v && v.aFaireVoir && c.etat === 'manque') return { ...c, etat: 'a_verifier', connu: v, motif: v.horsLibelle ? `à faire voir à ${PRENOM} : ${v.texte} trouvé dans la pièce hors de son libellé (2 lectures)` : `illisible, à faire voir à ${PRENOM} : ${v.texte} lu sur un scan sans texte` };
    // 06/12 (V1) : note libre (sans pièce à empreinte relue) : jamais verte ; connue, donc jamais « à demander »
    if (v) return c.etat === 'manque' ? { ...c, etat: 'a_verifier', connu: v, motif: `non vérifié : ${v.texte} noté sans preuve (pièce avec empreinte, relue)` } : c;
    // 05/12 (audit 9) : chiffre peut-être déjà noté, mais notes illisibles → « à vérifier », jamais « manque / à demander »
    if (doc.connu && perso && /** @type {any} */ (perso)._notesNonLues && c.etat === 'manque') return { ...c, etat: 'a_verifier', motif: 'à vérifier (notes non lues)' };
  }
  if (c.etat !== 'manque') return c;
  // 07/12 (S5, P4, D01) : papier produit par Mon QG (collecte « outil », dès l'exercice 2026 par aPartirDe) : « à produire », jamais « à demander »
  if (doc.collecte === 'outil') return { ...c, aProduire: doc.ou || 'Mon QG' };
  const d = demandeDe(doc, c, envois, entite), rb = /^(pc|robot):([a-z0-9-]+)$/.exec(String(doc.collecte || '')); if (!d && rb) return { ...c, aRetrouver: `${rb[1] === 'pc' ? 'robot du PC' : 'robot des sites'} (${rb[2]}) : ${doc.ou || '?'}` }; // D188 : papier d'un robot = « à retrouver » par lui, jamais « pas encore demandé »
  // 07/12 : papier unique déjà établi (RBE, acte de cession…) qui manque : « à retrouver » (mails, OneDrive, infogreffe…), jamais
  // « à produire » ni « pas encore demandé » ; le demander n'est que le dernier recours écrit dans « ou »
  if (!d && doc.freq === 'unique' && doc.collecte === 'mail') return { ...c, aRetrouver: doc.ou || '?' };
  // 07/12 (relecture G4, F-d) : TOUT papier « mail » (quel que soit l'expéditeur : Fideliance, Microsoft, Free…) d'un exercice
  // ≤ cabinet.dernierExercice (2025 : avant le suivi par Mon QG, décision D01) qui manque est arrivé par mail avant que Mon QG ne
  // le suive : il est « à retrouver » (mails reçus, puis OneDrive), jamais « pas encore demandé » ; toujours introuvable 30 jours
  // après sa date attendue : demande en dernier recours (papiersEnRetard, brouillon seulement)
  const exo = Number(String(c.periode || '').slice(0, 4)), dernier = CABINET && Number(CABINET.dernierExercice);
  if (!d && doc.collecte === 'mail' && Number.isInteger(exo) && Number.isInteger(dernier) && exo <= dernier) {
    const ou = doc.ou || '?'; // F-c : « mails reçus, puis OneDrive » n'est ajouté que si « ou » ne le dit pas déjà
    return { ...c, aRetrouver: /mail/i.test(ou) && /onedrive/i.test(ou) ? ou : `mails reçus, puis OneDrive : ${ou}` };
  }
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
  const anneeDossier = anneeDossierDe(soc), docsSociete = soc.groupes.flatMap((gr) => gr.docs).filter((d) => String(d.mots) !== '/./');
  const { parFicheAilleurs, dec } = rangementsParFiche(soc, tous, an, decisions, fiches); // 07/12 (point 2) : fiche sûre « groupe|doc » (api/_boite_classement.js)
  const groupes = soc.groupes.map((gr) => {
    const chemins = cheminsGroupe(gr, an);
    const classe0 = (f) => { const v = decisions[`fic|${f.id}`], a = !v && parFicheAilleurs.get(f.id); // a : rangé par sa fiche (autre groupe)
      return v ? (v.startsWith(gr.id + '|') ? { ...f, pour: v.slice(gr.id.length + 1) } : f) : a && a.groupe === gr.id ? { ...f, pour: a.pour, parFiche: true, ...(a.pFiche ? { pFiche: a.pFiche } : {}) } : f; };
    // 05/12 (COL2, COL4) : choix de Franck d'abord, puis sa règle apprise par fournisseur, puis la fiche sûre du contenu (bien = société:groupe)
    const docsGr = gr.docs.map((d) => docDeLAnnee(d, an)).filter((d) => !d.absent);
    const classe = (f) => (fiches ? appliquerFiches([classerParRegle(classe0(f), fiches.get(f.id), gr.id, decisions, docsGr)], fiches, `${soc.id}:${gr.id}`, docsGr)[0] : classe0(f));
    const unique = (liste) => { const vus = new Set(); return liste.filter((f) => !f.id || (!vus.has(f.id) && vus.add(f.id))); };
    // fichiers du groupe + fichiers classés par Franck dans ce groupe, où qu'ils soient rangés (« C'est quel document ? »)
    const classes = tous.filter((f) => String(dec[`fic|${f.id}`] || '').startsWith(gr.id + '|'));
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
      return { id: doc.id, nom: doc.nom, ...(doc.nomEcran ? { nomEcran: String(doc.nomEcran) } : {}), /* D117 (P-1) : nom d'écran, l'identifiant reste nom */ freq: doc.apres ? 'an+1' : doc.freq, collecte: doc.collecte, ou: doc.ou || '', ...(doc.memeQue ? { memeQue: doc.memeQue } : {}), ...(doc.boite ? { boite: doc.boite } : {}), cases: cs };
    }).filter((d) => d.cases.length);
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat] = (compte[c.etat] || 0) + 1; // a_reverifier (V1) : clé ajoutée seulement s'il y en a
    // « À classer » : seulement là où chaque fichier doit être un document précis (pas le dossier des factures du mois)
    // 05/12 (audit 11, M1) : ailleurs (« sansClasser », factures du mois), seul un fichier reconnu SANS période y est signalé : jamais avalé
    // les dossiers propres d'un document (doc.dossiers) aussi : un fichier reconnu sans période n'y disparaît pas
    const ids = new Set(fichiers.map((f) => f.id));
    const propres = gr.docs.filter((d) => d.dossiers).flatMap((d) => de(d.dossiers.map((x) => (typeof x === 'function' ? x(an) : x))).filter((f) => !ids.has(f.id) && (!d.dossiersMots || d.dossiersMots.test(f.nom))).map(classe));
    const aClasser = [...nonReconnus(docsSociete, fichiers, an, dec, { reconnusSeulement: !!gr.sansClasser || gr.docs.some((d) => String(d.mots) === '/./'), periode: periodeGestion, anneesCloses: {}, anneeDossier }),
      ...nonReconnus(docsSociete, unique(propres), an, dec, { reconnusSeulement: true, periode: periodeGestion, anneesCloses: {}, anneeDossier })];
    return { id: gr.id, nom: gr.nom, gestion: gr.gestion, docs, compte, dossiersAbsents: chemins.filter((c) => (lus.get(c) || {}).absent), aClasser, aSuivre: fichiers.filter((f) => /^suivre\|/.test(String(decisions[`fic|${f.id}`] || ''))).map((f) => ({ nom: f.nom, dossier: f.dossier, depuis: String(decisions[`fic|${f.id}`]).slice(7) })) }; // COL4 : nouveau papier à suivre
  });
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const gr of groupes) { for (const k of Object.keys(gr.compte)) total[k] = (total[k] || 0) + gr.compte[k]; total.a_classer += gr.aClasser.length; }
  return { societe: soc.id, nom: soc.nom, titre: soc.titre, resume: soc.resume, couleur: soc.couleur, an, aujourdhui: auj, total, groupes, controle: poserStatuts(groupes, auj) }; // points 32 à 34 : statut V2 de chaque case, deux chiffres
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
export const viderCaches = () => caches.clear(); // après un choix de Franck (api/_trancher.js)
// 20/11 (audit) : Object.hasOwn → « __proto__ », « constructor », « toString » sont des sociétés inconnues (pas une erreur 500)
export const societeDe = (id) => (typeof id === 'string' && Object.hasOwn(SOCIETES, id) ? SOCIETES[id] : null);
// 05/12 soir : chronomètre par étape (ms depuis le début), lu par le contrôle de nuit même quand l'écran est coupé (lenteur à trouver)
export const CHRONO = /** @type {Record<string, Record<string, number>>} */ ({});
// 06/12 : lecture des mails envoyés de l'année sortie dans api/_mails_envoyes.js (plafond de taille du fichier)
import { mailsEnvoyes, ENVOIS } from './_mails_envoyes.js';
import { lecturesDossiers, restreindreLecture, lireDossiers } from './_lectures_dossiers.js'; // 07/12 : dossier suivi dans un autre lu une fois
export { lecturesDossiers, restreindreLecture, lireDossiers };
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
  const lu = await lireParLots(aLire, 4, (f) => limiteReleves(() => texteDe(at, { ...f, ocr: true })).then((t) => lireReleveCA(t, { an }), (e) => { if (e && e.reconnect) throw e; return { erreurs: [e.message] }; }));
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
const CONSIGNE_ENTREES = `Chaque entrée de entrees.questions est une question obligatoire : demande à ${PRENOM} ce que c’est (ou prouve-le sur un papier), puis decider_gestion avec cle = entrees.questions[].cle et la réponse.`;
/** 05/12 (COL5) : débits des relevés de FCI ou Chelsy jugés contre les fichiers de la société ; null = pas de relevés configurés
 * @param {any} at @param {any} soc @param {number} an @param {Map<string, any>} lus @param {Record<string, string>} decisions @param {any} [lire] */
export async function debitsSociete(at, soc, an, lus, decisions, lire = null, deps = /** @type {{ paypal?: () => Promise<any>, aujourdhui?: string, decisionsLmnp?: any, recusDons?: any, controles?: () => Promise<any[] | undefined> }} */ ({})) {
  // 06/12 (COL5 perso) : relevés perso déjà pointés par le robot LMNP ; on reprend son résultat (lire = contenu du pointage, tests)
  if (soc.id === 'perso') {
    if (!PERSO.releves) return { juge: null, erreurs: [] };
    let p;
    try { p = await (lire || (async (a, y) => ((m) => m.contenuJson(a, m.pointageChemin(Number(y))))(await import('./_lmnp.js'))))(at, an); } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; return { juge: null, erreurs: [`débits perso non jugés : pointage LMNP ${an} non lu (${/** @type {any} */ (e).message})`] }; }
    if (!p || !Array.isArray(p.lignes)) return { juge: null, erreurs: [`débits perso non jugés : pointage LMNP ${an} pas encore déposé (robot lmnp-pointage)`] };
    const { jugerDebitsPerso } = await import('./_banque_societe.js');
    const juge = jugerDebitsPerso(p, PERSO.releves, deps.aujourdhui ? Date.parse(deps.aujourdhui + 'T12:00:00Z') : Date.now(), { attendue: true, an }); // V3 : mois attendus sans relevé lu = contrôle impossible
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
  const rcfg = /** @type {any} */ ((await import('./_config.js')).chiffresSociete(soc.id))?.releves; // 07/12 (T13) : toute société tenue des réglages
  if (!rcfg) return { juge: null, erreurs: [] };
  const { relevesComptes, lireReleveCA, cleReleve } = await import('./_releves.js');
  const parCompte = await (lire || relevesComptes)(at, rcfg, an);
  const erreurs = [], operations = [], regles = [], couverture = [], nonLus = [];
  for (const c of rcfg.comptes || [{ compte: rcfg.compte }]) {
    const l = parCompte[c.compte];
    regles.push(...(c.regles || []).map((r) => ({ ...r, comptes: [c.compte] })));
    if (!l) continue; const vusCle = new Set();
    if (!Array.isArray(l)) { erreurs.push(`débits non jugés (compte ${c.compte}) : ${l.erreur}`); nonLus.push({ compte: c.compte, raison: String(l.erreur || 'non lu').slice(0, 120) }); continue; }
    for (const r of l) { // D118 (relecture C1) : le même relevé déposé deux fois n'est jugé qu'une fois (comme enchainer)
      const x = /** @type {any} */ (lireReleveCA(r.texte, { an }));
      if (x.du) { const k = cleReleve(x); if (vusCle.has(k)) continue; vusCle.add(k); }
      if (!x.du) { erreurs.push(`${r.nom} : ${x.erreurs[0]} (débits non jugés)`); nonLus.push({ compte: c.compte, nom: r.nom, raison: String(x.erreurs[0] || 'illisible').slice(0, 120) }); continue; }
      operations.push(...x.operations.map((o) => ({ ...o, compte: c.compte })));
      if (!(x.erreurs || []).length) couverture.push({ compte: c.compte, du: x.du, au: x.au }); // 06/12 (COL12) : mois couverts, pour « sans objet » ; COL20 : relevé aux lignes illisibles = pas couvert
    }
  }
  const { jugerDebitsSociete } = await import('./_banque_societe.js');
  const fichiers = [...lus.values()].flatMap((v) => (v && v.fichiers) || []).filter((f, i, t) => t.findIndex((y) => y.id === f.id) === i);
  // règles propres au compte d'abord (compte-titres), puis celles de la société
  const controles = await (await import('./_gestion_debits.js')).controlesOuErreur(deps, erreurs); // 07/12 (COL21) : null = non lus (dit)
  const juge = jugerDebitsSociete({ operations, fichiers, regles: [...regles, ...(rcfg.regles || [])], decisions, attendue: true, an, couverture, comptes: rcfg.comptes || [{ compte: rcfg.compte }], nonLus, controles, ...(deps.aujourdhui ? { maintenant: Date.parse(deps.aujourdhui + 'T12:00:00Z') } : {}) }); // V3 : un mois attendu sans relevé lu, compte par compte, ou un relevé illisible
  // 06/12 (COL12) : les entrées d'argent aussi : reconnue = classée, inconnue = question obligatoire, mois vide = sans objet
  const { jugerEntrees } = await import('./_banque_entrees.js');
  const e = jugerEntrees({ operations, regles: [...regles, ...(rcfg.regles || [])], familles: (CONFIG_GESTION.entrees && CONFIG_GESTION.entrees.familles) || [], decisions, couverture });
  const entrees = { ...e, lignes: undefined, ...(e.questions.length ? { consigne: CONSIGNE_ENTREES } : {}) };
  // 06/12 (COL20) : débits par mois pour la case générique « Factures et justificatifs du mois », débits récurrents sans case
  // récurrence décembre → janvier (COL20) : api/_gestion_debits.js › releveDecembre
  const precedent = await (await import('./_gestion_debits.js')).releveDecembre({ at, rcfg, an, operations, regles: [...regles, ...(rcfg.regles || [])], decisions, lire });
  const generique = (await import('./_case_generique.js')).resumeGenerique({ lignes: juge.lignes, operations, couverture, rcfg, docs: soc.groupes.flatMap((gr) => gr.docs), an, societe: soc.nom, maintenant: deps.aujourdhui ? Date.parse(deps.aujourdhui + 'T12:00:00Z') : Date.now(), precedent });
  return { juge: { ...juge, lignes: undefined, entrees, generique, bloquantDebits: juge.bloquant, bloquant: juge.bloquant || e.bloquant, consigne: juge.aJustifier.length ? `Chaque débit « à justifier » : cherche son papier (chercher_document), sinon demande-le à ${PRENOM} ; débit sans facture possible : decider_gestion avec cle = aJustifier[].cle et la raison prouvée.` : undefined }, erreurs };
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
  // 07/12 (« ce qui manque participations » coupé à 20 s chaque nuit) : un dossier suivi DANS un autre dossier suivi
  // (« 131.Othenys (SAS)/Administratif » dans « 131.Othenys (SAS) ») était lu deux fois : il est pris dans la lecture du
  // parent (même résultat : 5 niveaux sous chacun, dossiers « Archive » jamais lus). Participations : 14 lectures → 7.
  // Sous-dossier pas retrouvé chez le parent (majuscules, accents) : relu seul (api/_lectures_dossiers.js), jamais « absent ».
  const pDossiers = fini(`dossiers OneDrive (${chemins.length})`, lireDossiers(chemins, (ch, o) => fichiersDe(at, ch, o)).then((m) => { for (const c of chemins) lus.set(c, m.get(c)); }));
  // 04/12 (audit) : seul un fichier absent (404) vaut « aucune décision » ; une lecture en échec est dite (erreursLecture).
  // Les décisions « une fois » (…|unique) des autres années valent aussi pour celle-ci (comme decisionsCorrigees du LMNP).
  const erreursDecisions = [];
  const lireDec = (a) => lireDecisions(at, soc.decisions(a)).then((r) => { if (r.erreur) erreursDecisions.push(r.erreur); return r.decisions; });
  const pDec = fini('décisions et attendus', Promise.all([lireDec(an), Promise.all([an - 3, an - 2, an - 1, an + 1].map(lireDec)), attendusMonQG(soc)]));
  // 03/12 : une recherche « partout » qui échoue ne se tait plus (avant : .catch(() => []) → faux « introuvable » sans le dire)
  let partoutErreur = null;
  const pPartout = fini('recherche partout', import('./_souvenirs.js').then((m) => Promise.all([an, an + 1].map((a) => m.fichiersDesAnnees([a]))).then((l) => Object.assign(l.flat(), { coupee: l.some((x) => x.coupee || x.pas_branchee) }))).catch((e) => { partoutErreur = e.message; return []; }));
  // 04/12 : mails envoyés depuis le début de l'année (mémoire) pour savoir ce qui a déjà été demandé ; en échec, on le dit
  let envoisErreur = null, envoisCoupe = false;
  const pEnvois = fini('mails envoyés', mailsEnvoyes(an).then((r) => { envoisCoupe = r.coupe; return r.l; }, (e) => { envoisErreur = e.message; return []; }));
  // 05/12 (audit 9) : avant `.catch(() => ({}))` mis en cache → un chiffre déjà connu redevenait « à demander » pendant 5 min
  let notesErreur = null;
  const pNotes = fini('chiffres connus', import('./_souvenirs.js').then((m) => m.etatLire('chiffres_connus')).catch((e) => { notesErreur = (e && e.message) || 'erreur'; return {}; }));
  // relevés bancaires des débits (COL5) : ne dépendent pas des fichiers, lus pendant ce temps (perso : pointage LMNP, inchangé)
  const rcfg = soc.id === 'perso' ? null : await import('./_config.js').then((m) => /** @type {any} */ (m.chiffresSociete(soc.id))?.releves);
  const pReleves = rcfg ? import('./_releves.js').then((m) => m.relevesComptes(at, rcfg, an)) : null;
  if (pReleves) pReleves.catch(() => {}); // attendu plus bas ; jamais de rejet « non suivi » si une autre lecture casse avant
  // 07/12 (COL21) : contrôles des factures (devise, fichiers disparus), lus pendant le reste
  const pCtl = import('./_gestion_debits.js').then((m) => m.controlesSociete(soc.id));
  pCtl.catch(() => {});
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
    fini('débits jugés (COL5)', debitsSociete(at, soc, an, lus, decisions, pReleves ? () => pReleves : null, { controles: () => pCtl }))
  ]);
  const data = /** @type {any} */ ({ ...etatDepuisFichiers(soc, lus, an, auj, decisions, partout, envois, persoNotes, fiches, banque), ...(jugeBanque ? { banque: jugeBanque } : {}), ...(doublons.length ? { doublons } : {}), fichesPieces: fichesErreur ? { nonLu: true, erreur: fichesErreur } : { lues: fiches ? fiches.size : 0 }, ...(fichesErreur ? { sourcesNonLues: [messageFiches(fichesErreur)], fiable: false } : {}), verifDemandes: { mails: envois.length, erreur: envoisErreur, ...(envoisCoupe ? { coupe: true } : {}) }, maj: new Date().toISOString(), premiereAnnee: CONFIG_GESTION.premiereAnnee || null, attendus, verifPartout: { fichiers: partout.length, erreur: partoutErreur }, ...(notesErreur ? { verifNotes: { erreur: notesErreur } } : {}) });
  if (soc.id === 'perso') {
    const anciens = await /** @type {Promise<any[]>} */ (pAnciens);
    if (erreursAnciens) data.erreursLectureAnciens = erreursAnciens; // audit 9
    data.impotsNonLus = notesErreur ? [] : impotsNonLus([...partout, ...anciens], persoNotes); // notes non lues : « à lire » non calculable
    // 05/12 (faille A09) ; 06/12 (V1) : perso.json compris ; 07/12 (3e relecture) : notes non lues → rien de calculé, et c'est dit
    data.chiffresARelire = notesErreur ? [] : chiffresARelire(notes, PERSO);
    data.chiffresAFaireVoir = notesErreur ? [] : chiffresAFaireVoir(notes, PERSO);
    if (notesErreur) data.chiffresNonLus = `notes non lues : ${notesErreur}`;
  }
  // 07/12 (COL21) : fichiers disparus (toute société à contrôles, relevés configurés ou non) et rappel de la moyenne BCE
  const fd = { lus, partout, partoutErreur, an, autresIds: doublons.map((d) => d.id), aujourdhui: auj };
  Object.assign(data, await (await import('./_gestion_debits.js')).constatsFactures(pCtl, fd));
  top('calcul et années passées');
  data.erreursLecture = [...lus.entries()].filter(([, v]) => v && v.erreur).map(([ch, v]) => `${ch} : ${v.erreur}`).concat(erreursDecisions, erreursBanque, erreursDebits, data.erreursLectureAnciens || []);
  delete data.erreursLectureAnciens;
  Object.assign(data, await import('./_case_generique.js').then((m) => m.appliquerCaseGenerique(data, jugeBanque && /** @type {any} */ (jugeBanque).generique, m.idsGeneriques(soc)))); // COL20 : jamais verte seule
  data.boites = await import('./_boites.js').then((x) => x.boitesDeLEcran(data, data.groupes, { an })).catch((e) => ({ etats: [], trous: [], erreur: e.message })); if (data.boites.erreur) data.erreursLecture.push(data.boites.erreur); data.controle = poserStatuts(data.groupes, data.maj, { panne: data.erreursLecture.length > 0 || !!partoutErreur || !!fichesErreur }); // points 32 à 34 : statuts posés APRÈS la case générique et les boîtes (relecture) // COL15 : boîte de facturation non lue = cases en manque « non vérifié », source dans boites.trous ; année close jamais touchée
  data.autocontrole = autocontroleGestion(data);
  // 05/12 (audit 9) : une source de vérité en panne (notes, recherche partout, mails envoyés) → pas de cache, relu au prochain appel
  if (!notesErreur && !partoutErreur && !envoisErreur && !fichesErreur && !data.erreursLecture.length) caches.set(cle, { t: Date.now(), data }); else caches.delete(cle);
  return data;
}
export { etatClassement } from './_boite_classement.js'; // 07/12 (point 2) : état léger pour la question « c'est quoi ? »
// 05/12 (faille A09) : un chiffre lu dans un document n'est sûr qu'après une seconde lecture indépendante (montant_relu).
// Sans seconde lecture : noté mais marqué « à relire » ; deux lectures différentes : refusé, rien n'est enregistré.
/** @param {Record<string, any>} notes */
/** Outil noter_chiffre : enregistre un chiffre lu dans une déclaration ou un avis (année des revenus) */
export async function noterChiffre(a, souvenirs = null) {
  const hf = refuserHorsFormat(a || {}, { montant: 'montant', montant_relu: 'montant' }, { facultatifs: ['montant_relu'] }); // V8 : hors format = refusé
  if ('erreur' in hf) return { erreur: hf.erreur };
  const an = anValide(a.an), montant = a.montant == null || a.montant === '' ? NaN : montantEnNombre(a.montant);
  const libelle = String(a.libelle || '').trim().slice(0, 120), cle = String(a.cle || '').trim().slice(0, 60) || null;
  if (!an || !libelle || !Number.isFinite(montant)) return { erreur: 'il faut an (année des revenus), libelle et montant' };
  // SEC1 : sauvegarde de moins de 26 h ; 07/12 (V6, point 35) : déclaration perso signée = motif écrit et version gardée
  const { verrou } = await porteEcriture({ periode: { decl: 'perso', an }, motif: a.motif });
  // 06/12 (V1, V2) : écriture sans source refusée ; aucun statut posé à la main
  const statut = refuserStatutSaisi(a);
  if (statut) return { erreur: statut };
  const source = String(a.source || '').trim().slice(0, 200);
  if (!source) return { erreur: 'écriture sans source refusée (V1) : donne le nom du document lu (source) et son empreinte (rendue par lire_piece_jointe)' };
  if (cle && !/^[a-z0-9]+(\.[a-z0-9]+)*$/i.test(cle)) return { erreur: 'cle illisible (ex. avis.avance, revenus.1GB)' };
  const relu = a.montant_relu == null || a.montant_relu === '' ? null : montantEnNombre(a.montant_relu);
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
    const dans = montantDansPiece(fiche, montant, { cle, libelle }); // 3e relecture : à côté du code de la case ou du libellé
    if (dans === 'non') return { erreur: `montant ${montant} absent du texte de la pièce « ${source} » : rien n'est noté ; relis la pièce (montants lus : ${(fiche.montants || []).slice(0, 15).map((c) => (c / 100).toFixed(2)).join(', ')}${(fiche.montants || []).length > 15 ? '…' : ''})` };
    aFaireVoir = dans === 'sans texte';
    preuve = { type: 'piece', nom: source, empreinte: e, lu_le: fiche.le, texte: !aFaireVoir, montant_trouve: dans === 'oui', ...(dans === 'hors contexte' ? { hors_libelle: true } : {}) };
    if (raisonSource(preuve)) return { erreur: `empreinte refusée : ${raisonSource(preuve)}` };
  }
  // 8e relecture : decision_franck ne tranche plus rien : la proposition est rangée « à faire voir à Franck » ; seul son clic
  // dans l'appli (api/_trancher.js, session connectée) lève un conflit entre pièces prouvées
  const decisionF = String(a.decision_franck || '').trim().slice(0, 200);
  const entree = { an, cle, libelle, montant, source, relu: relu != null, preuve, methode: relu != null ? 'double lecture' : 'lecture simple', a_faire_voir: aFaireVoir };
  const memeCle = (x) => x && (cle ? x.cle === cle : String(x.libelle).toLowerCase() === libelle.toLowerCase());
  // 04/12 (audit) : 3 chiffres notés en même temps se perdaient (lire-modifier-écrire) : file d'attente dans ce serveur,
  // puis relecture après écriture (autre serveur) : on recommence, 3 fois au plus, tant que le chiffre n'y est pas
  return enFile('chiffres', async () => {
    for (let essai = 0; essai < 3; essai++) {
      const avant = await m.etatLire('chiffres_connus'), sansSigne = (x) => Math.abs(Number(x));
      const notesAn = (avant || {})[`annee${an}`] || [];
      const prouveeAvant = notesAn.find((x) => memeCle(x) && noteProuvee(x));
      if (!decisionF && prouveeAvant && prouveeAvant.decision && !(prouveeAvant.conflit && prouveeAvant.conflit.prouve) && (prouveeAvant.decision.ecarte || []).some((x) => sansSigne(x) === sansSigne(montant))) return { ok: true, an, libelle, montant, cle, prouve: false, deja_tranche: true, garde: prouveeAvant.montant, consigne: `Déjà tranché par ${PRENOM} dans l’appli (${prouveeAvant.decision.date}) : ${prouveeAvant.montant} € gardé, ${montant} € écarté. Rien n’est changé.` };
      if (decisionF && !(prouveeAvant && valeursAuChoix(prouveeAvant).some((x) => sansSigne(x) === sansSigne(montant)))) return { erreur: `decision_franck refusée : elle sert seulement à proposer l’une des valeurs prouvées d’un conflit ou d’une décision (${prouveeAvant && valeursAuChoix(prouveeAvant).length ? valeursAuChoix(prouveeAvant).join(' € / ') + ' €' : 'aucun conflit'})` };
      if (decisionF) { await m.etatEcrire('chiffres_connus', proposerDans(avant, { an, cle, libelle, montant, texte: decisionF, date: aujourdhuiParis() })); return { ok: true, an, libelle, montant, cle, prouve: false, propose: true, a_faire_voir: true, consigne: `Proposition rangée dans « à faire voir à ${PRENOM} » : rien n’est tranché. Seul ${PRENOM} choisit, d’un clic dans l’appli (page Gestion, « Deux valeurs prouvées »).` }; }
      // 4e relecture : 2e lecture « hors libellé » de la même pièce → « à faire voir à Franck », plus relancée
      const e2 = preuve && preuve.hors_libelle && notesAn.some((x) => memeCle(x) && sansSigne(x.montant) === sansSigne(montant) && x.preuve && x.preuve.hors_libelle && x.preuve.empreinte === preuve.empreinte) ? { ...entree, a_faire_voir: true, hors_libelle: true } : entree;
      // 06/12 (V1, relectures) : une écriture non prouvée ne remplace jamais une valeur prouvée d'un autre montant : refusée
      const nouvelle = noterChiffreDans({}, e2, aujourdhuiParis())[`annee${an}`][0];
      if (!decisionF && prouveeAvant && sansSigne(prouveeAvant.montant) !== sansSigne(montant) && !noteProuvee(nouvelle)) return { erreur: `valeur prouvée ${prouveeAvant.montant} € (pièce « ${prouveeAvant.source} ») : une lecture sans preuve (${montant} €) ne la remplace pas ; si la pièce dit autre chose, donne sa source et son empreinte`, conflit: { prouve: prouveeAvant.montant, propose: montant } };
      const ancienne = notesAn.find(memeCle);
      const ecrireChiffre = () => m.etatEcrire('chiffres_connus', noterChiffreDans(avant, e2, aujourdhuiParis())); if (essai === 0) await avecVersion({ verrou, cle: `chiffre|${cle || libelle}`, avant: ancienne ? ancienne.montant : null, apres: montant }, ecrireChiffre); else await ecrireChiffre(); // une seule version par appel
      const relue = await m.etatLire('chiffres_connus');
      if (chiffrePresent(relue, e2)) {
        for (const k of [...caches.keys()]) caches.delete(k);
        const gardee = ((relue || {})[`annee${an}`] || []).find(memeCle);
        const prouve = noteProuvee(gardee); // ce qui est vraiment gardé (preuve d'avant conservée pour le même montant)
        // 3e et 4e relectures : pièces prouvées en désaccord (2 ou plus) : rien n'est écrasé, la case passe « à revérifier »
        if (gardee && gardee.conflit && gardee.conflit.prouve) { const v = valeursEnConflit(gardee); return { ok: true, an, libelle, montant, cle, prouve: false, a_reverifier: true, conflit: { valeurs: v, garde: gardee.montant, source: gardee.source }, consigne: `${v.length} pièces prouvées disent ${v.join(' € / ')} € : rien n’est écrasé, la case est « à revérifier ». Fais-le voir à ${PRENOM} : il choisit d’un clic dans l’appli (page Gestion) ; noter_chiffre avec decision_franck ne fait que proposer.` }; }
        if (noteAFaireVoir(gardee)) return { ok: true, an, libelle, montant, cle, prouve: false, decision_proposee: gardee.hors_libelle ? `montant trouvé hors de son libellé (2 lectures), à faire voir à ${PRENOM}` : `illisible, à faire voir à ${PRENOM}`, consigne: `Le chiffre ne peut pas être prouvé par Mon QG. Dis à ${PRENOM} de le vérifier sur la pièce ; il n’est plus relancé à la relecture.` };
        const consigne = prouve ? null : !(gardee && gardee.relu) ? CONSIGNE_RELIRE : gardee.preuve && gardee.preuve.hors_libelle ? `Montant trouvé dans la pièce mais pas à côté du code de la case ni du libellé « ${libelle} » : gardé « non vérifié ». Donne le libellé exact de la pièce (ou le code de la case, ex. 1GB) ; une 2e lecture hors libellé le passe « à faire voir à ${PRENOM} ».` : 'Chiffre gardé « non vérifié » (V1) : rappelle noter_chiffre avec source = nom de la pièce et empreinte rendue par lire_piece_jointe, sinon il ne met aucune case au vert.';
        return { ok: true, an, libelle, montant, cle, prouve, ...(gardee && gardee.relu ? { relu: true } : { a_relire: true }), ...(consigne ? { consigne } : {}) };
      }
    }
    return { erreur: 'chiffre pas enregistré (écritures en même temps) : réessaie' };
  });
}
/** Consigne de relecture (noter_chiffre, etat_gestion) : relire, source, empreinte. */
export const CONSIGNE_RELIRE = 'Relis chacun de ces chiffres dans son document (lire_piece_jointe) et rappelle noter_chiffre avec montant_relu, source = nom de la pièce lue et empreinte rendue par la lecture : sans empreinte, ou si le montant n’est pas dans le texte de la pièce, il reste « non vérifié ».';
// File d'attente par nom : une écriture après l'autre dans ce serveur (pure, testable) ; 06/12 (V6) : la même pour toutes les
// écritures compta (api/_porte.js) : LMNP et sociétés partagent la file d'un même fichier
export { enFile } from './_porte.js';
export const chiffrePresent = (notes, { an, cle, libelle, montant }) => ((notes || {})[`annee${an}`] || [])
  .some((x) => x && (cle ? x.cle === cle : String(x.libelle).toLowerCase() === String(libelle).toLowerCase()) && valeursEnConflit(x).some((v) => Math.abs(v) === Math.abs(montant)));
// 06/12 (2e relecture, COL12) : une décision sur une entrée (clé …|c, …|c2) garde le libellé de l'entrée (clé libelle|<clé>) :
// sans libellé, refusée ; jugerEntrees la remet en question si le relevé dit autre chose. null = pas une entrée.
export function libelleDecision(cle, libelle) {
  if (!/^banque\|.*\|c\d*$/.test(String(cle || ''))) return null;
  const l = String(libelle || '').trim();
  if (!l || l.length > 200) return { erreur: 'libellé de l’entrée obligatoire (banque.entrees.questions[].libelle)' };
  return { cle: `libelle|${cle}`, valeur: l };
}
// 06/12 (V6) : années touchées et vérification du lot de l'écran : api/_porte.js (anneesGestion, verifierLotGestion)
export { verifierLotGestion } from './_porte.js';
/** 06/12 (COL4) : apprendre = faux → la règle du fournisseur n'est pas retenue (réponse sur un fichier à fiche douteuse) */
/** 06/12 (V6) : motif = écrit obligatoire si la période (société, année) est validée par Franck ; l'ancienne décision est gardée.
 * @returns {Promise<any>} */
export async function deciderGestion(at, societe, an, cle, decision, { libelle = '', apprendre = true, motif = '' } = {}) {
  const soc = societeDe(societe);
  if (!soc || !decisionGestionValide(cle, decision, soc)) return { erreur: 'décision illisible' };
  const lib = libelleDecision(cle, libelle);
  if (lib && lib.erreur) return { erreur: lib.erreur };
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const { verrou } = await porteEcriture({ periode: { decl: soc.id, an, ans: anneesGestion(cle, an) }, motif }); // 05/12 (SEC1, ST2) : sauvegarde de moins de 26 h ; 06/12 (V6) : période validée = motif écrit
  const chemin = soc.decisions(an);
  const valeur = decision === 'depose' || decision === 'suivre' ? `${decision}|${aujourdhuiParis()}` : decision;
  // 04/12 (audit) : même file d'attente que noter_chiffre (2 réponses de Franck en même temps : l'une effaçait l'autre)
  return enFile(`decisions|${chemin}`, async () => {
    // 20/11 (audit) : seul un fichier absent permet de partir de zéro ; une lecture en échec refuse l'écriture (lireJsonStrict)
    const decisions = await lireJsonStrict(at, chemin);
    const avantV = decisions[cle];
    decisions[cle] = valeur;
    if (lib && lib.cle) decisions[lib.cle] = lib.valeur;
    // 05/12 (COL4) : la réponse sur un fichier est retenue pour son fournisseur (fichiers suivants rangés seuls)
    if (apprendre && /^fic\|/.test(cle)) {
      const { fiches } = await fichesPour([cle.slice(4)]).catch(() => ({ fiches: null }));
      const rg = regleDepuisDecision(cle, decision, fiches && fiches.get(cle.slice(4)));
      if (rg) decisions[rg.cle] = rg.valeur;
    }
    const { version } = await avecVersion({ verrou, cle, avant: avantV, apres: valeur }, async () => { // V6 : l'ancienne décision reste lisible ; version confirmée seulement si OneDrive accepte
      const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(decisions) });
      if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
    });
    caches.delete(`${soc.id}|${an}`);
    return version ? { ok: true, version } : { ok: true };
  });
}

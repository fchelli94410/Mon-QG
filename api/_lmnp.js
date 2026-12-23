// Outil LMNP — écran « Ce qui manque » (09/11, décision de Franck : interface séparée de Mon QG, même moteur).
// Principe : une liste fixe des documents attendus par bien (le « catalogue »), puis on regarde dans OneDrive
// (lecture seule) si chaque document est là. Aucun calcul par l'IA : uniquement des règles écrites ici.
// Un document compte pour un mois si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.

// 06/12 (V6) : les écritures de Franck (décisions, charges, reports) sont dans api/_lmnp_decisions.js (porte d'écriture, file, versions)
export { deciderPointage, deciderDoc, ajouterChargeLMNP, majReportLMNP } from './_lmnp_decisions.js';
import { appliquerAuPointage } from './_lmnp_decisions.js'; import { fusionnerReglesAnterieures } from './_marchands.js'; // point 3
import { docDeLAnnee } from './_doc_annee.js'; import { estCopieArchive } from './_archive_nom.js'; // lot 74a-archive : copie de sécurité
import { enFile } from './_porte.js'; // même file que les décisions sur « Pointage bancaire.json »
import { notion, config, toItem, withRetry, DEFAULT_JOURNAL } from './_lib.js';
import { openRelances } from './_relances.js';
import { coherenceCommune, jsonFacultatif, lireFECsLMNP, ecartN1Apres } from './_lmnp_sources.js'; // 05/12 (audit 8) : sources non lues = alerte
import { appliquerFiches, aClasserDouteux, fichesPour, messageFiches } from './_pieces.js'; // 05/12 : fiches d'identité des pièces (contenu lu)
import { classerParRegle, ageBoite } from './_boite_arrivee.js'; import { retirerDoublons } from './_doublons.js'; // 06/12 (COL19)
import { jugerBanque, statutJuge, couverturePointage, resumeDuPointage, familleBunq, compteBunq, comptesAttendus } from './_banque_juge.js'; // 05/12 (COL5) : chaque débit a un statut, « à justifier » > 45 jours bloque // 05/12 (COL4) : réponse retenue par fournisseur
import { disponibilitesLMNP } from './_compta_cashflow.js'; import { garderReleveAnSuivant } from '../robots/releves_lecture.mjs'; // 07/12 (M4) : règle pure du robot de lecture
import { g, cheminApi, lireJsonStrict } from './_jsonsur.js';
import { autocontroleEtat, autocontroleChiffres } from './_autocontrole.js';
import { siLu } from './_prive.js'; import { filtrerConstats, peutPoserQuestion, entreesDepuisFiches, correspond, REGLES_INITIALES } from './_reglees.js';
import { deuxiemeMoteur, doublonsCharges, recetteDeuxBiens, doubleAmortissement, provisionsRededuites, fondsTravauxEnCharge } from './_controles.js'; import { seuilsLMNP } from './_controles_compta.js'; // 06/12 (L13)
import { provisionsDepuisFEC, fusionProvisions, comparerFEC, reglesFEC } from './_fec.js'; import { ansReportLmnp, valeurFiscale } from './_fiscalite.js';
import { LMNP as CONFIG_LMNP, FISCALITE, PERSO, EFI, POINTAGE, CABINET, SOCIETE_GERANT, chiffresSociete, PRENOM, DEPOT } from './_config.js';
import { construireFeuille } from './_feuille.js'; // 05/12 (FC1, FC2) : feuille de contrôle
import { dateDuNom, dateModif, nfc, anneeDuNom, anneesDuNom, periodeDuDocument, moisCouvert, exerciceDe, anValide } from './_lmnp_dates.js';
import { poidsReportsDecides, sourcePoidsDecides, centimes, ligneLiasse, categorieImmo, colonneMontantAn, immobilisationsDebut, dateRegistre, isoRegistre, dotationAchat, horsTotaux, dateVide, quotePartLigne, TRAITEMENTS, traitementDe, compteDe, montantObligatoire, repartirParMois, fiscalite } from './_lmnp_calculs.js';
export * from './_lmnp_dates.js';
export * from './_lmnp_calculs.js';
import { liasseLMNP } from './_lmnp_liasse.js'; import { ecrituresCloture, appliquerCloture, entreesCloture } from './_lmnp_cloture.js';
import { voyant, voyantRobot, TACHES_ROBOT, bilanSuivant } from './_collecte_voyants.js'; // 06/12 : sortis d'ici (fichier au plafond)
export { voyant, bilanSuivant };
import { empreinteRegistre, ecartsCopieTest } from './_copie_test.js'; import { refuserHorsFormat, montantEnNombre } from './_formats.js'; // V8
export { liasseLMNP };
 import { fermerAnnee } from './_annee_close.js'; import { poserStatuts } from './_verite.js';

const G = 'https://graph.microsoft.com/v1.0';
const LMNP = CONFIG_LMNP.chemins.LMNP;
const COMPTA = (an) => CONFIG_LMNP.chemins.COMPTA.replace('{aa}', String(an).slice(2));
const BANQUES = CONFIG_LMNP.chemins.BANQUES;
const MARGE_JOURS = 7; // un document est « en retard » 7 jours après sa date habituelle

// Fichiers à ne jamais compter comme justificatif
// 26/11 : un avis de passage (entretien, intervention) n'est qu'une information, jamais un justificatif à classer
export const EXCLU = /pas une facture|doublon|\bbon de livraison\b|avis de passage/i;
const TOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// 04/12 : le catalogue des biens (gestionnaires, dossiers OneDrive, documents attendus, rythme, où les trouver) est dans
// config/lmnp.json, plus dans le code (décision de Franck : n'importe quels biens, sans toucher au code). Format : docs/CONFIGURATION.md.
// freq : 'mois' | 'trimestre' | 'an' | 'an+1' | 'an-1' | 'unique' | 'cumul' ; collecte : 'mail' | 'robot:<site>' | 'toi' ; activite : n'existe que s'il y a eu des réservations.
export const BIENS = CONFIG_LMNP.biens;

// ---------- Dates ----------
const MOIS_NOMS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const aujourdhuiParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const ajoute = (iso, jours) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + jours); return d.toISOString().slice(0, 10); };
const p2 = (n) => String(n).padStart(2, '0');
const finMois = (an, m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`; const emissionSeule = (f, doc) => { const n = doc.couvrePrecedent && dateDuNom(f.nom), d = f.pFiche && f.pFiche.d; return !!(n && n.jour && n.jour <= 12 && d && d.an === n.an && d.mois === n.mois); }; // D381 : fiche = mois d'émission seul (avis du 02/11 = octobre)

// ---------- OneDrive (lecture seule) ----------
// 20/11 (contre-audit) : g, cheminApi et lireJsonStrict vivent dans _jsonsur.js (sans dépendance), partagés avec _commun.js
export { g, cheminApi, lireJsonStrict };

// Liste tous les fichiers d'un dossier et de ses sous-dossiers (jusqu'à 5 niveaux), 6 dossiers lus à la fois.
// 07/12 : niveaux réglable (api/_gestion.js lit un dossier parent une seule fois pour lui et ses sous-dossiers suivis).
/** @param {any} at @param {string} dossier @param {{ niveaux?: number }} [o] */
export async function fichiersDe(at, dossier, { niveaux = 5 } = {}) {
  const racine = await g(at, cheminApi(dossier) + '?$select=id,name,folder');
  if (!racine || !racine.folder) return { fichiers: [], dossiers: [], absent: true };
  const fichiers = [], dossiers = []; // V4 : dossiers vraiment lus, même vides (un dossier lu vide décide seul : la pièce est absente)
  let file = [{ id: racine.id, niveau: 0, chemin: dossier }];
  while (file.length) {
    const lot = file.splice(0, 6);
    const res = await Promise.all(lot.map(async (d) => {
      const out = [];
      let url = `/me/drive/items/${d.id}/children?$top=999&$select=id,name,folder,file,webUrl,lastModifiedDateTime,size`;
      // 04/12 (audit LMNP-M7) : une page qui disparaît pendant la lecture (404) = lecture incomplète, jamais une liste « complète »
      while (url) {
        const r = await g(at, url);
        if (!r) throw Object.assign(new Error(`lecture incomplète de « ${d.chemin} » (page introuvable pendant la lecture)`), { incomplet: true });
        out.push(...(r.value || [])); url = r['@odata.nextLink'] || null;
      }
      return { d, out };
    }));
    for (const { d, out } of res) {
      dossiers.push(d.chemin); // lu en entier (Archive et plus de 5 niveaux : jamais listés, donc jamais « lus »)
      for (const it of out) {
        if (it.folder) { if (d.niveau < niveaux && !/archive/i.test(it.name)) file.push({ id: it.id, niveau: d.niveau + 1, chemin: d.chemin + '/' + it.name }); }
        else if (it.file && !estCopieArchive(it.name)) fichiers.push({ id: it.id, nom: it.name, lien: it.webUrl, dossier: d.chemin, modifie: it.lastModifiedDateTime, taille: it.size, ...(it.file.hashes && it.file.hashes.quickXorHash ? { empreinte: it.file.hashes.quickXorHash } : {}) }); // COL19 : empreinte OneDrive (doublon de même contenu)
      }
    }
  }
  return { fichiers, dossiers, absent: false };
}

// ---------- Règles ----------
// parAn : le rythme d'un document peut changer d'une année à l'autre (ex. EDF tous les 2 mois en 2025, OHM chaque mois en 2026).
// 05/12 (audit 16, m2) : UNE seule règle « document effectif pour l'année », lue par cases(), casesGestion, nonReconnus (« à classer »),
// trouverAilleurs / fichierCouvreCase et les demandes : un même fichier n'est plus « ok » dans la case et « à classer » à côté
// 07/12 (audit des données d'entrée, S5, S6, P4) : aPartirDe = changement durable à partir d'une année (clé = premier exercice ou première année
// des cases concernée ; la plus grande clé ≤ an l'emporte), ex. papiers faits par Fideliance jusqu'à l'exercice 2025, par Mon QG ensuite (D01).
// parAn (année exacte) passe ensuite par-dessus. Rien ne s'applique : le même objet est rendu.
export { docDeLAnnee } from './_doc_annee.js'; // 07/12 (relecture F7) : une seule règle, partagée
// Pour un document du catalogue et une liste de fichiers, renvoie une case par période attendue.
export function cases(doc, fichiers, an, auj) {
  doc = docDeLAnnee(doc, an);
  if (doc.absent) return []; // document qui n'existait pas cette année-là (aucune case)
  // 26/11 (Franck) : une année = un EXERCICE. Les papiers de clôture (bilan, liasse, approbation, greffe, IS, honoraires du bilan)
  // arrivent l'année suivante mais sont rangés sous l'exercice qu'ils concernent ; pour l'année en cours ils sont « à venir ».
  if ((doc.freq === 'an-1' || doc.cloture) && !doc.exerciceVu) {
    const suivant = { ...doc, cloture: false, exerciceVu: true, parAn: undefined, aPartirDe: undefined }; // 07/12 : aPartirDe déjà appliqué à l’exercice an
    return cases(suivant, fichiers, an + 1, auj).map((c) => ({ ...c, periode: String(an), libelle: `exercice ${an}` }));
  }
  // f.pour : fichier classé à la main par Franck (« À classer ») : il compte même si son nom n'a pas les bons mots
  // 04/12 (audit) : noms comparés en NFC ; nom sans date au début mais qui cite une seule année : cette année (gestion-M7) ;
  // 04/12 (audit 2) : la période de chaque fichier vient de la règle unique periodeDuDocument (_lmnp_dates.js), la même
  // que la recherche partout (fichierCouvreCase), les revenus des sociétés (anneeRevenus) et les mails de demande (demandeDe)
  // 05/12 (plan collecte sans trou, étape 2) : fiche sûre (_pieces.js) = pour + parFiche (le nom ne le rattache plus ailleurs) + pFiche (période lue)
  const bons = fichiers.filter((f) => f.pour === doc.id || (!f.parFiche && doc.mots.test(nfc(f.nom)) && !EXCLU.test(nfc(f.nom))))
    .map((f) => {
      if (f.pFiche && f.pour === doc.id && !(doc.freq === 'cumul' && (dateDuNom(f.nom) || {}).jour) && !emissionSeule(f, doc)) return { ...f, d: f.pFiche.d, source: 'fiche', p: f.pFiche.p }; // D348 : export cumulé daté par son nom (la fiche dit « 2026 » = 01/01) ; D381 : emissionSeule
      const n = dateDuNom(f.nom), m = !n && f.pour === doc.id ? dateModif(f.modifie) : null, c = !n && !m ? anneeDuNom(f.nom) : null;
      return { ...f, d: n || m || c, source: n ? 'nom' : m ? 'modif' : 'cite', p: periodeDuDocument(f.nom, n || m || c, doc, n ? 'nom' : m ? 'modif' : 'cite') };
    }).filter((f) => f.d || anneesDuNom(f.nom).annee !== null);
  const etat = (trouves, limite) => {
    if (trouves.length) return { etat: 'ok', limite, fichiers: trouves.map((f) => ({ nom: f.nom, lien: f.lien })) }; // D167 : limite gardée (case générique repassée « manque » par les débits)
    if (auj <= limite) return { etat: 'a_venir', limite };
    return { etat: doc.activite ? 'a_verifier' : 'manque', limite };
  };
  const marge = Number.isFinite(doc.marge) ? doc.marge : MARGE_JOURS; // COL13 (06/12) : marge propre au document (« marge » en jours, config)
  if (doc.freq === 'mois') {
    return doc.mois.map((m) => {
      // couvrePrecedent et moisSuivant : voir moisCouvert (même règle que la recherche partout)
      const t = bons.filter((f) => f.p && f.p.annee === an && f.p.mois === m);
      // moisSuivant : document du mois m qui arrive le mois d'après (relevé de gérance de novembre reçu début décembre)
      const [ah, mh] = doc.moisSuivant ? (m === 12 ? [an + 1, 1] : [an, m + 1]) : [an, m];
      const habituel = `${ah}-${p2(mh)}-${p2(Math.min(doc.jour || 5, 28))}`;
      return { periode: `${an}-${p2(m)}`, libelle: MOIS_NOMS[m - 1], ...etat(t, ajoute(habituel, marge)) };
    });
  }
  if (doc.freq === 'trimestre') {
    return [1, 2, 3, 4].map((q) => {
      const ms = [q * 3 - 2, q * 3 - 1, q * 3];
      const t = bons.filter((f) => f.p && f.p.annee === an && f.p.trimestre === q);
      return { periode: `${an}-T${q}`, libelle: `T${q}`, mois: ms, ...etat(t, ajoute(finMois(an, q * 3 - (doc.apresTrimestre ? 0 : 1)), marge)) }; // D381 : apresTrimestre = émis après la fin du trimestre
    });
  }
  if (doc.freq === 'an') {
    // papier de clôture (exerciceVu : appelé avec an = exercice + 1) : exercice an - 1
    const t = bons.filter((f) => f.p && f.p.annee === (doc.exerciceVu ? an - 1 : an));
    return [{ periode: String(an), libelle: String(an), ...etat(t, finMois(an + (doc.limiteAnSuivant && !doc.exerciceVu ? 1 : 0), doc.limite || 12)) }]; // limiteAnSuivant (COL13) : relevé annuel pris en janvier N + 1
  }
  if (doc.freq === 'unique') { // document à avoir une fois (acte, bail, tableau du prêt) : peu importe sa date
    // 04/12 (audit LMNP-M8) : les mots sont cherchés dans le nom du fichier ; le nom du dossier ne compte que si le document
    // le permet (dansDossier) : une photo rangée dans « Bail et état des lieux » n'est pas le bail
    const t = fichiers.filter((f) => f.pour === doc.id || (!f.parFiche && doc.mots.test(doc.dansDossier ? nfc(`${f.dossier || ''}/${f.nom}`) : nfc(f.nom)) && !EXCLU.test(nfc(f.nom))));
    return [{ periode: 'unique', libelle: 'une fois', ...(t.length ? { etat: 'ok', fichiers: t.slice(0, 5).map((f) => ({ nom: f.nom, lien: f.lien })) } : { etat: 'manque' }) }];
  }
  if (doc.freq === 'an-1') { // document de l'exercice précédent (liasse) : règle de exerciceDe (même que la recherche partout)
    const t = bons.filter((f) => f.p && f.p.annee === an - 1);
    return [{ periode: String(an), libelle: `exercice ${an - 1}`, ...etat(t, finMois(an, doc.limite || 6)) }];
  }
  if (doc.freq === 'cumul') { // export sur période : à jour si le plus récent date de moins de 40 jours
    const iso = (d) => `${d.an}-${p2(d.mois || 1)}-${p2(d.jour || 1)}`;
    const t = bons.filter((f) => f.d && f.source !== 'cite' && f.d.an >= an).sort((a, b) => iso(b.d).localeCompare(iso(a.d)));
    const recent = t.length && iso(t[0].d) >= ajoute(auj, -40);
    return [{ periode: String(an), libelle: t.length ? `à jour au ${iso(t[0].d).slice(8, 10)}/${iso(t[0].d).slice(5, 7)}` : 'à jour', ...(recent ? { etat: 'ok', fichiers: [{ nom: t[0].nom, lien: t[0].lien }] } : { etat: 'manque', limite: auj }) }];
  }
  if (doc.freq === 'an+1') {
    // reçu au 1er semestre de l'année suivante, ou plus tard si le nom cite l'année (« 2026-11 - BRED - Attestation intérêts prêt 2025 »)
    const t = bons.filter((f) => f.p && f.p.annee === an);
    return [{ periode: String(an), libelle: `reçu en ${an + 1}`, ...etat(t, finMois(an + 1, doc.limite || 3)) }];
  }
  return [];
}

// ---------- Vérifier partout avant de dire « manque » (26/11, demande de Franck) ----------
// Une case rouge n'est montrée que si le document est introuvable dans TOUT OneDrive (index de la mémoire Mon QG) :
// même mots que le document attendu, même période, et le nom ou le dossier cite le bien / la société.
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// 04/12 (audit LMNP-H3, gestion-H1/H2, chain-H5) : mêmes règles de période que les cases.
// 05/12 (audit 15, M2) : plus de copie des règles ici (elle passait { freq: 'trimestre' } sans le vrai document : « 2025-12-15 - Citya
// - exigible au 01.01.2026 » couvrait T4 2025 ailleurs et T1 2026 dans les cases). Le fichier est passé, seul et rattaché au VRAI
// document de la case, au moteur des cases lui-même (cases, ou casesGestion pour la gestion) : il couvre la case ssi le moteur la
// met « ok ». Seuls le nom et le dossier comptent (pas la date de modification d'un fichier vu ailleurs).
export function fichierCouvreCase(doc, c, f, moteur = cases, auj = aujourdhuiParis()) {
  if (f.parFiche && f.pour !== doc.id) return false; // 05/12 : fiche sûre d'un autre document
  if (c.periode === 'unique') return true;
  const an = Number(String(c.periode || '').slice(0, 4));
  if (!an) return false;
  const seul = { nom: nfc(f.nom), lien: f.lien, dossier: f.dossier, pour: doc.id, ...(f.pFiche ? { pFiche: f.pFiche } : {}) };
  // 05/12 (audit 16, m1) : la VRAIE date du jour (celle des cases) : un export « cumul » vieux de plus de 40 jours ne couvre rien
  return moteur(docDeLAnnee(doc, an), [seul], an, auj).some((x) => x.periode === c.periode && x.etat === 'ok');
}
export function trouverAilleurs(doc, c, fichiers, entite, moteur = cases, auj = aujourdhuiParis()) {
  doc = docDeLAnnee(doc, Number(String((c && c.periode) || '').slice(0, 4)));
  if (!doc || !doc.mots || String(doc.mots) === '/./' || !(c.etat === 'manque' || c.etat === 'introuvable')) return null;
  return fichiers.find((f) => {
    const nom = nfc(f.nom);
    if (EXCLU.test(nom) || !doc.mots.test(nom)) return false;
    // le bien ou la société : celui du dossier ou de la fin du nom (« … - Arles.pdf »), pas un mot au milieu (« était dans Arles »)
    const fin = nom.replace(/\.[a-z0-9]+$/i, '').split(' - ').pop();
    // 04/12 (audit 2) : nom brut, sans accents (casse gardée) et en minuscules : « dossier/CI » (Chelsy) se perdait en minuscules
    const ou = nfc(`${f.dossier}/${fin}`);
    if (entite && !entite.test(ou) && !entite.test(ou.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && !entite.test(sansAccents(ou))) return false;
    return fichierCouvreCase(doc, c, f, moteur, auj);
  }) || null;
}
export const marquerAilleurs = (c, f) => ({ ...c, etat: 'ok', fichiers: [{ nom: f.nom, lien: f.lien }], ailleurs: f.dossier });

// Dossiers lus pour un bien : ceux de l'année, plus ceux de l'année suivante quand le chemin dépend de l'année (audit chain-B6)
export function dossiersLus(b, an) {
  const out = b.dossiers.map((d) => (typeof d === 'function' ? d(an) : d));
  for (const d of b.dossiers) if (typeof d === 'function' && !out.includes(d(an + 1))) out.push(d(an + 1));
  return out;
}
// 04/12 (audit LMNP-H4) : un dossier commun (« Comptabilité & Fiscalité LMNP », lu avec ses sous-dossiers) ne garde que ses propres
// fichiers : ceux rangés dans le dossier d'un bien (LMNPaa/Le Havre…) sont à ce bien (un échéancier de prêt n'est pas la liasse)
export function fichiersPropres(b, fichiers, catalogue, an) {
  if (b.type === 'bien') return fichiers;
  const autres = catalogue.filter((x) => x.id !== b.id).flatMap((x) => [an - 1, an, an + 1].flatMap((a) => x.dossiers.map((d) => (typeof d === 'function' ? d(a) : d))));
  return fichiers.filter((f) => !autres.some((d) => f.dossier === d || String(f.dossier || '').startsWith(d + '/')));
}

// ---------- Documents attendus (09/11, décision de Franck) ----------
// Tout document qu'on attend (tâche ou relance Mon QG ouverte qui parle d'un document) apparaît dans « Ce qui manque »
// tant que la tâche n'est pas faite : l'outil ne dépend plus de la mémoire de Claude.
const DOC_ATTENDU = /attestation|facture|relev[ée]|\bavis\b|appels? de (fonds|provisions)|contrat|justificatif|[ée]ch[ée]ancier|tableau d.amortissement|certificat|quittance|\bbail\b|documents?/i;
// Reconnaître le bien dans un texte : champ « reconnaitre » de chaque bien (config/lmnp.json)
const BIEN_DE = siLu(() => BIENS.filter((b) => b.reconnaitre).map((b) => [b.nomCourt, b.reconnaitre])); // sans jeu privé : arrêt à l'usage (lot 72i)
export function bienDe(texte) { for (const [b, re] of BIEN_DE) if (re.test(texte)) return b; return 'Tous les biens'; }
export async function attendusMonQG() {
  const sortie = [];
  try {
    const d = await withRetry(() => notion(`data_sources/${config().dataSource}/query`, 'POST', {
      page_size: 100, filter: { and: [{ property: 'Domaine', select: { equals: 'Immobilier' } }, { property: 'Archivé', checkbox: { equals: false } }, { property: 'Type', select: { equals: 'Tâche' } }] }
    }));
    for (const t of (d.results || []).map(toItem)) {
      const texte = `${t.title} ${t.detail || ''}`;
      if (DOC_ATTENDU.test(texte) && !(CONFIG_LMNP.horsLmnp && CONFIG_LMNP.horsLmnp.test(texte))) sortie.push({ bien: bienDe(texte), titre: t.title, source: 'Tâche Mon QG', date: t.date ? String(t.date.start).slice(0, 10) : null, lien: t.url });
    }
  } catch (e) { sortie.push({ bien: 'Tous les biens', titre: 'Tâches Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  try {
    for (const r of await openRelances()) {
      const texte = `${r.dossier} ${r.contact || ''} ${r.projet || ''}`;
      if ((r.projet === 'LMNP' || (/lmnp|copro|syndic|loyer|appel de/i.test(texte) || CABINET.motif.test(texte))) && DOC_ATTENDU.test(texte + ' ' + (r.notes || '')))
        sortie.push({ bien: bienDe(texte), titre: r.dossier, source: `Relance (${r.contact || '?'})`, date: r.prochaine_relance, lien: r.lien });
    }
  } catch (e) { sortie.push({ bien: 'Tous les biens', titre: 'Relances Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  return sortie;
}

// ---------- Point complet ----------
let cache = null; // { cle, t, data }
// ---------- Pointage bancaire (robot GitHub lmnp-pointage, chaque mois) ----------
// Relevés des comptes des biens + noms de tous les justificatifs LMNP + décisions de Franck → le robot pointe, puis dépose le résultat.
// [dossier sous {BANQUES}, nom du compte] ou { dossier, compte, ouvert, ferme } (V3 : dates d'ouverture et de fermeture) : config/lmnp.json
const COMPTES_POINTES = (CONFIG_LMNP.comptesPointes || []).map((x) => (Array.isArray(x) ? [x[0], x[1], x[2] || {}] : [x.dossier || x.compte, x.compte, x]));
export const pointageChemin = (an) => `${COMPTA(an)}/Pointage bancaire.json`;
export const decisionsChemin = (an) => `${COMPTA(an)}/Pointage décisions.json`;
export const reglesChemin = (an) => `${COMPTA(an)}/Points réglés.json`; // 03/12 : registre des points réglés (s'ajoute à REGLES_INITIALES)
// Provisions (comptes 408 : factures non parvenues) au 31/12 de l'année N-1, lues dans le grand livre : [{ fournisseur, montant, compte }]
export const provisionsChemin = (an) => `${COMPTA(an)}/Provisions N-1.json`;
// Provisions connues au 31/12 de N-1 (compte 408100 du grand livre Fideliance). Le fichier « Provisions N-1.json » s'y ajoute.
export const PROVISIONS_INITIALES = siLu(() => CONFIG_LMNP.provisionsInitiales || {}); // config/lmnp.json
export const contenuJson = (at, chemin) => g(at, cheminApi(chemin) + ':/content'); // 404 = null ; 05/12 (audit 9) : une panne lève (avant : null = « absent »)
export const PAS_COMPTE_DEPENSES = /\bPEA\b|titres|livret|\bLDDS\b|\bCEL\b|\bCSL\b|\bPEL\b|d[ée]p[oô]t (a|à) terme|\bDAT\b|bourse|couponnement|instruments financiers|facturation \d{4}|\bIFU\b|attestation/i;
// debut : début de la requête (budget de lecture des échéanciers, api/_echeanciers.js › budgetLecture, limite de 60 s)
export async function sourcesPointage(at, an, { debut = Date.now() } = {}) {
  an = Number(an);
  const releves = [];
  // 26/11 : aussi le compte de Chelsy Invest (dépenses des sociétés et note de frais, robots/depenses.mjs)
  const sources = [...COMPTES_POINTES.filter(([d], i) => COMPTES_POINTES.findIndex(([x]) => x === d) === i).map(([d, c]) => [`${BANQUES}/${d}`, familleBunq(d, c) ? 'bunq' : c, null]) /* V3 : un dossier lu une fois ; famille bunq d'après le dossier */, ...CONFIG_LMNP.pointageSocietes.releves.map((r) => [r.dossier, r.compte, r.filtre || null])];
  for (const [dossier, compte, filtre] of sources) {
    for (const a of [an, an + 1]) {
      // pas de sous-dossier par année (Chelsy) : les relevés de l'année sont à la racine, nommés « AAAA… »
      const r = (await g(at, cheminApi(`${dossier}/${a}`) + ':/children?$top=999')) || await g(at, cheminApi(dossier) + ':/children?$top=999').then((x) => x && { value: (x.value || []).filter((it) => it.name.startsWith(String(a))) });
      for (const it of (r && r.value) || []) {
        // 26/11 : relevés d'épargne et de bourse rangés dans les mêmes dossiers (PEA, livrets, CSL, dépôt à terme…) : pas des comptes de dépenses
        // (erreur du 26/11 : 195 achats d'actions du PEA affichés « justificatif manquant » dans le LMNP 2026)
        if (!it.file || !/\.pdf$/i.test(it.name) || (filtre && !filtre.test(it.name)) || PAS_COMPTE_DEPENSES.test(it.name)) continue;
        if (!garderReleveAnSuivant(it.name, compte, an, a)) continue; // relevé de janvier suivant (fin décembre) ; 07/12 (M4) : export cumulé dont la période du nom touche l'année
        const bunq = compte === 'bunq'; // V3 : lecteur choisi sur la famille ; sous-compte d'après le nom (« bunq » seul : à renommer)
        releves.push({ nom: it.name, compte: bunq ? compteBunq(it.name, comptesAttendus(COMPTES_POINTES, POINTAGE.biensCompte).map((c) => c.compte).filter((c) => c.startsWith('bunq '))) : compte, bunq, url: it['@microsoft.graph.downloadUrl'] });
      }
    }
  }
  const { fichiers } = await fichiersDe(at, LMNP);
  const justifs = fichiers.map((f) => `${f.dossier.slice(LMNP.length + 1)}/${f.nom}`.replace(/^\//, ''));
  // point 3 (07/12) : décisions par marchand et règles validées l'an dernier valent encore (api/_marchands.js)
  const decisions = fusionnerReglesAnterieures((await contenuJson(at, decisionsChemin(an))) || {}, (await contenuJson(at, decisionsChemin(an - 1))) || {});
  // justificatifs des sociétés (factures et notes de frais), chemin « FCI/… » ou « Chelsy/… »
  const justifsSocietes = {};
  for (const { nom, dossiers: modeles } of CONFIG_LMNP.pointageSocietes.justificatifs) {
    const dossiers = modeles.map((d) => (typeof d === 'function' ? d(an) : d));
    justifsSocietes[nom] = [];
    for (const d of dossiers) { const { fichiers: fs } = await fichiersDe(at, d).catch(() => ({ fichiers: [] })); justifsSocietes[nom].push(...fs.map((f) => `${nom}/${f.dossier.split('/').slice(-2).join('/')}/${f.nom}`)); }
  }
  const paypal = await (await import('./_gestion.js')).paypalJugees(at, an).catch((e) => { if (e.reconnect) throw e; return { lignes: [], erreur: `PayPal non lu (${e.message})` }; }); // 06/12 : note de frais FCI
  // V5 fin (07/12) : échéanciers et contrats lus (texte), seuls justificatifs exacts d'une mensualité (api/_echeanciers.js)
  // relecture du 07/12 (M3) : PDF à texte seulement, sans OCR, texte complet ; 3 à la fois ; budget min(15 s, reste des 60 s)
  const E = await import('./_echeanciers.js');
  const chemin = (f) => `${f.dossier.slice(LMNP.length + 1)}/${f.nom}`.replace(/^\//, '');
  const { echeanciers } = await E.echeanciersLus(fichiers, chemin, (f) => E.lireTexteEcheancier(at, f), { an, debut });
  // D78 (09/12) : papiers de prêt de la banque (pause, report, tableau rectificatif) lus ici, mois suspendus appliqués par le calcul
  // de ce que rapporte la location (api/_compta_cashflow.js) ; même lecture (texte du PDF, sans OCR), reste du budget de 60 s
  const { dateDuNom } = await import('./_rapprochement.js');
  const annee = (f) => Number(String(dateDuNom(`${f.dossier || ''}/${f.nom}`).date || '').slice(0, 4)) || 0;
  const PP = await import('./_pret_papier.js');
  const { papiers: papiersPret, nonLus: papiersPretNonLus } = await PP.papiersPretLus(fichiers, chemin, (f) => E.lireTexteEcheancier(at, f), { an, annee, budget: E.budgetLecture(debut) });
  // D101 (13/12) : montant lu dans la fiche (qg_pieces) des papiers dont le nom n'a pas de montant (appel de copro, avis d'échéance) ;
  // base illisible = aucun montant lu (le pointage garde alors ses questions), jamais un montant deviné
  const sansMontant = fichiers.filter((f) => !/\d[,.]\d{2}\s*(€|EUR)/i.test(f.nom));
  const { fiches: fichesLues, erreur: montantsErreur } = await fichesPour(sansMontant.map((f) => f.id));
  const montantsLus = (await import('../robots/pointage_regles.mjs')).montantsDesFiches(sansMontant.map((f) => ({ id: f.id, chemin: chemin(f), modifie: f.modifie })), fichesLues);
  const lots = fichiers.filter((f) => /\btickets?\b|\blot\b/i.test(f.nom) && Math.abs(annee(f) - an) <= 1), { textes, erreur: ticketsErreur } = await (await import('./_scans.js')).textesLus(lots.map((f) => f.id), { delai: Math.max(1000, Math.min(10000, E.budgetLecture(debut))) }); // D174 : chaque ticket des PDF de tickets groupés
  const ticketsLus = (await import('../robots/pointage_regles.mjs')).montantsDesTickets(lots.map((f) => ({ id: f.id, chemin: chemin(f) })), textes);
  return { an, releves, justifs, decisions, justifsSocietes, paypal, echeanciers, papiersPret, papiersPretNonLus, montantsLus, ticketsLus, ...(montantsErreur ? { montantsErreur } : {}), ...(ticketsErreur ? { ticketsErreur } : {}) };
}
export async function deposerPointage(at, an, data) {
  an = Number(an);
  if (!data || !Array.isArray(data.lignes)) return { erreur: 'données illisibles' };
  const dep = data.depenses && typeof data.depenses === 'object' ? { lignes: (data.depenses.lignes || []).slice(0, 3000), ndf: (data.depenses.ndf || []).slice(0, 60), ecarts: (data.depenses.ecarts || []).slice(0, 500) } : undefined;
  const p = /** @type {any} */ ({ an, maj: new Date().toISOString(), compte: data.compte || {}, lignes: data.lignes.slice(0, 3000), depenses: dep, ...(Array.isArray(data.papiersPret) ? { papiersPret: (await import('./_pret_papier.js')).papiersPretValides(data.papiersPret) } : {}), ...(Array.isArray(data.entrees) ? { entrees: data.entrees.slice(0, 3000), entreesCoupees: Math.max(0, data.entrees.length - 3000), versements: (data.versements || []).slice(0, 1000) } : {}), ...(Array.isArray(data.releves) ? { releves: data.releves.slice(0, 2000), relevesNonLus: (Array.isArray(data.relevesNonLus) ? data.relevesNonLus : []).slice(0, 500), autresDocuments: (Array.isArray(data.autresDocuments) ? data.autresDocuments : []).slice(0, 500) } : {}), ...(Array.isArray(data.doublons) ? { doublons: data.doublons.slice(0, 1000), doublonsCoupes: Math.max(0, data.doublons.length - 1000) } : {}) }); // V3 : relevés lus et non lus // 06/12 (COL12) : entrées d'argent ; au-delà de 3000 : alerte, jamais tu
  // 06/12 (V6) : dans la file du fichier ; les décisions du fichier sont réappliquées au moment du dépôt (une décision prise
  // pendant le passage du robot n'est pas effacée). Décisions illisibles : dépôt tel quel, refait au prochain passage.
  await enFile(`fichier|${pointageChemin(an)}`, async () => {
    const decisions = await lireJsonStrict(at, decisionsChemin(an)).catch((e) => {
      if (e.reconnect) throw e;
      console.warn('pointage : décisions non relues', e.message);
      return {};
    });
    const aRefaire = Object.keys(decisions).filter((cle) => p.lignes.some((l) => l.cle === cle && (statutJuge(l) === 'à justifier' || l.parDefaut)));
    for (const cle of aRefaire) appliquerAuPointage(p, cle, decisions[cle]);
    (await import('./_marchands_op.js')).reappliquerDecisions(p, decisions); // point 3 : décisions par marchand et règles validées
    const r = await fetch(`${G}${cheminApi(pointageChemin(an))}:/content`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
      body: JSON.stringify(p)
    });
    if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  });
  cache = null; if (!(/** @type {any} */ (CONFIG_LMNP.anneesCloses || {}))[an]) await (await import('./_papiers_a_toi.js')).apresDepot(an, () => lirePointage(at, an)).catch((e) => { if (e && e.reconnect) throw e; console.warn('À toi (papiers) non mis à jour :', e && e.message); }); return { ok: true }; // D314 : reste sans preuve = demande « À toi de faire », jamais bloquant
}

// 26/11 : dépenses d'une société (écran FCI ou Chelsy, onglet « Dépenses du mois ») : lignes, notes de frais, écarts
export async function lireDepenses(at, an, societe) {
  const p = await contenuJson(at, pointageChemin(Number(an)));
  if (!p) return { an: Number(an), societe, absent: true, lignes: [], ndf: [], ecarts: [] };
  const d = p.depenses || { lignes: [], ndf: [], ecarts: [] };
  const de = (l) => String(l.societe || '').startsWith(societe);
  return { an: Number(an), societe, maj: p.maj, robotAncien: !p.depenses, lignes: d.lignes.filter(de).map((l) => ({ ...l, statutJuge: statutJuge(l) })) /* V3 : « justifié » sans papier = à justifier à l'écran */, ndf: d.ndf.filter((n) => n.societe === societe), ecarts: d.ecarts.filter(de) };
}
// Mode « On en est où ? » : réponse de Franck sur un document manquant.
// cle = doc|<bien>|<doc>|<période>  ;  decision = 'sansobjet' (n'existe pas cette fois), 'introuvable' (il existe mais Franck ne l'a pas)
//   ou 'depose' (mis dans A TRAITER, le rangement le classe)
// cle = fic|<id OneDrive>  ;  decision = '<bien>|<doc>' (ce fichier est ce document) ou 'ignore' (pas un document à suivre)
export function cleDoc(bien, doc, periode) { return `doc|${bien}|${doc}|${periode}`; }
export function decisionValide(cle, decision) {
  cle = String(cle || ''); decision = String(decision || '');
  if (/^doc\|[a-z]+\|[a-z0-9]+\|[\w-]+$/i.test(cle)) return /^(sansobjet|introuvable|depose)$/.test(decision);
  if (/^fic\|[\w!.-]{4,200}$/.test(cle)) return /^(ignore|doublon|suivre|[a-z]+\|[a-z0-9]+)$/i.test(decision); // 05/12 (COL4) : « doublon », « suivre » (nouveau papier à suivre) = ce fichier seul, rien appris
  if (/^dbl\|[\w!.-]{4,200}\|[\w!.-]{4,200}$/.test(cle)) return decision === 'pasdoublon'; // D216 : deux papiers différents (cette paire seule)
  return false;
}
// Applique les réponses de Franck aux cases d'un document (pur, testable) :
// « sans objet » → la case compte comme réglée (le document n'existe pas) ;
// « introuvable » → il existe mais Franck ne l'a pas : case grise, ni comptée reçue ni redemandée (17/11, décision de Franck) ;
// « déposé » → reste manquante 3 jours au plus, marquée « déposé » (le rangement du soir la classe)
export function appliquerDecisions(bienId, doc, cs, decisions, auj) {
  return cs.map((c) => {
    const d = decisions[cleDoc(bienId, doc.id, c.periode)];
    if (!d || c.etat === 'ok' || c.etat === 'a_venir') return c;
    if (d === 'sansobjet') return { ...c, etat: 'ok', decision: 'sansobjet' };
    if (d === 'introuvable') return { ...c, etat: 'introuvable', decision: 'introuvable' };
    const m = /^depose\|(\d{4}-\d\d-\d\d)$/.exec(d);
    if (m && (Date.parse(auj) - Date.parse(m[1])) / 86400000 <= 3) return { ...c, depose: m[1] };
    return c;
  });
}
// 16/11 : ces 4 documents avaient été marqués « sans objet » alors qu'ils existent mais restent introuvables
// (contrat Cleerz, DPE d'Arles, factures des meubles d'Arles et de Saint-Maurice) : ils passent en « introuvable ».
export const INTROUVABLES = CONFIG_LMNP.introuvables || [], ANNEES_CLOSES = CONFIG_LMNP.anneesCloses || {}; // config/lmnp.json ; 04/12 : année close = rien à demander
// 04/12 : Arles DPE et meubles « introuvable » en 2026 mais rouges en 2025 : la décision d'un document unique vaut pour toutes les années.
export function decisionsCorrigees(decisions, autresAnnees = []) {
  const d = { ...(decisions || {}) };
  // 05/12 (audit 12, m2) : « ignorer » un fichier (fic|<id>) vaut aussi pour toutes les années
  for (const o of autresAnnees) for (const [k, v] of Object.entries(o || {})) if ((/\|unique$/.test(k) || (/^fic\|/.test(k) && v === 'ignore')) && !(k in d)) d[k] = v;
  for (const k of INTROUVABLES) if (!d[k] || d[k] === 'sansobjet') d[k] = 'introuvable';
  return d;
}
// « À classer » : fichiers de l'année rangés dans les dossiers d'un bien qui ne correspondent à aucun document attendu
// (ni à une facture de dépense : nom avec un montant en €, contrôlée par le pointage). Franck dit ce que c'est. Pur, testable.
// 26/11 (Franck : « 117 cartes ») : seuls les PDF et photos peuvent être un justificatif à classer ;
// les documents de travail (guides, livrets, contrats de voyageurs, devis, notes, listes, captures) ne sont jamais demandés
const TYPE_DOC = /\.(pdf|jpe?g|png|heic)$/i;
const PAS_JUSTIFICATIF = CONFIG_LMNP.pasJustificatif; // documents de travail jamais demandés (config/lmnp.json). // 26/11 : une dépense (facture d'achat, ticket) se suit par les dépenses, pas ici
const MONTANT = /\d[\d .]*[,.]\d\d\s*(€|eur)/i;
// 05/12 (audit 11, M1) : un fichier RECONNU mais SANS période ne disparaît jamais : il est « à classer » partout, même dans les
// dossiers où les inconnus ne sont pas signalés (banques et fiscal LMNP, groupes « sansClasser » ou « tout fichier » des sociétés :
// opts.reconnusSeulement) et même sans aucune date dans le nom (il est dans les dossiers lus pour l'année). opts.periode(nom, d, doc, f) :
// période propre à l'appelant (revenus « apres » des sociétés : dossier « Revenus AAAA »), sinon periodeDuDocument.
// 05/12 (audit 12, m2/m4) : année portée par le dossier (« LMNP25 », « 2025 », « Revenus 2025 ») ; null = dossier permanent du bien
export const anneeDuDossier = (chemin) => {
  for (const s of String(chemin || '').split('/').reverse().map((x) => nfc(x).trim())) {
    const m = /^LMNP\s?(\d\d)$/i.exec(s) || /^(?:(?:revenus|exercice|ann[ée]e)\s+)?(20\d\d)$/i.exec(s);
    if (m) return m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  }
  return null;
};
const HORS_SUIVI = /(?:^|\/)[^/]*\b(?:locataires?|litiges?)\b[^/]*(?:\/|$)/i;
export function nonReconnus(docs, fichiers, an, decisions = {}, opts = {}) {
  const vus = new Set();
  const periode = opts.periode || ((nom, d, doc) => periodeDuDocument(nom, d, doc, dateDuNom(nom) ? 'nom' : 'cite'));
  const closes = opts.anneesCloses || ANNEES_CLOSES; // config/lmnp.json ; les sociétés (_gestion.js) n'ont pas d'année close : {}
  docs = docs.map((doc) => docDeLAnnee(doc, an)); // 05/12 (audit 16, m2) : même document que les cases de l'année
  return fichiers.filter((f) => {
    if (!f.id || vus.has(f.id)) return false;
    vus.add(f.id);
    const nom = nfc(f.nom);
    if (f.pour || f.ignoreParRegle || decisions[`fic|${f.id}`] || !TYPE_DOC.test(nom) || EXCLU.test(nom) || MONTANT.test(nom) || PAS_JUSTIFICATIF.test(nom)) return false;
    const d = dateDuNom(nom) || anneeDuNom(nom); // 04/12 (audit gestion-M7) : un nom sans date mais qui cite l'année n'est plus invisible
    // opts.tous : dossier propre à un document (relevés d'une banque) : chaque fichier y est ce document
    const lus = opts.tous ? docs : docs.filter((doc) => doc.mots && String(doc.mots) !== '/./' && (doc.mots.test(nom) || (doc.freq === 'unique' && doc.mots.test(`${f.dossier || ''}/${nom}`))));
    // 04/12 (audit 5, M1) : reconnu mais sans période pour aucun de ses documents (ni mois, ni trimestre, ni exercice) : signalé, pas avalé
    const sansPeriode = lus.length > 0 && lus.every((doc) => doc.freq !== 'unique' && doc.freq !== 'cumul' && !periode(nom, d, doc, f));
    // 05/12 (audit 12) : sans date dans le nom, l'année est celle du dossier (m4 : « LMNP25/Le Havre/Scan facture plombier.pdf » est
    // à classer en 2025) ; dossier permanent du bien (m2) : proposé UNE fois, l'année de sa date de modification (sinon l'année en cours)
    // 05/12 (audit 13, m1) : année de modification close (anneesCloses : fermerAnnee vide « à classer ») → première année ouverte après
    let anF = d ? d.an : (anneeDuDossier(f.dossier) || (dateModif(f.modifie) || {}).an || Number(aujourdhuiParis().slice(0, 4)));
    if (!d && !anneeDuDossier(f.dossier)) while (closes[anF]) anF++;
    if (sansPeriode) return anF === an;
    if (opts.reconnusSeulement || anF !== an || (!d && !anneeDuDossier(f.dossier))) return false;
    return !lus.length && !HORS_SUIVI.test(f.dossier || ''); // 05/12 (Franck) : dossiers locataires et litiges = pièces hors compta, jamais « à classer »
  }).map((f) => ({ id: f.id, nom: f.nom, lien: f.lien, dossier: f.dossier, ...(f.modifie ? { modifie: f.modifie } : {}) })); // 05/12 (COL4) : âge dans la boîte
}
// Questions LMNP posées à Franck (Journal Mon QG, Type Coach, Titre « LMNP : … », pas encore répondues)
// 04/12 (audit LMNP-M11) : registre « Points réglés.json » par année (alimenté par etatLMNP), vidé dès qu'un point est noté
const reglesCache = new Map();
/** 06/12 (V6) : après une décision (état LMNP) ou une écriture du registre (chiffres), seul le cache utile est vidé. */
export const oublierEtat = () => { cache = null; };
export const oublierChiffres = () => { cacheChiffres = null; };
/** @param {number|null} [an] @param {any[]|null} [registre] */
export function oublierCaches(an = null, registre = null) {
  cache = null; cacheChiffres = null;
  if (an != null) { if (Array.isArray(registre)) reglesCache.set(Number(an), registre); else reglesCache.delete(Number(an)); } else reglesCache.clear();
}
export async function questionsLMNP() {
  try {
    const d = await withRetry(() => notion(`data_sources/${(process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim()}/query`, 'POST', {
      page_size: 30, sorts: [{ property: 'Quand', direction: 'ascending' }],
      filter: { and: [{ property: 'Type', select: { equals: 'Coach' } }, { property: 'Statut', select: { equals: 'À valider' } }, { property: 'Titre', title: { starts_with: 'LMNP' } }] }
    }));
    const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((x) => x.plain_text).join('');
    const toutes = (d.results || []).map((r) => ({ rowId: r.id, texte: txt(r.properties.Titre).replace(/^LMNP\s*:\s*/, ''), detail: txt(r.properties['Résumé']) }));
    // 03/12 (règle R4) : une question dont la réponse existe déjà dans le registre des points réglés n'est jamais posée
    // + lignes « RÉGLÉ » des fiches Notion (lecture seule ; si Notion ne répond pas, le registre fixe suffit)
    let deFiches = [];
    try { const { dossiersOuverts } = await import('./_dossiers.js'); deFiches = entreesDepuisFiches([...(await dossiersOuverts()), ...(await dossiersOuverts({ archives: true }))], { annee: Number(aujourdhuiParis().slice(0, 4)) }); } catch { /* registre fixe */ }
    const registre = [...REGLES_INITIALES, ...deFiches, ...registreLMNP(Number(aujourdhuiParis().slice(0, 4)))];
    return toutes.filter((q) => peutPoserQuestion({ texte: `${q.texte} ${q.detail}` }, registre).poser);
  } catch (e) { // 04/12 (audit LMNP-B6) : Notion en panne ≠ « aucune question » : l'erreur remonte (erreurs de lecture de l'écran)
    throw Object.assign(new Error('questions LMNP illisibles : ' + e.message), { reconnect: false });
  }
}
export const resumePointage = (lignes) => resumeDuPointage(lignes, bienDe); // V3 : règle pure dans api/_banque_juge.js
async function lirePointage(at, an) {
  const p = await contenuJson(at, pointageChemin(an));
  if (!p || !Array.isArray(p.lignes)) return null;
  const { aJustifier, parMois } = resumePointage(p.lignes);
  // 06/12 (COL12) : entrées d'argent jugées avec l'onglet Recettes et les décisions du moment (api/_lmnp_entrees.js)
  const close = !!(/** @type {any} */ (CONFIG_LMNP.anneesCloses || {})[an]); // V3 : année close = relevés plus attendus (comme banqueExemptee)
  const juge = jugerBanque(p.lignes, Date.now(), { attendue: !close, an, couverture: couverturePointage(p), comptes: comptesAttendus(COMPTES_POINTES, POINTAGE.biensCompte), nonLus: p.relevesNonLus || [], releves: Array.isArray(p.releves) ? p.releves : null }); // 07/12 (M5) : opération avant l'ouverture déclarée = alerte
  const LE = await import('./_lmnp_entrees.js');
  const lire = { releves: async () => (await import('./_compta_releves.js')).relevesMemo(at, an), // onglets Recettes et Charges lus une fois ; D346 : relevés de versement (versement lu = entrée expliquée)
    registre: async () => { const [recettes, charges] = await Promise.all(['Recettes', 'Charges'].map((o) => lireOnglet(at, registreChemin(an), o))); return { recettes, charges }; },
    // point 6 (07/12) : décisions par émetteur de l'an dernier valent encore (comme les marchands du point 3)
    decisions: async () => { const [n, n1] = await Promise.all([contenuJson(at, decisionsChemin(an)), contenuJson(at, decisionsChemin(an - 1)).catch((e) => { if (e && e.reconnect) throw e; throw new Error(`décisions ${an - 1} illisibles (${(e && e.message) || e})`); })]); return fusionnerReglesAnterieures(n || {}, n1 || {}); },
    // 07/12 (COL12) : historiques annuels de plateforme relus, avec leur date de modification (mémoire de texteDe invalidée)
    texte: (/** @type {string} */ c) => LE.texteHistorique(LMNP, c, { meta: (f) => g(at, cheminApi(f) + '?$select=lastModifiedDateTime'), texteDe: async (f) => (await import('./_compta.js')).texteDe(at, f) })
  };
  const entrees = await LE.entreesDuPointage(p, lire, { close });
  // D102 (audit de forme du 13/12, correction 2 : un seul chiffre par sujet) : toutes les dépenses « à justifier » (récentes et en
  // retard) jointes à la banque jugée : l'onglet Papiers, l'Accueil, l'Agenda et le Bilan comptable comptent la même liste
  // (longueur = parStatut « à justifier »), au lieu des seules lignes rattachées à une case du mois (manquants[].debits).
  return { maj: p.maj, compte: p.compte, aJustifier, parMois, juge: { ...juge, aJustifierListe: aJustifier, entrees, ...(Array.isArray(p.autresDocuments) && p.autresDocuments.length ? { autresDocuments: p.autresDocuments } : {}), bloquantDebits: juge.bloquant, bloquant: juge.bloquant || !!entrees.bloquant } };
}

/** @param {any} at @param {{ an?: any, frais?: boolean }} [opts] */
export async function etatLMNP(at, { an, frais = false } = {}) {
  const auj = aujourdhuiParis();
  an = Number(an) || Number(auj.slice(0, 4));
  const cle = String(an);
  if (!frais && cache && cache.cle === cle && Date.now() - cache.t < 5 * 60000) return { ...cache.data, depuisCache: true };

  // Réglages de Franck (onglet Collecte) et ses réponses (« On en est où ? »), lus en même temps
  // 03/12 audit : une lecture qui échoue ne doit pas passer sous silence (sinon les décisions de Franck disparaissent de l'écran sans alerte)
  const erreursLecture = [];
  const lireOuNote = (chemin, nom) => g(at, cheminApi(chemin) + ':/content').catch((e) => { if (e.reconnect) throw e; erreursLecture.push(`${nom} : ${e.message}`); return null; });
  const [reglages, decisionsLues, reglesLues, decAvant, decApres] = await Promise.all([lireOuNote(reglagesChemin(an), 'réglages'), lireOuNote(decisionsChemin(an), 'décisions'), lireOuNote(reglesChemin(an), 'points réglés'), lireOuNote(decisionsChemin(an - 1), `décisions ${an - 1}`), lireOuNote(decisionsChemin(an + 1), `décisions ${an + 1}`)]); // audit 9 : plus de panne muette
  if (Array.isArray(reglesLues)) reglesCache.set(an, reglesLues);
  const CATALOGUE = catalogueRegle(BIENS, reglages);
  // Tous les dossiers à lire (une seule lecture par dossier, en parallèle par bien)
  const chemins = new Set();
  for (const b of CATALOGUE) {
    for (const d of dossiersLus(b, an)) chemins.add(d);
    for (const doc of b.docs) if (doc.dossier) { chemins.add(`${doc.dossier}/${an}`); chemins.add(`${doc.dossier}/${an + 1}`); }
  }
  const lus = new Map();
  const liste = [...chemins];
  for (let i = 0; i < liste.length; i += 4) {
    const lot = liste.slice(i, i + 4);
    const r = await Promise.all(lot.map((c) => fichiersDe(at, c).catch((e) => { if (e.reconnect) throw e; return { fichiers: [], erreur: e.message }; })));
    lot.forEach((c, k) => { const x = /** @type {any} */ (r[k]); lus.set(c, x); if (x.erreur) erreursLecture.push(`${c} : ${x.erreur}`); }); // 04/12 (audit LMNP-M7) : jamais en silence
  }

  // 26/11 : index de tout OneDrive (mémoire Mon QG), pour vérifier chaque case rouge avant de la montrer
  let partoutErreur = null; const t0 = Date.now();
  const partout = await import('./_souvenirs.js').then((m) => Promise.all([an, an + 1].map((a) => m.fichiersDesAnnees([a]))).then((l) => l.flat())).catch((e) => { partoutErreur = e.message; return []; }); const msPartout = Date.now() - t0;
  const ENTITE = Object.fromEntries(CATALOGUE.filter((b) => b.entite).map((b) => [b.id, b.entite])); // config/lmnp.json « entite »
  const decisions = decisionsCorrigees(decisionsLues, [decAvant, decApres]);
  // 05/12 (plan collecte sans trou, étape 2) : fiches d'identité (contenu lu) ; base en panne = nom seul + source non lue (orange, jamais vert)
  const { fiches, erreur: fichesErreur } = await fichesPour([...lus.values()].flatMap((x) => (x.fichiers || []).map((f) => f.id)));
  const doublons = retirerDoublons(lus, fiches, decisions); // 06/12 (COL19) : même fournisseur, date et montant = compté une fois, l'autre signalé
  const biens = CATALOGUE.map((b) => {
    const dossiersBien = b.dossiers.map((d) => (typeof d === 'function' ? d(an) : d));
    // fichier classé à la main par Franck : fic|<id> = '<bien>|<doc>'
    const classe0 = (f) => { const v = decisions[`fic|${f.id}`]; return v && v.startsWith(b.id + '|') ? { ...f, pour: v.slice(b.id.length + 1) } : f; };
    const docsAn = b.docs.map((d) => docDeLAnnee(d, an)), classe = (f) => appliquerFiches([classerParRegle(classe0(f), fiches && fiches.get(f.id), b.id, decisions, docsAn)], fiches, b.id, docsAn)[0]; // choix de Franck d'abord, puis sa règle apprise (COL4), puis la fiche
    const fichiersBien = fichiersPropres(b, dossiersBien.flatMap((c) => (lus.get(c) || {}).fichiers || []), CATALOGUE, an).map(classe);
    // 04/12 (audit chain-B6) : la collecte range par date de RÉCEPTION (relevé de décembre reçu en janvier → dossier de l'année suivante) :
    // les cases lisent aussi le dossier N+1 du bien (les règles de période trient) ; « à classer » ne regarde que l'année
    const fichiersCases = [...fichiersBien, ...fichiersPropres(b, dossiersLus(b, an).filter((c) => !dossiersBien.includes(c)).flatMap((c) => (lus.get(c) || {}).fichiers || []), CATALOGUE, an).map(classe)];
    const absents = dossiersBien.filter((c) => (lus.get(c) || {}).absent);
    const docs = b.docs.map((d0) => {
      const doc = docDeLAnnee(d0, an); // 05/12 (audit 16, m2) : document de l'année partout (cases, décisions, demandes, ligne)
      const src = doc.dossier ? [`${doc.dossier}/${an}`, `${doc.dossier}/${an + 1}`].flatMap((c) => (lus.get(c) || {}).fichiers || []).map(classe) : fichiersCases;
      const cs = appliquerDecisions(b.id, doc, cases(doc, src, an, auj), decisions, auj)
        .map((c) => { const t = ENTITE[b.id] ? trouverAilleurs(doc, c, partout, ENTITE[b.id], cases, auj) : null; return t ? marquerAilleurs(c, t) : c; });
      return { id: doc.id, nom: doc.nom, freq: doc.freq, collecte: doc.collecte, source: doc.collecte === 'mail' ? 'mail' : doc.collecte === 'toi' ? 'toi' : 'site', ou: doc.ou || '', ...(doc.boite ? { boite: doc.boite } : {}), activite: !!doc.activite, regle: !!doc.regle, ajout: !!doc.ajout, cases: cs };
    }).filter((d) => d.cases.length); // document absent cette année-là (parAn) : pas de ligne
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat]++;
    // 05/12 (audit 11, M1) : banques et fiscal : pas d'inconnus signalés, mais un fichier reconnu sans période y est « à classer »
    // dossier propre d'un document (« {BANQUES}/BRED/2025 ») : tout fichier de l'année y est ce document ; sans période → à classer
    const aClasser = [...nonReconnus(b.docs, fichiersBien, an, decisions, { reconnusSeulement: b.id === 'banques' || b.id === 'fiscal' }),
      ...b.docs.filter((doc) => doc.dossier).flatMap((doc) => nonReconnus([doc], ((lus.get(`${doc.dossier}/${an}`) || {}).fichiers || []).map(classe), an, decisions, { tous: true }))];
    const nomReconnu = (f) => docsAn.some((d) => d.mots && String(d.mots) !== '/./' && d.mots.test(nfc(f.nom)) && !EXCLU.test(nfc(f.nom)));
    aClasser.push(...aClasserDouteux(fichiersBien, docsAn, an, Number(auj.slice(0, 4)), nomReconnu).filter((x) => !aClasser.some((y) => y.id === x.id) && !decisions[`fic|${x.id}`])); // fiche peu sûre : jamais « ok » seule ; 05/12 : fichier déjà tranché par Franck (ignore, doublon…) = plus à classer
    return { id: b.id, nom: b.nom, couleur: b.couleur, gestion: b.gestion, docs, compte, dossiersAbsents: absents, aClasser, aSuivre: fichiersBien.filter((f) => /^suivre\|/.test(String(decisions[`fic|${f.id}`] || '')) && !nomReconnu(f)).map((f) => ({ nom: f.nom, dossier: f.dossier, depuis: String(decisions[`fic|${f.id}`]).slice(7) })) }; // COL4 : nouveau papier à suivre = case à ajouter au catalogue ; 05/12 : sorti de la liste dès que le catalogue le reconnaît
  });

  const [attendus, pointage, questions] = await Promise.all([attendusMonQG(), lirePointage(at, an).catch((e) => { if (e.reconnect) throw e; erreursLecture.push(`pointage bancaire : ${e.message}`); return null; }), questionsLMNP().catch((e) => { erreursLecture.push(e.message); return []; })]);
  // Dépenses ponctuelles (achats, travaux, réparations, notes de frais) : contrôlées par le pointage des relevés, mois par mois
  const banques = biens.find((b) => b.id === 'banques');
  // 26/11 : année passée sans pointage (2025, comptes faits et vérifiés avec Fideliance) : pas de ligne « à venir » pour rien
  if (banques && (pointage || an >= Number(auj.slice(0, 4)))) {
    const dernier = pointage && pointage.maj ? pointage.maj.slice(0, 7) : null; // relevés pointés jusqu'au mois précédent le pointage
    const cs = TOUS.map((m) => {
      const periode = `${an}-${p2(m)}`;
      const n = pointage ? pointage.aJustifier.filter((l) => l.date.startsWith(periode)).length : 0;
      if (!pointage || periode >= dernier) return { periode, libelle: MOIS_NOMS[m - 1], etat: 'a_venir' };
      const preuve = n ? undefined : { type: 'pointage', maj: pointage.maj, ...(pointage.parMois && pointage.parMois[periode] || { lignes: 0, justifiees: 0, decidees: 0, sans_facture: 0, a_justifier: 0 }) };
      const debits = n ? pointage.aJustifier.filter((l) => l.date.startsWith(periode)).map((l) => ({ cle: l.cle, date: l.date, montant: l.montant, libelle: l.libelle, compte: l.compte })) : undefined; // 05/12 : quels débits (cle = pour decider_lmnp), pas seulement combien
      return { periode, libelle: n ? `${MOIS_NOMS[m - 1]} (${n})` : MOIS_NOMS[m - 1], etat: n ? 'manque' : 'ok', ...(preuve ? { preuve } : {}), ...(debits ? { debits } : {}) };
    });
    banques.docs.unshift({ id: 'depenses', nom: 'Justificatifs de toutes les dépenses (achats, travaux, frais)', freq: 'mois', collecte: 'pointage', source: 'toi', ou: 'factures, tickets ou notes de frais, à ranger dans le dossier du bien', activite: false, cases: cs });
    banques.compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of banques.docs) for (const c of d.cases) banques.compte[c.etat]++;
  }
  const boites = await import('./_boites.js').then((x) => x.boitesDeLEcran(null, biens, { an })).catch((e) => ({ etats: [], trous: [], erreur: e.message })); if (boites.erreur) erreursLecture.push(boites.erreur); // COL15 : boîte de facturation non lue = cases en manque « non vérifié » (à vérifier), source dans boites.trous ; année close jamais touchée
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const b of biens) { for (const k of Object.keys(b.compte)) total[k] += b.compte[k]; total.a_classer += (b.aClasser || []).length; }
  const majCalc = new Date().toISOString(), controle = poserStatuts(biens, majCalc, { panne: erreursLecture.length > 0 || !!partoutErreur || !!fichesErreur }); // points 32 à 34 : statut V2 de chaque case, deux chiffres
  const data = /** @type {any} */ ({ an, premiereAnnee: CONFIG_LMNP.premiereAnnee || null, aujourdhui: auj, maj: majCalc, controle, total, biens, attendus, pointage, questions, verifPartout: { fichiers: partout.length, erreur: partoutErreur, ms: msPartout }, erreursLecture, boites, doublons, fichesPieces: fichesErreur ? { nonLu: true, erreur: fichesErreur } : { lues: fiches.size } });
  if (fichesErreur) { data.sourcesNonLues = [messageFiches(fichesErreur)]; data.fiable = false; }
  // 03/12 : l'écran se vérifie lui-même à chaque calcul ; un point déjà réglé (registre) ne ressort pas, et on dit pourquoi
  const ac = autocontroleEtat(data);
  const registre = [...REGLES_INITIALES, ...(Array.isArray(reglesLues) ? reglesLues : [])];
  const f = filtrerConstats(ac.anomalies, registre);
  data.autocontrole = { ...ac, ok: f.affiches.length === 0, anomalies: f.affiches, masquees: f.masques.map((m) => ({ code: m.constat.code, bien: m.constat.bien, periode: m.constat.periode, regle: m.regle })), rouvertes: f.rouverts.map((r) => ({ code: r.constat.code, bien: r.constat.bien, periode: r.constat.periode, raison: r.raison, regle: r.regle })) };
  const fin = fermerAnnee(data, ANNEES_CLOSES[an]); cache = erreursLecture.length || partoutErreur || fichesErreur ? null : { cle, t: Date.now(), data: fin }; // 04/12 : année close = rien à demander ; audit 9 : lecture en panne jamais gardée
  return fin;
}

// Résumé lisible de l'écran « Ce qui manque » (outil MCP etat_lmnp) : mêmes cases que l'écran, rien d'inventé.
// 04/12 (Franck : « contrat Cleerz : je l'assume, ne plus me le rappeler », redemandé pendant 1 mois) : une case « introuvable »
// ou un point du registre des points réglés (dit à l'oral → outil point_regle) n'est jamais dans « manquants » ; vérifié en ligne par le robot.
export const registreLMNP = (/** @type {number|null} */ an = null) => [...REGLES_INITIALES, ...(an != null ? (reglesCache.get(Number(an)) || []) : [...reglesCache.values()].flat())];
export function resumeEtatLMNP(d, registre = registreLMNP(d && d.an)) {
  const manquants = [], aVerifier = [], introuvables = [];
  for (const b of d.biens || []) for (const doc of b.docs || []) for (const c of doc.cases || []) {
    const ligne = { bien: b.nom, document: doc.nom, periode: c.periode, libelle: c.libelle, ...(b.id && doc.id && c.periode ? { cle: cleDoc(b.id, doc.id, c.periode) } : {}), /* D216 : bouton de l'écran */ ou: doc.ou || '', limite: c.limite || null, ...(doc.collecte ? { collecte: doc.collecte } : {}), ...(c.debits ? { debits: c.debits } : {}), ...(c.motif ? { motif: c.motif } : {}) };
    if (c.etat === 'introuvable') (c.close ? manquants : introuvables).push(ligne); // close : Claude la cherche lui-même (a_clore)
    else if (c.etat === 'manque') (registre.some((e) => correspond({ ...ligne, manque: true }, e)) ? introuvables : manquants).push(ligne);
    else if (c.etat === 'a_verifier') aVerifier.push(ligne);
  }
  const aClasser = (d.biens || []).flatMap((b) => (b.aClasser || []).map((f) => ({ bien: b.nom, fichier: f.nom, dossier: f.dossier, ...(f.id ? { cle: 'fic|' + f.id } : {}) }))); // 05/12 : cle = pour decider_lmnp
  const boite = ageBoite((d.biens || []).flatMap((b) => b.aClasser || [])); // 05/12 (COL4) : > 7 jours = alerte mineure, > 30 = Ligne d'arrivée bloquée
  const close = ANNEES_CLOSES[d.an], aClore = close ? manquants.splice(0) : []; // année close : rien à demander, Claude cherche et clôt lui-même
  return { annee: d.an, calcule_le: d.maj, depuis_cache: !!d.depuisCache, total: d.total && { ...d.total, manque: manquants.length, introuvable: introuvables.length + aClore.length }, manquants, ...(close && { annee_close: close, a_clore_par_claude_sans_rien_demander: aClore, consigne: aClore.length ? `Année close : NE DEMANDE RIEN à ${PRENOM}. Cherche chaque document (chercher_document) ; introuvable partout = point_regle « sans objet » toi-même.` : undefined }), a_verifier: aVerifier, deja_tranche_ne_pas_redemander: introuvables, a_classer: aClasser, boite_arrivee: boite, papiers_a_suivre: (d.biens || []).flatMap((b) => (b.aSuivre || []).map((f) => ({ bien: b.nom, ...f, consigne: 'nouveau papier à suivre : ajouter sa case au catalogue (config/lmnp.json)' }))), ...((d.doublons || []).length ? { doublons: d.doublons } : {}), banque: !close && d.pointage && d.pointage.juge ? d.pointage.juge : null, dossiers_absents: (d.biens || []).flatMap((b) => (b.dossiersAbsents || []).map((c) => ({ bien: b.nom, dossier: c }))), verification_partout: d.verifPartout || null, erreurs_lecture: d.erreursLecture || [], ...((d.sourcesNonLues || []).length ? { sources_non_lues: d.sourcesNonLues, fiable: false } : {}), ...(d.boites && d.boites.trous.length ? { boites_non_lues: d.boites.trous } : {}), autocontrole: d.autocontrole || null }; // 05/12 : fiches des pièces non lues = à dire
}

// =====================================================================
// Écran « Les chiffres » — lu dans le registre OneDrive « LMNP AAAA - Registre.xlsx » (LMNPaa).
// Tous les calculs en centimes entiers (aucune erreur d'arrondi), règles fiscales écrites ici.
// =====================================================================
export const registreChemin = (an) => `${COMPTA(an)}/LMNP ${an} - Registre.xlsx`;
export const ORDRE_BIENS = BIENS.filter((b) => b.type === 'bien').map((b) => b.nomCourt); // config/lmnp.json
// Charges qui reviennent chaque mois (servent à prévoir la fin d'année) ; les autres (taxe foncière, assurance, achats…) sont déjà payées ou ponctuelles
const RECURRENTES = new Set(['Gestion', 'Commissions', 'Énergie', 'Internet']);

// Lignes d'un onglet → objets { titre de colonne: valeur }
function enObjets(values) {
  const [tete, ...lignes] = values || [];
  if (!tete) return [];
  const cols = tete.map((t) => String(t).trim());
  return lignes.filter((l) => l.some((x) => x !== '' && x != null)).map((l) => Object.fromEntries(cols.map((c, i) => [c, l[i]])));
}

// Calcul pur (testable sans réseau) à partir des onglets déjà lus
// 04/12 (audit) : tout ce qui ne se lit pas (montant, date, traitement, compté) ou qui sort de l'année est une erreur
// (ch.erreurs → anomalie « ligne_registre_illisible », jamais masquable), jamais un 0 ou une ligne écartée en silence.
const A_VERIFIER = /à vérifier|à confirmer|non comptée|pr[ée]vision|estimation|estim[ée]e?\b/i;
/** 07/12 (L13, DC24) : FEC FCI de l'année (comptes, pour 644 et 646) ; absent ou refusé = null (les revenus saisis restent) ;
 *  en panne ou illisible = null ET source non lue dite (audit 9 : jamais un écran fiable sur une lecture ratée).
 *  @param {any} at @param {number} an @param {string[]} sourcesNonLues */
async function fecFCIDe(at, an, sourcesNonLues) {
  try {
    const { fecAnnee } = await import('./_compta.js');
    const G = SOCIETE_GERANT; if (!G) return null; // 07/12 (T13) : société qui verse la rémunération du gérant (config/gestion.json)
    const f = /** @type {any} */ (await fecAnnee(at, an, { entite: G.court, siren: /** @type {any} */ (chiffresSociete(G.id) || {}).siren }));
    if (f && f.nonLu) sourcesNonLues.push(`FEC ${an} ${G.court} non lu (${f.erreur || 'erreur'}) : revenus de gérant (644, 646) non recalculés`);
    if (!(f && f.comptes && !f.rejete && !f.nonLu)) return null;
    // 07/12 (M8 ; 2e relecture F4) : clos seulement si l'outil a enregistré la clôture (qg_etat cloture:fci:<an>)
    let clos = false;
    try { const { etatLire } = await import('./_souvenirs.js'); const { valeurEtat } = await import('./_etat.js'); clos = !!valeurEtat(await etatLire(`cloture:${G.id}:${an}`)); } catch (e) { if (e && /** @type {any} */ (e).reconnect) throw e; }
    return { comptes: f.comptes, nom: f.nom, clos };
  } catch (e) {
    if (e && /** @type {any} */ (e).reconnect) throw e;
    sourcesNonLues.push(`FEC ${an} ${SOCIETE_GERANT ? SOCIETE_GERANT.court : ''} non lu (${(e && /** @type {any} */ (e).message) || e}) : revenus de gérant (644, 646) non recalculés`); return null;
  }
}

/** @param {{ charges: any[], recettes: any[], amortissements: any[], reports: any[], an?: number, cloture?: any }} o */ export function calculerChiffres({ charges, recettes, amortissements, reports, an = new Date().getFullYear(), cloture = null }) { // D260 : cloture = sources de la fin d'année (api/_lmnp_cloture.js), null = pas d'écriture (année close, autres appels) // 07/12 (T13) : plus 2026 écrit en dur
  const erreurs = [];
  const infos = [];
  const parLigne = { 242: 0, 244: 0, 294: 0 };
  const acquisitions = [];
  const dotationsParCategorie = {};
  const biens = new Map(ORDRE_BIENS.map((n) => [n, { nom: n, recettes: 0, charges: 0, amort: 0, lignesRecettes: [], parMois: Array(12).fill(0), aDetailler: [], lignesCharges: [], lignesAmort: [], parCategorie: {}, aVerifier: [], moisCouverts: 0, recurrentes: 0 }]));
  const bien = (nom, ou) => {
    const n = String(nom || '').trim();
    if (!biens.has(n)) { erreurs.push(`${ou} : bien inconnu « ${n} »`); return null; }
    return biens.get(n);
  };
  // date de la ligne : illisible ou hors de l'année = erreur (la ligne reste comptée, l'écran le signale)
  // horsCompte (04/12, audit 3) : la ligne n'entre pas dans les totaux (recette Compté=Non, charge Exclu/Perso, À amortir « déjà compté ») : l'autre année est normale
  // 04/12 (audit 5, G3) : date vide d'une ligne comptée = erreur « date manquante » (jamais l'année en cours en silence)
  const dateLigne = (v, ou, horsCompte, videOk = horsCompte) => {
    const d = dateRegistre(v);
    if (d === null) { erreurs.push(`${ou} : date illisible « ${v} »`); return ''; }
    if (d.vide && !videOk) erreurs.push(`${ou} : date manquante (ligne comptée dans l'année ${an} : à dater)`);
    if (!d.vide && d.an !== an && !horsCompte) erreurs.push(`${ou} : date ${isoRegistre(d)} hors de l'année ${an}`);
    return isoRegistre(d);
  };
  recettes.forEach((r, i) => {
    const ou = `Recettes ligne ${i + 2}`;
    const b = bien(r.Bien, ou); const m = centimes(r.Montant);
    if (m === null) { erreurs.push(`${ou} : montant illisible`); return; }
    if (!b) return;
    const compte = compteDe(r['Compté']);
    if (compte === null) { erreurs.push(`${ou} : « Compté » doit être Oui ou Non (lu : « ${r['Compté'] ?? ''} »)`); return; }
    const date = dateLigne(r.Date, ou, !compte);
    if (compte) { b.recettes += m; const d = dateDuNom(date); if (d && d.mois && d.an === an) b.moisCouverts = Math.max(b.moisCouverts, d.mois);
      const rep = repartirParMois(date, r.Objet, m);
      if (rep.mois.length) rep.mois.forEach((x) => { b.parMois[x.mois - 1] += x.montant; });
      else b.aDetailler.push({ source: r.Source || '', objet: r.Objet || '', montant: m });
    }
    b.lignesRecettes.push({ date: date || String(r.Date || ''), source: r.Source, objet: r.Objet, montant: m, compte, remarque: r.Remarque || '' });
    if (A_VERIFIER.test(r.Remarque || '')) b.aVerifier.push(`${r.Source} : ${r.Remarque}`);
  });
  charges.forEach((c, i) => {
    const ou = `Charges ligne ${i + 2}`;
    const b = bien(c.Bien, ou); const m = centimes(c['Montant TTC']);
    // 04/12 (audit LMNP-B1) : Déductible vide = montant TTC (même règle que l'ajout d'une ligne et que le second moteur)
    const d = c['Déductible'] === '' || c['Déductible'] == null ? m : centimes(c['Déductible']);
    if (d === null || m === null) { erreurs.push(`${ou} : montant illisible`); return; }
    if (!b) return;
    const traitement = traitementDe(c.Traitement);
    if (!traitement) { erreurs.push(`${ou} : traitement inconnu « ${c.Traitement ?? ''} » (Charge, À amortir, Perso, Exclu, À venir ou Manquant)`); return; }
    // 04/12 (audit 4, C) : horsTotaux (règle unique) : pas d'erreur de date, pas d'achat de l'année, rien dans la 2033-C
    const hors = horsTotaux(traitement, c.Remarque, c.Date, an), date = dateLigne(c.Date, ou, hors, hors || traitement !== 'Charge');
    if (traitement === 'À amortir' && dateVide(c.Date)) erreurs.push(`${ou} : date manquante : ${hors ? 'ligne « déjà compté » exclue' : 'achat exclu'} de la 2033-C (à dater)`); // audit 5, G3
    if (/à vérifier|à confirmer|double paiement/i.test(c.Remarque || '') || /pr[ée]vision|estimation|estim[ée]e?\b/i.test(`${c.Remarque || ''} ${c.Objet || ''}`)) b.aVerifier.push(`${c.Fournisseur} (${c.Objet}) : ${c.Remarque || 'prévision'}`);
    const cat = String(c['Catégorie'] || 'Divers').trim();
    const ligne = traitement === 'Charge' ? ligneLiasse(cat, c.Objet) : null;
    b.lignesCharges.push({ date: date || String(c.Date || ''), categorie: cat, fournisseur: c.Fournisseur || '', objet: c.Objet || '', montant: m, deductible: traitement === 'Charge' ? d : 0, traitement, remarque: c.Remarque || '', justificatif: String(c.Justificatif || ''), ligne }); // D222 : justificatif = comment la ligne a été payée (relevé du gérant…)
    if (traitement === 'À amortir') {
      if (hors || !date) return; // 04/12 (audit 5, G3) : sans date lisible, pas d'achat de l'année (erreur déjà posée)
      // 04/12 (audit LMNP-H10) : bien à usage mixte : seule la quote-part professionnelle s'amortit
      const part = quotePartLigne(c.Remarque, d, m);
      const base = Math.round(m * part);
      const dureeCol = c[Object.keys(c).find((k) => /^dur[ée]e/i.test(k)) || ''];
      const r = dotationAchat(base, date || c.Date, c.Remarque || '', an, dureeCol, c.Traitement); // 04/12 (audit 2, G1) : durée du traitement lue à part
      if (r.erreur) erreurs.push(`${ou} : ${r.erreur}`);
      const categorie = categorieImmo(`${cat} ${c.Objet}`);
      acquisitions.push({ bien: b.nom, date: date || String(c.Date || ''), objet: c.Objet || '', montant: base, ...(part < 1 ? { montantTTC: m, quotePart: Math.round(part * 10000) / 100 } : {}), categorie, duree: r.duree, jours: r.jours, dotation: r.dotation });
      b.amort += r.dotation;
      dotationsParCategorie[categorie] = (dotationsParCategorie[categorie] || 0) + r.dotation;
      return;
    }
    if (traitement !== 'Charge') return;
    if (Math.abs(d) > Math.abs(m)) erreurs.push(`${ou} : déductible plus grand que le montant`);
    b.charges += d;
    parLigne[ligne] += d;
    if (RECURRENTES.has(cat)) b.recurrentes += d;
    b.parCategorie[cat] = (b.parCategorie[cat] || 0) + d;
  });
  // 04/12 (audit 2, G3) : colonne « Montant AAAA » de l'année, ou « Montant » sans année ; jamais celle d'une autre année
  amortissements.forEach((a, i) => {
    const ou = `Amortissements ligne ${i + 2}`;
    const cle = colonneMontantAn(a, an);
    if (!cle) { erreurs.push(`${ou} : pas de colonne « Montant ${an} » (ni « Montant ») dans l'onglet Amortissements`); return; }
    const b = bien(a.Bien, ou); const m = montantObligatoire(a[cle]);
    if (m === null) { erreurs.push(`${ou} : montant illisible ou vide`); return; }
    if (!b) return;
    b.amort += m; b.lignesAmort.push({ composant: String(a.Composant || ''), montant: m }); // D218 : ligne lue, montrée telle quelle
    const categorie = categorieImmo(a.Composant);
    dotationsParCategorie[categorie] = (dotationsParCategorie[categorie] || 0) + m;
  });
  const clo = cloture ? appliquerCloture(biens, parLigne, ecrituresCloture({ ...cloture, an, charges, recettes }), erreurs) : null; if (clo) infos.push(...clo.infos); // D260 (G3) : 408, 418, 486, 487, intérêts courus, extournes
  // Reports : déficits (par année d'origine si la ligne la donne, « Déficits antérieurs (2019) ») et amortissements reportés
  const deficitsParAn = []; let ard = 0, sansAnnee = 0;
  const ardParBien = {}; // 05/12 : colonne « Bien » facultative des amortissements reportés (état 39 C par bien)
  const alertes = [];
  reports.forEach((r, i) => {
    const ou = `Reports ligne ${i + 2}`;
    const m = montantObligatoire(r.Montant);
    if (m === null) { erreurs.push(`${ou} : montant illisible ou vide (« ${r.Montant ?? ''} »)`); return; }
    const rem = String(r.Remarque || '');
    if (/provisoire/i.test(rem) && !alertes.length) alertes.push(rem.replace(/\s*—.*$/, '').replace(/^PROVISOIRE\s*:\s*/i, ''));
    if (/d[ée]ficit/i.test(r.Nature)) {
      const y = /(?<!\d)(20\d\d)(?!\d)/.exec(String(r.Nature || ''));
      if (!y) { sansAnnee += m; deficitsParAn.push({ an: null, montant: m }); return; }
      // 04/12 (audit LMNP-H7) : un déficit s'impute sur les 10 années qui suivent ; au-delà, il est perdu
      if (an - Number(y[1]) > ansReportLmnp()) { if (m) infos.push(`Déficit de ${y[1]} (${(m / 100).toLocaleString('fr-FR')} €) perdu : plus imputable en ${an} (règle des ${ansReportLmnp()} ans).`); return; }
      deficitsParAn.push({ an: Number(y[1]), montant: m });
    } else if (/amortissement/i.test(r.Nature)) {
      ard += m;
      const nb = String(r.Bien || '').trim();
      if (nb) { if (biens.has(nb)) ardParBien[nb] = (ardParBien[nb] || 0) + m; else erreurs.push(`${ou} : bien inconnu « ${nb} »`); }
    }
    else erreurs.push(`${ou} : nature inconnue « ${r.Nature ?? ''} » (« Déficits antérieurs (AAAA) » ou « Amortissements reportés »)`); // 04/12 (audit 2, G4)
  });
  if (sansAnnee > 0) infos.push(`Année d'origine des déficits à préciser : écrire une ligne par année dans l'onglet Reports (« Déficits antérieurs (2019) »…) pour appliquer la règle des ${ansReportLmnp()} ans.`);

  const liste = [...biens.values()].map((b) => ({
    ...b, avantAmort: b.recettes - b.charges, apresAmort: b.recettes - b.charges - b.amort,
    parCategorie: Object.entries(b.parCategorie).map(([nom, montant]) => ({ nom, montant })).sort((x, y) => y.montant - x.montant)
  }));
  const R = liste.reduce((s, b) => s + b.recettes, 0);
  const C = liste.reduce((s, b) => s + b.charges, 0);
  const A = liste.reduce((s, b) => s + b.amort, 0);

  const fiscal = fiscalite(R - C, A, deficitsParAn, ard, an);
  return {
    an, biens: liste, // 04/12 (audit 6) : l'année voyage avec les chiffres (projeter en a besoin pour la règle des 10 ans)
    total: { recettes: R, charges: C, avantAmort: R - C, amort: A },
    fiscal,
    parLigne, acquisitions, dotationsParCategorie, ardParBien,
    reportsProvisoires: alertes[0] || null, ...(clo ? { cloture: clo } : {}),
    infos,
    erreurs
  };
}

// Déclaration (liasse 2031 / 2033, 2031 bis, état 39 C, 2042 C PRO) : api/_lmnp_liasse.js (05/12/2026, fichier trop gros)
// Prélèvements sociaux sur les revenus LMNP perçus en 2026 : 18,6 % (LFSS 2026, CSG 10,6 % + CRDS 0,5 % + solidarité 7,5 %)
export const PRELEVEMENTS_SOCIAUX = FISCALITE.prelevementsSociauxLMNP.pourcent; // config/fiscalite.json
export const TRANCHES = [0, 11, 30, 41, 45];

// Projection au 31/12 + impôt dû au titre du LMNP.
// plus : { [bien]: { recettes, charges } } en centimes, saisis par Franck ; sinon, rythme moyen des mois déjà connus.
/** @param {any} ch @param {{ tmi?: number | string | null, plus?: Record<string, any> }} [opts] */
export function projeter(ch, { tmi = 30, plus = {} } = {}) {
  const tauxIR = tmi !== null && tmi !== '' && TRANCHES.includes(Number(tmi)) ? Number(tmi) : 30;
  const biens = ch.biens.map((b) => {
    const restants = b.moisCouverts ? 12 - b.moisCouverts : 0;
    const auto = {
      recettes: b.moisCouverts ? Math.round(b.recettes / b.moisCouverts * restants) : 0,
      charges: b.moisCouverts ? Math.round(b.recurrentes / b.moisCouverts * restants) : 0
    };
    const p = plus[b.nom] || {};
    const recettes = Number.isInteger(p.recettes) ? p.recettes : auto.recettes;
    const charges = Number.isInteger(p.charges) ? p.charges : auto.charges;
    return { nom: b.nom, moisCouverts: b.moisCouverts, auto, recettes, charges, saisi: Number.isInteger(p.recettes) || Number.isInteger(p.charges), recettesSaisies: Number.isInteger(p.recettes) };
  });
  const dR = biens.reduce((s, b) => s + b.recettes, 0);
  const dC = biens.reduce((s, b) => s + b.charges, 0);
  const R = ch.total.recettes + dR, C = ch.total.charges + dC;
  // 04/12 (audit 6) : mêmes paramètres que le moteur principal, année comprise (sinon un déficit de N-10 passe en N+1)
  if (!Number.isInteger(ch.an)) throw new Error(`projeter : année des chiffres absente (règle des ${ansReportLmnp()} ans des déficits)`);
  const f = fiscalite(R - C, ch.total.amort, (ch.fiscal.deficitsParAn && ch.fiscal.deficitsParAn.debut) || ch.fiscal.reportsDebut.deficits, ch.fiscal.reportsDebut.ard, ch.an);
  const erreurs = [...(ch.erreurs || [])], autocontrole = ch.autocontrole || null, coherence = ch.coherence || [], sourcesNonLues = ch.sourcesNonLues || []; // audit 6/7/8 : erreurs, autocontrôle, écarts et sources non lues
  const impotIR = Math.round(f.imposable * tauxIR / 100);
  const impotPS = Math.round(f.imposable * PRELEVEMENTS_SOCIAUX / 100);
  return {
    tmi: tauxIR, ps: PRELEVEMENTS_SOCIAUX, seuilLMP: valeurFiscale('statutLoueurMeuble', 'seuilRecettes'), biens,
    lu: { recettes: ch.total.recettes }, fin: { recettes: R, charges: C, avantAmort: R - C, amort: ch.total.amort },
    fiscal: f, impot: { ir: impotIR, ps: impotPS, total: impotIR + impotPS },
    // Chaque euro de bénéfice au-delà de la marge coûterait (TMI + 18,6 %) d'impôt
    coutParEuroAuDela: tauxIR + PRELEVEMENTS_SOCIAUX,
    erreurs, autocontrole, coherence, fiable: !erreurs.length && !(autocontrole && !autocontrole.ok) && !coherence.some((x) => !x.ok) && !sourcesNonLues.length, sourcesNonLues, ...(ch.sourceCommune ? { sourceCommune: ch.sourceCommune } : {}), ...((ch.notesFEC || []).length ? { notesFEC: ch.notesFEC } : {})
  };
}

export async function lireOnglet(at, chemin, onglet) { // 06/12 (V4) : exportée pour le contrôle quotidien
  const r = await g(at, cheminApi(chemin) + `:/workbook/worksheets('${encodeURIComponent(onglet)}')/usedRange(valuesOnly=true)?$select=values`);
  if (!r) return null;
  return enObjets(r.values);
}

// 20/11 : Claude ajoute une dépense oubliée au registre (onglet Charges), à la ligne suivant la dernière remplie.
// Jamais d'effacement ni de remplacement ; refus si la même ligne (date, bien, objet) existe déjà.
export function ligneChargeValide(l) {
  const n = montantEnNombre;
  if (!ORDRE_BIENS.includes(String(l.bien || ''))) return { erreur: 'Bien inconnu : ' + ORDRE_BIENS.join(', ') };
  // 04/12 (audit LMNP-B8) : une vraie date (« 2026-13-45 » refusée)
  const dl = /^20\d\d-\d\d(-\d\d)?$/.test(String(l.date || '')) ? dateRegistre(String(l.date)) : null;
  if (!dl || dl.vide) return { erreur: 'Date AAAA-MM ou AAAA-MM-JJ.' };
  const hf = refuserHorsFormat(l, { montant: 'montant', deductible: 'montant', ...(String(l.date).length === 10 ? { date: 'date' } : {}) }, { facultatifs: ['deductible'] }); // V8 : hors format = refusé
  if ('erreur' in hf) return { erreur: hf.erreur };
  // 04/12 (audit LMNP-H6) : traitement dans la liste fermée (sinon la ligne serait écartée des calculs sans le dire)
  const traitement = l.traitement == null || l.traitement === '' ? 'Charge' : traitementDe(l.traitement);
  if (!traitement) return { erreur: 'Traitement : ' + Object.values(TRAITEMENTS).join(', ') + '.' };
  const ttc = n(l.montant), ded = l.deductible == null || l.deductible === '' ? ttc : n(l.deductible);
  if (!isFinite(ttc) || !isFinite(ded) || Math.abs(ded) > Math.abs(ttc) + 0.01) return { erreur: 'Montants illisibles (déductible ≤ montant).' };
  if (!String(l.objet || '').trim() || !String(l.fournisseur || '').trim()) return { erreur: 'Fournisseur et objet obligatoires.' };
  return { valeurs: [String(l.date), l.bien, String(l.categorie || 'Divers'), String(l.fournisseur), String(l.objet), ttc, ded, traitement, String(l.justificatif || ''), String(l.remarque || '')] };
}
let cacheChiffres = null;
/** @param {any} at @param {{ an?: any, frais?: boolean }} [opts] @returns {Promise<any>} */
export async function chiffresLMNP(at, { an, frais = false } = {}) {
  an = Number(an) || Number(aujourdhuiParis().slice(0, 4));
  if (!frais && cacheChiffres && cacheChiffres.an === an && Date.now() - cacheChiffres.t < 5 * 60000) return cacheChiffres.data;
  const chemin = registreChemin(an);
  // 04/12 (audit 2, G2) : un onglet qui ne se lit pas (OneDrive en panne, onglet absent) n'est jamais pris pour un onglet vide :
  // erreur, liasse bloquée, rien gardé en cache. Seul un onglet présent et vide vaut []. Charges / Recettes en échec : l'erreur remonte.
  const lus = await Promise.all(['Charges', 'Recettes', 'Amortissements', 'Reports', 'Immobilisations', 'Bilan N-1', 'Bilan N'].map((o) => lireOnglet(at, chemin, o).then((v) => ({ v, e: null }), (e) => { if (e.reconnect || /Charges|Recettes/.test(o)) throw e; return { v: null, e }; })));
  const [charges, recettes] = [lus[0].v, lus[1].v];
  if (!charges || !recettes) return { an, absent: true, registre: chemin };
  const illisibles = [];
  const [amortissements, reports, immobilisations, bilan, bilanN] = ['Amortissements', 'Reports', 'Immobilisations', 'Bilan N-1', 'Bilan N'].map((o, i) => {
    const x = lus[i + 2];
    if (x.v) return x.v;
    // « Bilan N » (05/12) : facultatif, absent = bilan 2033-A « à compléter » (jamais bloquant pour le reste de la liasse)
    if (o === 'Bilan N' && !x.e) return [];
    if (x.e || o !== 'Bilan N-1') illisibles.push(`Onglet « ${o} » ${x.e ? `illisible (${x.e.message})` : 'introuvable'} : liasse bloquée, réessaie dans une minute`);
    return [];
  });
  const sourcesNonLues = [], fecs = await lireFECsLMNP(at, an, sourcesNonLues, { close: !!ANNEES_CLOSES[an] }), { fecPrec, fecAn, fecRejetes, notesFEC, grandLivre } = fecs; // audit 9 : FEC en panne ≠ absent (alertes dans sourcesNonLues) ; 06/12 : lus une fois, avant la liasse (L7, L14)
  const { v: provLues, alerte: provAlerte } = await jsonFacultatif(at, provisionsChemin(an), 'Fichier « Provisions N-1 »'); if (provAlerte) sourcesNonLues.push(provAlerte);
  // 03/12 (B8/B7) : provisions N-1 lues dans le FEC de N-1 (valeur codée en dur seulement sans FEC) ; D260 : reprises au 01/01 par la fin d'année
  const provisionsN1 = fusionProvisions(fusionProvisions(fecPrec ? provisionsDepuisFEC(fecPrec, { an: an - 1 }) : [], PROVISIONS_INITIALES[an] || []), Array.isArray(provLues) ? provLues : []);
  const pts = new Map(), pointageDe = (/** @type {number} */ a) => { if (!pts.has(a)) pts.set(a, contenuJson(at, pointageChemin(a))); return pts.get(a); }; // un fichier lu une fois (fin d'année, disponibilités)
  const cloture = !(an >= Number((CONFIG_LMNP.cloture || {}).premiereAnnee)) ? null : await entreesCloture({ an, lire: (a, o) => lireOnglet(at, registreChemin(a), o), pointage: pointageDe, biens: BIENS, reglage: CONFIG_LMNP.cloture || {}, provisionsN1, recettesAn: recettes, sourcesNonLues }); // D260 (G3) : avant la 1re année de l'appli = fin d'année du cabinet ; une année close par l'appli garde ses écritures
  const ch = /** @type {any} */ (calculerChiffres({ charges, recettes, amortissements, reports, an, cloture }));
  ch.erreurs.unshift(...illisibles);
  // 20/11 : cohérence avec la base commune des 4 outils ; 05/12 (audit 8) : base non lue ou contrôle en échec → sourcesNonLues (bandeau orange)
  const { coherence, sourceCommune } = await coherenceCommune(at, ch, an); if (sourceCommune) sourcesNonLues.unshift(sourceCommune.message);
  if (!Object.keys(ch.ardParBien || {}).length) { ch.ardParBien = await (await import('./_registre39c.js')).bDuRegistre(an).catch((e) => { sourcesNonLues.push(`${e.message} : amortissements reportés par bien non lus`); return {}; }); /* D423 (A9) */ if (Object.keys(ch.ardParBien).length) ch.ardParBienSource = `registre 39 C ${an - 1}`; } // 05/12 (L5) : B par bien = H du registre de l'an dernier
  ch.poidsReports = poidsReportsDecides((CONFIG_LMNP.deduitsHistorique || {}).repartitionDecidee, an);
  ch.sourcePoids = sourcePoidsDecides((CONFIG_LMNP.deduitsHistorique || {}).repartitionDecidee); // D98 : sinon répartition décidée le 07/12
  const solde = (t) => { const e = ((ch.cloture && ch.cloture.ecritures) || []).filter((x) => x.type === t); return e.length ? { centimes: e.reduce((v, x) => v + x.montant, 0), source: `écritures de fin d'année ${an} (${e.length}, D260) : ${e.map((x) => x.piece).join(' ; ').slice(0, 300)}` } : null; }; // 408 / 418 au 31/12 pour le 2033-A (fil G2)
  // D244 : disponibilités au 31/12 = soldes lus sur les relevés de décembre (an et an + 1 : le relevé de décembre arrive en janvier) ; apports, prélèvements : pas de source
  const dispo = await Promise.all([an, an + 1].map((a) => pointageDe(a).catch((e) => { sourcesNonLues.push(`Pointage bancaire ${a} (disponibilités) : ${e.message}`); return null; }))).then((l) => disponibilitesLMNP(l.flatMap((p) => (p && Array.isArray(p.releves) ? p.releves : [])), an)).catch((e) => ({ inventaire: null, raison: e.message }));
  const liasse = liasseLMNP(ch, /** @type {any} */ ({ inventaire: { papiersPret: cloture ? cloture.papiersPret : null, fournisseurs: solde('charge_a_payer'), fournisseurs401: null /* factures « Charge » sans débit pas listées ici (D222) */, clients: solde('produit_a_recevoir'), disponibilites: dispo.inventaire, apports: null, prelevements: null }, immobilisations, bilan, bilanN, cases2042: (PERSO[`annee${an}`] && PERSO[`annee${an}`].cases2042) || null, verifs: { an, fecPrec, fecAn, grandLivre, close: !!ANNEES_CLOSES[an] } })); // 05/12 (P6) : 2042 C PRO comparée à la 2031 ; 06/12 : recoupements L2, L7, L8, L14
  ch.erreurs.push(...liasse.erreurs);
  const ecartsN1 = ecartN1Apres(liasse, fecs, an); // 06/12 (DC4) : écart N/N-1, calculé sur la liasse avec les FEC déjà lus
  // 05/12 (FC1, FC2) : feuille de contrôle de la liasse, dans l'ordre de saisie (config/efi.json) ; pièce source = onglet du registre
  const fecFCI = await fecFCIDe(at, an, sourcesNonLues); // 07/12 (L13, DC24) : revenus de gérant calculés sur le FEC FCI (644, 646), jamais saisis s'ils peuvent l'être
  const persoSeuils = fecFCI ? { ...PERSO, [`annee${an}`]: { ...(PERSO[`annee${an}`] || {}), fecFCI } } : PERSO;
  const src = (onglets) => [{ nom: `${chemin} › ${onglets}` }], seuils = seuilsLMNP(ch.total.recettes, recettes, persoSeuils, an, BIENS); // 06/12 (L13) : seuil bloquant franchi = feuille non signable
  const dml = (await import('./_registre39c.js')).datesMiseEnLocationDe(CONFIG_LMNP.cumulOuverture, ch.biens, an); // 07/12 (L5, DC24) : date de mise en location absente ou contredite par une recette = feuille non signable
  const feuille = illisibles.length ? null : construireFeuille(EFI.lmnp, { ...liasse, controles: [...liasse.controles, ...seuils.filter((c) => c.bloquant && !c.ok).map((c) => ({ libelle: c.nom, ok: false })), ...dml.alertes.filter((a) => a.bloquant).map((a) => ({ libelle: `registre 39 C : ${a.texte}`, ok: false })), ...ch.erreurs.map((e) => ({ libelle: `erreur du registre : ${e}`, ok: false }))] }, { an, sources: { bilan: liasse.a && liasse.a.source ? [{ nom: String(liasse.a.source) }] : src('Bilan N, Immobilisations') /* D234 (G2) : source réelle des cases du bilan */, resultat: src('Recettes, Charges, Amortissements, Reports'), immobilisations: src('Immobilisations, Charges (À amortir)'), reports: src('Reports') } });
  const data = /** @type {any} */ ({ registre: chemin, feuille, e39: liasse.e39, maj: new Date().toISOString(), ...ch, coherence, ...(sourceCommune ? { sourceCommune, ...(sourceCommune.incomplet ? { incomplet: true } : {}), ...(sourceCommune.ignorees ? { ignorees: sourceCommune.ignorees } : {}) } : {}), liasse: illisibles.length ? null : liasse, ...(illisibles.length ? { liasseBloquee: illisibles } : {}) });
  if (notesFEC.length) data.notesFEC = notesFEC; // audit 12 (m3)
  if (liasse.recoupements) data.recoupements = liasse.recoupements; // D95 : L7 (prix hors terrain = composants) lu par l'onglet Bilan comptable
  // 03/12 : second moteur indépendant (écart zéro) ; doublons possibles = points à trancher, masqués s'ils sont déjà réglés (registre)
  const ac = autocontroleChiffres(ch);
  const sm = deuxiemeMoteur({ charges, recettes, amortissements, an }, ch);
  const { v: lues, alerte: reglesAlerte } = await jsonFacultatif(at, reglesChemin(an), 'Fichier « Points réglés »', 'des points déjà réglés peuvent réapparaître'); if (reglesAlerte) sourcesNonLues.push(reglesAlerte); // audit 9
  const registre = [...REGLES_INITIALES, ...(Array.isArray(lues) ? lues : [])];
  const ecartsFEC = fecAn ? comparerFEC(fecAn, { amort: ch.total.amort, recettes: ch.total.recettes, charges: ch.total.charges, recettesParBien: Object.fromEntries(ch.biens.map((b) => [b.nom, b.recettes])), chargesParLigne: ch.parLigne }, { amort: amortissements.length }, reglesFEC(BIENS, CONFIG_LMNP.fecComptes)).ecarts.map((c) => ({ ...c, document: fecAn.nom })) : [];
  const nouveaux = filtrerConstats([...recetteDeuxBiens(recettes), ...doubleAmortissement(amortissements, an, charges), ...(ANNEES_CLOSES[an] ? [] : ecartsFEC), ...provisionsRededuites(ch.cloture ? provisionsN1.filter((p) => !ch.cloture.provisionsReprises.includes(p)) : provisionsN1, charges)] /* D260 : reprise passée par la fin d'année */, registre).affiches;
  const copie = CONFIG_LMNP.copieTest?.annee === an ? ecartsCopieTest(empreinteRegistre({ Charges: charges, Recettes: recettes, Amortissements: amortissements, Reports: reports, Immobilisations: immobilisations, 'Bilan N-1': bilan }), CONFIG_LMNP.copieTest).map((e) => ({ code: 'copie_test_perimee', detail: `Copie de test du registre à refaire (${CONFIG_LMNP.copieTest.fichier}) : ${e.detail}` })) : []; // 05/12 (faille A13) : entretien, sans effet sur les chiffres
  const anomalies = [...ac.anomalies, ...sm.constats, ...nouveaux, ...fecRejetes, ...ecartsN1];
  data.autocontrole = { ok: anomalies.length === 0, anomalies, ...(copie.length ? { entretien: copie } : {}), second_moteur: { recettes: sm.recettes, charges: sm.charges, amortissements: sm.amortissements, lignes_par_traitement: sm.parTraitement }, ...(ANNEES_CLOSES[an] && ecartsFEC.length ? { ecarts_fec_info: ecartsFEC, cause: 'Année close : la liasse déposée par le cabinet (FEC) fait foi.' } : {}) };
  const dbl = filtrerConstats(doublonsCharges(charges), registre);
  const cumul = await (await import('./_registre39c.js')).cumulAvecAnnee(an, liasse && liasse.e39).catch((e) => ({ parBien: {}, constats: [], erreur: e.message })), av = filtrerConstats([...fondsTravauxEnCharge(charges), ...((ch.cloture && ch.cloture.aProuver) || []).map((x) => ({ code: 'cloture_a_prouver', bien: x.bien, periode: String(an), ...(x.montant == null ? {} : { montant: x.montant / 100 }), detail: `Fin d'année ${an}, hors du résultat : ${x.motif} (${x.source})` })), ...cumul.constats, ...seuils.filter((c) => !c.ok && !c.bloquant).map((c) => ({ code: c.code, bien: c.bien, periode: String(an), detail: c.nom }))], registre); // 06/12 (L12, L6, L13) : à vérifier (fonds de travaux en charge, cumul ≠ somme des années, seuil inconnu ou 100 nuits)
  data.datesMiseEnLocation = dml.parBien; if (dml.alertes.length) av.affiches.push(...dml.alertes.map((a) => ({ code: 'date_mise_en_location', bien: a.bien, periode: String(an), detail: a.texte, bloquant: a.bloquant }))); // 07/12 (L5) : visible à l'écran, jamais masquée
  data.cumulAmortissements = cumul; data.controles = { doublons_possibles: dbl.affiches, deja_regles: dbl.masques.length + av.masques.length, a_verifier: av.affiches, seuils };
  const errCumul = /** @type {any} */ (cumul).erreur; if (errCumul && !sourcesNonLues.some((x) => /^registre 39 C/.test(x))) sourcesNonLues.push(`Cumul des amortissements : ${errCumul}`); /* D423 (A9) : registre illisible = source non lue, dite une fois */ if (sourcesNonLues.length) data.sourcesNonLues = sourcesNonLues; cacheChiffres = !illisibles.length && !sourcesNonLues.length ? { an, t: Date.now(), data } : null; // audit 8 : ni gardé, ni ancien servi
  return data;
}

// =====================================================================
// Onglet « Collecte » : comment chaque document arrive, état des robots, bouton « Tester », réglages de Franck.
// Réglages et bilans gardés dans OneDrive (LMNPaa) ; état des passages lu sur GitHub (robots lancés aux dates de l'agenda, COL13).
// =====================================================================
const REPO_GH = DEPOT; // 07/12 (T13) : lu dans config/profil.json
export const reglagesChemin = (an) => `${COMPTA(an)}/Collecte - réglages.json`;
export const bilansChemin = (an) => `${COMPTA(an)}/Collecte - bilans des robots.json`;
// Automatismes suivis : un workflow GitHub chacun (le robot des sites passe tous les sites ; on peut en tester un seul)
export const AUTOMATISMES = [
  { id: 'tri', nom: 'Tri des mails', detail: 'Range tout seul les pièces jointes des agences, syndics et fournisseurs', workflow: 'tri-mails.yml', rythme: 'Toutes les 2 heures', testable: false },
  { id: 'ohm', nom: 'Robot OHM Énergie', detail: "Factures d'électricité de " + CONFIG_LMNP.robots.ohm.map((c) => c.bien).join(', ').replace(/, ([^,]*)$/, ' et $1'), workflow: 'robot-ohm.yml', rythme: 'Aux dates de l’agenda de collecte (factures OHM) et le 8 de chaque mois', testable: true },
  { id: 'sites', nom: 'Robots des sites', detail: CONFIG_LMNP.robots.ecran.filter((x) => x.id !== 'ohm').map((x) => x.nom).join(', '), workflow: 'robots-sites.yml', rythme: 'Aux dates de l’agenda de collecte (Cleerz du 8 au 10) et le 8 de chaque mois (Airbnb, Abritel, ETC)', testable: true },
  { id: 'pointage', nom: 'Pointage bancaire', detail: 'Vérifie que chaque paiement a son justificatif', workflow: 'lmnp-pointage.yml', rythme: 'Le 10 de chaque mois', testable: true }
];
const METHODES = /^(mail|toi|seance|pointage|api:[a-z]+|robot:[a-z]+|pc:[a-z0-9-]+)$/; // pc:<site> : robot du PC (D188)
async function ecrireJson(at, chemin, obj) {
  const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(obj, null, 1) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
}
const ghTok = () => (process.env.GITHUB_DISPATCH_TOKEN || '').trim();
async function gh(url, opts = {}) {
  if (!ghTok()) return null;
  const r = await fetch('https://api.github.com' + url, { ...opts, headers: { Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json', 'User-Agent': 'mon-qg', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) } });
  if (r.status === 204) return {};
  if (!r.ok) return { erreur: r.status };
  return r.json();
}
export async function etatCollecte(at, an) {
  an = Number(an);
  const [reglages, bilans, runs] = await Promise.all([
    contenuJson(at, reglagesChemin(an)).then((x) => x || { methodes: {}, ajouts: [] }),
    contenuJson(at, bilansChemin(an)).then((x) => x || {}),
    Promise.all(AUTOMATISMES.map((a) => gh(`/repos/${REPO_GH}/actions/workflows/${a.workflow}/runs?per_page=${a.workflow in TACHES_ROBOT ? 40 : 5}`).catch(() => null)))
  ]);
  const automatismes = await Promise.all(AUTOMATISMES.map(async (a, i) => {
    const r = runs[i]; // COL13 : robots lancés chaque jour, seuls les runs où le robot a tourné comptent (voyantRobot)
    const v = !ghTok() ? { etat: 'inconnu', texte: 'État non lisible (clé GitHub absente)' } : !r || r.erreur ? { etat: 'inconnu', texte: 'GitHub ne répond pas' + (r && r.erreur ? ' (' + r.erreur + ')' : '') } : await voyantRobot(a.workflow, r.workflow_runs, (id) => gh(`/repos/${REPO_GH}/actions/runs/${id}/jobs`));
    return { ...a, ...v };
  }));
  return { an, automatismes, bilans, reglages: { methodes: reglages.methodes || {}, ajouts: reglages.ajouts || [] }, peutTester: !!ghTok() };
}
// « Tester » : lance tout de suite le robot (un seul site si demandé)
export async function lancerAutomatisme(id, site) {
  const a = AUTOMATISMES.find((x) => x.id === id);
  if (!a || !a.testable) return { erreur: 'automatisme inconnu' };
  if (!ghTok()) return { erreur: 'clé GitHub absente sur le serveur' };
  const inputs = a.id === 'sites' && /^[a-z]+$/.test(String(site || '')) ? { site, par_franck: 'oui' } : undefined; // D288
  const r = await gh(`/repos/${REPO_GH}/actions/workflows/${a.workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }) });
  if (!r || r.erreur) return { erreur: 'GitHub a refusé le lancement' + (r && r.erreur ? ' (' + r.erreur + ')' : '') };
  return { ok: true };
}
// Bilan envoyé par un robot à la fin de son passage (jeton GitHub vérifié par la route)
export async function enregistrerBilanRobot(at, an, site, b) {
  if (!/^[a-z]+$/.test(String(site || ''))) return { erreur: 'site illisible' };
  const bilans = await lireJsonStrict(at, bilansChemin(an));
  bilans[site] = bilanSuivant(bilans[site], b, new Date().toISOString());
  await ecrireJson(at, bilansChemin(an), bilans);
  return { ok: true };
}
// Réglages de Franck : changer la méthode d'un document, ajouter ou retirer une source
export async function modifierReglages(at, an, action, x) {
  an = Number(an);
  const r = await lireJsonStrict(at, reglagesChemin(an));
  r.methodes = r.methodes || {}; r.ajouts = r.ajouts || [];
  if (action === 'methode') {
    if (!/^[a-z]+\|[a-z0-9]+$/.test(String(x.cle || '')) || !METHODES.test(String(x.collecte || ''))) return { erreur: 'réglage illisible' };
    r.methodes[x.cle] = { collecte: x.collecte, ou: String(x.ou || '').slice(0, 120) };
  } else if (action === 'ajout') {
    const bien = BIENS.find((b) => b.id === x.bien);
    const nom = String(x.nom || '').trim().slice(0, 80), mots = String(x.mots || '').trim().slice(0, 80);
    if (!bien || !nom || !mots || !METHODES.test(String(x.collecte || '')) || !['mois', 'trimestre', 'an'].includes(x.freq)) return { erreur: 'il manque un champ' };
    r.ajouts.push({ id: 'aj' + Date.now().toString(36), bien: bien.id, nom, mots, freq: x.freq, collecte: x.collecte, ou: String(x.ou || '').slice(0, 120), le: aujourdhuiParis() });
  } else if (action === 'retirer') {
    r.ajouts = r.ajouts.filter((a) => a.id !== x.id);
    if (x.cle) delete r.methodes[x.cle];
  } else return { erreur: 'action inconnue' };
  await ecrireJson(at, reglagesChemin(an), r);
  cache = null;
  return { ok: true };
}
// Applique les réglages au catalogue (pur, testable) : méthode changée, sources ajoutées
const echappe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, (m) => '\\' + m);
export function catalogueRegle(biens, reglages) {
  const met = (reglages && reglages.methodes) || {}, aj = (reglages && reglages.ajouts) || [];
  return biens.map((b) => ({
    ...b,
    docs: [
      ...b.docs.map((d) => (met[`${b.id}|${d.id}`] ? { ...d, ...met[`${b.id}|${d.id}`], regle: true } : d)),
      ...aj.filter((a) => a.bien === b.id).map((a) => ({ id: a.id, nom: a.nom, freq: a.freq, ...(a.freq === 'mois' ? { mois: TOUS, jour: 10 } : {}), ...(a.freq === 'an' ? { limite: 12 } : {}),
        mots: new RegExp(a.mots.split(/[,;]+/).map((m) => echappe(m.trim())).filter(Boolean).join('|'), 'i'), collecte: a.collecte, ou: a.ou, ajout: true }))
    ]
  }));
}
export const comptesFraicheur = () => comptesAttendus(COMPTES_POINTES, POINTAGE.biensCompte); // D100 : comptes attendus pour « À jour au … »

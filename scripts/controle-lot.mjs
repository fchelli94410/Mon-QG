#!/usr/bin/env node
// Lot 15a (20/12/2026, ordre de Franck relayé par le coordinateur : « pourquoi tu n'obliges pas à travailler comme un
// expert développeur professionnel ? »). Étape de la recette (.github/workflows/recette.yml, clone complet) :
// tout lot qui change du code (tout fichier hors docs/ et hors *.md) doit porter docs/lots/LOT-<n>.json avec
//   { lot, auteur, relecteur (≠ auteur), verdict: "pro", graves: 0, base: <SHA d'avant le lot>, relu: <SHA relu>,
//     rapport: "docs/lots/LOT-<n>-relecture.md" (≥ 200 caractères, verdict pro et SHA relu écrits dedans), rapport_sha256 }.
// Contrôles : fiche présente, verdict « pro », 0 GRAVE, relecteur différent de l'auteur, rapport commité à l'empreinte
// annoncée, SHA relu connu et contenu dans la recette, et AUCUN commit de code (hors fusions, hors code déjà sur main)
// qui ne soit pas contenu dans un SHA relu : un code changé après la relecture met la recette au rouge.
// Limite dite : la sincérité du verdict n'est pas prouvable par la machine ; le rapport est commité et son empreinte figée.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// relecture 1 (MOYEN 1) et 4 : seuls les textes .md de docs/ et les fiches de lot sont hors code (docs/*.sql, CLAUDE.md, skills : code)
const HORS_TEXTE = (f) => /^docs\/.+\.md$/.test(f) || /^docs\/(?:lots|lancements)\/LOT-[A-Za-z0-9-]+\.json$/.test(f);
const FICHE = /^docs\/lots\/LOT-[A-Za-z0-9-]+\.json$/;

// Lot 9.0 (méthode étape 9, M9 b et M-4) : aucun NOUVEAU montant décimal en clair (dépôt public). Toute ligne AJOUTÉE par la
// branche (git diff <principale>...HEAD) dans tout fichier, docs/*.md compris, qui porte un montant d'au moins 4 chiffres avant
// la virgule est refusée. Un retrait n'est jamais bloqué. Le message ne donne que fichier:ligne (journal public), jamais la valeur.
// Exceptions (liste fermée) : tests/donnees-inventees/ ; ligne qui FINIT par le marqueur « // inventé », « # inventé »,
// « /* inventé */ » ou « <!-- inventé --> » (« non inventé », « réinventé », « inventé » dans la phrase : contrôlés) ; .enc sous
// tests/donnees/ ; binaires par leur extension (BINAIRES ci-dessous, contenu non lu). Tout autre fichier est lu en texte
// (--text --no-textconv : un .gitattributes « -diff » ou « binary » ne cache rien) ; une ligne ajoutée avec un octet nul
// (UTF-16, binaire au nom de texte) est refusée : convertir en UTF-8 (choix : refuser plutôt que décoder, rien d'illisible ne passe).
// Limite dite (non vu ; la relecture de chaque lot reste le contrôle de ces cas) : montant de moins de 4 chiffres avant la
// virgule ; euros entiers ; centimes entiers (forme du code, api/_faits.js) ; nombre JSON à 0 ou 1 décimale (JSON.stringify
// retire le zéro final) ; séparateurs autres qu'espace, U+00A0, U+202F, U+2009, U+2007, point (apostrophe : non vue) ou virgule
// des milliers au format anglais ; montant coupé en plusieurs chaînes ; contenu des binaires de la liste ; IP ou version à
// 4 parties de forme « x.123.45.67 » peuvent donner une fausse alerte (marquer ou reformuler).
// Avant chaque git push (la recette bloque après publication des branches, dépôt public) :
//   git fetch origin main && node scripts/controle-lot.mjs --montants
export const MOTIF_MONTANT = /\d[\d \u00a0\u202f\u2009\u2007.]*\d{3}[,.]\d{2}\b|\d{1,3}(?:,\d{3})+\.\d{2}\b/;
const MARQUE_INVENTE = /(?:\/\/|#|\/\*|<!--)[ \t]*inventée?s?[ \t]*(?:\*\/|-->)?\s*$/;
const BINAIRES = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'tif', 'tiff', 'heic', 'pdf', 'zip', 'gz', '7z', 'xlsx', 'xlsm', 'xls', 'docx', 'doc', 'odt', 'ods', 'woff', 'woff2', 'ttf', 'otf', 'eot', 'mp3', 'mp4', 'mov', 'wav'];
const SANS_MONTANT = (f) => /^tests\/donnees-inventees\//.test(f) || /^tests\/donnees\/.*\.enc$/.test(f);
function montantsAjoutes(git, principale) {
  /** @type {string[]} */ const trouves = [];
  /** @type {Set<string>} */ const nuls = new Set();
  let fichier = null, n = 0, entete = false;
  const exclus = BINAIRES.map((e) => `:(exclude,icase,glob)**/*.${e}`);
  for (const l of git('diff', '-M', '--text', '--no-textconv', '--no-color', '--no-ext-diff', '--no-relative', '--src-prefix=a/', '--dst-prefix=b/', '--unified=0', `${principale}...HEAD`, '--', '.', ...exclus).split('\n')) {
    if (l.startsWith('diff --git ')) { fichier = null; entete = true; continue; }
    // en-tête du fichier (jusqu'au 1er @@) : « +++ b/<chemin> »
    if (entete && l.startsWith('+++ ')) { fichier = l === '+++ /dev/null' ? null : l.slice(4).replace(/\t$/, '').replace(/^"(.*)"$/, '$1').replace(/^b\//, ''); continue; }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (h) { n = Number(h[1]); entete = false; continue; }
    if (entete || !fichier || !l.startsWith('+')) continue;
    const t = l.slice(1).normalize('NFC');
    if (t.includes('\0')) { if (!nuls.has(fichier)) { nuls.add(fichier); trouves.push({ m: `${fichier}:${n}`, nul: true }); } }
    else if (!SANS_MONTANT(fichier) && !MARQUE_INVENTE.test(t) && MOTIF_MONTANT.test(t)) trouves.push({ m: `${fichier}:${n}` });
    n++;
  }
  return trouves;
}

// Consigne 24 de Franck (22/12/2026), « vérifier avant de lancer » et « vérifier avant de dire fini » :
//   - fiche de lancement docs/lancements/LOT-<n>.json, commitée avant le premier code du lot et figée ensuite ;
//     elle porte aussi les cas réels (dont un piège), les pannes possibles et l'avis d'un relecteur sur ces listes ;
//   - champ « fin » de docs/lots/LOT-<n>.json : chaque point de la demande, chaque cas et chaque panne, avec sa preuve ou la raison de ne pas l'avoir fait.
// Champs : docs/lancements/MODELE.json. Nouveaux lots seulement : un lot dont un commit de code part d'un état du dépôt
// qui n'a jamais eu ce modèle avait commencé avant la règle, il est exempté (et nommé dans le journal).
// Ce fichier reste seul (la recette le copie dans /tmp) : ne rien importer d'un autre fichier du dépôt.
// Limites dites (vues par la relecture, pas par la machine) : sincérité des textes ; branche partie exprès d'un vieux commit ;
// nouveau lot qui avale les vieux commits d'un autre fil sans fiche à eux. Vieux lot rebasé sur main : vu comme nouveau (fusionner main).
const MODELE = 'docs/lancements/MODELE.json';
const CONTROLES = ['etapes_avant', 'fichiers_libres', 'donnees_acces', 'risques', 'retour_arriere'];
// Lot lancement-24b (22/12, Franck : « la vraie raison, pour qu'on la corrige ») : cas réels, pannes possibles, avis avant le code.
const PANNES = ['reponse_illisible', 'service_sature', 'donnee_absente'];
// « à remplir » n'est le marqueur du modèle qu'en début de texte (relecture 24b : une phrase normale peut contenir ces mots)
const ecrit = (t) => typeof t === 'string' && !!t.trim() && !/^[\s«"“'’]*[àa] remplir/i.test(t.trim().normalize('NFC'));
const rempli = (t) => ecrit(t) && t.trim().length >= 15;
const listeDe = (x) => (Array.isArray(x) ? x : []);
const texte = (t) => (typeof t === 'string' ? t.trim() : '');
const SANS_OBJET = /^[\s«"]*sans[\s-]+objet[\s:,.»"—–-]*/i;
/** « sans objet » accepté pour une panne, mais seulement suivi d'une vraie raison. @param {any} t */
const panneDite = (t) => rempli(t) && (!SANS_OBJET.test(t) || rempli(t.replace(SANS_OBJET, '')));
/** Défauts de la fiche de lancement. @param {any} l @param {any} auteur auteur du lot @returns {string[]} */
export function defautsLancement(l, auteur) {
  if (!l || typeof l !== 'object' || Array.isArray(l)) return ['fiche illisible (objet JSON attendu)'];
  const d = [];
  if (!listeDe(l.demande).length || !listeDe(l.demande).every(rempli)) d.push('« demande » : liste des points demandés, un texte par point');
  for (const c of ['existant', 'preuve_de_fin']) if (!rempli(l[c])) d.push(`« ${c} » absent ou trop court`);
  const cas = listeDe(l.cas_reels);
  if (cas.length < 2) d.push('« cas_reels » : au moins 2 cas, chacun avec « cas » et « attendu »');
  cas.forEach((c, i) => {
    if (!rempli(c?.cas)) d.push(`« cas_reels », cas ${i + 1} : « cas » trop court (15 caractères au moins)`);
    if (!ecrit(c?.attendu)) d.push(`« cas_reels », cas ${i + 1} : « attendu » vide`);
  });
  if (!cas.some((c) => c?.piege === true)) d.push('« cas_reels » : aucun cas piège (piege: true)');
  if (new Set(cas.map((c) => texte(c?.cas).toLowerCase().replace(/\s+/g, ' '))).size !== cas.length) d.push('« cas_reels » : cas en double');
  for (const p of PANNES) if (!panneDite(l.pannes?.[p])) d.push(`panne « ${p} » : ce que fait le code, ou « sans objet : » et la raison`);
  const avis = l.avis_avant_code;
  if (avis?.verdict !== 'pro' || !texte(avis.relecteur) || texte(avis.relecteur).toLowerCase() === texte(auteur).toLowerCase() || !rempli(avis.avis)) d.push('« avis_avant_code » : relecteur différent de l’auteur, verdict « pro » et son avis sur les cas et les pannes, avant le code');
  for (const c of CONTROLES) if (l.controles?.[c]?.ok !== true || !rempli(l.controles[c].preuve)) d.push(`contrôle « ${c} » : ok: true et sa preuve (un « non » se règle avant de lancer)`);
  return d;
}
/** Défauts de la fin du lot, comparée à la demande figée au lancement. @param {any} fin @param {any} lancement @returns {string[]} */
export function defautsFin(fin, lancement) {
  if (!fin || typeof fin !== 'object') return ['champ « fin » absent (points, cas, pannes, tests, retour_arriere, controle_en_ligne)'];
  const d = [];
  // chaque point de la demande et chaque cas réel : repris une fois, avec sa preuve ou la raison de ne pas l'avoir fait
  const comparer = (nom, attendus, donnes, cle) => {
    for (const t of attendus) if (donnes.filter((p) => texte(p?.[cle]) === t).length !== 1) d.push(`fin : ${nom} absent ou en double : « ${t.slice(0, 80)} »`);
    for (const p of donnes) {
      const t = texte(p?.[cle]);
      if (!attendus.includes(t)) d.push(`fin : ${nom} absent de la fiche de lancement (nouveau lot) : « ${t.slice(0, 80)} »`);
      else if (typeof p?.fait !== 'boolean') d.push(`fin : « fait » (true ou false) absent : « ${t.slice(0, 80)} »`);
      else if (!rempli(p.fait ? p.preuve : p.raison)) d.push(`fin : ${p.fait ? 'preuve' : 'raison'} absente ou trop courte : « ${t.slice(0, 80)} »`);
    }
  };
  comparer('point de la demande', listeDe(lancement?.demande).map(texte), listeDe(fin.points), 'demande');
  comparer('cas réel', listeDe(lancement?.cas_reels).map((c) => texte(c?.cas)), listeDe(fin.cas), 'cas');
  for (const p of PANNES) {
    const x = fin.pannes?.[p];
    if (!panneDite(x) && !(x?.fait === false && rempli(x.raison))) d.push(`fin : preuve pour la panne « ${p} » absente (texte ; « sans objet : » et la raison ; ou { "fait": false, "raison": … })`);
  }
  for (const c of ['tests', 'retour_arriere', 'controle_en_ligne']) if (!rempli(fin[c])) d.push(`fin : « ${c} » absent ou trop court`);
  return d;
}

// Lot essais-avant (23/12/2026, consignes 12 et 24) : chaque cas réel essayé AVANT la relecture, et deux refus du relecteur arrêtent le lot.
// docs/essais/LOT-<n>.json { lot, code: SHA de la version essayée, cas: [{ cas, conforme, resultat }] }, lu dans la version relue : son SHA est
// recopié dans le rapport, donc les résultats existaient avant (ordre prouvé par git, pas par une date écrite à la main).
// Champ « refus » de docs/lots/LOT-<n>.json : [] ou un { raison } par refus du relecteur du code.
// Marque d'arrivée : la fiche de lancement de ce lot. Limites dites, au relecteur : résultat inventé, refus pas noté, lot renommé sans repartir du besoin,
// essais écrits après un premier avis puis « relu » relevé.
const REGLE_ESSAIS = 'docs/lancements/LOT-essais-avant.json';
/** Défauts des essais, cas par cas. @param {any} essais @param {any} lancement @param {any} fin @returns {string[]} */
export function defautsEssais(essais, lancement, fin) {
  const d = [], attendus = listeDe(lancement?.cas_reels).map((c) => texte(c?.cas)), donnes = listeDe(essais?.cas);
  for (const t of attendus) {
    const x = donnes.filter((e) => texte(e?.cas) === t), nom = `« ${t.slice(0, 80)} »`;
    if (x.length !== 1) d.push(`cas pas essayé ou en double : ${nom}`);
    else if (typeof x[0].conforme !== 'boolean') d.push(`« conforme » (true ou false) absent : ${nom}`);
    else if (!rempli(x[0].resultat)) d.push(`résultat absent ou trop court : ${nom}`);
    else if (!x[0].conforme && listeDe(fin?.cas).some((c) => texte(c?.cas) === t && c?.fait !== false)) d.push(`cas essayé pas conforme, mais dit « fait » à la fin : ${nom}`);
  }
  for (const e of donnes) if (!attendus.includes(texte(e?.cas))) d.push(`cas absent de la fiche de lancement : « ${texte(e?.cas).slice(0, 80)} »`);
  return d;
}
/** Défauts du champ « refus ». @param {any} refus @returns {string[]} */
export function defautsRefus(refus) {
  if (!Array.isArray(refus) || !refus.every((x) => rempli(x?.raison))) return ['« refus » : liste des refus du relecteur du code, [] si aucun, sinon une « raison » par refus (15 caractères au moins)'];
  return refus.length < 2 ? [] : [`${refus.length} refus du relecteur : lot arrêté, repartir du besoin (nouveau nom de lot, nouvelle fiche de lancement avec ses cas revus, branche repartie de main)`];
}

// Lot criteres-1 (22/12/2026, Franck : « fait ton outils ») : critères des trois rôles jugés par ce programme, nouveaux lots seulement.
// C1 texte officiel, C2 première année d'application, C3 avis d'un expert-comptable, 51 test présent, 65 test retiré ou sauté.
// Champs de docs/lots/LOT-<n>.json (fiche de fin) : regles_comptables (identifiants de config/decisions-compta.json, ou « aucune : raison »),
// regles_en_attente [{ id, raison }], sans_test (raison), tests_retires (fichier et raison).
// L'exigence est ici : docs/lancements/CRITERES.json sert à l'affichage et à dater l'arrivée des critères (comme MODELE.json).
// Limites dites (docs/lancements/CRITERES.json, affichées à chaque passage), au relecteur : « aucune : raison » est une déclaration ; le texte officiel dit bien ce qu'on lui fait dire ; calcul écrit dans un fichier hors de la liste
// ci-dessous ou dans un écran (public/) ; test adouci sans être retiré ; test vu en échec avant le code.
const CRITERES = 'docs/lancements/CRITERES.json';
const JOURNAL = 'config/decisions-compta.json';
const TEXTE = /\b(?:PCG|CGI|LPF|CIBS|CGCT|CSS|ANC)\b|\bC\. ?(?:com|civ)\.|\bcode (?:de commerce|civil|général des impôts|des impositions sur les biens et services|de la sécurité sociale|général des collectivités territoriales|monétaire et financier|du travail|du tourisme|de l['’]urbanisme|de la construction et de l['’]habitation)|\blivre des procédures fiscales|\bplan comptable général|\b(?:loi|décret|ordonnance|règlement) n° ?\d|\barrêté du \d/i;
const ARTICLE = /\bart(?:s?\.|icles?\b|s?\b) ?(?:[LRDA]\b)?[LRDA]?\.? ?\*?\d|\b[LRD]\.? ?\*?(?:\d{3}|\d+-\d)|(?<![\d-])\d{3}-\d|\bCGI,? \d{1,3}\b/i;
const BOI = /\bBOI-(?:(?:BAREME|LETTRE|ANNX)-\d+|(?:[A-Z]+-){2,}\d+)/;
/** Référence officielle précise : un texte nommé et son article, dans n'importe quel ordre, ou un BOI complet (même règle dans scripts/tableau-pro.mjs). @param {any} s */
export const sourceOfficielle = (s) => typeof s === 'string' && s.replace(/[\u00a0\u202f]/g, ' ').split(';').some((x) => (TEXTE.test(x) && ARTICLE.test(x)) || BOI.test(x));
// fichiers qui portent un calcul ou une règle comptable (liste relue le 22/12) ; transport, accès, cache et lecture des mails exclus
const CALCUL = [
  /^compta\/(?:faits|preuves)\/.+\.m?js$/, /^compta\/ecarts-acceptes\.json$/, /^robots\/(?:pointage_regles|virements_internes)\.mjs$/,
  /^api\/_(?:compta|lmnp|ecritures|fec|liasse|tva|societe|societes|faits|perso|controles|gestion_debits|banque)(?:_[a-z0-9_]+)?\.js$/,
  /^api\/_(?:comptes_annuels|cloture|registre39c|regime|regles_gel|foncier|dri3916|suivi_deduits|pret_papier|simulations|annee_close|facture_controle|releves|echeanciers|historique_versements|rapprochement|comparer_cases|autocontrole|ecart_n1|declaration_controles)\.js$/,
  /^config\/(?:fiscalite|taxe-tva|fin-lmnp|classement|classement-entites|journal-entites|intermediaires|decisions-ecarts|decisions-compta|liasse-2031|liasse-cadre-c|liasse-cases|liasse-cases-sans-regle|liasse-dependances|liasse_is|plan-comptable-lmnp|plan-comptable-societe|pointage|raisons-liens|lmnp|perso)\.json$/,
];
const PAS_CALCUL = /^api\/_(?:compta_(?:imap|mails|scans|acces|garde|cache_robot|fraicheur|lecture_en_ligne|pieces_robot|reglages|reglages_lus)|lmnp_mails|lmnp_coffre)\.js$/;
/** @param {string} f @param {string[]} [societes] identifiants des sociétés, lus dans config/gestion.json (jamais écrits ici) : api/_<id>….js et config/<id>.json */
export const estCalculComptable = (f, societes = []) => !PAS_CALCUL.test(f) && (CALCUL.some((x) => x.test(f))
  || societes.some((id) => f === `config/${id}.json` || f === `api/_${id}.js` || (f.startsWith(`api/_${id}_`) && f.endsWith('.js'))));
/**
 * Nombre de tests et de tests sautés d'un fichier (commentaires exclus). test(), it() et leurs variantes du dépôt (testD( : test sur vrais papiers).
 * Un saut sous condition ({ skip: !chromium && … }) n'est pas compté : le test tourne là où l'outil existe.
 * @param {string} t
 */
export function compterTests(t) {
  const s = t.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, '').replace(/^[ \t]*\/\/.*$/gm, '');
  const appels = s.match(/(?:^|[\s;({])(?:t\.)?(?:test|it)(?:[A-Z]\w*)?(?:\.(?:only|skip|todo))?\(/gm) || [];
  return { tests: appels.filter((x) => !/testDonnees\($/.test(x)).length, sautes: (s.match(/\b(?:skip|todo|only) ?: ?(?:true\b|['"`])|\.(?:skip|todo|only)\(/g) || []).length };
}
const serre = (t) => String(t ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const identifiants = (t) => serre(t).toLowerCase().match(/\ba[0-9a-f]{12,}\b|\bsession_\w+/g) || [];
// un nom fait seulement de mots généraux (« agent expert-comptable indépendant ») ne désigne personne
const GENERAL = /^(?:un|une|le|la|l|d|de|du|des|et|autre|sous|agents?|relect(?:eur|rice)s?|experts?|comptables?|independante?s?|separe?e?s?|seniors?|pro|different|differente|code|claude|ia|externe|second|seconde|deuxieme|projet|fiscal|fiscale|n|numero|\d+)$/;
const motsPropres = (t) => serre(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9_]+/).filter((m) => m && !GENERAL.test(m));
const anonyme = (t) => !motsPropres(t).length;
const memePersonne = (a, b) => (!anonyme(a) && motsPropres(a).join(' ') === motsPropres(b).join(' ')) || identifiants(a).some((x) => identifiants(b).includes(x));
const jourReel = (j) => { const d = new Date(`${j}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(String(j ?? '')) && !Number.isNaN(+d) && d.toISOString().startsWith(j) && +d <= Date.now() + 366 * 864e5; };
/** Journal des règles utilisable : chaque entrée a un identifiant, sans double. @param {any} l */
const journalSain = (l) => Array.isArray(l) && l.every((x) => x && typeof x === 'object' && serre(x.id)) && new Set(l.map((x) => String(x.id))).size === l.length;
/** « aucune : » suivi d'une vraie raison. @param {any} t */
const aucuneDite = (t) => typeof t === 'string' && /^\s*aucune\s*:/i.test(t) && rempli(t.replace(/^\s*aucune\s*:/i, ''));
/**
 * C1 à C3 : règles comptables d'un lot.
 * @param {{ fiche: any, choix: any[]|null, lire: (f: string) => string|null, calcul: boolean, touchees: string[] }} o
 * calcul : le lot touche un fichier de calcul ; touchees : règles du journal ajoutées, changées ou retirées par le lot ; choix : journal lu (null = illisible)
 * @returns {string[]}
 */
export function defautsRegles({ fiche, choix, lire, calcul, touchees }) {
  if (!calcul && !touchees.length) return [];
  if (!journalSain(choix)) return [`${JOURNAL} illisible (ou règle sans identifiant, ou identifiant en double) : règles comptables pas contrôlables`];
  const d = [], r = fiche?.regles_comptables, appliquees = Array.isArray(r) ? r.map(String) : [];
  if (!appliquees.length && !aucuneDite(r)) d.push('« regles_comptables » absent : le lot touche un calcul comptable. Écrire la liste des règles appliquées (identifiants de config/decisions-compta.json), ou « aucune : » et la raison si aucune règle ne change');
  const attente = listeDe(fiche?.regles_en_attente);
  for (const a of attente) if (!rempli(a?.raison)) d.push(`règle « ${a?.id} » en attente sans raison`);
  const enAttente = attente.map((a) => String(a?.id));
  for (const id of touchees) if (!appliquees.includes(id) && !enAttente.includes(id)) d.push(`règle « ${id} » ajoutée, changée ou retirée dans ${JOURNAL} : à citer dans regles_comptables (appliquée) ou regles_en_attente (avec sa raison)`);
  for (const id of appliquees) {
    const dire = (m) => d.push(`règle « ${id} » : ${m}`);
    if (enAttente.includes(id)) dire('à la fois appliquée et en attente');
    const c = choix.find((x) => x?.id === id);
    if (!c) { dire(`absente de ${JOURNAL}`); continue; }
    if (!rempli(c.choix)) dire('« choix » absent ou trop court');
    if (!sourceOfficielle(c.source)) dire('« source » : référence officielle précise attendue, par ex. « CGI art. 39 », « loi n° 89-462 art. 22 » ou « BOI-BIC-BASE-20-10 »');
    if (!jourReel(c.date_texte)) dire('« date_texte » : date de la version du texte lue, AAAA-MM-JJ');
    if (!rempli(c.passage)) dire('« passage » : phrase du texte officiel qui justifie la règle');
    if (!/^(?:19|20)\d\d$/.test(String(c.premiere_annee ?? ''))) dire('« premiere_annee » : première année où la règle s’applique');
    if (c.verdict !== 'pro') dire('« verdict » de l’expert-comptable absent ou différent de « pro »');
    if (!serre(c.auteur)) dire('« auteur » absent');
    if (anonyme(c.relecteur)) dire('« relecteur » : nom précis de l’expert-comptable attendu');
    if (memePersonne(c.relecteur, c.auteur) || memePersonne(c.relecteur, fiche?.auteur)) dire('l’expert-comptable est l’auteur : une autre personne est attendue');
    if (memePersonne(c.relecteur, fiche?.relecteur)) dire('l’expert-comptable est aussi le relecteur du code : une autre personne est attendue');
    const brut = /^docs\/lots\/LOT-[A-Za-z0-9-]+\.md$/.test(String(c.rapport)) ? lire(c.rapport) : null, t = serre(brut);
    if (!brut || brut.split('\n')[0].trim() !== 'Verdict : pro' || !brut.split('\n').some((l) => serre(l).startsWith(`Choix ${id} : pro (expert-comptable, ${serre(c.relecteur)})`))) dire(`« rapport » de l’expert-comptable : docs/lots/LOT-….md, 1re ligne « Verdict : pro », puis la ligne « Choix ${id} : pro (expert-comptable, <relecteur>) »`);
    else if (![c.choix, c.source, c.passage, `Première année : ${c.premiere_annee}`].every((x) => t.includes(serre(x)))) dire('le rapport de l’expert-comptable ne recopie pas la règle actuelle (choix, source, passage, « Première année : AAAA ») : avis à refaire si elle a changé');
  }
  return d;
}
// Lot criteres-2 (22/12/2026) : C23 méthode comptable changée, 46 maquette d'un écran ajouté, 58 outil ajouté, et trous notés à la relecture
// de criteres-1. Champs de la fiche de fin : changements_methode [{ id, raison, effet }], maquettes (texte), outils_ajoutes [{ nom, utilite, licence, entretien }].
// Marque d'arrivée : la fiche de lancement de ce lot (commitée seule avant le code) ; un lot qui ne l'avait jamais reçue n'est pas concerné.
const CRITERES2 = 'docs/lancements/LOT-criteres-2.json';
/**
 * C23 : une règle « pro » en ligne dont le choix, la source, la première année ou le verdict change, ou qui disparaît, est un changement de méthode.
 * @param {{ fiche: any, enLigne: any[], lot: any[], touchees: string[] }} o @returns {string[]}
 */
export function defautsMethode({ fiche, enLigne, lot, touchees }) {
  const trouver = (l, id) => l.find((x) => String(x?.id) === id), dits = listeDe(fiche?.changements_methode);
  return touchees.filter((id) => {
    const a = trouver(enLigne, id), b = trouver(lot, id);
    if (a?.verdict !== 'pro') return false;
    // une première année écrite pour la première fois complète la règle, elle ne la change pas
    const change = !b || b.verdict !== 'pro' || ['choix', 'source'].some((k) => serre(a[k]) !== serre(b[k])) || (serre(a.premiere_annee) && serre(a.premiere_annee) !== serre(b.premiere_annee));
    return change && !dits.some((d) => String(d?.id) === id && rempli(d.raison) && rempli(d.effet));
  }).map((id) => `règle « ${id} » : déjà en vigueur, changée ou retirée par ce lot. Écrire dans « changements_methode » { id, raison, effet } (effet : où il est chiffré, sans montant réel, dépôt public)`);
}
const DEPENDANCES = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const VERSION_EXACTE = /^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/, VERSION_BORNEE = /^[~^]\d+(?:\.\d+){0,2}(?:-[\w.-]+)?$/;
/** Bibliothèques d'un package.json : nom et version demandée (écrite deux fois : la version pas fixée l'emporte). @param {any} p @returns {Map<string, string>} */
function outilsDe(p) {
  /** @type {Map<string, string>} */ const m = new Map();
  for (const [n, v] of DEPENDANCES.flatMap((k) => Object.entries(p?.[k] || {}))) {
    const deja = m.get(n);
    if (deja === undefined || VERSION_EXACTE.test(deja) || VERSION_BORNEE.test(deja)) m.set(n, String(v));
  }
  return m;
}
/**
 * 58 : bibliothèque ajoutée, avec sa raison d'être et une version fixée (exacte, ou « ^ » et « ~ » avec le package-lock.json voisin).
 * @param {{ fiche: any, fichier: string, lot: any, verrou: any, nouveaux: string[], changes?: string[] }} o @returns {string[]}
 */
export function defautsOutils({ fiche, fichier, lot, verrou, nouveaux, changes = [] }) {
  /** @type {string[]} */ const d = [];
  const versions = outilsDe(lot);
  for (const nom of nouveaux) {
    const o = listeDe(fiche?.outils_ajoutes).find((x) => texte(x?.nom) === nom);
    const manque = [['utilite', rempli], ['licence', ecrit], ['entretien', rempli]].filter(([k, bon]) => !(/** @type {any} */ (bon))(o?.[/** @type {string} */ (k)])).map(([k]) => k);
    if (manque.length) d.push(`${fichier} : bibliothèque ajoutée « ${nom} », à écrire dans « outils_ajoutes » { nom, utilite, licence, entretien } (manque : ${manque.join(', ')})`);
    const v = versions.get(nom) || '';
    // le verrou répond bien à cette demande (et pas une version amenée par une autre bibliothèque)
    const verrouillee = VERSION_BORNEE.test(v) && verrou?.packages?.[`node_modules/${nom}`]?.version && outilsDe(verrou.packages['']).get(nom) === v;
    if (!VERSION_EXACTE.test(v) && !verrouillee) d.push(`${fichier} : version de « ${nom} » pas fixée (« ${v} ») : version exacte, ou « ^ » avec package-lock.json à jour`);
  }
  // bibliothèque déjà en ligne : seule la demande changée par ce lot est regardée (adresse git ou URL, « * », « latest »)
  for (const nom of changes) if (!VERSION_EXACTE.test(versions.get(nom) || '') && !VERSION_BORNEE.test(versions.get(nom) || '')) d.push(`${fichier} : version de « ${nom} » pas fixée (« ${versions.get(nom)} »)`);
  return d;
}
/** Lignes de code d'un fichier de contrôles, sans commentaires ni lignes vides. @param {string} t */
export const lignesUtiles = (t) => t.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, '').split('\n').filter((x) => x.trim() && !/^\s*\/\//.test(x)).length;
/** Le texte nomme ce fichier (nom entier, pas la fin d'un autre nom). @param {any} t @param {string} f */
const cite = (t, f) => rempli(t) && t.split(/[\s,;:()«»"'`]+/).some((x) => x.replace(/\.$/, '').split('/').pop() === f.split('/').pop());
/** Les groupes de critères, pour le journal : ce qui est contrôlé ici, et ce qui ne l'est pas. @param {string|null} brut @returns {string[]} */
export function groupesCriteres(brut) {
  let l = null;
  try { l = JSON.parse(String(brut)).criteres; } catch { /* dit ci-dessous */ }
  if (!Array.isArray(l)) return [`Liste des critères illisible (${CRITERES}) : aucun contrôle coupé, affichage seul.`];
  const de = (g) => l.filter((c) => c?.controle === g), dit = (g, avant, apres = '') => `${avant} (${de(g).length})${apres} : ${de(g).map((c) => c.id).join(', ')}`;
  /** @type {Map<string, string[]>} */ const limites = new Map();
  for (const c of de('recette')) if (c.limite) limites.set(c.limite, [...(limites.get(c.limite) || []), c.id]);
  return [
    dit('recette', 'Critères contrôlés à cette étape'),
    ...[...limites].map(([m, ids]) => `  limite ${ids.join(', ')} : ${m}`),
    dit('tests', 'Critères contrôlés par npm test ou les tests d’écran, aux étapes suivantes'),
    dit('comptes', 'PAS contrôlés ici', ', portent sur les comptes eux-mêmes'),
    ...(de('bientôt').length ? [dit('bientôt', 'PAS contrôlés', ', pas encore codés')] : []),
    dit('relecteur', 'PAS contrôlés par un programme', ', au relecteur indépendant'),
  ];
}

/** @param {{ cwd?: string, principale?: string, montantsSeuls?: boolean }} [o] */
export function controlerLot({ cwd = process.cwd(), principale = 'origin/main', montantsSeuls = false } = {}) {
  // le dépôt ne change pas pendant le contrôle : chaque question à git n'est posée qu'une fois (refus gardé aussi)
  /** @type {Map<string, { v?: string, e?: any }>} */ const vu = new Map();
  const git = (...a) => {
    const cle = a.join('\0');
    let r = vu.get(cle);
    if (!r) {
      try { r = { v: execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim() }; } catch (e) { r = { e }; }
      vu.set(cle, r);
    }
    if (r.e) throw r.e;
    return /** @type {string} */ (r.v);
  };
  const ok = (...a) => { try { git(...a); return true; } catch { return false; } };
  const lignes = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  /** @type {string[]} */ const erreurs = [];
  // relecture 4 (MOYEN) : un .md de docs/ cité par le code (api/, scripts/, public/, compta/, robots/, pc/) est lu en production : c'est du code
  // chemin écrit entre guillemets ('../docs/X.md', "docs/X.md") : fichier ouvert par le code (une simple mention en commentaire ne compte pas)
  const echappe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const citeParLeCode = (f) => ok('grep', '-q', '-E', `['"](\\.\\./)*${echappe(f)}['"]`, 'HEAD', '--', 'api', 'scripts', 'public', 'compta', 'robots', 'pc');
  const HORS_CODE = (f) => HORS_TEXTE(f) && !(/\.md$/.test(f) && citeParLeCode(f));
  // commits propres à ce lot (hors commits déjà sur la branche principale). Fusion : seul ce qu'elle ajoute à TOUS ses parents
  // compte (--cc : « fusion piégée », relecture 1 GRAVE 1) ; une fusion propre de main n'ajoute rien.
  const commits = lignes(git('log', '--format=%H', `${principale}..HEAD`));
  const parents = (c) => git('rev-list', '--parents', '-n', '1', c).split(' ').slice(1);
  // relecture 2 (GRAVE 1) : une fusion est comparée à la fusion automatique de ses parents (git merge-tree) : tout écart
  // (code ajouté, code de main annulé par « -s ours » ou par un conflit résolu) est du code à faire relire
  // relecture 3 : arbre lu même en cas de conflit (seuls les fichiers résolus à la main comptent) ; fusion à plus de 2 parents
  // = toujours du code à faire relire (« -s ours » à 3 parents annulait un correctif de main)
  const ecartFusion = (c, p) => {
    if (p.length !== 2) return ['(fusion à plus de 2 parents)'];
    const m = spawnSync('git', ['-c', 'core.quotepath=off', 'merge-tree', '--write-tree', p[0], p[1]], { cwd, encoding: 'utf8' });
    const arbre = /^[0-9a-f]{40}$/.test(String(m.stdout || '').split('\n')[0]) ? m.stdout.split('\n')[0] : null;
    return arbre ? lignes(git('diff', '--no-renames', '--name-only', arbre, c)) : ['(fusion illisible)'];
  };
  const fichiersDe = (c) => { const p = parents(c); return p.length > 1 ? ecartFusion(c, p) : lignes(git('diff-tree', '--root', '--no-renames', '--no-commit-id', '--name-only', '-r', c)); };
  for (const { m, nul } of montantsAjoutes(git, principale)) {
    erreurs.push(nul ? `texte illisible ajouté (octet nul : UTF-16 ou binaire) : ${m} (à convertir en UTF-8 pour être contrôlé)`
      : `montant décimal ajouté en clair : ${m} (dépôt public ; données inventées : tests/donnees-inventees/ ou ligne finie par « // inventé », « # inventé », « <!-- inventé --> »)`);
  }
  if (montantsSeuls) return { erreurs, lots: [], exemptes: [], sansCriteres: [], sansEssais: [], commitsCode: 0 };
  const parCommit = commits.map((c) => ({ c, f: fichiersDe(c) }));
  const code = parCommit.filter((x) => x.f.some((f) => !HORS_CODE(f)));
  if (!code.length) return { erreurs, lots: [], exemptes: [], sansCriteres: [], sansEssais: [], commitsCode: 0 };
  const fiches = [...new Set(parCommit.flatMap((x) => x.f).filter((f) => FICHE.test(f)))].filter((f) => existsSync(join(cwd, f)));
  if (!fiches.length) {
    erreurs.push(`code changé (${code.length} commit(s)) sans docs/lots/LOT-<n>.json : verdict « pro » d'un relecteur indépendant et SHA relu obligatoires`);
    return { erreurs, lots: [], exemptes: [], sansCriteres: [], sansEssais: [], commitsCode: code.length };
  }
  /** @type {{ base: string, relu: string, fiche: string, fin: any, auteur: any, l: any }[]} */ const relus = [];
  const lots = fiches.map((f) => {
    let l;
    try { l = JSON.parse(readFileSync(join(cwd, f), 'utf8')); } catch { l = null; }
    if (!l || typeof l !== 'object') { erreurs.push(`${f} : JSON illisible`); return { fichier: f }; }
    const dire = (m) => erreurs.push(`${f} : ${m}`);
    if (l.verdict !== 'pro') dire(`verdict « ${l.verdict} » (attendu « pro »)`);
    if (l.graves !== 0) dire(`GRAVE restants : ${l.graves} (attendu 0)`);
    if (!l.auteur || !l.relecteur || String(l.auteur).trim().toLowerCase() === String(l.relecteur).trim().toLowerCase()) dire('relecteur absent ou identique à l’auteur (relecture indépendante obligatoire)');
    const rapport = l.rapport && /^docs\/lots\/LOT-[A-Za-z0-9-]+-relecture\.md$/.test(l.rapport) && existsSync(join(cwd, l.rapport)) ? readFileSync(join(cwd, l.rapport), 'utf8') : null;
    if (rapport === null) dire('rapport du relecteur absent (attendu docs/lots/LOT-<n>-relecture.md)');
    // relecture 2 (MOYEN 1 et 2) : verdict écrit « Verdict : pro » (jamais « non »), SHA de base et SHA relu recopiés
    // relecture 3 : 1re ligne exacte « Verdict : pro » ; SHA de base et relu recopiés en entier (40 caractères)
    else if (rapport.trim().length < 200 || rapport.split('\n')[0].trim() !== 'Verdict : pro' || !/^[0-9a-f]{40}$/.test(String(l.relu)) || !/^[0-9a-f]{40}$/.test(String(l.base)) || !rapport.includes(l.relu) || !rapport.includes(l.base)) dire('rapport du relecteur : 1re ligne « Verdict : pro », SHA de base et relu en entier (40 caractères), 200 caractères au moins');
    else if (createHash('sha256').update(readFileSync(join(cwd, l.rapport))).digest('hex') !== l.rapport_sha256) dire('empreinte du rapport du relecteur différente de rapport_sha256 (rapport changé après coup)');
    const connu = (x) => /^[0-9a-f]{7,40}$/.test(String(x || '')) && ok('cat-file', '-e', `${x}^{commit}`);
    // relecture 1 (GRAVE 2) : une fiche ne couvre que les commits de base..relu, jamais le code d'un autre fil fusionné avant base
    if (!connu(l.relu) || !connu(l.base)) dire('SHA relu ou SHA de base inconnu');
    else if (!ok('merge-base', '--is-ancestor', l.relu, 'HEAD')) dire('SHA relu absent de la recette');
    else if (!ok('merge-base', '--is-ancestor', l.base, l.relu) || l.base === l.relu) dire('SHA de base pas antérieur au SHA relu');
    else relus.push({ base: l.base, relu: l.relu, fiche: f, fin: l.fin, auteur: l.auteur, l });
    return { fichier: f, lot: l.lot, relu: l.relu };
  });
  /** @type {Map<string, typeof relus>} */ const lotsDe = new Map(code.map(({ c }) => [c, relus.filter((r) => ok('merge-base', '--is-ancestor', c, r.relu) && !ok('merge-base', '--is-ancestor', c, r.base))]));
  for (const [c, couvrants] of lotsDe) {
    if (!couvrants.length) erreurs.push(`commit ${c.slice(0, 8)} (${git('log', '-1', '--format=%s', c).slice(0, 70)}) : code changé après la relecture ou jamais relu`);
  }
  // consigne 24 : fiche de lancement et fin, nouveaux lots seulement
  const blob = (c, f) => { try { return git('rev-parse', '--verify', '-q', `${c}:${f}`); } catch { return null; } };
  const avant = (c, f) => parents(c).map((p) => blob(p, f));
  const chemin = (r) => r.fiche.replace('docs/lots/', 'docs/lancements/');
  const commitsDe = (r) => [...lotsDe].filter(([, l]) => l.includes(r)).map(([c]) => c);
  // relecture 1 (M1) : « le modèle a déjà existé avant ce commit », et non « il y est » (l'effacer n'exempte personne)
  const sansModele = (p, marque) => !!p && !git('log', '-1', '--format=%H', p, '--', marque);
  const sansRegle = (c, marque) => parents(c).some((p) => sansModele(p, marque));
  // relecture 1 (M2) : un commit appartient à la fiche la plus étroite qui le couvre ; un nouveau lot qui fusionne un vieux lot n'est pas exempté
  const taille = new Map(relus.map((r) => [r, commitsDe(r).length]));
  const possede = (r, c) => (lotsDe.get(c) || []).every((x) => (taille.get(x) || 0) >= (taille.get(r) || 0));
  // relecture 2 : ancien = un commit de code de sa propre ligne (premiers parents) d'avant la règle, fusions exclues (relecture 3) ; ou un vieux commit simple qui lui
  // appartient ; ou une fiche qui n'a que des fusions, dont une d'avant la règle. Un vieux fil fusionné avec conflit n'exempte pas.
  const avantMarque = (marque) => relus.filter((r) => {
    const siens = commitsDe(r).filter((c) => possede(r, c));
    const ligne = new Set(lignes(git('rev-list', '--first-parent', `${r.base}..${r.relu}`)));
    return commitsDe(r).some((c) => ligne.has(c) && parents(c).length === 1 && sansModele(parents(c)[0], marque))
      || siens.some((c) => parents(c).length === 1 && sansRegle(c, marque))
      || (siens.every((c) => parents(c).length > 1) && siens.some((c) => sansRegle(c, marque)));
  });
  const anciens = avantMarque(MODELE), avantCriteres = avantMarque(CRITERES), avantCriteres2 = avantMarque(CRITERES2), avantEssais = avantMarque(REGLE_ESSAIS);
  const lanceAvant = (c, r) => { const b = blob('HEAD', chemin(r)); return b !== null && avant(c, chemin(r)).includes(b); };
  const fichiersCode = new Map(code.map(({ c, f }) => [c, f]));
  for (const r of relus) {
    // relecture 1 (G1) : fiche sans aucun code nouveau (documents seuls, vieille fiche retouchée) : rien à exiger
    if (anciens.includes(r) || !taille.get(r)) continue;
    const dire = (m) => erreurs.push(`${r.fiche} : ${m}`);
    if (blob(principale, r.fiche) !== null) { dire('nom de lot déjà en ligne : prendre un nouveau nom, avec sa propre fiche de lancement'); continue; }
    if (blob('HEAD', chemin(r)) === null) { dire(`fiche de lancement absente : ${chemin(r)} à commiter avant le premier code (modèle : ${MODELE})`); continue; }
    let l = null;
    try { l = JSON.parse(git('show', `HEAD:${chemin(r)}`)); } catch { /* illisible : dit par defautsLancement */ }
    for (const m of defautsLancement(l, r.auteur)) dire(`${chemin(r)} : ${m}`);
    for (const m of defautsFin(r.fin, l)) dire(m);
    if (avantEssais.includes(r)) continue;
    for (const m of defautsRefus(r.l.refus)) dire(m);
    const f = r.fiche.replace('docs/lots/', 'docs/essais/');
    if (blob(r.relu, f) === null) { dire(`${f} absent de la version relue : essayer chaque cas réel et commiter les résultats avant la relecture (modèle : ${MODELE})`); continue; }
    let e = null;
    try { e = JSON.parse(git('show', `${r.relu}:${f}`)); } catch { /* illisible : chaque cas est dit « pas essayé » */ }
    for (const m of defautsEssais(e, l, r.fin)) dire(`${f} : ${m}`);
    const essaye = /^[0-9a-f]{40}$/.test(String(e?.code)) ? e.code : null;
    if (!essaye || !ok('merge-base', '--is-ancestor', essaye, r.relu) || ok('merge-base', '--is-ancestor', essaye, r.base)) { dire(`${f} : « code » : SHA complet de la version essayée, dans ce lot et avant la version relue`); continue; }
    // « après » = pas un ancêtre de la version essayée ; le fichier des essais lui-même ne compte pas
    const apres = commitsDe(r).filter((c) => possede(r, c) && !ok('merge-base', '--is-ancestor', c, essaye) && (fichiersCode.get(c) || []).some((x) => !HORS_CODE(x) && !x.startsWith('docs/essais/')));
    if (apres.length) dire(`${f} : essais à refaire, code changé après eux (${apres.map((c) => c.slice(0, 8)).join(', ')})`);
  }
  // lot criteres-1 : bilan du lot entier, commit par commit ; une fusion est comparée à ce que la fusion automatique devait donner
  const contenu = (c, f) => { try { return execFileSync('git', ['show', `${c}:${f}`], { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };
  // sociétés de la version en ligne ET du lot : en retirer une des réglages ne sort pas son calcul du contrôle
  const societes = [...new Set([principale, 'HEAD'].flatMap((c) => { try { return Object.keys(JSON.parse(String(contenu(c, 'config/gestion.json'))).societes); } catch { return []; } }))].filter((x) => /^[\w-]+$/.test(x));
  const EST_TEST = /^tests\/.+\.(?:test\.js|mjs)$/, EST_PROGRAMME = /^(?!tests\/|docs\/).+\.(?:js|mjs|cjs|py|html|sh)$/;
  const lireJson = (c, f) => { try { return JSON.parse(String(contenu(c, f))); } catch { return null; } };
  const lancesPar = (c) => String(lireJson(c, 'package.json')?.scripts?.test || '').match(/tests\/[\w.*-]+/g) || [];
  const nomsDe = (c, f) => outilsDe(c ? lireJson(c, f) : null);
  const reglesDe = (t) => { try { return new Map(JSON.parse(t).choix.filter((x) => x && typeof x === 'object').map((x) => [String(x.id), JSON.stringify(x)])); } catch { return new Map(); } };
  for (const r of relus) {
    if (avantCriteres.includes(r) || !taille.get(r)) continue;
    const dire = (m) => erreurs.push(`${r.fiche} : ${m}`);
    const siens = commitsDe(r).filter((c) => possede(r, c)), touches = new Set(), regles = new Set(), bilan = new Map(), suite = !avantCriteres2.includes(r), outils = new Map(), methodes = new Set(), pages = new Set(), plusLances = new Set();
    let testAjoute = false;
    for (const c of siens) {
      const p = parents(c), fusion = p.length > 1, b = fusion && ok('merge-base', p[0], p[1]) ? git('merge-base', p[0], p[1]) : null;
      for (const f of (parCommit.find((x) => x.c === c)?.f || [])) {
        touches.add(f);
        if (/^public\/.+\.html?$/i.test(f) && blob(c, f) !== null && p.every((x) => blob(x, f) === null)) pages.add(f);
        if (EST_TEST.test(f)) {
          const n = (x) => { const t = x ? contenu(x, f) : null; return { ...compterTests(t || ''), fichier: t === null ? 0 : 1, lignes: suite && t && f.endsWith('.mjs') ? lignesUtiles(t) : 0 }; }, apres = n(c), avant1 = n(p[0]), avant2 = fusion ? n(p[1]) : null, socle = fusion ? n(b) : null;
          const ecart = (k) => apres[k] - (avant2 && socle ? avant1[k] + avant2[k] - socle[k] : avant1[k]);
          const t = bilan.get(f) || { tests: 0, sautes: 0, fichier: 0, lignes: 0, sansTest: false };
          bilan.set(f, { tests: t.tests + ecart('tests'), sautes: t.sautes + ecart('sautes'), fichier: t.fichier + ecart('fichier'), lignes: t.lignes + ecart('lignes'), sansTest: t.sansTest || !avant1.tests });
          if (!fusion && Number(git('diff-tree', '--root', '--no-commit-id', '--numstat', '-r', c, '--', f).split('\t')[0]) > 0) testAjoute = true;
        }
        if (suite && /(?:^|\/)package\.json$/.test(f)) {
          // ce que ce commit ajoute ou change lui-même, comparé à ses parents
          const connus = p.map((x) => nomsDe(x, f)), vus = outils.get(f) || { neufs: new Set(), changes: new Set() };
          for (const [n, v] of nomsDe(c, f)) if (!connus.some((m) => m.has(n))) vus.neufs.add(n); else if (!connus.some((m) => m.get(n) === v)) vus.changes.add(n);
          outils.set(f, vus);
          if (f === 'package.json') {
            const ici = lancesPar(c), socle = b ? lancesPar(b) : [], chez = p.map(lancesPar);
            // fusion : un fichier retiré par un seul des deux côtés est bien retiré, ce n'est pas elle qui l'enlève
            for (const x of chez.flat()) if (!ici.includes(x) && (chez.every((l) => l.includes(x)) || !socle.includes(x))) plusLances.add(x);
          }
        }
        if (f === JOURNAL) {
          const apres = reglesDe(contenu(c, f)), un = reglesDe(p[0] ? contenu(p[0], f) : null), deux = fusion ? reglesDe(contenu(p[1], f)) : un, socle = fusion ? reglesDe(b ? contenu(b, f) : null) : un;
          for (const id of new Set([...apres.keys(), ...un.keys(), ...deux.keys()])) {
            const [s, x, y] = [socle, un, deux].map((m) => m.get(id));
            const attendu = x === s ? y : (y === s || x === y) ? x : null;
            if (apres.get(id) === attendu) continue;
            regles.add(id);
            // méthode changée par ce commit-ci (et non par un autre lot de la même recette)
            // le texte compte même si la règle n'était pas « pro » ici : main a pu la valider entre-temps (le verdict en ligne est jugé plus bas)
            const change = (t) => {
              if (!t) return false;
              const a = JSON.parse(t), z = apres.get(id) ? JSON.parse(String(apres.get(id))) : null;
              return defautsMethode({ fiche: null, enLigne: [{ ...a, verdict: 'pro' }], lot: z ? [{ ...z, verdict: a.verdict === 'pro' ? z.verdict : 'pro' }] : [], touchees: [id] }).length > 0;
            };
            if (suite && (attendu === null ? [x, y] : [attendu]).some(change)) methodes.add(id);
          }
        }
      }
    }
    // règle ajoutée puis retirée dans le même lot : rien ne change en ligne (comparée à la version en ligne, pas à la base du lot :
    // une règle de main perdue ou remise à l'ancienne version par une fusion reste comptée)
    const debut = reglesDe(contenu(principale, JOURNAL)), fin = reglesDe(contenu('HEAD', JOURNAL));
    for (const id of [...regles]) if (debut.get(id) === fin.get(id)) regles.delete(id);
    let choix = null;
    const calcul = [...touches].some((f) => estCalculComptable(f, societes));
    if (calcul) { try { choix = JSON.parse(String(contenu('HEAD', JOURNAL))).choix; } catch { /* dit par defautsRegles */ } }
    for (const m of defautsRegles({ fiche: r.l, choix, lire: (f) => contenu('HEAD', f), calcul, touchees: [...regles] })) dire(m);
    if (suite) {
      for (const k of ['auteur', 'relecteur']) if (!ecrit(r.l[k])) dire(`« ${k} » à remplir`);
      if (touches.has(JOURNAL)) {
        const [enLigne, lot] = [principale, 'HEAD'].map((c) => (blob(c, JOURNAL) === null ? [] : lireJson(c, JOURNAL)?.choix));
        // journal du lot illisible : déjà refusé par defautsRegles
        if (journalSain(lot) && !Array.isArray(enLigne)) { if (!listeDe(r.l.changements_methode).some((x) => x?.id === 'journal' && rempli(x.raison) && rempli(x.effet))) dire(`${JOURNAL} illisible en ligne : règles changées pas contrôlables, le dire dans « changements_methode » avec id « journal »`); }
        else if (journalSain(lot)) for (const m of defautsMethode({ fiche: r.l, enLigne, lot, touchees: [...regles].filter((id) => methodes.has(id)) })) dire(m);
      }
      for (const f of pages) if (blob(principale, f) === null && blob('HEAD', f) !== null && !cite(r.l.maquettes, f)) dire(`${f} : écran ajouté, à écrire dans « maquettes » avec le nom du fichier : la maquette et l’accord donné, ou la raison de ne pas en avoir`);
      for (const [f, { neufs, changes }] of outils) {
        if (blob('HEAD', f) === null) continue;
        const lot = lireJson('HEAD', f);
        if (!lot || Array.isArray(lot)) { dire(`${f} illisible : bibliothèques ajoutées pas contrôlables`); continue; }
        const ici = outilsDe(lot), enLigne = nomsDe(principale, f);
        // déjà en ligne, retirée puis remise dans le lot : une demande changée ; ajoutée par ce lot : déjà vue dans « nouveaux »
        const demandes = [...new Set([...changes, ...neufs])].filter((n) => ici.has(n) && ici.get(n) !== enLigne.get(n) && (enLigne.has(n) || !neufs.has(n)));
        for (const m of defautsOutils({ fiche: r.l, fichier: f, lot, verrou: lireJson('HEAD', f.replace(/package\.json$/, 'package-lock.json')), nouveaux: [...neufs].filter((n) => ici.has(n) && !enLigne.has(n)), changes: demandes })) dire(m);
      }
      if (plusLances.size) {
        const ici = lancesPar('HEAD');
        for (const f of new Set(lancesPar(principale))) if (plusLances.has(f) && !ici.includes(f) && !cite(r.l.tests_retires, f)) dire(`${f} : plus lancé par « npm test » : raison à écrire dans « tests_retires », avec le nom du fichier`);
      }
    }
    if ([...touches].some((f) => EST_PROGRAMME.test(f)) && !testAjoute && !rempli(r.l.sans_test)) dire('programme changé sans aucun test ajouté ni changé : ajouter un test, ou écrire la raison dans « sans_test »');
    for (const [f, t] of bilan) {
      // fichier de contrôles qui n'avait aucun « test( » : ses lignes de code comptent, même s'il en a reçu un depuis
      const lignes = t.sansTest && t.lignes < 0;
      if (t.tests >= 0 && t.sautes <= 0 && t.fichier >= 0 && !lignes) continue;
      if (!cite(r.l.tests_retires, f)) dire(`${f} : ${t.fichier < 0 ? 'fichier de tests retiré' : t.tests < 0 ? `${-t.tests} test(s) retiré(s)` : t.sautes > 0 ? `${t.sautes} test(s) sauté(s) en plus` : `${-t.lignes} ligne(s) de contrôle en moins`} : raison à écrire dans « tests_retires », avec le nom du fichier (fichier renommé : le dire aussi)`);
    }
  }
  for (const [c, couvrants] of lotsDe) if (parents(c).length > 2 && couvrants.length && couvrants.every((r) => !avantCriteres2.includes(r))) erreurs.push(`commit ${c.slice(0, 8)} : fusion à plus de 2 parents, refusée même relue (la refaire en fusions de 2)`);
  // un commit peut être couvert par deux fiches (lots poussés ensemble) : une seule fiche en règle suffit
  for (const [c, couvrants] of lotsDe) {
    const presents = couvrants.filter((r) => blob('HEAD', chemin(r)) !== null);
    if (couvrants.some((r) => anciens.includes(r)) || !presents.length || presents.some((r) => lanceAvant(c, r))) continue;
    erreurs.push(`commit ${c.slice(0, 8)} (${git('log', '-1', '--format=%s', c).slice(0, 70)}) : ${chemin(presents[0])} doit être commitée avant le premier code du lot, puis ne plus changer (demande nouvelle = nouveau lot)`);
  }
  return { erreurs, lots, exemptes: anciens.map((r) => r.fiche), sansCriteres: avantCriteres.map((r) => r.fiche), sansEssais: avantEssais.map((r) => r.fiche), commitsCode: code.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // contrôle d'une fiche de lancement avant le premier code : node scripts/controle-lot.mjs --fiche docs/lancements/LOT-<n>.json
  const i = process.argv.indexOf('--fiche');
  if (i > 0) {
    let l = null;
    try { l = JSON.parse(readFileSync(process.argv[i + 1], 'utf8')); } catch { /* absente ou illisible : dit par defautsLancement */ }
    const d = defautsLancement(l, '');
    console.log(d.length ? d.join('\n') : 'Fiche de lancement complète : la commiter seule, puis coder.');
    process.exit(d.length ? 1 : 0);
  }
  const t0 = Date.now();
  const r = controlerLot({ montantsSeuls: process.argv.includes('--montants') });
  for (const e of r.erreurs) console.log(`::error::Liste pro : ${e}`);
  for (const f of r.exemptes) console.log(`${f} : commencé avant la fiche de lancement (consigne 24), pas exigée.`);
  for (const f of r.sansEssais) console.log(`${f} : commencé avant la règle des essais avant la relecture, pas exigés.`);
  if (r.commitsCode && r.lots.length) {
    for (const f of r.sansCriteres) console.log(`${f} : commencé avant les critères des trois rôles, pas contrôlé dessus.`);
    const brut = existsSync(CRITERES) ? readFileSync(CRITERES, 'utf8') : null;
    if (r.lots.length > r.sansCriteres.length) for (const g of groupesCriteres(brut)) console.log(g);
  }
  console.log(`Contrôle des lots : ${r.commitsCode} commit(s) de code, ${r.lots.length} fiche(s), ${r.erreurs.length} erreur(s), ${Date.now() - t0} ms.`);
  process.exit(r.erreurs.length ? 1 : 0);
}

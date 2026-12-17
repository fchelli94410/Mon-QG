// Robot « pointage bancaire » (GitHub Actions, chaque mois) : télécharge les relevés des comptes des biens,
// extrait le texte (pdftotext -layout), pointe chaque débit contre les justificatifs OneDrive, dépose le résultat.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { lireColonnes, lireBunq, lireN26, lireTradeRepublic, ecartSyntheseTR, pointer, dedoublonner } from './pointage.mjs';
import { jugerReleve, soldesReleve, controleSoldes } from './releves_lecture.mjs';
import { estOperationsEnLigne, lireOperationsEnLigne, jugerEnLigne, dedoublonnerEnLigne } from './releves_en_ligne.mjs'; // D385
import { ventiler, ajouterPaypal, noteDeFrais, ecarts } from './depenses.mjs';
import { POINTAGE, LMNP } from '../api/_config.js';
import { statutJuge, comptesAttendus } from '../api/_banque_juge.js';
import { reclasserParSociete } from '../api/_marchands.js'; import { relierVirementsInternes, libelleInterne } from './virements_internes.mjs'; // D473 // 08/12 : perso par défaut, facture rangée chez une société

const QG = 'https://mon-qg.vercel.app/api/home';
const an = Number(process.env.AN) || new Date().getFullYear();
const r0 = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
const jwt = (await r0.json()).value;
const H = { Authorization: 'Bearer ' + jwt };

const rs = await fetch(`${QG}?op=lmnp-pointage-sources&an=${an}`, { headers: H });
if (!rs.ok) throw new Error('Mon QG (sources) ' + rs.status + ' ' + await rs.text());
// V5 fin (07/12) : échéanciers et contrats LMNP lus par le serveur (échéances au centime, api/_rapprochement.js › lireEcheancier) ;
// absent (serveur ancien) = aucun : les mensualités restent des questions
const { releves, justifs, decisions, justifsSocietes = { FCI: [], Chelsy: [] }, paypal = { lignes: [], erreur: 'serveur ancien' }, echeanciers: echeanciersLus, papiersPret, montantsLus = {}, montantsErreur, ticketsLus = {}, ticketsErreur } = await rs.json(); // D101 : montants lus dans les fiches des papiers
if (montantsErreur) console.warn(`montants des fiches non lus (${montantsErreur}) : les papiers sans montant dans leur nom restent des questions`); // relecture D101 (F9)
if (ticketsErreur) console.warn(`tickets des PDF groupés non lus (${ticketsErreur}) : leurs paiements restent des questions`); // D174
console.log(`${Object.keys(ticketsLus).length} PDF de tickets groupés lus`);
const echeanciers = echeanciersLus || {}; // relecture du 07/12 : null = aucun échéancier lu
console.log(`${releves.length} relevés, ${justifs.length} justificatifs, ${Object.keys(decisions).length} décisions`);

fs.mkdirSync('rel', { recursive: true });
let ops = [];
// V3 (relecture du 06/12) : chaque relevé lu ou non est dit au serveur (couverture compte par compte ; un relevé non téléchargé ou
// illisible n'est plus sauté en silence : « contrôle impossible » à l'écran, avec son nom)
const relevesLus = [], relevesNonLus = [], autresDocuments = []; // D312 : documents de banque qui ne sont pas des relevés
// 2e relecture (F2) : sous-comptes bunq = comptes attendus (config/lmnp.json › comptesPointes), « bunq principal » compris
const SOUS_BUNQ = comptesAttendus(LMNP.comptesPointes, POINTAGE.biensCompte).map((c) => c.compte).filter((c) => c.startsWith('bunq '));
for (const rel of releves) {
  const pdf = `rel/${rel.nom}`;
  const r = await fetch(rel.url);
  if (!r.ok) { console.log('ÉCHEC téléchargement', rel.nom, r.status); relevesNonLus.push({ compte: rel.compte, nom: rel.nom, raison: `téléchargement refusé (${r.status})` }); continue; }
  fs.writeFileSync(pdf, Buffer.from(await r.arrayBuffer()));
  let texte = '';
  try { texte = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 50e6 }); } catch (e) { console.log('ÉCHEC lecture', rel.nom); relevesNonLus.push({ compte: rel.compte, nom: rel.nom, raison: 'PDF illisible' }); continue; }
  if (process.env.DUMP && rel.compte === process.env.DUMP) { console.log('=== ' + rel.nom); console.log(texte.split('\n').slice(0, 90).join('\n')); }
  const m = /^(20\d\d)-(\d\d)/.exec(rel.nom) || [];
  const enLigne = !!estOperationsEnLigne(rel.nom); // D385 : page des opérations lue en ligne par le robot du PC
  const lues = enLigne ? lireOperationsEnLigne(texte) : rel.bunq ? lireBunq(texte) : rel.compte === 'N26' ? lireN26(texte) : rel.compte === 'Trade Republic' ? lireTradeRepublic(texte) : lireColonnes(texte, { an: Number(m[1]) || an, moisFin: Number(m[2]) || 12 });
  // V3 (5e relecture) : décision pure (robots/releves_lecture.mjs) : sous-compte bunq par l'en-tête ou l'IBAN, période écrite en haut
  // du texte, 0 opération lu seulement si soldes égaux ou « aucune opération » ; sinon « non lu », mois manquant
  const j = enLigne ? jugerEnLigne({ rel, lues }) : jugerReleve({ rel, texte, lues, sousComptes: SOUS_BUNQ, ibans: POINTAGE.bunqIbans || {}, nonReleve: POINTAGE.documentsNonReleves || null });
  if (j.autre) { console.log(`AUTRE DOCUMENT | ${j.autre.compte} | ${rel.nom} | ${j.autre.raison}`); autresDocuments.push(j.autre); continue; }
  console.log(`${j.lu ? j.lu.compte : j.nonLu.compte} | ${rel.nom} | ${lues.length} opérations${j.nonLu ? ' | NON LU' : ''}`);
  if (j.nonLu) { relevesNonLus.push(j.nonLu); continue; }
  ops.push(...lues.map((o) => ({ ...o, compte: j.lu.compte, releve: rel.nom, releveId: rel.url || rel.nom, releveDu: j.lu.du, releveAu: j.lu.au, ...(enLigne ? { enLigne: true } : {}) }))); // D361 : releveId = ce fichier-là (même nom dans 2 dossiers = 2 relevés) // D346 : relevé d'origine, pour dedoublonner
  relevesLus.push({ ...j.lu, soldes: j.lu.couvre || enLigne ? null : controleSoldes(soldesReleve(texte, SOUS_BUNQ.filter((c) => c !== j.lu.compte)), lues) }); // D229 : soldes au centime (null = non lus)
  // 14/12 : Trade Republic : total lu ≠ synthèse du relevé = opérations sautées : dit à l'écran (« contrôle impossible »), jamais deviné
  if (rel.compte === 'Trade Republic') { const ec = ecartSyntheseTR(texte, lues); if (ec) relevesNonLus.push({ compte: j.lu.compte, nom: rel.nom, raison: ec }); }
  // 07/12 (M1) : relevé partiel (période du nom non prouvée par ses opérations) : ses opérations sont pointées, mais il ne couvre
  // aucun mois et sa raison est dite à l'écran (« contrôle impossible »)
  if (j.lu.couvre) relevesNonLus.push({ compte: j.lu.compte, nom: rel.nom, raison: j.lu.couvre }); // 2e relecture (F1) : chaque « aucun mois » dit avec sa raison
}
for (const x of relevesNonLus) console.log(`RELEVÉ NON LU | ${x.compte} | ${x.nom} | ${x.raison}`);
// un même débit peut figurer sur deux relevés (bunq cumulés) : une seule fois
// D346 : même mouvement sur deux relevés au libellé coupé autrement = une fois (dedoublonner)
const doublonsLus = /** @type {any[]} */ ([]); // D426 : mouvements lus deux fois, écartés avec leur raison, déposés (jamais en silence)
const tousOps = dedoublonnerEnLigne(ops, dedoublonner, doublonsLus); // D385 : relevés d'abord, puis opérations en ligne pas encore lues // janvier N+1 compris
ops = tousOps.filter((o) => o.date.startsWith(String(an)));
const lignes = pointer(ops, justifs, decisions, { echeanciers, montantsLus, ticketsLus });
// D473 (A17) : chaque « virement entre tes comptes » cherche son arrivée sur un autre compte lu (journal public : nombres seulement, D104)
const vi = relierVirementsInternes(lignes, tousOps, libelleInterne(POINTAGE.sansFacture, ((LMNP.cashflow || {}).banqueAttendue || {}).entreComptes || null));
console.log(`Virements entre tes comptes : ${vi.relies} arrivée(s) lue(s), ${vi.sansArrivee.length} sans arrivée lue`);
const compte = {};
for (const l of lignes) compte[statutJuge(l)] = (compte[statutJuge(l)] || 0) + 1; // V3 : « justifié » sans papier compté à justifier
console.log(JSON.stringify(compte));
for (const l of lignes.filter((x) => statutJuge(x) === 'à justifier')) console.log(`À JUSTIFIER | ${l.compte} | ${l.date} | ${l.montant.toFixed(2)} | ${l.libelle.slice(0, 70)}`);

// 26/11 : dépenses de FCI et de Chelsy (comptes des sociétés + dépenses pro payées en perso) et note de frais du mois
// 06/12 : dépenses PayPal décidées FCI (ou course Bolt/Uber par défaut) ajoutées à la note de frais, une seule fois
// fin d'année : débits FCI de janvier N+1 (relevé de janvier suivant, défaut Bolt/Uber compris) : une dépense PayPal de fin
// décembre réglée en janvier n'est pas ajoutée en décembre si son débit y est déjà FCI
const socs = { FCI: { comptes: /^FCI/, justifs: justifsSocietes.FCI || [] }, Chelsy: { comptes: /^Chelsy/, justifs: justifsSocietes.Chelsy || [] } };
const janvier = tousOps.filter((o) => o.date.startsWith(`${an + 1}-01`));
// relecture du 07/12 : ce 2e pointer() a son PROPRE registre des échéances prises (registrePieces dans pointer) ; il ne sert qu’à
// ventiler les débits FCI et Chelsy de janvier N+1, jamais à justifier une ligne LMNP de l’année : pas de double emploi
const suivants = ventiler(janvier, pointer(janvier, justifs, decisions, { echeanciers, montantsLus, ticketsLus }), socs, decisions).filter((l) => l.societe === 'FCI' || l.societe === 'Chelsy');
const depLignes = ajouterPaypal(ventiler(ops, lignes, socs, decisions), (paypal.lignes || []).filter((l) => String(l.date).startsWith(String(an))), justifsSocietes, { suivants });
// 08/12 : dépense perso par défaut dont la facture est rangée chez FCI ou Chelsy : plus perso (statuts recomptés)
if (reclasserParSociete(lignes, depLignes)) { for (const k of Object.keys(compte)) delete compte[k]; for (const l of lignes) compte[statutJuge(l)] = (compte[statutJuge(l)] || 0) + 1; }
if (paypal.erreur) console.log('PayPal :', paypal.erreur);
const mois = [...new Set([...ops, ...depLignes].map((o) => o.date.slice(0, 7)))].sort();
const ndf = ['FCI', 'Chelsy'].flatMap((s) => mois.map((m) => noteDeFrais(depLignes, s, m))).filter((n) => n.etat !== 'rien');
const depenses = { lignes: depLignes, ndf, ecarts: ecarts(depLignes) };
console.log(`Sociétés : ${depLignes.length} dépenses, ${depenses.ecarts.length} écarts, ${ndf.length} notes de frais`);
for (const n of ndf) console.log(`${n.numero} | ${n.etat} | ${n.items.length} lignes | ${n.total} €`);
if (!process.env.DEPOSER && process.env.DUMP) process.exit(0);
// 06/12 (COL12) : les entrées d'argent des comptes LMNP aussi (jugées à la lecture avec le registre : api/_lmnp_entrees.js),
// et les relevés de versement des plateformes rangés dans LMNP (pour rapprocher les versements Airbnb, Booking, Abritel)
const entrees = ops.filter((o) => o.sens === 'credit' && !POINTAGE.entrees.societes.test(o.compte)).map(({ compte: c, date, libelle, montant, sens }) => ({ compte: c, date, libelle, montant, sens }));
const versements = justifs.filter((j) => POINTAGE.entrees.plateformes.some(([, re]) => re.test(j)));
console.log(`${entrees.length} entrées d'argent, ${versements.length} papiers de plateformes`);
const rd = await fetch(`${QG}?op=lmnp-pointage-depot&an=${an}`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ compte, lignes, depenses, entrees, versements, releves: relevesLus, relevesNonLus, autresDocuments, doublons: doublonsLus.filter((o) => String(o.date).startsWith(String(an))), ...(Array.isArray(papiersPret) ? { papiersPret } : {}) }) }); // D78 : papiers de prêt lus par le serveur
const d = await rd.json().catch(() => ({}));
if (!rd.ok || d.erreur) throw new Error('Mon QG (dépôt) ' + rd.status + ' ' + (d.erreur || d.message || ''));
console.log('Résultat déposé dans OneDrive.');

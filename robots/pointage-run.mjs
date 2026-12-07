// Robot « pointage bancaire » (GitHub Actions, chaque mois) : télécharge les relevés des comptes des biens,
// extrait le texte (pdftotext -layout), pointe chaque débit contre les justificatifs OneDrive, dépose le résultat.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { lireColonnes, lireBunq, lireN26, lireTradeRepublic, pointer, periodeDuReleve } from './pointage.mjs';
import { ventiler, ajouterPaypal, noteDeFrais, ecarts } from './depenses.mjs';
import { POINTAGE } from '../api/_config.js';
import { statutJuge } from '../api/_banque_juge.js';

const QG = 'https://mon-qg.vercel.app/api/home';
const an = Number(process.env.AN) || new Date().getFullYear();
const r0 = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
const jwt = (await r0.json()).value;
const H = { Authorization: 'Bearer ' + jwt };

const rs = await fetch(`${QG}?op=lmnp-pointage-sources&an=${an}`, { headers: H });
if (!rs.ok) throw new Error('Mon QG (sources) ' + rs.status + ' ' + await rs.text());
const { releves, justifs, decisions, justifsSocietes = { FCI: [], Chelsy: [] }, paypal = { lignes: [], erreur: 'serveur ancien' } } = await rs.json();
console.log(`${releves.length} relevés, ${justifs.length} justificatifs, ${Object.keys(decisions).length} décisions`);

fs.mkdirSync('rel', { recursive: true });
let ops = [];
// V3 (relecture du 06/12) : chaque relevé lu ou non est dit au serveur (couverture compte par compte ; un relevé non téléchargé ou
// illisible n'est plus sauté en silence : « contrôle impossible » à l'écran, avec son nom)
const relevesLus = [], relevesNonLus = [];
for (const rel of releves) {
  const pdf = `rel/${rel.nom}`;
  const r = await fetch(rel.url);
  if (!r.ok) { console.log('ÉCHEC téléchargement', rel.nom, r.status); relevesNonLus.push({ compte: rel.compte, nom: rel.nom, raison: `téléchargement refusé (${r.status})` }); continue; }
  fs.writeFileSync(pdf, Buffer.from(await r.arrayBuffer()));
  let texte = '';
  try { texte = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 50e6 }); } catch (e) { console.log('ÉCHEC lecture', rel.nom); relevesNonLus.push({ compte: rel.compte, nom: rel.nom, raison: 'PDF illisible' }); continue; }
  if (process.env.DUMP && rel.compte === process.env.DUMP) { console.log('=== ' + rel.nom); console.log(texte.split('\n').slice(0, 90).join('\n')); }
  const m = /^(20\d\d)-(\d\d)/.exec(rel.nom) || [];
  // V3 : fichier « bunq » sans sous-compte dans le nom : rangé par son contenu, sinon dit « à renommer » (les autres sous-comptes restent justes)
  if (rel.bunq && rel.compte === 'bunq') {
    const sous = (POINTAGE.biensCompte || []).map(([re]) => (/^\^(bunq [A-Za-z]+)/.exec(String(re.source || re)) || [])[1]).filter(Boolean);
    const trouve = sous.filter((c) => new RegExp(c.slice(5), 'i').test(texte.slice(0, 5000)));
    if (trouve.length === 1) rel.compte = trouve[0];
    else { relevesNonLus.push({ compte: 'bunq', nom: rel.nom, raison: 'fichier bunq sans sous-compte : à renommer « … bunq Arles … » (ou Courbevoie, LeHavre, Montevrain)' }); continue; }
  }
  const periode = periodeDuReleve(rel.nom, texte);
  const lues = rel.bunq ? lireBunq(texte) : rel.compte === 'N26' ? lireN26(texte) : rel.compte === 'Trade Republic' ? lireTradeRepublic(texte) : lireColonnes(texte, { an: Number(m[1]) || an, moisFin: Number(m[2]) || 12 });
  console.log(`${rel.compte} | ${rel.nom} | ${lues.length} opérations`);
  // V3 : texte vide (PDF scanné) ou sans période ni mois = illisible ; lisible avec une période ou un solde mais sans opération :
  // « lu, 0 opération », son mois est couvert
  if (!lues.length && (!texte.trim() || !(periode || (m[1] && /solde/i.test(texte))))) { relevesNonLus.push({ compte: rel.compte, nom: rel.nom, raison: texte.trim() ? 'aucune opération ni période lue (format inconnu ?)' : 'PDF illisible (scanné, texte vide)' }); continue; }
  ops.push(...lues.map((o) => ({ ...o, compte: rel.compte })));
  // couverture : la période écrite dans le relevé (ou l'export cumulé), sinon le mois du nom ; jamais les dates des lignes
  if (periode || m[1]) relevesLus.push({ compte: rel.compte, nom: rel.nom, ...(periode || { mois: `${m[1]}-${m[2]}` }), operations: lues.length });
  else relevesNonLus.push({ compte: rel.compte, nom: rel.nom, raison: `période introuvable (ni dans le texte ni dans le nom), ${lues.length} opérations lues` });
}
for (const x of relevesNonLus) console.log(`RELEVÉ NON LU | ${x.compte} | ${x.nom} | ${x.raison}`);
// un même débit peut figurer sur deux relevés (bunq cumulés) : une seule fois
const vus = new Set();
const vusTous = new Set(), tousOps = ops.filter((o) => !vusTous.has(`${o.compte}|${o.date}|${o.montant}|${o.libelle}`) && vusTous.add(`${o.compte}|${o.date}|${o.montant}|${o.libelle}`)); // janvier N+1 compris
ops = ops.filter((o) => o.date.startsWith(String(an)) && !vus.has(`${o.compte}|${o.date}|${o.montant}|${o.libelle}`) && vus.add(`${o.compte}|${o.date}|${o.montant}|${o.libelle}`));
const lignes = pointer(ops, justifs, decisions);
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
const suivants = ventiler(janvier, pointer(janvier, justifs, decisions), socs, decisions).filter((l) => l.societe === 'FCI' || l.societe === 'Chelsy');
const depLignes = ajouterPaypal(ventiler(ops, lignes, socs, decisions), (paypal.lignes || []).filter((l) => String(l.date).startsWith(String(an))), justifsSocietes, { suivants });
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
const rd = await fetch(`${QG}?op=lmnp-pointage-depot&an=${an}`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ compte, lignes, depenses, entrees, versements, releves: relevesLus, relevesNonLus }) });
const d = await rd.json().catch(() => ({}));
if (!rd.ok || d.erreur) throw new Error('Mon QG (dépôt) ' + rd.status + ' ' + (d.erreur || d.message || ''));
console.log('Résultat déposé dans OneDrive.');

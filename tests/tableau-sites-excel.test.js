// Excel des sites (scripts/tableau-sites-excel.py, COL14, 07/12/2026) : la Description de Franck (valeur et style) est gardée à
// l'identique, jamais reprise de config ; Description orpheline ou fichier non lu = rien n'est écrit ; mêmes cases sûres et même
// compteur que l'écran ; colonne Payeur masquée ; les preuves douteuses (aVerifier, transfert, publicité) ne sont jamais vertes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jeuEmploye } from '../api/_prive.js';
import { configLue } from './aide-reglages-prives.js'; // identifiants posés depuis le jeu privé (lot 72g)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, statSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tableauSites, listeDeDepart, compteurCases, CASES_COMPTEES } from '../api/_sites.js';

const SCRIPT = new URL('../scripts/tableau-sites-excel.py', import.meta.url).pathname;
const OK = spawnSync('python3', ['-c', 'import openpyxl']).status === 0;
const lancer = (...a) => spawnSync('python3', [SCRIPT, ...a], { encoding: 'utf8' });
const py = (code, f) => { const r = spawnSync('python3', ['-c', code, f], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const LIRE = `import sys, json
from openpyxl import load_workbook
s = load_workbook(sys.argv[1])['Sites']; t = [c.value for c in s[3]]; i = t.index('Description')
lignes = {str(l[0].value): l for l in s.iter_rows(min_row=4)}
vert = lambda c: bool(c.fill.fgColor.rgb and str(c.fill.fgColor.rgb).endswith('E2F0D9'))
print(json.dumps({'tete': t, 'a2': s['A2'].value,
  'd': {n: l[i].value for n, l in lignes.items()},
  'style5': {'gras': lignes['5'][i].font.b, 'couleur': str(lignes['5'][i].font.color.rgb if lignes['5'][i].font.color else ''), 'fond': str(lignes['5'][i].fill.fgColor.rgb)},
  'vert': [c.coordinate for l in s.iter_rows(min_row=4) for c in l if vert(c)],
  'verts': {n: [t[c.column - 1] for c in l if vert(c)] for n, l in lignes.items()},
  'cel': {n: {t[k]: l[k].value for k in range(len(t))} for n, l in lignes.items()}}, ensure_ascii=False))`;
const lire = (f) => JSON.parse(py(LIRE, f));
const ecrire = (f, code) => py(`import sys
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill
w = load_workbook(sys.argv[1]); s = w['Sites']; t = [c.value for c in s[3]]
def ligne(n): return next(l for l in s.iter_rows(min_row=4) if l[0].value == n)
${code}
w.save(sys.argv[1])`, f);
// F-7 : dossiers temporaires supprimés à la fin
const DOSSIERS = [];
const dossier = () => { const d = mkdtempSync(join(tmpdir(), 'sites-xlsx-')); DOSSIERS.push(d); return d; };
test.after(() => { for (const d of DOSSIERS) rmSync(d, { recursive: true, force: true }); });

test('Excel : aucun fichier actuel lu = rien écrit (sauf --premier) ; fichier illisible = rien écrit', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  const r = lancer(f);
  assert.notEqual(r.status, 0); assert.match(r.stdout, /Aucun fichier actuel lu/); assert.equal(existsSync(f), false);
  assert.notEqual(lancer(join(d, 'autre.xlsx'), '--existant', join(d, 'absent.xlsx')).status, 0);
  assert.equal(lancer(f, '--premier').status, 0); assert.ok(existsSync(f));
  const casse = join(d, 'casse.xlsx'); writeFileSync(casse, 'pas un classeur');
  assert.notEqual(lancer(casse).status, 0);
  assert.equal(readFileSync(casse, 'utf8'), 'pas un classeur');
});

test('Excel : la Description (valeur ET style) est gardée à l’identique ; ancien titre lu ; jamais reprise de config ni verte', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  // M-F : --premier = Description de la liste de départ, recopiée telle quelle ; ensuite seul le fichier de Franck compte
  const dep = configLue('sites-depart.json').sites;
  const r0 = lire(f);
  for (const x of dep) assert.equal(r0.d[String(x.n)], x.description || null, `n° ${x.n}`);
  ecrire(f, `ligne(6)[t.index('Description')].value = None`);
  ecrire(f, `c = ligne(5)[t.index('Description')]; c.value = 'Ma note  « é » \\nligne 2'
c.font = Font(bold=True, color='FFC00000'); c.fill = PatternFill('solid', fgColor='FFFFFF00')`);
  assert.equal(lancer(f).status, 0);
  let r = lire(f);
  assert.equal(r.d['5'], 'Ma note  « é » \nligne 2');
  assert.deepEqual(r.style5, { gras: true, couleur: 'FFC00000', fond: 'FFFFFF00' }, 'style de Franck gardé');
  assert.equal(r.d['6'], null, 'case vidée par Franck : aucune Description reprise de config');
  assert.ok(r.tete.includes('Description') && !r.tete.includes('Description (Franck)') && r.tete.includes('Mail qui reçoit'));
  const col = String.fromCharCode(64 + r.tete.indexOf('Description') + 1);
  assert.ok(!r.vert.some((c) => c.replace(/\d+$/, '') === col), 'Description jamais verte');
  // M2 : ancien titre « Description (Franck) » lu ; réécrit sous « Description »
  ecrire(f, `s.cell(row=3, column=t.index('Description') + 1).value = 'Description (Franck)'
ligne(6)[t.index('Description')].value = 'note sous l’ancien titre'`);
  assert.equal(lancer(f).status, 0);
  r = lire(f);
  assert.equal(r.d['6'], 'note sous l’ancien titre');
  assert.equal(r.d['5'], 'Ma note  « é » \nligne 2');
});

test('Excel : une Description sans ligne correspondante = erreur, rien écrit (M1)', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  for (const [nom, code] of [
    ['N° absent de la liste', `s.append([999] + [None] * (len(t) - 2) + ['note du site 999'])`],
    ['ligne ajoutée sans N°', `s.append([None] * (len(t) - 1) + ['note perdue'])`],
    ['ligne 49 retirée de la liste', `s.append([49] + [None] * (len(t) - 2) + ['ancienne note'])`]]) {
    const d = dossier(), f = join(d, 'tableau.xlsx');
    assert.equal(lancer(f, '--premier').status, 0);
    ecrire(f, code);
    const avant = statSync(f).mtimeMs, taille = statSync(f).size;
    const res = lancer(f);
    assert.notEqual(res.status, 0, nom); assert.match(res.stdout, /Descriptions sans ligne correspondante/, nom);
    assert.equal(statSync(f).mtimeMs, avant, nom); assert.equal(statSync(f).size, taille, nom);
  }
});

test('Excel : mêmes cases sûres et même compteur que l’écran ; Payeur masqué ; preuves douteuses jamais vertes', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  const r = lire(f);
  const [, sures, total] = r.a2.match(/^vert = information vérifiée avec sa source — (\d+) cases sûres sur (\d+)/).map(Number);
  assert.equal(sures, r.vert.length, 'compteur = cases vertes');
  const ecran = compteurCases(tableauSites(listeDeDepart().liste, {}, '2026-12-07'));
  assert.deepEqual({ sures, total }, ecran, 'même X et même Y qu’à l’écran');
  assert.equal(total, Object.keys(r.cel).length * CASES_COMPTEES.length);
  // M4 : aucune suite de 12 chiffres dans la colonne Payeur
  const PAYEUR = 'Payeur (compte, carte, PayPal, IBAN)';
  // 4e relecture : le payeur est celui de l'écran (fiche, masquée) ; l'ancien IBAN de la table codée en dur n'est plus affiché
  assert.doesNotMatch(r.cel['7'][PAYEUR], /2763|FR76/);
  for (const [n, c] of Object.entries(r.cel)) assert.doesNotMatch(String(c[PAYEUR] || ''), /\d(?:[ .*-]?\d){11}/, `n° ${n}`);
  // G3 : adresses « à vérifier » (n° 17, 50) blanches ; G2 : mails douteux (n° 11, 27, 30, 40) blancs, avec leur raison
  for (const n of ['17', '50']) assert.ok(!r.verts[n].includes('Adresse de connexion'), `n° ${n}`);
  for (const [n, raison] of [['11', /publicité/], ['27', /transfert/], ['30', /Tribunal Digital/], ['40', /WDRP/]]) {
    assert.ok(!r.verts[n].includes('Mail qui reçoit'), `n° ${n}`); assert.match(r.cel[n]['Mail qui reçoit'], raison, `n° ${n}`);
  }
  // chaque case verte est une case comptée par l'écran, jamais la Description ni l'arrivée des factures
  const comptees = ['Site', 'Adresse de connexion', 'Identifiant', 'Mode de connexion', 'Module', PAYEUR, 'Mail qui reçoit'];
  for (const [n, v] of Object.entries(r.verts)) for (const titre of v) assert.ok(comptees.includes(titre), `n° ${n} : ${titre}`);
});

test('Excel (3e relecture, M3, M5) : chaque case verte est celle de l’écran, site par site ; payeurs masqués par la règle de l’écran', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  const r = lire(f);
  const dep = configLue('sites-depart.json').sites;
  const lignes = tableauSites(listeDeDepart().liste, {}, '2026-12-07');
  const TITRE = { site: 'Site', connexion: 'Adresse de connexion', identifiant: 'Identifiant', mode: 'Mode de connexion', module: 'Module', paiement: 'Payeur (compte, carte, PayPal, IBAN)', mail: 'Mail qui reçoit' };
  for (const x of dep) {
    const l = lignes.find((y) => y.site === x.fiche.site.normalize('NFC').trim());
    assert.ok(l, `n° ${x.n}`);
    const attendu = CASES_COMPTEES.filter((k) => l.surete[k].sure && (k === 'mail' ? true : String(r.cel[String(x.n)][TITRE[k]] ?? '') === String(l[k]))).map((k) => TITRE[k]).sort();
    assert.deepEqual([...r.verts[String(x.n)]].sort(), attendu, `n° ${x.n} : mêmes cases vertes qu’à l’écran`);
  }
  // le module de l'écran masque les payeurs (aucune copie Python de la règle)
  const p = spawnSync('node', [new URL('../scripts/preuves-sites.mjs', import.meta.url).pathname], { input: JSON.stringify({ payeurs: { 1: 'NL12BUNQ2061234567', 2: 'IBAN FR7630006000011234567890189', 3: 'FR76 3000 ….. 7890 189' } }), encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  assert.deepEqual(JSON.parse(p.stdout).payeurs, { 1: 'NL•• •••• 4567', 2: 'IBAN FR•• •••• 0189', 3: '…0189' });
  const src = readFileSync(SCRIPT, 'utf8');
  assert.doesNotMatch(src, /def (enregistrement_ok|mail_ok|masquer|source_ok)\b/, 'plus de copie des règles en Python');
});

test('Excel (3e relecture, M7) : N° en double, colonne ou onglet inconnu = rien écrit ; commentaire, lien et hauteur de ligne gardés', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  for (const [nom, code, motif] of [
    ['N° en double', `s.append([5] + [None] * (len(t) - 1))`, /N° en double : 5/],
    ['colonne inconnue', `s.cell(row=3, column=len(t) + 1).value = 'Ma colonne'`, /colonne inconnue : Ma colonne/],
    ['onglet inconnu', `w.create_sheet('Notes perso')`, /onglet inconnu : Notes perso/]]) {
    const d = dossier(), f = join(d, 'tableau.xlsx');
    assert.equal(lancer(f, '--premier').status, 0);
    ecrire(f, code);
    const avant = statSync(f).mtimeMs, taille = statSync(f).size;
    const res = lancer(f);
    assert.notEqual(res.status, 0, nom); assert.match(res.stdout, motif, nom); assert.match(res.stdout, /rien n’est écrit/, nom);
    assert.equal(statSync(f).mtimeMs, avant, nom); assert.equal(statSync(f).size, taille, nom);
  }
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  ecrire(f, `from openpyxl.comments import Comment
c = ligne(8)[t.index('Description')]; c.value = 'voir le contrat'; c.comment = Comment('note cachée de Franck', 'Franck'); c.hyperlink = 'https://exemple.invalid/contrat'
s.row_dimensions[ligne(8)[0].row].height = 63`);
  assert.equal(lancer(f).status, 0);
  const r = JSON.parse(py(`import sys, json
from openpyxl import load_workbook
s = load_workbook(sys.argv[1])['Sites']; t = [c.value for c in s[3]]; i = t.index('Description')
l = next(l for l in s.iter_rows(min_row=4) if l[0].value == 8)
print(json.dumps({'v': l[i].value, 'com': l[i].comment.text if l[i].comment else None, 'lien': l[i].hyperlink.target if l[i].hyperlink else None, 'h': s.row_dimensions[l[0].row].height}))`, f));
  assert.deepEqual(r, { v: 'voir le contrat', com: 'note cachée de Franck', lien: 'https://exemple.invalid/contrat', h: 63 });
});

test('Excel (4e relecture, M-A, M-B, F-6) : les 6 champs et le mail sont ceux de l’écran (payeur masqué compris)', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  const r = lire(f);
  const dep = configLue('sites-depart.json').sites;
  const lignes = tableauSites(listeDeDepart().liste, {}, '2026-12-07');
  const TITRE = { site: 'Site', connexion: 'Adresse de connexion', identifiant: 'Identifiant', mode: 'Mode de connexion', module: 'Module', paiement: 'Payeur (compte, carte, PayPal, IBAN)' };
  for (const x of dep) {
    const l = lignes.find((y) => y.site === x.fiche.site.normalize('NFC').trim()), c = r.cel[String(x.n)];
    for (const [k, t] of Object.entries(TITRE)) assert.equal(String(c[t] ?? ''), String(l[k] || (k === 'paiement' ? 'À relever' : '')), `n° ${x.n} ${t}`); // payeur vide = « À relever » (5e relecture)
    assert.equal(c['Mail qui reçoit'], l.mail ? l.mail.valeur + (l.mail.boite.lue ? '' : ' (boîte non lue par l’outil)') : l.mailVide, `n° ${x.n} mail`);
  }
  // M-B : « boite » est un booléen (lue ou non), jamais l'objet de boiteLue
  const p = spawnSync('node', [new URL('../scripts/preuves-sites.mjs', import.meta.url).pathname], { input: '{}', encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  const sites = JSON.parse(p.stdout).sites;
  for (const [n, s] of Object.entries(sites)) assert.equal(typeof s.boite, 'boolean', `n° ${n}`);
  assert.equal(Object.values(sites).some((s) => s.mail && s.boite === true), jeuEmploye('sites-depart.json') === 'vrai', 'vraie boîte lue par l’outil ; adresses de l’exemple inventé : aucune n’est lue');
});

test('Excel (4e relecture, M-H) : case hors colonnes, commentaire hors Mon QG, ligne sans N°, onglet Documents modifié = rien écrit', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  for (const [nom, code, motif] of [
    ['case hors colonnes', `s.cell(row=10, column=len(t) + 2).value = 'note à droite'`, /case remplie hors des colonnes connues/],
    ['case au-dessus du titre', `s['D1'].value = 'note en haut'`, /case remplie hors des colonnes connues/],
    ['commentaire de Franck sur une case', `from openpyxl.comments import Comment
ligne(9)[t.index('Identifiant')].comment = Comment('à changer', 'Franck')`, /commentaire hors des cases de Mon QG/],
    ['ligne sans N°', `s.append([None, 'Nouveau site'] + [None] * (len(t) - 2))`, /ligne remplie sans N°/],
    ['onglet Documents modifié', `w['Documents'].cell(row=3, column=6).value = 'note de Franck'`, /onglet Documents modifié/],
    ['ligne ajoutée aux Documents', `w['Documents'].append([1, 'OHM', 'Facture', 'Décembre', 'Manque', ''])`, /onglet Documents modifié/]]) {
    const d = dossier(), f = join(d, 'tableau.xlsx');
    assert.equal(lancer(f, '--premier').status, 0);
    ecrire(f, code);
    const avant = statSync(f).mtimeMs, taille = statSync(f).size;
    const res = lancer(f);
    assert.notEqual(res.status, 0, nom); assert.match(res.stdout, motif, nom); assert.match(res.stdout, /rien n’est écrit/, nom);
    assert.equal(statSync(f).mtimeMs, avant, nom); assert.equal(statSync(f).size, taille, nom);
  }
  // le fichier tel que sorti par Mon QG (commentaires « Mon QG » des cases vertes) se relit sans erreur
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  assert.equal(lancer(f).status, 0);
});

test('Excel (5e relecture, F-6) : commentaire « Mon QG » sur une case comptée non verte, « Arrivée des factures » ou « État » changés = rien écrit', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  for (const [nom, code, motif] of [
    ['commentaire Mon QG sur une case blanche', `from openpyxl.comments import Comment
ligne(9)[t.index('Identifiant')].comment = Comment('source : faux', 'Mon QG')`, /commentaire hors des cases de Mon QG/],
    ['Arrivée des factures changée', `ligne(6)[t.index('Arrivée des factures')].value = 'Par courrier maintenant'`, /case de Mon QG modifiée à la main.*Arrivée des factures/],
    ['État changé', `ligne(6)[t.index('État au 06/12/2026')].value = 'Réglé avec le service client'`, /case de Mon QG modifiée à la main.*État/]]) {
    const d = dossier(), f = join(d, 'tableau.xlsx');
    assert.equal(lancer(f, '--premier').status, 0);
    ecrire(f, code);
    const avant = statSync(f).mtimeMs, taille = statSync(f).size;
    const res = lancer(f);
    assert.notEqual(res.status, 0, nom); assert.match(res.stdout, motif, nom); assert.match(res.stdout, /rien n’est écrit/, nom);
    assert.equal(statSync(f).mtimeMs, avant, nom); assert.equal(statSync(f).size, taille, nom);
  }
});

test('Excel (5e relecture, F-7) : payeur vide = « À relever », jamais vert, comme l’écran', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  const r = lire(f), PAYEUR = 'Payeur (compte, carte, PayPal, IBAN)';
  const lignes = tableauSites(listeDeDepart().liste, {}, '2026-12-07');
  const dep = configLue('sites-depart.json').sites;
  let vides = 0;
  for (const x of dep) {
    const l = lignes.find((y) => y.site === x.fiche.site.normalize('NFC').trim());
    if (l.paiement) continue;
    vides += 1;
    assert.equal(r.cel[String(x.n)][PAYEUR], 'À relever', `n° ${x.n}`);
    assert.ok(!r.verts[String(x.n)].includes(PAYEUR), `n° ${x.n} jamais vert`);
  }
  assert.ok(vides > 0, 'la liste de départ a des payeurs vides');
});

test('Excel (lot 52b) : « [montant] » du script : la case du fichier de Franck, avec son montant d’origine ou corrigé, est recopiée telle quelle ; un mot changé = rien écrit', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const TOUT = `import sys, json
from openpyxl import load_workbook
w = load_workbook(sys.argv[1]); s = w['Sites']; t = [c.value for c in s[3]]
print(json.dumps({'etat': {str(l[0].value): l[t.index('État au 06/12/2026')].value for l in s.iter_rows(min_row=4)}, 'docs': [[c.value for c in l] for l in w['Documents'].iter_rows()]}, ensure_ascii=False))`;
  const remplir = (/** @type {string} */ autre) => `d = w['Documents']; k = 0
for c in [l[t.index('État au 06/12/2026')] for l in s.iter_rows(min_row=4)] + [c for l in d.iter_rows(min_row=2) for c in l]:
  while isinstance(c.value, str) and '[montant]' in c.value:
    k += 1; c.value = c.value.replace('[montant]', ['1 234,56', '12,34', '2345', '-7,5'][k % 4], 1)  # inventé
assert k > 15${autre}`; // inventé
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  ecrire(f, remplir(''));
  const avant = JSON.parse(py(TOUT, f));
  for (let i = 0; i < 2; i++) { const r = lancer(f); assert.equal(r.status, 0, r.stdout); assert.deepEqual(JSON.parse(py(TOUT, f)), avant, 'cases recopiées'); }
  assert.ok(!JSON.stringify(avant).includes('[montant]'));
  for (const [nom, code] of [['mot ajouté dans État', `\nc = ligne(2)[t.index('État au 06/12/2026')]; c.value = c.value + ' réglé'`], ['texte à la place d’un montant', `\nc = next(c for l in d.iter_rows(min_row=2) for c in l if '1 234,56' in str(c.value)); c.value = c.value.replace('1 234,56', 'à vérifier')`]]) { // inventé
    const g = join(d, 'autre.xlsx');
    assert.equal(lancer(g, '--premier').status, 0, nom);
    ecrire(g, remplir(code));
    const r = lancer(g);
    assert.notEqual(r.status, 0, nom); assert.match(r.stdout, /rien n’est écrit/, nom);
    rmSync(g);
  }
});

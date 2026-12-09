// 09/12/2026 (D43, SUI6) : pages compta bloquées sur « Lecture de OneDrive… » sur téléphone (relecture > 60 s, journal Vercel
// du 09/12 2 h 24). 1) Copie de la dernière lecture réussie, montrée tout de suite avec sa date. 2) Délai porté à 300 s.
// 3) Relevé Trade Republic : description sur 2 lignes = libellé repris (avant : « libellé vide », 25 lignes « mal lues »).
// 4) Onglets de /perso (6) qui se chevauchaient sur téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleCopie, copieLue, copieGardee } from '../api/_copie_ecran.js';
import { lireTradeRepublic, libelleSurPlusieursLignes } from '../robots/pointage.mjs';
import { ligneMalLue } from '../api/_marchands.js';

test('copie : clé propre, lue avec sa date, absente = copieAbsente', async () => {
  assert.equal(cleCopie('lmnp', 2026), 'ecran:lmnp:2026');
  assert.equal(cleCopie('gestion', 'perso', '2026'), 'ecran:gestion:perso:2026');
  assert.equal(cleCopie('gestion', 'a/b c', null), 'ecran:gestion:abc:');
  const base = new Map();
  const ecrire = async (k, v) => { base.set(k, { ...v, _maj: '2026-12-09T01:00:00Z' }); };
  const lire = async (k) => base.get(k) || {};
  assert.deepEqual(await copieLue('ecran:lmnp:2026', lire), { copieAbsente: true });
  assert.equal(await copieGardee('ecran:lmnp:2026', { an: 2026, biens: [] }, ecrire), true);
  assert.deepEqual(await copieLue('ecran:lmnp:2026', lire), { an: 2026, biens: [], copie: '2026-12-09T01:00:00Z' });
});

test('copie : jamais une erreur, une absence ou une copie ; panne de la base = réponse quand même', async () => {
  let n = 0; const ecrire = async () => { n++; };
  for (const d of [null, { erreur: 'x' }, { absent: true }, { copie: 'hier' }, { copieAbsente: true }]) assert.equal(await copieGardee('k', d, ecrire), false);
  assert.equal(n, 0);
  const avertir = console.warn; console.warn = () => {};
  try { assert.equal(await copieGardee('k', { an: 2026 }, async () => { throw new Error('base en panne'); }), false); } finally { console.warn = avertir; }
  assert.deepEqual(await copieLue('k', async () => { throw new Error('panne'); }), { copieAbsente: true });
});

test('serveur : /api/lmnp et /api/gestion servent et gardent la copie ; délai 300 s', () => {
  const home = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /copieLue\(ce\.cleCopie\('lmnp'/);
  assert.match(home, /copieGardee\(ce\.cleCopie\('lmnp', etat\.an\), etat\)/);
  assert.match(home, /copieLue\(copieGestion\)/);
  assert.match(home, /copieGardee\(copieGestion, d\)/);
  const v = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(v.functions['api/home.js'].maxDuration, 300);
});

test('écrans : copie demandée à l’ouverture, bandeau daté, échec de la relecture dit', () => {
  const commun = fs.readFileSync(new URL('../public/copie-ecran.js', import.meta.url), 'utf8');
  assert.match(commun, /copie=1/);
  assert.match(commun, /Lecture du \$\{esc\(quand\(d\.copie\)\)\} affichée/);
  assert.match(commun, /Relecture de OneDrive en échec/);
  for (const f of ['lmnp', 'perso', 'gestion']) {
    const js = fs.readFileSync(new URL(`../public/${f}.js`, import.meta.url), 'utf8');
    const html = fs.readFileSync(new URL(`../public/${f}.html`, import.meta.url), 'utf8');
    assert.match(js, /QG_copie\.lire\(/, f);
    assert.match(js, /QG_copie\.bandeau\(/, f);
    assert.ok(html.indexOf('/copie-ecran.js') > -1 && html.indexOf('/copie-ecran.js') < html.indexOf(`/${f}.js?`), f + ' : copie-ecran.js chargé avant');
  }
  const css = fs.readFileSync(new URL('../public/lmnp.css', import.meta.url), 'utf8');
  assert.match(css, /auto-fit, minmax\(80px, 1fr\)/); // plus de 4 colonnes forcées : les 6 onglets de /perso ne se chevauchent plus
  assert.match(css, /\.onglets button \{[^}]*white-space: normal/);
});

// Lignes tirées du relevé Trade Republic du 05/12/2026 (texte lu le 09/12) : description sur 2 lignes, montant sur la 2e
const ENTETE = 'DATE      TYPE          DESCRIPTION                                                                        ENTRÉE        SORTIE      SOLDE';
const col = (g, m, s) => g.padEnd(110) + m.padStart(10) + '   ' + s;

test('Trade Republic : description sur 2 lignes = libellé repris, plus « mal lue »', () => {
  const texte = [ENTETE,
    '16 janv.  Exécution     Savings plan execution IE00B4NCWG09 iShares Physical Silver ETC, quantity:',
    col('                        0.017570', '1,29 €', '4483,58 €'),
    '2026      d\'ordre',
    col('16 janv.  Avoir         SumUp *CHARENTON NEUFnull', '80,00 €', '4596,86 €'),
    '2026',
  ].join('\n');
  const ops = lireTradeRepublic(texte);
  assert.equal(ops.length, 2);
  assert.equal(ops[0].date, '2026-01-16');
  assert.equal(ops[0].montant, 1.29);
  assert.match(ops[0].libelle, /Savings plan execution IE00B4NCWG09 iShares Physical Silver ETC/);
  assert.equal(ligneMalLue(ops[0].libelle), false);
  assert.equal(ops[1].libelle, 'Avoir SumUp *CHARENTON NEUFnull'); // une ligne seule : inchangé
});

test('Trade Republic : le texte d’une autre opération n’est jamais repris', () => {
  const lignes = [
    col('16 janv.  Avoir         UBER * EATS PENDINGnull', '11,99 €', '4584,87 €'),
    '16 janv.',
    col('          ', '50,00 €', '4534,87 €'),
    '2026',
    col('17 janv.  Avoir         UBER * EATS PENDINGnull', '17,72 €', '4415,86 €'),
  ];
  assert.equal(libelleSurPlusieursLignes(lignes, 1, 2, 110), ''); // rien de lisible : reste « mal lue » (montrée, jamais devinée)
});

test('relecture : Trade Republic, ligne d’une autre opération au-dessus du montant = rien repris', () => {
  const lignes = [
    col('16 janv.  Avoir         UBER * EATS PENDINGnull', '11,99 €', '4584,87 €'),
    '2026',
    col('          ', '50,00 €', '4534,87 €'),
  ];
  assert.equal(libelleSurPlusieursLignes(lignes, 0, 2, 110), '');
  const ops = lireTradeRepublic([ENTETE, ...lignes, '2026'].join('\n'));
  const cinquante = ops.find((o) => o.montant === 50);
  assert.ok(cinquante);
  assert.equal(ligneMalLue(cinquante.libelle), true); // reste « mal lue » : montrée, jamais prise à une autre ligne
});

test('relecture : coupure propre à 290 s (pas 55 s), copie gardée sous l’année lue, jamais depuis le cache', () => {
  const home = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /avantCoupure\(handler, \{ ms: 290000 \}\)/);
  assert.match(home, /cleCopie\('lmnp', etat\.an\)/);
  assert.match(home, /!etat\.depuisCache/);
  assert.match(home, /!d\.depuisCache/);
  const lmnp = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  assert.match(lmnp, /entete\(\) \+ bandeauCopie\(\) \+ corps/); // date dite sur tous les onglets
  assert.match(lmnp, /echecDirect = echec; rendu\(\)/); // copie arrivée après un échec rapide : l'échec est dit
});

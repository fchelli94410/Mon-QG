// D122 (lot C4, 14/12/2026) : forme de l'écran Chelsy Invest, 4e passage (affichage seul, aucun chiffre changé). Écrit avant le code.
// Données : réglages réels (config) et lignes inventées sans montant de Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const json = (f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const extraire = (c, nom) => { const m = new RegExp(`const ${nom} = [^\\n]*`).exec(c); assert.ok(m, `${nom} trouvé`); return new Function(`${m[0]}\nreturn ${nom};`)(); };

test('A-1 bis : une seule ligne quand chaque ligne en retard est dans la liste des dépenses à justifier (même clé)', () => {
  const c = src('compta-accueil.js');
  const inclus = extraire(c, 'retardInclus');
  const liste = [{ cle: 'a' }, { cle: 'b' }, { cle: 'c' }];
  assert.equal(inclus([{ cle: 'a' }, { cle: 'c' }], liste), true);
  assert.equal(inclus([{ cle: 'a' }, { cle: 'z' }], liste), false, 'une ligne hors liste : 2 lignes gardées');
  assert.equal(inclus([{ libelle: 'sans clé' }], liste), false, 'sans clé : rien affirmé');
  assert.equal(inclus([], liste), false);
  assert.equal(inclus([{ cle: 'a' }], null), false);
  assert.match(c, /dont \$\{nr\} au délai dépassé/);
});

test('A-2 : barre retirée quand une seule couleur (tous les papiers reçus)', () => {
  const c = src('compta-accueil.js');
  assert.match(c, /const uneCouleur = /);
  assert.match(c, /uneCouleur \? '' :/);
});

test('A-5 : doublons et papiers à ranger dits sous les papiers reçus, mêmes listes que Papiers', () => {
  const c = src('compta-accueil.js');
  assert.match(c, /peut-être en double/);
  assert.match(c, /à ranger/);
  assert.match(c, /PL\.doublons\.n/);
  assert.match(c, /d\.a_classer/);
});

test('A-4 : échéances de l’Accueil sans la note longue (gardée dans l’Agenda), « date estimée » gardé', () => {
  const c = src('compta-accueil.js');
  assert.doesNotMatch(c, /x\.note \? ' · ' \+ x\.note/);
  assert.match(c, /x\.estimee \? ' · date estimée' : ''/);
  assert.match(src('compta-agenda.js'), /estimee: !!x\.estimee/);
});

test('R-1, R-2 : familles avec un nom d’écran lu en config, nom comptable en infobulle', async () => {
  const plan = json('plan-comptable-societe.json');
  const f = (p) => plan.familles.find((x) => x.prefixe === p);
  assert.equal(f('61').nomEcran, 'Loyer, assurances, entretien');
  assert.equal(f('62').nomEcran, 'Honoraires, déplacements, banque');
  assert.equal(f('47').nomEcran, 'À classer');
  const { familleDe } = await import('../api/_compta_tresorerie_societe.js');
  assert.deepEqual(familleDe('615000'), { cle: '61', nom: f('61').nom, nomEcran: 'Loyer, assurances, entretien' });
  assert.deepEqual(familleDe('606000'), { cle: '60', nom: 'Achats' });
  assert.match(src('compta-bilan.js'), /title="\$\{ui\.esc\(f\.nom\)\}"/);
});

test('P-3 bis : titre de doublon fait du 1er mot du nom et du fournisseur lu quand le nom a des codes', () => {
  const c = src('compta-papiers.js');
  const titre = extraire(c, 'titreDoublon');
  assert.equal(titre('Avis decheance 79 3M ETH · Les3M', 'ETHICA GESTION'), 'Avis · ETHICA GESTION');
  assert.equal(titre('Facture Ikea', 'IKEA'), null, 'nom lisible : inchangé');
  assert.equal(titre('Creacitiz facture travaux 9700 TTC', 'Creacitiz'), null, 'montant et TTC gardés (D109)');
  assert.equal(titre('Ticket 2031-02-03 lot 12', 'Mr Bricolage'), null, 'date et numéro : inchangé');
  assert.equal(titre('Avis decheance 79 3M ETH', ''), null, 'sans fournisseur lu : inchangé');
});

test('P-4, P-5 : « Ranger » ouvre sa liste avec la flèche ; un seul verbe « déposer »', () => {
  assert.match(src('compta-ui.js'), /data-\(onglet\|action\|ent\|lien\|pap-voir\)/);
  assert.match(src('compta-papiers.js'), /'déposer la facture ou dire ce que c’est'/);
});

test('G-6 : « même s’il est de 0 € »', () => {
  const s = JSON.stringify(json('calendrier.json'));
  assert.doesNotMatch(s, /même s'il est à 0"/);
  assert.match(s, /même s'il est de 0 €/);
});

test('?v= montés pour les fichiers changés', () => {
  const h = src('compta.html');
  for (const [f, v] of [['compta-accueil.js', 27], ['compta-papiers.js', 28], ['compta-ui.js', 21], ['compta-bilan.js', 26], ['compta-agenda.js', 29], ['compta-fiches.js', 3]]) {
    const m = new RegExp(`${f.replace('.', '\\.')}\\?v=(\\d+)`).exec(h);
    assert.ok(m, f);
    if (v) assert.ok(Number(m[1]) >= v, f);
  }
});

test('P-3 bis (relecture) : titre court = nom du fichier gardé visible dessous, pour distinguer 2 papiers au même titre', async () => {
  const fs = await import('node:fs');
  const c = fs.readFileSync(new URL('../public/compta-papiers.js', import.meta.url), 'utf8');
  assert.match(c, /fichier : \$\{esc\(N\.titre\)\}/);
});

// D94 (13/12/2026, Franck : « je ne peux pas à chaque fois me rappeler des identifiants… il faut que tu les gardes ») :
// le robot du PC tape lui-même l'identifiant et le code du Crédit Agricole, pavé de chiffres du site compris, à partir
// du coffre de Windows. Franck ne fait plus que la validation sur son téléphone (nouvel appareil). Lecture seule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validerConfig, avecDefauts, touchesDuCode, CLAVIER } from '../pc/sites.mjs';

const CONF = JSON.parse(readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
const CA = ['cragr', 'cragrperso', 'cragrchelsy'];

test('touchesDuCode : seulement des chiffres, un bouton par chiffre ; sinon rien tapé', () => {
  assert.deepEqual(touchesDuCode('090412'), ['0', '9', '0', '4', '1', '2']);
  for (const x of ['', '12a456', '12 34', null, undefined, '1'.repeat(13), '12']) assert.equal(touchesDuCode(x), null, String(x));
});

test('config : clavierVirtuel = noms de boutons, jamais un mot interdit ni un champ inconnu', () => {
  const base = { id: 'x', nom: 'X', type: 'banque', connexion: 'https://x.fr/', source: 's' };
  assert.deepEqual(validerConfig({ sites: [{ ...base, clavierVirtuel: { suivant: 'Valider', bouton: 'Se connecter', appareil: 'Commencer', apres: 'Continuer', autres: 'Autres comptes' } }] }), []);
  assert.match(validerConfig({ sites: [{ ...base, clavierVirtuel: { bouton: 'Payer' } }] }).join(), /clavierVirtuel/);
  assert.match(validerConfig({ sites: [{ ...base, clavierVirtuel: { bouton: 'Valider' } }] }).join(), /clavierVirtuel/, '« Valider » permis seulement après l\'identifiant');
  assert.match(validerConfig({ sites: [{ ...base, clavierVirtuel: { virement: 'OK' } }] }).join(), /clavierVirtuel/);
  assert.match(validerConfig({ sites: [{ ...base, clavierVirtuel: { bouton: 'Continuer avec Google' } }] }).join(), /clavierVirtuel/);
  assert.match(validerConfig({ sites: [{ ...base, clavierVirtuel: 'oui' }] }).join(), /clavierVirtuel/);
  assert.deepEqual(CLAVIER, ['suivant', 'bouton', 'appareil', 'apres', 'autres']);
});

test('les 3 espaces Crédit Agricole (FCI, perso, Chelsy) se connectent seuls par le pavé ; les autres banques restent à Franck', () => {
  assert.deepEqual(validerConfig(CONF), []);
  for (const id of CA) {
    const s = avecDefauts(CONF.sites.find((x) => x.id === id));
    assert.equal(s.connexionSeule, true, id);
    assert.equal(s.banque, true, id);
    assert.equal(s.clavierVirtuel.bouton, 'Se connecter', id);
    assert.equal(s.clavierVirtuel.autres, 'Autres comptes', id);
    assert.ok(s.domaines.includes('credit-agricole.fr'), id);
    assert.ok(s.deconnecte.test('https://client.ca-connect.credit-agricole.fr/fe/'), id);
    assert.ok(!s.deconnecte.test('https://espace-client.credit-agricole.fr/ca-paris/particulier/synthese'), id);
  }
  // D200 (15/12/2026) : LCL aussi (pavé au nom des chiffres, téléphone tous les 90 jours seulement)
  for (const s of CONF.sites.filter((x) => x.type === 'banque' && !CA.includes(x.id) && x.id !== 'lcl' && !x.telephone)) assert.equal(s.connexionSeule, false, s.id);
});

test('le robot ne garde jamais le code : effacé après la saisie, jamais écrit dans le journal', () => {
  const code = readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  const f = code.slice(code.indexOf('async function connecterClavier'), code.indexOf('// Renvoie { resultat, mode }'));
  assert.ok(f.length > 200, 'fonction connecterClavier présente');
  assert.match(f, /touchesDuCode\(acces\.motDePasse\)/);
  assert.match(f, /acces = null/);
  assert.doesNotMatch(f, /log\([^)]*(acces|touches|motDePasse)/);
  // session d'un autre espace (même banque) : jamais réutilisée pour ce site
  assert.match(code, /!s\.clavierVirtuel && \(await estConnecte/);
  // relecture : rien tapé hors de la page de connexion ; jamais d'attente sans fin ; aucun relevé téléchargé tant que l'espace n'est pas prouvé
  assert.match(f, /if \(!s\.deconnecte\.test\(page\.url\(\)\)\) return/);
  assert.match(f, /attente < 1000/);
  assert.match(code, /s\.clavierVirtuel\) \{ if \(!s\.titulaire && !prendre\) b\.erreur = 'connecté ; téléchargement des relevés pas encore fait/);
});

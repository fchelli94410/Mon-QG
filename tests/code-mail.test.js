// D200 (15/12/2026) : code de connexion Abritel envoyé par mail, lu par le robot du PC dans Outlook du PC
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { codeDansMails, attendreCodeMail } from '../pc/code-mail.mjs';
import { validerConfig } from '../pc/sites.mjs';

const T = Date.parse('2026-12-14T23:44:42Z');
const mail = { de: 'abritel@eg.abritel.fr', recu: T, sujet: 'Votre code de sécurité est 127234. Ne le communiquez jamais', corps: 'Votre code sécurisé est 127234.' };

test('code lu dans le mail de l’expéditeur attendu, arrivé après la demande', () => {
  assert.equal(codeDansMails([mail], /@eg\.abritel\.fr$/i, T - 5000), '127234');
});
test('mail plus ancien que la demande ou autre expéditeur : rien', () => {
  assert.equal(codeDansMails([mail], /@eg\.abritel\.fr$/i, T + 1000), null);
  assert.equal(codeDansMails([{ ...mail, de: 'pirate@exemple.fr' }], /@eg\.abritel\.fr$/i, T - 5000), null);
});
test('le plus récent gagne', () => {
  const ancien = { ...mail, recu: T - 1000, sujet: 'Votre code de sécurité est 111111', corps: '' };
  assert.equal(codeDansMails([ancien, mail], /@eg\.abritel\.fr$/i, T - 9000), '127234');
});
test('attente : code trouvé au 2e passage, sans vrai Outlook', async () => {
  let n = 0;
  const c = await attendreCodeMail(/@eg\.abritel\.fr$/i, { depuis: T, attente: 1000, pause: 10, lire: async () => (++n < 2 ? [] : [mail]) });
  assert.equal(c, '127234');
});
test('Abritel a son motif codeMail ; une banque ne peut pas en avoir', () => {
  const cfg = JSON.parse(readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
  const sites = cfg.sites || cfg;
  assert.ok(new RegExp(sites.find((s) => s.id === 'abritel').codeMail, 'i').test('abritel@eg.abritel.fr'));
  const copie = JSON.parse(JSON.stringify(cfg)); const ss = copie.sites || copie;
  const banque = ss.find((s) => s.banque || /banque/.test(String(s.type)));
  banque.codeMail = 'x';
  assert.ok(JSON.stringify(validerConfig(copie)).includes('codeMail interdit pour une banque'));
});

// D200 : page de connexion reconnue à son texte (faux « déjà connecté » de Société Générale le 15/12)
import { pageDeconnectee } from '../pc/sites.mjs';
test('page de connexion SG (clavier virtuel, même adresse) vue comme déconnectée ; espace avec « Déconnexion » vu comme connecté', () => {
  const sg = "Aller au menu principal\nEffacer votre identifiant client\nEffacer votre code secret\nActiver le clavier sonore\nJe ne connais pas mon Code Secret";
  assert.equal(pageDeconnectee(sg), true);
  assert.equal(pageDeconnectee('Mes comptes\nRelevés\nCode secret à changer\nDéconnexion'), false);
  assert.equal(pageDeconnectee('Accueil\nMes factures'), false);
});

// D200 : LCL entre seul avec le code du coffre sur le pavé (comme le Crédit Agricole, D94), identifiant gardé par le site possible
test('LCL : pavé de chiffres du coffre, identifiant gardé par le site permis, jamais de saisie hors page de connexion', () => {
  const cfg = JSON.parse(readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
  const lcl = (cfg.sites || cfg).find((s) => s.id === 'lcl');
  assert.deepEqual(lcl.clavierVirtuel, { suivant: 'Valider' }); // « Valider » jamais en « bouton » d'une banque : seulement sur l'écran de connexion
  assert.notEqual(lcl.connexionSeule, false);
  assert.ok(new RegExp(lcl.deconnecte, 'i').test('https://monespace.lcl.fr/connexion'));
  assert.equal(validerConfig(cfg).length, 0, JSON.stringify(validerConfig(cfg)));
  const src = readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.match(src, /const garde = !champ && await premierVisibleDe\(page\.getByRole\('button', \{ name: '0', exact: true \}\)\)/);
  assert.ok(src.indexOf('if (!s.deconnecte.test(page.url())) return { resultat: \'page\'') < src.indexOf('if (garde) mode +='), 'contrôle de la page de connexion avant toute saisie');
});

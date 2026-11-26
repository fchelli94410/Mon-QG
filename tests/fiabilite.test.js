// 26/11 : corrections demandées par Franck (questions du Coach qui reviennent, retours Amazon, écran qui tarde)
import test from 'node:test';
import assert from 'node:assert/strict';
import { profilFiche, meilleureFiche, adresses } from '../api/_liens.js';
import { cleLien } from '../api/_souvenirs.js';
import { adresseAuto, titreGroupe, idsOutlook } from '../api/_mailtache.js';

const MOI = 'fchelli' + '@' + 'altedis.com';

test('Coach : les adresses de Franck ne relient jamais une pub à une fiche', () => {
  const pb = profilFiche({ id: 'PB', titre: 'Construire le chef de projet product builder (version Notion)', refs: `Compte ${MOI} ; chellifranck@gmail.com`, dossier: { fiche: {} } });
  const autre = profilFiche({ id: 'X', titre: 'Fideliance : FCI, questions', refs: `copie à ${MOI}`, dossier: { fiche: {} } });
  const pub = { titre: 'Où nos Offres Black Friday vous emmèneront-elles ?', personnes: `Booking.com <email.campaign@sg.booking.com>, Franck Chelli <${MOI}>`, texte: 'Proches ou lointaines' };
  assert.equal(meilleureFiche(pub, [pb, autre]).mode, null);
  assert.equal(adresses(`a <${MOI}>, b <fchelli+ranger@altedis.com>, c <x@y.fr>`).size, 1);
});

test('Coach : une seule question par conversation (RE:, TR: et même mail en double)', () => {
  assert.equal(cleLien('RE: espace impotgouv pro', 'abc-1'), cleLien('espace impotgouv pro', 'abc1'));
  assert.equal(cleLien('Re: Your arrival on 2 December', 'f'), cleLien('Your arrival on 2 December', 'f'));
  assert.notEqual(cleLien('espace impotgouv pro', 'f1'), cleLien('espace impotgouv pro', 'f2'));
});

test('Retours Amazon : une seule tâche pour les mails d’une adresse automatique', () => {
  assert.ok(adresseAuto('retour@amazon.fr'));
  assert.ok(adresseAuto('no-reply@sncf.fr'));
  assert.ok(!adresseAuto('fabien@cleerz.fr'));
  assert.equal(titreGroupe(3, { address: 'retour@amazon.fr', name: 'Amazon.fr' }, ['« Votre retour de piles »']), 'Déposer les 3 retours Amazon');
  assert.equal(titreGroupe(2, { address: 'no-reply@sncf-connect.com' }, ['« Billet »']), 'Traiter les 2 mails de Sncf-connect');
  assert.deepEqual(idsOutlook('AAkALgAAAAAAHYQDEapmEc2by1\nAAkALgAAAAAAHYQDEapmEc2by2'), ['AAkALgAAAAAAHYQDEapmEc2by1', 'AAkALgAAAAAAHYQDEapmEc2by2']);
});

test('Coach : « Plus d’actualité » retire la question de la fiche (elle ne revient plus)', async () => {
  const { effetReponse, aPoser } = await import('../api/_dossiers.js');
  const d = { id: 'f1', titre: 'Climatisation Saint-Maurice', question: 'La fuite est-elle réapparue ?', relances: 2, fiche: { histo: [] }, prochain: '2026-11-20' };
  const { props } = effetReponse(d, 'Clos', '2026-11-26');
  assert.equal(props['Question de Claude'].rich_text.length, 0);
  assert.equal(aPoser([{ ...d, question: '' }], new Set(), '2026-12-31').length, 0);
});

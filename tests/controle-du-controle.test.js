// V8 (DC17 du 06/12/2026, 3e relecture) : contrôle du contrôle. Critères d'acceptation : une valeur hors format est refusée ;
// un tirage mensuel est tracé. Données FAUSSES uniquement (aucun identifiant réel). Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { configLue } from './aide-reglages-prives.js'; // identifiants posés depuis le jeu privé (lot 72g)
import { readFileSync } from 'node:fs';
import { controlerFormat, refuserHorsFormat, identifiantHorsFormat, montantEnNombre } from '../api/_formats.js';
import {
  tirer, graineAleatoire, informationsVerifiees, secondMoyen, reglesARelire, tirageMensuel, alerteDuMois, tirageManquant,
  controleDuControle, controleDuControleServeur, texteAlerteMois, tacheDuMois, reverifierEcarts, cleEcart, fondAlerte, CLE_TRACE, NB_TIRAGE,
  ecrireSiInchange, tacheResolue
} from '../api/_controle_controle.js';
import { ajouterSite, noterPassage, modifierSite, controlerSaisie, noterReleve, traiterSites, statutSite, CLE_LISTE, CLE_RELEVES } from '../api/_sites.js';
import { ligneChargeValide } from '../api/_lmnp.js';
import { noterChiffre } from '../api/_gestion.js';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const J1 = '2026-11-20T09:00:00.000Z', J2 = '2026-11-25T09:00:00.000Z', RESTAURE = '2026-12-05T01:00:00.000Z';
const ident = (i) => `client${i}@exemple.invalid`;

/** Passage du robot : statut (noterPassage) + relevé brut gardé à part (comme l'action « passage »). */
function passage(m, id, vu, le) {
  const r = /** @type {any} */ (noterPassage(m.liste, id, vu, le));
  return { liste: r.liste, releves: noterReleve(m.releves, id, vu, le) };
}
/** n sites faux vérifiés le J1 ; relus un autre jour (J2) si `relu`. */
function monde(n, { relu = true } = {}) {
  let m = { liste: /** @type {any[]} */ ([]), releves: {} };
  for (let i = 0; i < n; i++) {
    const r = /** @type {any} */ (ajouterSite(m.liste, { site: `Site Faux ${i}`, connexion: `https://faux${i}.invalid/connexion`, identifiant: ident(i), mode: 'code SMS', module: 'fci', paiement: 'carte fausse' }, '2026-11-01T09:00:00.000Z'));
    m.liste = r.liste;
    const vu = { identifiant: ident(i), mode: 'code SMS' };
    m = passage(m, r.site.id, vu, J1);
    if (relu) m = passage(m, r.site.id, vu, J2);
  }
  return m;
}
const etatMemoire = (init) => { const e = new Map(init); return { e, lire: async (k) => e.get(k) || {}, ecrire: async (k, v) => { e.set(k, JSON.parse(JSON.stringify(v))); } }; };

test('V8 formats : SIRET, IBAN, e-mail, date, montant ; une valeur hors format est refusée', () => {
  for (const [t, v] of [
    ['siret', '73282932000074'], ['siret', '732 829 320 00074'], ['siret', '35600000000048'],
    ['iban', 'FR76 3000 6000 0112 3456 7890 189'], ['iban', 'FR76-3000-6000-0112-3456-7890-189'], ['iban', 'DE89370400440532013000'],
    ['email', 'faux.client@exemple.invalid'], ['email', 'prénom@orange.fr'], ['email', 'prénom@orange.fr'], ['date', '2026-02-28'], ['date', '29/02/2024'],
    ['montant', '1234.56'], ['montant', '1 234,56'], ['montant', '1840,00 €'], ['montant', '+12,30'], ['montant', '−12,30'], ['montant', '-12,30'],
    ['montant', '12'], ['montant', '12,5'], ['montant', '12.5'], ['montant', 12.5], ['montant', 1234.56]
  ]) assert.equal(controlerFormat(t, v), null, `${t} « ${v} » doit passer`);
  for (const [t, v] of [
    ['siret', '7328293200007'], ['siret', '73282932000075'], ['siret', '7328293200007A'], ['siret', '35600000000049'],
    ['iban', 'FR76 3000 6000 0112 3456 7890 188'], ['iban', 'FR76300060000112345678901'], ['iban', '76FR30006000011234567890189'],
    ['email', 'faux@@exemple.invalid'], ['email', 'faux@exemple'], ['email', 'faux exemple@x.fr'], ['email', 'faux..x@exemple.fr'],
    ['date', '2026-02-30'], ['date', '31/04/2026'], ['date', '2026-13-01'], ['date', '06/12/26'],
    ['montant', '12.345'], ['montant', '1,234.56'], ['montant', 12.345], ['montant', '1e21'], ['montant', 1e21], ['montant', NaN],
    ['siret', ''], ['inconnu', 'x']
  ]) assert.ok(controlerFormat(t, v), `${t} « ${v} » aurait dû être refusé`);
  assert.equal(montantEnNombre('−1 840,00 €'), -1840); assert.equal(montantEnNombre('12,5'), 12.5);
  const r = /** @type {any} */ (refuserHorsFormat({ siret: '73282932000074', iban: 'FR76 3000 6000 0112 3456 7890 188' }, { siret: 'siret', iban: 'iban' }));
  assert.equal(r.champ, 'iban'); assert.match(r.erreur, /iban refusé : clé/);
});

test('V8 formats branchés aux vrais points de saisie ; identifiants en NFC', async () => {
  const charge = { date: '2026-03-15', bien: 'Arles', fournisseur: 'Fournisseur Faux', objet: 'Objet faux', montant: '1 840,00 €' };
  assert.equal(/** @type {any} */ (ligneChargeValide(charge)).valeurs[5], 1840);
  assert.equal(/** @type {any} */ (ligneChargeValide({ ...charge, montant: '12,5' })).valeurs[5], 12.5);
  assert.match(String(ligneChargeValide({ ...charge, montant: '12.345' }).erreur), /montant refusé/);
  assert.match(String(ligneChargeValide({ ...charge, montant: '1e21' }).erreur), /montant refusé/);
  assert.match(String(ligneChargeValide({ ...charge, deductible: 10.001 }).erreur), /deductible refusé/);
  let ecrit = 0; const m = { etatLire: async () => ({}), etatEcrire: async () => { ecrit++; } };
  assert.match(String((await noterChiffre({ an: 2025, libelle: 'Faux', montant: '12,345' }, m)).erreur), /montant refusé/);
  assert.match(String((await noterChiffre({ an: 2025, libelle: 'Faux', montant: 100, montant_relu: '1e21' }, m)).erreur), /montant_relu refusé/);
  assert.equal(ecrit, 0);
  const base = { site: 'Site Faux', module: 'fci', mode: 'code SMS' };
  assert.match(/** @type {any} */ (controlerSaisie({ ...base, identifiant: 'faux@exemple' })).erreur, /identifiant refusé : adresse e-mail/);
  for (const ok of ['faux@exemple.invalid', 'prénom@orange.fr', '@pseudo', '90825948 (faux@exemple.invalid)', 'fbx13493905', '']) assert.ok('valeurs' in controlerSaisie({ ...base, identifiant: ok }), `« ${ok} » doit passer`);
  assert.equal(/** @type {any} */ (controlerSaisie({ ...base, identifiant: 'prénom@orange.fr' })).valeurs.identifiant, 'prénom@orange.fr', 'gardé en NFC');
  assert.equal(identifiantHorsFormat('@pseudo'), null); assert.equal(identifiantHorsFormat('prénom@orange.fr'), null);
  for (const x of configLue('sites-depart.json').sites) assert.ok('valeurs' in controlerSaisie(x.fiche), `${x.fiche.site} refusé`);
  assert.match(lire('docs/MATRICE-EXIGENCES.md').split('\n').find((l) => l.startsWith('| V8 |')) || '', /reste :.*contrôle impossible.*SIRET.*IBAN/);
});

test('V8 point 1 : verifie_le garde la 1re vérification, confirme_le la dernière ; second moyen = seconde lecture un autre jour', () => {
  let m = monde(1, { relu: false });
  const id = m.liste[0].id;
  assert.equal(m.liste[0].verifie_le, J1);
  // une seule lecture (ou une seconde le même jour) : non revérifiable, jamais la liste de départ
  const info0 = informationsVerifiees(m.liste, '2026-12-06')[0];
  assert.equal(secondMoyen(info0, { releves: m.releves }).resultat, 'non revérifiable');
  const meme = passage(m, id, { identifiant: ident(0), mode: 'code SMS' }, '2026-11-20T18:00:00.000Z');
  assert.equal(meme.liste[0].verifie_le, J1); assert.equal(meme.liste[0].confirme_le, '2026-11-20T18:00:00.000Z');
  assert.equal(secondMoyen(informationsVerifiees(meme.liste, '2026-12-06')[0], { releves: meme.releves }).resultat, 'non revérifiable');
  assert.doesNotMatch(lire('api/_controle_controle.js').replace(/\/\/.*$/gm, ''), /sites-depart/);
  // Franck corrige l'identifiant, puis le robot confirme deux fois deux jours différents : confirmé, sans écart
  m = { ...m, liste: /** @type {any} */ (modifierSite(m.liste, id, { identifiant: 'nouveau@exemple.invalid' }, '2026-12-01T09:00:00.000Z')).liste };
  assert.equal(statutSite(m.liste[0], '2026-12-06'), 'à revérifier');
  m = passage(m, id, { identifiant: 'nouveau@exemple.invalid', mode: 'code SMS' }, '2026-12-02T09:00:00.000Z');
  assert.equal(m.liste[0].verifie_le, '2026-12-02T09:00:00.000Z', 'nouvelle valeur : nouvelle 1re vérification');
  m = passage(m, id, { identifiant: 'nouveau@exemple.invalid', mode: 'code SMS' }, '2026-12-04T09:00:00.000Z');
  assert.equal(m.liste[0].verifie_le, '2026-12-02T09:00:00.000Z'); assert.equal(m.liste[0].confirme_le, '2026-12-04T09:00:00.000Z');
  assert.equal(statutSite(m.liste[0], '2026-12-06'), 'vérifié');
  const info = informationsVerifiees(m.liste, '2026-12-06').find((i) => i.champ === 'identifiant');
  const r = secondMoyen(info, { releves: m.releves });
  assert.equal(r.resultat, 'confirmé'); assert.equal(r.valeur_source, 'nouveau@exemple.invalid'); assert.equal(r.le_source, '2026-12-04T09:00:00.000Z');
  const t = tirageMensuel({ sites: m.liste, auj: '2026-12-06', quand: 'q', graine: 1, restauration: RESTAURE, releves: m.releves, n: 2 });
  assert.equal(t.ecarts, 0); assert.ok(t.ok, t.problemes.join(' ; '));
  // 12 mois comptés depuis la dernière lecture concordante
  assert.equal(statutSite(m.liste[0], '2027-12-04'), 'vérifié'); assert.equal(statutSite(m.liste[0], '2027-12-05'), 'à revérifier');
  // seconde lecture d'un autre jour qui dit autre chose : écart
  const autre = { ...m.releves, [id]: [...m.releves[id], { le: '2026-12-05T09:00:00.000Z', identifiant: 'pirate@exemple.invalid', mode: 'code SMS' }] };
  assert.equal(secondMoyen(info, { releves: autre }).resultat, 'écart');
});

test('V8 point 1 : un passage refusé en 409 ne laisse aucun relevé ; un passage accepté garde le sien (5 derniers)', async () => {
  const m = monde(1, { relu: false });
  const id = m.liste[0].id;
  const appel = async (s, body) => { let code = 0; await traiterSites({ method: 'POST', url: '/api/home?op=sites', body }, {}, { guard: () => true, send: (_r, c) => { code = c; }, vientDeGithub: async () => true, lire: s.lire, ecrire: s.ecrire, maintenant: () => '2026-12-06T10:00:00.000Z', aujourdhui: () => '2026-12-06' }); return code; };
  const s1 = etatMemoire([[CLE_LISTE, { sites: m.liste, version: 3 }]]);
  assert.equal(await appel(s1, { action: 'passage', id, version: 2, vu: { identifiant: ident(0), mode: 'code SMS' } }), 409);
  assert.equal(s1.e.get(CLE_RELEVES), undefined);
  assert.equal(await appel(s1, { action: 'passage', id, version: 3, vu: { identifiant: ident(0), mode: 'code SMS' } }), 200);
  assert.deepEqual(s1.e.get(CLE_RELEVES)[id], [{ le: '2026-12-06T10:00:00.000Z', identifiant: ident(0), mode: 'code SMS', source: 'robot' }]);
  let r = {}; for (let i = 0; i < 7; i++) r = noterReleve(r, 'x', { identifiant: 'a', mode: 'b' }, `2026-12-0${i + 1}`);
  assert.equal(r.x.length, 5);
  assert.ok(!JSON.stringify(noterReleve({}, 'x', /** @type {any} */ ({ identifiant: 'a', mode: 'b', motDePasse: 'secret' }), 'l')).includes('secret'));
});

test('V8 point 2 : non revérifiables = « contrôle impossible (N) », jamais ok ; un seul tirage par mois, réévalué', async () => {
  const m = monde(6, { relu: false });
  const s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, m.releves]]);
  const o = { lire: s.lire, ecrire: s.ecrire, lireSites: async () => m.liste };
  const n1 = await controleDuControle({ ...o, graine: 3, maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(n1.ok, false); assert.equal(n1.non_reverifiables, 10);
  assert.ok(n1.problemes.includes('contrôle impossible (10) : information(s) tirée(s) sans seconde lecture du robot au moins 20 h après la vérification'));
  const n2 = await controleDuControle({ ...o, graine: 99, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.deepEqual(n2.tirees.map((x) => x.id), n1.tirees.map((x) => x.id), 'pas de retirage');
  assert.equal(n2.graine, 3); assert.equal(n2.non_reverifiables, 10); assert.equal(n2.ok, false);
  // le robot relit chaque site un autre jour : les mêmes 10 informations sont confirmées, le mois devient ok
  let mm = m; for (const x of m.liste) mm = passage(mm, x.id, { identifiant: x.identifiant, mode: x.mode }, '2026-12-07T10:00:00.000Z');
  s.e.set(CLE_RELEVES, mm.releves);
  const n3 = await controleDuControle({ ...o, lireSites: async () => mm.liste, maintenant: new Date('2026-12-08T02:00:00.000Z') });
  assert.ok(n3.ok, n3.problemes.join(' ; ')); assert.deepEqual(n3.tirees.map((x) => x.id), n1.tirees.map((x) => x.id));
  assert.ok(n3.tirees.every((x) => x.valeur_source && x.source === 'seconde lecture du robot'));
  const n4 = await controleDuControle({ ...o, lireSites: async () => mm.liste, maintenant: new Date('2026-12-20T02:00:00.000Z') });
  assert.equal(n4.deja, true);
  // lecture en échec ou population vide : rien de figé
  const v = etatMemoire([]);
  const vide = await controleDuControle({ lire: v.lire, ecrire: v.ecrire, lireSites: async () => [], maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(vide.trace, false); assert.equal(v.e.get(CLE_TRACE).tirages['2026-12'], undefined);
  const panne = await controleDuControle({ lire: v.lire, ecrire: v.ecrire, lireSites: async () => { throw new Error('base 503'); }, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.match(panne.problemes[0], /lecture en échec : base 503/); assert.equal(v.e.get(CLE_TRACE).essais['2026-12'].n, 2);
  assert.equal(reglesARelire(mm.liste, '2026-12-06').length, 0);
  assert.equal(graineAleatoire() >= 0, true); assert.deepEqual(tirer([1, 2, 3, 4], 2, 7), tirer([1, 2, 3, 4], 2, 7));
});

/** Monde avec un écart : site 2 marqué vérifié, mais relu un autre jour avec un autre identifiant (relevé gardé). */
function mondeEcart() {
  const m = monde(6);
  const id = m.liste[2].id;
  return { ...m, id, releves: { ...m.releves, [id]: [...m.releves[id], { le: '2026-12-03T09:00:00.000Z', identifiant: 'pirate@exemple.invalid', mode: 'code SMS' }] } };
}
async function premierTirageAvecEcart(s, m) {
  const pop = informationsVerifiees(m.liste, '2026-12-06');
  let g = 0; while (!tirer(pop, NB_TIRAGE, g).some((x) => x.id === `site:${m.id}:identifiant`)) g++;
  return controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => m.liste, graine: g, maintenant: new Date('2026-12-06T02:00:00.000Z') });
}

test('V8 point 3 : un écart ouvert passe au mois suivant ; alerte tant qu’il n’est pas résolu (décembre → janvier)', async () => {
  const m = mondeEcart();
  const s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, m.releves]]);
  const d = await premierTirageAvecEcart(s, m);
  assert.equal(d.ok, false); assert.equal(d.ecarts_ouverts.length, 1);
  s.e.set('sauvegarde', { quand: '2027-01-05T01:00:00.000Z' });
  const j = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => m.liste, graine: 1, maintenant: new Date('2027-01-06T02:00:00.000Z') });
  assert.equal(j.ok, false, 'janvier pas ok tant que l’écart de décembre est ouvert');
  assert.equal(s.e.get(CLE_TRACE).ecarts_ouverts.length, 1); assert.equal(s.e.get(CLE_TRACE).ecarts_ouverts[0].mois, '2026-12');
  assert.match(String(alerteDuMois(s.e.get(CLE_TRACE), '2027-01-06')), /pirate@exemple\.invalid/);
  assert.match(String(alerteDuMois({ ecarts_ouverts: s.e.get(CLE_TRACE).ecarts_ouverts }, '2027-02-01')), /écart\(s\) ouvert\(s\)/);
});

test('V8 point 4 : changer un autre champ ne résout rien ; valeur corrigée ou relue un autre jour = résolu', async () => {
  const m = mondeEcart();
  const s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, m.releves]]);
  await premierTirageAvecEcart(s, m);
  const ouverts = s.e.get(CLE_TRACE).ecarts_ouverts;
  // seulement « paiement » changé (le site sort de « vérifié ») : l'écart reste ouvert
  const paiement = /** @type {any} */ (modifierSite(m.liste, m.id, { paiement: 'autre carte fausse' }, '2026-12-06T12:00:00.000Z')).liste;
  assert.equal(reverifierEcarts(ouverts, { sites: paiement, quand: 'q', releves: m.releves }).restent.length, 1);
  const n2 = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => paiement, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.equal(n2.ecarts_ouverts.length, 1); assert.equal(n2.ok, false);
  // identifiant corrigé sur la fiche : résolu
  const corrige = /** @type {any} */ (modifierSite(m.liste, m.id, { identifiant: 'pirate@exemple.invalid' }, '2026-12-07T12:00:00.000Z')).liste;
  assert.equal(reverifierEcarts(ouverts, { sites: corrige, quand: 'q', releves: m.releves }).resolus.length, 1);
  // ou relevé d'un jour postérieur à la découverte qui relit la valeur de la fiche : résolu
  const relu = { ...m.releves, [m.id]: [...m.releves[m.id], { le: '2026-12-08T09:00:00.000Z', identifiant: ident(2), mode: 'code SMS' }] };
  assert.equal(reverifierEcarts(ouverts, { sites: m.liste, quand: 'q', releves: relu }).resolus.length, 1);
});

test('V8 point 5 : tâche rouverte seulement si l’ensemble des écarts change ; aucun doublon d’écart', async () => {
  const taches = new Map(); let rouvertes = 0, conflits = 1;
  const k = {
    creerTache: async (d) => { const t = [...taches.values()].find((x) => x.source_id === d.source_id); if (t) return { action: 'maj', tache: { ...t } }; const n = { id: 't' + taches.size, version: 1, statut: 'ouverte', ...d }; taches.set(n.id, n); return { action: 'cree', tache: { ...n } }; },
    rouvrirTache: async (id) => { rouvertes++; const x = taches.get(id); taches.set(id, { ...x, statut: 'ouverte', version: x.version + 1 }); },
    base: {
      modifier: async (_t, id, patch, v) => { const x = taches.get(id); if (conflits-- > 0 || v !== x.version) throw Object.assign(new Error('modifié entre-temps'), { concurrence: true }); const y = { ...x, ...patch, version: x.version + 1 }; taches.set(id, y); return y; },
      lire: async (_t, f) => [...taches.values()].filter((x) => x.titre === f.titre && x.statut === f.statut)
    }
  };
  const a = texteAlerteMois('écart X', '2026-12');
  assert.equal((await tacheDuMois(a, '2026-12-06', k, { fond: 'A' })).action, 'cree');
  assert.equal((await tacheDuMois(texteAlerteMois('écart X (2 jours)', '2026-12'), '2026-12-07', k, { fond: 'A', fondAvant: 'A' })).action, 'mise_a_jour', 'un essai de plus après un conflit de version');
  assert.match(taches.get('t0').detail, /2 jours/);
  taches.set('t0', { ...taches.get('t0'), statut: 'faite' });
  assert.equal((await tacheDuMois(texteAlerteMois('écart X (3 jours)', '2026-12'), '2026-12-08', k, { fond: 'A', fondAvant: 'A' })).action, 'inchangee');
  assert.equal(rouvertes, 0, 'même fond (compteur seulement) : reste fermée');
  assert.equal((await tacheDuMois(texteAlerteMois('écart X ; écart Y', '2026-12'), '2026-12-09', k, { fond: 'A ; B', fondAvant: 'A' })).action, 'rouverte');
  assert.equal(rouvertes, 1); assert.equal(taches.size, 1); assert.match(taches.get('t0').detail, /écart Y/);
  // réouverture impossible car une tâche ouverte du même titre existe : celle-ci est mise à jour
  taches.set('t0', { ...taches.get('t0'), statut: 'faite' }); taches.set('t9', { id: 't9', version: 1, statut: 'ouverte', titre: a.titre, detail: 'vieux' });
  k.rouvrirTache = async () => { throw Object.assign(new Error('Une tâche identique est déjà ouverte : rien changé'), { conflit: true }); };
  assert.equal((await tacheDuMois(texteAlerteMois('écart Z', '2026-12'), '2026-12-10', k, { fond: 'C', fondAvant: 'A ; B' })).action, 'mise_a_jour');
  assert.match(taches.get('t9').detail, /écart Z/);
  // doublon d'écart : même clé (avec ou sans suffixe), compté une fois
  const e = { id: 'site:x:identifiant', site: 'x', nom: 'X', champ: 'identifiant', valeur: 'A@b.fr', raison: 'r' };
  assert.equal(cleEcart(e), cleEcart({ ...e, valeur: 'a@b.fr ', raison: 'r (écart du mois toujours ouvert)' }));
  const m = mondeEcart();
  const s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, m.releves]]);
  await premierTirageAvecEcart(s, m);
  const n2 = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => m.liste, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.equal(n2.ecarts_ouverts.length, 1); assert.equal(n2.problemes.filter((p) => /pirate/.test(p)).length, 1);
  assert.equal(fondAlerte(s.e.get(CLE_TRACE)), cleEcart(n2.ecarts_ouverts[0]));
  assert.equal(tirageManquant({}, '2026-12-02'), null); assert.match(String(tirageManquant({}, '2026-12-03')), /aucun tirage/);
  assert.equal(typeof controleDuControleServeur, 'function'); assert.match(lire('api/_bilan_nuit.js'), /alerteDuMois/);
});

test('V8 robots de nuit : restauration en pipefail, bout en bout et V8 jamais sautés (sauf annulation), V8 jamais muet', () => {
  assert.match(lire('api/home.js'), /'controle-du-controle'.*controleDuControleServeur/);
  // 07/12 : les contrôles sont sortis de la sauvegarde (rouge chaque nuit à cause d'eux) dans controles-nuit.yml
  const y = lire('.github/workflows/sauvegarde.yml'), c = lire('.github/workflows/controles-nuit.yml');
  const etape = (t, motif) => { const i = t.indexOf(motif); assert.ok(i >= 0, `étape « ${motif} » absente`); const f = t.indexOf('- name:', i); return t.slice(t.lastIndexOf('- name:', i), f > 0 ? f : undefined); };
  assert.match(etape(y, 'restaurer-sauvegarde.sh sauvegarde'), /set -o pipefail/);
  assert.ok(y.indexOf('restaurer-sauvegarde.sh') < y.indexOf('quoi=sauvegarde-faite'), 'sauvegarde notée seulement après la restauration');
  for (const q of ['quoi=controle-du-controle', 'quoi=controle&partie', 'quoi=papiers', 'quoi=rib', 'comparer-fonctions']) assert.ok(!y.includes(q), `${q} encore dans la sauvegarde`);
  const v8 = etape(c, 'quoi=controle-du-controle');
  assert.match(v8, /set -o pipefail/); assert.match(v8, /\$\(bash scripts\/lire-qg\.sh --ecrit --raison /); assert.match(v8, /jq -e/); assert.doesNotMatch(v8, /\|\| true/);
  assert.match(v8, /\|\| \{ echo "contrôle du contrôle en échec : \$R"; exit 1; \}/, 'raison de l’échec montrée, robot rouge');
  for (const m of ['quoi=controle-du-controle', 'quoi=controle&partie', 'quoi=rib', 'comparer-fonctions']) assert.match(etape(c, m), /if: \$\{\{ !cancelled\(\) \}\}/, `${m} jamais sauté`);
  // le contrôle du contrôle lit la restauration de la nuit : il tourne après la sauvegarde (heure UTC du cron)
  const heure = (t) => { const [mi, h] = t.match(/cron: '(\d+) (\d+) \* \* \*'/).slice(1).map(Number); return h * 60 + mi; };
  assert.ok(heure(c) - heure(y) >= 60, 'contrôles au moins 1 h après la sauvegarde');
  // relecture du 07/12 : après le robot « Fiches des pièces » (les papiers lisent les fiches de la nuit), avant le bilan de nuit
  assert.equal(heure(c), 4 * 60 + 7, '4 h 07 UTC : horaire de secours');
  // 3e relecture : lancé à la fin des fiches des pièces ; le secours ne refait rien si un passage d'après les fiches a réussi
  const nomPieces = lire('.github/workflows/pieces.yml').match(/^name: (.*)$/m)[1].trim();
  assert.match(c, new RegExp(`workflow_run:\\n\\s+workflows: \\['${nomPieces.replace(/[()]/g, '\\$&')}'\\]\\n\\s+types: \\[completed\\]`));
  assert.match(c, /event=workflow_run&status=success&created=>=/, 'secours : seulement les passages RÉUSSIS comptent (un échec est refait)');
  assert.match(c, /controles:\n\s+needs: deja\n\s+if: \$\{\{ needs\.deja\.outputs\.passe != '1' \}\}/);
  assert.match(c, /actions: read/);
  assert.ok(heure(c) - heure(lire('.github/workflows/pieces.yml')) >= 90, 'marge d’au moins 1 h 30 après le début des fiches des pièces');
  assert.ok(heure(c) > heure(lire('.github/workflows/pieces.yml')), 'après les fiches des pièces');
  assert.ok(heure(c) < heure(lire('.github/workflows/bilan-nuit.yml')), 'avant le bilan de nuit');
});

// ---------- 4e relecture ----------
test('V8 4e relecture point 1 : règle de comparaison unique (NFC, accents retirés, minuscules)', () => {
  let m = { liste: /** @type {any[]} */ ([]), releves: {} };
  const r = /** @type {any} */ (ajouterSite(m.liste, { site: 'Site Accent', connexion: 'https://accent.invalid/connexion', identifiant: 'frédéric@orange.fr', mode: 'code SMS', module: 'fci' }, '2026-11-01T09:00:00.000Z'));
  m.liste = r.liste;
  m = passage(m, r.site.id, { identifiant: 'frederic@orange.fr', mode: 'Code SMS' }, J1);
  assert.equal(statutSite(m.liste[0], '2026-12-06'), 'vérifié', 'noterPassage : même valeur');
  m = passage(m, r.site.id, { identifiant: 'FREDERIC@orange.fr', mode: 'code sms' }, J2);
  const info = informationsVerifiees(m.liste, '2026-12-06').find((i) => i.champ === 'identifiant');
  assert.equal(secondMoyen(info, { releves: m.releves }).resultat, 'confirmé');
  const t = tirageMensuel({ sites: m.liste, auj: '2026-12-06', quand: 'q', graine: 1, restauration: RESTAURE, releves: m.releves, n: 2 });
  assert.equal(t.ecarts, 0); assert.ok(t.ok, t.problemes.join(' ; '));
  assert.match(lire('api/_sites.js'), /memeValeur/); assert.match(lire('api/_controle_controle.js'), /const egal = memeValeur/);
});

test('V8 4e relecture point 2 : mois « ok » gardé, mais restauration et règles réévaluées chaque nuit (57 jours = alerte)', async () => {
  const m = monde(6);
  const s = etatMemoire([['sauvegarde', { quand: '2026-11-01T01:00:00.000Z' }], [CLE_RELEVES, m.releves]]);
  const o = { lire: s.lire, ecrire: s.ecrire, lireSites: async () => m.liste };
  const d1 = await controleDuControle({ ...o, graine: 4, maintenant: new Date('2026-12-01T02:00:00.000Z') });
  assert.ok(d1.ok, d1.problemes.join(' ; ')); assert.equal(alerteDuMois(s.e.get(CLE_TRACE), '2026-12-01'), null);
  const d28 = await controleDuControle({ ...o, maintenant: new Date('2026-12-28T02:00:00.000Z') });
  assert.equal(d28.deja, true); assert.deepEqual(d28.tirees.map((x) => x.id), d1.tirees.map((x) => x.id), 'tirage gardé');
  assert.equal(d28.nuit.restauration.jours, 57); assert.equal(d28.nuit.ok, false);
  assert.match(String(alerteDuMois(s.e.get(CLE_TRACE), '2026-12-28')), /restauration de sauvegarde il y a 57 jours/);
});

test('V8 4e relecture point 3 : seconde lecture au moins 20 h après (23 h 30 puis 0 h 30 = non revérifiable)', () => {
  let m = monde(1, { relu: false });
  const id = m.liste[0].id, vu = { identifiant: ident(0), mode: 'code SMS' };
  m = { ...m, liste: /** @type {any} */ (modifierSite(m.liste, id, { mode: 'appli' }, '2026-12-01T09:00:00.000Z')).liste };
  const vu2 = { ...vu, mode: 'appli' };
  m = passage(m, id, vu2, '2026-12-01T22:30:00.000Z'); // 23 h 30 à Paris
  m = passage(m, id, vu2, '2026-12-01T23:30:00.000Z'); // 0 h 30 le lendemain à Paris : autre jour, mais 1 h après
  const info = informationsVerifiees(m.liste, '2026-12-06').find((i) => i.champ === 'mode');
  assert.equal(secondMoyen(info, { releves: m.releves }).resultat, 'non revérifiable');
  m = passage(m, id, vu2, '2026-12-02T18:30:00.000Z'); // 20 h après
  assert.equal(secondMoyen(info, { releves: m.releves }).resultat, 'confirmé');
});

test('V8 4e relecture point 4 : écriture du journal avec contrôle de version (une seule graine) ; tâche « résolu le … »', async () => {
  // magasin qui refuse une écriture faite sur une version dépassée (comme ecrireSiInchange)
  const e = new Map(); let n = 0;
  const lireV = async (k) => (e.has(k) ? { ...e.get(k).v, _maj: e.get(k).maj } : {});
  const ecrireV = async (k, v, majAvant) => { const cur = e.get(k); if ((cur ? cur.maj : null) !== (majAvant ?? null) && k === CLE_TRACE) throw Object.assign(new Error('conflit'), { conflitVersion: true }); e.set(k, { v: JSON.parse(JSON.stringify(v)), maj: `m${++n}` }); };
  const m = monde(6);
  e.set('sauvegarde', { v: { quand: RESTAURE }, maj: 'x' }); e.set(CLE_RELEVES, { v: m.releves, maj: 'y' });
  let b = null, premier = true;
  const lireSitesA = async () => { if (premier) { premier = false; b = await controleDuControle({ lire: lireV, ecrire: ecrireV, lireSites: async () => m.liste, graine: 222, maintenant: new Date('2026-12-06T02:00:01.000Z') }); } return m.liste; };
  const a = await controleDuControle({ lire: lireV, ecrire: ecrireV, lireSites: lireSitesA, graine: 111, maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(b.graine, 222); assert.equal(a.graine, 222, 'le 2e lancement relit et garde la graine du 1er');
  assert.equal(e.get(CLE_TRACE).v.tirages['2026-12'].graine, 222);
  // ecrireSiInchange : PATCH conditionnel sur « maj », création refusée si la ligne existe
  await assert.rejects(ecrireSiInchange(async () => [], 'k', {}, 'ancienne'), (x) => x.conflitVersion === true);
  await assert.rejects(ecrireSiInchange(async () => { throw new Error('mémoire 409 duplicate'); }, 'k', {}, null), (x) => x.conflitVersion === true);
  let appel = ''; await ecrireSiInchange(async (p) => { appel = p; return [{}]; }, 'controle-du-controle', {}, '2026-12-06T02:00:00.000Z');
  assert.match(appel, /maj=eq\.2026-12-06T02%3A00%3A00\.000Z/);
  // alerte disparue : la tâche ouverte est mise à jour « Résolu le … », jamais créée
  const taches = [{ id: 't0', version: 1, statut: 'ouverte', source_id: 'controle-du-controle:2026-12', detail: 'écart X' }];
  const k = { base: { lire: async (_t, f) => taches.filter((x) => x.source_id === f.source_id), modifier: async (_t, id, patch) => Object.assign(taches.find((x) => x.id === id), patch) } };
  const r = await tacheResolue(texteAlerteMois('résolu', '2026-12'), '2026-12-09', k);
  assert.equal(r.action, 'resolue'); assert.match(taches[0].detail, /^Résolu le 09\/12\/2026/);
  assert.equal((await tacheResolue(texteAlerteMois('résolu', '2027-01'), '2027-01-09', k)).action, 'rien');
  assert.match(lire('api/_controle_controle.js'), /\[mois\]: m \? fond : null/);
});

test('V8 4e relecture point 5 : écart fermé (compte clos ou autre valeur) compté « résolu » et affiché « trouvé puis corrigé »', async () => {
  const m = mondeEcart();
  const s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, m.releves]]);
  await premierTirageAvecEcart(s, m);
  const clos = m.liste.map((x) => (x.id === m.id ? { ...x, clos: { le: '2026-12-06T12:00:00.000Z', raison: 'fermé' } } : x));
  const n2 = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => clos, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.equal(n2.ecarts_ouverts.length, 0); assert.equal(n2.ecarts_corriges, 1); assert.equal(n2.bilan, '1 écart trouvé puis corrigé');
  assert.equal(s.e.get(CLE_TRACE).ecarts_resolus[0].comment, 'site retiré ou compte clos');
  assert.ok(n2.tirees.some((x) => x.resultat === 'écart résolu'));
});

test('V8 robot rouge du 07/12 (HTTP 500) : population vide = UNE écriture sur la version lue, jamais « journal écrit entre-temps »', async () => {
  // magasin à version stricte, comme ecrireSiInchange en ligne (2e écriture sur la même version = refusée)
  const e = new Map(); let n = 0, ecritures = 0;
  const lireV = async (k) => (e.has(k) ? { ...e.get(k).v, _maj: e.get(k).maj } : {});
  const ecrireV = async (k, v, majAvant) => { const cur = e.get(k); if ((cur ? cur.maj : null) !== (majAvant ?? null)) throw Object.assign(new Error('journal écrit entre-temps'), { conflitVersion: true }); ecritures++; e.set(k, { v: JSON.parse(JSON.stringify(v)), maj: `m${++n}` }); };
  for (const [i, jour] of ['2026-12-07T01:46:52.000Z', '2026-12-08T01:46:52.000Z'].entries()) {
    const r = await controleDuControle({ lire: lireV, ecrire: ecrireV, lireSites: async () => [], maintenant: new Date(jour) });
    assert.equal(r.trace, false); assert.deepEqual(r.problemes, ['aucune information « vérifiée » à tirer : contrôle impossible']);
    assert.equal(e.get(CLE_TRACE).v.essais['2026-12'].n, i + 1); assert.equal(ecritures, i + 1, 'une seule écriture par nuit');
  }
  assert.deepEqual(e.get(CLE_TRACE).v.ecarts_ouverts, []); assert.equal(e.get(CLE_TRACE).v.tirages['2026-12'], undefined);
  assert.match(String(alerteDuMois(e.get(CLE_TRACE).v, '2026-12-08')), /impossible : aucune information « vérifiée »/);
});

test('4e relecture du 07/12 : contrôles de nuit lancés seulement par les fiches sur main ; jetons bornés à 15 s', () => {
  const c = readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  assert.match(c, /types: \[completed\]\n\s+branches: \[main\]/);
  const jetons = c.split('\n').filter((l) => l.includes('ACTIONS_ID_TOKEN_REQUEST_URL'));
  // 22/12 (lot reprise-1) : jetons demandés par scripts/lire-qg.sh ; seul reste le secours de l'étape d'alerte
  assert.equal(jetons.length, 1);
  const s = readFileSync(new URL('../scripts/lire-qg.sh', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('ACTIONS_ID_TOKEN_REQUEST_URL'));
  assert.equal(s.length, 1);
  for (const l of [...jetons, ...s]) assert.match(l, /curl -sS --max-time 15 /, l.trim());
});

test('4e relecture du 07/12 : quota et mémoire écrits après la dernière question : choix écrit dans le code', () => {
  for (const f of ['../api/_rien_en_trop.js', '../api/_case_generique.js']) {
    assert.match(readFileSync(new URL(f, import.meta.url), 'utf8'), /quota et mémoire écrits APRÈS la dernière question[^\n]*\n[^\n]*déjà posées ; sans eux, la nuit suivante les reposerait/, f);
  }
});

test('V8 point 37 (14/12, D186) : moins de 10 informations « vérifiées » = aucun tirage figé ; le mois se tire dès qu’il y en a 10', async () => {
  // 4 sites vérifiés = 8 informations : un tirage figé à 8 ne pourrait jamais être « ok » de tout le mois (un seul tirage par mois)
  const m4 = monde(4), s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, m4.releves]]);
  const r = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => m4.liste, graine: 1, maintenant: new Date('2026-12-15T04:20:00.000Z') });
  assert.equal(r.ok, false); assert.equal(r.trace, false);
  assert.deepEqual(r.problemes, [`seulement 8 information(s) « vérifiée(s) » (${NB_TIRAGE} attendues) : tirage pas encore fait`]);
  assert.equal(s.e.get(CLE_TRACE).tirages['2026-12'], undefined, 'rien de figé');
  assert.equal(s.e.get(CLE_TRACE).essais['2026-12'].n, 1);
  assert.match(String(alerteDuMois(s.e.get(CLE_TRACE), '2026-12-15')), /seulement 8 information/);
  // le lendemain, 6 sites vérifiés et relus = 12 informations : le tirage de décembre se fait, et peut être ok
  const m6 = monde(6);
  s.e.set(CLE_RELEVES, m6.releves);
  const r2 = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => m6.liste, graine: 1, maintenant: new Date('2026-12-16T04:20:00.000Z') });
  assert.equal(r2.tirees.length, NB_TIRAGE); assert.ok(r2.ok, r2.problemes.join(' ; '));
});

test('D186 relecture : sous 10 informations, un écart vu cette nuit reste ouvert et signalé', async () => {
  const m = monde(4), id = m.liste[1].id;
  const releves = { ...m.releves, [id]: [...m.releves[id], { le: '2026-12-03T09:00:00.000Z', identifiant: 'pirate@exemple.invalid', mode: 'code SMS' }] };
  const s = etatMemoire([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, releves]]);
  const r = await controleDuControle({ lire: s.lire, ecrire: s.ecrire, lireSites: async () => m.liste, maintenant: new Date('2026-12-15T04:20:00.000Z') });
  assert.equal(r.trace, false);
  const j = s.e.get(CLE_TRACE);
  assert.equal(j.tirages['2026-12'], undefined);
  assert.ok(j.ecarts_ouverts.some((e) => e.id === `site:${id}:identifiant`), 'écart gardé');
  assert.match(String(alerteDuMois(j, '2026-12-15')), /écart\(s\) ouvert\(s\)/);
});

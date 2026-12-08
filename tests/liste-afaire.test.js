// Liste « À faire » façon Things (décision du 08/12) : sous-ligne courte sans description, « En retard (n) » replié au-delà de 3,
// 8 tâches puis « Voir les N autres », carte dépliée (note, liens sûrs, actions selon le genre), heure et dossier de chaque
// ligne, changement de dossier par le cœur puis _cascade.modifierItem (jamais de PATCH direct). Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { accueil, sousLigne, listeAFaire, retardOuvertGarde, MAX_A_FAIRE } from '../public/accueil.js';
import { carteHTML, lienner } from '../public/carte.js';
import { avecInfos, changerDossier, heureDe, retenirNoms, nomsConnus } from '../api/_coeur/ligneInfos.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { jourParis } from '../api/_coeur/dates.js';

const AUJ = jourParis();

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const LONG = 'Description inventée très longue '.repeat(10) + 'https://exemple.test/page?a=1&b=2';
const tache = (i, o = {}) => ({ genre: 'tache', id: 't' + i, titre: `Tâche inventée numéro ${i} avec un titre assez long pour passer à la ligne`, detail: LONG, date: AUJ, retard: 0, ...o });

test('Sous-ligne (relecture DA 09/12) : heure · dossier · genre, jamais la description ; icône de note APRÈS le titre', () => {
  const s = sousLigne(tache(1, { dossier: 'Dossier inventé', heure: '15:00', retard: 2 }));
  assert.equal(s, '15 h 00 · Dossier inventé · <span class="retard">En retard de 2 jours</span>');
  assert.doesNotMatch(s, /Description inventée|exemple\.test|<svg/, 'ni description ni icône dans la sous-ligne');
  assert.match(sousLigne(tache(1, { retard: 2 }), { enRetard: true }), /<span class="retard">Depuis 2 jours<\/span>/, 'pas de « En retard » dans la section En retard');
  assert.doesNotMatch(sousLigne(tache(1, { retard: 2 }), { enRetard: true }), /En retard/);
  assert.equal(sousLigne(tache(2, { detail: '' })), '', 'rien à dire : pas de sous-ligne');
  assert.equal(sousLigne(tache(3)), '', 'une note seule : pas de sous-ligne vide…');
  assert.match(accueil({ aujourdhui: AUJ, lignes: [tache(3)], fait: 0 }), /<span class="t">Tâche inventée numéro 3[^<]*<svg class="i note-ic"/, '… l’icône vient après le titre');
  assert.match(lire('public/v4.css'), /\.a4 \.tache \.t svg\.note-ic \{[^}]*width: 13px[^}]*opacity: \.55/, 'icône discrète : 13 px, opacité .55');
  assert.equal(sousLigne({ genre: 'relance', id: 'r', contact: 'Société Exemple', retard: 0, heure: '9:00' }), '9 h 00 · Relance · Société Exemple');
  const html = accueil({ aujourdhui: AUJ, lignes: [tache(1)], fait: 0 });
  assert.doesNotMatch(html, /Description inventée/, 'aucune description dans l’accueil');
});

test('« En retard (n) » : ouvert jusqu’à 3, replié au-delà ; le choix gardé sur l’appareil l’emporte', () => {
  const trois = [1, 2, 3].map((i) => tache(i, { retard: 1 }));
  const quinze = Array.from({ length: 15 }, (_, i) => tache(i, { retard: 2 }));
  assert.match(listeAFaire(trois), /data-retard-bascule aria-expanded="true"/);
  assert.match(listeAFaire(quinze), /data-retard-bascule aria-expanded="false">[\s\S]*<span class="n">15<\/span>[\s\S]*class="liste afaire-liste retard-liste" aria-label="En retard" hidden>/);
  assert.match(listeAFaire(quinze, true), /aria-expanded="true"/);
  const m = new Map();
  const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  assert.equal(retardOuvertGarde(st), null);
  m.set('qg_retard_ouvert', '1'); assert.equal(retardOuvertGarde(st), true);
  m.set('qg_retard_ouvert', '0'); assert.equal(retardOuvertGarde(st), false);
});

test('8 tâches au plus, puis « Voir les N autres » (recompté) ; les suivantes restent dans la liste (compteurs, cases, Annuler)', () => {
  const onze = Array.from({ length: 11 }, (_, i) => tache(i));
  const h = listeAFaire(onze);
  assert.match(h, /class="liste afaire-liste jour-liste repliee"/);
  assert.match(h, /<button class="voir-plus" data-voir-plus>Voir les 3 autres<\/button>/);
  assert.equal([...h.matchAll(/<li class="ligne tache/g)].length, 11, 'rien n’est retiré du DOM');
  assert.equal([...h.matchAll(/<li class="ligne tache au-dela"/g)].length, 3, 'les 3 dernières attendent « Voir les 3 autres »');
  assert.equal(MAX_A_FAIRE, 8);
  assert.doesNotMatch(listeAFaire(onze.slice(0, 8)), /voir-plus|repliee|au-dela/);
  assert.match(listeAFaire(onze.slice(0, 9)), />Voir l’autre</);
  assert.match(lire('public/v4.css'), /\.a4 \.jour-liste\.repliee > \.tache\.au-dela \{ display: none; \}/);
  assert.match(lire('public/accueil.js'), /vivantes\.forEach\(\(li, i\) => li\.classList\.toggle\('au-dela', i >= MAX_A_FAIRE\)\)/, 'après Fait : toujours 8 visibles, N recompté');
});

test('Carte dépliée : la note complète avec liens sûrs, le dossier, le mail ; actions selon le genre ; jamais de suppression', () => {
  const c = carteHTML(tache(1, { dossier: 'Dossier inventé', dossier_id: 'd1', mail: 'https://outlook.exemple.test/m?ItemID=1', heure: '10:00', retard: 1 }));
  assert.match(c, /<a href="https:\/\/exemple\.test\/page\?a=1&amp;b=2" target="_blank" rel="noopener">/, 'adresse web cliquable');
  assert.match(c, /Rattachée à : <b>Dossier inventé<\/b>/);
  assert.match(c, /data-p="mail"[\s\S]*Ouvrir le mail/);
  for (const a of ['fait', 'tard', 'date', 'dossier', 'fiche', 'archiver']) assert.match(c, new RegExp(`data-p="${a}"`));
  assert.match(c, /class="p-act large" data-p="fait"/, 'Fait sur toute la largeur'); assert.match(c, /class="p-act efface" data-p="archiver"/, 'Archiver discret');
  assert.match(carteHTML(tache(2, { date: AUJ }), AUJ), /<p class="p-infos">Aujourd’hui<\/p>/, 'Aujourd’hui au lieu de la date du jour');
  assert.match(lire('public/v4.css'), /\.a4 \.tache\.ouverte \.s \{ display: none; \}/, 'la sous-ligne se cache quand la carte est ouverte');
  assert.doesNotMatch(c, /Supprimer|data-p="effacer"/);
  const rel = carteHTML({ genre: 'relance', id: 'r1', contact: 'Société Exemple' });
  assert.match(rel, /data-p="recu"[\s\S]*Reçu/); assert.match(rel, /Contact : Société Exemple/);
  assert.match(carteHTML({ genre: 'echeance', id: 'e1' }), /data-p="regle"[\s\S]*Réglé/);
  assert.match(carteHTML({ genre: 'mail', id: 'm', mail: 'https://x.test' }), /Ouvrir la réponse/);
});

test('Liens : texte échappé d’abord, seulement http(s), nouvel onglet, sans script', () => {
  assert.equal(lienner('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.doesNotMatch(lienner('javascript:alert(1) et data:text/html,x'), /<a /);
  assert.match(lienner('voir https://exemple.test/a.'), /<a href="https:\/\/exemple\.test\/a" target="_blank" rel="noopener">https:\/\/exemple\.test\/a<\/a>\./, 'le point final reste hors du lien');
  assert.doesNotMatch(lienner('https://exemple.test/"onmouseover="x'), /onmouseover="/, 'pas de sortie de l’attribut');
});

test('Serveur : heure et nom du dossier sur chaque ligne, sans lire Notion (DOS1) ; nom inconnu = pas de nom', async () => {
  assert.equal(heureDe('Rendez-vous prévu à 9 h 30 (pas encore dans l’agenda Outlook : x)'), '09:30');
  assert.equal(heureDe('à 14 h 00 (agenda) · note'), '14:00');
  assert.equal(heureDe('rien'), null);
  const base = baseMemoire({});
  const d = { taches: [{ id: 'a', dossier_id: 'abcd-1234' }, { id: 'b' }] };
  const vide = [{ genre: 'tache', id: 'a', detail: '' }];
  await avecInfos(vide, d, base);
  assert.equal(vide[0].dossier, null, 'jamais un nom inventé'); assert.equal(vide[0].dossier_id, 'abcd-1234');
  await retenirNoms(base, [{ id: 'abcd1234', titre: 'Dossier inventé' }]); // lu par la page Dossiers
  const lignes = [{ genre: 'tache', id: 'a', detail: '' }, { genre: 'tache', id: 'b', detail: 'Rendez-vous prévu à 15 h 00' }, { genre: 'relance', id: 'r' }];
  await avecInfos(lignes, d, base);
  assert.equal(lignes[0].dossier, 'Dossier inventé', 'ids avec ou sans tirets');
  assert.equal(lignes[1].heure, '15:00');
  assert.equal(lignes[2].dossier, undefined, 'seulement les tâches');
});

test('Noms des dossiers sans passer par la page Dossiers (relecture DA 09/12) : fiches du cœur, renommage suivi, cache tenu', async () => {
  const base = baseMemoire({});
  const fiche = (id, titre) => ({ id, properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] } } });
  await base.etatEcrire('fiche:dddd-0001', fiche('dddd-0001', 'Dossier inventé du cœur'));
  const d = { taches: [{ id: 'a', dossier_id: 'dddd0001' }] };
  const l1 = [{ genre: 'tache', id: 'a', detail: '' }];
  await avecInfos(l1, d, base);
  assert.equal(l1[0].dossier, 'Dossier inventé du cœur', 'nom lu dans les fiches du cœur, jamais dans Notion');
  assert.equal((await nomsConnus(base))[Object.keys(await nomsConnus(base))[0]], 'Dossier inventé du cœur', 'gardé dans le cache');
  await base.etatEcrire('fiche:dddd-0001', fiche('dddd-0001', 'Dossier inventé renommé'));
  const l2 = [{ genre: 'tache', id: 'a', detail: '' }];
  await avecInfos(l2, d, base); // au pouls suivant
  assert.equal(l2[0].dossier, 'Dossier inventé renommé', 'renommage suivi sans rien faire');
});

test('Changer de dossier : le cœur puis _cascade.modifierItem ; aucun PATCH direct vers Notion', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 'x', statut: 'ouverte', titre: 'Tâche inventée', notion_id: 'n-x', version: 1 }] });
  const c = coeur({ base, qui: 'test' });
  const appels = [];
  const fetchAvant = globalThis.fetch; const vus = [];
  globalThis.fetch = async (u, o) => { vus.push([String(u), o && o.method]); return { ok: true, json: async () => ({}) }; };
  try {
    const r = await changerDossier(c, 'x', 'd-1', { modifier: async (id, corps) => appels.push([id, corps]), nom: 'Dossier inventé' });
    assert.equal(r.ok, true); assert.match(r.message, /Rangée dans le dossier « Dossier inventé »/);
    assert.equal((await base.un('qg_taches', 'id', 'x')).dossier_id, 'd-1');
    assert.deepEqual(appels, [['n-x', { parent: 'd-1' }]]);
    assert.equal((await nomsConnus(base))['d1'], 'Dossier inventé', 'le nom choisi est retenu pour l’accueil');
    await changerDossier(c, 'x', null, { modifier: async (id, corps) => appels.push([id, corps]) });
    assert.deepEqual(appels[1], ['n-x', { parent: null }]);
    assert.ok(!vus.some(([u, m]) => /api\.notion\.com/.test(u) && m === 'PATCH'), 'jamais de PATCH direct');
  } finally { globalThis.fetch = fetchAvant; }
  assert.doesNotMatch(lire('api/_coeur/ligneInfos.js'), /api\.notion\.com|method: 'PATCH'/);
});

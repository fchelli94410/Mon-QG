// Lot 6 de la refonte : Réponses prêtes (api/_coeur/reponsesVue.js, public/reponses.js), Fait tout seul
// (api/_coeur/faitSeulVue.js, public/faitseul.js) et À savoir (public/asavoir.js). Cahier ECR11, ECR17, ECR18, DON1, MES4,
// REL2, TAC4, MAI1 ; règle du lot : aucune suppression, aucun envoi. Base en mémoire, faux Outlook, aucune vraie donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { reponsesPretes } from '../api/_coeur/accueilVue.js';
import { vueReponses, modifierReponse, pasDeReponse, texteReponse, remplacerReponse, liensPrets, blocRe } from '../api/_coeur/reponsesVue.js';
import { vueFaitSeul, ligneLisible, titreJour } from '../api/_coeur/faitSeulVue.js';
import { enHtml, policeBrouillon } from '../api/_coeur/relanceBrouillon.js';
import { pageReponses, quandCourt } from '../public/reponses.js';
import { pageFaitSeul } from '../public/faitseul.js';
import { aSavoir, infosDe, garderVues } from '../public/asavoir.js';
import { accueil, alertesToutesVues, CLE_ALERTES_VUES } from '../public/accueil.js';
import { PAGES6 } from '../public/pages6.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AUJ = jourParis();
const tache = (id, plus = {}) => ({ id, titre: `Répondre au mail inventé ${id}`, statut: 'ouverte', date: AUJ, version: 1, source_id: `outlook:mail-${id}`, ...plus });
const corpsBrouillon = (texte) => `<html><head><meta charset="utf-8"><style>p{margin:0}</style></head><body>${enHtml(texte)}<div id="signature">Signature inventée</div><hr><div>De : Exemple<br>Objet : Devis</div></body></html>`;

// Faux Outlook : messages par id ; journal des appels (aucun envoi, aucun effacement possible : seules lire et ecrire existent)
function fauxOutlook(messages, { panne = false, lent = 0 } = {}) {
  const appels = [];
  return {
    appels, messages,
    fab: async () => {
      if (panne) throw new Error('pas de jeton');
      return {
        lire: async (chemin) => { appels.push(['GET', chemin]); if (lent) await new Promise((ok) => setTimeout(ok, lent)); const id = decodeURIComponent(chemin.split('/messages/')[1].split('?')[0]); const m = messages[id]; return m ? { statut: 200, json: m } : { statut: 404 }; },
        ecrire: async (chemin, corps) => { appels.push(['PATCH', chemin]); const id = decodeURIComponent(chemin.split('/messages/')[1]); messages[id] = { ...messages[id], body: corps.body }; return { statut: 200 }; }
      };
    }
  };
}
const monde = async (liens, taches, messages, o) => {
  const base = baseMemoire({ qg_taches: taches, qg_relances: [] });
  for (const [k, v] of Object.entries(liens)) await base.etatEcrire('brouillon:' + k, v);
  const c = coeur({ base, qui: 'ecran' });
  const out = fauxOutlook(messages, o);
  return { base, c, out, vue: async () => vueReponses(c, { taches: await base.lire('qg_taches', { statut: 'ouverte' }) }, AUJ, { outlook: out.fab, limite: 300 }) };
};
const brouillon = (texte, plus = {}) => ({ subject: 'RE: Devis inventé', isDraft: true, webLink: 'https://outlook.office365.com/owa/?ItemID=AAMk%2Binvente&exvsurl=1', toRecipients: [{ emailAddress: { name: 'Société Exemple', address: 'contact@exemple.test' } }], body: { contentType: 'html', content: corpsBrouillon(texte) }, bodyPreview: texte.slice(0, 60), ...plus });

// ---------- Réponses prêtes : serveur ----------
test('R-U1 ECR11 : la page compte exactement comme le compteur de l’accueil (tâche ouverte, ni envoyée, ni supprimée, ni « Pas de réponse »)', async () => {
  const liens = { b1: { tache: 't1', titre: 'Devis', cree: '2026-12-01T08:00:00Z' }, b2: { tache: 't2', titre: 'Envoyée', traite: '2026-12-02' }, b3: { tache: 't3', titre: 'Supprimée', abandonne: '2026-12-02' }, b4: { tache: 'fermee', titre: 'Tâche faite' }, b5: { tache: 't5', titre: 'Autre', cree: '2026-11-30T08:00:00Z' } };
  const taches = [tache('t1'), tache('t2'), tache('t3'), tache('t5'), tache('fermee', { statut: 'faite' })];
  const m = await monde(liens, taches, { b1: brouillon('Bonjour,\n\nC’est d’accord.'), b5: brouillon('Bonjour,\n\nMerci.') });
  const v = await m.vue();
  assert.equal(v.total, reponsesPretes(liens, taches), 'même nombre que l’accueil');
  assert.deepEqual(v.reponses.map((r) => r.id), ['b5', 'b1'], 'la plus ancienne d’abord');
  assert.deepEqual(v.manque, []);
});

test('R-U2 : texte de la réponse, mail reçu en bref, lien du brouillon ; jamais d’envoi ni d’effacement', async () => {
  const m = await monde({ b1: { tache: 't1', titre: 'Devis inventé', cree: `${AUJ}T07:00:00Z` } }, [tache('t1')], {
    b1: brouillon('Bonjour,\n\nDemain à 10:00, c’est parfait.\n\nBonne journée.'),
    'mail-t1': { from: { emailAddress: { name: 'Agence Exemple', address: 'agence@exemple.test' } }, subject: 'Devis inventé', bodyPreview: 'Elle propose une visite demain à 10:00.', receivedDateTime: `${AUJ}T06:30:00Z` }
  });
  const [r] = (await m.vue()).reponses;
  assert.equal(r.reponse, 'Bonjour,\n\nDemain à 10:00, c’est parfait.\n\nBonne journée.');
  assert.equal(r.de, 'Agence Exemple');
  assert.equal(r.en_bref, 'Elle propose une visite demain à 10:00.');
  assert.equal(r.objet, 'Devis inventé', '« RE: » retiré');
  assert.ok(r.modifiable && r.lu && /^https:\/\//.test(r.lien));
  assert.ok(m.out.appels.every(([v]) => v === 'GET'), 'la lecture n’écrit rien');
  const code = lire('api/_coeur/reponsesVue.js');
  assert.doesNotMatch(code, /\/send\b|method: 'DELETE'|'DELETE'|createReply|notion\(/, 'aucun envoi, aucun effacement, aucune écriture Notion');
});

test('R-U3 DON1 : Outlook en panne ou lent = les lignes restent (titre de la tâche), dit en clair, jamais une liste vide', async () => {
  const liens = { b1: { tache: 't1', titre: 'Devis inventé' } };
  const panne = await monde(liens, [tache('t1')], {}, { panne: true });
  const v = await panne.vue();
  assert.equal(v.total, 1);
  assert.equal(v.reponses[0].titre, 'Devis inventé');
  assert.equal(v.reponses[0].lu, false);
  assert.match(v.manque[0].texte, /Outlook ne répond pas/);
  const lent = await monde(liens, [tache('t1')], { b1: brouillon('Bonjour') }, { lent: 600 });
  const v2 = await lent.vue();
  assert.equal(v2.reponses.length, 1);
  assert.equal(v2.reponses[0].lu, false);
  assert.match(v2.manque[0].texte, /certaines réponses/);
  // base illisible : null, jamais 0
  const c = coeur({ base: { ...baseMemoire({}), etats: async () => { throw new Error('base en panne'); } }, qui: 'ecran' });
  const v3 = await vueReponses(c, { taches: [] }, AUJ, { outlook: async () => { throw new Error('non'); } });
  assert.equal(v3.total, null);
  assert.equal(v3.reponses, null);
});

test('R-U4 : brouillon déjà envoyé ou supprimé dans Outlook = hors de la liste, sans rien écrire', async () => {
  const m = await monde({ b1: { tache: 't1', titre: 'A' }, b2: { tache: 't2', titre: 'B' } }, [tache('t1'), tache('t2')], { b1: brouillon('Bonjour', { isDraft: false }) });
  const v = await m.vue();
  assert.equal(v.total, 0);
  assert.equal((await m.base.etats('brouillon:b2'))[''].abandonne, undefined, 'la vue ne marque rien (brouillons.js s’en charge)');
});

test('R-U5 Modifier : seul le bloc de la réponse change, la signature et l’historique restent ; jamais envoyé', async () => {
  const html = corpsBrouillon('Bonjour,\n\nAncien texte.');
  assert.equal(texteReponse(html), 'Bonjour,\n\nAncien texte.');
  const neuf = remplacerReponse(html, 'Bonjour,\n\nNouveau <texte> & fin.');
  assert.equal(texteReponse(neuf), 'Bonjour,\n\nNouveau <texte> & fin.');
  assert.ok(neuf.includes('Signature inventée') && neuf.includes('Objet : Devis'), 'le reste du brouillon est gardé');
  assert.ok(!neuf.includes('Ancien texte'));
  // Outlook réécrit les guillemets du style : toujours reconnu
  assert.equal(texteReponse(html.replace(`font-family:'Century Gothic',sans-serif;font-size:12pt`, 'font-family:&quot;Century Gothic&quot;,sans-serif; font-size:12pt')), 'Bonjour,\n\nAncien texte.');
  // changé à la main dans Outlook (texte avant le bloc) : plus réécrit
  assert.equal(texteReponse(html.replace('<body>', '<body><p>Mot ajouté dans Outlook</p>')), null);
  assert.equal(remplacerReponse('<body><p>Autre chose</p></body>', 'x'), null);

  const m = await monde({ b1: { tache: 't1', titre: 'A' } }, [tache('t1')], { b1: brouillon('Bonjour,\n\nAncien texte.') });
  const r = await modifierReponse(m.c, 'b1', '  Bonjour,\n\nNouveau texte.  ', { outlook: m.out.fab });
  assert.equal(r.ok, true);
  assert.match(r.message, /rien n’est parti/);
  assert.equal(texteReponse(m.out.messages.b1.body.content), 'Bonjour,\n\nNouveau texte.');
  assert.deepEqual(m.out.appels.map(([v]) => v), ['GET', 'PATCH'], 'une lecture, une réécriture, aucun envoi');
  assert.equal((await modifierReponse(m.c, 'b1', '   ', { outlook: m.out.fab })).ok, false, 'réponse vide refusée');
  assert.equal((await modifierReponse(m.c, 'inconnu', 'x', { outlook: m.out.fab })).ok, false);
  m.out.messages.b1.isDraft = false;
  assert.match((await modifierReponse(m.c, 'b1', 'x', { outlook: m.out.fab })).message, /déjà partie/);
});

test('R-U8 relecture : le bloc est repéré par sa classe, la police vient des réglages (rien en dur) ; Outlook changé entre-temps = refus', async () => {
  const src = lire('api/_coeur/reponsesVue.js') + lire('public/reponses.js');
  assert.ok(!/Gothic|12pt/.test(src), 'aucune police écrite dans le code du lot');
  assert.match(enHtml('a'), /^<div class="monqg-reponse"/);
  // une autre personne, une autre police : écrit et relu pareil ; sans police : la classe suffit
  const autre = policeBrouillon('Ma Police-test 11,5'); // C79 : parenthèses refusées dans le nom (lettres, chiffres, espaces, tirets)
  assert.equal(autre.style, "font-family:'Ma Police-test',sans-serif;font-size:11.5pt");
  const re = blocRe(autre);
  assert.equal(re.exec(`<body><div style="${autre.style}">x<br>y</div><br></body>`)[2], 'x<br>y', 'ancien brouillon sans classe, reconnu par la police réglée (échappée)');
  assert.equal(blocRe(policeBrouillon('')).exec('<body><div class="monqg-reponse">z</div><br>')[2], 'z');
  assert.equal(blocRe(policeBrouillon('')).exec('<body><div style="font-size:12pt">z</div><br>'), null);
  assert.deepEqual(policeBrouillon('x"><script> 12', () => {}), { famille: '', taille: '', style: '' }, 'police douteuse refusée');
  assert.equal(texteReponse('<body><div class="monqg-reponse">a</div ><div>b</div><br>'), null, 'des blocs dans la réponse : refusé');
  // texte_avant : Franck a changé la réponse dans Outlook pendant qu'elle était ouverte à l'écran
  const m = await monde({ b1: { tache: 't1', titre: 'A' } }, [tache('t1')], { b1: brouillon('Bonjour,\n\nTexte changé dans Outlook.') });
  const r = await modifierReponse(m.c, 'b1', 'Mon nouveau texte', { outlook: m.out.fab, avant: 'Bonjour,\n\nTexte vu à l’écran.' });
  assert.equal(r.ok, false);
  assert.match(r.message, /Changée dans Outlook entre-temps/);
  assert.deepEqual(m.out.appels.map(([v]) => v), ['GET'], 'rien n’est réécrit');
  assert.equal((await modifierReponse(m.c, 'b1', 'Mon nouveau texte', { outlook: m.out.fab, avant: 'Bonjour,\n\nTexte changé dans Outlook.' })).ok, true, 'même texte : écrit');
  assert.match(lire('public/reponses.js'), /texte_avant: avant/);
  assert.match(lire('api/_coeur/api.js'), /avant: typeof a\.texte_avant === 'string'/);
});

test('R-U9 relecture : au-delà de 20, le compteur dit tout (même nombre que l’accueil) et la page dit « 20 sur 25 montrées » ; réponse vide dite comme vide', async () => {
  const liens = {}, taches = [], messages = {};
  for (let i = 0; i < 25; i++) { const k = `b${String(i).padStart(2, '0')}`; liens[k] = { tache: 't' + i, titre: 'R' + i, cree: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z` }; taches.push(tache('t' + i)); messages[k] = brouillon('Texte ' + i); }
  const m = await monde(liens, taches, messages);
  const v = await m.vue();
  assert.equal(v.reponses.length, 20);
  assert.equal(v.total, 25);
  assert.equal(v.total, reponsesPretes(await m.base.etats('brouillon:'), taches));
  const html = pageReponses(v);
  assert.match(html, /data-compteur[^>]*>25<\/span>/);
  assert.match(html, /20 sur 25 montrées/);
  const vide = pageReponses({ aujourdhui: AUJ, total: 1, reponses: [{ id: 'v', titre: 'T', lu: true, modifiable: true, reponse: '' }] });
  assert.ok(!/changée dans Outlook/.test(vide) && /La réponse est vide/.test(vide));
  assert.match(lire('public/reponses.js'), /if \(!li\.isConnected\)/, 'Annuler après un retour sur l’appli relit la page');
  assert.match(lire('public/jour.js'), /const enSaisie = \(\) => !!document\.querySelector\('#contenu \.rp-modif:not\(\[hidden\]\)'\)/);
  assert.equal((lire('public/jour.js').match(/!enSaisie\(\)\) charger|enSaisie\(\) \? null : charger/g) || []).length, 2, 'ni « online » ni le retour sur l’appli ne redessinent pendant la saisie');
});

test('R-U6 Pas de réponse : la ligne sort de la liste et du compteur, « Annuler » la remet ; tâche et brouillon intacts', async () => {
  const m = await monde({ b1: { tache: 't1', titre: 'A', cree: 'x' } }, [tache('t1')], { b1: brouillon('Bonjour') });
  const r = await pasDeReponse(m.c, 'b1');
  assert.equal(r.ok, true);
  assert.match(r.message, /reste dans Outlook/);
  assert.equal((await m.vue()).total, 0);
  const lien = (await m.base.etats('brouillon:b1'))[''];
  assert.equal(lien.abandonne_par, 'ecran');
  assert.equal(reponsesPretes({ b1: lien }, [tache('t1')]), 0, 'le compteur de l’accueil suit');
  assert.equal((await pasDeReponse(m.c, 'b1')).deja, true, 'un 2e appui ne refait rien');
  assert.equal((await pasDeReponse(m.c, 'b1', { annuler: true })).ok, true);
  assert.equal((await m.vue()).total, 1, 'remise');
  assert.equal((await m.base.lire('qg_taches', { statut: 'ouverte' })).length, 1, 'la tâche ne bouge pas');
  assert.equal(m.out.appels.filter(([v]) => v !== 'GET').length, 0, 'rien n’est écrit dans Outlook');
});

test('R-U7 api.js : vue « reponses » et gestes branchés, sans file des questions ; aucune nouvelle route', () => {
  const api = lire('api/_coeur/api.js');
  assert.match(api, /if \(vue === 'reponses'\) return \(await import\('\.\/reponsesVue\.js'\)\)\.vueReponses/);
  assert.match(api, /case 'reponse_modifier':/);
  assert.match(api, /case 'reponse_pas':/);
  assert.ok(api.indexOf("vue === 'reponses'") < api.indexOf('await questionsDe('), 'avant la file des questions'); // C118 : file dans questionsDe
  assert.deepEqual(liensPrets({ x: null, y: { tache: 'a' } }, [{ id: 'a' }]).map((p) => p.id), ['y']);
});

// ---------- Réponses prêtes : écran ----------
test('R-E1 écran : une ligne fine par réponse (de qui, objet, extrait, heure) ; la carte contient le mail, la réponse et les 3 gestes', () => {
  const html = pageReponses({ aujourdhui: AUJ, total: 1, manque: [], reponses: [{ id: 'b<1', de: 'Agence <Exemple>', objet: 'Devis', en_bref: 'Elle propose une visite.', reponse: 'Bonjour,\n\nOK.', modifiable: true, lien: 'https://x.test/?ItemID=1', lu: true, recu_le: `${AUJ}T08:05:00Z` }] });
  assert.match(html, /<h1 class="titre"><span>Réponses prêtes<\/span><span class="compteur"[^>]*>1<\/span>/);
  assert.match(html, /class="rp-ligne" aria-expanded="false">.*class="rp-de">Agence &lt;Exemple&gt;<\/span>/, 'échappé');
  assert.match(html, /class="rp-carte" hidden/);
  assert.match(html, /Le mail reçu[\s\S]*Ta réponse, prête[\s\S]*<p>Bonjour,<\/p><p>OK\.<\/p>/);
  assert.match(html, /data-rp-ouvrir>.*Ouvrir dans Outlook/);
  assert.match(html, /data-rp-modifier>Modifier/);
  assert.match(html, /data-rp-pas>Pas de réponse/);
  assert.match(html, /rien ne part sans toi/);
  assert.doesNotMatch(html, /Envoyer|data-envoyer/, 'aucun bouton Envoyer');
  assert.match(html, /data-id="b&lt;1"/);
});

test('R-E2 DON1 écran : illisible = « ? » et une phrase, jamais 0 ; vide = phrase calme ; texte pas lu = dit en clair', () => {
  const ko = pageReponses({ reponses: null, total: null, manque: [{ source: 'D3', texte: 'Réponses prêtes : je n’arrive pas à les lire pour l’instant.' }] });
  assert.match(ko, /class="compteur"[^>]*>\?<\/span>/);
  assert.match(ko, /je n’arrive pas à les lire/);
  assert.doesNotMatch(ko, />0</);
  assert.match(pageReponses({ reponses: [], total: 0, manque: [] }), /Aucune réponse prête/);
  const pasLu = pageReponses({ reponses: [{ id: 'b', titre: 'Devis', lu: false, modifiable: false }], manque: [{ source: 'D1', texte: 'Outlook ne répond pas : le texte des réponses n’est pas lu pour l’instant.' }] });
  assert.match(pasLu, /Outlook ne répond pas/);
  assert.match(pasLu, /Outlook ne l’a pas encore donnée/);
  assert.doesNotMatch(pasLu, /data-rp-modifier/, 'pas de Modifier sans le texte');
  assert.equal(quandCourt('', AUJ), '');
  assert.equal(quandCourt(`${AUJ}T08:05:00Z`, AUJ).length, 5);
});

// ---------- Fait tout seul ----------
const h = (id, quand, plus = {}) => ({ id, table_nom: 'qg_relances', element_id: 'n' + id, action: 'fait_seul', apres: { objet: `Attente inventée ${id}`, preuves: [{ libelle: 'devis', texte: 'fichier « devis.pdf »', lien: 'https://exemple.test/devis' }] }, quand, ...plus });

test('F-U1 ECR18 : aujourd’hui et les 7 jours d’avant, le plus récent en haut, rangés par jour, heure de Paris ; annulées absentes', async () => {
  const base = baseMemoire({ qg_historique: [
    h('a', `${AUJ}T09:12:00Z`), h('b', `${ajouterJours(AUJ, -1)}T17:02:00Z`), h('vieux', `${ajouterJours(AUJ, -9)}T08:00:00Z`),
    h('c', `${AUJ}T07:40:00Z`), { id: 'u', table_nom: 'qg_taches', element_id: 't9', action: 'fait_seul', apres: { titre: 'Tâche inventée', retard: 12 }, quand: `${ajouterJours(AUJ, -2)}T05:00:00Z` },
    h('annulee', `${AUJ}T06:00:00Z`), { id: 'x', table_nom: 'qg_relances', element_id: 'nannulee', action: 'fait_seul_annule', apres: { de: 'annulee' }, quand: `${AUJ}T06:30:00Z` }
  ] });
  const v = await vueFaitSeul(coeur({ base, qui: 'ecran' }), AUJ);
  assert.equal(v.total, 4);
  assert.deepEqual(v.jours.map((j) => j.titre).slice(0, 2), ['Aujourd’hui', 'Hier']);
  assert.deepEqual(v.jours[0].lignes.map((l) => l.id), ['a', 'c']);
  assert.match(v.jours[0].lignes[0].heure, /^\d\d:\d\d$/);
  const u = v.jours[2].lignes[0];
  assert.equal(u.titre, 'Mis une tâche dans « Un jour »');
  assert.match(u.details[0], /12 jours/);
  assert.equal(v.jours[0].lignes[0].lien, 'https://exemple.test/devis');
  assert.match(titreJour(ajouterJours(AUJ, -3), AUJ), /^[A-ZÉ]/);
});

test('F-U2 DON1 : journal illisible = null et une phrase, jamais une liste vide ; lien non http refusé', async () => {
  const v = await vueFaitSeul(coeur({ base: baseMemoire({}), qui: 'ecran' }), AUJ, { lire: async () => { throw new Error('panne'); } });
  assert.equal(v.total, null);
  assert.equal(v.jours, null);
  assert.match(v.manque[0].texte, /je n’arrive pas/);
  assert.equal(ligneLisible(h('z', `${AUJ}T09:00:00Z`, { apres: { objet: 'x', preuves: [{ texte: 'y', lien: 'javascript:alert(1)' }] } })).lien, null);
  const nul = ligneLisible(h('n', `${AUJ}T09:00:00Z`, { apres: { objet: 'x', preuves: [null, { texte: 'ok' }] } }));
  assert.deepEqual(nul.details.slice(0, 1), ['ok'], 'une preuve null ne fait plus planter la vue');
});

test('F-E1 écran : coche verte, heure, « Annuler » sur chaque ligne ; carte avec la preuve ; « ? » si illisible', () => {
  const html = pageFaitSeul({ aujourdhui: AUJ, total: 1, jours: [{ cle: AUJ, titre: 'Aujourd’hui', lignes: [{ id: 'a', titre: 'Fermé une attente : réponse trouvée', sous: 'Devis <inventé>', heure: '10:12', details: ['devis : fichier'], lien: 'https://exemple.test/p' }] }], manque: [] });
  assert.match(html, /<span>Fait tout seul<\/span><span class="compteur mot"[^>]*>1 action<\/span>/);
  assert.match(html, /Ce que Mon QG a fait sans toi\./);
  assert.match(html, /<h2>Aujourd’hui<\/h2>/);
  assert.match(html, /class="auto" data-fs="a">.*Devis &lt;inventé&gt;.*class="h">10:12<\/span><button class="defaire" data-defaire/);
  assert.match(html, /class="auto-pli" hidden><p>devis : fichier<\/p><a class="auto-lien" href="https:\/\/exemple\.test\/p" target="_blank" rel="noopener">/);
  const ko = pageFaitSeul({ jours: null, manque: [{ texte: 'Fait tout seul : je n’arrive pas à lire.' }] });
  assert.match(ko, /class="compteur mot"[^>]*>\?<\/span>/);
  assert.match(ko, /je n’arrive pas à lire/);
  assert.match(pageFaitSeul({ jours: [], total: 0 }), /Rien ces 7 derniers jours/);
  const mail = pageFaitSeul({ aujourdhui: AUJ, total: 1, jours: [{ cle: AUJ, titre: 'Aujourd’hui', lignes: [{ id: 'm', titre: 'T', heure: '09:00', details: [], lien: 'https://outlook.office365.com/owa/?ItemID=AAMk&exvsurl=1' }] }] });
  assert.match(mail, /<button class="auto-lien" data-preuve="https:\/\/outlook\.office365\.com/, 'preuve mail : ouverte dans l’appli Outlook (o.mail), jamais Outlook web');
  assert.ok(!/<a class="auto-lien" href="https:\/\/outlook/.test(mail));
  assert.match(lire('public/faitseul.js'), /o\.mail\(preuve\.dataset\.preuve\)/);
  assert.match(lire('public/faitseul.js'), /action: 'annuler_fait_seul'/, 'Annuler = la même action qu’avant (REL2)');
});

// ---------- À savoir ----------
const jourAvec = (plus) => ({ aujourdhui: AUJ, manque: [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }], alertes_robots: [{ robot: 'tri', texte: 'Robot des mails arrêté' }], questions: [{ id: 'q1', titre: 'Le mail reçu est-il la réponse attendue ?', qui: 'Exemple' }], ...plus });

test('S-E1 ECR17, DON1, MES4 : une ligne par info (même nombre que la ligne bleue), « Reconnecter Outlook » si D4, « J’ai tout vu », la question au bout', () => {
  const d = jourAvec();
  const html = aSavoir(d);
  assert.match(html, /<span>À savoir<\/span><span class="compteur mot"[^>]*>2 infos<\/span>/);
  assert.match(accueil(d), /À savoir \(2\)/, 'même nombre que l’accueil');
  assert.match(html, /Agenda pas lu[\s\S]*Agenda Outlook[\s\S]*Robot des mails arrêté[\s\S]*Robots/);
  assert.match(html, /class="btn-large outlook-co">Reconnecter Outlook/);
  assert.match(html, /data-tout-vu>J’ai tout vu/);
  assert.match(html, /J’ai tout vu/); assert.doesNotMatch(html, /data-q="q1"/, 'C130 : plus de question dans « À savoir »');
  assert.doesNotMatch(aSavoir(jourAvec({ manque: [] })), /btn-large outlook-co/, 'pas d’agenda en panne : pas de bouton');
  assert.match(aSavoir({ manque: [], alertes_robots: [] }), /Rien à signaler/);
  assert.equal(infosDe(d).length, 2);
});

test('S-E2 MES4 : « J’ai tout vu » garde les textes du jour ; la ligne bleue de l’accueil passe après la question', () => {
  const d = jourAvec();
  const m = new Map(); const stock = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(garderVues(infosDe(d).map((x) => x.texte), stock, AUJ), true);
  assert.equal(JSON.parse(m.get(CLE_ALERTES_VUES)).jour, AUJ);
  assert.equal(alertesToutesVues(['Agenda pas lu : les rendez-vous ne sont pas affichés.', 'Robot des mails arrêté'], AUJ, stock), true);
  assert.equal(alertesToutesVues(['Nouvelle alerte'], AUJ, stock), false, 'une nouvelle alerte remonte');
  assert.equal(alertesToutesVues(['Robot des mails arrêté'], ajouterJours(AUJ, 1), stock), false, 'le lendemain, tout remonte');
  const avant = accueil(d);
  assert.ok(avant.includes('data-alertes') && !avant.includes('Question du jour'), 'C130 : la ligne bleue reste ; plus de question à l’écran');
});

test('S-E3 SEC2 écran : aucun secret affiché par les 3 pages', () => {
  const mdp = ['Motde', 'passe', '-Invente-42'].join(''), jeton = ['ey', 'J', 'hbGciOiJIUzI1NiJ9', '.invente'].join('');
  const secret = { mot_de_passe: mdp, jeton };
  const pages = [aSavoir(jourAvec({ alertes_robots: [{ robot: 'tri', texte: 'Robot arrêté', ...secret }] })),
    pageReponses({ reponses: [{ id: 'b', titre: 'x', lu: false, ...secret }] }), pageFaitSeul({ jours: [{ cle: AUJ, titre: 'Aujourd’hui', lignes: [{ id: 'a', titre: 'x', details: [], ...secret }] }] })];
  for (const html of pages) for (const s of [mdp, jeton.slice(0, 8)]) assert.ok(!html.includes(s));
});

// ---------- Branchements et règles du lot ----------
test('X-6 : branchements minimes dans jour.js ; pages du lot sous leur plafond ; aucune suppression ni envoi ajoutés', () => {
  const jour = lire('public/jour.js');
  assert.match(jour, /import \{ PAGES6 \} from '\.\/pages6\.js\?v=\d+'/);
  assert.match(jour, /charger\('asavoir'\)/, 'la ligne bleue ouvre la page À savoir');
  assert.match(jour, /charger\('reponses'\)/, 'l’accès Réponses prêtes ouvre sa page');
  assert.match(jour, /PAGES6\[vue\]\.brancher\(a4, outils, d\)/);
  assert.deepEqual(Object.keys(PAGES6).sort(), ['asavoir', 'faitseul', 'reponses']);
  const plafonds = { 'public/reponses.js': 700, 'public/faitseul.js': 700, 'public/asavoir.js': 700, 'public/pages6.js': 700, 'public/pages6.css': 700, 'api/_coeur/reponsesVue.js': 700, 'api/_coeur/faitSeulVue.js': 700, 'public/jour.js': 700, 'api/_coeur/api.js': 700, 'public/accueil.js': 700 };
  for (const [f, max] of Object.entries(plafonds)) assert.ok(lire(f).split('\n').length <= max, `${f} sous ${max} lignes`);
  for (const f of ['public/reponses.js', 'public/faitseul.js', 'public/asavoir.js', 'api/_coeur/reponsesVue.js', 'api/_coeur/faitSeulVue.js']) {
    const t = lire(f);
    assert.doesNotMatch(t, /api\.notion\.com|'DELETE'|"DELETE"|\/send\b|supprimerTache|statut: 'supprimee'/, `${f} : ni suppression ni envoi`);
  }
  assert.ok(!fs.existsSync(new URL('../api/reponses.js', import.meta.url)), 'aucune nouvelle route Vercel');
});

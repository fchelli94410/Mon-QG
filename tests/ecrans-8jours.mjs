// DC09 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-8jours.mjs [dossier des captures]
// Résumé et 8 jours de l’ordinateur à 1 903 × 1 000 et 1 269 × 900 (?pc8=1) : 8 colonnes, cocher sans effacer (ECR24), glisser
// vers un autre jour = action glisser et nouvelle date dans le cœur (TAC11), bande Archiver (ECR25), + Ajouter une carte (ECR26),
// fiche à droite avec « Sources » (ECR27, C97), aucune erreur JavaScript, aucun défilement de la page. Harnais de tests/ecrans-lot8.mjs.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { lecteursAgenda } from '../api/_coeur/agendaVue.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-8jours');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [];
lecteurs.projets = async () => { throw new Error('Notion ne doit jamais être lu'); };
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});
lecteurs.outlook = async () => ({ lire: async () => ({ statut: 404 }), ecrire: async () => ({ statut: 404 }) });

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const demain = ajouterJours(auj, 1);
const maintenant = new Date().toISOString();
const DA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const fiche = (id, titre) => ({ id, url: null, properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] }, 'Archivé': { checkbox: false } } });
const QUESTION = { id: 'q-inventee', titre: 'As-tu déjà reçu le devis inventé ?', qui: 'Société Exemple', objet: 'Devis inventé', quand: '04/12', oui: 'Je ferme l’attente.', non: 'Je prépare une relance.', choix: ['Oui', 'Non'] };
let monde;
const nouveauMonde = async () => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé', date: auj, dossier_id: DA, cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Étape inventée en retard', date: ajouterJours(auj, -2), dossier_id: DA, cree_le: maintenant },
      { id: 't3', statut: 'ouverte', titre: 'Tâche inventée sans dossier, avec un titre assez long pour tenir sur deux lignes', date: auj, cree_le: maintenant },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: demain, cree_le: maintenant }
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', envoye_le: ajouterJours(auj, -6), prochaine: ajouterJours(auj, 3), version: 1, cree_le: maintenant, source: 'tri' },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pièce inventée', contact: 'Agence Test', envoye_le: ajouterJours(auj, -1), prochaine: ajouterJours(auj, 3), dossier_id: DA, version: 1, cree_le: maintenant, source: 'tri' }
    ],
    qg_historique: [
      { id: 'h1', table_nom: 'qg_taches', element_id: 'tx', action: 'fait_seul', avant: { date: ajouterJours(auj, -9) }, apres: { titre: 'Tâche inventée rangée toute seule', retard: 9 }, quand: maintenant }
    ]
  });
  await base.etatEcrire('fiches:import', { le: maintenant, importees: 2 });
  await base.etatEcrire('fiche:' + DA, fiche(DA, 'Dossier inventé A'));
  await base.etatEcrire('fiche:b-2', fiche('b-2', 'Dossier inventé qui attend'));
  lecteursAgenda.rdv = async (debut, fin) => ({ evenements: [{ id: 'e1', titre: 'Visite inventée', debut: `${demain}T10:00`, fin: `${demain}T11:00`, journee: false }].filter((e) => e.debut.slice(0, 10) >= debut && e.debut.slice(0, 10) <= fin), agenda: 'ok' });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [] };
  return monde;
};
await nouveauMonde();

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(corps || '{}') : null;
      if (a) monde.journal.push(a);
      let r;
      if (a && a.action === 'repondre') r = { ok: true, message: 'Noté (faux serveur : rien n’est passé au cœur)' }; // jamais une vraie réponse
      else r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [QUESTION], questions_en_attente: 1, manque: [], alertes_robots: ['Alerte inventée : la box a redémarré cette nuit'] };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    const data = await readFile(new URL('../public' + f, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/?pc8=1`;
const echecs = [];
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };
const b = await pw.chromium.launch();
for (const vue of [{ width: 1903, height: 1000 }, { width: 1269, height: 900 }]) {
  await nouveauMonde();
  const cx = await b.newContext({ viewport: vue, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  const L = `${vue.width} px`;
  await pg.goto(URL_); await pg.waitForSelector('.h8-col', { timeout: 15000 }); await pg.waitForTimeout(500);
  verifier((await pg.locator('.h8-col').count()) === 8, `${L} : 8 colonnes`);
  verifier(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${L} : la page ne défile pas de côté (seule la planche défile)`);
  await pg.screenshot({ path: path.join(DOSSIER, `8jours-${vue.width}.png`) });
  // ECR24 : cocher n'efface pas
  await pg.click('.h8-carte[data-id="t1"] [data-cocher]'); await pg.waitForTimeout(600);
  verifier(await pg.locator('.h8-carte[data-id="t1"].faite').count() === 1, `${L} ECR24 : la carte cochée reste, barrée`);
  verifier((await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', `${L} ECR24 : faite dans le cœur`);
  // TAC11 : glisser t4 (demain) vers J+3
  const cible = ajouterJours(auj, 2);
  await pg.locator(`.h8-col[data-jour="${cible}"]`).scrollIntoViewIfNeeded(); await pg.waitForTimeout(400);
  const de = await pg.locator('.h8-carte[data-id="t4"]').boundingBox();
  const vers = await pg.locator(`.h8-col[data-jour="${cible}"] .h8-cartes`).boundingBox();
  if (process.env.DEBUG8) console.log("de", JSON.stringify(de), "vers", JSON.stringify(vers));
  await pg.mouse.move(de.x + de.width / 2, de.y + de.height / 2); await pg.mouse.down(); await pg.mouse.move(de.x + de.width / 2 + 20, de.y + de.height / 2 + 15, { steps: 3 }); // milieu de la carte (le rond à gauche coche, il ne glisse pas)
  await pg.mouse.move(vers.x + 40, vers.y + 10, { steps: 12 }); await pg.mouse.up(); await pg.waitForTimeout(900);
  verifier((await monde.base.un('qg_taches', 'id', 't4')).date === cible, `${L} TAC11 : la carte glissée a la date du jour visé`);
  verifier(monde.journal.some((a) => a.action === 'glisser' && a.id === 't4' && a.jour === cible), `${L} TAC11 : action glisser envoyée`);
  if (process.env.DEBUG8) console.log(JSON.stringify(monde.journal), await pg.evaluate(() => [document.body.className, document.querySelector(".h8-carte[data-id=t4]")?.outerHTML.slice(0, 200), [...document.querySelectorAll(".h8-col")].map((c) => c.dataset.jour + ":" + Math.round(c.getBoundingClientRect().x)).join(" ")]));
  // ECR26 : + Ajouter une carte
  await pg.click(`.h8-col[data-jour="${auj}"] [data-ajout]`); await pg.fill('.h8-form textarea', 'Carte inventée ajoutée'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(900);
  const nt = (await monde.base.lire('qg_taches')).find((t) => /Carte inventée ajoutée/i.test(t.titre));
  verifier(!!nt && nt.date === auj, `${L} ECR26 : carte ajoutée au jour de la colonne`);
  // ECR27, C97 : fiche à droite
  await pg.click('.h8-carte[data-id="t3"] .h8-t'); await pg.waitForSelector('.h8-fiche .h8-rub'); await pg.waitForTimeout(300);
  verifier(await pg.locator('.h8-fiche summary', { hasText: 'Sources' }).count() === 1, `${L} C97 : un seul lien « Sources » en bas`);
  verifier(await pg.locator('.h8-fiche [data-archiver]').isVisible(), `${L} ECR42 : bouton visible`);
  await pg.screenshot({ path: path.join(DOSSIER, `8jours-fiche-${vue.width}.png`) });
  // ECR25 : archiver depuis la fiche
  await pg.click('.h8-fiche [data-archiver]'); await pg.waitForTimeout(700);
  verifier((await monde.base.un('qg_taches', 'id', 't3')).statut === 'supprimee', `${L} ECR25 : archivée (rien de supprimé)`);
  // Résumé
  await pg.click('#h8-nav [data-aller="resume"]'); await pg.waitForSelector('.h8-table'); 
  verifier(await pg.locator('.h8-table tbody tr').count() === 5, `${L} ECR21 : 5 genres au Résumé`);
  await pg.screenshot({ path: path.join(DOSSIER, `resume-${vue.width}.png`) });
  verifier(!err.length, `${L} : aucune erreur JavaScript ${err.join(' | ')}`);
  await cx.close();
}
await b.close(); s.close();
console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); } else console.log('Tout est bon.');

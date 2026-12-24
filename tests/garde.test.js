// 04/12 : sauvegarde de la base (sans secrets) et alerte robot (bonnes pratiques 6.5, 6.3, 5.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pageSauvegarde, sansSecrets, texteAlerte, TABLES_SAUVEGARDE, PAGE } from '../api/_garde.js';

test('sauvegarde : jamais de jeton ni de mot de passe dans le fichier', async () => {
  const lignes = [{ cle: 'graph:jeton', valeur: { refresh_token: 'X' } }, { cle: 'fermeture:vues', valeur: { a: 1, access_token: 'Y' } }];
  const r = await pageSauvegarde('qg_etat', 0, async () => lignes);
  assert.equal(r.lignes.length, 1, 'ligne de jeton retirée entière');
  assert.equal(r.lignes[0].valeur.access_token, '[retiré]');
  assert.equal(r.lignes[0].valeur.a, 1);
  assert.equal(r.fin, true);
  assert.deepEqual(sansSecrets({ x: { password: 'p', ok: 2 } }), { x: { password: '[retiré]', ok: 2 } });
});

test('sauvegarde : pages de 1 000 lignes jusqu’à la fin ; table inconnue refusée', async () => {
  const vus = [];
  // 07/12 (2e relecture CON2) : lecture par clé croissante (« > dernier lu »), plus par position
  const r = await pageSauvegarde('qg_taches', 'id-41', async (t, debut, n, select, apres) => { vus.push([t, n, apres]); return Array.from({ length: n }, (_, i) => ({ id: 'id-' + (42 + i) })); });
  assert.deepEqual(vus[0], ['qg_taches', PAGE, 'id-41']);
  assert.deepEqual([r.fin, r.dernier], [false, 'id-' + (41 + PAGE)]);
  await assert.rejects(pageSauvegarde('qg_memoire', 0, async () => []), /table inconnue/);
  for (const t of ['qg_taches', 'qg_relances', 'qg_questions', 'qg_historique']) assert.ok(TABLES_SAUVEGARDE.includes(t));
});

test('action 73 : journal de banque compta sauvegardé (relevés avant lignes) ; page des relevés jamais coupée au milieu d’une empreinte', async () => {
  assert.ok(TABLES_SAUVEGARDE.indexOf('compta_releves') >= 0 && TABLES_SAUVEGARDE.indexOf('compta_releves') < TABLES_SAUVEGARDE.indexOf('compta_lignes'));
  const e = (/** @type {number} */ i) => String(i).padStart(64, '0');
  // page pleine dont les 2 dernières lignes ont la même empreinte (deux versions de lecteur) : ce groupe est relu à la page suivante
  const page = Array.from({ length: PAGE }, (_, i) => ({ empreinte: e(i < PAGE - 2 ? i : PAGE - 2), version_lecteur: 'v' + i }));
  const r = await pageSauvegarde('compta_releves', '', async () => Object.assign(page, { total: PAGE + 5 }), null);
  assert.equal(r.lignes.length, PAGE - 2); assert.equal(r.dernier, e(PAGE - 3)); assert.equal(r.fin, false);
  const fin = await pageSauvegarde('compta_releves', e(3), async () => [{ empreinte: e(4), version_lecteur: 'v' }], null);
  assert.equal(fin.fin, true); assert.equal(fin.dernier, e(4));
  await assert.rejects(pageSauvegarde('compta_releves', '', async () => Array.from({ length: PAGE }, (_, i) => ({ empreinte: e(1), version_lecteur: 'v' + i })), null), /même empreinte/);
});

test('alerte robot : une tâche claire, une seule par robot et par jour', () => {
  const a = texteAlerte({ robot: 'Tri des mails', lien: 'https://github.com/x/actions/runs/1', quand: '2026-12-04' });
  assert.match(a.titre, /Tri des mails.*réparer par Claude/);
  assert.equal(a.source_id, 'alerte:Tri des mails:2026-12-04');
  assert.ok(a.detail.length <= 200);
});

test('robots de garde présents : sauvegarde chaque nuit, surveillance des robots et de la mise en ligne', () => {
  const s = readFileSync(new URL('../.github/workflows/sauvegarde.yml', import.meta.url), 'utf8');
  assert.match(s, /cron:/); assert.match(s, /retention-days: 90/);
  // action 73 : le robot lit exactement les tables de la liste du code, dans le même ordre ; la restauration aussi
  assert.equal(s.match(/for T in (qg_taches[^;]*); do/)[1], TABLES_SAUVEGARDE.join(' '));
  const r = readFileSync(new URL('../scripts/restaurer-sauvegarde.sh', import.meta.url), 'utf8');
  assert.equal(r.match(/TABLES="([^"]*)"/)[1], TABLES_SAUVEGARDE.join(' '));
  const v = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.match(v, /\["failure","timed_out","startup_failure","cancelled"\]/); // coupures et contrôle après mise en ligne : tests/surveillance.test.js
  // chaque robot planifié est surveillé
  const noms = [...v.match(/workflows: \[(.*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const dir = new URL('../.github/workflows/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yml'))) {
    const y = readFileSync(new URL(f, dir), 'utf8');
    if (!/^\s*schedule:/m.test(y)) continue;
    const nom = y.match(/^name: (.*)$/m)[1].trim();
    // 07/12 : ou bien il prévient lui-même (étape « if: failure() » qui envoie l'alerte, et « if: success() » qui la ferme)
    const seul = /if: failure\(\)[\s\S]*quoi=alerte/.test(y) && /if: success\(\)[\s\S]*quoi=retabli/.test(y);
    assert.ok(noms.includes(nom) || seul, `robot planifié « ${nom} » (${f}) non surveillé`);
  }
});

test('contrôle de bout en bout : raté si une étape échoue ou ne tient plus dans les 60 s de Vercel ; plus de 20 s = « lente », signalée', async () => {
  const { bilanControle, TEMPS_REEL_MS, LIMITE_ETAPE_MS, controle, partiesControle } = await import('../api/_garde.js');
  assert.equal(bilanControle([{ nom: 'écran jour', ok: true, ms: 800 }]).ok, true);
  const b = bilanControle([{ nom: 'ce qui manque LMNP 2026', ok: true, ms: TEMPS_REEL_MS + 1 }, { nom: 'calculs FCI', ok: false, ms: 5, erreur: 'écart 0,02 €' }]);
  assert.equal(b.ok, false);
  assert.deepEqual(b.rates, ['calculs FCI : écart 0,02 €']);
  assert.deepEqual(b.lents, ['ce qui manque LMNP 2026 : lent (20 s, plus de 20 s)'], 'lenteur jamais muette');
  // 07/12 : coupée (ratée) seulement au-delà de 45 s, sous les 60 s de api/home.js (maxDuration)
  assert.equal(LIMITE_ETAPE_MS, 45000);
  const maxDuration = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).functions['api/home.js'].maxDuration;
  assert.ok(LIMITE_ETAPE_MS + 10000 <= maxDuration * 1000, 'une étape coupée laisse le temps de répondre avant Vercel');
  assert.deepEqual(bilanControle([{ nom: 'x', ok: true, ms: LIMITE_ETAPE_MS + 1 }]).rates, ['x : trop lent (45 s)']);
  assert.match(bilanControle([{ nom: 'ce qui manque participations', ok: false, ms: LIMITE_ETAPE_MS, erreur: 'trop lent (coupé à 45 s)' }]).rates[0], /coupé à 45 s/);
  // relecture du 07/12 : contrôle après mise en ligne (sans partie) : 20 s par étape, plus de 20 s = raté (comme avant)
  const apres = bilanControle([{ nom: 'ce qui manque LMNP 2026', ok: true, ms: TEMPS_REEL_MS + 1 }], { limite: TEMPS_REEL_MS });
  assert.equal(apres.ok, false); assert.deepEqual(apres.rates, ['ce qui manque LMNP 2026 : trop lent (20 s)']); assert.deepEqual(apres.lents, []);
  const gs = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  assert.match(gs, /limite = partie \? LIMITE_ETAPE_MS : TEMPS_REEL_MS/); assert.match(gs, /borne\(Promise\.resolve\(\)\.then\(fn\), Math\.min\(limite, finA - a\)\)/);
  assert.match(gs, /return bilanControle\(controles, \{ limite \}\);/);
  // 2e relecture du 07/12 : après mise en ligne aussi, les 7 parties (tout d'un coup = rouge à chaque mise en ligne)
  const sv = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(sv, /quoi=controle"/);
  assert.match(sv, /\|\| \{ TOUT=0; RATES=/); assert.match(sv, /if \[ "\$TOUT" = 1 \]; then bash scripts\/lire-qg\.sh[^\n]*quoi=retabli/);
  // 3e relecture : délai du job compté sur le pire cas, vérifications comprises (lues dans le yml)
  const job = sv.slice(sv.indexOf('  mise-en-ligne:'));
  const maxT = (re) => Number(job.match(re)[1]);
  const essais = job.match(/for essai in ([\d ]+); do/)[1].trim().split(' ').length;
  const verifs = (job.match(/\bverifier [/'"]/g) || []).length;
  const parties = job.match(/for P in ([\d ]+); do/)[1].trim().split(' ').length;
  assert.equal((job.match(/JWT=\$\(curl -sS -H/g) || []).length, 0, 'chaque appel de jeton a son --max-time');
  const attente = Number(job.match(/for tour in \$\(seq 1 (\d+)\)/)[1]) * (maxT(/timeout (\d+) gh api/) + maxT(/"\$tour" = \d+ \] \|\| sleep (\d+)/)); // 22/12 : Vercel
  const pire = maxT(/--max-time (\d+) "\$S\/"/) + attente + essais * verifs * maxT(/verifier\(\) \{[^\n]*--max-time (\d+)/) + (essais - 1) * maxT(/\[ \$ok = 1 \] && break; sleep (\d+)/)
    + parties * maxT(/--budget (\d+) --chemin "\/api\/home\?op=garde&quoi=controle&partie/) + maxT(/--budget (\d+) --data-urlencode "op=garde" --data-urlencode "quoi=retabli"/); // 22/12 : temps total de scripts/lire-qg.sh
  assert.equal(verifs, 6); assert.equal(essais, 3);
  assert.ok(maxT(/timeout-minutes: (\d+)\n(?: {4}env:\n(?: {6}.*\n)+)? {4}steps:[\s\S]*?- name: Vérifier l'appli en ligne/) * 60 >= pire, `délai du job ≥ pire cas (${pire} s)`);
  // 3e relecture : jamais deux contrôles après mise en ligne en même temps
  assert.match(job, /concurrency:\n\s+group: mise-en-ligne\n\s+cancel-in-progress: false/);
  // une partie par étape lourde : le robot de nuit appelle exactement toutes les parties ; partie inconnue = ratée
  const { SOCIETES } = await import('../api/_gestion.js');
  const n = partiesControle(Object.keys(SOCIETES).length);
  const c = readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  // 18/12 (étape 0 de docs/PLAN-RECONSTRUCTION.md) : les robots n'appellent plus que la partie 1 ; les parties compta restent au serveur
  const toutes = '1';
  assert.ok(n >= 2);
  assert.equal(c.match(/for P in ([\d ]+); do\n[^\n]*quoi=controle&partie/)[1].trim(), toutes);
  // 3e relecture : après mise en ligne aussi, mêmes parties
  const sv0 = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.equal(sv0.match(/for P in ([\d ]+); do\n[^\n]*quoi=controle&partie=\$P/)[1].trim(), toutes);
  const inconnue = await controle({ partie: n + 1 });
  assert.equal(inconnue.ok, false); assert.match(inconnue.rates[0], /partie inconnue/);
  const v = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.match(v, /quoi=controle/, 'contrôle lancé après chaque mise en ligne');
  assert.match(readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8'), /quoi=controle&partie/, 'et chaque nuit');
});

test('recette : une correction ne va dans l’appli de Franck (main) qu’après tous les tests réussis', () => {
  const r = readFileSync(new URL('../.github/workflows/recette.yml', import.meta.url), 'utf8');
  assert.match(r, /branches: \[recette\]/);
  assert.match(r, /needs: \[tests, ecrans\]/);
  assert.match(r, /run: npm test/);
  assert.match(r, /merge-base --is-ancestor origin\/main HEAD/);
  assert.match(r, /git push origin HEAD:main/);
  // C125 : main a bougé pendant les tests = fusion puis TOUS les tests relancés avant la mise en ligne (jamais un mélange non testé)
  const ml = r.slice(r.indexOf('mise-en-ligne:'));
  assert.ok(ml.indexOf('git merge --no-edit origin/main') > 0 && ml.indexOf('npm test') > ml.indexOf('git merge --no-edit origin/main') && ml.indexOf('git push origin HEAD:main') > ml.indexOf('npm test'), 'fusion, puis tests, puis mise en ligne');
  assert.match(readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8'), /'Recette \(tests avant mise en ligne\)'/);
});

test('07/12 lenteur de nuit : un dossier suivi dans un autre est pris dans la lecture du parent, même résultat (5 niveaux sous chacun)', async () => {
  const { lecturesDossiers, restreindreLecture, lireDossiers, SOCIETES, cheminsGroupe } = await import('../api/_gestion.js');
  const P = 'A/131.Othenys (SAS)', E = `${P}/Administratif`;
  const l = lecturesDossiers([P, E, 'B/215 - Banque', `${P}/Archive 2020/x`, 'C/1/2/3/4/5/6/7', 'C/1']);
  assert.deepEqual(l, [
    { chemin: P, niveaux: 6, dedans: [E] }, { chemin: 'B/215 - Banque', niveaux: 5, dedans: [] },
    { chemin: `${P}/Archive 2020/x`, niveaux: 5, dedans: [] }, // jamais lu par le parent (dossier « Archive » entre les deux)
    { chemin: 'C/1/2/3/4/5/6/7', niveaux: 5, dedans: [] }, // à 6 niveaux du parent : lu seul
    { chemin: 'C/1', niveaux: 5, dedans: [] }
  ]);
  // participations : 14 dossiers suivis, 7 lectures (les « Administratif » sont dans le dossier de leur société)
  const ch = [...new Set(SOCIETES.participations.groupes.flatMap((gr) => cheminsGroupe(gr, 2025, true)))];
  assert.equal(lecturesDossiers(ch).length, ch.filter((c) => !/\/Administratif$/.test(c)).length);
  for (const s of Object.keys(SOCIETES)) { const c = [...new Set(SOCIETES[s].groupes.flatMap((gr) => cheminsGroupe(gr, 2025, true)))]; assert.deepEqual(lecturesDossiers(c).flatMap((x) => [x.chemin, ...x.dedans]).sort(), [...c].sort(), `${s} : chaque dossier lu`); }
  // lecture du parent sur 6 niveaux → résultat de chacun sur 5 niveaux, comme une lecture à part
  const prof = (k) => Array.from({ length: k }, (_, i) => `n${i + 1}`).join('/');
  const dossiers = [P, E, ...[1, 2, 3, 4, 5, 6].map((k) => `${E}/${prof(k)}`), `${P}/${prof(6)}`, ...[1, 2, 3, 4, 5].map((k) => `${P}/${prof(k)}`)];
  const fichiers = dossiers.map((d, i) => ({ id: `f${i}`, nom: `f${i}.pdf`, dossier: d }));
  const lu = { fichiers, dossiers, absent: false };
  const parent = restreindreLecture(lu, P, P), enfant = restreindreLecture(lu, P, E);
  assert.ok(!parent.dossiers.includes(`${P}/${prof(6)}`) && parent.dossiers.includes(`${P}/${prof(5)}`), 'parent : 5 niveaux, pas 6');
  assert.ok(!parent.fichiers.some((f) => f.dossier === `${E}/${prof(5)}`), 'parent : Administratif/… à 6 niveaux exclu');
  assert.ok(enfant.dossiers.includes(`${E}/${prof(5)}`) && !enfant.dossiers.includes(`${E}/${prof(6)}`), 'enfant : 5 niveaux sous lui');
  assert.ok(enfant.fichiers.every((f) => f.dossier.startsWith(E)) && enfant.absent === false);
  assert.equal(restreindreLecture({ fichiers: [], dossiers: [P], absent: false }, P, E), null, 'sous-dossier pas retrouvé chez le parent : à relire seul, jamais « absent »');
  assert.equal(restreindreLecture({ fichiers: [], dossiers: [], absent: true }, P, E), null, 'parent absent : sous-dossier relu seul');
  assert.deepEqual(restreindreLecture({ fichiers: [], dossiers: [], absent: true }, P, P), { fichiers: [], dossiers: [], absent: true }, 'parent lui-même absent');
  assert.deepEqual(restreindreLecture({ fichiers: [], erreur: 'OneDrive ne répond pas' }, P, E), { fichiers: [], erreur: 'OneDrive ne répond pas' }, 'erreur du parent = erreur du sous-dossier (lecture incomplète dite)');
  // relecture du 07/12 (GRAVE) : sous-dossier écrit autrement sur OneDrive (majuscules, accents en NFD) : retrouvé, chemins
  // rendus comme une lecture à part (à partir du chemin suivi)
  const maj = restreindreLecture({ fichiers: [{ id: 'm', nom: 'statuts.pdf', dossier: `${P}/ADMINISTRATIF/2025` }], dossiers: [P, `${P}/ADMINISTRATIF`, `${P}/ADMINISTRATIF/2025`], absent: false }, P, E);
  assert.deepEqual(maj, { fichiers: [{ id: 'm', nom: 'statuts.pdf', dossier: `${E}/2025` }], dossiers: [E, `${E}/2025`], absent: false });
  const Q = 'B/Société', D = `${Q}/Comptabilité`, nfd = `${Q}/${'Comptabilité'.normalize('NFD')}`;
  assert.notEqual(nfd, D);
  const acc = restreindreLecture({ fichiers: [{ id: 'a', nom: 'bilan.pdf', dossier: nfd }], dossiers: [Q, nfd], absent: false }, Q, D);
  assert.deepEqual(acc, { fichiers: [{ id: 'a', nom: 'bilan.pdf', dossier: D }], dossiers: [D], absent: false });
  // lireDossiers : lu par le parent quand il y est (ADMINISTRATIF, accent NFD), relu seul sinon ; jamais « absent » conclu
  const appels = [];
  const arbre = {
    [P]: { fichiers: [{ id: 'x', nom: 'x.pdf', dossier: `${P}/ADMINISTRATIF` }], dossiers: [P, `${P}/ADMINISTRATIF`], absent: false },
    [Q]: { fichiers: [], dossiers: [Q], absent: false }, // « Comptabilité » pas vu chez le parent (droits, déplacé pendant la lecture)
    [D]: { fichiers: [{ id: 'y', nom: 'y.pdf', dossier: D }], dossiers: [D], absent: false }
  };
  const m = await lireDossiers([P, E, Q, D], async (c, o) => { appels.push([c, o.niveaux]); return arbre[c]; });
  assert.deepEqual(appels, [[P, 6], [Q, 6], [D, 5]], 'Administratif pris chez le parent ; Comptabilité introuvable chez le parent = relu seul');
  assert.deepEqual(m.get(E).fichiers.map((f) => f.dossier), [E]); assert.equal(m.get(D).absent, false); assert.deepEqual(m.get(D).fichiers.map((f) => f.id), ['y']);
  const panne = await lireDossiers([P, E], async () => { throw new Error('OneDrive ne répond pas'); });
  assert.deepEqual([...panne.values()].map((x) => x.erreur), ['OneDrive ne répond pas', 'OneDrive ne répond pas']);
  await assert.rejects(lireDossiers([P], async () => { throw Object.assign(new Error('Accès OneDrive refusé'), { reconnect: true }); }), /refusé/);
  const g = readFileSync(new URL('../api/_gestion.js', import.meta.url), 'utf8');
  assert.match(g, /lireDossiers\(chemins, \(ch, o\) => fichiersDe\(at, ch, o\)\)/);
  assert.match(readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), /d\.niveau < niveaux && !\/archive\/i/);
});

test('07/12 papiers : 2 sociétés à la fois, limite de temps (ok: false), suites en échec = ok: false ; OneDrive 429 : attente suivie, 5 s au plus', async () => {
  const { papiers, erreursSuites, LIMITE_PAPIERS_MS } = await import('../api/_garde.js');
  const garde = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  const i = garde.indexOf('async function papiersSansLimite(');
  assert.match(garde.slice(i, i + 2500), /for \(let i = 0; i < ids\.length; i \+= 2\) etats\.push\(\.\.\.await Promise\.all\(ids\.slice\(i, i \+ 2\)\.map\(\(s\) => etatGestion\(at, \{ societe: s, an \}\)\)\)\);/);
  // limite de temps : sous les 55 s du filet de api/_lib.js, réponse ok: false lisible au lieu de la coupure de Vercel
  assert.ok(LIMITE_PAPIERS_MS < 55000);
  const lent = await papiers({ annee: 2026, limite: 20, faire: () => new Promise((ok) => setTimeout(() => ok({ ok: true }), 300)) });
  assert.equal(lent.ok, false); assert.match(lent.erreur, /papiers 2026 : trop lent/);
  assert.deepEqual(await papiers({ annee: 2026, limite: 1000, faire: async () => ({ ok: true, papiers: 0 }) }), { ok: true, papiers: 0 });
  // suites : une seule en échec = ok: false avec son erreur
  assert.deepEqual(erreursSuites({ demandes: { brouillons: 2, erreurs: [] }, boite: null, rien_en_trop: { erreur: 'OneDrive 503' }, versions: { erreur: 'registre illisible' } }), ['rien_en_trop : OneDrive 503', 'versions : registre illisible']);
  assert.deepEqual(erreursSuites({ demandes: { erreurs: [] }, boite: { posees: 0, erreurs: [] }, rien_en_trop: { manque: 'pointage 2026 pas encore déposé' }, versions: {} }), [], 'manque (à venir) et listes vides : pas une panne');
  // 2e relecture du 07/12 (GRAVE) : pannes rangées dans « erreurs » ou un niveau plus bas : lues aussi
  assert.deepEqual(erreursSuites({ demandes: { brouillons: 0, erreurs: ['connexion Outlook indisponible : brouillons non préparés'] } }), ['demandes : connexion Outlook indisponible : brouillons non préparés']);
  assert.deepEqual(erreursSuites({
    boite: { posees: 1, erreurs: ['FCI : base 503'] },
    rien_en_trop: { compte: {}, questions: { posees: 0, erreurs: ['question refusée'] }, erreurs: ['PayPal : relevé illisible'] },
    versions: { 'lmnp:2026': { erreur: 'décisions illisibles' }, 'fci:2025': { confirmees: 1 }, alertes: { erreur: 'base 500' } }
  }), ['boite : FCI : base 503', 'rien_en_trop : PayPal : relevé illisible', 'rien_en_trop › questions : question refusée', 'versions › lmnp:2026 : décisions illisibles', 'versions › alertes : base 500']);
  // réponse de papiers() avec { erreurs: ['connexion Outlook indisponible'] } dans les demandes : ok: false
  const pi = garde.indexOf('const erreurs = erreursSuites(');
  const fin = new Function('erreursSuites', 'taches', 'seules', 'boite', 'rien', 'versions', 'liste', 'trancher', 'aToi', garde.slice(pi, garde.indexOf('\n}', pi)).replace(/^\s*\/\/.*$/gm, ''));
  const rep = fin(erreursSuites, { erreurs: [] }, { erreurs: ['connexion Outlook indisponible'] }, {}, null, null, [], [], null);
  // D321 : panne de la demande des sociétés = ok: false
  assert.equal(fin(erreursSuites, { erreurs: [] }, { erreurs: [] }, {}, null, null, [], [], { erreur: 'À toi (papiers, sociétés) : base 503' }).ok, false);
  assert.equal(rep.ok, false); assert.deepEqual(rep.erreurs, ['demandes : connexion Outlook indisponible']);
  assert.equal(fin(erreursSuites, { erreurs: [] }, { erreurs: [] }, {}, null, null, [], []).ok, true);
  assert.equal(fin(erreursSuites, { erreurs: ['cœur de Mon QG éteint : tâche « x » non créée'] }, { erreurs: [] }, {}, null, null, [], []).ok, false, 'tâche non créée : ok: false');
  assert.match(garde, /const erreurs = erreursSuites\(\{ taches, demandes: seules, boite, rien_en_trop: rien, versions, a_toi: aToi \}\);\n\s+return \{ ok: !erreurs\.length,/);
  const y = readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /quoi=papiers/, '18/12 : étape « papiers » coupée des contrôles de nuit (plan de reconstruction, étape 0)');
  // OneDrive qui demande d'attendre : délai suivi (5 s au plus), aucune attente après le dernier essai
  const { g } = await import('../api/_jsonsur.js');
  const avant = globalThis.fetch, st = globalThis.setTimeout;
  let attentes = [], n = 0;
  globalThis.setTimeout = /** @type {any} */ ((f, ms) => { attentes.push(ms); return st(f, 0); });
  try {
    globalThis.fetch = /** @type {any} */ (async () => (++n < 3 ? { status: 429, ok: false, headers: new Headers({ 'retry-after': n === 1 ? '2' : '30' }) } : { status: 200, ok: true, headers: new Headers(), json: async () => ({ v: 1 }) }));
    assert.deepEqual(await g('jeton', '/me/drive/x'), { v: 1 });
    assert.deepEqual(attentes, [2000, 5000]);
    attentes = []; n = 0;
    globalThis.fetch = /** @type {any} */ (async () => { n++; return { status: 503, ok: false, headers: new Headers() }; });
    await assert.rejects(g('jeton', '/me/drive/x'), /OneDrive ne répond pas/);
    assert.deepEqual([n, attentes], [3, [600, 1200]], '3 essais, 2 attentes : rien après le dernier');
  } finally { globalThis.fetch = avant; globalThis.setTimeout = st; }
});

test('2e relecture du 07/12 : papiers() arrêté avant chaque étape qui écrit quand l’heure de fin est passée (rien écrit derrière la réponse)', async () => {
  const { avantEcriture, MARGE_ECRITURE_MS, papiers } = await import('../api/_garde.js');
  avantEcriture(Date.now() + MARGE_ECRITURE_MS + 1000)('tâche des papiers'); // encore le temps : rien
  assert.throws(() => avantEcriture(Date.now() + MARGE_ECRITURE_MS - 1)('brouillons de demande'), /temps dépassé avant « brouillons de demande » : arrêté, rien écrit de plus/);
  // l'heure de fin passée au travail est celle de la limite
  let vu = 0; const t0 = Date.now();
  await papiers({ annee: 2026, limite: 5000, faire: async (o) => { vu = o.finA; return { ok: true }; } });
  assert.ok(vu >= t0 + 5000 && vu <= Date.now() + 5000);
  // chaque écriture de papiersSansLimite est précédée du contrôle
  const g = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  const corps = g.slice(g.indexOf('async function papiersSansLimite('), g.indexOf('async function questionsBoiteNuit('));
  for (const [ecrit, etape] of [['tacheGarde(textePapiers', 'tâche des papiers'], ['tacheGarde(texteATrancher', 'tâche à trancher'], ['tacheGarde(t, t.date', 'tâches annuelles'], ['demandesSeules(etats', 'brouillons de demande'], ['rienEnTropNuit(an', 'rien en trop']]) { // 07/12 (point 2) : boîte sortie dans boiteNuit (étape légère)
    const i = corps.indexOf(ecrit), j = corps.lastIndexOf(`avant('${etape}')`, i);
    assert.ok(i > 0 && j > 0 && j < i, `contrôle de l'heure avant ${etape}`);
  }
});

test('3e relecture du 07/12 : tâche de garde en échec ou cœur inactif = erreur rendue, lue par erreursSuites (plus de faux vert)', async () => {
  const { tacheGarde, erreursSuites, gardee, avantEcriture, MARGE_ECRITURE_MS } = await import('../api/_garde.js');
  const t = { titre: '2025 : 3 papiers à demander', detail: 'x', source_id: 'papiers:2025:2026-12-07' };
  assert.match((await tacheGarde(t, '2026-12-07', { actif: () => false })).erreur, /cœur de Mon QG éteint : tâche « 2025 : 3 papiers à demander » non créée/);
  const casse = { creerTache: async () => { throw new Error('base 503'); }, base: { lire: async () => [], modifier: async () => {} } };
  assert.match((await tacheGarde(t, '2026-12-07', { actif: () => true, coeur: casse })).erreur, /non créée : base 503/);
  const notes = [];
  const bon = { creerTache: async () => ({ action: 'cree', tache: { id: 1 } }), base: { lire: async () => [], modifier: async (tb, id, p) => { notes.push(p); } } };
  assert.deepEqual(await tacheGarde(t, '2026-12-07', { actif: () => true, coeur: bon, copier: async () => ({ id: 'n1' }) }), { action: 'cree' });
  assert.deepEqual(notes, [{ notion_id: 'n1' }]);
  assert.deepEqual(erreursSuites({ taches: { erreurs: ['cœur de Mon QG éteint : tâche « x » non créée'] } }), ['taches : cœur de Mon QG éteint : tâche « x » non créée']);
  const g = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  assert.match(g, /noter\(await tacheGarde\(textePapiers/); assert.match(g, /noter\(await tacheGarde\(texteATrancher/); assert.match(g, /noter\(await tacheGarde\(t, t\.date/);
  assert.match(g, /erreursSuites\(\{ taches, demandes: seules/);
  assert.match(g, /tache: async \(t\) => \{ const r = await tacheGarde\(t, quand\); if \(r\.erreur\) throw new Error\(r\.erreur\)/, 'tâche 2072 en échec : dite');
  // écritures gardées (boîte) : contrôle juste avant l'appel, rien appelé après l'heure de fin
  const appels = [];
  const poser = gardee(avantEcriture(Date.now() + MARGE_ECRITURE_MS + 20), 'question de la boîte', async (q) => { appels.push(q); });
  await poser('a');
  await new Promise((ok) => setTimeout(ok, 40)); // étape lente entre deux questions
  await assert.rejects(poser('b'), /temps dépassé avant « question de la boîte »/);
  assert.deepEqual(appels, ['a']); assert.equal(gardee(() => {}, 'x', null), null);
  assert.match(g, /poserQuestionsBoite\(etats, an, \{ poser: gardee\(avant, 'question de la boîte'/);
  assert.match(g, /rienEnTropNuit\(an, \{ at, avant \}\)/); assert.match(g, /demandesSeules\(etats, quand, an === y - 1, avant\)/); assert.match(g, /questionsBoiteNuit\(\[etat\], an, avantEcriture\(finA\), etat\.fiches\)/);
});

test('action 73 (relecture A-0 G1, M1) : libellé de banque à forme de secret non bloquant dans le journal compta, bloquant ailleurs ; lignes sans relevé écartées', async () => {
  const { mkdtempSync, writeFileSync: ecrire } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { spawnSync } = await import('node:child_process');
  const ligne = JSON.stringify({ id: 1, libelle: 'FRAIS CODE SECRET REEDITION' }) + '\n'; // inventé
  const d1 = mkdtempSync(tmpdir() + '/sv-');
  ecrire(d1 + '/compta_lignes.jsonl', ligne);
  const r1 = spawnSync(process.execPath, ['scripts/verifier-secrets.mjs', d1], { encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stderr); assert.match(r1.stdout, /copie exacte, non bloquant/);
  const d2 = mkdtempSync(tmpdir() + '/sv-');
  ecrire(d2 + '/qg_taches.jsonl', ligne);
  assert.equal(spawnSync(process.execPath, ['scripts/verifier-secrets.mjs', d2], { encoding: 'utf8' }).status, 1);
  const s = readFileSync(new URL('../.github/workflows/sauvegarde.yml', import.meta.url), 'utf8');
  assert.match(s, /select\(\$s\[\.releve \+ "\|" \+ \.version_lecteur\]\)' sauvegarde\/compta_lignes\.jsonl/);
  // le filtre du robot, lancé pour de vrai (relecture A-0 F-C) : ligne sans son relevé (autre empreinte ou autre version) écartée
  const filtre = /** @type {RegExpMatchArray} */ (s.match(/jq -c --slurpfile r sauvegarde\/compta_releves\.jsonl '([^']+)'/))[1];
  const d3 = mkdtempSync(tmpdir() + '/sv-');
  ecrire(d3 + '/r.jsonl', JSON.stringify({ empreinte: 'a', version_lecteur: 'v' }) + '\n');
  ecrire(d3 + '/l.jsonl', [{ id: 1, releve: 'a', version_lecteur: 'v' }, { id: 2, releve: 'b', version_lecteur: 'v' }, { id: 3, releve: 'a', version_lecteur: 'w' }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const r3 = spawnSync('jq', ['-c', '--slurpfile', 'r', d3 + '/r.jsonl', filtre, d3 + '/l.jsonl'], { encoding: 'utf8' });
  assert.equal(r3.status, 0, r3.stderr);
  assert.deepEqual(r3.stdout.trim().split('\n').map((x) => JSON.parse(x).id), [1]);
});

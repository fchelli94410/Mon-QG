// SEC1 (lot 3, 05/12/2026 ; spécifications techniques ST1, ST3, ST6) : les interdits sont bloqués par le code, pas par un texte.
// ST1 : aucun appel à impots.gouv, aucun envoi de mail, aucune API de paiement dans api/, robots/, scripts/. Plus aucune
//   exception depuis RET2 (09/12/2026, C84) : le bouton « Envoyer » (api/_direct.js envoyerReponse) est retiré.
// ST3 : le garde-fou « avant commande » (.claude/hooks/interdits.sh) refuse un envoi sur main, une écriture Supabase directe,
//   une suppression OneDrive. ST6 : aucun mot de passe impots.gouv ou FranceConnect dans le code ou la configuration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lignesDeCode } from './aide-code.js';

const racine = new URL('../', import.meta.url);
const fichiers = (dir) => readdirSync(new URL(dir, racine)).flatMap((n) => {
  const p = `${dir}/${n}`;
  if (statSync(new URL(p, racine)).isDirectory()) return n === 'node_modules' ? [] : fichiers(p);
  return /\.(m?js|ya?ml|sh|json)$/.test(n) ? [p] : [];
});
const code = ['api', 'robots', 'scripts'].flatMap(fichiers).map((p) => ({ p, t: readFileSync(new URL(p, racine), 'utf8') }));

test('ST1 : aucun appel réseau vers impots.gouv (lien affiché seulement)', () => {
  const appels = code.filter(({ t }) => /(fetch|request|goto|axios\.\w+)\(\s*[`'"][^`'"]*impots\.gouv/i.test(t)).map((x) => x.p);
  assert.deepEqual(appels, []);
});

test('ST1 : aucun envoi de mail (RET2 : le bouton « Envoyer » est retiré, plus aucune exception)', () => {
  const envois = code.filter(({ t }) => /\/sendMail\b|\/send[`'"]|\/send\?|\/send`/.test(t)).map((x) => x.p);
  assert.deepEqual(envois, []);
  assert.deepEqual(code.filter(({ p, t }) => lignesDeCode(p, t).some((l) => /envoyerReponse|getSendToken|Mail\.Send/.test(l))).map((x) => x.p), [],'ni fonction d’envoi, ni jeton, ni droit Mail.Send');
});

// RET2 (09/12/2026, C84, G44) : réponses préparées par Claude retirées. « Workflow et ops absents ; tâche présente » :
// un mail qui demande une réponse donne toujours une tâche à l'utilisateur (tacheDuMail), avec « Préparer la réponse ».
test('RET2 : robot mails-claude et ops amails / reponses / secours-mails absents ; la tâche du mail reste', async () => {
  const lire = (p) => readFileSync(new URL(p, racine), 'utf8');
  const existe = (p) => { try { statSync(new URL(p, racine)); return true; } catch { return false; } };
  assert.ok(!existe('.github/workflows/mails-claude.yml'), 'robot mails-claude retiré');
  assert.ok(!existe('api/_dicte.js'), '« Dicter la réponse » retiré (dépendait du brouillon de la réponse préparée)');
  // aucun appelant : robots GitHub, routes, écrans, outils du connecteur, robots, réglages et skills de Claude Code, tests
  // (sauf ce test, qui cite les noms). Les .zip de skills-a-installer ne sont pas ouverts (seuls les fichiers texte sont lus).
  const texte = (dir) => readdirSync(new URL(dir, racine)).flatMap((n) => {
    const p = `${dir}/${n}`;
    if (statSync(new URL(p, racine)).isDirectory()) return n === 'node_modules' ? [] : texte(p);
    return /\.(m?js|ya?ml|sh|json|md)$/.test(n) ? [p] : [];
  });
  const tousFichiers = [...['.github', 'api', 'public', 'robots', 'scripts'].flatMap(fichiers), ...['.claude', 'skills-a-installer', 'tests'].flatMap(texte)]
    .filter((p) => !['api/home.js', 'api/_lib.js', 'tests/interdits.test.js'].includes(p));
  // partie « code » seulement (commentaires retirés, tests/aide-code.js) : un commentaire qui raconte le retrait ne compte pas ;
  // un .md est lu en entier (pas de commentaires)
  const CIRCUIT = /claude-mails|claude-reponses|op=amails|op=reponses\b|op=secours-mails|mails-claude/;
  const appels = tousFichiers.filter((p) => (/\.md$/.test(p) ? lire(p).split(/\r?\n/) : lignesDeCode(p, lire(p))).some((l) => CIRCUIT.test(l)));
  assert.ok(tousFichiers.some((p) => p.startsWith('.claude/')) && tousFichiers.some((p) => p.startsWith('tests/')), '.claude et tests lus');
  assert.deepEqual(appels, [], 'plus rien n’appelle le circuit');
  const v = JSON.parse(lire('vercel.json'));
  assert.deepEqual(v.rewrites.filter((r) => /op=(amails|reponses|secours-mails)\b/.test(r.destination)), [], 'routes /api/claude-mails et /api/claude-reponses retirées');
  // api/home.js est gelé (X-2, AG-X) : ses ops répondent vide, sans rien lire ni écrire
  const d = await import('../api/_direct.js');
  const sec = await import('../api/_secours.js');
  const vrai = globalThis.fetch; let appelsReseau = 0;
  globalThis.fetch = async () => { appelsReseau++; throw new Error('aucun appel attendu'); };
  try {
    assert.deepEqual(await d.mailsPourClaude('jeton'), []);
    assert.equal(await d.enregistrerReponses('jeton', [{ rowId: 'x', reponse: 'Bonjour' }]), 0);
    assert.deepEqual(await sec.reponsesSecours('jeton'), { mails: 0, faits: 0, retire: 'RET2' });
    assert.equal(await d.reveillerClaude(), 'aucun robot nommé', 'plus de robot réveillé par défaut');
  } finally { globalThis.fetch = vrai; }
  assert.equal(appelsReseau, 0);
  for (const n of ['lireBrouillon', 'ecrireBrouillon', 'envoyerReponse', 'enHtml']) assert.equal(d[n], undefined, n + ' retiré');
  assert.doesNotMatch(lire('api/_tri.js'), /reveillerClaude/, 'le tri ne réveille plus Claude pour préparer les réponses');
  // tâche présente : le tri donne une tâche à chaque mail qui demande une action, et la tâche offre « Préparer la réponse »
  assert.match(lire('api/_tri.js'), /await tacheDuMail\(m, x\.question, x\.limite \|\| null, x\.pourquoi\)/);
  assert.match(lire('api/_mailtache.js'), /export async function tacheDuMail\(m, action, limite = null, pourquoi = ''\)/);
  assert.match(lire('public/jour.js'), /\['brouillon_reponse', 'Préparer la réponse \(brouillon\)'\]/);
  assert.match(lire('api/_coeur/api.js'), /Préparer la réponse \(brouillon\)/);
  assert.match(lire('api/_coeur/relanceBrouillon.js'), /Préparer la réponse \(brouillon\)/);
});

test('ST1 : aucune API de paiement', () => {
  const pay = code.filter(({ t }) => /api\.stripe\.com|api(-m)?\.paypal\.com\/v\d|gocardless|lydia-app|\/payments\b.*method:\s*['"]POST/i.test(t)).map((x) => x.p);
  assert.deepEqual(pay, []);
});

test('ST6 : aucun mot de passe impots.gouv ou FranceConnect écrit dans le code ou la configuration', () => {
  const tout = [...code, ...fichiers('config').map((p) => ({ p, t: readFileSync(new URL(p, racine), 'utf8') }))];
  const fautifs = tout.filter(({ t }) => /(impots|franceconnect|dgfip)[^\n]{0,40}(mot.de.passe|password|mdp)\s*[:=]\s*['"][^'"\s]{4,}/i.test(t)).map((x) => x.p);
  assert.deepEqual(fautifs, []);
});

test('ST3 : le garde-fou refuse l’envoi sur main, l’écriture Supabase directe, la suppression OneDrive ; laisse passer le reste', () => {
  const s = JSON.parse(readFileSync(new URL('.claude/settings.json', racine), 'utf8'));
  assert.ok(JSON.stringify(s.hooks.PreToolUse || []).includes('interdits.sh'), 'garde-fou branché avant chaque commande');
  // jq lit la commande : sans lui, le garde-fou laisse tout passer (code 0). Échec clair plutôt que « 0 !== 2 » (lot 1a, F5).
  const jq = spawnSync('bash', ['-c', 'command -v jq'], { cwd: racine });
  if (jq.status !== 0) assert.fail('jq absent : .claude/hooks/interdits.sh ne peut pas lire la commande et laisse tout passer ; installer jq (présent sur les machines ubuntu-latest de GitHub)');
  const juge = (c) => spawnSync('bash', ['.claude/hooks/interdits.sh'], { cwd: racine, input: JSON.stringify({ tool_input: { command: c } }) }).status;
  const M = 'ma' + 'in';
  for (const c of [`git push origin HEAD:${M}`, `git push -q origin ${M}`, `git -C x push origin ${M}`, `git fetch && git push origin refs/heads/${M}`,
    'curl -X POST https://x.supabase.co/rest/v1/qg_etat -d {}', 'curl -X DELETE https://graph.microsoft.com/v1.0/me/drive/items/1']) assert.equal(juge(c), 2, c);
  for (const c of [`git fetch -q origin ${M} && git push -q origin HEAD:recette`, 'git push -u origin claude/x', 'curl https://x.supabase.co/rest/v1/qg_etat?select=*', 'npm test', `git log origin/${M}`]) assert.equal(juge(c), 0, c);
});

// ——— Lot 1a (07/12/2026, plan de tests RA-6 ; cahier SEC1, SEC2 ; spec technique § 10) : interdits étendus.
// Lecture : partie « code » de chaque ligne (commentaires retirés hors chaînes, tests/aide-code.js) ; un commentaire qui
// parle d'un envoi ou d'une suppression ne compte pas, un texte entre guillemets compte. Un interdit vaut pour toute
// l'appli : compta comprise (lecture seule). Dans un .bat, les variables « set "X=…" » du fichier sont remplacées avant
// la recherche (un chemin %C% qui vaut « …OneDrive…\00 - Claude » est vu comme tel).
// NON COUVERT (dit ici pour la relecture) :
//  - une adresse, une méthode ou un nom fabriqué par morceaux ('DEL' + 'ETE', '/se' + 'nd', `${verbe}`) ; un verbe en
//    variable est relevé par le second filet (method: variable), pas sa valeur ;
//  - un déplacement vers une destination en variable (api/_tri_boite.js deplacer : seules les destinations écrites
//    'deleteditems' sont relevées) ;
//  - la corbeille Notion appelée par fetch avec un corps fabriqué ailleurs (seuls in_trash: true et
//    notion(…, 'PATCH', { archived: true }) écrits sur la ligne sont vus) ;
//  - un .delete(clé) sur une Map, un Set, des URLSearchParams, un FormData ou des Headers déclarés « X = new … » dans le
//    même fichier, sur « .headers » (Headers de fetch) ou sur les 2 cas nommés de MEMOIRE_PROGRAMME (fichier + nom) ; un
//    autre objet du même nom passerait ;
//  - dans un .bat, seules les variables « set "X=…" » entre guillemets sont lues ; les variables PowerShell ($x) ne sont
//    pas résolues ;
//  - les clics des robots du navigateur sur un bouton « Supprimer », « Envoyer » ou « Payer » d'un site ;
//  - les fichiers effacés hors du dossier OneDrive (temporaires du PC et des robots GitHub : rm, rmSync, del, Remove-Item,
//    unlink, os.remove en Python).
const EXT_CODE = /\.(m?js|cjs|ts|html?|svg|css|ya?ml|sh|json|py|bat|cmd|ps1|webmanifest|sql|mts|cts|jsx|tsx|psm1|vbs)$/i;
const SANS = new Set(['node_modules', '__pycache__', '.git']);
const existe = (p) => { try { statSync(new URL(p, racine)); return true; } catch { return false; } };
const arbre = (dir) => {
  const u = new URL(dir, racine);
  if (!statSync(u).isDirectory()) return EXT_CODE.test(dir) ? [dir] : [];
  return readdirSync(u).filter((n) => !SANS.has(n)).flatMap((n) => arbre(`${dir}/${n}`));
};
// Périmètre de SEC1 : chaque dossier doit exister, avec un plancher (valeurs du 07/12 moins ~10 %) et un fichier témoin.
const DOSSIERS = {
  api: { plancher: 158, temoin: 'api/_direct.js' }, robots: { plancher: 10, temoin: 'robots/commun.mjs' },
  scripts: { plancher: 7, temoin: 'scripts/mesure-rapprochement.mjs' }, public: { plancher: 36, temoin: 'public/index.html' },
  '.github': { plancher: 17, temoin: '.github/workflows/recette.yml' }, outils: { plancher: 1, temoin: 'outils/lien-outlook-pc.bat' },
  pc: { plancher: 21, temoin: 'pc/veilleur.bat' }, '.claude/hooks': { plancher: 2, temoin: '.claude/hooks/interdits.sh' },
  compta: { plancher: 3, temoin: 'compta/preuves/releves.js' }, // 18/12 : programmes de preuve du plan de reconstruction
  supabase: { plancher: 3, temoin: 'supabase/functions/sauvegarde/relais.js' }, // 22/12/2026 : relais de la sauvegarde de nuit (lecture seule)
};
const FICHIERS_SEULS = ['vercel.json', 'render.yaml', 'package.json', 'eslint.config.js', 'tsconfig.json'];
const SQL_DOCS = () => readdirSync(new URL('docs', racine)).filter((n) => /\.sql$/i.test(n)).map((n) => `docs/${n}`); // structure de la base
const OPTIONNELS = ['.githooks']; // absent au 07/12 ; lu s'il apparaît
// Entrées de la racine laissées hors de SEC1, avec leur raison : toute autre entrée fait échouer (un dossier retiré du
// périmètre se voit).
const RACINE_HORS = {
  '.git': 'historique', node_modules: 'dépendances', tests: 'tests', docs: 'documents (sauf docs/*.sql, lus)', reports: 'documents',
  research_notes: 'documents', config: 'réglages (lus par SEC2)', '.claude': 'réglages de Claude Code (sauf .claude/hooks, lu)',
  'CLAUDE.md': 'document', 'README.md': 'document', 'package-lock.json': 'généré par npm', '.gitignore': 'réglage de git', '.codegraph': 'index du code (C182), jamais versionné', 'graphify-out': 'carte du code (C182), jamais versionnée',
  'skills-a-installer': 'skills de Claude à installer (fichiers zip, pas du code de l’appli ; arrivé avec main le 08/12)',
};
const tout = [...Object.keys(DOSSIERS), ...FICHIERS_SEULS, ...OPTIONNELS.filter(existe)].filter(existe).flatMap(arbre)
  .concat(SQL_DOCS()).sort();

// Variables d'un .bat (set "X=…"), remplacées dans chaque ligne avant la recherche.
const avecVariables = (p, lignes) => {
  if (!/\.(bat|cmd)$/i.test(p)) return lignes;
  const v = {};
  for (const l of lignes) for (const m of l.matchAll(/\bset\s+"(\w+)=([^"]*)"/gi)) v[m[1].toUpperCase()] = m[2];
  const remplacer = (s) => { for (let k = 0; k < 4; k++) s = s.replace(/%(\w+)%/g, (x, n) => (v[n.toUpperCase()] ?? x)); return s; };
  return lignes.map(remplacer);
};
const collections = (texte) => new Set([...texte.matchAll(/([\w$]+)\s*=\s*new\s+(?:(?:Weak)?(?:Map|Set)|URLSearchParams|FormData|Headers)\b/g)].map((m) => m[1]));
const LUS = new Map();
const lire = (p) => {
  if (!LUS.has(p)) {
    const texte = readFileSync(new URL(p, racine), 'utf8');
    const code = lignesDeCode(p, texte);
    LUS.set(p, { p, code, cherche: avecVariables(p, code), collections: collections(texte) });
  }
  return LUS.get(p);
};
// Un motif = [nom, expression, garder?] ; garder(m, ctx) écarte une trouvaille (Map du programme…). Les trouvailles qui se
// chevauchent comptent pour une : occ = nombre d'appels distincts sur la ligne.
const trouvailles = (l, motifs, ctx) => {
  const t = [];
  for (const [nom, re, garder] of motifs) {
    for (const m of l.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) {
      if (!garder || garder(m, ctx)) t.push({ nom, de: m.index, a: m.index + Math.max(1, m[0].length) });
    }
  }
  t.sort((x, y) => x.de - y.de);
  let occ = 0; let fin = -1;
  for (const x of t) { if (x.de >= fin) occ++; fin = Math.max(fin, x.a); }
  return { regles: [...new Set(t.map((x) => x.nom))], occ };
};
const releve = (fichiersVus, motifs) => fichiersVus.flatMap((p) => {
  const f = lire(p);
  return f.cherche.flatMap((l, i) => {
    const { regles, occ } = trouvailles(l, motifs, f);
    return occ ? [{ p, n: i + 1, code: f.code[i].trim(), regles, occ }] : [];
  });
});
// Confronte un relevé à une liste fermée { fichier, motif, n, source } : chaque appel trouvé correspond à une entrée (même
// fichier, motif trouvé dans la ligne), chaque entrée trouve exactement n lignes, et une ligne permise ne porte qu'UN appel.
const confronter = (trouves, liste) => {
  const erreurs = [];
  const compte = new Map(liste.map((e) => [e, 0]));
  for (const t of trouves) {
    const e = liste.find((x) => x.fichier === t.p && x.motif.test(t.code));
    if (!e) { erreurs.push(`${t.p}:${t.n} (${t.regles.join(', ')}) hors liste fermée : ${t.code.slice(0, 140)}`); continue; }
    compte.set(e, compte.get(e) + 1);
    if (t.occ !== 1) erreurs.push(`${t.p}:${t.n} : ligne permise mais ${t.occ} appels (${t.regles.join(', ')}) ; un seul permis par ligne`);
  }
  for (const [e, c] of compte) if (c !== e.n) erreurs.push(`${e.fichier} « ${e.motif.source.slice(0, 60)} » : ${c} ligne(s) trouvée(s), ${e.n} attendue(s) (${e.source})`);
  return erreurs;
};
const figer = (liste) => liste.map((e) => `${e.fichier} × ${e.n}`).sort();
const somme = (liste) => liste.reduce((s, e) => s + e.n, 0);

test('lot 1a : le périmètre de SEC1 est classé depuis la racine ; chaque dossier existe, a son plancher et son témoin', () => {
  const inclus = new Set([...Object.keys(DOSSIERS).map((d) => d.split('/')[0]), ...FICHIERS_SEULS, ...OPTIONNELS]);
  const nonClasses = readdirSync(racine).filter((n) => !inclus.has(n) && !RACINE_HORS[n]);
  assert.deepEqual(nonClasses, [], 'entrée de la racine ni lue ni écartée avec sa raison');
  for (const [d, { plancher, temoin }] of Object.entries(DOSSIERS)) {
    assert.ok(existe(d), `${d} existe`);
    const n = tout.filter((p) => p.startsWith(d + '/')).length;
    assert.ok(n >= plancher, `${d} : ${n} fichiers lus, plancher ${plancher}`);
    assert.ok(tout.includes(temoin), `${d} : témoin ${temoin} lu`);
  }
  for (const f of FICHIERS_SEULS) assert.ok(tout.includes(f), f);
  assert.ok(SQL_DOCS().length >= 3 && tout.includes('docs/schema-coeur.sql'), 'docs/*.sql lus');
});

// ——— SEC1, envoi. Liste fermée, vide depuis RET2 (09/12/2026, C84) : le bouton « Envoyer » (api/_direct.js
// envoyerReponse) est retiré ; Mon QG n'envoie plus aucun mail.
// Un rendez-vous avec invités est un envoi (Outlook envoie l'invitation) : l'écriture de « attendees » est relevée, sa
// lecture ($select=…,attendees ; e.attendees || []) reste permise.
const ENVOI = [
  ['sendMail', /sendMail\b/i], // Graph /me/sendMail, nodemailer sendMail
  ['/send', /\/send(?![\w-])/], // Graph /me/messages/{id}/send (envoi d'un brouillon)
  ['/reply /forward', /\/(reply|replyAll|forward)(?![\w-])/i], // Graph : répond ou transfère tout de suite (createReply = brouillon, permis)
  ['send_message', /send_?message|send_?draft|outlook_send/i], // outils de connecteurs qui envoient
  ['service d’envoi', /nodemailer|\bsmtps?:\/\/|\bsmtp\.[a-z]|api\.(sendgrid|mailgun|resend|postmarkapp|brevo|sendinblue)\.|gmail\.users\.(messages|drafts)\.send/i],
  ['invitation', /\battendees\b\s*[:=](?!=)|\.attendees\s*=(?!=)/],
];
/** @type {{ fichier: string, motif: RegExp, n: number, source: string }[]} */
const ENVOIS_PERMIS = []; // vide depuis RET2 (invitations retirées le 07/12, G63 ; bouton « Envoyer » retiré le 09/12, C84)
const ENVOIS_ATTENDUS = [];

test('SEC1 : aucun envoi de mail dans tout le code (liste fermée vide depuis RET2)', () => {
  assert.ok(ENVOIS_PERMIS.length === 0 && somme(ENVOIS_PERMIS) === 0, 'la liste des envois est vide et le reste');
  assert.deepEqual(figer(ENVOIS_PERMIS), ENVOIS_ATTENDUS);
  assert.deepEqual(confronter(releve(tout, ENVOI), ENVOIS_PERMIS), []);
});

// ——— Second filet (envoi et suppression écrits autrement) : chaîne isolée 'send' ou 'sendMail' (liste fermée vide ;
// 'DELETE' isolé est déjà relevé par SUPPRESSION) et verbe HTTP en variable (method: x) : les cas réels sont nommés.
const FILET = [
  ['chaîne send', /(['"`])(send|sendMail)\1/i],
  ['verbe en variable', /\bmethod\s*:\s*(?!['"`])[^\s,}]/],
  ['verbe raccourci', /\{[^}]*\bmethod\s*[,}]/], // { method } ou { method, … }
  ['verbe en gabarit', /\bmethod\s*:\s*`/],
];
const FILET_PERMIS = [
  { fichier: 'api/_tri_boite.js', motif: /\{ method: ex \? 'PATCH' : 'POST', headers: h,/, n: 1, source: 'règle Outlook créée ou mise à jour (PATCH ou POST, jamais DELETE)' },
  { fichier: 'public/sites.js', motif: /\{ method: corps \? 'POST' : 'GET',/, n: 1, source: 'réglages des sites (POST ou GET)' },
  { fichier: 'api/mcp.js', motif: /const \{ id, method, params = \{\} \} = msg;/, n: 1, source: 'méthode JSON-RPC du connecteur lue dans le message reçu, pas un verbe HTTP' },
  { fichier: 'public/lmnp-jeu.js', motif: /\{ method: methode, credentials: 'same-origin'/, n: 1, source: 'écran compta : methode = POST par défaut, PATCH pour une réponse au journal' },
  { fichier: 'scripts/calcul-a-part.mjs', motif: /demander\(\{ demande: \{ method: req\.method, url: req\.url,/, n: 1, source: 'appli de secours : demande déjà reçue, passée telle quelle au programme de calcul du même serveur ; aucun appel HTTP' },
];
test('SEC1 : second filet : aucune chaîne « send » isolée ; verbe HTTP en variable seulement aux cas nommés', () => {
  assert.deepEqual(figer(FILET_PERMIS), ['api/_tri_boite.js × 1', 'api/mcp.js × 1', 'public/lmnp-jeu.js × 1', 'public/sites.js × 1', 'scripts/calcul-a-part.mjs × 1']);
  assert.deepEqual(confronter(releve(tout, FILET), FILET_PERMIS), []);
});

// ——— SEC1, suppressions. Liste fermée : P3 + G59 (spec technique § 10, docs/DECISIONS-AGENDA.md G59), toutes vers
// « Éléments supprimés » d'Outlook. Plus les exceptions techniques nommées (aucune donnée de l'utilisateur) et les lectures
// du mot « deleteditems » (pas des suppressions). Tout appel nouveau fait échouer ; une entrée ne peut que partir.
// Mémoire du programme (rien chez Outlook, OneDrive ou en base) que collections() ne voit pas : fichier + nom. Les autres
// (CACHE, caches de _gestion.js, verrous, JETONS…) sont déclarés « new Map/Set » dans leur fichier.
const MEMOIRE_PROGRAMME = [
  { fichier: 'api/_souvenirs.js', nom: 'lignes' }, // REFUS.lignes : Map écrite dans un objet (lignes: new Map())
  { fichier: 'public/sw.js', nom: 'caches' }, // Cache API du navigateur (anciennes versions de l'appli hors ligne)
];
const pasMemoire = (m, ctx) => !ctx.collections.has(m[1]) && !(m[1] === 'headers' && m.input[m.index - 1] === '.')
  && !MEMOIRE_PROGRAMME.some((x) => x.fichier === ctx.p && x.nom === m[1]);
const SUPPRESSION = [
  ['DELETE', /(['"`])delete\1|-X\s*['"]?DELETE\b|--request[=\s]+['"]?DELETE\b|-Method\s+['"]?Delete\b|Invoke-(RestMethod|WebRequest)\b[^\n]*\bDelete\b/i], // fetch, $batch, Supabase REST, curl, PowerShell
  ['deleteditems', /deleteditems/i], // déplacement vers « Éléments supprimés »
  ['permanentDelete', /permanentDelete/i],
  ['client .delete()', /\.delete\(\s*(\)|\{)|\b(axios|got|ky|superagent|supabase|requests|httpx|session)\.del(ete)?\(/], // client Supabase, HTTP, Python
  ['objet.delete(x)', /\b([\w$]+)\.delete\(\s*\S/, pasMemoire], // autre .delete(…) : hors Map et Set du programme
  ['corbeille Notion', /in_trash['"]?\s*:\s*true|notion\([^)]*['"]PATCH['"]\s*,\s*\{\s*['"]?archived['"]?\s*:\s*true/], // la case « Archivé » n'est pas une suppression
  // 18/12 : « before truncate on … » = événement qui déclenche un refus (table en ajout seul), pas un vidage
  ['SQL', /\bDELETE\s+FROM\b|\bDROP\s+(SCHEMA|FUNCTION|TABLE|VIEW)\b|(?<!before\s)\bTRUNCATE\b/i],
  ['écrasement OneDrive', /conflictBehavior['"]?\s*[:=]\s*['"]?replace/i], // un dépôt qui remplace un fichier existant
  ['effacement OneDrive', /(\bunlink(Sync)?\(|\brmSync\(|\bfs\.rm\(|\bRemove-Item\b|(^|[\s(&|])(del|erase|rd|rmdir)\s|\brm\s)[^\n]*(OneDrive|00 - Claude)/i], // fichier local du dossier OneDrive
];
const P3 = 'P3, accordé par l’utilisateur (spec technique § 10)';
const G59 = 'G59, docs/DECISIONS-AGENDA.md:76 (spec technique § 10, signée le 07/12)';
// Les lignes du tableau de la spec technique § 10 (5 au départ, 8 lignes de code ; 4 et 7 depuis RET5, C89).
const SUPPRESSIONS_PERMISES = [
  { fichier: 'api/_tri_boite.js', motif: /deplacer\(at, d\.value\.map\(\(m\) => \(\{ id: m\.id, vers: 'deleteditems' \}\)\)\)/, n: 1, source: `« Sans intérêt » de plus de 30 jours (150 par nuit) ; ${P3}` },
  { fichier: 'api/_tri.js', motif: /if \(m\.aRanger\) \{ moves\.push\(\{ id: m\.id, vers: 'deleteditems' \}\); parDossier\[CORBEILLE\]/, n: 3, source: `pub, avis de connexion, code mis dans « À ranger » ; ${P3}, accord du 03/12` },
  { fichier: 'api/_tri.js', motif: /\.some\(\(x\) => x\.id !== m\.id\)\) \{ moves\.push\(\{ id: m\.id, vers: 'deleteditems' \}\)/, n: 2, source: `copie en double d’un mail dont l’original est dans « Archive » ; ${G59}` },
  // RET5 (09/12, C89) : la suppression des dossiers de mails vides (regroupement manuel, G59) est retirée avec le workflow « Regroupement des dossiers mails ».
  { fichier: 'api/_rdvmail.js', motif: /fetch\(`\$\{G\}\/me\/events\/\$\{encodeURIComponent\(id\)\}`, \{ method: 'DELETE'/, n: 1, source: `rendez-vous posé par Mon QG, sur « Annuler » ; ${G59}` },
  // 08/12 : fiche d'un fichier déjà supprimé de OneDrive (404 vérifié dans api/_pieces_taux.js › retirerFichesSupprimees) ; docs/DECISIONS.md D26
  { fichier: 'api/_pieces.js', motif: /const (etats|fiches) = \(await appel\(`(qg_etat|\$\{TABLE\})\?select=(cle|id)&(cle=in|id=eq)|await appel\(`qg_etat\?cle=like\.\$\{encodeURIComponent\('pieces-liste:\*'\)\}`, \{ method: 'DELETE' \}\)/, n: 3, source: 'fiche, facture et contrôle d’un fichier supprimé de OneDrive (404 vérifié), liste en cache vidée ; D26, choix de Franck du 08/12' },
  // 23/12 (lot mails-vieux-1) : COPIES de mails seulement, les vrais mails restent dans Outlook ; tests/mails-controle.test.js vérifie ce qui est gardé
  { fichier: 'docs/fonctions-memoire.sql', motif: /delete from public\.qg_memoire m using choix c where ecrire and c\.id = m\.id and c\.raison is null and m\.fiche_id is null and m\.meta->>'texte_retire' = 'true'/, n: 1, source: 'copie d’un mail de plus de 90 jours, sans dossier ni citation, vue à l’instant dans Outlook ; choix de Franck du 22/12, 22 h 28 : « Oui, efface les copies »' },
];
const SUPPRESSIONS_ATTENDUES = ['api/_pieces.js × 3', 'api/_rdvmail.js × 1', 'api/_tri.js × 2', 'api/_tri.js × 3', 'api/_tri_boite.js × 1', 'docs/fonctions-memoire.sql × 1'];
const T = 'exception technique nommée, spec technique § 10 (aucune donnée de l’utilisateur)';
const EXCEPTIONS_TECHNIQUES = [
  { nom: 'verrou', fichier: 'api/_coeur/base.js', motif: /rest\(`qg_etat\?cle=eq\.\$\{enc\(cle\)\}(\$\{filtre\})?`, \{ method: 'DELETE'/, n: 1, source: `verrou en base (C119 : seulement le verrou posé, filtre pris) ; ${T}` },
  { nom: 'ménage de la mémoire', fichier: 'api/_souvenirs.js', motif: /sb\('qg_memoire\?id=in\.\(' \+ encodeURIComponent\(liste\) \+ '\)', \{ method: 'DELETE'/, n: 1, source: `copies de la mémoire ; ${T}` },
  { nom: 'abonnements', fichier: 'api/_direct.js', motif: /fetch\(`\$\{G\}\/subscriptions\/\$\{x\.id\}`, \{ method: 'DELETE'/, n: 1, source: `abonnements Outlook en double ; ${T}` },
  { nom: 'envoi interrompu', fichier: 'api/_pj.js', motif: /fetch\(uploadUrl, \{ method: 'DELETE' \}\)/, n: 1, source: `envoi coupé vers OneDrive ; ${T}` },
  { nom: 'déconnexion', fichier: 'api/auth/login.js', motif: /req\.method === 'DELETE'/, n: 1, source: `déconnexion (requête reçue, rien n'est supprimé chez Outlook) ; ${T}` },
  { nom: 'déconnexion', fichier: 'api/login.js', motif: /req\.method === 'DELETE'/, n: 1, source: `déconnexion (requête reçue) ; ${T}` },
  { nom: 'ordre du veilleur', fichier: 'pc/veilleur.bat', motif: /^del "%C%\\ordre-connexion\.txt"$|^del "%ORDRE%"$/, n: 2,
    source: `fichiers d'ordre déposés par Claude dans le dossier OneDrive « 00 - Claude », effacés une fois lus ; ${T}` },
];
const TECHNIQUES_ATTENDUES = ['api/_coeur/base.js × 1', 'api/_direct.js × 1', 'api/_pj.js × 1', 'api/_souvenirs.js × 1', 'api/auth/login.js × 1', 'api/login.js × 1', 'pc/veilleur.bat × 2'];
const NOMS_TECHNIQUES = { verrou: 1, 'ménage de la mémoire': 1, abonnements: 1, 'envoi interrompu': 1, déconnexion: 2, 'ordre du veilleur': 1 };
const L = 'lecture du mot, pas une suppression (spec technique § 10)';
const LECTURES = [
  { fichier: 'api/_mails_direct.js', motif: /const LIEUX = \[\{ chemin: '\/me\/messages', nom: 'boîte' \}, \{ chemin: '\/me\/mailFolders\/deleteditems\/messages', nom: 'corbeille' \}\]/, n: 1, source: L },
  { fichier: 'api/_tri.js', motif: /gget\(j\.at, '\/me\/mailFolders\/deleteditems\?\$select=id'\)/, n: 1, source: L },
  { fichier: 'api/home.js', motif: /const NOMS_FIXES = \['inbox', 'sentitems', 'drafts', 'deleteditems',/, n: 1, source: L },
  { fichier: 'api/_souvenirs.js', motif: /\.\.\.\(dossier === 'deleteditems' \? \{ supprime: true \} : \{\}\)/, n: 1, source: L },
  { fichier: 'api/_souvenirs.js', motif: /DOSSIERS_CONNUS = \['sentitems', 'deleteditems', 'junkemail', 'drafts', 'inbox', 'archive'\]/, n: 1, source: L },
];
const LECTURES_ATTENDUES = ['api/_mails_direct.js × 1', 'api/_souvenirs.js × 1', 'api/_souvenirs.js × 1', 'api/_tri.js × 1', 'api/home.js × 1'];

test('SEC1 : aucune suppression hors de la liste fermée P3 + G59 et des exceptions techniques nommées', () => {
  // Listes écrites en dur et plafonds : ne peuvent que baisser.
  assert.deepEqual(figer(SUPPRESSIONS_PERMISES), SUPPRESSIONS_ATTENDUES);
  assert.deepEqual(figer(EXCEPTIONS_TECHNIQUES), TECHNIQUES_ATTENDUES);
  assert.deepEqual(figer(LECTURES), LECTURES_ATTENDUES);
  assert.ok(SUPPRESSIONS_PERMISES.length <= 6 && somme(SUPPRESSIONS_PERMISES) <= 11, 'P3 + G59 + D26 + copies de mails (22/12) : 6 entrées et 11 lignes de code au plus (RET5 : dossier vide retiré)');
  assert.ok(EXCEPTIONS_TECHNIQUES.length <= 7 && somme(EXCEPTIONS_TECHNIQUES) <= 8, 'exceptions techniques : 7 entrées et 8 lignes au plus');
  // 23/12/2026 (lot mails-recherche-1, C198) : 5e lecture, la corbeille cherchée en GET ; tests/mails-recherche.test.js vérifie que rien n'y est écrit
  assert.ok(LECTURES.length <= 5 && somme(LECTURES) <= 5, '5 lectures au plus');
  for (const [nom, max] of Object.entries(NOMS_TECHNIQUES)) assert.ok(EXCEPTIONS_TECHNIQUES.filter((e) => e.nom === nom).length <= max, `« ${nom} » : ${max} entrée(s) au plus`);
  assert.ok(EXCEPTIONS_TECHNIQUES.every((e) => NOMS_TECHNIQUES[e.nom]), 'exception technique = un des noms de la spec');
  assert.ok([...SUPPRESSIONS_PERMISES, ...EXCEPTIONS_TECHNIQUES, ...LECTURES].every((e) => e.source), 'chaque entrée a sa source');
  assert.deepEqual(confronter(releve(tout, SUPPRESSION), [...SUPPRESSIONS_PERMISES, ...EXCEPTIONS_TECHNIQUES, ...LECTURES]), []);
});

test('SEC1 : les relevés voient les appels écrits autrement et ignorent commentaires, Map du programme et case « Archivé »', () => {
  const vu = (code, motifs, p = 'x.js') => {
    const c = lignesDeCode(p, code);
    return trouvailles(avecVariables(p, c).at(-1), motifs, { p, collections: collections(code) }).occ;
  };
  for (const c of ['fetch(u, { method: "DELETE" })', "await fetch(u, { method: 'delete' })", 'requests.push({ method: `DELETE`, url })',
    'run: curl -X DELETE https://h/items/1', "moves.push({ id, vers: 'deleteditems' })", "body: { destinationId: 'DeletedItems' }",
    "await fetch(`${G}/me/messages/${id}/permanentDelete`, { method: 'POST' })", "await sb.from('t').delete().eq('id', 1)",
    "await notion('pages/' + id, 'PATCH', { archived: true })", "await notion(u, 'PATCH', { in_trash: true })",
    'Invoke-RestMethod -Uri $u -Method Delete -Headers $h', 'requests.delete(url, headers=h)', 'await client.delete(`/items/${id}`)',
    "sql('DELETE FROM qg_memoire')", "sql('DROP FUNCTION chercher')", 'u + "?@microsoft.graph.conflictBehavior=replace"', "body: { '@microsoft.graph.conflictBehavior': 'replace' }", 'lignes.delete(x.id)', "fs.unlinkSync('C:/OneDrive/00 - Claude/x.txt')"]) assert.equal(vu(c, SUPPRESSION), 1, c);
  assert.equal(vu('set "C=%OneDrive%\\00 - Claude"\ndel "%C%\\ordre.txt"', SUPPRESSION, 'x.bat'), 1, 'del d’un chemin OneDrive dans un .bat (variable remplacée)');
  for (const c of ['erase "%C%\\a.txt"', 'rd /s /q "%C%\\dossier"', 'rmdir "%C%\\d"']) assert.equal(vu(`set "C=%OneDrive%\\00 - Claude"\n${c}`, SUPPRESSION, 'x.bat'), 1, c);
  assert.equal(vu('set "V=%USERPROFILE%\\x"\ndel "%V%"', SUPPRESSION, 'x.bat'), 0, 'del d’un fichier local hors OneDrive');
  assert.equal(vu("fetch(a, { method: 'DELETE' }); fetch(b, { method: 'DELETE' })", SUPPRESSION), 2, 'deux appels sur une ligne comptés deux');
  for (const c of ['const CACHE = new Map(); CACHE.delete(cle);', 'const m = new Map(); m.delete(k);', "const q = new URLSearchParams(s); q.delete('a');",
    "const f = new FormData(); f.delete('x');", "const h = new Headers(); h.delete('x');", "r.headers.delete('etag');", "// fetch(u, { method: 'DELETE' })", "await modifierItem(id, { archived: true, faitLe: jour })",
    "const t = 'supprimer';", 'delete objet.cle;', 'u + "?@microsoft.graph.conflictBehavior=fail"']) assert.equal(vu(c, SUPPRESSION), 0, c);
  for (const c of ["fetch(`${G}/me/sendMail`, o)", "fetch(`${G}/me/messages/${id}/send`, o)", "fetch(`${G}/me/messages/${id}/reply`, o)",
    "fetch(`${G}/me/messages/${id}/forward`, o)", "outil('send_message', a)", "const t = nodemailer.createTransport(o);",
    "body.attendees = invites.map(f)", "const ev = { subject, attendees: [{ emailAddress }] }"]) assert.equal(vu(c, ENVOI), 1, c);
  for (const c of ["fetch(`${G}/me/messages/${id}/createReply`, o)", "fetch(`${G}/me/messages`, { method: 'POST' })", "// envoi : /send",
    'xhr.send(corps);', "g(at, `/me/events/${id}?$select=organizer,attendees,bodyPreview`)", 'const n = (e.attendees || []).length;',
    'if (e.attendees === x) n++;']) assert.equal(vu(c, ENVOI), 0, c);
  for (const c of ["post('send', x)", 'fetch(u, { method: verbe })', 'fetch(u, { method })', 'fetch(u, { method, body })', 'fetch(u, { method: `${v}` })']) assert.equal(vu(c, FILET), 1, c);
  assert.equal(vu("fetch(u, { method: 'POST' })", FILET), 0, 'verbe écrit : hors second filet');
});

// ——— SEC1, paiement : le test ST1 « aucune API de paiement » (plus haut) lit api/, robots/, scripts/ sur le texte brut ;
// celui-ci l'étend à tout le code (écrans, robots GitHub, outils, robot du PC) et à d'autres services de paiement ou de
// virement. Les pages de relevés ouvertes par les robots (par exemple www.paypal.com/myaccount) ne sont pas des paiements.
const PAIEMENT = [
  ['paiement', /api(-m)?(\.sandbox)?\.paypal\.com|@paypal\/|(api|js|checkout)\.stripe\.com|from ['"]stripe['"]|require\(['"]stripe['"]\)|api\.mollie\.com|adyen\.com\/v\d|checkout\.adyen|api\.gocardless\.com|lydia-app|api\.sumup\.com|thirdparty\.qonto\.com|b2b\.revolut\.com|api\.(transfer)?wise\.com|api\.bridgeapi\.io\/v\d\/payment|\/payment-requests\b|\/pisp\b|\/payments\b.*method:\s*['"]POST/i],
];
test('SEC1 : aucune API de paiement ni de virement dans tout le code', () => {
  assert.deepEqual(confronter(releve(tout, PAIEMENT), []), []);
  const vu = (c) => PAIEMENT[0][1].test(c);
  assert.ok(vu("fetch('https://api-m.paypal.com/v2/checkout/orders')") && vu("fetch('https://api.stripe.com/v1/charges')") && vu("fetch('https://b2b.revolut.com/api/1.0/pay')"));
  assert.ok(!vu("goto('https://www.paypal.com/myaccount/settings/')"), 'page de relevés : pas un paiement');
});

// ——— SEC2 (partie lot 1a) : jamais Gmail ni Google Drive, dans tout le code (hors tests et documents). Gemini
// (generativelanguage.googleapis.com) et les adresses …@gmail.com reconnues dans les mails restent permis.
// SEC2, reste (plan de tests § SEC2) : 0 secret dans le dépôt et 0 secret montré à l'écran : tests plus bas (08/12).
const GOOGLE = [['Gmail ou Drive', /gmail\.googleapis\.com|googleapis\.com\/(upload\/)?(gmail|drive)\b|googleapis\.com\/auth\/(gmail|drive)|drive\.google\.com\/[^\s'"`]*api|\bgoogle\.(gmail|drive)\s*\(|@googleapis\/(gmail|drive)\b/i]];
const HORS_SEC2 = new Set(['tests', 'docs', 'reports', 'research_notes', 'node_modules', '.git', '.codegraph', 'graphify-out']);
test('SEC2 (lot 1a) : aucun appel Gmail ni Google Drive dans tout le code (hors tests et documents)', () => {
  const racineTout = readdirSync(racine).filter((n) => !HORS_SEC2.has(n) && !/\.md$/i.test(n) && n !== 'package-lock.json');
  const fichiersSec2 = racineTout.flatMap(arbre);
  assert.ok(fichiersSec2.length > tout.length - SQL_DOCS().length, 'réglages et configuration lus aussi');
  assert.deepEqual(confronter(releve(fichiersSec2, GOOGLE), []), []);
  const vu = (c) => GOOGLE[0][1].test(c);
  for (const c of ['https://gmail.googleapis.com/gmail/v1/users/me/messages', 'https://www.googleapis.com/drive/v3/files', 'https://www.googleapis.com/upload/drive/v3/files',
    "google.gmail({ version: 'v1' })", 'https://www.googleapis.com/auth/drive.readonly']) assert.ok(vu(c), c);
  for (const c of ['https://generativelanguage.googleapis.com/v1beta/models', "/@gmail\\.com$/", 'https://calendar.google.com']) assert.ok(!vu(c), c);
});

// ——— SEC2 (reste, 08/12/2026 ; plan de tests § 4.1 SEC2 ; spec technique § 10 « aucun mot de passe écrit ni montré ») :
// 0 secret dans le dépôt. Lecture : TOUS les fichiers suivis par git (git ls-files ; à défaut, tout l'arbre hors .git et
// node_modules), documents, réglages et tests compris, sur le texte brut (un secret dans un commentaire compte aussi).
// Motifs : clés connues (sk-…, ghp_…/github_pat_…, AKIA…, AIza…, xox…-, jeton Notion secret_…/ntn_…, clé Supabase
// sb_secret_…, jeton JWT long eyJ….eyJ….…, clé privée PEM) ; « password= / mot_de_passe: / mdp: » suivis d'une VALEUR
// écrite (pas une variable, un appel, un sélecteur « #password », un gabarit ${…} ni une lecture process.env) ; un nom en
// …token / …secret / …api_key / …access_key / …private_key suivi d'une valeur entre guillemets (client_secret, API_KEY…), ou
// un nom en MAJUSCULES (NOM_TOKEN, VERCEL_TOKEN…) suivi d'une valeur nue de 8 signes au moins (fichier .env, YAML).
// Liste blanche nommée : seulement des fichiers de tests/, chacun avec l'empreinte EXACTE (12 signes du SHA-256) de chaque
// faux secret trouvé : un faux changé, ajouté ou retiré fait échouer ; toute trouvaille hors de tests/ fait échouer. Les
// faux secrets de CE fichier sont fabriqués par morceaux.
// NON COUVERT : un secret coupé en morceaux ('sk-' + …), encodé (base64) ou d'un format absent des motifs ; une valeur nue
// après un nom en minuscules (« token: abcd… » sans guillemets, trop proche d'une variable ou d'une phrase) ; une valeur nue
// de moins de 8 signes après un nom en MAJUSCULES ; une valeur entre guillemets de moins de 4 signes ; les fichiers non suivis par git (.env, .env.local : hors dépôt, .gitignore) ; les fichiers binaires (images, zip, xlsx, pdf).
const BINAIRE = /\.(png|jpe?g|gif|ico|webp|pdf|zip|xlsx|xls|docx|doc|woff2?|ttf|otf|mp3|mp4|wav|m4a)$/i;
const fichiersDepot = () => {
  const g = spawnSync('git', ['ls-files', '-z'], { cwd: racine, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (g.status === 0 && g.stdout) return g.stdout.split('\0').filter((p) => p && !BINAIRE.test(p) && existe(p));
  const tous = (dir) => readdirSync(new URL(dir || '.', racine)).filter((n) => n !== '.git' && n !== 'node_modules' && n !== '.codegraph' && n !== 'graphify-out').flatMap((n) => {
    const p = dir ? `${dir}/${n}` : n;
    return statSync(new URL(p, racine)).isDirectory() ? tous(p) : (BINAIRE.test(p) ? [] : [p]);
  });
  return tous('');
};
// Valeur ÉCRITE après « nom = » ou « nom: » : entre guillemets (pas un sélecteur « #… », « input[… », ni un gabarit ${…}),
// ou nue mais pas une variable (a.b.c), ni null/true/process.env…, ni suivie de ; ou ) (variable de code).
const VALEUR = String.raw`['"]?\s*[=:]\s*(?:(['"\`])(?![#.[]|input\[)[^'"\`\s$]{4,}\1|(?![\w$]+(?:\.[\w$]+)+(?=[\s,;)}]|$))(?!(?:null|undefined|true|false|process|env)\b)[^\s'"\`,;)}([{$<%][^\s'"\`,;)}([{]{3,}(?=[\s'"\`,}]|$))`;
const SECRET = [
  ['clé sk-', /\bsk-(?:ant-|proj-|live_|test_)?[A-Za-z0-9_-]{20,}/],
  ['jeton GitHub', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ['clé AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['clé Google', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['jeton Slack', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['jeton JWT', /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/],
  ['clé privée', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['jeton Notion', /\b(?:secret_|ntn_)[A-Za-z0-9]{30,}/],
  ['clé Supabase', /\bsb_secret_[A-Za-z0-9_-]{20,}/],
  ['mot de passe écrit', new RegExp(`(?<![a-z])(?:password|passwd|pwd|mot_de_passe|motdepasse|mdp)${VALEUR}`, 'i')],
  // client_secret, API_KEY, access_token… suivis de « = » ou « : » et d'une valeur entre guillemets (nom en minuscules ou majuscules)
  ['jeton ou clé entre guillemets', /(?<![a-z0-9])[a-z0-9_]*(?:token|secret|api_?key|access_?key|private_?key)['"]?\s*[=:]\s*(['"`])(?![#.[]|input\[)[^'"`\s$]{4,}\1/i],
  // NOM_TOKEN=valeur, VERCEL_TOKEN: valeur (fichier .env, YAML) : nom en MAJUSCULES, valeur nue de 8 signes au moins, pas ${…}
  // ni %…% (une phrase « le secret : … » ou « refresh_token: refreshToken » ne compte pas)
  ['jeton ou clé nu', /(?<![A-Za-z0-9])[A-Z0-9_]*(?:TOKEN|SECRET|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY)\s*[=:]\s*(?![$%{]|process\.|env\.)[A-Za-z0-9_\-.+/]{8,}(?=[\s'"`,}]|$)/],
];
// Faux secrets des tests (valeurs inventées) : fichier → empreintes exactes des textes trouvés (12 signes du SHA-256) et raison.
const FAUX_SECRETS = [
  { fichier: 'tests/audit-12-0512.test.js', raison: 'fausse clé Gemini (« faux »)',
    empreintes: ['7a1afc1144d3'] },
  { fichier: 'tests/coeur.test.js', raison: 'faux APP_PASSWORD du test de la clé Siri',
    empreintes: ['dc85c74b3778'] },
  { fichier: 'tests/comparaison-word.test.js', raison: 'faux mot de passe du tableau Word (FauxMdp-…), vérifie qu’il est signalé',
    empreintes: ['8f1a1a763bd4', 'ee5126a4c9b2'] },
  { fichier: 'tests/controle-du-controle.test.js', raison: 'faux réglage de site refusé',
    empreintes: ['27bdf2861657'] },
  { fichier: 'tests/export-complet.test.js', raison: 'faux jetons, fausse clé sk-ant-abcd… et faux mot de passe retirés de l’export',
    empreintes: ['030f53e9033b', '17058d8f92b0', '29238e9ef5e8', '7deb97096b81', 'f4fa2811b44c', 'fc5da713c5cd'] },
  { fichier: 'tests/fausses-donnees.test.js', raison: 'phrases inventées « mdp : … » masquées par api/_secret.js',
    empreintes: ['0f953e42e173', '17ca04cbcf4b', '2c3dba50a3d8', '3044c2ebe4f9', '3d5815b659ff', '5c157f06a7ef', '5cac016cc8e5', '63a43df584b5', '6ec2eee7b4d4', '77dd3df7ca87', '8c1e5266c038', 'a2422fcbda07', 'b60fb93332d2', 'cff2d37c2a5b', 'ea8930659221', 'ec96d4bf776b', 'f148c6358b3a', 'ff758b94dd13', 'ffd1d81948e6'] },
  { fichier: 'tests/faux.js', raison: 'faux jetons Microsoft du faux serveur (« faux »)',
    empreintes: ['1085612642b3', '78e2b068920d'] },
  { fichier: 'tests/fiche-passage.test.js', raison: 'faux mot de passe refusé dans une fiche',
    empreintes: ['c51cef144327'] },
  { fichier: 'tests/imap.test.js', raison: 'faux mot de passe IMAP du faux serveur',
    empreintes: ['75632ef79443'] },
  { fichier: 'tests/lecture-seule.test.js', raison: 'faux APP_PASSWORD et faux jeton de la session lecture seule',
    empreintes: ['42a801ea2f77', 'af210e3d8247'] },
  { fichier: 'tests/mails.test.js', raison: 'faux jeton Notion (« faux »)',
    empreintes: ['3597aa0ca8ed'] },
  { fichier: 'tests/pieces.test.js', raison: 'fausses clés Anthropic (« test », « cle-de-test »)',
    empreintes: ['1b53097a283d', '30504847a12d'] },
  { fichier: 'tests/push.test.js', raison: 'faux APP_PASSWORD et faux jeton Notion',
    empreintes: ['da54dc36fa55', 'ee5a4aaad756'] },
  { fichier: 'tests/rdvfait.test.js', raison: 'faux jeton Notion et faux secret Microsoft',
    empreintes: ['3597aa0ca8ed', '8b5f5ba2d014'] },
  { fichier: 'tests/relances-fermeture.test.js', raison: 'faux jeton Notion (« faux »)',
    empreintes: ['3597aa0ca8ed'] },
  { fichier: 'tests/routes-declaration.test.js', raison: 'faux APP_PASSWORD et faux jeton Notion',
    empreintes: ['da54dc36fa55', 'ee5a4aaad756'] },
  { fichier: 'tests/secours-modeles.test.js', raison: 'fausse clé Gemini (« cle-test »)',
    empreintes: ['4261019b82c4'] },
  { fichier: 'tests/serveur.test.js', raison: 'faux jeton Notion (« faux »)',
    empreintes: ['3597aa0ca8ed'] },
  { fichier: 'tests/sites-factures.test.js', raison: 'faux réglage de site refusé',
    empreintes: ['644dc871bbc3'] },
  { fichier: 'tests/suivi.test.js', raison: 'faux APP_PASSWORD et faux jeton du suivi',
    empreintes: ['2011e6302913', 'ee5a4aaad756'] },
  { fichier: 'tests/tableau-sites.test.js', raison: 'faux « mdp: … » du tableau des sites, refusé',
    empreintes: ['3d5815b659ff', 'a2422fcbda07'] },
];
const PLAFOND_FAUX = 53; // empreintes au total : ne fait que baisser
const vuSecret = (l) => trouvailles(l, SECRET, { p: '', collections: new Set() }).occ;
// Textes trouvés sur une ligne (chevauchements comptés une fois) ; empreinte = 12 premiers signes du SHA-256 du texte trouvé.
const valeursSecret = (l) => {
  const t = SECRET.flatMap(([, re]) => [...l.matchAll(new RegExp(re.source, re.flags + 'g'))].map((m) => ({ de: m.index, a: m.index + m[0].length, v: m[0] })))
    .sort((x, y) => x.de - y.de);
  let fin = -1;
  return t.filter((x) => { const garde = x.de >= fin; fin = Math.max(fin, x.a); return garde; }).map((x) => x.v);
};
const empreinte = (v) => createHash('sha256').update(v).digest('hex').slice(0, 12);

test('SEC2 : 0 secret écrit dans le dépôt (clés, jetons, mots de passe), hors faux secrets nommés des tests', () => {
  const liste = fichiersDepot();
  assert.ok(liste.length > 500 && liste.includes('api/_direct.js') && liste.includes('config/profil.json'), `dépôt lu en entier (${liste.length} fichiers)`);
  assert.ok(FAUX_SECRETS.every((e) => e.fichier.startsWith('tests/') && e.raison && e.empreintes.length >= 1), 'liste blanche : fichiers de tests/ seulement, avec raison et empreintes');
  assert.ok(FAUX_SECRETS.length <= 21 && FAUX_SECRETS.reduce((s, e) => s + e.empreintes.length, 0) <= PLAFOND_FAUX, 'liste blanche : ne fait que rétrécir');
  const vus = new Map(); // fichier de tests/ → empreintes trouvées
  const fautes = [];
  for (const p of liste) {
    readFileSync(new URL(p, racine), 'utf8').split('\n').forEach((l, i) => {
      for (const v of valeursSecret(l)) {
        if (FAUX_SECRETS.some((e) => e.fichier === p)) vus.set(p, new Set([...(vus.get(p) || []), empreinte(v)]));
        else fautes.push(`${p}:${i + 1}`); // valeur jamais recopiée dans le message
      }
    });
  }
  assert.deepEqual(fautes, [], 'secret trouvé hors des faux secrets des tests (retirer la valeur, la mettre dans les variables de Vercel)');
  // Chaque fichier de la liste : exactement ses empreintes (un faux de plus, de moins ou changé fait échouer).
  const attendu = Object.fromEntries(FAUX_SECRETS.map((e) => [e.fichier, [...e.empreintes].sort()]));
  const trouve = Object.fromEntries(FAUX_SECRETS.map((e) => [e.fichier, [...(vus.get(e.fichier) || [])].sort()]));
  assert.deepEqual(trouve, attendu, 'faux secrets des tests : empreintes différentes de la liste blanche (vérifier que la nouvelle valeur est inventée)');
});

test('SEC2 : le relevé des secrets voit les clés et valeurs écrites, pas les variables, sélecteurs ni lectures', () => {
  const x = (n, c = 'a') => c.repeat(n);
  for (const c of [`const k = '${'sk-' + 'ant-' + x(30)}';`, `token: "${'gh' + 'p_' + x(36, 'B')}"`, `id=${'AKI' + 'A' + x(16, 'Q')}`,
    `key=${'AI' + 'za' + x(35, 'z')}`, `Authorization: Bearer ${'ey' + 'J' + x(20)}.${'ey' + 'J' + x(20)}.${x(20)}`, `${'-----BEGIN ' + 'PRIVATE KEY-----'}`,
    `${'pass' + 'word'}=Soleil2026`, `${'mot_de_' + 'passe'}: 'Azerty123'`, `"${'motDe' + 'Passe'}": "Xx-faux-1"`, `${'APP_PASS' + 'WORD'}=Bonjour99`,
    `${'md' + 'p'} : Soleil94!`, `auth: '${'sec' + 'ret_' + x(43, 'N')}'`, `${'nt' + 'n_' + x(40, 'k')}`, `key=${'sb_sec' + 'ret_' + x(30, 'S')}`,
    `${'client_sec' + 'ret'}: "Abcd-1234"`, `${'API_' + 'KEY'}="cle-inventee"`, `${'access_to' + 'ken'}: 'jeton-invente'`,
    `${'VERCEL_TO' + 'KEN'}=AbCdEf123456`, `  ${'NOM_TO' + 'KEN'}: abcdefgh12`]) assert.equal(vuSecret(c), 1, c);
  for (const c of ["const mdp = env[im.variableMdp];", "let mdp = String(c.motdepasse || '');", '"motDePasse": "#password"', '"motDePasse": "input[name=pwd]"',
    "password: f.querySelector('input').value,", 'motDePasse: sel.motDePasse,', "const mdp = (process.env.APP_PASSWORD || '').trim();", 'password: `${v}`',
    "password: null,", "if (x.motDePasse || x.mdp) e.push('refusé');", 'https://generativelanguage.googleapis.com/v1beta/models?key=${CLE}',
    'mdp: process.env.MDP', 'sk-court', 'else process.env.APP_PASSWORD = ancien;',
    'refresh_token: refreshToken,', 'client_secret: c.secret,', 'id-token: write', 'secret : après un mot-clé fort tout le reste', 'const secret = champCode && x;',
    'GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}', 'process.env.NOTION_TOKEN = process.env.NOTION_TOKEN || y;', "json({ 'delta': 'https://g/delta?token=APRES' })",
    'token: `Bearer ${at}`', 'secret_court', 'NOM_TOKEN=court']) assert.equal(vuSecret(c), 0, c);
  // la liste blanche compare des empreintes exactes : une valeur changée change l'empreinte
  assert.notEqual(empreinte(`${'md' + 'p'} : Soleil94!`), empreinte(`${'md' + 'p'} : Soleil95!`));
  assert.equal(empreinte('a').length, 12);
});

// ——— SEC2, à l'écran : tests/orga-ecran.test.js (plan de tests § 4.1) n'existe pas encore au 08/12 et tests/ecrans.mjs
// (Playwright) ne tourne pas dans la suite : relevé sur le code des écrans (public/). Chaque champ de mot de passe est de
// type « password » (masqué) et n'est jamais pré-rempli (pas d'attribut value). Le reste (texte rendu) : avec orga-ecran.
const ECRANS = () => arbre('public').filter((p) => /\.(m?js|html?)$/i.test(p));
test('SEC2 : à l’écran, un mot de passe n’est jamais montré (champ masqué, jamais pré-rempli)', () => {
  const champs = ECRANS().flatMap((p) => [...readFileSync(new URL(p, racine), 'utf8').matchAll(/<input\b[^>]*>/gi)]
    .filter((m) => /pass|mdp|mot de passe/i.test(m[0])).map((m) => ({ p, c: m[0] })));
  assert.ok(champs.length >= 3, `champs de mot de passe trouvés (${champs.length}) : relevé vivant`);
  const fautes = champs.filter(({ c }) => !/\btype=["']password["']/i.test(c) || /\bvalue\s*=/i.test(c))// message : fichier + nom du champ seulement, jamais la balise (elle pourrait porter une valeur)
    .map(({ p, c }) => `${p} : champ ${(/\b(?:name|id|data-k)=["']([\w-]+)["']/i.exec(c) || [, 'sans nom'])[1]}`);
  assert.deepEqual(fautes, []);
});

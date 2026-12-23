// Lot 51e (étape 51, 23/12/2026) : prouver qu'un test voit une règle. Chaque choix de config/decisions-compta.json a sa ligne dans
// tests/regles-choix.json : un test (fichier + titre exact) et UNE panne (un morceau du code remplacé par la règle contraire), ou plusieurs
// parties qui couvrent tout son texte, chacune avec sa panne (lot 51h-journal). Le test doit
// réussir sans la panne et échouer avec elle, sur une comparaison. La panne est posée en mémoire (tests/panne-chargee.mjs), jamais écrite.
// Limite : une panne ne prouve que ce que dit « prouve » ; le reste du choix est réputé non prouvé (manques connus : « non_couvert »). Que la panne soit bien la règle contraire est
// jugé par le relecteur.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const texte = (/** @type {any} */ t) => typeof t === 'string' && t.trim().length > 0;
const court = (/** @type {any} */ x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

/** texte, source, passage et année d'un choix ; un verdict ou un rapport ajouté ne change rien @param {any} c */
export const empreinteChoix = (c) => court([c.choix, c.source, c.passage, c.date_texte, c.premiere_annee].map((x) => x ?? null));
/** toute la règle d'une société, clés triées @param {any} r */
export function empreinteRegle(r) {
  const trie = (/** @type {any} */ x) => (Array.isArray(x) ? x.map(trie) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, trie(x[k])])) : x);
  return court(trie(r));
}

/** panne refusée avant tout essai, ou null @param {any} p @param {string} [racine] */
export function refusPanne(p, racine = RACINE) {
  if (!p || !texte(p.fichier) || !texte(p.de) || typeof p.par !== 'string' || p.de === p.par) return 'panne mal écrite (fichier, de, par)';
  if (path.posix.normalize(p.fichier) !== p.fichier || !/^(compta|api|config)\//.test(p.fichier) || p.fichier === 'config/decisions-compta.json') return 'fichier non permis (compta/, api/ ou config/, hors journal des choix)';
  let src;
  try { src = fs.readFileSync(path.join(racine, p.fichier), 'utf8'); } catch { return 'panne non posée : fichier absent'; }
  const n = src.split(p.de).length - 1;
  if (n !== 1) return `panne non posée : morceau vu ${n} fois`;
  const i = src.indexOf(p.de), lignes = src.slice(src.lastIndexOf('\n', i) + 1, (src.indexOf('\n', i + p.de.length) + 1 || src.length + 1) - 1);
  return /version/i.test(`${p.de} ${p.par}`) || /\bVERSION\w*\s*=|"version"\s*:/.test(lignes) ? 'ligne de version : la panne ne prouverait rien' : null;
}

// programme cassé dont le message a été avalé par le code (il rend une erreur, l'essai la compare) : jamais une panne vue
const CASSE = /Cannot (?:read|set) propert|Cannot convert |en config\b|is not defined|is not a function|is not iterable|is not a constructor|before initialization|constant variable|Invalid time value|Unexpected token|configuration : |déclaration du prêt illisible/;
/** un essai rouge l'est-il par une vraie comparaison ? @param {string} bloc sortie de cet essai */
export const panneVue = (bloc) => /^ {2}code: 'ERR_ASSERTION'$/m.test(bloc) && !CASSE.test(bloc.slice(bloc.indexOf('\n')));

/** lance un seul test d'un fichier, avec ou sans panne @param {string} fichier @param {string} titre @param {any} [panne] @param {number} [ms]
 * @returns {Promise<{ etat: 'ok' | 'rouge' | 'autre-erreur' | 'saute' | 'absent' | 'double' | 'trop-long', posee: boolean }>} */
export function lancer(fichier, titre, panne = null, ms = 60000) {
  const env = /** @type {any} */ ({ ...process.env, PANNE: JSON.stringify(panne) });
  delete env.NODE_TEST_CONTEXT; // hérité, il empêche l'enfant de lancer quoi que ce soit
  const motif = `^${titre.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}$`;
  return new Promise((fin) => {
    const e = spawn(process.execPath, ['--import', './tests/panne-chargee.mjs', '--test-reporter=tap', `--test-name-pattern=${motif}`, fichier], { cwd: RACINE, env, timeout: ms, killSignal: 'SIGKILL' });
    let s = '', err = '';
    e.stdout.setEncoding('utf8').on('data', (d) => { s += d; });
    e.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
    e.on('close', (_code, signal) => {
      const posee = err.includes('PANNE POSEE');
      if (signal) return fin({ etat: 'trop-long', posee });
      const vus = s.split(/^(?=(?:not )?ok \d+ - )/m).filter((b) => /^(?:not )?ok \d+ - /.test(b)).map((b) => {
        const l = b.split('\n')[0], m = /** @type {RegExpExecArray} */ (/^(not )?ok \d+ - (.*?)( # (?:SKIP|TODO).*)?$/.exec(l));
        return { titre: m[2].replace(/\\(.)/g, '$1'), rouge: !!m[1], saute: !!m[3], comparaison: panneVue(b) };
      }).filter((x) => x.titre === titre);
      fin({ posee, etat: !vus.length ? 'absent' : vus.length > 1 ? 'double' : vus[0].saute ? 'saute' : !vus[0].rouge ? 'ok' : vus[0].comparaison ? 'rouge' : 'autre-erreur' });
    });
  });
}

const DIT = /** @type {Record<string, string>} */ ({ rouge: 'test rouge sans la panne', 'autre-erreur': 'test en erreur', saute: 'test sauté', absent: 'titre introuvable dans le fichier', double: 'titre en double dans le fichier', 'trop-long': 'essai coupé : trop long' });
/** null si le test voit la panne, sinon la raison @param {{ test: string, titre: string, panne: any }} l @param {Map<string, any>} [sains] essais sans panne déjà lancés @returns {Promise<string | null>} */
export async function voitLaPanne(l, sains = new Map()) {
  if (!texte(l.test) || !texte(l.titre) || !/^tests\/[\w-]+\.test\.js$/.test(l.test)) return 'test mal écrit (test, titre)';
  if (!fs.existsSync(path.join(RACINE, l.test))) return 'fichier de test absent';
  const refus = refusPanne(l.panne);
  if (refus) return refus;
  const cle = `${l.test}|${l.titre}`;
  if (!sains.has(cle)) sains.set(cle, lancer(l.test, l.titre));
  const sans = await sains.get(cle);
  if (sans.etat !== 'ok') return DIT[sans.etat];
  const avec = await lancer(l.test, l.titre, l.panne);
  if (!avec.posee) return 'panne non posée : fichier jamais chargé par ce test';
  if (avec.etat === 'rouge') return null;
  return avec.etat === 'ok' ? 'panne non vue : le test réussit malgré elle' : avec.etat === 'trop-long' ? DIT['trop-long'] : 'la panne casse le programme au lieu de changer le résultat';
}

/** au plus n travaux à la fois, résultats dans l'ordre @template T, R @param {T[]} xs @param {number} n @param {(x: T) => Promise<R>} f @returns {Promise<R[]>} */
export async function parPaquets(xs, n, f) {
  /** @type {R[]} */ const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } }));
  return out;
}

/** tout ce qui se lance : la panne d'un choix, ou chacune de ses parties qui a un essai @param {any[]} lignes @returns {any[]} */
export const aLancer = (lignes) => lignes.flatMap((l) => (Array.isArray(l.parties) ? l.parties.filter((/** @type {any} */ p) => p && p.panne).map((/** @type {any} */ p) => ({ ...p, id: l.id })) : l.sans_test ? [] : [l]));

const sorteDe = (/** @type {any} */ p) => {
  if (!p || !texte(p.phrase)) return null;
  const s = ['panne', 'sans_code', 'hors_regle'].filter((k) => p[k] !== undefined);
  if (s.length !== 1) return null;
  if (s[0] === 'panne') return texte(p.prouve) && texte(p.titre) && texte(p.test) ? 'essais' : null;
  return (s[0] === 'hors_regle' ? texte(p.hors_regle) : texte(p.sans_code && p.sans_code.raison) && texte(p.sans_code.etape)) ? s[0] : null;
};
/**
 * Choix découpé en parties (lot 51h-journal) : les phrases, dans l'ordre, couvrent tout le texte, à la ponctuation près. Le programme voit un
 * mot oublié ; qu'une phrase porte plusieurs règles, et que chaque panne soit bien la règle contraire, est jugé par le relecteur.
 * @param {any} c choix @param {any} l ligne @param {any} fermee seules parties admises : { essais (« prouve »), sans_code, hors_regle (phrases) } @returns {string[]}
 */
function ecartsParties(c, l, fermee) {
  if (!Array.isArray(l.parties) || !l.parties.length) return ['« parties » vide ou mal écrite'];
  const e = /** @type {string[]} */ ([]), sortes = l.parties.map(sorteDe);
  if (['test', 'titre', 'panne', 'prouve', 'non_couvert', 'entiere', 'sans_test'].some((k) => l[k] !== undefined)) e.push('découpé en parties : rien d\'autre au premier niveau');
  sortes.forEach((/** @type {any} */ s, /** @type {number} */ i) => { if (!s) e.push(`partie mal écrite, n° ${i + 1} : phrase, puis un essai (prouve, test, titre, panne), « sans_code » (raison, étape) ou « hors_regle »`); });
  const trou = (/** @type {string} */ t) => { if (/[\p{L}\p{N}]/u.test(t)) e.push(`aucune partie pour « ${t.trim()} »`); };
  let fin = 0, avant = '';
  for (const p of l.parties) {
    if (!p || !texte(p.phrase) || p.phrase === avant) continue;
    const i = c.choix.indexOf(p.phrase, fin);
    if (i < 0) { e.push(`phrase absente du choix ou pas dans l'ordre : « ${p.phrase} »`); continue; }
    trou(c.choix.slice(fin, i)); fin = i + p.phrase.length; avant = p.phrase;
  }
  trou(c.choix.slice(fin));
  const pannes = new Map();
  l.parties.forEach((/** @type {any} */ p, /** @type {number} */ i) => {
    if (sortes[i] !== 'essais') return;
    const k = court([p.panne.fichier, p.panne.de, p.panne.par]);
    if (pannes.has(k)) e.push(`« ${p.prouve} » : même panne que « ${pannes.get(k)} »`); else pannes.set(k, p.prouve);
  });
  for (const s of ['essais', 'sans_code', 'hors_regle']) {
    const vus = l.parties.filter((/** @type {any} */ _p, /** @type {number} */ i) => sortes[i] === s).map((/** @type {any} */ p) => (s === 'essais' ? p.prouve : p.phrase)), admis = (fermee && fermee[s]) || [];
    const ecart = [...vus.filter((/** @type {string} */ x) => !admis.includes(x)), ...admis.filter((/** @type {string} */ x) => !vus.includes(x))];
    if (ecart.length || vus.length !== admis.length) e.push(`« ${s} » différent de la liste fermée du test : ${ecart.join(' ; ') || 'en double'}`);
  }
  return e;
}

/**
 * Écarts entre le journal des choix et le tableau, sans rien lancer. fermes : seuls choix admis sans test ; code : texte de compta/ et api/ ;
 * fermees : parties admises de chaque choix découpé.
 * @param {any[]} choix @param {any[]} lignes @param {string[]} fermes @param {string} code @param {Record<string, any>} [fermees] @returns {string[]}
 */
export function ecartsChoix(choix, lignes, fermes, code, fermees = {}) {
  const e = /** @type {string[]} */ ([]), aRefaire = (/** @type {any} */ c) => `"id": "${c.id}", "empreinte": "${empreinteChoix(c)}"`;
  const nb = (/** @type {string} */ id) => lignes.filter((l) => l && l.id === id).length;
  for (const c of choix) {
    const l = lignes.find((x) => x && x.id === c.id);
    if (!l) { e.push(`choix ${c.id} sans ligne dans tests/regles-choix.json : écrire son test, sa panne (la règle contraire) et « non_couvert » ; ${aRefaire(c)}`); continue; }
    if (nb(c.id) > 1) e.push(`choix ${c.id} : ligne en double`);
    if (l.empreinte !== empreinteChoix(c)) e.push(`choix ${c.id} changé : relire son test et sa panne, puis ${aRefaire(c)}`);
    if (l.parties !== undefined || fermees[c.id]) e.push(...ecartsParties(c, l, fermees[c.id]).map((x) => `choix ${c.id} : ${x}`));
    else if (l.sans_test !== undefined) {
      if (!fermes.includes(c.id)) e.push(`choix ${c.id} : « sans test » refusé, liste fermée`);
      if (!texte(l.sans_test && l.sans_test.raison) || !texte(l.sans_test && l.sans_test.etape)) e.push(`choix ${c.id} : sans test, raison et étape à écrire`);
      if (l.test || l.panne) e.push(`choix ${c.id} : à la fois testé et sans test`);
      if (code.includes(c.id)) e.push(`choix ${c.id} : cité dans le code, il lui faut un test`);
    } else {
      if (!texte(l.prouve)) e.push(`choix ${c.id} : « prouve » obligatoire (la seule chose que cette panne prouve, le reste du choix étant réputé non prouvé)`);
      if (!Array.isArray(l.non_couvert) || !l.non_couvert.every(texte)) e.push(`choix ${c.id} : « non_couvert » obligatoire (manques connus)`);
    }
  }
  for (const l of lignes) if (!l || !choix.some((c) => c.id === l.id)) e.push(`ligne sans choix : ${l ? l.id : 'vide'}`);
  return e;
}

/**
 * Règles de classement des sociétés : une ligne par règle, même ordre, exemple rendu par elle avec sa catégorie, jamais en sens inverse ni sur un autre compte. Jamais un motif dans le message.
 * @param {Record<string, any>} entites @param {any[]} lignes @param {(ligne: any, entite: string) => { regle: string | null, categorie: any }} rendue
 */
export function ecartsEntites(entites, lignes, rendue) {
  const e = /** @type {string[]} */ ([]);
  for (const [ent, cfg] of Object.entries(entites)) {
    const siennes = lignes.filter((l) => l && l.entite === ent);
    (cfg.regles || []).forEach((/** @type {any} */ r, /** @type {number} */ i) => {
      const ou = `${ent} › ${r.id}`, coller = `{"entite": "${ent}", "id": "${r.id}", "empreinte": "${empreinteRegle(r)}", "exemple": [compte, sens, libellé inventé]}`, ls = siennes.filter((l) => l.id === r.id);
      if (ls.length !== 1) { e.push(`règle ${ou} : ${ls.length ? 'ligne en double' : `sans ligne ; ${coller}`}`); return; }
      if (ls[0].empreinte !== empreinteRegle(r)) e.push(`règle ${ou} changée ; ${coller}`);
      if (siennes.indexOf(ls[0]) !== i) e.push(`règle ${ou} déplacée : la première qui convient gagne, relire les exemples`);
      const x = ls[0].exemple;
      if (!Array.isArray(x) || x.length !== 3 || !texte(x[0]) || !['debit', 'credit'].includes(x[1]) || !texte(x[2])) { e.push(`règle ${ou} : exemple mal écrit`); return; }
      const essai = (/** @type {string} */ compte, /** @type {string} */ sens) => rendue({ compte, montant: sens === 'debit' ? -100 : 100, libelle: x[2] }, ent), vue = essai(x[0], x[1]);
      if (vue.regle !== r.id) e.push(`règle ${ou} : son exemple est rendu par ${vue.regle || 'aucune règle'}`);
      else if (court(vue.categorie) !== court(r.categorie)) e.push(`règle ${ou} : catégorie rendue différente de la règle écrite`);
      // la règle s'arrête où elle le dit : même libellé, sens inverse ou autre compte
      if (r.sens && essai(x[0], x[1] === 'debit' ? 'credit' : 'debit').regle === r.id) e.push(`règle ${ou} : rendue malgré le sens inverse`);
      if (r.comptes && essai('compte-inconnu', x[1]).regle === r.id) e.push(`règle ${ou} : rendue sur un autre compte`);
    });
  }
  for (const l of lignes) if (!l || !((entites[l.entite] || {}).regles || []).some((/** @type {any} */ r) => r.id === l.id)) e.push(`ligne sans règle : ${l ? `${l.entite} › ${l.id}` : 'vide'}`);
  return e;
}

// Point 1 « appli indépendante » (07/12/2026, exigence T13) : relevé des valeurs de l'utilisateur écrites dans le code.
// Le code (api/, public/, scripts/) ne doit contenir aucune année fixe, aucun bien, aucune société, aucun cabinet, aucun
// fournisseur ou contact personnel, aucun prénom : tout vient des réglages (config/*.json). Les commentaires ne comptent pas
// (lecture par l'analyseur espree, qui ne voit que le code) ; les tests et config/ ne comptent pas.
// Usage : importé par tests/valeurs-en-dur.test.js ; `node tests/_valeurs_en_dur.mjs --maj` met à jour la liste des cas
// connus (tests/valeurs-en-dur.connues.json) SEULEMENT à la baisse : un cas nouveau n'y entre jamais par ce chemin.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const req = createRequire(import.meta.url);
const espree = req('espree');
export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DOSSIERS = ['api', 'public', 'scripts'];
export const FICHIER_CONNUS = path.join(RACINE, 'tests', 'valeurs-en-dur.connues.json');

export const plier = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Mots trop courants pour désigner l'utilisateur à eux seuls (« Saint-Maurice » est repéré par « maurice »).
const MOTS_COMMUNS = new Set(['saint', 'sainte', 'studio', 'invest', 'gestion', 'societe', 'compta', 'perso', 'tous', 'biens', 'releves',
  'bancaires', 'impots', 'comptable', 'controle', 'societes', 'conseil', 'consulting', 'france', 'groupe', 'holding']);

/** Mots qui désignent l'utilisateur, lus dans SES réglages : une autre personne aura les siens, repérés de la même façon. */
export function motsDesReglages(dossierConfig = path.join(RACINE, 'config')) {
  const lire = (f) => { try { return JSON.parse(readFileSync(path.join(dossierConfig, f), 'utf8')); } catch { return {}; } };
  const lmnp = lire('lmnp.json'), gestion = lire('gestion.json'), fci = lire('fci.json'), chelsy = lire('chelsy.json');
  const mots = { lieu: new Set(), societe: new Set() };
  const ajouter = (cat, nom) => {
    const p = plier(nom).replace(/\(.*?\)/g, ' ');
    const parts = p.split(/[^a-z0-9]+/).filter(Boolean);
    if (parts.length === 1 && parts[0].length >= 3 && !MOTS_COMMUNS.has(parts[0])) mots[cat].add(parts[0]);
    for (const w of parts) if (w.length >= 5 && !MOTS_COMMUNS.has(w)) mots[cat].add(w);
  };
  for (const b of lmnp.biens || []) if (b.type === 'bien') { ajouter('lieu', b.nom); ajouter('lieu', b.nomCourt); }
  for (const c of [fci, chelsy]) if (c.identite) { ajouter('societe', c.identite.nom); if (c.identite.siren) mots.societe.add(String(c.identite.siren)); }
  for (const [id, s] of Object.entries(gestion.societes || {})) if (['Professionnel', 'Immobilier'].includes(s.domaine) && id !== 'participations') { ajouter('societe', id); ajouter('societe', s.nom); }
  for (const s of Object.values(chelsy.annee2025 && chelsy.annee2025.sci || {})) if (s && s.source) { const m = /^(?:Plaquette|Bilan)\s+(.+?)\s+20\d\d/.exec(s.source); if (m) ajouter('societe', m[1]); }
  for (const n of Object.values(chelsy.sciNoms || {})) ajouter('societe', n);
  return mots;
}

// Valeurs de l'utilisateur qui ne sont pas (encore) dans ses réglages : prénom, cabinet, fournisseurs et contacts à lui.
// Elles sont écrites ici, dans un test, exprès : les tests ne comptent pas comme « code ».
export const MOTS_FIXES = {
  personne: ['franck', 'chelli', 'anais', 'sylvain', 'soubrier', 'frederic', 'vanessa'],
  cabinet: ['fideliance'],
  fournisseur: ['cleerz', 'etcgestion', 'etc gestion', 'ag2r', 'la mondiale', 'kolimmo', 'kereis', 'neos-immo', 'satisfeco', 'tryba', 'accm', 'saur', 'ohm', 'othenys', 'nogent', 'suffren', 'raspail'],
  societe: ['les 3m', 'les3m', 'freeriders', 'trident', 'altedis']
};

// Faux positifs vérifiés à la main (07/12) : versions d'interfaces techniques, pas des années de l'utilisateur.
export const EXEMPTES = new Set(['2023-06-01', '2026-03-11', '2025-06-18']);
// Arborescence OneDrive de l'utilisateur (« 02 - Activités Professionnelles/21.FCI ») : la sienne, pas celle d'un autre.
const DOSSIER = /(?<![0-9])[0-9]{2,3} ?- [a-z][^/]{1,60}\//g;
const ADRESSE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const ADRESSES_NEUTRES = /^(no-?reply|noreply|exemple|example|test|nom|prenom|vous|toi)@|@(example|exemple)\./i;
const ANNEE = /(?<![0-9])20(?:2[3-9]|30)(?![0-9])/g;
// Une année citée avec un texte de loi (« loi de finances 2025 », « loi du 19/11/2024 », « Conseil d'État (15/04/2015) ») est un fait
// juridique, pas une valeur de l'utilisateur : elle n'est pas comptée.
const LOI = /(loi de finances|loi du|lfss|decret|arrete|ordonnance|conseil d'etat|bofip)[^.;]{0,20}?(?<![0-9])20[0-9]{2}(?![0-9])/g;

function motifs(dossierConfig) {
  const r = motsDesReglages(dossierConfig);
  const out = [];
  const lettres = (w) => new RegExp(`(?<![a-z0-9])${echapper(w).replace(/[ -]/g, '[ -]?')}(?![a-z0-9])`, 'g');
  for (const [cat, set] of Object.entries(r)) for (const w of set) out.push([cat, w, lettres(w)]);
  for (const [cat, liste] of Object.entries(MOTS_FIXES)) for (const w of liste) if (!out.some((x) => x[1] === w)) out.push([cat, w, lettres(w)]);
  return out;
}

// Fichiers écrits depuis config/ par un script (copie des réglages, pas du code) : ils portent les valeurs exprès.
const GENERES = new Set([path.join('public', 'reglages.js')]);

function fichiers(d) {
  let o = [];
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'vendor') o = o.concat(fichiers(p)); } else if (/\.(m?js|cjs|html)$/.test(e.name) && !/\.min\.js$/.test(e.name) && !GENERES.has(path.relative(RACINE, p))) o.push(p);
  }
  return o;
}

/** Relevé : [{ fichier, ligne, cat, mot, texte }] pour chaque valeur trouvée dans le code (une par mot et par morceau de code). */
export function releve(racine = RACINE, dossierConfig = path.join(RACINE, 'config')) {
  const M = motifs(dossierConfig);
  const out = [];
  for (const dossier of DOSSIERS) for (const f of fichiers(path.join(racine, dossier)).sort()) {
    const rel = path.relative(racine, f).split(path.sep).join('/');
    const src = readFileSync(f, 'utf8');
    const voir = (texte, ligne, nature) => {
      if (EXEMPTES.has(texte)) return;
      const t = plier(texte);
      for (const m of t.replace(LOI, ' ').match(ANNEE) || []) out.push({ fichier: rel, ligne, cat: 'annee', mot: m, texte: texte.slice(0, 120), nature });
      for (const [cat, w, re] of M) { re.lastIndex = 0; const n = (t.match(re) || []).length; for (let i = 0; i < n; i++) out.push({ fichier: rel, ligne, cat, mot: w, texte: texte.slice(0, 120), nature }); }
      for (const d of t.match(DOSSIER) || []) out.push({ fichier: rel, ligne, cat: 'dossier', mot: d.replace(/\/$/, ''), texte: texte.slice(0, 120), nature });
      for (const a of texte.match(ADRESSE) || []) if (!ADRESSES_NEUTRES.test(a)) out.push({ fichier: rel, ligne, cat: 'contact', mot: plier(a), texte: texte.slice(0, 120), nature });
    };
    if (f.endsWith('.html')) {
      // HTML : texte et attributs, sans commentaires ; les <script> en ligne sont lus comme du texte (rare ici)
      src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')).split('\n').forEach((l, i) => voir(l, i + 1, 'html'));
      continue;
    }
    let ast;
    try { ast = espree.parse(src, { ecmaVersion: 'latest', sourceType: 'module', loc: true }); } catch {
      try { ast = espree.parse(src, { ecmaVersion: 'latest', sourceType: 'script', loc: true }); } catch (e) { out.push({ fichier: rel, ligne: 0, cat: 'illisible', mot: 'illisible', texte: String(e.message), nature: 'erreur' }); continue; }
    }
    const marcher = (n) => {
      if (!n || typeof n.type !== 'string') return;
      const l = n.loc ? n.loc.start.line : 0;
      if (n.type === 'Literal') {
        if (n.regex) voir(n.regex.pattern, l, 'regex');
        else if (typeof n.value === 'string') voir(n.value, l, 'texte');
        else if (typeof n.value === 'number' && Number.isInteger(n.value) && n.value >= 2023 && n.value <= 2030) out.push({ fichier: rel, ligne: l, cat: 'annee', mot: String(n.value), texte: String(n.raw), nature: 'nombre' });
      } else if (n.type === 'TemplateElement') voir(n.value.cooked || '', l, 'texte');
      else if (n.type === 'Identifier' || n.type === 'PrivateIdentifier') { const m = /(?<![0-9])20(?:2[3-9]|30)(?![0-9])/.exec(n.name); if (m) out.push({ fichier: rel, ligne: l, cat: 'annee', mot: 'nom:' + n.name, texte: n.name, nature: 'nom' }); }
      for (const k of Object.keys(n)) {
        if (k === 'loc' || k === 'range' || k === 'parent') continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach(marcher); else if (v && typeof v === 'object') marcher(v);
      }
    };
    marcher(ast);
  }
  return out;
}

/** Comptes par fichier puis « catégorie:mot » (une ligne qui bouge ne change rien ; un cas de plus, si). */
export function comptes(liste) {
  const c = {};
  for (const x of liste) { const k = `${x.cat}:${x.mot}`; (c[x.fichier] ||= {})[k] = (c[x.fichier][k] || 0) + 1; }
  return Object.fromEntries(Object.keys(c).sort().map((f) => [f, Object.fromEntries(Object.entries(c[f]).sort())]));
}

export const lireConnus = () => JSON.parse(readFileSync(FICHIER_CONNUS, 'utf8'));

/** Écarts entre le relevé et la liste des cas connus : nouveaux (interdits) et corrigés (à retirer de la liste). */
export function ecarts(actuel, connus) {
  const nouveaux = [], corriges = [];
  for (const [f, cles] of Object.entries(actuel)) for (const [k, n] of Object.entries(cles)) { const a = (connus.cas[f] || {})[k] || 0; if (n > a) nouveaux.push({ fichier: f, cle: k, avant: a, maintenant: n }); }
  for (const [f, cles] of Object.entries(connus.cas)) for (const [k, a] of Object.entries(cles)) { const n = (actuel[f] || {})[k] || 0; if (n < a) corriges.push({ fichier: f, cle: k, avant: a, maintenant: n }); }
  return { nouveaux, corriges };
}

export const total = (c) => Object.values(c).reduce((s, x) => s + Object.values(x).reduce((t, n) => t + n, 0), 0);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const actuel = comptes(releve());
  if (process.argv.includes('--creer')) {
    writeFileSync(FICHIER_CONNUS, JSON.stringify({ note: "Cas connus de valeurs de l'utilisateur écrites dans le code (exigence T13, 07/12/2026), à corriger par les points 2 à 5. Ne s'allonge jamais : `node tests/_valeurs_en_dur.mjs --maj` ne fait que baisser les nombres.", cas: actuel }, null, 1) + '\n');
    console.log(`liste créée : ${total(actuel)} cas`);
  } else if (process.argv.includes('--maj')) {
    const connus = lireConnus();
    const { nouveaux } = ecarts(actuel, connus);
    if (nouveaux.length) { console.error('Refusé : nouvelles valeurs écrites dans le code, à mettre dans les réglages :\n' + nouveaux.map((x) => `  ${x.fichier} ${x.cle} (${x.avant} → ${x.maintenant})`).join('\n')); process.exit(1); }
    const avant = total(connus.cas);
    writeFileSync(FICHIER_CONNUS, JSON.stringify({ ...connus, cas: actuel }, null, 1) + '\n');
    console.log(`liste mise à jour : ${avant} → ${total(actuel)} cas`);
  } else {
    const l = releve();
    for (const x of l) console.log(`${x.fichier}:${x.ligne}\t${x.cat}\t${x.mot}\t${x.texte.replace(/\s+/g, ' ').slice(0, 90)}`);
    console.log(`total : ${l.length}`);
  }
}

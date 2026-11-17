#!/usr/bin/env node
// Mémoire totale (17/11, demande de Franck) : à la fin de chaque réponse de Claude Code, la discussion entière
// (ce que Franck a dit, ce que Claude a répondu, titre) est copiée dans la mémoire Mon QG (Supabase, un dossier par discussion).
// Toute future discussion la retrouve avec l'outil « memoire ». Ne bloque jamais : erreurs ignorées, sortie 0.
// Passe par l'API Supabase reliée à l'environnement cloud (identifiants ajoutés par le proxy, aucune clé ici).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';

const PROJET = process.env.MEMOIRE_SUPABASE_PROJET || 'anhlphraaqccbymctahl';
const fin = () => process.exit(0);
if (process.env.GITHUB_ACTIONS || process.env.MEMOIRE_OFF === '1') fin();

let entree = {};
try { entree = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { fin(); }
const chemin = entree.transcript_path;
if (!chemin || !fs.existsSync(chemin)) fin();

const coupe = (s, n) => { s = String(s || '').replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// texte tapé par Franck (pas les rappels du système ni les résultats d'outils)
const texteFranck = (c) => {
  const t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n') : '';
  if (!t || (Array.isArray(c) && c.some((b) => b && b.type === 'tool_result'))) return '';
  return t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/<(command|local-command)[\s\S]*?<\/\1[^>]*>/g, '').trim();
};

let titre = '', debut = null;
const echanges = [];
for (const ligne of fs.readFileSync(chemin, 'utf8').split('\n')) {
  if (!ligne) continue;
  let d; try { d = JSON.parse(ligne); } catch { continue; }
  if (d.type === 'ai-title' && d.aiTitle) titre = d.aiTitle;
  if (d.isSidechain) continue;
  if (d.type === 'user' && d.message) {
    const t = texteFranck(d.message.content);
    if (t) { echanges.push({ quand: d.timestamp || null, franck: coupe(t, 2000), claude: '' }); if (!debut) debut = d.timestamp || null; }
  } else if (d.type === 'assistant' && d.message && Array.isArray(d.message.content) && echanges.length) {
    const t = d.message.content.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n').trim();
    if (t) { const e = echanges[echanges.length - 1]; e.claude = coupe((e.claude ? e.claude + '\n' : '') + t, 3000); }
  }
}
if (!echanges.length) fin();

const suffixe = String(process.env.CLAUDE_CODE_REMOTE_SESSION_ID || '').replace(/^(cse|session)_/, '');
const id = suffixe ? 'cc-' + suffixe : 'cc-' + (entree.session_id || crypto.randomUUID());
const dernier = echanges[echanges.length - 1];
const fiche = {
  id, titre: coupe(titre || echanges[0].franck, 120), debut,
  resume: coupe('Dernière demande : ' + dernier.franck + (dernier.claude ? '\nDernière réponse : ' + dernier.claude : ''), 1500),
  echanges: echanges.slice(-200), origine: 'claude-code',
  lien: suffixe ? 'https://claude.ai/code/session_' + suffixe : null
};
const json = JSON.stringify(fiche);
let tag = 'm' + crypto.randomBytes(6).toString('hex');
while (json.includes('$' + tag + '$')) tag = 'm' + crypto.randomBytes(6).toString('hex');
const sql = `select public.qg_enregistrer_discussion($${tag}$${json}$${tag}$::jsonb)`;
spawnSync('curl', ['-sS', '--max-time', '20', '-o', '/dev/null', '-X', 'POST', `https://api.supabase.com/v1/projects/${PROJET}/database/query`, '-H', 'Content-Type: application/json', '--data-binary', '@-'],
  { input: JSON.stringify({ query: sql }), timeout: 25000 });
fin();

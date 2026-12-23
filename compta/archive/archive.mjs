#!/usr/bin/env node
// Robot « Archive des pièces » (lot 74a-archive, étape 74) : node compta/archive/archive.mjs --an=2025
// 1) demande à l'appli les pièces notées de l'exercice, les documents cités par les jeux des robots (lot 74b) et les copies présentes ; 2) relit chaque original sans copie (SHA-256), puis
// demande à OneDrive de le copier ; 3) relit CHAQUE copie en entier et compare son SHA-256 à celui de la pièce en base ; 4) note les
// copies justes. Vert seulement si toutes les copies sont relues justes et si rien ne manque (docs/lancements/LOT-74a-archive.json).
// Journal PUBLIC : nombres et codes fixes seulement ; jamais une empreinte, un nom, un identifiant ni un lien. Rien n'est supprimé.
import { pathToFileURL } from 'node:url';
import { appli } from '../preuves/charger.mjs';
import { quickXorHash } from '../preuves/fichier-direct.js';

const EN_MEME_TEMPS = 4, ESSAIS_COPIE = 6, LOT_NOTES = 50;
const CODES = ['aucune-piece', 'aucun-jeu', 'jeu-absent', 'liens-absents', 'dossier-partage', 'liste-incomplete', 'dossier-non-cree', 'acces-refuse', 'injoignable', 'demande-illisible', 'empreinte-inconnue', 'stockage-plein', 'copie-non-conforme', 'note-non-relue'];
const code = (/** @type {any} */ r) => { const c = r && (r.code || r.erreur); return CODES.includes(c) ? c : 'autre'; };
const ARRETS = ['stockage-plein', 'acces-refuse', 'dossier-partage', 'dossier-non-cree', 'liste-incomplete'];

/** @template T @param {T[]} l @param {(x: T) => Promise<void>} f */
async function parPaquets(l, f) { for (let i = 0; i < l.length; i += EN_MEME_TEMPS) await Promise.all(l.slice(i, i + EN_MEME_TEMPS).map(f)); }

/**
 * @param {number} an
 * @param {{ appel?: (q: string, corps?: any) => Promise<any>, log?: (m: string) => void, dormir?: (ms: number) => Promise<any> }} [o]
 * @returns {Promise<number>} code de sortie
 */
export async function archiver(an, { appel = appli, log = console.log, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  const q = `op=archive&an=${an}`;
  const n = { change: 0, introuvable: 0, aProuver: 0, injoignable: 0, attente: 0, differente: 0, disparue: 0, nonNotee: 0 };
  const e = await appel(q, { mode: 'etat' });
  if (!e || !e.ok || !Array.isArray(e.fichiers) || !e.fichiers.length) { log(`archive ${an} : arrêt, code ${code(e)} ; rien n'est prouvé`); return 1; }
  /** @type {{ sha: string, copie: boolean, notee: boolean }[]} */ const fichiers = e.fichiers;
  log(`archive ${an} : pièces ${e.pieces}, liées ${e.liees}, documents ${e.documents}, lignes de société reliées ${e.reliees}, empreintes ${fichiers.length}`);
  n.disparue = fichiers.filter((f) => !f.copie && f.notee).length;

  /** @type {Set<string>} */ const demandees = new Set(), presentes = new Set(fichiers.filter((f) => f.copie).map((f) => f.sha));
  let arret = '';
  await parPaquets(fichiers.filter((f) => !f.copie), async ({ sha }) => {
    if (arret) return;
    let raison = /** @type {'change' | 'introuvable' | 'injoignable'} */ ('introuvable');
    for (let rang = 0; rang < 100; rang++) { // même contenu rangé à plusieurs endroits : un seul original encore juste suffit
      const o = await appel(`${q}&quoi=original&sha=${sha}&rang=${rang}`);
      if (!o || !o.ok) {
        if (o && o.erreur === 'plus-de-source') break;
        if (o && o.erreur === 'introuvable') continue;
        raison = 'injoignable'; break;
      }
      if (o.empreinte !== sha) { raison = 'change'; continue; }
      const octets = Buffer.from(o.contenu, 'base64');
      const c = await appel(q, { mode: 'copier', sha, taille: octets.length, quickXor: quickXorHash(octets) });
      if (c && c.ok) demandees.add(sha);
      else if (c && c.code === 'original-change') n.change++;
      else if (c && c.code === 'sans-empreinte-microsoft') n.aProuver++;
      else { n.injoignable++; if (ARRETS.includes(code(c))) arret = code(c); }
      return;
    }
    n[raison]++;
  });
  if (arret) log(`archive ${an} : copies arrêtées, code ${arret}`);

  // copie différée : la réponse de Microsoft ne prouve rien, seul le dossier relu compte
  for (let essai = 1; essai <= ESSAIS_COPIE && [...demandees].some((s) => !presentes.has(s)); essai++) {
    await dormir(essai * 5000);
    const r = await appel(q, { mode: 'etat' });
    if (r && r.ok && Array.isArray(r.fichiers)) for (const f of r.fichiers) if (f.copie) presentes.add(f.sha);
  }
  n.attente = [...demandees].filter((s) => !presentes.has(s)).length;

  /** @type {{ sha: string, taille: number, quickXor: string }[]} */ const justes = [];
  await parPaquets([...presentes], async (sha) => {
    const c = await appel(`${q}&quoi=copie&sha=${sha}`);
    if (!c || !c.ok) { n.injoignable++; return; }
    if (c.empreinte !== sha) { n.differente++; return; }
    const octets = Buffer.from(c.contenu, 'base64');
    justes.push({ sha, taille: octets.length, quickXor: quickXorHash(octets) });
  });
  for (let i = 0; i < justes.length; i += LOT_NOTES) {
    const lot = justes.slice(i, i + LOT_NOTES), r = await appel(q, { mode: 'noter', copies: lot });
    if (!r || !r.ok) { n.nonNotee += lot.length; log(`archive ${an} : note refusée, code ${code(r)}`); }
  }

  const raisons = Object.entries({ 'original changé': n.change, 'original introuvable': n.introuvable, 'à prouver': n.aProuver, injoignable: n.injoignable, 'copie en attente': n.attente, 'copie différente': n.differente, 'copie disparue': n.disparue,
    'non notée': n.nonNotee, 'fichier sans empreinte': e.sansEmpreinte, 'liée sans pièce': e.lieesSansPiece,
    'document sans fiche': e.docSansFiche, 'ligne reliée sans document': e.relieesSansDoc, 'société sans classement': e.sansClassement }).filter(([, v]) => v);
  // jamais « 0 écart » si le compte n'y est pas, même sans raison nommée
  const manque = fichiers.length - justes.length, ecarts = raisons.reduce((s, [, v]) => s + Number(v), 0) || manque;
  log(`archive ${an} : copies relues justes ${justes.length} sur ${fichiers.length}, ${ecarts} écart(s)${raisons.length ? ` : ${raisons.map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}`);
  return ecarts || manque || !justes.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const an = Number((process.argv.slice(2).find((a) => a.startsWith('--an=')) || '').slice(5));
  if (!Number.isInteger(an) || an < 2000 || an > 2100) { console.log('archive : année illisible'); process.exitCode = 1; } else {
    archiver(an).then((c) => { process.exitCode = c; }, () => { console.log('archive : erreur du robot, rien n\'est prouvé'); process.exitCode = 1; });
  }
}

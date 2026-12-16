// D287 (16/12/2026, Franck : « pourquoi tu ne l'as pas déjà écrit ? ») : chemin suivi le 16/12 pour les versements Airbnb encaissés
// par un AUTRE profil que celui du compte (co-hôte), rejoué par le robot, sans IA, à la suite des rapports, dans la même session :
// Revenus › « Afficher en tant que co-hôte » › profil › « Consulter les revenus » › « Montant payé » › « Exporter au format CSV ».
// Lecture seule. Airbnb peut demander un code (SMS, puis code secret) : le robot s'arrête, ne fait rien envoyer et ne tape rien.
// Nom du profil : regles.json de OneDrive (« cohotes », hors GitHub). Fichier rangé tel que reçu : rien de recalculé, rien d'écrasé.
import fs from 'node:fs';
import path from 'node:path';
import { anFini } from './fouille.mjs';
import { lireCSV } from '../api/_lmnp_nuits.js';

// Seuls libellés cliqués, mot pour mot, plus le nom du profil et le bouton d'export (liste fermée, plus stricte que boutonPermis, qui
// refuse « Montant payé » à cause de « pay ») : aucun ne modifie, n'envoie ni ne paie.
const PERMIS = ['Afficher en tant que co-hôte', 'Consulter les revenus', 'Montant payé'];
const net = (t) => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
/** Vrai export de versements : en-têtes attendus et au moins un versement. */
export const exportLisible = (texte) => /^\ufeff?Date,[^\n]*\bType,[^\n]*Logement,[^\n]*Montant,[^\n]*Revenus bruts/.test(String(texte)) && /\n[\d/]+,[\d/]*,Payout,/.test(String(texte));
/** Adresse d'où l'export peut être lu : Airbnb ou son stockage « airbnb-payments ». */
export const adresseExport = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && (/(^|\.)airbnb\.(fr|com)$/.test(x.hostname) || /^airbnb-payments\.s3[a-z0-9.-]*\.amazonaws\.com$/.test(x.hostname)); } catch { return false; } };
/** Logements nommés dans l'export (colonne « Logement »), sans doublon. */
export const logementsLus = (texte) => [...new Set(lireCSV(texte).map((l) => net(l.Logement)).filter(Boolean))];
/** Dossier et nom : année du dernier mois fini. Le nom commence par la date : l'appli ne le prend pas pour l'export du compte principal. */
export const placeExport = (c, jour) => { const an = String(anFini(jour)); return { dossier: c.dossier.split('{AAAA}').join(an).split('{AA}').join(an.slice(2)), nom: `${jour} - ${c.nom}.csv` }; };

/** @param {any} page @param {any} s @param {any} b @param {number} fin @param {{ log: (t: string) => void, jour: string, onedrive: string|null, prive: any, pause?: number }} o */
export async function prendreCohote(page, s, b, fin, o) {
  const c = s.cohote, prive = ((o.prive || {}).cohotes || {})[s.id] || {}, profil = net(prive.profil), logements = (prive.logements || []).map(net);
  if (!c || Date.now() > fin) return;
  const dit = (t) => { b.erreur = b.erreur || `co-hôte : ${t}`; o.log(`[${s.id}] co-hôte : ${t}`); };
  if (!profil || !logements.length || !o.onedrive) return dit('nom du profil ou logements (regles.json, « cohotes ») ou OneDrive absent : rien ouvert');
  const p = placeExport(c, o.jour), dossier = path.join(o.onedrive, p.dossier), vers = path.join(dossier, p.nom), motif = new RegExp(s.attenduExport || '(?!)', 'i');
  if ((fs.existsSync(dossier) ? fs.readdirSync(dossier) : []).some((x) => motif.test(x) && x.slice(0, 7) === o.jour.slice(0, 7))) { b.deja++; return o.log(`[${s.id}] co-hôte : export du mois déjà rangé, pas rejoué`); }
  const pause = o.pause ?? 5000, fenetre = page.getByRole('dialog').last(), prenom = profil.split(' ')[0];
  const cliquer = async (ou, t) => { if (!PERMIS.includes(t) && t !== profil) throw new Error(`bouton « ${t} » non permis`); await ou.getByText(t, { exact: true }).first().click({ timeout: 10000 }); await page.waitForTimeout(pause); };
  const codeDemande = async () => /deux [ée]tapes|code de v[ée]rification|code secret/i.test(await fenetre.innerText({ timeout: 2000 }).catch(() => ''));
  const bonProfil = async () => net(await page.locator('body').innerText()).includes(`Revenus perçus par ${prenom} `);
  await page.goto(s.documents, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(pause);
  await cliquer(page, 'Afficher en tant que co-hôte');
  if (await fenetre.getByText(profil, { exact: true }).count() !== 1) return dit('profil absent de la liste (ou en double) : rien pris');
  await cliquer(fenetre, profil);
  await cliquer(fenetre, 'Consulter les revenus');
  if (await codeDemande()) return dit('Airbnb demande un code : geste de Franck, rien envoyé ni tapé');
  if (!(await bonProfil())) return dit('la page n’affiche pas les revenus du profil : rien pris');
  await cliquer(page, 'Montant payé');
  if (await codeDemande()) return dit('Airbnb demande un code : geste de Franck, rien envoyé ni tapé');
  const entete = net(await page.locator('body').innerText());
  if (!/\/earnings\/\d+\/paid/.test(page.url()) || !entete.includes(`Transactions effectuées ${profil} `) || !(await bonProfil())) return dit('page « Transactions effectuées » du profil pas atteinte : rien pris');
  await page.getByRole('button', { name: 'Exporter au format CSV' }).last().click({ timeout: 10000 });
  await page.waitForTimeout(pause);
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }).catch(() => null), fenetre.getByRole('button', { name: /Exporter au format CSV/ }).last().click({ timeout: 10000 })]);
  if (!d || !adresseExport(d.url())) return dit('export pas reçu');
  const r = await page.context().request.get(d.url()), corps = r.ok() ? await r.body() : Buffer.alloc(0); // Chrome annule l'enregistrement (vu le 16/12) : relu à son adresse
  if (!exportLisible(corps.toString('utf8'))) return dit('export illisible : pas rangé');
  const autres = logementsLus(corps.toString('utf8')).filter((x) => !logements.includes(x));
  if (autres.length) return dit(`logement inconnu dans l'export (${autres.length}) : à vérifier, pas rangé`);
  if (fs.existsSync(vers)) return dit('un autre export du même jour est déjà rangé : rien écrasé');
  fs.mkdirSync(dossier, { recursive: true });
  fs.writeFileSync(vers, corps);
  b.pris++; o.log(`[${s.id}] co-hôte : pris et rangé : ${p.nom}`);
}

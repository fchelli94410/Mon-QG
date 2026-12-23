// SEC4 (23/12/2026) : tableau local des mots de passe, une ligne par site (fenêtre : pc/mots-de-passe.bat).
// Ce fichier ne lit JAMAIS un mot de passe : il ne reçoit du coffre que le nom des cases, leur date, leur identifiant et
// « rempli ou vide ». La fenêtre (pc/mots-de-passe.ps1) écrit elle-même dans le coffre de Windows et relit pour la coche.
// L'historique des essais vient du journal du robot (source unique) ; seul l'historique des enregistrements est gardé à part.
//   node pc/mots-de-passe.mjs --etat              le tableau en texte (à lire avant de dire qu'un mot de passe manque)
//   node pc/mots-de-passe.mjs --lignes            les lignes pour la fenêtre (JSON)
//   node pc/mots-de-passe.mjs --enregistre=<id>   après un enregistrement relu : date gardée, nouvel essai permis au robot
//   node pc/mots-de-passe.mjs --code-windows      appels de Windows communs avec pc/coffre.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TYPE_CS, marquerNouveau, caseNumero } from './coffre.mjs';
import { CAUSE } from './seance.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const INDEX = path.join(os.homedir(), 'IndexDocs');
const HISTO = 'mots-de-passe-historique.json';

// Cases du coffre sans leur secret : nom, identifiant, date d'écriture (UTC), remplie ou non.
export const TYPE_LISTE = `Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class CasesQG {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct CREDENTIAL { public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten; public int CredentialBlobSize; public IntPtr CredentialBlob;
    public int Persist; public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName; }
  [DllImport("advapi32.dll", EntryPoint = "CredEnumerateW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredEnumerate(string filtre, int flags, out int nombre, out IntPtr liste);
  [DllImport("advapi32.dll")] static extern void CredFree(IntPtr p);
  public static string[][] Lister() {
    int n; IntPtr l; var r = new List<string[]>();
    if (!CredEnumerate("MonQG:*", 0, out n, out l)) { int e = Marshal.GetLastWin32Error(); if (e == 1168) return r.ToArray(); throw new System.ComponentModel.Win32Exception(e); }
    try { for (int i = 0; i < n; i++) {
      var c = (CREDENTIAL)Marshal.PtrToStructure(Marshal.ReadIntPtr(l, i * IntPtr.Size), typeof(CREDENTIAL));
      long t = ((long)c.LastWritten.dwHighDateTime << 32) | (uint)c.LastWritten.dwLowDateTime;
      r.Add(new string[] { c.TargetName, c.UserName ?? "", t > 0 ? DateTime.FromFileTimeUtc(t).ToString("yyyy-MM-ddTHH:mm:ssZ") : "", c.CredentialBlobSize > 0 ? "1" : "" }); } }
    finally { CredFree(l); }
    return r.ToArray();
  }
}
'@
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
`;

/** Cases du coffre : { orange: { identifiant, ecrit, rempli } }. Une panne se dit, elle ne vaut jamais « aucune case ». */
export function lireCases() {
  if (process.platform !== 'win32') throw new Error('le coffre de Windows n’existe que sur le PC');
  const code = `${TYPE_LISTE}ConvertTo-Json -Compress -Depth 3 -InputObject @([CasesQG]::Lister())`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  if (r.status !== 0) throw new Error('coffre de Windows illisible');
  let l; try { l = JSON.parse(r.stdout); } catch { throw new Error('coffre de Windows : réponse illisible'); }
  return rangerCases(l);
}
export function rangerCases(l) {
  const cases = {};
  for (const [nom, identifiant, ecrit, rempli] of l) {
    const m = /^MonQG:([a-z0-9]+)$/.exec(nom); // « :totp » : code secret à part, jamais un mot de passe de site
    if (m) cases[m[1]] = { identifiant, ecrit, rempli: rempli === '1' };
  }
  return cases;
}

/** Une ligne par site : sites du robot, puis sites du tableau de l'appli sans robot, puis sites en plus. */
export function listerSites(robot, depart, regles) {
  const sites = robot.filter((s) => !s.pasPret).map((s) => { // pasPret : pas un second identifiant (Arles se lit depuis le compte principal, D287)
    const [min, max] = regles.chiffres[s.id] || (s.clavierVirtuel ? [4, 12] : []);
    return { id: s.id, n: s.n || null, nom: s.nom, motif: s.identifiantMotif || '', min: min || 0, max: max || 0, robot: s.connexionSeule !== false };
  });
  const ids = sites.map((s) => s.id);
  for (const s of sites) s.numero = caseNumero(s, ids);
  const vus = new Set(sites.map((s) => s.n).filter(Boolean));
  for (const d of depart) if (d.n && !vus.has(d.n)) sites.push({ id: `n${d.n}`, n: null, nom: d.fiche.site, motif: '', min: 0, max: 0, robot: false });
  for (const s of regles.sitesEnPlus) if (!sites.some((x) => x.id === s.id)) sites.push({ id: s.id, n: null, nom: s.nom, motif: '', min: 0, max: 0, robot: false });
  return sites.map((s) => ({ ...s, sans: regles.sansMotDePasse[s.id] || '', jamais: regles.jamaisParLeRobot.includes(s.id) }));
}

// deux écritures dans le journal : pc/factures.mjs › RESULTATS (« connexion : ») et pc/seance.mjs › CAUSE (« pas de connexion seul — »)
const MOTS = [['connecté seul', 'reussi'], ['mot de passe refusé', 'refuse'], [CAUSE.refuse, 'refuse'], ['code SMS ou double authentification demandé', 'sms'], [CAUSE.code, 'sms'],
  ['captcha', 'captcha'], [CAUSE.captcha, 'captcha'], [CAUSE.page, 'pasAtteint'], ['déjà connecté', 'session'], [CAUSE.absent, 'absent']];
const RIEN_TENTE = /déjà faite? |déjà fait\)?$|page des documents inconnue|EN PAUSE/;
const RIEN_TAPE = /rien saisi|rien envoyé|introuvable/; // site ouvert, mais le mot de passe n'a pas été essayé
export const MARGE = 10 * 60000; // un essai dure 8 minutes au plus et s'écrit à sa fin : avant, il a pu prendre l'ancien mot de passe
export const TEXTES = { reussi: 'réussi', refuse: 'mot de passe refusé', sms: 'SMS ou validation demandé', captcha: 'captcha', pasAtteint: 'site pas atteint', pasTape: 'site pas atteint (mot de passe pas essayé)', session: 'session gardée (mot de passe pas essayé)', absent: 'absent du coffre', autre: 'pas essayé' };
/**
 * Journal du robot (heures en UTC) : { orange: [{ quand, resultat, essai }] }, du plus ancien au plus récent.
 * essai = le mot de passe a vraiment été soumis au site, ou le site a répondu ; les autres lignes restent dans l'historique.
 */
export function lireJournal(texte) {
  const h = {};
  for (const l of texte.split(/\r?\n/)) {
    const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d) \[([a-z0-9]+)\] (?:connexion : |[^:]{1,80} : pas de connexion seul — )(.*)$/.exec(l);
    if (!m) continue;
    let resultat = (MOTS.find(([r]) => m[4].startsWith(r)) || [0, 'autre'])[1];
    if (resultat === 'pasAtteint' && RIEN_TAPE.test(m[4])) resultat = 'pasTape';
    const essai = ['reussi', 'refuse', 'sms', 'captcha', 'pasAtteint', 'pasTape'].includes(resultat) && !RIEN_TENTE.test(m[4]);
    const e = { quand: `${m[1]}T${m[2]}:00Z`, resultat, essai };
    const liste = (h[m[3]] ??= []);
    const d = liste.at(-1);
    if (d && d.quand === e.quand && d.resultat === e.resultat) { d.essai = d.essai && e.essai; continue; } // même essai écrit deux fois
    liste.push(e);
  }
  return h;
}

/** La case que le robot lit vraiment : celle au nom du site d'abord, puis celle au numéro (pc/factures.mjs, connecterSeul). */
export function caseDuRobot(site, cases) {
  const noms = [site.id, ...(site.numero ? [site.numero] : [])].filter((k) => cases[k]?.rempli);
  const bonne = noms.find((k) => !site.motif || new RegExp(site.motif, 'i').test(cases[k].identifiant));
  return { nom: bonne || '', autreForme: !bonne && noms.length > 0 };
}

const ordre = { taper: 0, refuse: 1, forme: 1, attente: 2, ok: 3, sans: 4, jamais: 5 };
/** Une ligne du tableau. coche : 'verte', 'orange' ou ''. essais null = journal illisible (jamais « jamais essayé » à la place). */
export function ligne(site, cases, essais, enregistrements = []) {
  const base = { id: site.id, nom: site.nom, motif: site.motif, min: site.min, max: site.max, identifiant: '', enregistre: '', coche: '', champ: true, manque: false, dernier: null, historique: [] };
  if (site.jamais) return { ...base, champ: false, etat: 'jamais', texte: 'jamais par le robot' };
  const { nom, autreForme } = caseDuRobot(site, cases);
  const c = cases[nom];
  const vrais = (essais || []).filter((e) => e.essai);
  const dernier = vrais.length ? { ...vrais.at(-1), texte: TEXTES[vrais.at(-1).resultat] } : null;
  const historique = [...(essais || []).map((e) => ({ quand: e.quand, texte: TEXTES[e.resultat] })), ...enregistrements.map((q) => ({ quand: q, texte: 'mot de passe enregistré' }))].sort((a, b) => a.quand.localeCompare(b.quand));
  const l = { ...base, dernier, historique };
  const seul = site.robot === false ? ' ; le robot ne se connecte pas seul à ce site' : '';
  if (!c) {
    if (autreForme) return { ...l, etat: 'forme', manque: true, texte: 'identifiant de la mauvaise forme : à retaper' };
    return site.sans ? { ...l, etat: 'sans', texte: `pas de mot de passe : ${site.sans}` } : { ...l, etat: 'taper', manque: true, texte: `à taper${seul}` };
  }
  const plein = { ...l, identifiant: c.identifiant, enregistre: c.ecrit, coche: 'verte' };
  if (!essais) return { ...plein, etat: 'attente', texte: `enregistré ; historique non lu${seul}` };
  if (!c.ecrit) return { ...plein, etat: 'attente', texte: 'enregistré, date inconnue' };
  const ecart = dernier ? Date.parse(dernier.quand) + 60000 - Date.parse(c.ecrit) : -1; // journal à la minute
  if (ecart > 0 && ecart < MARGE) return { ...plein, etat: 'attente', texte: 'essai fait pendant l’enregistrement : à vérifier au prochain' };
  const apres = dernier && dernier.quand >= c.ecrit ? dernier : null;
  if (!apres) return { ...plein, etat: 'attente', texte: `${dernier ? 'nouveau mot de passe, pas encore essayé' : 'enregistré, jamais essayé'}${seul}` };
  if (apres.resultat === 'refuse') return { ...plein, coche: 'orange', etat: 'refuse', texte: 'mot de passe refusé : à retaper' };
  return { ...plein, etat: apres.resultat === 'reussi' ? 'ok' : 'attente', texte: TEXTES[apres.resultat] };
}

export function tableau(sites, cases, journal, histo = {}) {
  return sites.map((s) => ligne(s, cases, journal ? journal[s.id] || [] : null, histo[s.id] || []))
    .sort((a, b) => ordre[a.etat] - ordre[b.etat] || a.nom.localeCompare(b.nom, 'fr'));
}

const heure = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
/** Tableau en texte : aucun identifiant ni mot de passe. */
export function enTexte(lignes) {
  const coche = { verte: '[OK]', orange: '[REFUSÉ]', '': '[  ]' };
  const l = lignes.map((x) => [coche[x.coche], x.nom, x.texte, x.enregistre && `enregistré le ${heure(x.enregistre)}`, x.dernier && `dernier essai le ${heure(x.dernier.quand)} : ${TEXTES[x.dernier.resultat]}`].filter(Boolean).join(' | '));
  const manque = lignes.filter((x) => x.manque);
  return [...l, '', `${lignes.filter((x) => x.coche).length} enregistrés, ${manque.length} à taper${manque.length ? ` : ${manque.map((x) => x.nom).join(', ')}` : ''}`].join('\n');
}

const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function sitesDuPc() {
  try { return listerSites(json(path.join(ICI, 'sites-factures.json')).sites, json(path.join(ICI, '..', 'config', 'sites-depart.json')).sites, json(path.join(ICI, 'mots-de-passe.json'))); } catch { throw new Error('liste des sites illisible'); }
}
function lignesDuPc() {
  let journal = null; try { journal = lireJournal(fs.readFileSync(path.join(INDEX, 'factures-journal.txt'), 'utf8')); } catch { /* « historique non lu » écrit sur chaque ligne */ }
  let histo = {}; const f = path.join(INDEX, HISTO); if (fs.existsSync(f)) histo = json(f);
  return tableau(sitesDuPc(), lireCases(), journal, histo);
}
/** Date de l'enregistrement gardée (lue dans le coffre) ; marque pour le robot, qui efface ses essais de ce site à son prochain démarrage. */
export function noterEnregistrement(id, ecrit, { dossier = INDEX, maintenant = Date.now() } = {}) {
  const f = path.join(dossier, HISTO), h = fs.existsSync(f) ? json(f) : {};
  (h[id] ??= []).push(ecrit);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(h, null, 1)); fs.renameSync(`${f}.tmp`, f);
  marquerNouveau(id, dossier);
  const verrou = path.join(dossier, 'veilleur-en-cours.txt');
  if (fs.existsSync(verrou) && maintenant - fs.statSync(verrou).mtimeMs < 6 * 3600e3) return 'Enregistré. Le robot tourne : nouvel essai à un prochain passage.';
  return 'Enregistré et relu.';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [a] = process.argv.slice(2);
  try {
    if (a === '--code-windows') process.stdout.write(TYPE_CS);
    else if (a === '--lignes') process.stdout.write(JSON.stringify(lignesDuPc()));
    else if (a === '--etat') console.log(enTexte(lignesDuPc()));
    else if (a?.startsWith('--enregistre=')) {
      const id = a.slice(13), c = lireCases()[id];
      if (!sitesDuPc().some((s) => s.id === id)) throw new Error('site inconnu');
      if (!c?.rempli) throw new Error('case vide dans le coffre');
      console.log(noterEnregistrement(id, c.ecrit));
    } else { console.log('Usage : --etat, --lignes, --enregistre=<id>'); process.exitCode = 1; }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}

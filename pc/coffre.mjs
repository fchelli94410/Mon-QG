// Coffre des mots de passe du robot des factures (DC20, SEC4, 06/12/2026) : le Gestionnaire d'identification de Windows.
// Un identifiant générique « MonQG:<idSite> » par site (identifiant + mot de passe), et « MonQG:<idSite>:totp » pour le
// code secret d'une appli d'authentification. Lu et écrit par PowerShell (appel direct de CredRead/CredWrite d'advapi32,
// gratuit, déjà sur Windows, aucun paquet npm). Règles :
// - le secret passe seulement par l'entrée et la sortie du processus PowerShell (stdin/stdout), jamais en argument de
//   ligne de commande : la commande ne contient que le nom de la case du coffre (« MonQG:orange »), pas le secret ;
// - jamais dans un journal, bilan.json, une erreur, un fichier ou la console ;
// - seul pc/ranger-mot-de-passe.bat range un mot de passe (saisi masqué par Franck, directement dans PowerShell).
// Usage : node pc/coffre.mjs --ranger   (lancé par pc/ranger-mot-de-passe.bat)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

export const cible = (idSite, totp = false) => `MonQG:${idSite}${totp ? ':totp' : ''}`;
const CIBLE_OK = /^MonQG:[a-z0-9]+(:totp)?$/;

// Appel des fonctions de Windows (C#, compilé par PowerShell au lancement). Type 1 = identifiant générique ;
// Persist 2 = gardé sur ce PC pour cet utilisateur Windows.
const TYPE_CS = `Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class CoffreQG {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct CREDENTIAL { public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten; public int CredentialBlobSize; public IntPtr CredentialBlob;
    public int Persist; public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName; }
  [DllImport("advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredRead(string target, int type, int flags, out IntPtr cred);
  [DllImport("advapi32.dll", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredWrite(ref CREDENTIAL cred, int flags);
  [DllImport("advapi32.dll")] static extern void CredFree(IntPtr p);
  public static string[] Lire(string cible) {
    IntPtr p; if (!CredRead(cible, 1, 0, out p)) return null;
    try { CREDENTIAL c = (CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));
      string s = c.CredentialBlobSize > 0 ? Marshal.PtrToStringUni(c.CredentialBlob, c.CredentialBlobSize / 2) : "";
      return new string[] { c.UserName ?? "", s }; } finally { CredFree(p); }
  }
  public static void Ecrire(string cible, string utilisateur, string secret) {
    byte[] b = Encoding.Unicode.GetBytes(secret ?? "");
    CREDENTIAL c = new CREDENTIAL(); c.Type = 1; c.TargetName = cible; c.UserName = utilisateur; c.Persist = 2;
    c.CredentialBlobSize = b.Length; c.CredentialBlob = Marshal.AllocHGlobal(Math.Max(b.Length, 1));
    try { Marshal.Copy(b, 0, c.CredentialBlob, b.Length);
      if (!CredWrite(ref c, 0)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()); }
    finally { Array.Clear(b, 0, b.Length); Marshal.FreeHGlobal(c.CredentialBlob); }
  }
}
'@
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
`;

// Script PowerShell de chaque action. Seul le nom de la case (vérifié : MonQG:<lettres et chiffres>) y est écrit.
function script(action, c) {
  if (!CIBLE_OK.test(c)) throw new Error('case du coffre invalide');
  if (action === 'lire') return `${TYPE_CS}$r = [CoffreQG]::Lire('${c}')
if ($r) { @{ u = $r[0]; p = $r[1] } | ConvertTo-Json -Compress } else { 'null' }`;
  if (action === 'ecrire') return `${TYPE_CS}[Console]::InputEncoding = [Text.Encoding]::UTF8
$d = [Console]::In.ReadToEnd() | ConvertFrom-Json
[CoffreQG]::Ecrire('${c}', $d.u, $d.p); $d = $null; 'ok'`;
  if (action === 'ranger') return `${TYPE_CS}$M = [Runtime.InteropServices.Marshal]
$u = Read-Host 'Identifiant du site (e-mail ou numero client)'
$s = Read-Host 'Mot de passe (il ne s affiche pas)' -AsSecureString
$b = $M::SecureStringToBSTR($s); try { $p = $M::PtrToStringBSTR($b) } finally { $M::ZeroFreeBSTR($b) }
if (-not $p) { Write-Host 'Mot de passe vide : rien range.'; exit 1 }
[CoffreQG]::Ecrire('${c}', $u, $p); $p = $null
$t = Read-Host 'Code secret de l appli d authentification (facultatif : Entree pour passer)' -AsSecureString
if ($t.Length -gt 0) { $b = $M::SecureStringToBSTR($t); try { $q = $M::PtrToStringBSTR($b) } finally { $M::ZeroFreeBSTR($b) }
  [CoffreQG]::Ecrire('${c}:totp', 'totp', $q); $q = $null; Write-Host 'Code secret range aussi.' }
Write-Host 'Range dans le coffre de Windows.'`;
  throw new Error(`action du coffre inconnue : ${action}`);
}

// Commande construite (exportée pour le test : aucun secret dans les arguments). Le script part en base 64 (UTF-16),
// le secret éventuel part par l'entrée standard (« entree »), jamais dans args.
export function commandeCoffre(action, c, donnees = null) {
  const encode = Buffer.from(script(action, c), 'utf16le').toString('base64');
  return {
    exe: 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode].filter((a) => !(action === 'ranger' && a === '-NonInteractive')),
    entree: donnees ? JSON.stringify(donnees) : ''
  };
}

const lancer = (cmd) => spawnSync(cmd.exe, cmd.args, { input: cmd.entree, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 1 << 20 });

// Lit une case du coffre : { identifiant, motDePasse } ou null (case absente, ou PC qui n'est pas sous Windows).
export function lireCoffre(idSite, totp = false) {
  if (process.platform !== 'win32') return null;
  const r = lancer(commandeCoffre('lire', cible(idSite, totp)));
  // la sortie de PowerShell n'est jamais recopiée dans l'erreur
  if (r.status !== 0) throw new Error(`coffre de Windows illisible pour ${idSite}`);
  const sortie = String(r.stdout || 'null').trim() || 'null';
  let d;
  // message fixe : la sortie de PowerShell n'est jamais recopiée dans l'erreur
  try { d = JSON.parse(sortie); } catch { throw new Error(`coffre de Windows : réponse illisible pour ${idSite}`); }
  return d && d.p ? { identifiant: d.u || '', motDePasse: d.p } : null;
}

// Écrit une case du coffre (le secret part par stdin).
export function ecrireCoffre(idSite, identifiant, motDePasse, totp = false) {
  if (process.platform !== 'win32') throw new Error('le coffre de Windows n’existe que sur le PC de Franck');
  const r = lancer(commandeCoffre('ecrire', cible(idSite, totp), { u: identifiant, p: motDePasse }));
  if (r.status !== 0) throw new Error(`coffre de Windows : écriture refusée pour ${idSite}`);
}

// --- Rangement par Franck (pc/ranger-mot-de-passe.bat) : choix du site dans la liste, puis PowerShell demande
// l'identifiant et le mot de passe (masqué) et les écrit lui-même dans le coffre : le mot de passe ne passe jamais par Node.
async function ranger() {
  const ici = path.dirname(fileURLToPath(import.meta.url));
  const conf = JSON.parse(fs.readFileSync(path.join(ici, 'sites-factures.json'), 'utf8'));
  const sites = conf.sites;
  sites.forEach((s, i) => console.log(`${String(i + 1).padStart(2)}. ${s.nom}`));
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const rep = (await rl.question('\nNuméro du site : ')).trim();
  rl.close();
  const s = sites[Number(rep) - 1];
  if (!s) { console.log('Numéro inconnu : rien rangé.'); process.exit(1); }
  console.log(`\nSite : ${s.nom}`);
  const cmd = commandeCoffre('ranger', cible(s.id));
  const r = spawnSync(cmd.exe, cmd.args, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(1);
  // Nouveau mot de passe = le robot a de nouveau droit à son essai sur ce site : demande en cours et essai du jour effacés.
  for (const nom of ['demandes-franck.json', 'essais-connexion.json']) {
    const f = path.join(os.homedir(), 'IndexDocs', 'Factures sites', nom);
    if (fs.existsSync(f)) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); delete d[s.id]; fs.writeFileSync(f, JSON.stringify(d, null, 1)); }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv.includes('--ranger')) await ranger();

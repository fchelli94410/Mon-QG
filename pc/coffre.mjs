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
// « MonQG:import » : nom fixe de l'action d'import (aucune case de ce nom n'est écrite)

/**
 * Case au numéro d'un site (« n22 », import du tableau). Le site « n26 » (banque) a pour nom de case le numéro 26 d'un autre site :
 * cette case est à la banque seule, jamais lue pour l'autre (sinon le code de la banque serait tapé ailleurs).
 */
export const caseNumero = (s, ids) => (s.n && !ids.includes(`n${s.n}`) ? `n${s.n}` : '');

// Appel des fonctions de Windows (C#, compilé par PowerShell au lancement). Type 1 = identifiant générique ;
// Persist 2 = gardé sur ce PC pour cet utilisateur Windows.
export const TYPE_CS = `Add-Type -TypeDefinition @'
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
  // 0 = case absente ou vide, 1 = remplie, 2 = pas lisible (jamais prise pour une case absente)
  public static int Etat(string cible) {
    IntPtr p; if (!CredRead(cible, 1, 0, out p)) return Marshal.GetLastWin32Error() == 1168 ? 0 : 2;
    try { return ((CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL))).CredentialBlobSize > 0 ? 1 : 0; } finally { CredFree(p); }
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
  if (action === 'importer') return `${TYPE_CS}Add-Type -AssemblyName System.IO.Compression
$d = $env:QG_IMPORT | ConvertFrom-Json
$W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
# Tous les tableaux de Franck, du plus récent au plus ancien : pour chaque n°, l'identifiant et le mot de passe viennent du
# plus récent qui en a un (MDP laissé vide dans la v11 = mot de passe d'une version plus ancienne gardé).
$L = [ordered]@{}; $lus = @()
foreach ($f in $d.chemins) {
  if (-not (Test-Path -LiteralPath $f)) { continue }
  Write-Output ('Lu : ' + $f)
  $lignes = @()
  try { $fs = $null
    # Word ouvert ou OneDrive en train d'envoyer le fichier : il est bloqué quelques secondes, on réessaie (2 minutes au plus)
    for ($i = 0; $i -lt 24 -and -not $fs; $i++) { try { $fs = [IO.File]::Open($f, 'Open', 'Read', 'ReadWrite') } catch { if ($i -eq 23) { throw } ; Start-Sleep -Seconds 5 } }
    $z = New-Object IO.Compression.ZipArchive($fs)
    if ($f -like '*.xlsx') {
      $S = @(); $e = $z.GetEntry('xl/sharedStrings.xml')
      if ($e) { $r = New-Object IO.StreamReader($e.Open()); [xml]$sx = $r.ReadToEnd(); $r.Close(); $S = @($sx.sst.si | ForEach-Object { $_.InnerText }) }
      $r = New-Object IO.StreamReader($z.GetEntry('xl/worksheets/sheet1.xml').Open()); [xml]$x = $r.ReadToEnd(); $r.Close()
      foreach ($row in $x.worksheet.sheetData.row) {
        $c = @('') * 12
        foreach ($k in @($row.c)) { $col = [int][char]($k.r -replace '\\d', '')[0] - 65; $v = [string]$k.v
          if ($k.t -eq 's') { $v = $S[[int]$v] } elseif ($k.t -eq 'inlineStr') { $v = $k.is.InnerText }
          if ($col -ge 0 -and $col -lt 12) { $c[$col] = ([string]$v).Trim() } }
        $lignes += ,$c }
    } else {
      $r = New-Object IO.StreamReader($z.GetEntry('word/document.xml').Open()); [xml]$x = $r.ReadToEnd(); $r.Close()
      $ns = New-Object Xml.XmlNamespaceManager($x.NameTable); $ns.AddNamespace('w', $W)
      foreach ($tr in $x.SelectNodes('//w:tbl/w:tr', $ns)) {
        $lignes += ,@(foreach ($tc in $tr.SelectNodes('w:tc', $ns)) { (@($tc.SelectNodes('.//w:t', $ns) | ForEach-Object { $_.InnerText }) -join '').Trim() }) }
    }
    $z.Dispose(); $fs.Dispose() }
  catch { Write-Output ('  illisible : ' + $_.Exception.Message); continue }
  Write-Output ('  lignes : ' + $lignes.Count)
  $norme = { param($t) (([string]$t) -replace '\\s+', ' ').Trim().ToLower() }
  $aTitre = $false; foreach ($c in $lignes) { foreach ($v in $c) { if (@('mdp','homonyme','note perso franck','description 2') -contains (& $norme $v)) { $aTitre = $true } } }
  Write-Output ('  colonne MDP trouvee : ' + $aTitre)
  if (-not $aTitre) { continue }
  $lus += [IO.Path]::GetFileName($f); $vus = @{}; $iu = -1; $ip = -1
  foreach ($c in $lignes) {
    # chaque tableau a sa ligne de titres : les colonnes identifiant et mot de passe sont repérées par leur titre
    if ((& $norme $c[0]) -eq 'n°') { $iu = -1; $ip = -1
      $titres = @($c | ForEach-Object { & $norme $_ })
      for ($j = 0; $j -lt $c.Count; $j++) { $t = $titres[$j]; if ($t -eq 'identifiant') { $iu = $j }; if (@('mdp','homonyme','note perso franck') -contains $t) { $ip = $j } }
      # tableau Immobilier de la v7 : la colonne des codes s'appelle « Description » (la vraie description est « Description 2 »)
      if ($ip -lt 0 -and $iu -ge 0 -and ($titres -contains 'description 2')) { $ip = [array]::IndexOf($titres, 'description') }
      continue }
    if ($c.Count -lt 3 -or $ip -lt 0 -or $c[0] -notmatch '^\\d{1,2}$' -or $vus.ContainsKey($c[0])) { continue }
    $n = [int]$c[0]; $vus[$c[0]] = 1
    if ($d.exclus -contains $n) { continue }
    if (-not $L.Contains("$n")) { $L["$n"] = @{ site = ($c[1] -replace '\\s+', ' '); u = ''; p = '' } }
    $u = ''; if ($iu -ge 0) { $u = ([string]$c[$iu] -replace '\\s*\\(.*$', '').Trim() }; if (-not $u -and $d.ids) { $u = [string]$d.ids."$n" }; $p = ([string]$c[$ip]).Trim()
    if (-not $L["$n"].u -and $u) { $L["$n"].u = $u }
    if (-not $L["$n"].p -and $p -and $p.Length -ge 4 -and $p -notmatch '\\s' -and $p -notmatch '^(qrcode|github|-+|—)$') { $L["$n"].p = $p }
  }
  $x = $null
}
Write-Output ('Lignes numerotees : ' + $L.Count + ' ; avec identifiant : ' + @($L.Values | Where-Object { $_.u }).Count + ' ; avec mot de passe : ' + @($L.Values | Where-Object { $_.p }).Count)
$ranges = @(); $sans = @()
foreach ($k in $L.Keys) { if ($L[$k].u -and $L[$k].p) { $ranges += ,@($k, $L[$k].site, $L[$k].u, $L[$k].p) } else { $sans += $k } }
# D481 : une case déjà remplie n'est jamais remplacée (un mot de passe se change dans pc/mots-de-passe.bat)
$trouves = $ranges.Count; $aRemplir = @(); $gardes = @(); $pasLus = @()
foreach ($l in $ranges) { $e = [CoffreQG]::Etat("MonQG:n$($l[0])"); if ($e -eq 0) { $aRemplir += ,$l } elseif ($e -eq 1) { $gardes += $l[0] } else { $pasLus += $l[0] } }
$ranges = $aRemplir; $aRemplir = $null
if ($gardes.Count) { Write-Output ('Deja au coffre, gardes (pour changer : pc/mots-de-passe.bat) : ' + ($gardes -join ', ')) }
if ($pasLus.Count) { Write-Output ('Cases pas lues, rien ecrit : ' + ($pasLus -join ', ')) }
if ($trouves -and -not $ranges.Count) { Write-Output 'Rien a ranger.'; if ($pasLus.Count) { exit 3 }; exit 0 }
if ($ranges.Count -and $env:QG_AUTO -eq '1') {
  # mode de nuit (demande de Franck 06/12) : tout est rangé sans rien afficher, seuls les numéros sont écrits
  $ok = @(); foreach ($l in $ranges) { [CoffreQG]::Ecrire("MonQG:n$($l[0])", $l[2], $l[3]); $ok += $l[0] }
  $ranges = $null; $L = $null
  Write-Output ('Ranges dans le coffre : ' + ($ok -join ', ')); Write-Output ('Non ranges (identifiant ou mot de passe absent du Word) : ' + ($sans -join ', '))
  if ($pasLus.Count) { exit 3 }
  exit 0
}
if ($ranges.Count) {
  Write-Host ('Tableaux lus : ' + ($lus -join ', ')); Write-Host ''
  foreach ($l in $ranges) { Write-Host ('{0,3}  {1,-32} {2,-32} {3}' -f $l[0], $l[1], $l[2], $l[3]) }
  Write-Host ''; Write-Host ('Non ranges (identifiant ou mot de passe absent du Word) : ' + ($sans -join ', '))
  $non = Read-Host 'Numeros FAUX a ne pas ranger (ex. 5 12), ou Entree pour tout ranger, ou STOP'
  if ($non -match '^\\s*stop\\s*$') { Write-Host 'Rien range.'; exit 1 }
  $faux = @($non -split '[^0-9]+' | Where-Object { $_ } | ForEach-Object { [int]$_ })
  $ok = @(); foreach ($l in $ranges) { if ($faux -notcontains $l[0]) { [CoffreQG]::Ecrire("MonQG:n$($l[0])", $l[2], $l[3]); $ok += $l[0] } }
  $ranges = $null; $L = $null; Clear-Host
  Write-Host ('Ranges dans le coffre : ' + ($ok -join ', ')); Write-Host ('Pas ranges (faux) : ' + ($faux -join ', '))
  Write-Host ('Deja au coffre, gardes (pour changer : pc/mots-de-passe.bat) : ' + ($gardes -join ', ')); if ($pasLus.Count) { Write-Host ('Cases pas lues, rien ecrit : ' + ($pasLus -join ', ')); exit 3 }; exit 0
}
Write-Output ('Chemins essayes : ' + $d.chemins.Count + ' ; OneDriveCommercial=' + $env:OneDriveCommercial)
Write-Output 'aucun tableau lisible avec des mots de passe'; exit 1`;
  throw new Error(`action du coffre inconnue : ${action}`);
}

// Commande construite (exportée pour le test : aucun secret dans les arguments). Le script part en base 64 (UTF-16),
// le secret éventuel part par l'entrée standard (« entree »), jamais dans args.
export function commandeCoffre(action, c, donnees = null) {
  const encode = Buffer.from(script(action, c), 'utf16le').toString('base64');
  return {
    exe: 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode].filter((a) => !(['ranger', 'importer'].includes(action) && a === '-NonInteractive')),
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

/** Nouveau mot de passe = le robot a de nouveau droit à son essai sur ce site : demande en cours, essai du jour et délai (D286) effacés. */
export function effacerEssais(id, dossier = path.join(os.homedir(), 'IndexDocs')) {
  const f = path.join(dossier, 'fouilles-nuit.json');
  if (fs.existsSync(f)) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); for (const k of Object.keys(d)) if (k.endsWith(`|${id}`)) delete d[k]; fs.writeFileSync(f, JSON.stringify(d, null, 1)); }
  for (const nom of ['demandes-franck.json', 'essais-connexion.json']) {
    const g = path.join(dossier, 'Factures sites', nom);
    if (fs.existsSync(g)) { const d = JSON.parse(fs.readFileSync(g, 'utf8')); delete d[id]; fs.writeFileSync(g, JSON.stringify(d, null, 1)); }
  }
}

// Tableau des mots de passe (D480) : chaque saisie a sa date (mots-de-passe-historique.json) ; le robot note celle qu'il a
// essayée (mots-de-passe-essayes.json). Date différente = mot de passe pas encore essayé : les refus et l'essai du jour d'avant
// ne comptent plus, une seule fois ; un refus du nouveau, lui, reste. Aucune heure à deviner, même si un tour était en cours.
const INDEX = () => path.join(os.homedir(), 'IndexDocs');
const lireOuVide = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
export const dateTapee = (id, dossier = INDEX()) => (lireOuVide(path.join(dossier, 'mots-de-passe-historique.json'))[id] || []).at(-1) || '';
export const dateEssayee = (dossier = INDEX()) => lireOuVide(path.join(dossier, 'mots-de-passe-essayes.json'));
export const saisieNouvelle = (id, dossier = INDEX()) => { const d = dateTapee(id, dossier); return !!d && !essayesAbime(dossier) && dateEssayee(dossier)[id] !== d; };
// fichier présent mais illisible : rien n'est « nouveau », sinon chaque mot de passe refusé repartirait
const essayesAbime = (dossier) => { const f = path.join(dossier, 'mots-de-passe-essayes.json'); if (!fs.existsSync(f)) return false; try { JSON.parse(fs.readFileSync(f, 'utf8')); return false; } catch { return true; } };
export function noterEssaye(id, date, dossier = INDEX()) {
  if (!date) return;
  const f = path.join(dossier, 'mots-de-passe-essayes.json');
  fs.writeFileSync(`${f}.tmp`, JSON.stringify({ ...dateEssayee(dossier), [id]: date }, null, 1)); fs.renameSync(`${f}.tmp`, f);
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
  effacerEssais(s.id);
}

// --- Import du tableau de Franck (pc/importer-tableau.bat) : PowerShell lit son Word « sites et sources » sur le PC
// (OneDrive synchronisé), range identifiant + mot de passe de chaque ligne dans « MonQG:n<numéro> », et n'affiche que
// le tableau à l'écran du PC pour validation, puis range. Le mot de passe ne passe ni par Node, ni par Claude, ni par un fichier. Impôts (27, 28) jamais rangés (SEC3).
export const EXCLUS_IMPORT = [4, 14, 48, 49, 50, 51];
/** D480 : lignes jamais importées : case tapée dans le tableau des mots de passe (l'ancien Word ne l'écrase plus), ou case qui porte le nom d'un autre site (« n26 »). */
export function exclusImport(ids, dossier = path.join(os.homedir(), 'IndexDocs')) {
  const f = path.join(dossier, 'mots-de-passe-historique.json');
  const tapes = fs.existsSync(f) ? Object.keys(JSON.parse(fs.readFileSync(f, 'utf8'))) : [];
  return [...new Set([...EXCLUS_IMPORT, ...[...ids, ...tapes].filter((x) => /^n\d+$/.test(x)).map((x) => Number(x.slice(1)))])];
}
/** Racines OneDrive du PC où vit le tableau de Franck (aussi lues par pc/releve-word.mjs). */
export function racinesTableau(env = process.env) {
  return [...new Set([env.QG_BUREAU && path.dirname(path.resolve(env.QG_BUREAU)), env.OneDriveCommercial, env.OneDrive, path.join(os.homedir(), 'Onedrive_FC', 'OneDrive - ALTEDIS')].filter(Boolean))];
}
export function cheminsTableau(env = process.env) {
  const racines = racinesTableau(env);
  const v = Array.from({ length: 15 }, (_, i) => 15 - i);
  const dossiers = ['Bureau', path.join('Bureau', 'Anciennes versions sites')];
  const word = racines.flatMap((r) => dossiers.flatMap((dos) => v.map((n) => path.join(r, dos, `Collecte compta 2026 - sites et sources v${n}.docx`))))
    .sort((a, b) => Number(b.match(/v(\d+)\.docx$/)[1]) - Number(a.match(/v(\d+)\.docx$/)[1]));
  // le tableau Excel (sans numéro de version) passe en premier : c'est le tableau en cours de Franck
  const connus = [...racines.map((r) => path.join(r, 'Bureau', 'Collecte compta 2026 - sites et sources.xlsx')), ...word];
  // + toute autre version du tableau ailleurs sur le PC (OneDrive, Téléchargements, Documents, Bureau local),
  // du plus récent au plus ancien : un mot de passe absent du dernier Word est pris dans une version plus ancienne
  const vus = new Set(connus.map((c) => c.toLowerCase()));
  const autres = rechercheTableaux([...racines, ...['Downloads', 'Documents', 'Desktop'].map((d) => path.join(os.homedir(), d))])
    .filter((f) => !vus.has(f.chemin.toLowerCase()))
    .sort((a, b) => b.version - a.version || b.date - a.date).map((f) => f.chemin);
  return [...connus, ...autres];
}
// Fichiers « Collecte compta 2026 … sites et sources … » (.docx, .xlsx) ; jamais notre propre tableau sans mot de passe.
export function rechercheTableaux(racines, profondeur = 5) {
  const trouves = []; const NOM = /sites et sources|sites.*mots? de passe/i; const SAUTE = /^(node_modules|\.git|AppData|\$Recycle\.Bin)$/i;
  const visite = (dos, n) => {
    let entrees = []; try { entrees = fs.readdirSync(dos, { withFileTypes: true }); } catch { return; }
    for (const e of entrees) {
      const f = path.join(dos, e.name);
      if (e.isDirectory()) { if (n < profondeur && !SAUTE.test(e.name)) visite(f, n + 1); continue; }
      if (!/\.(docx|xlsx)$/i.test(e.name) || !NOM.test(e.name) || /^~\$/.test(e.name) || /tableau des sites/i.test(e.name)) continue;
      let date = 0; try { date = fs.statSync(f).mtimeMs; } catch { /* illisible */ }
      trouves.push({ chemin: f, version: Number((e.name.match(/v(\d+)\.(docx|xlsx)$/i) || [])[1] || 0), date });
    }
  };
  for (const r of [...new Set(racines.filter(Boolean))]) visite(r, 0);
  return trouves;
}
// Identifiants (pas des secrets) de la liste de l'appli, pour les tableaux de Franck qui n'ont pas de colonne Identifiant.
export function identifiantsConnus() {
  try {
    // sur le PC, seul le dossier pc est copié : la liste peut être à côté de ce fichier
    const ici = path.dirname(fileURLToPath(import.meta.url));
    const f = [path.join(ici, '..', 'config', 'sites-depart.json'), path.join(ici, 'sites-depart.json')].find((x) => fs.existsSync(x));
    const ids = {};
    for (const l of JSON.parse(fs.readFileSync(f, 'utf8')).sites || []) {
      const u = String(l.fiche?.identifiant || '').replace(/\s*\(.*$/, '').trim();
      if (l.n && u) ids[l.n] = u;
    }
    return ids;
  } catch { return {}; }
}
// D481 : ne remplit que les cases absentes ; ne touche jamais aux refus ni aux essais (avant, tout était effacé et un mot de passe refusé repartait)
export function importer(auto = false, { chemins = cheminsTableau(), dossier = path.join(os.homedir(), 'IndexDocs'), encore = process.argv.includes('--encore'), sortie = false } = {}) {
  const ids = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'sites-factures.json'), 'utf8')).sites.map((s) => s.id);
  const marque = path.join(dossier, 'import-tableau-fait.txt');
  if (auto && !encore && fs.existsSync(marque)) { console.log(`Deja fait le ${fs.readFileSync(marque, 'utf8')} : mots de passe deja ranges dans le coffre.`); return null; }
  const cmd = commandeCoffre('importer', 'MonQG:import');
  // chemins des Word (pas un secret) par une variable d'environnement : la console reste libre pour la validation de Franck
  const env = { ...process.env, QG_AUTO: auto ? '1' : '', QG_IMPORT: JSON.stringify({ chemins, exclus: exclusImport(ids, dossier), ids: identifiantsConnus() }) };
  // la sortie n'est relue (tests) que la nuit : à la main elle montre les mots de passe à Franck, elle ne passe jamais par Node
  const r = spawnSync(cmd.exe, cmd.args, { env, encoding: 'utf8', stdio: auto ? ['ignore', ...(sortie ? ['pipe', 'pipe'] : ['inherit', 'inherit'])] : 'inherit' });
  if (auto && r.status === 0) fs.writeFileSync(marque, new Date().toISOString());
  if (!auto) process.exit(r.status ?? 1);
  return r;
}

const lanceIci = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (lanceIci && process.argv.includes('--ranger')) await ranger();
if (lanceIci && process.argv.includes('--importer')) importer();
if (lanceIci && process.argv.includes('--importer-auto')) { const r = importer(true); if (r && r.status !== 0) process.exitCode = 1; } // D483 : un import raté se voit

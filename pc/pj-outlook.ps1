# Filet de securite des pieces jointes (26/11/2026, demande de Franck : ne plus jamais perdre un document recu par mail).
# Lit Outlook du PC (tous les dossiers de toutes les boites) et enregistre chaque piece jointe utile des mails des N derniers jours
# dans %USERPROFILE%\IndexDocs\PJ Outlook\AAAA-MM. Le robot de rangement (pc\ranger.mjs) les lit ensuite et les range.
# Ne supprime et ne deplace rien dans Outlook. Un fichier deja enregistre n'est pas reecrit.
# Usage : powershell -NoProfile -ExecutionPolicy Bypass -File pc\pj-outlook.ps1 [-Jours 30]
param([int]$Jours = 30)
$ErrorActionPreference = 'Continue'
$base = Join-Path $env:USERPROFILE 'IndexDocs\PJ Outlook'
New-Item -ItemType Directory -Force $base | Out-Null
try { $ol = [Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application') } catch { $ol = New-Object -ComObject Outlook.Application }
# D484 : appel par le nom ; l'appel direct passe par l'assembly d'Office, dont la cle d'interface manque au registre (0 mail lu les 9, 11, 17 et 23/12)
$ns = $null; if ($ol) { $ns = [System.__ComObject].InvokeMember('GetNamespace', [Reflection.BindingFlags]::InvokeMethod, $null, $ol, @('MAPI')) }
# D483 : Outlook muet = etape en panne (code 1), pas une nuit reussie
if (-not $ns) { "$(Get-Date -Format s) Outlook ne repond pas : aucune piece jointe lue"; exit 1 }
$depuis = (Get-Date).AddDays(-$Jours).ToString('g', [Globalization.CultureInfo]::GetCultureInfo('fr-FR'))
$ext = '\.(pdf|docx?|xlsx?|csv|zip|odt|ods|heic|jpe?g|png)$'
$ignorer = '^(image\d*\.(png|jpe?g|gif)|ATT\d+\.(png|jpe?g)|logo|signature|outlook-)'
$n = 0; $vus = 0
function Nettoyer([string]$s) { ($s -replace '[\\/:*?"<>|#%]', '-' -replace '\s+', ' ').Trim() }
function Parcourir($dossier) {
  $nom = $dossier.Name
  if ($nom -match '^(Courrier ind.sirable|Junk|Spam|Brouillons|Drafts|.l.ments supprim.s|Deleted Items|Corbeille|Calendrier|Calendar|Contacts|T.ches|Tasks|Notes|Journal|Flux RSS|RSS)') { return }
  try {
    $items = $dossier.Items.Restrict("[ReceivedTime] >= '$depuis'")
    foreach ($m in $items) {
      $script:vus++
      if ($m.Class -ne 43 -or $m.Attachments.Count -eq 0) { continue } # 43 = mail
      $jour = $m.ReceivedTime.ToString('yyyy-MM-dd'); $mois = $jour.Substring(0, 7)
      $cible = Join-Path $base $mois; New-Item -ItemType Directory -Force $cible | Out-Null
      $de = Nettoyer ([string]$m.SenderName); if ($de.Length -gt 30) { $de = $de.Substring(0, 30) }
      foreach ($a in $m.Attachments) {
        $f = [string]$a.FileName
        if (-not $f -or $f -notmatch $ext -or $f -match $ignorer) { continue }
        if ($a.Size -lt 20000 -and $f -match '\.(png|jpe?g)$') { continue } # petites images = logos
        $nomF = Nettoyer ("$jour - $de - $f")
        $chemin = Join-Path $cible $nomF
        if (Test-Path -LiteralPath $chemin) { continue }
        try { $a.SaveAsFile($chemin); $script:n++ } catch { }
      }
    }
  } catch { }
  foreach ($s in $dossier.Folders) { Parcourir $s }
}
foreach ($racine in $ns.Folders) { Parcourir $racine }
"$(Get-Date -Format s) pieces jointes enregistrees : $n (mails lus : $vus, depuis $Jours jours)"
if ($vus -eq 0) { "$(Get-Date -Format s) aucun mail lu sur $Jours jours : panne"; exit 1 }

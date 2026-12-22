# D479 : fait tourner les deux taches Windows des robots depuis le dossier propre (pc/depot-robots.mjs), ou revient en arriere.
#   powershell -NoProfile -ExecutionPolicy Bypass -File pc\taches-robots.ps1            montre ce qui changerait, ne change rien
#   ... -Appliquer   change les deux taches (seulement sur l'accord de l'utilisateur) ; l'ancien reglage est garde avant
#   ... -Retour      remet l'ancien reglage garde
# Seule l'action des taches change (le programme lance) : heures, compte et droits restent les memes. Rien n'est supprime.
param([switch]$Appliquer, [switch]$Retour)
$ErrorActionPreference = 'Stop'
$robots = Join-Path $env:USERPROFILE 'IndexDocs\robots-mon-qg'
$garde = Join-Path $env:USERPROFILE 'IndexDocs\taches-robots-avant.json'
$journal = Join-Path $env:USERPROFILE 'IndexDocs\ranger-journal.txt'
$maj = Join-Path $robots 'pc\depot-robots.mjs'
$noms = @('MonQG veilleur', 'Ranger documents')

function New-Reglage([string]$Execute, [string]$Arguments, [string]$Dossier) {
  $p = @{ Execute = $Execute }
  if ($Arguments) { $p.Argument = $Arguments }
  if ($Dossier) { $p.WorkingDirectory = $Dossier }
  New-ScheduledTaskAction @p
}
function Read-Reglages {
  foreach ($n in $noms) {
    $a = @((Get-ScheduledTask -TaskName $n).Actions)
    if ($a.Count -ne 1) { throw "tache $n : $($a.Count) actions au lieu d'une, rien change" }
    [pscustomobject]@{ nom = $n; programme = $a[0].Execute; arguments = $a[0].Arguments; dossier = $a[0].WorkingDirectory }
  }
}
function Set-Reglages($liste) {
  foreach ($r in $liste) { Set-ScheduledTask -TaskName $r.nom -Action (New-Reglage $r.programme $r.arguments $r.dossier) | Out-Null }
}
function Test-Reglages($voulu) {
  $la = @(Read-Reglages)
  foreach ($v in $voulu) {
    $l = $la | Where-Object { $_.nom -eq $v.nom }
    if ($l.programme -ne $v.programme -or [string]$l.arguments -ne [string]$v.arguments) { throw "tache $($v.nom) : le reglage lu n'est pas celui voulu" }
  }
}

function Stop-Alerte {
  node $maj --hors-service
  if ($LASTEXITCODE -ne 0) { throw 'taches remises a leur ancien reglage, mais alerte de retard pas arretee : relancer "node pc\depot-robots.mjs --hors-service"' }
}

$avant = @(Read-Reglages)
if ($Retour) {
  if (-not (Test-Path $garde)) { throw 'aucun ancien reglage garde : rien change' }
  $vieux = @(Get-Content -Raw -Encoding UTF8 $garde | ConvertFrom-Json | ForEach-Object { $_ })
  Set-Reglages $vieux
  Test-Reglages $vieux
  Stop-Alerte
  Write-Output 'Les deux taches sont revenues a leur ancien reglage.'
  exit 0
}
# La mise a jour passe avant les robots, dans la meme commande : si elle echoue, les robots tournent quand meme (version d'avant).
$nouveau = @(
  [pscustomobject]@{ nom = $noms[0]; programme = "`"$robots\pc\veilleur.bat`""; arguments = ''; dossier = '' }
  [pscustomobject]@{ nom = $noms[1]; programme = 'cmd.exe'; arguments = "/c `"node `"$maj`" --maj >> `"$journal`" 2>&1 & `"$robots\pc\lancer-ranger.bat`"`""; dossier = '' }
)
foreach ($n in $nouveau) {
  $a = $avant | Where-Object { $_.nom -eq $n.nom }
  Write-Output "$($n.nom)`n  avant : $($a.programme) $($a.arguments)`n  apres : $($n.programme) $($n.arguments)"
}
if (-not $Appliquer) { Write-Output 'Essai : rien change.'; exit 0 }
foreach ($f in @('pc\veilleur.bat', 'pc\lancer-ranger.bat', 'pc\depot-robots.mjs', '.git\robots-etat.json')) {
  if (-not (Test-Path (Join-Path $robots $f))) { throw "dossier des robots incomplet ($f) : rien change" }
}
if (@($avant | Where-Object { "$($_.programme) $($_.arguments)" -like "*$robots*" }).Count) { throw 'une tache utilise deja le dossier des robots : rien change' }
node $maj --en-service # met a jour et controle la version d'abord ; refuse si quoi que ce soit ne va pas
if ($LASTEXITCODE -ne 0) { throw 'dossier des robots pas pret (raison ecrite au-dessus) : rien change' }
ConvertTo-Json -InputObject $avant | Out-File -Encoding utf8 $garde
try { Set-Reglages $nouveau; Test-Reglages $nouveau }
catch { $e = $_; try { Set-Reglages $avant } finally { Stop-Alerte }; throw $e }
Write-Output 'Les deux taches utilisent le dossier des robots.'

# SEC4 : fenêtre du tableau des mots de passe (ouverte par pc/mots-de-passe.bat). Une ligne par site, un champ masqué,
# une coche après relecture réelle du coffre de Windows. Le mot de passe va du champ au coffre, dans ce seul processus :
# jamais dans un fichier, un journal, une commande ou Node. -Image <fichier> : dessine la fenêtre et s'arrête (contrôle, champs vides).
param([string]$Image = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$outil = Join-Path $PSScriptRoot 'mots-de-passe.mjs'
. (Join-Path $PSScriptRoot 'mots-de-passe-regles.ps1')

function Show-Message([string]$Texte) { [void][Windows.Forms.MessageBox]::Show($Texte, 'Mots de passe') }
function Confirm-Oui([string]$Texte) { return ([Windows.Forms.MessageBox]::Show($Texte, 'Mots de passe', 'YesNo', 'Question', 'Button2') -eq 'Yes') }
function Invoke-Outil([string]$Action) {
  $avant = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $s = & node $outil $Action 2>$null; $ok = $LASTEXITCODE -eq 0 } catch { $ok = $false } finally { $ErrorActionPreference = $avant }
  if (-not $ok) { return $null }
  return ($s -join "`n")
}
function Get-Lignes { $j = Invoke-Outil '--lignes'; if (-not $j) { return $null }; return (ConvertFrom-Json $j) }
function Get-Heure([string]$Iso) { if (-not $Iso) { return '' }; return ([DateTime]::Parse($Iso, [Globalization.CultureInfo]::InvariantCulture, 'RoundtripKind')).ToLocalTime().ToString('dd/MM/yyyy HH:mm') }

$lignes = Get-Lignes
if (-not $lignes) { Show-Message 'Liste illisible : rien à taper pour le moment. Dis-le à Claude.'; exit 1 }
try { Invoke-Expression (Invoke-Outil '--code-windows') } catch { Show-Message 'Coffre de Windows pas joignable : rien à taper pour le moment. Dis-le à Claude.'; exit 1 }

$creme = [Drawing.Color]::FromArgb(246, 245, 241); $gris = [Drawing.Color]::FromArgb(60, 60, 60)
$vert = [Drawing.Color]::FromArgb(46, 125, 80); $orange = [Drawing.Color]::FromArgb(190, 100, 20); $pale = [Drawing.Color]::FromArgb(120, 120, 120)
$gros = New-Object Drawing.Font('Segoe UI', 17); $moyen = New-Object Drawing.Font('Segoe UI', 13); $signe = New-Object Drawing.Font('Segoe UI Symbol', 24)

$fen = New-Object Windows.Forms.Form
$fen.Text = 'Mots de passe'; $fen.BackColor = $creme; $fen.ForeColor = $gris; $fen.Font = $gros
$fen.StartPosition = 'CenterScreen'; $fen.ClientSize = New-Object Drawing.Size(1360, 820); $fen.WindowState = $(if ($Image) { 'Normal' } else { 'Maximized' })
$tete = New-Object Windows.Forms.Label
$tete.Dock = 'Top'; $tete.Height = 64; $tete.TextAlign = 'MiddleLeft'; $tete.Padding = New-Object Windows.Forms.Padding(20, 0, 0, 0)
$zone = New-Object Windows.Forms.Panel
$zone.Dock = 'Fill'; $zone.AutoScroll = $true
$fen.Controls.Add($zone); $fen.Controls.Add($tete)

function Set-Tete($Toutes) {
  $n = @($Toutes | Where-Object { $_.coche }).Count; $m = @($Toutes | Where-Object { $_.manque }).Count
  $tete.Text = "$n enregistrés, $m à taper"
}
function Set-Etat($c, $l) {
  $c.coche.Text = $(if ($l.coche) { [string][char]0x2714 } else { '' })
  $c.coche.ForeColor = $(if ($l.coche -eq 'orange') { $orange } else { $vert })
  $t = $l.texte
  if ($l.enregistre) { $t += "`nEnregistré le " + (Get-Heure $l.enregistre) }
  if ($l.dernier) { $t += "`nDernier essai le " + (Get-Heure $l.dernier.quand) + ' : ' + $l.dernier.texte }
  $c.etat.Text = $t
  $c.etat.ForeColor = $(if ($l.coche -eq 'orange' -or $l.manque) { $orange } elseif ($l.etat -eq 'ok') { $vert } else { $pale })
  $c.histo = (@($l.historique) | Select-Object -Last 25 | ForEach-Object { (Get-Heure $_.quand) + '   ' + $_.texte }) -join "`n"
  if ($c.id) { $c.id.Text = $l.identifiant }
}

$enregistrer = {
  $c = $this.Tag; $l = $c.ligne
  $refus = Test-Saisie $c.id.Text $c.saisie.Text $l.motif $l.min $l.max
  if ($refus) { Show-Message $refus; return }
  if (Test-DejaRange ('MonQG:' + $l.id) $c.id.Text $c.saisie.Text) {
    if (-not (Confirm-Oui 'C''est déjà ce mot de passe qui est enregistré. Laisser le robot l''essayer encore une fois ?')) { $c.saisie.Text = ''; return }
  } elseif ($l.enregistre -and $l.coche -eq 'verte' -and -not (Confirm-Oui ('Remplacer le mot de passe de ' + $l.nom + ' ?'))) { return }
  $ok = Save-Secret ('MonQG:' + $l.id) $c.id.Text $c.saisie.Text
  $c.saisie.Text = ''
  $dit = $(if ($ok) { Invoke-Outil ('--enregistre=' + $l.id) } else { $null })
  $toutes = Get-Lignes
  if (-not $toutes) { $c.coche.Text = ''; Show-Message 'Le coffre ne peut pas être relu : pas de coche.'; return }
  $neuve = $toutes | Where-Object { $_.id -eq $l.id }
  $c.ligne = $neuve; Set-Etat $c $neuve; Set-Tete $toutes
  if (-not $ok) { $c.coche.Text = ''; Show-Message 'Pas enregistré : le coffre de Windows a refusé, ou la relecture est différente.' }
  elseif (-not $dit) { Show-Message 'Enregistré et relu, mais la date n''a pas pu être notée. Dis-le à Claude.' }
  elseif ($dit -match 'robot tourne') { Show-Message $dit }
}
$voir = { $h = $this.Tag.histo; Show-Message $(if ($h) { $this.Tag.ligne.nom + "`n`n" + $h } else { 'Aucun essai ni enregistrement noté.' }) }

$y = 6
foreach ($l in $lignes) {
  $c = @{ ligne = $l; histo = ''; id = $null; saisie = $null }
  $p = New-Object Windows.Forms.Panel
  $p.SetBounds(12, $y, 1310, 118); $p.BackColor = [Drawing.Color]::White; $y += 126
  $c.coche = New-Object Windows.Forms.Label; $c.coche.SetBounds(8, 28, 56, 60); $c.coche.Font = $signe
  $nom = New-Object Windows.Forms.Label; $nom.SetBounds(68, 8, 330, 72); $nom.Text = $l.nom; $nom.TextAlign = 'MiddleLeft'; $nom.UseMnemonic = $false
  $hist = New-Object Windows.Forms.LinkLabel; $hist.SetBounds(68, 82, 200, 28); $hist.Text = 'Historique'; $hist.Font = $moyen; $hist.Tag = $c; $hist.Add_Click($voir)
  $c.etat = New-Object Windows.Forms.Label; $c.etat.SetBounds(404, 10, 330, 100); $c.etat.Font = $moyen; $c.etat.TextAlign = 'MiddleLeft'
  $p.Controls.AddRange(@($c.coche, $nom, $hist, $c.etat))
  if ($l.champ) {
    $t1 = New-Object Windows.Forms.Label; $t1.SetBounds(744, 12, 130, 40); $t1.Text = 'Identifiant'; $t1.Font = $moyen
    $c.id = New-Object Windows.Forms.TextBox; $c.id.SetBounds(880, 10, 260, 42); $c.id.AccessibleName = 'Identifiant ' + $l.nom
    $t2 = New-Object Windows.Forms.Label; $t2.SetBounds(744, 66, 136, 40); $t2.Text = 'Mot de passe'; $t2.Font = $moyen
    $c.saisie = New-Object Windows.Forms.TextBox; $c.saisie.SetBounds(880, 64, 260, 42); $c.saisie.UseSystemPasswordChar = $true; $c.saisie.AccessibleName = 'Mot de passe ' + $l.nom
    $b = New-Object Windows.Forms.Button; $b.SetBounds(1152, 10, 148, 96); $b.Text = 'Enregistrer'; $b.Font = $moyen
    $b.BackColor = [Drawing.Color]::FromArgb(221, 234, 246); $b.FlatStyle = 'Flat'; $b.FlatAppearance.BorderSize = 0; $b.Tag = $c; $b.Add_Click($enregistrer)
    $p.Controls.AddRange(@($t1, $c.id, $t2, $c.saisie, $b))
  }
  Set-Etat $c $l
  $zone.Controls.Add($p)
}
Set-Tete $lignes

if ($Image) {
  # image de contrôle : les identifiants sont cachés, les champs de mot de passe sont vides
  foreach ($p in $zone.Controls) { foreach ($k in $p.Controls) { if ($k -is [Windows.Forms.TextBox] -and $k.Text) { $k.Text = '(identifiant)' } } }
  $fen.ShowInTaskbar = $false; $fen.Opacity = 0; $fen.Show(); [Windows.Forms.Application]::DoEvents()
  $i = New-Object Drawing.Bitmap($fen.Width, $fen.Height)
  $fen.DrawToBitmap($i, (New-Object Drawing.Rectangle(0, 0, $fen.Width, $fen.Height)))
  $i.Save($Image, [Drawing.Imaging.ImageFormat]::Png); $fen.Close(); exit 0
}
[void]$fen.ShowDialog()

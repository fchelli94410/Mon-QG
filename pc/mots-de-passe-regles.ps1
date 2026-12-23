# Règles de saisie du tableau des mots de passe (SEC4). Aucune valeur n'est affichée ni écrite ici.
# Rend '' si la saisie est bonne, sinon le message à montrer (rien n'est alors écrit dans le coffre).
function Test-Saisie([string]$Identifiant, [string]$Secret, [string]$Motif, [int]$Min, [int]$Max) {
  if (-not $Identifiant.Trim()) { return 'Identifiant vide : rien enregistré.' }
  if (-not $Secret) { return 'Mot de passe vide : rien enregistré.' }
  # l'identifiant du coffre part vers Mon QG : un secret collé dans la mauvaise case n'y va jamais
  if ([string]::Equals($Identifiant.Trim(), $Secret.Trim(), [StringComparison]::OrdinalIgnoreCase)) { return 'Le même texte est dans les deux cases : rien enregistré.' }
  if ($Motif -and $Identifiant.Trim() -notmatch $Motif) { return "Ce n'est pas l'identifiant attendu par ce site : rien enregistré." }
  if ($Max -gt 0 -and $Secret -cnotmatch "\A[0-9]{$Min,$Max}\z") {
    $combien = $(if ($Min -eq $Max) { "$Min chiffres" } else { "$Min à $Max chiffres" })
    return "Seulement des chiffres ($combien) : rien enregistré."
  }
  return ''
}
# Vrai si la case contient déjà exactement cette saisie : la réécrire rendrait pour rien un essai au robot.
function Test-DejaRange([string]$Case, [string]$Identifiant, [string]$Secret) {
  try { $lu = [CoffreQG]::Lire($Case); return [bool]($lu -and [string]::Equals($lu[0], $Identifiant.Trim(), [StringComparison]::Ordinal) -and [string]::Equals($lu[1], $Secret, [StringComparison]::Ordinal)) } catch { return $false } finally { $lu = $null }
}
# Écrit dans le coffre, relit et compare au caractère près. Rend $true seulement si la relecture est identique.
function Save-Secret([string]$Case, [string]$Identifiant, [string]$Secret) {
  if ($Case -cnotmatch '\AMonQG:[a-z0-9]+\z') { return $false }
  try {
    [CoffreQG]::Ecrire($Case, $Identifiant.Trim(), $Secret)
    $lu = [CoffreQG]::Lire($Case)
    return [bool]($lu -and [string]::Equals($lu[0], $Identifiant.Trim(), [StringComparison]::Ordinal) -and [string]::Equals($lu[1], $Secret, [StringComparison]::Ordinal))
  } catch { return $false } finally { $lu = $null }
}

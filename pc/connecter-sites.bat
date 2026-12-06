@echo off
rem Double-clic : ouvre Chrome sur les sites a connecter (RED by SFR, Orange/Sosh).
rem Franck tape lui-meme identifiant, mot de passe et code SMS, coche « rester connecte », puis ferme Chrome.
rem Marche depuis n'importe ou (Bureau compris) : retrouve le dossier Mon-QG grace a la tache Windows « Ranger documents ».
chcp 65001 >nul
set QG=
if exist "%~dp0factures.mjs" set "QG=%~dp0.."
if not defined QG for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "$a=(Get-ScheduledTask -TaskName 'Ranger documents' -ErrorAction SilentlyContinue).Actions[0]; if($a){ Split-Path (Split-Path $a.Execute.Trim([char]34)) }"`) do set "QG=%%p"
if not defined QG (
  echo Je ne trouve pas le dossier Mon-QG sur ce PC. Dis-le a Claude.
  pause
  exit /b 1
)
cd /d "%QG%"
echo Chrome va s'ouvrir. Connecte-toi sur chaque onglet, coche « rester connecte », puis ferme Chrome.
node pc\factures.mjs --connecter
echo.
echo Fini. Tu peux fermer cette fenetre.
pause

@echo off
rem Double-clic : ouvre le vrai Chrome du robot (visible) sur tous les sites de pc\sites-factures.json,
rem pour un reglage ou une connexion a la main (code SMS, captcha, appli de la banque).
rem Le robot ne lit ni ne garde rien de ce que Franck tape. Les mots de passe se rangent par ranger-mot-de-passe.bat.
rem Marche depuis n'importe ou (Bureau compris) : retrouve le dossier Mon-QG grace a la tache Windows « Ranger documents ».
chcp 65001 >nul
set QG=
if exist "%~dp0factures.mjs" set "QG=%~dp0.."
rem D481 : la copie des robots d abord (la tache Windows passe maintenant par cmd.exe : elle ne donne plus le dossier)
if not defined QG if exist "%USERPROFILE%\IndexDocs\robots-mon-qg\pc\coffre.mjs" set "QG=%USERPROFILE%\IndexDocs\robots-mon-qg"
if not defined QG for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "$a=(Get-ScheduledTask -TaskName 'Ranger documents' -ErrorAction SilentlyContinue).Actions[0]; if($a){ Split-Path (Split-Path $a.Execute.Trim([char]34)) }"`) do set "QG=%%p"
if not defined QG (
  echo Je ne trouve pas le dossier Mon-QG sur ce PC. Dis-le a Claude.
  pause
  exit /b 1
)
cd /d "%QG%"
echo Chrome va s'ouvrir sur tous les sites. Connecte-toi la ou il le faut (code SMS, appli), coche « rester connecte », puis ferme Chrome.
node pc\factures.mjs --connecter --par-franck
echo.
echo Fini. Tu peux fermer cette fenetre.
pause

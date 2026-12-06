@echo off
rem Double-clic : range tout de suite dans le coffre de Windows les mots de passe de ton tableau v7 (Bureau OneDrive),
rem sans rien afficher. Meme travail que le robot de nuit, une seule fois.
rem Rien ne quitte le PC : ni Claude ni l'outil ne voient les mots de passe.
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
node pc\coffre.mjs --importer-auto
echo.
pause

@echo off
rem Double-clic : lit ton tableau Word « Collecte compta 2026 - sites et sources » (Bureau OneDrive) sur ce PC,
rem t'affiche site, identifiant et mot de passe, puis range dans le coffre de Windows ce que tu valides.
rem Rien ne quitte le PC : ni Claude ni l'outil ne voient les mots de passe.
chcp 65001 >nul
set QG=
if exist "%~dp0factures.mjs" set "QG=%~dp0.."
rem D481 : lance du Bureau = la copie des robots, a jour chaque nuit, avant le dossier de travail
if not defined QG if exist "%USERPROFILE%\IndexDocs\robots-mon-qg\pc\coffre.mjs" set "QG=%USERPROFILE%\IndexDocs\robots-mon-qg"
if not defined QG for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "$a=(Get-ScheduledTask -TaskName 'Ranger documents' -ErrorAction SilentlyContinue).Actions[0]; if($a){ Split-Path (Split-Path $a.Execute.Trim([char]34)) }"`) do set "QG=%%p"
if not defined QG (
  echo Je ne trouve pas le dossier Mon-QG sur ce PC. Dis-le a Claude.
  pause
  exit /b 1
)
cd /d "%QG%"
node pc\coffre.mjs --importer
echo.
pause

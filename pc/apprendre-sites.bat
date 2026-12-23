@echo off
rem Double-clic : pour chaque site dont le robot ne connait pas les pages, Chrome s'ouvre, se connecte seul si possible,
rem il cherche seul les pages factures, paiement et profil. Il ne t'attend jamais : un site qu'il n'ouvre pas seul est passe. Puis passage sur tous les sites.
rem Rien ne quitte le PC : ni Claude ni l'outil ne voient les mots de passe.
chcp 65001 >nul
set QG=
if exist "%~dp0factures.mjs" set "QG=%~dp0.."
rem D481 : lance du Bureau = la copie des robots, a jour chaque nuit, avant le dossier de travail
if not defined QG if exist "%USERPROFILE%\IndexDocs\robots-mon-qg\pc\coffre.mjs" set "QG=%USERPROFILE%\IndexDocs\robots-mon-qg"
if not defined QG if exist "%OneDriveCommercial%\05 - Projets\56.Mon QG appli\code\pc\coffre.mjs" set "QG=%OneDriveCommercial%\05 - Projets\56.Mon QG appli\code"
if not defined QG if exist "%OneDrive%\05 - Projets\56.Mon QG appli\code\pc\coffre.mjs" set "QG=%OneDrive%\05 - Projets\56.Mon QG appli\code"
if not defined QG (
  echo Je ne trouve pas le dossier du code Mon QG sur ce PC. Dis-le a Claude.
  pause
  exit /b 1
)
set "QG_BUREAU=%~dp0."
cd /d "%QG%"
node pc\coffre.mjs --importer-auto --encore
node pc\factures.mjs --apprendre --par-franck
echo Passage sur les sites (Chrome va s'ouvrir, ne touche a rien sauf si un code SMS est demande)...
node pc\factures.mjs --passage --par-franck
echo.
pause

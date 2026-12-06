@echo off
rem Veilleur (tache Windows "MonQG veilleur", toutes les 2 minutes) : Claude depose OneDrive 00 - Claude\ordre-robot.txt,
rem le veilleur l'efface et fait le tour complet : mots de passe du Word vers le coffre, recherche des pages, passage sur tous les sites.
rem Un seul ordre possible (le tour) : rien d'autre ne peut etre lance par ce fichier. Le journal revient dans OneDrive avec le releve.
chcp 65001 >nul
set "D=%OneDriveCommercial%"
if not defined D set "D=%OneDrive%"
set "ORDRE=%D%\00 - Claude\ordre-robot.txt"
if not exist "%ORDRE%" exit /b 0
set "VERROU=%USERPROFILE%\IndexDocs\veilleur-en-cours.txt"
if exist "%VERROU%" exit /b 0
del "%ORDRE%"
echo %date% %time% > "%VERROU%"
set "QG=%~dp0.."
set "QG_BUREAU=%D%\Bureau\."
set "J=%USERPROFILE%\IndexDocs\ranger-journal.txt"
cd /d "%QG%"
node pc\coffre.mjs --importer-auto --encore >> "%J%" 2>&1
node pc\factures.mjs --apprendre >> "%J%" 2>&1
node pc\factures.mjs --passage >> "%J%" 2>&1
del "%VERROU%"

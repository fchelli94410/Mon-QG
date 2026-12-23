@echo off
rem Robot de rangement du PC (tache Windows "Ranger documents", chaque nuit a 3 h).
rem D483 : chaque etape tourne meme si une autre est en panne ; une panne = son nom au journal et code de fin 1 (vu par Windows).
cd /d "%~dp0.."
set "J=%USERPROFILE%\IndexDocs\ranger-journal.txt"
set "PANNES="
rem D201 : navigateur du robot installe dans pc\node_modules (pc\package.json), hors du package.json de l'appli
if not exist pc\node_modules\playwright call :etape installation "npm --prefix pc install --no-audit --no-fund"
rem 1) pieces jointes des mails d'Outlook du PC (30 derniers jours)
call :etape outlook "powershell -NoProfile -ExecutionPolicy Bypass -File pc\pj-outlook.ps1 -Jours 30"
rem 1 bis) D196 : tour de telechargement des factures sur les sites, seul (Chrome cache, sessions gardees), une fois tous les 7 jours
call :etape factures "node pc\factures.mjs --si-du=7"
rem 2) lecture, rangement et inventaire
call :etape rangement "node pc\ranger.mjs --go"
rem 3) une seule fois : mots de passe du tableau de Franck vers le coffre de Windows (rien affiche, rien ecrit d'autre)
call :etape import "node pc\coffre.mjs --importer-auto"
rem 4) passage sur tous les sites : connexion essayee une fois par site, releve dans OneDrive 00 - Claude/Passages sites
call :etape passage "node pc\factures.mjs --passage"
rem 5) le robot cherche seul les pages factures, paiement, profil des sites (ne s'arrete jamais) : apres le passage (D285), pour ne pas user son essai du jour
call :etape apprendre "node pc\factures.mjs --apprendre"
if defined PANNES (
  echo Nuit finie, en panne :%PANNES% >> "%J%"
  exit /b 1
)
echo Nuit finie sans panne >> "%J%"
exit /b 0

rem :etape nom "commande" (guillemets obligatoires : sans eux, cmd coupe --si-du=7 en deux)
:etape
call %~2 >> "%J%" 2>&1 || set "PANNES=%PANNES% %~1"
exit /b 0

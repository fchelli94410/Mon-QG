@echo off
rem Robot de rangement du PC (tache Windows "Ranger documents", chaque nuit a 3 h).
rem 1) pieces jointes des mails d'Outlook du PC (30 derniers jours)  2) lecture, rangement et inventaire
cd /d "%~dp0.."
rem D201 : navigateur du robot installe dans pc\node_modules (pc\package.json), hors du package.json de l'appli
if not exist pc\node_modules\playwright (pushd pc & call npm install --no-audit --no-fund >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1 & popd)
powershell -NoProfile -ExecutionPolicy Bypass -File pc\pj-outlook.ps1 -Jours 30 >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
rem 1 bis) D196 : tour de telechargement des factures sur les sites, seul (Chrome cache, sessions gardees), une fois tous les 7 jours
node pc\factures.mjs --si-du=7 >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
node pc\ranger.mjs --go >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
rem 3) une seule fois : mots de passe du tableau de Franck vers le coffre de Windows (rien affiche, rien ecrit d'autre)
node pc\coffre.mjs --importer-auto >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
rem 4) passage sur tous les sites : connexion essayee une fois par site, releve dans OneDrive 00 - Claude/Passages sites
node pc\factures.mjs --passage >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
rem 5) le robot cherche seul les pages factures, paiement, profil des sites (ne s'arrete jamais) : apres le passage (D285), pour ne pas user son essai du jour
node pc\factures.mjs --apprendre >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1

@echo off
rem Veilleur (tache Windows "MonQG veilleur", toutes les 2 minutes) : Claude depose OneDrive 00 - Claude\ordre-robot.txt,
rem le veilleur l'efface et fait le tour complet : mots de passe du Word vers le coffre, recherche des pages, passage sur tous les sites.
rem Deux ordres seulement : le tour (ordre-robot.txt) et Chrome visible pour les connexions de Franck (ordre-connexion.txt).
rem Chaque etape est ecrite dans OneDrive 00 - Claude\veilleur-etat.txt, et la fin du journal dans veilleur-journal.txt (aucun mot de passe).
chcp 65001 >nul
set "D=%OneDriveCommercial%"
if not defined D set "D=%OneDrive%"
set "C=%D%\00 - Claude"
set "ORDRE=%C%\ordre-robot.txt"
set "E=%C%\veilleur-etat.txt"
rem Second ordre : ordre-connexion.txt = Chrome visible du robot sur tous les sites, Franck se connecte (codes SMS, appli), puis ferme Chrome
rem 07/12 : hors d'un bloc ( ), sinon %time% est lu une seule fois et l'heure de fermeture recopiait celle d'ouverture
if not exist "%C%\ordre-connexion.txt" goto tour
del "%C%\ordre-connexion.txt"
echo %date% %time% Chrome ouvert pour les connexions de Franck >> "%E%"
cd /d "%~dp0.."
node pc\factures.mjs --connecter >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
echo %date% %time% Chrome ferme par Franck, connexions gardees >> "%E%"
exit /b 0
:tour
if not exist "%ORDRE%" exit /b 0
set "VERROU=%USERPROFILE%\IndexDocs\veilleur-en-cours.txt"
rem un tour bloque depuis plus de 3 h ne bloque plus les suivants (07/12 : le robot de nuit prend le meme verrou, son tour du mois peut durer 90 min)
if exist "%VERROU%" powershell -NoProfile -Command "if (((Get-Date) - (Get-Item '%VERROU%').LastWriteTime).TotalMinutes -gt 180) { Remove-Item '%VERROU%' }"
if exist "%VERROU%" (
  echo %date% %time% ordre vu, mais un tour est deja en cours >> "%E%"
  exit /b 0
)
del "%ORDRE%"
echo %date% %time% > "%VERROU%"
set "QG=%~dp0.."
set "QG_BUREAU=%D%\Bureau\."
set "J=%USERPROFILE%\IndexDocs\ranger-journal.txt"
cd /d "%QG%"
echo %date% %time% debut du tour, dossier %CD% > "%E%"
where node >> "%E%" 2>&1
node pc\coffre.mjs --importer-auto --encore >> "%J%" 2>&1
echo %date% %time% import fini, code %errorlevel% >> "%E%"
echo %date% %time% > "%VERROU%"
node pc\factures.mjs --apprendre >> "%J%" 2>&1
echo %date% %time% recherche des pages finie, code %errorlevel% >> "%E%"
echo %date% %time% > "%VERROU%"
node pc\factures.mjs --passage >> "%J%" 2>&1
echo %date% %time% passage fini, code %errorlevel% >> "%E%"
powershell -NoProfile -Command "Get-Content -Path '%J%' -Tail 200 | Set-Content -Path '%C%\veilleur-journal.txt' -Encoding UTF8"
del "%VERROU%"

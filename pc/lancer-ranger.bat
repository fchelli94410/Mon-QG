@echo off
rem Robot de rangement du PC (tache Windows "Ranger documents", chaque nuit a 3 h).
rem 1) pieces jointes des mails d'Outlook du PC (30 derniers jours)  2) lecture, rangement et inventaire
cd /d "%~dp0.."
set "J=%USERPROFILE%\IndexDocs\ranger-journal.txt"
powershell -NoProfile -ExecutionPolicy Bypass -File pc\pj-outlook.ps1 -Jours 30 >> "%J%" 2>&1
node pc\ranger.mjs --go >> "%J%" 2>&1
rem 3) une seule fois : mots de passe du tableau de Franck vers le coffre de Windows (rien affiche, rien ecrit d'autre)
node pc\coffre.mjs --importer-auto >> "%J%" 2>&1
rem 07/12 (point 38, B1) : le meme verrou que le veilleur : jamais deux robots dans le meme Chrome
set "VERROU=%USERPROFILE%\IndexDocs\veilleur-en-cours.txt"
rem verrou de plus de 3 h = tour bloque : il ne bloque plus (meme delai dans pc\veilleur.bat ; le tour du mois peut durer 90 min)
if exist "%VERROU%" powershell -NoProfile -Command "if (((Get-Date) - (Get-Item '%VERROU%').LastWriteTime).TotalMinutes -gt 180) { Remove-Item '%VERROU%' }"
if exist "%VERROU%" (
  echo %date% %time% robot des sites saute : le veilleur fait deja un tour >> "%J%"
  exit /b 0
)
echo %date% %time% > "%VERROU%"
rem 4) une fois par mois, AVANT les autres passages (qui prennent l'essai de connexion du jour) : telechargement des factures
rem    des sites (jamais les banques ni les sites a faire par Franck) ; marque du mois dans IndexDocs\factures-mois-fait.txt
set "MOIS="
for /f %%m in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM"') do set "MOIS=%%m"
set "MARQUE=%USERPROFILE%\IndexDocs\factures-mois-fait.txt"
set "FAIT="
if exist "%MARQUE%" set /p FAIT=<"%MARQUE%"
if defined MOIS if not "%FAIT%"=="%MOIS%" (
  node pc\factures.mjs >> "%J%" 2>&1
  rem marque posee seulement si le tour a pu se faire (Chrome lance) ; sinon il est refait la nuit suivante
  if not errorlevel 1 > "%MARQUE%" echo %MOIS%
)
echo %date% %time% > "%VERROU%"
rem 5) le robot cherche seul les pages factures, paiement, profil des sites (ne s'arrete jamais)
node pc\factures.mjs --apprendre >> "%J%" 2>&1
echo %date% %time% > "%VERROU%"
rem 6) passage sur tous les sites : connexion essayee une fois par site, releve dans OneDrive 00 - Claude/Passages sites
node pc\factures.mjs --passage >> "%J%" 2>&1
del "%VERROU%"

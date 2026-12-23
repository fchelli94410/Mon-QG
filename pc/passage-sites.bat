@echo off
rem Double-clic : passage de releve sur tous les sites (lecture seule, aucun clic sauf ouverture des pages et connexion).
rem Pour chaque site : resultat de la connexion, puis texte des pages « moyen de paiement » et « profil » connues,
rem masque (mots de passe, codes, cartes, IBAN coupes) dans %USERPROFILE%\IndexDocs\Passages sites\<date>\,
rem copie dans OneDrive « 00 - Claude/Passages sites/<date>/ » pour que Claude remplisse le tableau des sites.
rem Puis relit ton Word « sites et sources » (6 colonnes de l'outil seulement : ni mot de passe ni Description)
rem dans OneDrive « 00 - Claude/Passages sites/releve-word.json » : l'ecran /sites montre les ecarts avec l'outil.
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
echo Passage en cours (Chrome travaille hors de l'ecran)...
rem 15/12 : reconnexion neuve seulement sur les sites a mot de passe seul (fiche Mon QG) ; Booking et Airbnb passent par les mails
node pc\factures.mjs --passage --frais=orange,free,saur,cleerz,abritel,etcgestion,axa,francetravail,infogreffe --sauf=booking,airbnb --par-franck
echo.
echo Fini. Le releve est dans IndexDocs\Passages sites. Tu peux fermer cette fenetre.
pause

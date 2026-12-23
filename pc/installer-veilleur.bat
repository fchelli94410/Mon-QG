@echo off
rem Double-clic UNE SEULE FOIS : installe le veilleur. Ensuite Claude lance lui-meme le tour des sites, sans toi.
chcp 65001 >nul
set QG=
if exist "%~dp0veilleur.bat" set "QG=%~dp0.."
rem D481 : lance du Bureau = la copie des robots, jamais le dossier de travail si elle existe
if not defined QG if exist "%USERPROFILE%\IndexDocs\robots-mon-qg\pc\veilleur.bat" set "QG=%USERPROFILE%\IndexDocs\robots-mon-qg"
if not defined QG if exist "%OneDriveCommercial%\05 - Projets\56.Mon QG appli\code\pc\veilleur.bat" set "QG=%OneDriveCommercial%\05 - Projets\56.Mon QG appli\code"
if not defined QG if exist "%OneDrive%\05 - Projets\56.Mon QG appli\code\pc\veilleur.bat" set "QG=%OneDrive%\05 - Projets\56.Mon QG appli\code"
if not defined QG (
  echo Je ne trouve pas le dossier du code Mon QG sur ce PC. Dis-le a Claude.
  pause
  exit /b 1
)
if exist "%USERPROFILE%\IndexDocs\veilleur-en-cours.txt" del "%USERPROFILE%\IndexDocs\veilleur-en-cours.txt"
schtasks /create /tn "MonQG veilleur" /tr "\"%QG%\pc\veilleur.bat\"" /sc minute /mo 2 /f
if errorlevel 1 (
  echo Le veilleur n'a pas pu etre installe. Envoie une capture a Claude.
  pause
  exit /b 1
)
echo.
echo Veilleur installe. Tu peux fermer cette fenetre : Claude lance maintenant les tours lui-meme.
pause

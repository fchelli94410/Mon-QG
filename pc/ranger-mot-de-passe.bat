@echo off
rem Double-clic : range le mot de passe d'un site dans le coffre de Windows (Gestionnaire d'identification),
rem case « MonQG:<site> ». Le mot de passe est tape masque et va directement de PowerShell au coffre :
rem il n'est ecrit dans aucun fichier, aucun journal, et Claude ne le voit jamais.
rem Facultatif : le code secret de l'appli d'authentification du site (le robot calcule alors lui-meme le code a 6 chiffres).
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
echo Choisis le site, puis tape l'identifiant et le mot de passe (il ne s'affiche pas).
node pc\coffre.mjs --ranger
echo.
echo Pour un autre site : relance ce fichier.
pause

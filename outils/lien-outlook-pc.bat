@echo off
rem Mon QG : apprend a ce PC a ouvrir les liens « outlook:... » dans Outlook classique (bouton « Ouvrir le mail »).
rem Ne touche qu'a l'utilisateur courant (HKCU). A lancer une fois par PC (double-clic).
set "EXE="
for %%P in ("%ProgramFiles%\Microsoft Office\root\Office16\OUTLOOK.EXE" "%ProgramFiles(x86)%\Microsoft Office\root\Office16\OUTLOOK.EXE" "%ProgramFiles%\Microsoft Office\Office16\OUTLOOK.EXE" "%ProgramFiles(x86)%\Microsoft Office\Office16\OUTLOOK.EXE") do if exist %%P set "EXE=%%~P"
if "%EXE%"=="" (
  echo Outlook classique introuvable sur ce PC : le bouton ouvrira le mail sur le web.
  pause
  exit /b 1
)
reg add "HKCU\Software\Classes\outlook" /ve /d "URL:Outlook" /f >nul
reg add "HKCU\Software\Classes\outlook" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\outlook\shell\open\command" /ve /d "\"%EXE%\" /select \"%%1\"" /f >nul
echo C'est fait : les mails de Mon QG s'ouvriront dans Outlook de ce PC.
pause

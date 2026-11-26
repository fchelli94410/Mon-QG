@echo off
rem Robot de rangement du PC (tache Windows "Ranger documents", chaque nuit a 3 h).
rem 1) pieces jointes des mails d'Outlook du PC (30 derniers jours)  2) lecture, rangement et inventaire
cd /d "%~dp0.."
powershell -NoProfile -ExecutionPolicy Bypass -File pc\pj-outlook.ps1 -Jours 30 >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1
node pc\ranger.mjs --go >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1

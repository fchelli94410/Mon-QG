@echo off
rem Robot de rangement du PC (tache Windows "Ranger documents", chaque nuit a 3 h).
cd /d "%~dp0.."
node pc\ranger.mjs --go >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1

@echo off
rem Robot de rangement du PC : lancé chaque nuit par la tâche Windows « Ranger documents » (et à la demande).
rem Copie les nouveaux documents reconnus au bon endroit et met à jour « 00 - Claude\Ranger\Inventaire des documents.csv ».
cd /d "%~dp0.."
node pc\ranger.mjs --go >> "%USERPROFILE%\IndexDocs\ranger-journal.txt" 2>&1

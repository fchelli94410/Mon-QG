@echo off
rem Double-clic : tableau des mots de passe du robot (SEC4). Une ligne par site, une coche quand le mot de passe est dans
rem le coffre de Windows. Le mot de passe va du champ au coffre : jamais dans un fichier, un journal ou une discussion.
chcp 65001 >nul
powershell -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0mots-de-passe.ps1"

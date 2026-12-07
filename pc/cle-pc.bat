@echo off
rem Double-clic, une seule fois : cree la cle du PC pour noter les passages des sites dans Mon QG (V8).
rem La cle secrete va seulement dans le coffre de Windows (MonQG:clepc) ; la cle publique (pas secrete) est affichee et copiee
rem pour la variable QG_PC_CLE sur Vercel (etape 2 de pc\LISEZ-MOI.txt). Relance : la cle existante est gardee et reaffichee.
chcp 65001 >nul
set QG=
if exist "%~dp0cle-pc.mjs" set "QG=%~dp0.."
if not defined QG (
  echo Je ne trouve pas le dossier Mon-QG sur ce PC. Dis-le a Claude.
  pause
  exit /b 1
)
cd /d "%QG%"
node pc\cle-pc.mjs
echo.
pause

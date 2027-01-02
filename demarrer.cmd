@echo off
setlocal
title CasClinique
cd /d "%~dp0"
if not exist "backend\.env" goto manque
if not exist "backend\.env.agent" goto manque
if not exist "frontend\.env.local" goto manque
if not exist "frontend\node_modules\next" goto manque

cd backend
netstat -ano | "%SystemRoot%\System32\find.exe" ":3210 " | "%SystemRoot%\System32\find.exe" "LISTENING" >nul
if not errorlevel 1 goto deja
.venv\Scripts\python -m app.amorce
if errorlevel 1 goto echec
start "CasClinique - API" /min .venv\Scripts\python -m uvicorn app.main:app --port 8000
start "CasClinique - canal" /min .venv\Scripts\python -m app.lancer_canal
start "CasClinique - agent COMPUCLINIC" /min .venv\Scripts\python -m agent
cd ..\frontend
echo Preparation de l'interface, environ 30 secondes...
call npm run build >nul
if errorlevel 1 goto echec
start "CasClinique - interface" /min node node_modules\next\dist\bin\next start -H localhost -p 3210
"%SystemRoot%\System32\timeout.exe" /t 4 /nobreak >nul
start "" http://localhost:3210
echo Pour tout arreter, fermez les 3 fenetres "CasClinique - ..." et la fenetre "next-server".
pause
exit /b 0

:manque
echo Installation incomplete : suivez backend\README.md, puis relancez ce fichier.
pause
exit /b 1

:deja
echo CasClinique tourne deja.
start "" http://localhost:3210
pause
exit /b 0

:echec
echo Le demarrage a echoue. Lisez le message ci-dessus.
pause
exit /b 1

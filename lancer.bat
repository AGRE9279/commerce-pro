@echo off
title Commerce Pro
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo  ERREUR : Node.js n est pas installe ^(https://nodejs.org^).
  pause
  exit /b
)
start "" /b node serveur.js
timeout /t 2 /nobreak >nul
start "" "http://localhost:8082/index.html"
echo  L appli est ouverte : http://localhost:8082/index.html
echo  NE FERMEZ PAS cette fenetre pendant l utilisation.
pause >nul

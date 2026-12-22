@echo off
title Installing Stat Fiend
cd /d "%~dp0"
set NEXT_TELEMETRY_DISABLED=1
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js isn't installed. Get the LTS version from https://nodejs.org, install it, then run this again.
  pause
  exit /b 1
)
echo Installing Stat Fiend. This takes a few minutes. You only do it once per version.
call npm ci
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
call node desktop\install.mjs
if errorlevel 1 goto failed
echo.
echo Done. Open Stat Fiend from your desktop or the Start menu.
start "" "%LOCALAPPDATA%\Programs\Stat Fiend\Stat Fiend.exe"
pause
exit /b 0
:failed
echo.
echo The install didn't finish. The messages above say why. Your saved matches are safe.
pause
exit /b 1

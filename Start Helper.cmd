@echo off
rem Starts Hauler's Handbook. This black window closes by itself.
setlocal
cd /d "%~dp0"
set "APP=node_modules\electron\dist\electron.exe"
if not exist "%APP%" goto missing
set ELECTRON_RUN_AS_NODE=
start "" "%APP%" .
exit /b

:missing
title Hauler's Handbook
echo.
echo   Hauler's Handbook cannot start: a part of it is missing.
echo   The folder "node_modules" is not here, or it is not complete.
echo.
echo   This gets it back. You need the internet and about 400 MB of space.
echo.
echo     1. Install Node.js from https://nodejs.org (take the version marked LTS).
echo     2. Open the folder of the helper. Click the address bar at the top,
echo        type  cmd  and press Enter. A black window opens.
echo     3. Type  npm install  in it, press Enter, and wait until it is done.
echo     4. Double-click "Start Helper" again.
echo.
echo   Your prices, goals and settings are safe. They are in the folder "data".
echo.
pause
exit /b 1

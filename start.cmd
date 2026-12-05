@echo off
setlocal
cd /d "%~dp0"
if "%PORT%"=="" set PORT=8123

where node >nul 2>nul
if %errorlevel%==0 (
  echo Starting MICROVERSE on http://127.0.0.1:%PORT%/
  start "" http://127.0.0.1:%PORT%/
  node tools\serve.mjs
  goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
  echo Starting MICROVERSE on http://127.0.0.1:%PORT%/
  start "" http://127.0.0.1:%PORT%/
  py -3 -m http.server %PORT%
  goto :eof
)

echo.
echo Node.js or Python not found. Install either one to run the local server.
echo Any static server will do, for example: python -m http.server 8123
echo.
pause

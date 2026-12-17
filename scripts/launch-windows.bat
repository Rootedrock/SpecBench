@echo off
setlocal
cd /d "%~dp0.."

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22+ is required. Please install it from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing SmartSpec dependencies...
  call npm install
)

if not exist "dist" (
  echo Building SmartSpec frontend and local OS agent...
  call npm run build:all
)

set PORT=3001
set NODE_ENV=production
echo Starting SmartSpec on http://localhost:%PORT% ...
start "" http://localhost:%PORT%
node dist-server\server\index.js
pause

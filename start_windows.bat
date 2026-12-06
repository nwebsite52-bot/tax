@echo off
cd /d "%~dp0"
if not exist .env copy .env.example .env
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install it from https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing website packages...
  call npm install
  if errorlevel 1 pause & exit /b 1
)
call npm start
pause

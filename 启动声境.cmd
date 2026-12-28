@echo off
setlocal
cd /d "%~dp0"
title SoundScape - Local Preview
where node >nul 2>&1
if errorlevel 1 (
  echo SoundScape needs Node.js. Please install Node.js 24 first.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Missing dist. Use the complete local package or run npm ci and npm run build first.
  pause
  exit /b 1
)
node tools\serve-local.mjs --open
if errorlevel 1 pause

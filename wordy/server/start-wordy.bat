@echo off
title SCODE Wordy Server
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python is not installed. Get it from https://www.python.org/downloads/ and tick "Add python.exe to PATH".
  pause
  exit /b
)
python -c "import aiohttp" 2>nul
if errorlevel 1 (
  echo Installing aiohttp ^(one time only^)...
  python -m pip install aiohttp
)
python run.py
pause

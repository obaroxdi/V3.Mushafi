@echo off
set SERVE_MUSHAFI=1
cd /d "%~dp0..\quran-voice-lab\backend"
echo Mushafi + Sesli Harf & Hareke Motoru baslatiliyor...
echo Tarayicida acin: http://127.0.0.1:8000
venv\Scripts\uvicorn.exe main:app --host 127.0.0.1 --port 8000
pause

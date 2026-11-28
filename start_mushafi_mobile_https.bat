@echo off
set SERVE_MUSHAFI=1
cd /d "%~dp0..\quran-voice-lab\backend"
echo Mushafi + Sesli Harf & Hareke (Telefon HTTPS) baslatiliyor...
echo Ayni Wi-Fi uzerindeki telefondan acin:
echo.
echo   https://192.168.1.221:8443
echo.
venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8443 --ssl-keyfile key.pem --ssl-certfile cert.pem
pause

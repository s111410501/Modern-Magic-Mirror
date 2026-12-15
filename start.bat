@echo off
chcp 65001 >nul
echo ==================================================
echo   AURA Magic Mirror 智慧魔鏡啟動中...
echo ==================================================
start "" cmd /c "timeout /t 1 /nobreak >nul && start http://localhost:3000"
node "%~dp0server.js"
pause

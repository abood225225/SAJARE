@echo off
title Family Tree Organizer Local Server
echo ===================================================
echo   Rahnamaye Ejraye Shajarenameh ruye System-e Shakhsi
echo ===================================================
echo.
echo Dar hal-e barresi-e nasb budan-e Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [X] Node.js nasb nist!
    echo Lotfan aval Node.js ra az syt-e zir دانلود konid va nasb konid:
    echo https://nodejs.org/
    echo.
    echo Ba'd az nasb kardan-e Node.js, in barnameh ra mojadadan ejra konid.
    pause
    exit
)

echo [OK] Node.js nasb ast.
echo.
echo Dar hal-e nasb-e pish-niaz-ha (Dependencies)...
echo In kar baraye bar-e aval chand lahzeh zaman mibarad...
call npm install

if %errorlevel% neq 0 (
    echo [X] Khata dar nasb-e pish-niaz-ha!
    pause
    exit
)

echo [OK] Pish-niaz-ha ba movafaghiat nasb shodand.
echo.
echo Dar hal-e barresi va bar-gozari-e akharin backup-ha...
node scripts/load-backup.js

echo Dar hal-e ejraye barnameh...
echo.
echo system-e shoma dar hal-e baz kardan-e مرورگر ast...
start http://localhost:3000
call npm run dev -- --port 3000 --host 0.0.0.0
pause

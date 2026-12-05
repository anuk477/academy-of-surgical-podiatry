@echo off
cd /d "%~dp0.."
call npm run newsletter:draft
echo.
pause

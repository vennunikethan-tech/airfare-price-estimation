@echo off
title AIRFAREQ — Commercial Airfare Intelligence Platform
cls

echo ===============================================================================
echo                AIRFAREQ - COMMERCIAL AIRFARE INTELLIGENCE PLATFORM
echo                           Machine Learning + FastAPI
echo ===============================================================================
echo.
echo [1/3] Navigating to project workspace...
cd /d "C:\Users\vennu\OneDrive\Desktop\sdc_project"

echo [2/3] Scheduling browser launch at http://127.0.0.1:8000 ...
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:8000"

echo [3/3] Starting AIRFAREQ backend microservice on port 8000 (single worker mode)...
echo.
echo Server running at: http://127.0.0.1:8000
echo Documentation:     http://127.0.0.1:8000/docs
echo Health Check:      http://127.0.0.1:8000/health
echo.
echo Press Ctrl+C to terminate the server.
echo ===============================================================================
echo.

"D:\e_drive_backup\python\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] AIRFAREQ failed to start.
    pause
)

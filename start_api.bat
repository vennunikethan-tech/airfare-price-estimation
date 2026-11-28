
@echo off
title Airfare Prediction API

cd /d "C:\Users\vennu\OneDrive\Desktop\sdc_project"

echo Starting Airfare Prediction API...

start "" /b cmd /c "timeout /t 5 /nobreak >nul & start http://127.0.0.1:8000/docs"

"D:\e_drive_backup\python\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload

pause

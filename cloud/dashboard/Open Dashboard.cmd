@echo off
setlocal
cd /d "%~dp0"
where py.exe >nul 2>&1
if not errorlevel 1 (
  py -3 -I -B -u "%~dp0open_dashboard.py" %*
) else (
  python -I -B -u "%~dp0open_dashboard.py" %*
)
if errorlevel 1 pause

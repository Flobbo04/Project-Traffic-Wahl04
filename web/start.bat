@echo off
REM Startet die 3D-Simulation unter http://phantomstau.localhost:8000
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py) || (set PY=python)
%PY% serve.py %*
pause

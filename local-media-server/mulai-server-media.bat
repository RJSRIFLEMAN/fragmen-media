@echo off
cd /d "%~dp0"
py serve-media.py || python serve-media.py
pause

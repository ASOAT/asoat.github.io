@echo off
cd /d "%~dp0"
node editor\server.mjs
if errorlevel 1 pause

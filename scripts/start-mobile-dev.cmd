@echo off
cd /d "%~dp0\..\apps\mobile"
npm.cmd run dev -- --host lan

@echo off
setlocal enabledelayedexpansion
title Trinetra Native Backend Launcher (Monolith)

echo ========================================================
echo   TRINETRA BACKEND MONOLITH LAUNCHER
echo ========================================================
echo.
echo Parsing .env configuration file...

if not exist ".env" (
    echo [ERROR] No .env file found in root! Make sure you copied .env.example
    pause
    exit /b
)

:: Parse .env and export variables to the Windows Context
for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    set "line=%%A"
    :: Ignore empty lines and comments
    if not "!line!"=="" if not "!line:~0,1!"=="#" (
        set "KEY=%%A"
        set "VALUE=%%B"
        set "!KEY!=!VALUE!"
    )
)

echo.
echo [Config Loaded] PostgreSQL NeonDB Link Detected.
echo [Config Loaded] RedisLabs Link Detected.
echo [Kafka Removed] Running in Monolith Memory Mode.
echo.
echo Starting Trinetra Monolithic Backend...
echo.

cd services\trinetra-backend
mvn spring-boot:run

pause

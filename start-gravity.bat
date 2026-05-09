@echo off
setlocal

cd /d "%~dp0"

echo.
echo ========================================
echo   Gravity Remote
echo ========================================
echo.

if not exist "server\.env" (
  echo Missing server\.env
  echo.
  echo Creating server\.env from server\.env.example...
  copy "server\.env.example" "server\.env" >nul
  echo.
  echo IMPORTANT:
  echo Open server\.env and replace ACCESS_TOKEN with a private value.
  echo Then run this file again.
  echo.
  pause
  exit /b 1
)

echo Building phone UI...
pushd client
call npm.cmd run build
if errorlevel 1 (
  echo.
  echo Client build failed.
  popd
  pause
  exit /b 1
)
popd

netstat -ano | findstr ":9000" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo.
  echo Port 9000 is already in use.
  echo Gravity may already be running in another terminal.
  echo Close the old Gravity server window, or change PORT in server\.env.
  echo.
  pause
  exit /b 1
)

echo.
echo Starting Gravity server...
echo Scan the QR code from your phone.
echo.

pushd server
call npm.cmd start
popd

echo.
echo Gravity stopped.
pause

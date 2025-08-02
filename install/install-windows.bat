@echo off
:: Claude TTS Hook & Command System - Windows Installer
:: This script installs the TTS system for Claude Code

echo.
echo =====================================
echo Claude TTS Hook ^& Command Installer
echo =====================================
echo.

:: Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    echo.
    pause
    exit /b 1
)

echo Node.js version:
node --version
echo.

:: Define paths
set CLAUDE_DIR=%USERPROFILE%\.claude
set HOOKS_DIR=%CLAUDE_DIR%\hooks
set SCRIPT_DIR=%~dp0
set SOURCE_DIR=%SCRIPT_DIR%..\hooks

:: Create .claude directory if it doesn't exist
if not exist "%CLAUDE_DIR%" (
    echo Creating Claude configuration directory...
    mkdir "%CLAUDE_DIR%"
)

:: Create hooks directory
if not exist "%HOOKS_DIR%" (
    echo Creating hooks directory...
    mkdir "%HOOKS_DIR%"
) else (
    echo WARNING: Hooks directory already exists. Backing up...
    if exist "%HOOKS_DIR%.backup" (
        rmdir /s /q "%HOOKS_DIR%.backup"
    )
    move "%HOOKS_DIR%" "%HOOKS_DIR%.backup"
    mkdir "%HOOKS_DIR%"
)

:: Copy all hook files
echo Copying TTS hook files...
xcopy /E /I /Y "%SOURCE_DIR%" "%HOOKS_DIR%"

:: Install npm dependencies
echo.
echo Installing Node.js dependencies...
cd /d "%HOOKS_DIR%"
call npm install

if errorlevel 1 (
    echo ERROR: Failed to install npm dependencies
    pause
    exit /b 1
)

:: Test installation
echo.
echo Testing installation...
node tts-notify.js command test "Installation test"

if errorlevel 1 (
    echo WARNING: Test failed. You may need to configure Google TTS credentials.
) else (
    echo SUCCESS: TTS test completed successfully!
)

:: Create settings backup
set SETTINGS_FILE=%CLAUDE_DIR%\settings.json
if exist "%SETTINGS_FILE%" (
    echo.
    echo Backing up existing settings.json...
    copy "%SETTINGS_FILE%" "%SETTINGS_FILE%.backup"
)

:: Display next steps
echo.
echo ========================================
echo Installation Complete!
echo ========================================
echo.
echo Next steps:
echo 1. Add the hook configuration to your Claude settings.json
echo 2. For Google TTS: Place credentials at %CLAUDE_DIR%\google-tts-credentials.json
echo 3. Test with: /tts test
echo.
echo Hook configuration to add to settings.json:
echo {
echo   "hooks": {
echo     "Stop": [{"matcher": "*", "hooks": [{"type": "command", "command": "node %HOOKS_DIR%\tts-notify.js stop"}]}],
echo     "Notification": [{"matcher": "*", "hooks": [{"type": "command", "command": "node %HOOKS_DIR%\tts-notify.js waiting"}]}],
echo     "PostToolUse": [{"matcher": "*", "hooks": [{"type": "command", "command": "node %HOOKS_DIR%\post-tool-error-detector.js"}]}]
echo   }
echo }
echo.
echo For full documentation, see: README.md
echo.
pause
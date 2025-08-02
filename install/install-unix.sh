#!/bin/bash
# Claude TTS Hook & Command System - Unix/Linux/macOS Installer
# This script installs the TTS system for Claude Code

set -e  # Exit on error

echo ""
echo "====================================="
echo "Claude TTS Hook & Command Installer"
echo "====================================="
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "ERROR: Node.js is not installed or not in PATH"
    echo "Please install Node.js from https://nodejs.org/"
    echo ""
    exit 1
fi

echo "Node.js version:"
node --version
echo ""

# Define paths
CLAUDE_DIR="$HOME/.claude"
HOOKS_DIR="$CLAUDE_DIR/hooks"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$SCRIPT_DIR/../hooks"

# Create .claude directory if it doesn't exist
if [ ! -d "$CLAUDE_DIR" ]; then
    echo "Creating Claude configuration directory..."
    mkdir -p "$CLAUDE_DIR"
fi

# Create hooks directory (backup existing if present)
if [ -d "$HOOKS_DIR" ]; then
    echo "WARNING: Hooks directory already exists. Backing up..."
    if [ -d "$HOOKS_DIR.backup" ]; then
        rm -rf "$HOOKS_DIR.backup"
    fi
    mv "$HOOKS_DIR" "$HOOKS_DIR.backup"
fi

echo "Creating hooks directory..."
mkdir -p "$HOOKS_DIR"

# Copy all hook files
echo "Copying TTS hook files..."
cp -r "$SOURCE_DIR"/* "$HOOKS_DIR/"

# Make scripts executable
chmod +x "$HOOKS_DIR"/*.js

# Install npm dependencies
echo ""
echo "Installing Node.js dependencies..."
cd "$HOOKS_DIR"
npm install

# Test installation
echo ""
echo "Testing installation..."
if node tts-notify.js command test "Installation test" 2>/dev/null; then
    echo "SUCCESS: TTS test completed successfully!"
else
    echo "WARNING: Test failed. You may need to configure Google TTS credentials."
fi

# Create settings backup
SETTINGS_FILE="$CLAUDE_DIR/settings.json"
if [ -f "$SETTINGS_FILE" ]; then
    echo ""
    echo "Backing up existing settings.json..."
    cp "$SETTINGS_FILE" "$SETTINGS_FILE.backup"
fi

# Display next steps
echo ""
echo "========================================"
echo "Installation Complete!"
echo "========================================"
echo ""
echo "Next steps:"
echo "1. Add the hook configuration to your Claude settings.json"
echo "2. For Google TTS: Place credentials at $CLAUDE_DIR/google-tts-credentials.json"
echo "3. Test with: /tts test"
echo ""
echo "Hook configuration to add to settings.json:"
echo '{'
echo '  "hooks": {'
echo '    "Stop": [{"matcher": "*", "hooks": [{"type": "command", "command": "node '"$HOOKS_DIR"'/tts-notify.js stop"}]}],'
echo '    "Notification": [{"matcher": "*", "hooks": [{"type": "command", "command": "node '"$HOOKS_DIR"'/tts-notify.js waiting"}]}],'
echo '    "PostToolUse": [{"matcher": "*", "hooks": [{"type": "command", "command": "node '"$HOOKS_DIR"'/post-tool-error-detector.js"}]}]'
echo '  }'
echo '}'
echo ""
echo "For full documentation, see: README.md"
echo ""
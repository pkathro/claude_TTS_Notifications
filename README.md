# Claude TTS Hook & Command System

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node.js-v14+-green.svg)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-blue.svg)](#installation)

A comprehensive Text-to-Speech (TTS) notification system for [Claude Code](https://claude.ai/code) that provides audio feedback for various events and includes intelligent caching to minimize API costs.

## 🚀 Features

- **🔊 Audio Notifications**: Get spoken notifications for task completion, waiting states, and errors
- **🎭 Multiple Voice Providers**: Support for Google Cloud TTS (HD & Standard voices) and Windows built-in TTS
- **💾 Intelligent Caching**: JSON-based caching system reduces Google API calls by up to 90%
- **⚡ Fast Performance**: Sub-millisecond cache lookups vs 100-2000ms API calls
- **🗂️ Cross-Platform**: Works on Windows, macOS, and Linux
- **📊 Usage Tracking**: Monitor character usage and optimize voice tier selection
- **🎛️ Slash Commands**: Comprehensive command interface for configuration and management

### 🎯 Caching Benefits

- **Massive Cost Savings**: Repeated notifications (like "Task completed") use cached audio instead of API calls
- **Instant Playback**: Cached responses play in ~1ms vs 100-2000ms for API calls
- **Smart Storage**: Only ~1.2MB storage for 100 cached notifications
- **Automatic Cleanup**: Configurable expiration (default 7 days) with manual cleanup options

## 📋 Prerequisites

- **Node.js** v14 or higher ([Download](https://nodejs.org/))
- **Claude Code** installed and configured
- **Google Cloud TTS API** (optional, for premium voices)
  - Google Cloud account with TTS API enabled
  - Service account credentials JSON file

## 📦 Installation

### Quick Install (Recommended)

1. **Clone the repository**:
   ```bash
   git clone https://github.com/yourusername/claude_TTS_HookAndCommand.git
   cd claude_TTS_HookAndCommand
   ```

2. **Run the installer**:
   ```bash
   # Windows
   install\install-windows.bat
   
   # macOS/Linux
   chmod +x install/install-unix.sh
   ./install/install-unix.sh
   ```

3. **Configure Google TTS** (optional):
   - Place your Google Cloud service account JSON file at: `~/.claude/google-tts-credentials.json`
   - Or set environment variable: `GOOGLE_APPLICATION_CREDENTIALS=/path/to/credentials.json`

### Manual Installation

<details>
<summary>Click to expand manual installation steps</summary>

#### Step 1: Copy Hook Files

Copy the entire `hooks` directory to your Claude configuration:

**Windows:**
```bash
xcopy /E /I hooks "%USERPROFILE%\.claude\hooks"
```

**macOS/Linux:**
```bash
cp -r hooks ~/.claude/
```

#### Step 2: Install Dependencies

```bash
cd ~/.claude/hooks
npm install
```

#### Step 3: Configure Claude Settings

Add the following to your `~/.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node ~/.claude/hooks/tts-notify.js stop"
          }
        ]
      }
    ],
    "Notification": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node ~/.claude/hooks/tts-notify.js waiting"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node ~/.claude/hooks/post-tool-error-detector.js"
          }
        ]
      }
    ]
  }
}
```

#### Step 4: Test Installation

```bash
cd ~/.claude/hooks
node tts-notify.js command test
```

</details>

## 🎛️ Commands & Configuration

### Slash Commands

All commands use the format: `/tts <command> [arguments]`

#### Basic Controls
- `/tts on` - Enable TTS notifications
- `/tts off` - Disable TTS notifications
- `/tts status` - Show detailed status and statistics
- `/tts test [message]` - Test TTS with optional custom message

#### Voice & Provider Management
- `/tts provider <google|windows>` - Switch TTS provider
- `/tts voice <voice-name>` - Set voice (auto-detects Google vs Windows)
- `/tts speed <faster|slower|rate>` - Adjust speaking rate (0.5-2.0)

#### Message Customization
- `/tts prompt` - Show current notification messages
- `/tts prompt <type> <message>` - Customize notification text
  - Types: `stop`, `waiting`, `error`, `test`

#### Cache Management
- `/tts cache-status` - Show cache statistics and info
- `/tts cache-duration <days>` - Set cache expiration (0=disabled)
- `/tts cache-clear` - Clear all cached audio files
- `/tts cache-cleanup` - Remove expired cache entries

#### Usage Tracking
- `/tts reset-usage` - Reset character usage counter

### Example Commands

```bash
# Test with custom message
/tts test "Hello, this is a test of the TTS system"

# Set cache to expire after 14 days
/tts cache-duration 14

# Customize the completion message
/tts prompt stop "All done! Task completed successfully."

# Switch to faster speaking rate
/tts speed faster

# Check cache performance
/tts cache-status
```

## 📊 Cache System

### How It Works

1. **Cache Key Generation**: Creates unique SHA-256 hash from text + voice settings
2. **Lookup Process**: Checks cache before making API calls
3. **Storage**: Saves MP3 files in platform-specific cache directories
4. **Automatic Cleanup**: Removes expired entries based on configured duration

### Cache Locations

- **Windows**: `%LOCALAPPDATA%\Claude\tts-cache\`
- **macOS**: `~/Library/Caches/Claude/tts-cache/`
- **Linux**: `~/.cache/claude/tts-cache/`

### Cache Statistics

The cache tracks:
- Total entries and size
- Cache hits vs misses
- Hit rate percentage
- Oldest/newest entries
- Expired entry count

## ⚙️ Configuration

### Configuration File

Located at `~/.claude/tts-config.json`:

```json
{
  "enabled": true,
  "providers": {
    "google": {
      "enabled": true,
      "hdVoice": "en-US-Chirp3-HD-Charon",
      "standardVoice": "en-US-Standard-J",
      "hdCharacterLimit": 999999,
      "speakingRate": 1.2,
      "pitch": 0.0
    },
    "windows": {
      "enabled": false,
      "rate": 0,
      "volume": 100,
      "voice": ""
    }
  },
  "cache": {
    "enabled": true,
    "expirationDays": 7,
    "maxEntries": 1000,
    "maxSizeMB": 100
  },
  "messages": {
    "stop": "Task completed",
    "waiting": "Waiting for input",
    "error": "An error occurred",
    "test": "Testing text to speech"
  }
}
```

### Google Cloud TTS Setup

1. **Create a Google Cloud Project**
2. **Enable the Text-to-Speech API**
3. **Create a Service Account**
4. **Download the JSON credentials file**
5. **Place credentials** at one of these locations:
   - `~/.claude/google-tts-credentials.json` (recommended)
   - Path specified in `GOOGLE_APPLICATION_CREDENTIALS` environment variable
   - Path specified in `GOOGLE_CLOUD_CREDENTIALS` environment variable

### Available Google Voices

#### HD Voices (Premium - First 1M chars free)
- `en-US-Chirp3-HD-Charon` (Male, default)
- `en-US-Chirp3-HD-Sage` (Female)
- `en-US-Chirp3-HD-Kestrel` (Male)
- `en-US-Chirp3-HD-Phoenix` (Female)

#### Standard Voices (4M chars free per month)
- `en-US-Standard-J` (Male, default)
- `en-US-Standard-C` (Female)
- `en-US-Standard-A` (Female)
- `en-US-Standard-B` (Male)

## 🏗️ Project Structure

```
claude_TTS_HookAndCommand/
├── README.md                      # This file
├── hooks/                         # Main TTS system
│   ├── tts-notify.js             # Main TTS hook and command handler
│   ├── post-tool-error-detector.js # Error detection hook
│   ├── package.json              # Node.js dependencies
│   ├── lib/                      # Core libraries
│   │   ├── tts-manager.js        # TTS provider management
│   │   ├── cache-manager.js      # Caching system
│   │   ├── character-tracker.js  # Usage tracking
│   │   └── providers/            # TTS provider implementations
│   │       ├── base-provider.js
│   │       ├── google-tts-provider.js
│   │       └── windows-tts-provider.js
│   └── config/
│       └── default-config.json   # Default configuration
├── install/                      # Installation scripts
│   ├── install-windows.bat      # Windows installer
│   └── install-unix.sh          # macOS/Linux installer
└── examples/                     # Configuration examples
    ├── settings-example.json    # Claude settings example
    └── advanced-config.json     # Advanced TTS config
```

## 🔧 Troubleshooting

### Common Issues

#### "Google TTS not available"
- Verify Google Cloud credentials are properly configured
- Check that the Text-to-Speech API is enabled in your Google Cloud project
- Ensure credentials file has proper permissions

#### "Audio playback failed"
- **Windows**: Ensure a default audio program is set for MP3 files
- **macOS**: `afplay` should be available by default
- **Linux**: Install `alsa-utils`, `sox`, or `ffmpeg`

#### TTS not working at all
1. Check Claude settings.json has the hook configuration
2. Verify Node.js is installed and accessible
3. Test with: `node ~/.claude/hooks/tts-notify.js command test`

#### Cache issues
- Check cache directory permissions
- Verify disk space availability
- Clear cache with: `/tts cache-clear`

### Debug Commands

```bash
# Test basic functionality
node ~/.claude/hooks/tts-notify.js command test

# Check status and configuration
node ~/.claude/hooks/tts-notify.js command status

# Verify cache system
node ~/.claude/hooks/tts-notify.js command cache-status

# Test specific provider
node ~/.claude/hooks/tts-notify.js command provider google
node ~/.claude/hooks/tts-notify.js command test
```

### Performance Optimization

1. **Cache Duration**: Set longer cache duration for stable notification messages
2. **Voice Selection**: Use Standard voices for higher volume usage
3. **Message Optimization**: Keep notification messages consistent for better cache hits
4. **Cleanup Schedule**: Run `/tts cache-cleanup` periodically to remove expired entries

## 📈 Usage Statistics & Monitoring

### Character Limits & Pricing

- **Google HD Voices**: 1,000,000 free characters, then $16/1M chars
- **Google Standard Voices**: 4,000,000 free characters/month, then $4/1M chars
- **Windows TTS**: Unlimited and free

### Monitoring Commands

```bash
# View usage statistics
/tts status

# Check cache performance
/tts cache-status

# Reset usage counters (new billing period)
/tts reset-usage
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Claude Code](https://claude.ai/code) for the amazing development platform
- [Google Cloud Text-to-Speech](https://cloud.google.com/text-to-speech) for high-quality voice synthesis
- The Claude community for feedback and testing

## 📞 Support

- **Issues**: [GitHub Issues](https://github.com/yourusername/claude_TTS_HookAndCommand/issues)
- **Discussions**: [GitHub Discussions](https://github.com/yourusername/claude_TTS_HookAndCommand/discussions)
- **Documentation**: [Wiki](https://github.com/yourusername/claude_TTS_HookAndCommand/wiki)

---

**Made with ❤️ for the Claude Code community**
# Google Cloud TTS Credentials Setup

This guide walks you through setting up Google Cloud Text-to-Speech API credentials for the Claude TTS system.

## Step 1: Create Google Cloud Project

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Click **Select a project** → **New Project**
3. Enter a project name (e.g., "claude-tts")
4. Click **Create**

## Step 2: Enable Text-to-Speech API

1. With your project selected, go to **APIs & Services** → **Library**
2. Search for "Text-to-Speech API"
3. Click on **Cloud Text-to-Speech API**
4. Click **Enable**

## Step 3: Create Service Account

1. Go to **APIs & Services** → **Credentials**
2. Click **Create Credentials** → **Service Account**
3. Enter service account details:
   - **Name**: `claude-tts-service`
   - **Description**: `Service account for Claude TTS system`
4. Click **Create and Continue**
5. For roles, add: **Cloud Text-to-Speech Client**
6. Click **Continue** → **Done**

## Step 4: Generate and Download Key

1. In the **Credentials** page, find your service account
2. Click on the service account email
3. Go to the **Keys** tab
4. Click **Add Key** → **Create New Key**
5. Select **JSON** format
6. Click **Create**
7. The JSON file will download automatically

## Step 5: Install Credentials

### Option A: User-level credentials (Recommended)
Place the downloaded JSON file at:
- **Windows**: `%USERPROFILE%\.claude\google-tts-credentials.json`
- **macOS/Linux**: `~/.claude/google-tts-credentials.json`

### Option B: Environment variable
Set the environment variable:
```bash
# Windows (Command Prompt)
set GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\your\credentials.json

# Windows (PowerShell)
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\your\credentials.json"

# macOS/Linux
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/your/credentials.json"
```

## Step 6: Test Configuration

1. Test the setup:
   ```bash
   /tts test "Testing Google TTS setup"
   ```

2. Check status:
   ```bash
   /tts status
   ```

## Pricing Information

### Free Tier Limits (per month)
- **HD Voices**: 1,000,000 characters free (first month only)
- **Standard Voices**: 4,000,000 characters free (monthly)

### Pricing (after free tier)
- **HD Voices**: $16.00 per 1 million characters
- **Standard Voices**: $4.00 per 1 million characters

### Cost Optimization Tips

1. **Use caching**: Repeated notifications use cached audio (free!)
2. **Choose Standard voices** for high-volume usage
3. **Monitor usage** with `/tts status`
4. **Customize messages** to be shorter but still clear
5. **Set appropriate cache duration** (default 7 days)

## Voice Options

### HD Voices (Premium Quality)
- `en-US-Chirp3-HD-Charon` (Male) - Deep, authoritative
- `en-US-Chirp3-HD-Sage` (Female) - Clear, professional
- `en-US-Chirp3-HD-Kestrel` (Male) - Warm, friendly
- `en-US-Chirp3-HD-Phoenix` (Female) - Natural, conversational

### Standard Voices (Good Quality)
- `en-US-Standard-J` (Male) - Default, clear
- `en-US-Standard-C` (Female) - Professional
- `en-US-Standard-A` (Female) - Natural
- `en-US-Standard-B` (Male) - Friendly

## Troubleshooting

### "Google TTS not available"
- Verify credentials file exists and is readable
- Check that Text-to-Speech API is enabled
- Ensure service account has proper roles

### Authentication Errors
- Regenerate and download new credentials
- Check file permissions on credentials file
- Verify environment variables are set correctly

### Quota Exceeded
- Check usage with `/tts status`
- Consider switching to Standard voices
- Enable caching to reduce API calls
- Clear old usage data with `/tts reset-usage`

For more help, see the main [README.md](../README.md) troubleshooting section.
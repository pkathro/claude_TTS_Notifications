const textToSpeech = require('@google-cloud/text-to-speech');
const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const TTSProvider = require('./base-provider');

/**
 * Google Cloud Text-to-Speech Provider
 * Supports both Chirp 3:HD and Standard voices
 */
class GoogleTTSProvider extends TTSProvider {
  constructor(config) {
    super(config);
    this.name = 'google';
    
    // Initialize client with credentials if provided
    const clientOptions = {};
    const userHome = process.env.HOME || process.env.USERPROFILE;
    const userCredPath = path.join(userHome, '.claude', 'google-tts-credentials.json');
    
    if (process.env.GOOGLE_CLOUD_CREDENTIALS) {
      clientOptions.keyFilename = process.env.GOOGLE_CLOUD_CREDENTIALS;
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      clientOptions.keyFilename = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    } else if (require('fs').existsSync(userCredPath)) {
      // Fallback to user-level credentials
      clientOptions.keyFilename = userCredPath;
    }
    
    this.client = new textToSpeech.TextToSpeechClient(clientOptions);
  }
  
  async isAvailable() {
    try {
      // Try to list voices to check if API is accessible
      const [result] = await this.client.listVoices({ languageCode: 'en-US' });
      return result.voices && result.voices.length > 0;
    } catch (error) {
      console.error('Google TTS not available:', error.message);
      return false;
    }
  }
  
  async synthesize(text, options = {}) {
    try {
      const request = {
        input: { text },
        voice: options.voice || this.config.defaultVoice || {
          languageCode: 'en-US',
          name: 'en-US-Standard-J'
        },
        audioConfig: {
          audioEncoding: 'MP3',
          speakingRate: options.speakingRate || this.config.speakingRate || 1.2,
          pitch: options.pitch || this.config.pitch || 0.0,
          volumeGainDb: options.volumeGainDb || 0.0
        }
      };
      
      // Perform the text-to-speech request
      const [response] = await this.client.synthesizeSpeech(request);
      
      // Save audio to temporary file
      const tempDir = process.env.TEMP || process.env.TMP || '/tmp';
      const tempFile = path.join(tempDir, `tts-${Date.now()}.mp3`);
      await fs.writeFile(tempFile, response.audioContent, 'binary');
      
      // Play audio based on platform
      await this.playAudio(tempFile);
      
      // Schedule cleanup after playback (don't await)
      // Increased timeout to 15 seconds to give VLC time to load and play
      setTimeout(async () => {
        try {
          await fs.unlink(tempFile);
        } catch (error) {
          // Ignore cleanup errors
        }
      }, 15000);
      
      return {
        success: true,
        charactersUsed: text.length,
        provider: 'google',
        voice: request.voice.name || 'default'
      };
    } catch (error) {
      console.error('Google TTS synthesis failed:', error.message);
      throw error;
    }
  }
  
  async playAudio(filePath) {
    const platform = process.platform;
    
    try {
      if (platform === 'win32') {
        // Windows: Try multiple methods for better compatibility
        try {
          // Method 1: Use simple start command which works reliably
          await execAsync(`start "" "${filePath}"`, { shell: 'cmd.exe' });
          
          // Give VLC time to start playing before cleanup
          // VLC needs more time than other players to load
          await new Promise(resolve => setTimeout(resolve, 3000));
        } catch (startError) {
          // Fallback: Try PowerShell
          try {
            await execAsync(`powershell -Command "Start-Process '${filePath}' -WindowStyle Hidden"`);
          } catch (psError) {
            console.error('All Windows playback methods failed');
            throw new Error(`Audio playback failed: ${startError.message}`);
          }
        }
      } else if (platform === 'darwin') {
        // macOS: Use afplay
        await execAsync(`afplay "${filePath}"`);
      } else {
        // Linux: Try common audio players
        try {
          await execAsync(`aplay "${filePath}"`);
        } catch {
          try {
            await execAsync(`play "${filePath}"`);
          } catch {
            await execAsync(`ffplay -nodisp -autoexit "${filePath}"`);
          }
        }
      }
    } catch (error) {
      console.error('Failed to play audio:', error.message);
      throw new Error(`Audio playback failed: ${error.message}`);
    }
  }
  
  async getVoices() {
    try {
      const [result] = await this.client.listVoices({ languageCode: 'en-US' });
      return result.voices.map(voice => ({
        name: voice.name,
        languageCode: voice.languageCodes[0],
        ssmlGender: voice.ssmlGender,
        naturalSampleRateHertz: voice.naturalSampleRateHertz
      }));
    } catch (error) {
      console.error('Failed to get voices:', error.message);
      return [];
    }
  }
}

module.exports = GoogleTTSProvider;
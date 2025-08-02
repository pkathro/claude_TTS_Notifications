const GoogleTTSProvider = require('./providers/google-tts-provider');
const WindowsTTSProvider = require('./providers/windows-tts-provider');
const CharacterTracker = require('./character-tracker');
const CacheManager = require('./cache-manager');
const path = require('path');
const fs = require('fs').promises;

/**
 * TTS Manager
 * Manages multiple TTS providers and character usage tracking
 */
class TTSManager {
  constructor(config) {
    this.config = config;
    const userHome = process.env.HOME || process.env.USERPROFILE;
    this.tracker = new CharacterTracker(
      path.join(userHome, '.claude', 'usage-data.json')
    );
    this.cacheManager = new CacheManager(config.cache || {});
    this.providers = this.initializeProviders();
  }
  
  /**
   * Initialize configured providers
   * @returns {Array<TTSProvider>}
   */
  initializeProviders() {
    const providers = [];
    
    // Initialize Google TTS if enabled
    if (this.config.providers?.google?.enabled) {
      try {
        providers.push(new GoogleTTSProvider(this.config.providers.google));
      } catch (error) {
        console.error('Failed to initialize Google TTS:', error.message);
      }
    }
    
    // Initialize Windows TTS if enabled
    if (this.config.providers?.windows?.enabled) {
      try {
        providers.push(new WindowsTTSProvider(this.config.providers.windows));
      } catch (error) {
        console.error('Failed to initialize Windows TTS:', error.message);
      }
    }
    
    return providers;
  }
  
  /**
   * Speak text using available providers with caching support
   * @param {string} text - Text to speak
   * @param {string} context - Context for the speech (e.g., 'stop', 'error')
   * @returns {Promise<Object>}
   */
  async speak(text, context = 'general') {
    if (!this.config.enabled) {
      return { success: false, reason: 'TTS disabled' };
    }
    
    if (!text || text.trim().length === 0) {
      return { success: false, reason: 'No text provided' };
    }
    
    // Get current usage for voice selection
    const usage = await this.tracker.getUsage();
    
    // Prepare options for Google TTS based on usage
    let googleOptions = {};
    if (this.config.providers?.google?.enabled) {
      const isHD = usage.totalCharacters < (this.config.providers.google.hdCharacterLimit || 999999);
      
      if (isHD && this.config.providers.google.hdVoice) {
        // Use HD voice
        const hdVoiceName = this.config.providers.google.hdVoice;
        googleOptions.voice = {
          languageCode: 'en-US',
          name: hdVoiceName
        };
      } else if (this.config.providers.google.standardVoice) {
        // Use standard voice
        const standardVoiceName = this.config.providers.google.standardVoice;
        googleOptions.voice = {
          languageCode: 'en-US',
          name: standardVoiceName
        };
      }
      
      // Add speaking rate and other audio config
      if (this.config.providers.google.speakingRate) {
        googleOptions.speakingRate = this.config.providers.google.speakingRate;
      }
      if (this.config.providers.google.pitch !== undefined) {
        googleOptions.pitch = this.config.providers.google.pitch;
      }
    }
    
    // Try providers in order
    const errors = [];
    
    for (const provider of this.providers) {
      try {
        // Check if provider is available
        const isAvailable = await provider.isAvailable();
        if (!isAvailable) {
          errors.push({
            provider: provider.name,
            error: 'Provider not available'
          });
          continue;
        }
        
        // Use provider-specific options
        const options = provider.name === 'google' ? googleOptions : {};
        
        let result;
        
        // For Google TTS, try cache first if caching is enabled
        if (provider.name === 'google' && this.config.cache?.enabled !== false) {
          result = await this.synthesizeWithCache(text, options, provider);
        } else {
          // Direct synthesis for Windows TTS or when caching is disabled
          result = await provider.synthesize(text, options);
          
          // Track usage on success (only for actual API calls)
          if (result.success) {
            await this.tracker.addUsage(result.charactersUsed, provider.name);
          }
        }
        
        if (result.success) {
          return {
            ...result,
            context,
            timestamp: new Date().toISOString()
          };
        }
      } catch (error) {
        errors.push({
          provider: provider.name,
          error: error.message
        });
        console.error(`Provider ${provider.name} failed:`, error.message);
        continue;
      }
    }
    
    // All providers failed
    return {
      success: false,
      reason: 'All TTS providers failed',
      errors,
      context,
      timestamp: new Date().toISOString()
    };
  }
  
  /**
   * Get current configuration and status
   * @returns {Promise<Object>}
   */
  async getStatus() {
    const stats = await this.tracker.getStats();
    const cacheStats = await this.cacheManager.getStats();
    const availableProviders = [];
    
    for (const provider of this.providers) {
      try {
        const isAvailable = await provider.isAvailable();
        availableProviders.push({
          name: provider.name,
          available: isAvailable
        });
      } catch {
        availableProviders.push({
          name: provider.name,
          available: false
        });
      }
    }
    
    return {
      enabled: this.config.enabled,
      providers: availableProviders,
      usage: stats,
      cache: cacheStats,
      config: {
        google: {
          hdVoice: this.config.providers?.google?.hdVoice,
          standardVoice: this.config.providers?.google?.standardVoice,
          hdCharacterLimit: this.config.providers?.google?.hdCharacterLimit
        },
        cache: {
          enabled: this.config.cache?.enabled !== false,
          expirationDays: this.config.cache?.expirationDays || 7
        }
      }
    };
  }
  
  /**
   * Synthesize text with caching support (Google TTS only)
   * @param {string} text - Text to synthesize
   * @param {Object} options - Voice and audio options
   * @param {Object} provider - TTS provider instance
   * @returns {Promise<Object>}
   */
  async synthesizeWithCache(text, options, provider) {
    try {
      // Check cache first
      const cacheEntry = await this.cacheManager.lookup(text, options);
      
      if (cacheEntry) {
        // Cache hit - play cached audio
        await this.playAudioFile(cacheEntry.audioPath);
        
        return {
          success: true,
          charactersUsed: cacheEntry.charactersUsed,
          provider: 'google (cached)',
          voice: cacheEntry.voice,
          fromCache: true
        };
      }
      
      // Cache miss - call Google TTS API
      const result = await this.synthesizeAndCache(text, options, provider);
      
      // Track usage on success (only for actual API calls)
      if (result.success && !result.fromCache) {
        await this.tracker.addUsage(result.charactersUsed, provider.name);
      }
      
      return result;
      
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Synthesize text via API and cache the result
   * @param {string} text - Text to synthesize
   * @param {Object} options - Voice and audio options
   * @param {Object} provider - TTS provider instance
   * @returns {Promise<Object>}
   */
  async synthesizeAndCache(text, options, provider) {
    // Get the raw audio content from Google TTS without playing it
    const audioContent = await this.getRawAudioFromGoogle(text, options);
    
    // Store in cache
    const audioPath = await this.cacheManager.store(text, options, audioContent, {
      charactersUsed: text.length
    });
    
    // Play the cached audio
    await this.playAudioFile(audioPath);
    
    return {
      success: true,
      charactersUsed: text.length,
      provider: 'google',
      voice: options.voice?.name || 'default',
      fromCache: false
    };
  }
  
  /**
   * Get raw audio content from Google TTS API
   * @param {string} text - Text to synthesize
   * @param {Object} options - Voice and audio options
   * @returns {Promise<Buffer>} Audio content buffer
   */
  async getRawAudioFromGoogle(text, options) {
    // Find Google TTS provider
    const googleProvider = this.providers.find(p => p.name === 'google');
    if (!googleProvider) {
      throw new Error('Google TTS provider not available');
    }
    
    // Create the TTS request
    const request = {
      input: { text },
      voice: options.voice || {
        languageCode: 'en-US',
        name: 'en-US-Standard-J'
      },
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: options.speakingRate || 1.2,
        pitch: options.pitch || 0.0,
        volumeGainDb: options.volumeGainDb || 0.0
      }
    };
    
    // Perform the text-to-speech request
    const [response] = await googleProvider.client.synthesizeSpeech(request);
    return response.audioContent;
  }
  
  /**
   * Play audio file using platform-specific methods
   * @param {string} filePath - Path to audio file
   */
  async playAudioFile(filePath) {
    const { exec } = require('child_process');
    const { promisify } = require('util');
    const execAsync = promisify(exec);
    const platform = process.platform;
    
    try {
      if (platform === 'win32') {
        // Windows: Use start command
        await execAsync(`start "" "${filePath}"`, { shell: 'cmd.exe' });
        // Give time for audio to start playing
        await new Promise(resolve => setTimeout(resolve, 1000));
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
      throw new Error(`Audio playback failed: ${error.message}`);
    }
  }
  
  /**
   * Get cache manager instance
   * @returns {CacheManager}
   */
  getCacheManager() {
    return this.cacheManager;
  }
  
  /**
   * Test TTS with a sample message
   * @param {string} text - Text to speak (optional)
   * @returns {Promise<Object>}
   */
  async test(text = null) {
    const testText = text || 'This is a test of the text to speech system.';
    return await this.speak(testText, 'test');
  }
}

module.exports = TTSManager;
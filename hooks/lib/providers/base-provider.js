/**
 * Base TTS Provider Interface
 * All TTS providers must extend this class
 */
class TTSProvider {
  constructor(config) {
    this.config = config;
    this.name = 'base';
  }
  
  /**
   * Check if the provider is available and configured
   * @returns {Promise<boolean>}
   */
  async isAvailable() {
    throw new Error('Must implement isAvailable()');
  }
  
  /**
   * Synthesize text to speech
   * @param {string} text - Text to synthesize
   * @param {Object} options - Provider-specific options
   * @returns {Promise<{success: boolean, charactersUsed: number, provider: string}>}
   */
  async synthesize(text, options = {}) {
    throw new Error('Must implement synthesize()');
  }
  
  /**
   * Get available voices for this provider
   * @returns {Promise<Array>}
   */
  async getVoices() {
    throw new Error('Must implement getVoices()');
  }
}

module.exports = TTSProvider;
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

/**
 * TTS Cache Manager
 * Manages JSON-based caching of TTS audio files to reduce API calls
 */
class CacheManager {
  constructor(config = {}) {
    this.config = config;
    this.lockMap = new Map();
    
    // Resolve cross-platform cache directory
    this.cacheDir = this.getCacheDirectory();
    this.audioDir = path.join(this.cacheDir, 'audio');
    this.cacheFile = path.join(this.cacheDir, 'cache.json');
  }
  
  /**
   * Get cross-platform cache directory
   * @returns {string} Cache directory path
   */
  getCacheDirectory() {
    const platform = process.platform;
    let baseDir;
    
    if (platform === 'win32') {
      // Windows: Use LOCALAPPDATA for cache data
      baseDir = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE, 'AppData', 'Local');
    } else if (platform === 'darwin') {
      // macOS: Use standard cache location
      baseDir = path.join(process.env.HOME, 'Library', 'Caches');
    } else {
      // Linux/Unix: Use XDG cache directory
      baseDir = process.env.XDG_CACHE_HOME || path.join(process.env.HOME, '.cache');
    }
    
    return path.join(baseDir, 'Claude', 'tts-cache');
  }
  
  /**
   * Generate cache key from text and voice settings
   * @param {string} text - Text to synthesize
   * @param {Object} options - Voice and audio options
   * @returns {string} 12-character cache key
   */
  generateCacheKey(text, options = {}) {
    const keyData = JSON.stringify({
      text: text.trim(),
      voice: options.voice?.name || 'default',
      languageCode: options.voice?.languageCode || 'en-US',
      speakingRate: options.speakingRate || 1.0,
      pitch: options.pitch || 0.0,
      volumeGainDb: options.volumeGainDb || 0.0
    });
    
    const hash = crypto.createHash('sha256').update(keyData).digest('hex');
    return hash.substring(0, 12); // First 12 characters
  }
  
  /**
   * Ensure cache directories exist
   */
  async ensureDirectories() {
    try {
      await fs.mkdir(this.cacheDir, { recursive: true });
      await fs.mkdir(this.audioDir, { recursive: true });
    } catch (error) {
      // Ignore if directories already exist
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }
  
  /**
   * Load cache data from JSON file
   * @returns {Promise<Object>}
   */
  async loadCache() {
    try {
      const data = await fs.readFile(this.cacheFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      // Return default structure if file doesn't exist
      return {
        version: '1.0',
        settings: {
          maxEntries: 1000,
          maxSizeMB: 100,
          defaultExpirationDays: 7
        },
        entries: {},
        stats: {
          totalEntries: 0,
          totalSizeMB: 0,
          cacheHits: 0,
          cacheMisses: 0,
          hitRate: 0
        }
      };
    }
  }
  
  /**
   * Save cache data to JSON file with atomic write
   * @param {Object} cacheData - Cache data to save
   */
  async saveCache(cacheData) {
    const lockKey = this.cacheFile;
    
    // Simple in-process locking (same pattern as CharacterTracker)
    while (this.lockMap.get(lockKey)) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    
    this.lockMap.set(lockKey, true);
    
    try {
      await this.ensureDirectories();
      
      // Write to temp file first, then rename (atomic on most filesystems)
      const tempPath = `${this.cacheFile}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(cacheData, null, 2));
      await fs.rename(tempPath, this.cacheFile);
    } finally {
      this.lockMap.delete(lockKey);
    }
  }
  
  /**
   * Lookup cached audio file
   * @param {string} text - Text to synthesize
   * @param {Object} options - Voice and audio options
   * @returns {Promise<Object|null>} Cache entry or null if not found
   */
  async lookup(text, options = {}) {
    const cacheKey = this.generateCacheKey(text, options);
    const cacheData = await this.loadCache();
    const entry = cacheData.entries[cacheKey];
    
    if (!entry) {
      return null;
    }
    
    // Check if entry has expired
    const now = new Date();
    const expiresAt = new Date(entry.expiresAt);
    if (now > expiresAt) {
      // Entry expired, remove it
      await this.removeEntry(cacheKey);
      return null;
    }
    
    // Check if audio file still exists
    const audioPath = path.join(this.audioDir, entry.filePath);
    try {
      await fs.access(audioPath);
    } catch (error) {
      // Audio file missing, remove entry
      await this.removeEntry(cacheKey);
      return null;
    }
    
    // Update last accessed time and hit counter
    entry.lastAccessed = now.toISOString();
    cacheData.stats.cacheHits++;
    cacheData.stats.hitRate = (cacheData.stats.cacheHits / (cacheData.stats.cacheHits + cacheData.stats.cacheMisses)) * 100;
    
    await this.saveCache(cacheData);
    
    return {
      ...entry,
      audioPath: audioPath
    };
  }
  
  /**
   * Store audio file and cache entry
   * @param {string} text - Original text
   * @param {Object} options - Voice and audio options
   * @param {Buffer} audioContent - MP3 audio data
   * @param {Object} metadata - Additional metadata
   * @returns {Promise<string>} Path to saved audio file
   */
  async store(text, options = {}, audioContent, metadata = {}) {
    const cacheKey = this.generateCacheKey(text, options);
    const fileName = `${cacheKey}.mp3`;
    const audioPath = path.join(this.audioDir, fileName);
    
    await this.ensureDirectories();
    
    // Save audio file
    await fs.writeFile(audioPath, audioContent);
    
    // Get file size
    const stats = await fs.stat(audioPath);
    const fileSizeMB = stats.size / (1024 * 1024);
    
    // Create cache entry
    const now = new Date();
    const expirationDays = this.config.cacheExpirationDays || 7;
    const expiresAt = new Date(now.getTime() + (expirationDays * 24 * 60 * 60 * 1000));
    
    const entry = {
      text: text,
      voice: options.voice?.name || 'default',
      languageCode: options.voice?.languageCode || 'en-US',
      speakingRate: options.speakingRate || 1.0,
      pitch: options.pitch || 0.0,
      volumeGainDb: options.volumeGainDb || 0.0,
      filePath: fileName,
      createdAt: now.toISOString(),
      lastAccessed: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      fileSize: stats.size,
      charactersUsed: metadata.charactersUsed || text.length
    };
    
    // Update cache data
    const cacheData = await this.loadCache();
    cacheData.entries[cacheKey] = entry;
    cacheData.stats.totalEntries = Object.keys(cacheData.entries).length;
    cacheData.stats.totalSizeMB = Object.values(cacheData.entries)
      .reduce((total, entry) => total + (entry.fileSize / (1024 * 1024)), 0);
    cacheData.stats.cacheMisses++;
    cacheData.stats.hitRate = (cacheData.stats.cacheHits / (cacheData.stats.cacheHits + cacheData.stats.cacheMisses)) * 100;
    
    await this.saveCache(cacheData);
    
    return audioPath;
  }
  
  /**
   * Remove a specific cache entry
   * @param {string} cacheKey - Cache key to remove
   */
  async removeEntry(cacheKey) {
    const cacheData = await this.loadCache();
    const entry = cacheData.entries[cacheKey];
    
    if (entry) {
      // Remove audio file
      const audioPath = path.join(this.audioDir, entry.filePath);
      try {
        await fs.unlink(audioPath);
      } catch (error) {
        // Ignore if file doesn't exist
      }
      
      // Remove from cache data
      delete cacheData.entries[cacheKey];
      cacheData.stats.totalEntries = Object.keys(cacheData.entries).length;
      cacheData.stats.totalSizeMB = Object.values(cacheData.entries)
        .reduce((total, entry) => total + (entry.fileSize / (1024 * 1024)), 0);
      
      await this.saveCache(cacheData);
    }
  }
  
  /**
   * Clean up expired cache entries
   * @returns {Promise<Object>} Cleanup statistics
   */
  async cleanup() {
    const cacheData = await this.loadCache();
    const now = new Date();
    let removedCount = 0;
    let freedSizeMB = 0;
    
    const expiredKeys = [];
    
    for (const [cacheKey, entry] of Object.entries(cacheData.entries)) {
      const expiresAt = new Date(entry.expiresAt);
      if (now > expiresAt) {
        expiredKeys.push(cacheKey);
        freedSizeMB += entry.fileSize / (1024 * 1024);
        removedCount++;
      }
    }
    
    // Remove expired entries
    for (const cacheKey of expiredKeys) {
      await this.removeEntry(cacheKey);
    }
    
    return {
      removedCount,
      freedSizeMB: Math.round(freedSizeMB * 1000) / 1000
    };
  }
  
  /**
   * Clear entire cache
   * @returns {Promise<Object>} Clear statistics
   */
  async clear() {
    const cacheData = await this.loadCache();
    const removedCount = Object.keys(cacheData.entries).length;
    const freedSizeMB = cacheData.stats.totalSizeMB;
    
    // Remove all audio files
    try {
      const files = await fs.readdir(this.audioDir);
      for (const file of files) {
        if (file.endsWith('.mp3')) {
          await fs.unlink(path.join(this.audioDir, file));
        }
      }
    } catch (error) {
      // Ignore if directory doesn't exist
    }
    
    // Reset cache data
    const newCacheData = {
      version: '1.0',
      settings: cacheData.settings,
      entries: {},
      stats: {
        totalEntries: 0,
        totalSizeMB: 0,
        cacheHits: 0,
        cacheMisses: 0,
        hitRate: 0
      }
    };
    
    await this.saveCache(newCacheData);
    
    return {
      removedCount,
      freedSizeMB: Math.round(freedSizeMB * 1000) / 1000
    };
  }
  
  /**
   * Get cache statistics
   * @returns {Promise<Object>} Cache statistics
   */
  async getStats() {
    const cacheData = await this.loadCache();
    
    // Calculate additional stats
    const entries = Object.values(cacheData.entries);
    const now = new Date();
    
    let expiredCount = 0;
    let oldestEntry = null;
    let newestEntry = null;
    
    for (const entry of entries) {
      const expiresAt = new Date(entry.expiresAt);
      if (now > expiresAt) {
        expiredCount++;
      }
      
      const createdAt = new Date(entry.createdAt);
      if (!oldestEntry || createdAt < new Date(oldestEntry.createdAt)) {
        oldestEntry = entry;
      }
      if (!newestEntry || createdAt > new Date(newestEntry.createdAt)) {
        newestEntry = entry;
      }
    }
    
    return {
      ...cacheData.stats,
      expiredCount,
      oldestEntry: oldestEntry?.createdAt || null,
      newestEntry: newestEntry?.createdAt || null,
      cacheDirectory: this.cacheDir,
      settings: cacheData.settings
    };
  }
}

module.exports = CacheManager;
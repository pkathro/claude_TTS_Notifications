const fs = require('fs').promises;
const path = require('path');

/**
 * Character Usage Tracker
 * Tracks TTS character usage to manage free tier limits
 */
class CharacterTracker {
  constructor(filePath) {
    this.filePath = filePath;
    this.lockMap = new Map();
  }
  
  /**
   * Get current usage data
   * @returns {Promise<Object>}
   */
  async getUsage() {
    try {
      const data = await fs.readFile(this.filePath, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      // Return default structure if file doesn't exist
      return {
        totalCharacters: 0,
        providers: {
          google: 0,
          windows: 0
        },
        dailyUsage: {},
        lastUpdated: null,
        createdAt: new Date().toISOString()
      };
    }
  }
  
  /**
   * Add character usage
   * @param {number} characters - Number of characters used
   * @param {string} provider - Provider name
   * @returns {Promise<Object>} Updated usage data
   */
  async addUsage(characters, provider = 'unknown') {
    // Simple in-process locking to prevent concurrent writes
    const lockKey = this.filePath;
    
    while (this.lockMap.get(lockKey)) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    
    this.lockMap.set(lockKey, true);
    
    try {
      const data = await this.getUsage();
      const today = new Date().toISOString().split('T')[0];
      
      // Update totals
      data.totalCharacters = (data.totalCharacters || 0) + characters;
      
      // Update provider-specific usage
      if (!data.providers) data.providers = {};
      data.providers[provider] = (data.providers[provider] || 0) + characters;
      
      // Update daily usage
      if (!data.dailyUsage) data.dailyUsage = {};
      data.dailyUsage[today] = (data.dailyUsage[today] || 0) + characters;
      
      // Update metadata
      data.lastUpdated = new Date().toISOString();
      
      // Write to temp file first, then rename (atomic on most filesystems)
      const tempPath = `${this.filePath}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(data, null, 2));
      await fs.rename(tempPath, this.filePath);
      
      return data;
    } finally {
      this.lockMap.delete(lockKey);
    }
  }
  
  /**
   * Reset usage data
   * @param {boolean} preserveHistory - Whether to preserve historical data
   * @returns {Promise<Object>}
   */
  async reset(preserveHistory = false) {
    const lockKey = this.filePath;
    
    while (this.lockMap.get(lockKey)) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    
    this.lockMap.set(lockKey, true);
    
    try {
      let newData;
      
      if (preserveHistory) {
        const currentData = await this.getUsage();
        newData = {
          totalCharacters: 0,
          providers: {
            google: 0,
            windows: 0
          },
          dailyUsage: {},
          lastUpdated: new Date().toISOString(),
          createdAt: currentData.createdAt || new Date().toISOString(),
          previousReset: {
            date: new Date().toISOString(),
            totalCharacters: currentData.totalCharacters,
            providers: currentData.providers
          }
        };
      } else {
        newData = {
          totalCharacters: 0,
          providers: {
            google: 0,
            windows: 0
          },
          dailyUsage: {},
          lastUpdated: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          resetAt: new Date().toISOString()
        };
      }
      
      await fs.writeFile(this.filePath, JSON.stringify(newData, null, 2));
      return newData;
    } finally {
      this.lockMap.delete(lockKey);
    }
  }
  
  /**
   * Get usage statistics
   * @returns {Promise<Object>}
   */
  async getStats() {
    const data = await this.getUsage();
    const today = new Date().toISOString().split('T')[0];
    
    // Calculate days since creation
    const createdAt = new Date(data.createdAt || new Date());
    const daysSinceCreation = Math.floor((new Date() - createdAt) / (1000 * 60 * 60 * 24));
    
    // Calculate average daily usage
    const avgDailyUsage = daysSinceCreation > 0 
      ? Math.floor(data.totalCharacters / daysSinceCreation)
      : data.totalCharacters;
    
    return {
      total: data.totalCharacters,
      today: data.dailyUsage[today] || 0,
      providers: data.providers,
      avgDaily: avgDailyUsage,
      daysSinceCreation,
      googleHDRemaining: Math.max(0, 999999 - data.totalCharacters),
      googleStandardRemaining: Math.max(0, 4000000 - data.totalCharacters),
      currentVoiceTier: data.totalCharacters < 999999 ? 'HD' : 'Standard'
    };
  }
}

module.exports = CharacterTracker;
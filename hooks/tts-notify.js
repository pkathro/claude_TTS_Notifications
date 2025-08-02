#!/usr/bin/env node

// Load environment variables from .env file in current project
// Try to load from current working directory first, then parent directories
try {
  require('dotenv').config({ path: require('path').join(process.cwd(), '.env') });
} catch (e) {
  // If no .env in current project, that's OK - Google credentials might be set globally
}

const fs = require('fs').promises;
const path = require('path');
const TTSManager = require('./lib/tts-manager');
const CharacterTracker = require('./lib/character-tracker');

// Configuration file paths - now in user home directory
const userHome = process.env.HOME || process.env.USERPROFILE;
const CONFIG_PATH = path.join(userHome, '.claude', 'tts-config.json');
const DEFAULT_CONFIG_PATH = path.join(__dirname, 'config', 'default-config.json');

/**
 * Load configuration from file or create default
 */
async function loadConfig() {
  try {
    const configData = await fs.readFile(CONFIG_PATH, 'utf8');
    return JSON.parse(configData);
  } catch (error) {
    // Create default configuration
    const defaultConfig = {
      enabled: true,
      providers: {
        google: {
          enabled: true,
          hdVoice: "en-US-Chirp3-HD-Charon",
          standardVoice: "en-US-Standard-J",
          hdCharacterLimit: 999999,
          speakingRate: 1.2,
          pitch: 0.0
        },
        windows: {
          enabled: true,
          rate: 0,
          volume: 100,
          voice: "" // Empty string uses system default
        }
      },
      cache: {
        enabled: true,
        expirationDays: 7,
        maxEntries: 1000,
        maxSizeMB: 100
      },
      messages: {
        stop: "Task completed",
        waiting: "Waiting for input",
        error: "An error occurred",
        test: "Testing text to speech"
      }
    };
    
    // Save default config
    try {
      await fs.writeFile(CONFIG_PATH, JSON.stringify(defaultConfig, null, 2));
      await fs.writeFile(DEFAULT_CONFIG_PATH, JSON.stringify(defaultConfig, null, 2));
    } catch (writeError) {
      console.error('Failed to save default config:', writeError.message);
    }
    
    return defaultConfig;
  }
}

/**
 * Handle slash command operations
 */
async function handleCommand(command, args = []) {
  const config = await loadConfig();
  const tracker = new CharacterTracker(path.join(userHome, '.claude', 'usage-data.json'));
  
  switch (command) {
    case 'on':
      config.enabled = true;
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      console.log('✅ TTS notifications enabled');
      break;
      
    case 'off':
      config.enabled = false;
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      console.log('🔇 TTS notifications disabled');
      break;
      
    case 'status':
      const ttsManager = new TTSManager(config);
      const status = await ttsManager.getStatus();
      
      console.log('\n📊 TTS Status');
      console.log('─'.repeat(40));
      console.log(`Status: ${status.enabled ? '✅ Enabled' : '🔇 Disabled'}`);
      console.log(`\n📦 Providers:`);
      status.providers.forEach(p => {
        console.log(`  - ${p.name}: ${p.available ? '✅ Available' : '❌ Not available'}`);
      });
      
      console.log(`\n📈 Usage Statistics:`);
      console.log(`  Total characters: ${status.usage.total.toLocaleString()}`);
      console.log(`  Today: ${status.usage.today.toLocaleString()}`);
      console.log(`  Current voice tier: ${status.usage.currentVoiceTier}`);
      console.log(`  HD characters remaining: ${status.usage.googleHDRemaining.toLocaleString()}`);
      
      if (status.usage.providers) {
        console.log(`\n  By provider:`);
        Object.entries(status.usage.providers).forEach(([provider, count]) => {
          console.log(`    - ${provider}: ${count.toLocaleString()}`);
        });
      }
      break;
      
    case 'provider':
      if (args.length === 0) {
        console.log('❌ Please specify a provider: google or windows');
        break;
      }
      
      const provider = args[0].toLowerCase();
      if (provider === 'google') {
        config.providers.google.enabled = true;
        config.providers.windows.enabled = false;
      } else if (provider === 'windows') {
        config.providers.google.enabled = false;
        config.providers.windows.enabled = true;
      } else {
        console.log('❌ Invalid provider. Use: google or windows');
        break;
      }
      
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      console.log(`✅ Switched to ${provider} TTS provider`);
      break;
      
    case 'voice':
      if (args.length === 0) {
        console.log('❌ Please specify a voice name');
        break;
      }
      
      const voice = args.join(' ');
      
      // Determine which provider to update based on voice name
      if (voice.includes('Chirp') || voice.includes('Standard')) {
        // Google voice
        if (voice.includes('HD')) {
          config.providers.google.hdVoice = voice;
        } else {
          config.providers.google.standardVoice = voice;
        }
        console.log(`✅ Updated Google voice to: ${voice}`);
      } else {
        // Windows voice
        config.providers.windows.voice = voice;
        console.log(`✅ Updated Windows voice to: ${voice}`);
      }
      
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      break;
      
    case 'test':
      const testText = args.length > 0 ? args.join(' ') : null;
      const testManager = new TTSManager(config);
      console.log('🔊 Testing TTS...');
      
      const result = await testManager.test(testText);
      
      if (result.success) {
        console.log(`✅ TTS test successful using ${result.provider}`);
      } else {
        console.log(`❌ TTS test failed: ${result.reason}`);
        if (result.errors) {
          result.errors.forEach(err => {
            console.log(`   - ${err.provider}: ${err.error}`);
          });
        }
      }
      break;
      
    case 'reset-usage':
      const resetResult = await tracker.reset(true);
      console.log('✅ Character usage counter reset');
      console.log(`Previous total: ${resetResult.previousReset?.totalCharacters || 0}`);
      break;
      
    case 'speed':
      if (args.length === 0) {
        console.log(`Current speaking rate: ${config.providers.google.speakingRate}`);
        console.log('Usage: /tts speed [faster|slower|<rate>]');
        console.log('  faster - Increase speed by 10%');
        console.log('  slower - Decrease speed by 10%');
        console.log('  <rate> - Set specific rate (0.5-2.0)');
        break;
      }
      
      const speedArg = args[0].toLowerCase();
      let newRate = config.providers.google.speakingRate || 1.0;
      
      if (speedArg === 'faster') {
        newRate = Math.min(2.0, newRate * 1.1);
        console.log(`🔊 Increasing speed by 10%`);
      } else if (speedArg === 'slower') {
        newRate = Math.max(0.5, newRate * 0.9);
        console.log(`🔊 Decreasing speed by 10%`);
      } else {
        const parsedRate = parseFloat(speedArg);
        if (!isNaN(parsedRate) && parsedRate >= 0.5 && parsedRate <= 2.0) {
          newRate = parsedRate;
          console.log(`🔊 Setting speed to ${newRate}`);
        } else {
          console.log('❌ Invalid speed. Use "faster", "slower", or a number between 0.5 and 2.0');
          break;
        }
      }
      
      config.providers.google.speakingRate = Math.round(newRate * 100) / 100;
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      console.log(`✅ Speaking rate set to ${config.providers.google.speakingRate}`);
      break;
      
    case 'prompt':
      if (args.length === 0) {
        console.log('\n📝 Current prompts:');
        console.log(`  stop: "${config.messages.stop}"`);
        console.log(`  waiting: "${config.messages.waiting}"`);
        console.log(`  error: "${config.messages.error}"`);
        console.log(`  test: "${config.messages.test}"`);
        console.log('\nUsage: /tts prompt <type> <message>');
        console.log('Types: stop, waiting, error, test');
        break;
      }
      
      const promptType = args[0].toLowerCase();
      const promptMessage = args.slice(1).join(' ');
      
      if (!promptMessage) {
        console.log('❌ Please provide a message for the prompt');
        break;
      }
      
      if (!['stop', 'waiting', 'error', 'test'].includes(promptType)) {
        console.log('❌ Invalid prompt type. Use: stop, waiting, error, or test');
        break;
      }
      
      config.messages[promptType] = promptMessage;
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      console.log(`✅ Updated ${promptType} prompt to: "${promptMessage}"`);
      break;
      
    case 'cache-duration':
      if (args.length === 0) {
        const currentDuration = config.cache?.expirationDays || 7;
        console.log(`Current cache duration: ${currentDuration} days`);
        console.log('Usage: /tts cache-duration <days>');
        console.log('  Set to 0 to disable caching');
        break;
      }
      
      const days = parseInt(args[0]);
      if (isNaN(days) || days < 0) {
        console.log('❌ Invalid duration. Please provide a number of days (0 to disable)');
        break;
      }
      
      if (!config.cache) config.cache = {};
      
      if (days === 0) {
        config.cache.enabled = false;
        console.log('🔇 TTS caching disabled');
      } else {
        config.cache.enabled = true;
        config.cache.expirationDays = days;
        console.log(`✅ Cache duration set to ${days} days`);
      }
      
      await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
      break;
      
    case 'cache-status':
      const statusManager = new TTSManager(config);
      const cacheStatus = await statusManager.getStatus();
      
      console.log('\n💾 TTS Cache Status');
      console.log('─'.repeat(40));
      console.log(`Status: ${cacheStatus.config.cache.enabled ? '✅ Enabled' : '🔇 Disabled'}`);
      console.log(`Duration: ${cacheStatus.config.cache.expirationDays} days`);
      console.log(`\n📊 Cache Statistics:`);
      console.log(`  Total entries: ${cacheStatus.cache.totalEntries.toLocaleString()}`);
      console.log(`  Cache size: ${cacheStatus.cache.totalSizeMB.toFixed(2)} MB`);
      console.log(`  Cache hits: ${cacheStatus.cache.cacheHits.toLocaleString()}`);
      console.log(`  Cache misses: ${cacheStatus.cache.cacheMisses.toLocaleString()}`);
      console.log(`  Hit rate: ${cacheStatus.cache.hitRate.toFixed(1)}%`);
      
      if (cacheStatus.cache.expiredCount > 0) {
        console.log(`  Expired entries: ${cacheStatus.cache.expiredCount}`);
      }
      
      console.log(`\n📁 Cache Directory:`);
      console.log(`  ${cacheStatus.cache.cacheDirectory}`);
      
      if (cacheStatus.cache.oldestEntry) {
        console.log(`\n⏱️  Oldest entry: ${new Date(cacheStatus.cache.oldestEntry).toLocaleDateString()}`);
      }
      if (cacheStatus.cache.newestEntry) {
        console.log(`  Newest entry: ${new Date(cacheStatus.cache.newestEntry).toLocaleDateString()}`);
      }
      break;
      
    case 'cache-clear':
      const clearManager = new TTSManager(config);
      const cacheManager = clearManager.getCacheManager();
      console.log('🗑️  Clearing TTS cache...');
      
      const clearResult = await cacheManager.clear();
      console.log(`✅ Cache cleared successfully`);
      console.log(`  Removed ${clearResult.removedCount} entries`);
      console.log(`  Freed ${clearResult.freedSizeMB.toFixed(2)} MB`);
      break;
      
    case 'cache-cleanup':
      const cleanupManager = new TTSManager(config);
      const cleanupCacheManager = cleanupManager.getCacheManager();
      console.log('🧹 Cleaning up expired cache entries...');
      
      const cleanupResult = await cleanupCacheManager.cleanup();
      if (cleanupResult.removedCount > 0) {
        console.log(`✅ Cleanup completed`);
        console.log(`  Removed ${cleanupResult.removedCount} expired entries`);
        console.log(`  Freed ${cleanupResult.freedSizeMB.toFixed(2)} MB`);
      } else {
        console.log('✅ No expired entries found');
      }
      break;
      
    default:
      console.log('❌ Unknown command. Available commands:');
      console.log('  /tts on|off|status|provider|voice|test|speed|reset-usage|prompt');
      console.log('  /tts cache-duration|cache-status|cache-clear|cache-cleanup');
  }
}

/**
 * Main function
 */
async function main() {
  const args = process.argv.slice(2);
  
  // Check if this is a slash command invocation
  if (args[0] === 'command' && args.length >= 2) {
    const command = args[1];
    const commandArgs = args.slice(2);
    await handleCommand(command, commandArgs);
    return;
  }
  
  // Regular hook invocation
  const eventType = args[0] || 'stop';
  const config = await loadConfig();
  
  // Exit if TTS is disabled
  if (!config.enabled) {
    process.exit(0);
  }
  
  // Initialize TTS manager
  const ttsManager = new TTSManager(config);
  
  // Get message for event type
  const message = config.messages[eventType] || config.messages.stop;
  
  try {
    const result = await ttsManager.speak(message, eventType);
    
    if (!result.success) {
      console.error(`TTS failed: ${result.reason}`);
      if (result.errors) {
        result.errors.forEach(err => {
          console.error(`  ${err.provider}: ${err.error}`);
        });
      }
    }
  } catch (error) {
    console.error('TTS error:', error.message);
  }
}

// Run main function
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;

// Debug log file (optional - can be removed in production)
// const DEBUG_LOG = path.join(process.env.USERPROFILE, '.claude', 'error-detector-debug.log');

async function logDebug(message) {
  // Debug logging disabled for production
  return;
  /*
  try {
    const timestamp = new Date().toISOString();
    await fs.appendFile(DEBUG_LOG, `${timestamp} - ${message}\n`);
  } catch (e) {
    // Ignore logging errors
  }
  */
}

async function main() {
  let inputData = '';
  
  try {
    // Read all stdin data
    for await (const chunk of process.stdin) {
      inputData += chunk;
    }
    
    // Parse the JSON input
    const hookData = JSON.parse(inputData);
    
    // Log for debugging (remove in production if desired)
    await logDebug(`PostToolUse: ${hookData.tool_name}, response: ${JSON.stringify(hookData.tool_response).substring(0, 200)}`);
    
    // Check if the tool failed - look for error indicators
    const response = hookData.tool_response || {};
    const hasError = response.success === false || 
                     response.error !== undefined ||
                     response.Error !== undefined ||
                     (typeof response === 'string' && response.includes('error'));
    
    if (hasError) {
      // Tool failed - trigger TTS error notification
      await logDebug(`Error detected in ${hookData.tool_name}, triggering TTS notification`);
      
      const ttsPath = path.join(__dirname, 'tts-notify.js');
      const ttsProcess = spawn('node', [ttsPath, 'error'], {
        stdio: 'inherit',
        detached: false
      });
      
      // Don't wait for TTS to complete - exit immediately
      ttsProcess.unref();
    }
    
    // Always exit successfully to not interrupt hook chain
    process.exit(0);
  } catch (error) {
    // Log error but don't fail the hook chain
    await logDebug(`Error in error detector: ${error.message}`);
    process.exit(0);
  }
}

// Set stdin to text mode and run
process.stdin.setEncoding('utf8');
main();
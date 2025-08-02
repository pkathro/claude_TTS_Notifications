const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const TTSProvider = require('./base-provider');

/**
 * Windows System.Speech.Synthesis TTS Provider
 * Uses PowerShell to access Windows SAPI voices
 */
class WindowsTTSProvider extends TTSProvider {
  constructor(config) {
    super(config);
    this.name = 'windows';
  }
  
  async isAvailable() {
    // Only available on Windows
    if (process.platform !== 'win32') {
      return false;
    }
    
    try {
      // Test if System.Speech is available
      await execAsync('powershell -NoProfile -Command "Add-Type -AssemblyName System.Speech; exit 0"');
      return true;
    } catch (error) {
      console.error('Windows TTS not available:', error.message);
      return false;
    }
  }
  
  async synthesize(text, options = {}) {
    try {
      // Escape text for PowerShell
      const escapedText = text.replace(/"/g, '`"').replace(/'/g, "''");
      
      const rate = options.rate || this.config.rate || 0; // -10 to +10
      const volume = options.volume || this.config.volume || 100; // 0 to 100
      const voice = options.voice || this.config.voice || ''; // Empty string uses default
      
      // Build PowerShell script using base64 encoding to avoid quote issues
      const scriptText = `
Add-Type -AssemblyName System.Speech
$synthesizer = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synthesizer.Rate = ${rate}
$synthesizer.Volume = ${volume}
${voice ? `$synthesizer.SelectVoice('${voice}')` : ''}
$synthesizer.Speak("${escapedText}")
$synthesizer.Dispose()
      `.trim();
      
      // Encode script to base64 to avoid quote issues
      const encodedScript = Buffer.from(scriptText, 'utf16le').toString('base64');
      
      // Execute PowerShell script
      await execAsync(`powershell -NoProfile -EncodedCommand ${encodedScript}`);
      
      return {
        success: true,
        charactersUsed: text.length,
        provider: 'windows',
        voice: voice || 'default'
      };
    } catch (error) {
      console.error('Windows TTS synthesis failed:', error.message);
      throw error;
    }
  }
  
  async getVoices() {
    try {
      const script = `
        Add-Type -AssemblyName System.Speech
        $speak = New-Object System.Speech.Synthesis.SpeechSynthesizer
        $voices = $speak.GetInstalledVoices()
        foreach ($voice in $voices) {
          $info = $voice.VoiceInfo
          Write-Host "$($info.Name)|$($info.Gender)|$($info.Age)|$($info.Culture)"
        }
        $speak.Dispose()
      `;
      
      const { stdout } = await execAsync(
        `powershell -NoProfile -Command "${script.replace(/\r?\n/g, '; ').replace(/"/g, '\\"')}"`
      );
      
      const voices = stdout.trim().split('\n').map(line => {
        const [name, gender, age, culture] = line.trim().split('|');
        return { name, gender, age, culture };
      }).filter(v => v.name); // Filter out empty lines
      
      return voices;
    } catch (error) {
      console.error('Failed to get Windows voices:', error.message);
      return [];
    }
  }
}

module.exports = WindowsTTSProvider;
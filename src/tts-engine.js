/**
 * Speech Synthesis (TTS) Engine for Any Reader
 * Features:
 * - Robust sentence-by-sentence queue to prevent Chrome/Safari speech synthesis timeouts
 * - Keep-alive heartbeat
 * - Interactive sentence seeking & live callbacks
 * - Voice and speed management
 */

export class TTSEngine {
  constructor(options = {}) {
    this.synth = window.speechSynthesis;
    this.voices = [];
    this.selectedVoice = null;
    this.rate = 1.0;
    this.pitch = 1.0;
    this.volume = 1.0;

    this.sentences = [];
    this.currentIndex = 0;
    this.state = 'idle'; // 'idle' | 'playing' | 'paused'
    this.keepAliveTimer = null;
    this.currentUtterance = null;

    // Callbacks
    this.onStateChange = options.onStateChange || (() => {});
    this.onSentenceChange = options.onSentenceChange || (() => {});
    this.onProgress = options.onProgress || (() => {});
    this.onEnd = options.onEnd || (() => {});
    this.onError = options.onError || (() => {});

    this.initVoices();
  }

  initVoices() {
    if (!this.synth) return;

    const load = () => {
      this.voices = this.synth.getVoices();
      if (!this.selectedVoice && this.voices.length > 0) {
        // Pick best default voice: English natural/enhanced if available
        const preferred = this.voices.find(v => 
          (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Siri') || v.name.includes('Premium') || v.name.includes('Enhanced')) &&
          v.lang.startsWith('en')
        ) || this.voices.find(v => v.lang.startsWith('en')) || this.voices[0];

        this.selectedVoice = preferred;
      }
    };

    load();
    if (this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = load;
    }
  }

  getVoices() {
    if (this.voices.length === 0 && this.synth) {
      this.voices = this.synth.getVoices();
    }
    return this.voices;
  }

  setVoice(voiceURI) {
    const voice = this.voices.find(v => v.voiceURI === voiceURI);
    if (voice) {
      this.selectedVoice = voice;
      // If currently playing, smoothly transition current sentence
      if (this.state === 'playing') {
        this.speakCurrentSentence();
      }
    }
  }

  setRate(rate) {
    this.rate = Math.max(0.5, Math.min(3.0, rate));
  }

  setPitch(pitch) {
    this.pitch = Math.max(0.5, Math.min(1.5, pitch));
  }

  loadSentences(sentences) {
    this.stop();
    this.sentences = sentences || [];
    this.currentIndex = 0;
    this.notifyProgress();
  }

  play() {
    if (this.sentences.length === 0) return;

    if (this.state === 'paused') {
      this.resume();
      return;
    }

    this.state = 'playing';
    this.onStateChange(this.state);
    this.startKeepAlive();
    this.speakCurrentSentence();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.stopKeepAlive();
    if (this.synth) {
      this.synth.cancel(); // Cancel active utterance to immediately halt
    }
    this.onStateChange(this.state);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.onStateChange(this.state);
    this.startKeepAlive();
    this.speakCurrentSentence();
  }

  stop() {
    this.state = 'idle';
    this.stopKeepAlive();
    if (this.synth) {
      this.synth.cancel();
    }
    this.currentUtterance = null;
    this.onStateChange(this.state);
  }

  jumpTo(index) {
    if (index < 0 || index >= this.sentences.length) return;
    this.currentIndex = index;
    this.notifyProgress();

    if (this.state === 'playing') {
      this.speakCurrentSentence();
    } else {
      this.onSentenceChange(this.currentIndex, this.sentences[this.currentIndex]);
    }
  }

  next() {
    if (this.currentIndex < this.sentences.length - 1) {
      this.jumpTo(this.currentIndex + 1);
    }
  }

  previous() {
    if (this.currentIndex > 0) {
      this.jumpTo(this.currentIndex - 1);
    }
  }

  speakCurrentSentence() {
    if (!this.synth) return;
    this.synth.cancel();

    if (this.currentIndex >= this.sentences.length) {
      this.state = 'idle';
      this.stopKeepAlive();
      this.onStateChange(this.state);
      this.onEnd();
      return;
    }

    const item = this.sentences[this.currentIndex];
    this.onSentenceChange(this.currentIndex, item);
    this.notifyProgress();

    const utterance = new SpeechSynthesisUtterance(item.text);
    if (this.selectedVoice) {
      utterance.voice = this.selectedVoice;
    }
    utterance.rate = this.rate;
    utterance.pitch = this.pitch;
    utterance.volume = this.volume;

    utterance.onend = () => {
      if (this.state === 'playing') {
        this.currentIndex++;
        this.speakCurrentSentence();
      }
    };

    utterance.onerror = (e) => {
      // Don't error out on intentional cancel/interrupted
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      console.warn('TTS utterance error:', e);
      if (this.state === 'playing') {
        // Skip ahead to avoid stall
        this.currentIndex++;
        this.speakCurrentSentence();
      }
    };

    this.currentUtterance = utterance;
    this.synth.speak(utterance);
  }

  notifyProgress() {
    const total = this.sentences.length;
    const current = Math.min(this.currentIndex + 1, total);
    const percent = total > 0 ? (current / total) * 100 : 0;
    this.onProgress(current, total, percent);
  }

  /**
   * Browser SpeechSynthesis keep-alive to counter the WebKit/Blink bug
   */
  startKeepAlive() {
    this.stopKeepAlive();
    this.keepAliveTimer = setInterval(() => {
      if (this.synth && this.state === 'playing' && this.synth.speaking) {
        this.synth.pause();
        this.synth.resume();
      }
    }, 10000);
  }

  stopKeepAlive() {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }
}

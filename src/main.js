/**
 * Any Reader - Main Application Controller
 */

import { DocumentParser } from './parsers.js';
import { TextNormalizer } from './normalizer.js';
import { TTSEngine } from './tts-engine.js';

class AnyReaderApp {
  constructor() {
    this.parser = new DocumentParser();
    this.normalizer = new TextNormalizer();
    this.tts = new TTSEngine({
      onStateChange: (state) => this.handleTTSStateChange(state),
      onSentenceChange: (index, item) => this.handleSentenceChange(index, item),
      onProgress: (current, total, percent) => this.handleProgress(current, total, percent),
      onEnd: () => this.handlePlaybackEnd(),
      onError: (err) => this.showToast('Speech error: ' + err.message)
    });

    this.rawText = '';
    this.sentences = [];
    this.currentThemeIndex = 0;
    this.themes = ['dark', 'sepia', 'light'];
    this.fontSize = 19;
    this.autoScroll = true;

    this.initElements();
    this.bindEvents();
    this.initVoices();
    this.initAudioSettings();
  }

  initElements() {
    // Dropzone & Inputs
    this.dropzone = document.getElementById('dropzone');
    this.fileInput = document.getElementById('fileInput');
    this.audioInput = document.getElementById('audioInput');
    this.cameraInput = document.getElementById('cameraInput');
    this.uploadFileBtn = document.getElementById('uploadFileBtn');
    this.audioBtn = document.getElementById('audioBtn');
    this.cameraBtn = document.getElementById('cameraBtn');
    this.screenshotBtn = document.getElementById('screenshotBtn');
    this.pasteClipboardBtn = document.getElementById('pasteClipboardBtn');
    this.textInput = document.getElementById('textInput');
    this.readPastedBtn = document.getElementById('readPastedBtn');

    // Sample buttons
    this.loadPdfSampleBtn = document.getElementById('loadPdfSampleBtn');
    this.loadArticleSampleBtn = document.getElementById('loadArticleSampleBtn');

    // Progress
    this.progressCard = document.getElementById('progressCard');
    this.progressStatusText = document.getElementById('progressStatusText');
    this.progressPercentText = document.getElementById('progressPercentText');
    this.progressBarFill = document.getElementById('progressBarFill');

    // Reader Canvas
    this.readerSection = document.getElementById('readerSection');
    this.readerContent = document.getElementById('readerContent');
    this.displayDocTitle = document.getElementById('displayDocTitle');
    this.wordCountBadge = document.getElementById('wordCountBadge');
    this.readingTimeBadge = document.getElementById('readingTimeBadge');
    this.cleanedStatusBadge = document.getElementById('cleanedStatusBadge');
    this.copyTextBtn = document.getElementById('copyTextBtn');
    this.downloadTextBtn = document.getElementById('downloadTextBtn');
    this.newDocBtn = document.getElementById('newDocBtn');
    this.decreaseFontBtn = document.getElementById('decreaseFontBtn');
    this.increaseFontBtn = document.getElementById('increaseFontBtn');

    // Player Bar
    this.audioPlayerBar = document.getElementById('audioPlayerBar');
    this.playPauseBtn = document.getElementById('playPauseBtn');
    this.playIcon = document.getElementById('playIcon');
    this.pauseIcon = document.getElementById('pauseIcon');
    this.prevBtn = document.getElementById('prevBtn');
    this.nextBtn = document.getElementById('nextBtn');
    this.stopBtn = document.getElementById('stopBtn');
    this.speedBadge = document.getElementById('speedBadge');
    this.scrubber = document.getElementById('scrubber');
    this.currentSentenceNum = document.getElementById('currentSentenceNum');
    this.totalSentenceNum = document.getElementById('totalSentenceNum');
    this.statusPlaybackState = document.getElementById('statusPlaybackState');

    // Nav & Theme
    this.themeBtn = document.getElementById('themeBtn');
    this.settingsBtn = document.getElementById('settingsBtn');
    this.brandReset = document.getElementById('brandReset');

    // Settings Modal
    this.settingsModal = document.getElementById('settingsModal');
    this.closeSettingsBtn = document.getElementById('closeSettingsBtn');
    this.saveSettingsBtn = document.getElementById('saveSettingsBtn');
    this.voiceSelect = document.getElementById('voiceSelect');
    this.speedRange = document.getElementById('speedRange');
    this.speedValueLabel = document.getElementById('speedValueLabel');
    this.smartCleanToggle = document.getElementById('smartCleanToggle');
    this.autoScrollToggle = document.getElementById('autoScrollToggle');
    this.sttProviderSelect = document.getElementById('sttProviderSelect');
    this.sttApiKeyInput = document.getElementById('sttApiKeyInput');
    this.sttSpeakersSelect = document.getElementById('sttSpeakersSelect');

    // Toast
    this.toast = document.getElementById('toast');
  }

  bindEvents() {
    // Theme toggle
    this.themeBtn.addEventListener('click', () => this.cycleTheme());

    // Settings Modal
    this.settingsBtn.addEventListener('click', () => this.openSettings());
    this.closeSettingsBtn.addEventListener('click', () => this.closeSettings());
    this.saveSettingsBtn.addEventListener('click', () => this.closeSettings());
    this.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.settingsModal) this.closeSettings();
    });

    this.voiceSelect.addEventListener('change', (e) => {
      this.tts.setVoice(e.target.value);
    });

    this.speedRange.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.setSpeed(val);
    });

    this.smartCleanToggle.addEventListener('change', (e) => {
      this.normalizer.options.fixLineBreaks = e.target.checked;
      this.normalizer.options.removePageNumbers = e.target.checked;
      this.normalizer.options.dehyphenate = e.target.checked;
      if (this.rawText) {
        this.processText(this.rawText, this.displayDocTitle.textContent);
      }
    });

    this.autoScrollToggle.addEventListener('change', (e) => {
      this.autoScroll = e.target.checked;
    });

    // Audio Transcription Settings
    const saveStt = () => {
      this.parser.audioTranscriber.saveSettings({
        provider: this.sttProviderSelect.value,
        apiKey: this.sttApiKeyInput.value,
        speakersExpected: this.sttSpeakersSelect.value
      });
    };
    this.sttProviderSelect.addEventListener('change', saveStt);
    this.sttApiKeyInput.addEventListener('input', saveStt);
    this.sttSpeakersSelect.addEventListener('change', saveStt);

    // File buttons
    this.uploadFileBtn.addEventListener('click', () => {
      this.fileInput.accept = '.pdf,.docx,.txt,.md,.rtf,image/*,audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm';
      this.fileInput.click();
    });
    this.audioBtn.addEventListener('click', () => this.audioInput.click());
    this.screenshotBtn.addEventListener('click', () => {
      this.fileInput.accept = 'image/*';
      this.fileInput.click();
    });
    this.cameraBtn.addEventListener('click', () => this.cameraInput.click());

    this.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        this.handleFileUpload(e.target.files[0]);
        this.fileInput.value = '';
      }
    });

    this.audioInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        this.handleFileUpload(e.target.files[0]);
        this.audioInput.value = '';
      }
    });

    this.cameraInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        this.handleFileUpload(e.target.files[0]);
        this.cameraInput.value = '';
      }
    });

    // Clipboard Paste Button
    this.pasteClipboardBtn.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          this.textInput.value = text;
          this.processText(text, 'Pasted Clipboard');
          this.showToast('Loaded text from clipboard');
          this.tts.play();
        } else {
          this.showToast('Clipboard is empty or does not contain text');
        }
      } catch (err) {
        this.showToast('Please paste manually or allow clipboard access');
        this.textInput.focus();
      }
    });

    // Read pasted text button
    this.readPastedBtn.addEventListener('click', () => {
      const val = this.textInput.value.trim();
      if (!val) {
        this.showToast('Please enter or paste some text first');
        return;
      }
      this.processText(val, 'Pasted Text');
      this.tts.play();
    });

    // Global Paste Listener (Ctrl+V anywhere on window)
    window.addEventListener('paste', async (e) => {
      // If user is actively typing in the textarea, let standard paste happen
      if (document.activeElement === this.textInput) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      // Check if image screenshot is in clipboard
      for (const item of items) {
        if (item.type.indexOf('image') !== -1) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            this.showToast('Detected screenshot in clipboard, analyzing OCR...');
            this.handleFileUpload(blob);
            return;
          }
        }
      }

      // Check plain text in clipboard
      const pastedText = e.clipboardData.getData('text');
      if (pastedText && pastedText.trim().length > 10) {
        e.preventDefault();
        this.textInput.value = pastedText;
        this.processText(pastedText, 'Pasted Text');
        this.showToast('Pasted text loaded! Starting playback...');
        this.tts.play();
      }
    });

    // Drag and Drop
    ['dragenter', 'dragover'].forEach(name => {
      window.addEventListener(name, (e) => {
        e.preventDefault();
        this.dropzone.classList.add('drag-active');
      });
    });

    ['dragleave', 'drop'].forEach(name => {
      window.addEventListener(name, (e) => {
        e.preventDefault();
        this.dropzone.classList.remove('drag-active');
      });
    });

    window.addEventListener('drop', (e) => {
      e.preventDefault();
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        this.handleFileUpload(e.dataTransfer.files[0]);
      }
    });

    // Sample buttons
    this.loadPdfSampleBtn.addEventListener('click', () => this.loadSamplePdf());
    this.loadArticleSampleBtn.addEventListener('click', () => this.loadSampleArticle());

    // Reader UI buttons
    this.copyTextBtn.addEventListener('click', () => this.copyCurrentText());
    this.downloadTextBtn.addEventListener('click', () => this.downloadCurrentText());
    this.newDocBtn.addEventListener('click', () => this.resetToDropzone());
    this.brandReset.addEventListener('click', (e) => {
      e.preventDefault();
      this.resetToDropzone();
    });

    this.decreaseFontBtn.addEventListener('click', () => {
      this.fontSize = Math.max(14, this.fontSize - 2);
      document.documentElement.style.setProperty('--reader-font-size', `${this.fontSize}px`);
    });

    this.increaseFontBtn.addEventListener('click', () => {
      this.fontSize = Math.min(32, this.fontSize + 2);
      document.documentElement.style.setProperty('--reader-font-size', `${this.fontSize}px`);
    });

    // Audio Player Controls
    this.playPauseBtn.addEventListener('click', () => {
      if (this.tts.state === 'playing') {
        this.tts.pause();
      } else {
        this.tts.play();
      }
    });

    this.prevBtn.addEventListener('click', () => this.tts.previous());
    this.nextBtn.addEventListener('click', () => this.tts.next());
    this.stopBtn.addEventListener('click', () => this.tts.stop());

    this.speedBadge.addEventListener('click', () => {
      // Cycle: 1.0 -> 1.25 -> 1.5 -> 1.75 -> 2.0 -> 0.75 -> 1.0
      const speeds = [1.0, 1.25, 1.5, 1.75, 2.0, 0.75];
      const current = parseFloat(this.speedBadge.textContent) || 1.0;
      let nextIdx = speeds.indexOf(current) + 1;
      if (nextIdx >= speeds.length || nextIdx === 0) nextIdx = 0;
      this.setSpeed(speeds[nextIdx]);
    });

    this.scrubber.addEventListener('input', (e) => {
      const idx = parseInt(e.target.value, 10);
      this.tts.jumpTo(idx);
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      // Don't intercept when typing in textarea
      if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        this.playPauseBtn.click();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        this.tts.previous();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        this.tts.next();
      }
    });
  }

  initVoices() {
    const updateVoiceList = () => {
      const voices = this.tts.getVoices();
      if (!voices || voices.length === 0) return;

      this.voiceSelect.innerHTML = '';
      
      // Separate into English and other languages
      const englishVoices = voices.filter(v => v.lang.startsWith('en'));
      const otherVoices = voices.filter(v => !v.lang.startsWith('en'));

      const addGroup = (label, list) => {
        if (list.length === 0) return;
        const optgroup = document.createElement('optgroup');
        optgroup.label = label;
        list.forEach(v => {
          const opt = document.createElement('option');
          opt.value = v.voiceURI;
          const isHighQuality = v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Siri') || v.name.includes('Premium');
          opt.textContent = `${v.name} (${v.lang}) ${isHighQuality ? '★' : ''}`;
          if (this.tts.selectedVoice && this.tts.selectedVoice.voiceURI === v.voiceURI) {
            opt.selected = true;
          }
          optgroup.appendChild(opt);
        });
        this.voiceSelect.appendChild(optgroup);
      };

      addGroup('Recommended Voices', englishVoices);
      addGroup('Other Languages', otherVoices);
    };

    updateVoiceList();
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = updateVoiceList;
    }
  }

  initAudioSettings() {
    const stt = this.parser.audioTranscriber.getSettings();
    this.sttProviderSelect.value = stt.provider;
    this.sttApiKeyInput.value = stt.apiKey;
    this.sttSpeakersSelect.value = stt.speakersExpected;
  }

  async handleFileUpload(file) {
    this.showProgress(true, `Reading "${file.name}"...`, 10);

    try {
      const result = await this.parser.parseFile(file, (status, percent) => {
        this.showProgress(true, status, percent);
      });

      this.showProgress(false);

      if (result.type === 'audio' && Array.isArray(result.utterances) && result.utterances.length > 0) {
        this.processTranscript(result.utterances, result.title, result.text, result.speakerCount || 1);
        this.showToast(`Transcribed ${result.speakerCount || 1} speaker(s)! Tap Play to listen.`);
      } else {
        this.processText(result.text, result.title);
        this.showToast(`Successfully extracted ${result.title}!`);
        // Auto-start playback for documents/images
        this.tts.play();
      }
    } catch (err) {
      console.error(err);
      this.showProgress(false);
      if (err.isMissingKey) {
        this.openSettings();
        setTimeout(() => this.sttApiKeyInput.focus(), 150);
        this.showToast('Add your AssemblyAI or Deepgram API key in Settings to transcribe audio');
      } else {
        this.showToast(`Error: ${err.message || 'Failed to read file'}`);
      }
    }
  }

  processTranscript(utterances, title = 'Audio Transcript', rawText = '', speakerCount = 1) {
    this.rawText = rawText;
    this.displayDocTitle.textContent = title;
    this.cleanedStatusBadge.textContent = `✓ ${speakerCount} Speaker${speakerCount === 1 ? '' : 's'} Detected`;

    this.sentences = [];
    this.readerContent.innerHTML = '';
    const fragment = document.createDocumentFragment();
    let sentenceIndex = 0;

    utterances.forEach((u) => {
      const turnDiv = document.createElement('div');
      const colorIdx = ((u.speakerNum - 1) % 6) + 1;
      turnDiv.className = `speaker-turn speaker-color-${colorIdx}`;

      const headerDiv = document.createElement('div');
      headerDiv.className = 'speaker-header';

      const badge = document.createElement('span');
      badge.className = 'speaker-badge';
      badge.textContent = u.speaker;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'speaker-timestamp';
      timeSpan.textContent = u.timestamp;

      headerDiv.appendChild(badge);
      headerDiv.appendChild(timeSpan);
      turnDiv.appendChild(headerDiv);

      const bodyDiv = document.createElement('div');
      const turnSentences = this.normalizer.splitIntoSentences(u.text);

      turnSentences.forEach((s, idxInTurn) => {
        const currentIdx = sentenceIndex++;
        const spokenText = idxInTurn === 0 ? `${u.speaker}: ${s.text}` : s.text;
        this.sentences.push({ id: currentIdx, text: spokenText });

        const span = document.createElement('span');
        span.className = 'sentence-span';
        span.dataset.index = currentIdx;
        span.textContent = s.text + ' ';
        span.addEventListener('click', () => {
          this.tts.jumpTo(currentIdx);
          this.tts.play();
        });
        bodyDiv.appendChild(span);
      });

      turnDiv.appendChild(bodyDiv);
      fragment.appendChild(turnDiv);
    });

    if (this.sentences.length === 0) {
      this.showToast('No speech detected in audio.');
      return;
    }

    const wordCount = rawText.split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(1, Math.round(wordCount / (150 * this.tts.rate)));
    this.wordCountBadge.textContent = `${wordCount.toLocaleString()} words`;
    this.readingTimeBadge.textContent = `~ ${minutes} min listen`;

    this.readerContent.appendChild(fragment);
    this.tts.loadSentences(this.sentences);

    this.scrubber.max = Math.max(0, this.sentences.length - 1);
    this.scrubber.value = 0;
    this.currentSentenceNum.textContent = '1';
    this.totalSentenceNum.textContent = this.sentences.length;

    this.dropzone.style.display = 'none';
    this.readerSection.classList.add('active');
    this.audioPlayerBar.style.display = 'block';

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async copyCurrentText() {
    if (!this.rawText) return;
    try {
      await navigator.clipboard.writeText(this.rawText);
      this.showToast('Copied to clipboard!');
    } catch {
      this.showToast('Could not copy automatically.');
    }
  }

  downloadCurrentText() {
    if (!this.rawText) return;
    const filename = (this.displayDocTitle.textContent || 'transcript').replace(/[^a-z0-9_-]+/gi, '_') + '.txt';
    const blob = new Blob([this.rawText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast(`Downloaded ${filename}`);
  }

  processText(text, title = 'Document') {
    this.rawText = text;
    this.displayDocTitle.textContent = title;
    this.cleanedStatusBadge.textContent = '✓ Smart Cleaned';

    // Run Smart Normalizer
    const cleanedText = this.normalizer.cleanText(text);
    this.sentences = this.normalizer.splitIntoSentences(cleanedText);

    if (this.sentences.length === 0) {
      this.showToast('No readable text detected in this document.');
      return;
    }

    // Update metadata badges
    const wordCount = cleanedText.split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(1, Math.round(wordCount / (150 * this.tts.rate)));
    this.wordCountBadge.textContent = `${wordCount.toLocaleString()} words`;
    this.readingTimeBadge.textContent = `~ ${minutes} min listen`;

    // Render sentences to reader content
    this.readerContent.innerHTML = '';
    const fragment = document.createDocumentFragment();

    this.sentences.forEach((s, idx) => {
      const span = document.createElement('span');
      span.className = 'sentence-span';
      span.dataset.index = idx;
      span.textContent = s.text + ' ';

      span.addEventListener('click', () => {
        this.tts.jumpTo(idx);
        this.tts.play();
      });

      fragment.appendChild(span);
    });

    this.readerContent.appendChild(fragment);

    // Feed to TTS
    this.tts.loadSentences(this.sentences);

    // Update scrubber UI
    this.scrubber.max = Math.max(0, this.sentences.length - 1);
    this.scrubber.value = 0;
    this.currentSentenceNum.textContent = '1';
    this.totalSentenceNum.textContent = this.sentences.length;

    // Show Reader view and Player bar
    this.dropzone.style.display = 'none';
    this.readerSection.classList.add('active');
    this.audioPlayerBar.style.display = 'block';

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  handleSentenceChange(index, item) {
    // Remove previous highlights
    const prev = this.readerContent.querySelector('.sentence-span.active-reading');
    if (prev) prev.classList.remove('active-reading');

    // Add highlight to current sentence
    const currentSpan = this.readerContent.querySelector(`.sentence-span[data-index="${index}"]`);
    if (currentSpan) {
      currentSpan.classList.add('active-reading');

      if (this.autoScroll) {
        currentSpan.scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });
      }
    }

    this.currentSentenceNum.textContent = index + 1;
    this.scrubber.value = index;
  }

  handleProgress(current, total, percent) {
    this.statusPlaybackState.textContent = `Reading ${current} of ${total}`;
  }

  handleTTSStateChange(state) {
    if (state === 'playing') {
      this.playIcon.style.display = 'none';
      this.pauseIcon.style.display = 'block';
      this.statusPlaybackState.textContent = 'Playing...';
    } else if (state === 'paused') {
      this.playIcon.style.display = 'block';
      this.pauseIcon.style.display = 'none';
      this.statusPlaybackState.textContent = 'Paused';
    } else {
      this.playIcon.style.display = 'block';
      this.pauseIcon.style.display = 'none';
      this.statusPlaybackState.textContent = 'Ready to play';
      const active = this.readerContent.querySelector('.sentence-span.active-reading');
      if (active) active.classList.remove('active-reading');
    }
  }

  handlePlaybackEnd() {
    this.showToast('Finished reading document!');
    this.statusPlaybackState.textContent = 'Completed';
  }

  setSpeed(rate) {
    const formatted = `${rate.toFixed(2).replace(/\.00$/, '.0')}x`;
    this.speedBadge.textContent = formatted;
    this.speedValueLabel.textContent = formatted;
    this.speedRange.value = rate;
    this.tts.setRate(rate);

    // Recalculate estimated listen time
    if (this.sentences.length > 0) {
      const wordCount = parseInt(this.wordCountBadge.textContent.replace(/,/g, '')) || 0;
      const minutes = Math.max(1, Math.round(wordCount / (150 * rate)));
      this.readingTimeBadge.textContent = `~ ${minutes} min listen`;
    }
  }

  cycleTheme() {
    this.currentThemeIndex = (this.currentThemeIndex + 1) % this.themes.length;
    const nextTheme = this.themes[this.currentThemeIndex];
    document.documentElement.setAttribute('data-theme', nextTheme);
    this.showToast(`Theme: ${nextTheme.charAt(0).toUpperCase() + nextTheme.slice(1)}`);
  }

  openSettings() {
    this.settingsModal.classList.add('active');
  }

  closeSettings() {
    this.settingsModal.classList.remove('active');
  }

  showProgress(visible, text = '', percent = 0) {
    if (visible) {
      this.progressCard.classList.add('active');
      this.progressStatusText.textContent = text;
      this.progressPercentText.textContent = percent ? `${Math.round(percent)}%` : '';
      this.progressBarFill.style.width = `${percent || 10}%`;
    } else {
      this.progressCard.classList.remove('active');
    }
  }

  showToast(message) {
    this.toast.textContent = message;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.classList.remove('show');
    }, 2800);
  }

  resetToDropzone() {
    this.tts.stop();
    this.readerSection.classList.remove('active');
    this.audioPlayerBar.style.display = 'none';
    this.dropzone.style.display = 'block';
    this.rawText = '';
    this.sentences = [];
    this.textInput.value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  loadSamplePdf() {
    // Demonstration of a typical messy PDF with page numbers, hyphenated breaks, and headers
    const messyPdfSample = `
ANNUAL TECHNOLOGY BRIEFING 2026
DEPARTMENT OF MODERN COMPUTING
--------------------------------------------------

Artificial intelligence and text-to-speech tech-
nology have advanced dramatically over the last few
years. Today, multi-modal applications are cap-
able of interpreting complex documents w/ extreme speed.

Page 1 of 12

Users often encounter frustrations when screen
readers trip over arbitrary line breaks or isola-
ted page numbers that interrupt natural reading flow.

Page 2 of 12

By implementing intelligent text normalization, sys-
tems can seamlessly bridge hyphenated words, re-
move redundant headers, and provide a pleasant listening
experience across all mobile and desktop devices.
`;
    this.processText(messyPdfSample, 'Messy PDF Sample');
    this.showToast('Loaded sample messy PDF (Notice how page numbers & hyphens are auto-cleaned!)');
    this.tts.play();
  }

  loadSampleArticle() {
    const articleSample = `
The Evolution of Audio Reading: From Clunky Screen Readers to Fluid Listening

For decades, digital document readers were designed primarily for basic accessibility, often reading raw code, formatting marks, and tripping up on page transitions. When a document had a page break, the voice would announce "Page 4," pausing awkwardly in the middle of an important sentence.

With modern client-side processing, things have completely changed. Now, whether you upload a PDF, a Microsoft Word document, or snap a quick photo of a printed letter with your phone camera, the reader instantly analyzes the structure. It removes the clutter, joins split lines together, and reads in a natural, conversational cadence.

Best of all, you don't have to highlight anything. Just drop your file, sit back, put in your earbuds, and enjoy listening at your preferred speed.
`;
    this.processText(articleSample, 'The Evolution of Audio Reading');
    this.showToast('Loaded sample article');
    this.tts.play();
  }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  window.app = new AnyReaderApp();
});

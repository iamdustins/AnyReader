/**
 * Long-Form Audio Transcription & Speaker Diarization Engine
 * Supports 1+ hour recordings via AssemblyAI (async upload + poll) or Deepgram.
 * All requests go directly from the user's browser using their stored API key.
 */

export class AudioTranscriber {
  constructor() {
    this.storagePrefix = 'anyreader_';
  }

  getSettings() {
    return {
      provider: localStorage.getItem(this.storagePrefix + 'stt_provider') || 'assemblyai',
      apiKey: localStorage.getItem(this.storagePrefix + 'stt_apikey') || '',
      speakersExpected: localStorage.getItem(this.storagePrefix + 'stt_speakers') || 'auto'
    };
  }

  saveSettings({ provider, apiKey, speakersExpected }) {
    if (provider !== undefined) {
      localStorage.setItem(this.storagePrefix + 'stt_provider', provider);
    }
    if (apiKey !== undefined) {
      localStorage.setItem(this.storagePrefix + 'stt_apikey', apiKey.trim());
    }
    if (speakersExpected !== undefined) {
      localStorage.setItem(this.storagePrefix + 'stt_speakers', speakersExpected);
    }
  }

  /**
   * Format milliseconds into MM:SS or H:MM:SS
   */
  formatTimestamp(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, '0');

    if (hours > 0) {
      return `${hours}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(minutes)}:${pad(seconds)}`;
  }

  /**
   * Transcribe an audio file with speaker diarization.
   * @param {File} file
   * @param {(status: string, percent?: number) => void} onProgress
   * @returns {Promise<{ text: string, title: string, type: 'audio', utterances: Array }>}
   */
  async transcribe(file, onProgress = () => {}) {
    const { provider, apiKey, speakersExpected } = this.getSettings();

    if (!apiKey) {
      const err = new Error('MISSING_API_KEY');
      err.isMissingKey = true;
      throw err;
    }

    if (provider === 'deepgram') {
      return this.transcribeDeepgram(file, apiKey, onProgress);
    }
    return this.transcribeAssemblyAI(file, apiKey, speakersExpected, onProgress);
  }

  /**
   * Upload binary file with XHR so we get real upload progress for large 1+ hour files.
   */
  uploadWithProgress(url, headers, file, onUploadProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.timeout = 0; // Do not time out on large 1+ hour files

      for (const [key, val] of Object.entries(headers)) {
        xhr.setRequestHeader(key, val);
      }

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onUploadProgress) {
          onUploadProgress(e.loaded / e.total);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error('Invalid response from transcription server.'));
          }
        } else {
          let detail = xhr.statusText;
          try {
            const parsed = JSON.parse(xhr.responseText);
            detail = parsed.error || parsed.err_msg || parsed.message || detail;
          } catch {
            // keep statusText
          }
          if (xhr.status === 401 || xhr.status === 403) {
            reject(new Error('Invalid API key. Please check your key in Settings.'));
          } else {
            reject(new Error(`Upload failed (${xhr.status}): ${detail}`));
          }
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading audio.'));
      xhr.send(file);
    });
  }

  async transcribeAssemblyAI(file, apiKey, speakersExpected, onProgress) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    onProgress(`Uploading audio (${sizeMB} MB)... 0%`, 5);

    const uploadData = await this.uploadWithProgress(
      'https://api.assemblyai.com/v2/upload',
      { Authorization: apiKey },
      file,
      (ratio) => {
        const pct = Math.round(5 + ratio * 40);
        onProgress(`Uploading audio (${sizeMB} MB)... ${Math.round(ratio * 100)}%`, pct);
      }
    );

    if (!uploadData.upload_url) {
      throw new Error('AssemblyAI did not return an upload URL.');
    }

    onProgress('Starting speaker-labeled transcription...', 48);

    const body = {
      audio_url: uploadData.upload_url,
      speaker_labels: true
    };
    const expectedNum = parseInt(speakersExpected, 10);
    if (!isNaN(expectedNum) && expectedNum >= 1) {
      body.speakers_expected = expectedNum;
    }

    const createRes = await fetch('https://api.assemblyai.com/v2/transcript', {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!createRes.ok) {
      const errData = await createRes.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to start transcription (${createRes.status})`);
    }

    const job = await createRes.json();
    const transcriptId = job.id;
    const startTime = Date.now();
    let pollPercent = 50;

    while (true) {
      await new Promise((r) => setTimeout(r, 3500));
      const elapsedSec = Math.round((Date.now() - startTime) / 1000);
      pollPercent = Math.min(95, pollPercent + 1.5);
      onProgress(`Transcribing & identifying speakers... (${elapsedSec}s)`, pollPercent);

      const pollRes = await fetch(`https://api.assemblyai.com/v2/transcript/${transcriptId}`, {
        headers: { Authorization: apiKey }
      });

      if (!pollRes.ok) {
        throw new Error(`Polling error (${pollRes.status})`);
      }

      const result = await pollRes.json();

      if (result.status === 'completed') {
        onProgress('Formatting speaker transcript...', 98);
        return this.formatAssemblyResult(result, file.name);
      }

      if (result.status === 'error') {
        throw new Error(result.error || 'Transcription failed.');
      }
    }
  }

  formatAssemblyResult(result, filename) {
    const speakerMap = new Map();
    const getSpeakerLabel = (rawSpeaker) => {
      if (!speakerMap.has(rawSpeaker)) {
        speakerMap.set(rawSpeaker, `Speaker ${speakerMap.size + 1}`);
      }
      return speakerMap.get(rawSpeaker);
    };

    let utterances = [];
    if (Array.isArray(result.utterances) && result.utterances.length > 0) {
      utterances = result.utterances.map((u) => {
        const label = getSpeakerLabel(u.speaker);
        const num = Array.from(speakerMap.keys()).indexOf(u.speaker) + 1;
        return {
          speaker: label,
          speakerNum: num,
          timestamp: this.formatTimestamp(u.start || 0),
          text: (u.text || '').trim()
        };
      }).filter((u) => u.text.length > 0);
    } else if (result.text) {
      utterances = [{
        speaker: 'Speaker 1',
        speakerNum: 1,
        timestamp: '00:00',
        text: result.text.trim()
      }];
    }

    const plainText = utterances
      .map((u) => `[${u.timestamp}] ${u.speaker}: ${u.text}`)
      .join('\n\n');

    return {
      text: plainText,
      title: filename.replace(/\.[^/.]+$/, ''),
      type: 'audio',
      utterances,
      speakerCount: speakerMap.size || 1
    };
  }

  async transcribeDeepgram(file, apiKey, onProgress) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    onProgress(`Uploading & transcribing (${sizeMB} MB) with Deepgram...`, 20);

    const url = 'https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&diarize=true&utterances=true';
    const data = await this.uploadWithProgress(
      url,
      {
        Authorization: `Token ${apiKey}`,
        'Content-Type': file.type || 'audio/mpeg'
      },
      file,
      (ratio) => {
        if (ratio < 1) {
          onProgress(`Uploading audio (${sizeMB} MB)... ${Math.round(ratio * 100)}%`, Math.round(10 + ratio * 50));
        } else {
          onProgress('Deepgram is transcribing & separating speakers...', 75);
        }
      }
    );

    const rawUtterances = data?.results?.utterances;
    const speakerMap = new Map();
    const getSpeakerLabel = (rawSpeaker) => {
      const key = String(rawSpeaker ?? 0);
      if (!speakerMap.has(key)) {
        speakerMap.set(key, `Speaker ${speakerMap.size + 1}`);
      }
      return speakerMap.get(key);
    };

    let utterances = [];
    if (Array.isArray(rawUtterances) && rawUtterances.length > 0) {
      utterances = rawUtterances.map((u) => {
        const label = getSpeakerLabel(u.speaker);
        const num = Array.from(speakerMap.keys()).indexOf(String(u.speaker ?? 0)) + 1;
        return {
          speaker: label,
          speakerNum: num,
          timestamp: this.formatTimestamp((u.start || 0) * 1000),
          text: (u.transcript || '').trim()
        };
      }).filter((u) => u.text.length > 0);
    } else {
      const fallback = data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || '';
      if (fallback.trim()) {
        utterances = [{
          speaker: 'Speaker 1',
          speakerNum: 1,
          timestamp: '00:00',
          text: fallback.trim()
        }];
      }
    }

    const plainText = utterances
      .map((u) => `[${u.timestamp}] ${u.speaker}: ${u.text}`)
      .join('\n\n');

    onProgress('Transcription complete!', 100);

    return {
      text: plainText,
      title: file.name.replace(/\.[^/.]+$/, ''),
      type: 'audio',
      utterances,
      speakerCount: speakerMap.size || 1
    };
  }
}

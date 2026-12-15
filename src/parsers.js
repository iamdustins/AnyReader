/**
 * Document & Media Parsers for Any Reader
 * Extracts plain text from PDFs, Word docs (.docx), images/screenshots (OCR), and text files.
 */

import { AudioTranscriber } from './audio-transcriber.js';

export class DocumentParser {
  constructor() {
    this.pdfjsLib = window.pdfjsLib || null;
    this.mammoth = window.mammoth || null;
    this.Tesseract = window.Tesseract || null;
    this.audioTranscriber = new AudioTranscriber();
  }

  /**
   * Determine file type and parse accordingly
   * @param {File} file
   * @param {(status: string, percent?: number) => void} onProgress
   * @returns {Promise<{ text: string, title: string, type: string, utterances?: Array }>}
   */
  async parseFile(file, onProgress = () => {}) {
    const filename = file.name.toLowerCase();
    const mime = file.type.toLowerCase();

    onProgress(`Loading "${file.name}"...`, 10);

    if (filename.endsWith('.pdf') || mime.includes('pdf')) {
      return this.parsePdf(file, onProgress);
    } else if (filename.endsWith('.docx') || mime.includes('wordprocessingml')) {
      return this.parseDocx(file, onProgress);
    } else if (mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/.test(filename)) {
      return this.parseImage(file, onProgress);
    } else if (
      mime.startsWith('audio/') ||
      mime.startsWith('video/') ||
      /\.(mp3|m4a|wav|ogg|aac|flac|webm|mp4|mov)$/.test(filename)
    ) {
      return this.audioTranscriber.transcribe(file, onProgress);
    } else {
      // Default to plain text parser (.txt, .md, .rtf, .csv, code, etc.)
      return this.parsePlainText(file, onProgress);
    }
  }

  /**
   * Extract text from PDF using PDF.js
   */
  async parsePdf(file, onProgress) {
    if (!window.pdfjsLib) {
      throw new Error('PDF reader engine is still loading or unavailable. Please check your connection.');
    }

    onProgress('Reading PDF structure...', 15);
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const totalPages = pdf.numPages;
    let fullText = '';

    for (let i = 1; i <= totalPages; i++) {
      const percent = Math.round(15 + (i / totalPages) * 80);
      onProgress(`Extracting page ${i} of ${totalPages}...`, percent);

      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      
      // Reconstruct text items with spatial awareness
      let lastY = null;
      let pageText = '';

      for (const item of textContent.items) {
        if (!item.str) continue;
        
        // If Y changed significantly, it's a new line
        if (lastY !== null && Math.abs(item.transform[5] - lastY) > 5) {
          pageText += '\n';
        } else if (pageText.length > 0 && !pageText.endsWith(' ') && !pageText.endsWith('\n')) {
          pageText += ' ';
        }

        pageText += item.str;
        lastY = item.transform[5];
      }

      fullText += pageText + '\n\n';
    }

    onProgress('PDF extraction complete!', 100);
    return {
      text: fullText.trim(),
      title: file.name.replace(/\.[^/.]+$/, ''),
      type: 'pdf',
      pageCount: totalPages
    };
  }

  /**
   * Extract text from Word (.docx) using Mammoth.js
   */
  async parseDocx(file, onProgress) {
    if (!window.mammoth) {
      throw new Error('Word document parser is still loading or unavailable.');
    }

    onProgress('Extracting Word document text...', 40);
    const arrayBuffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer });

    onProgress('Word extraction complete!', 100);
    return {
      text: result.value.trim(),
      title: file.name.replace(/\.[^/.]+$/, ''),
      type: 'docx'
    };
  }

  /**
   * Extract text from Image / Screenshot using Tesseract.js (Client-side OCR)
   */
  async parseImage(fileOrBlob, onProgress) {
    if (!window.Tesseract) {
      throw new Error('OCR image reader engine is still loading or unavailable.');
    }

    onProgress('Initializing OCR engine for image...', 20);

    const worker = await window.Tesseract.createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && m.progress) {
          const percent = Math.round(20 + m.progress * 75);
          onProgress(`Reading text from image: ${Math.round(m.progress * 100)}%`, percent);
        }
      }
    });

    onProgress('Analyzing image and reading text...', 40);
    const ret = await worker.recognize(fileOrBlob);
    await worker.terminate();

    onProgress('OCR complete!', 100);
    const title = fileOrBlob.name ? fileOrBlob.name.replace(/\.[^/.]+$/, '') : 'Screenshot';

    return {
      text: ret.data.text.trim(),
      title,
      type: 'image'
    };
  }

  /**
   * Extract text from standard text files
   */
  async parsePlainText(file, onProgress) {
    onProgress('Reading text file...', 50);
    const text = await file.text();
    onProgress('Loaded!', 100);
    return {
      text: text.trim(),
      title: file.name.replace(/\.[^/.]+$/, ''),
      type: 'text'
    };
  }
}

/**
 * Mushafi Voice SDK - Sıfır bağımlılıklı Arapça Harf-Harf & Hareke Ses Tanıma İstemcisi
 *   - mode: "instant" -> Tarayıcı Web Speech API (ar-SA) + /api/diacritize (CATT + Hareke Koruması)
 *   - mode: "whisper" -> Yerel Python Faster-Whisper + Silero VAD + CATT (çevrimdışı)
 */

const HARAKAT_MAP = {
  "\u064B": "Fethaten (İki Üstün)",
  "\u064C": "Dammeten (İki Ötre)",
  "\u064D": "Kesreten (İki Esre)",
  "\u064E": "Fetha (Üstün)",
  "\u064F": "Damme (Ötre)",
  "\u0650": "Kesra (Esre)",
  "\u0651": "Şedde",
  "\u0652": "Cezm (Sükun)",
  "\u0653": "Med",
  "\u0654": "Üst Hemze",
  "\u0655": "Alt Hemze",
  "\u0670": "Asar (Hancer Elif)",
};

const LETTER_META = {
  "ا": { name: "Elif", makhraj: "Cevf (Boşluk)" },
  "أ": { name: "Hemzeli Elif", makhraj: "Boğaz (Aksa'l-Halk)" },
  "إ": { name: "Alt Hemzeli Elif", makhraj: "Boğaz (Aksa'l-Halk)" },
  "آ": { name: "Medli Elif", makhraj: "Cevf" },
  "ء": { name: "Hemze", makhraj: "Boğaz (En Alt)" },
  "ب": { name: "Ba", makhraj: "Dudak (Şefeteyn)" },
  "ت": { name: "Ta", makhraj: "Dil Ucu - Üst Ön Diş" },
  "ث": { name: "Sa (Peltek)", makhraj: "Dil Ucu - Diş Arası (Peltek)" },
  "ج": { name: "Cim", makhraj: "Dil Ortası" },
  "ح": { name: "Ha (Boğaz)", makhraj: "Orta Boğaz" },
  "خ": { name: "Hı", makhraj: "Üst Boğaz" },
  "د": { name: "Dal", makhraj: "Dil Ucu - Üst Ön Diş" },
  "ذ": { name: "Zel (Peltek)", makhraj: "Dil Ucu - Diş Arası (Peltek)" },
  "ر": { name: "Ra", makhraj: "Dil Ucu - Üst Damak" },
  "ز": { name: "Ze (Keskin)", makhraj: "Dil Ucu - Alt Ön Diş" },
  "س": { name: "Sin", makhraj: "Dil Ucu - Alt Ön Diş" },
  "ش": { name: "Şın", makhraj: "Dil Ortası" },
  "ص": { name: "Sad (Kalın)", makhraj: "Dil Ucu - Kalın" },
  "ض": { name: "Dad (Kalın)", makhraj: "Dil Yanı - Azı Dişleri" },
  "ط": { name: "Tı (Kalın)", makhraj: "Dil Ucu - Kalın" },
  "ظ": { name: "Zı (Kalın Peltek)", makhraj: "Dil Ucu - Diş Arası Kalın" },
  "ع": { name: "Ayn", makhraj: "Orta Boğaz" },
  "غ": { name: "Ğayn", makhraj: "Üst Boğaz" },
  "ف": { name: "Fe", makhraj: "Alt Dudak - Üst Diş" },
  "ق": { name: "Kaf (Kalın)", makhraj: "Dil Kökü - Küçük Dil" },
  "ك": { name: "Kef", makhraj: "Dil Kökü - Sert Damak" },
  "ل": { name: "Lam", makhraj: "Dil Kenarı - Ön Damak" },
  "م": { name: "Mim", makhraj: "Dudak (Ğunne)" },
  "ن": { name: "Nun", makhraj: "Dil Ucu (Ğunne)" },
  "ه": { name: "He", makhraj: "Boğaz (En Alt)" },
  "ة": { name: "Ta Marbuta", makhraj: "Dudak/Boğaz" },
  "و": { name: "Vav", makhraj: "Dudak" },
  "ي": { name: "Ya", makhraj: "Dil Ortası" },
  "ى": { name: "Elif Maksura", makhraj: "Cevf" },
  "ئ": { name: "Ya Üstü Hemze", makhraj: "Boğaz" },
  "ؤ": { name: "Vav Üstü Hemze", makhraj: "Boğaz" },
};

function tokenizeArabicText(text, confidence = 0.95) {
  const letters = [];
  const actions = [];
  let idx = 0;

  for (const ch of (text || "").trim()) {
    if (ch === " " || ch === "\u0640") continue;
    if (HARAKAT_MAP[ch]) {
      if (letters.length > 0) {
        const prev = letters[letters.length - 1];
        prev.harakat += ch;
        prev.display = prev.char + prev.harakat;
        prev.harakat_names.push(HARAKAT_MAP[ch]);
      }
      continue;
    }
    const meta = LETTER_META[ch];
    if (meta) {
      const confPct = Math.round(confidence * 1000) / 10;
      const status = confidence >= 0.82 ? "high" : confidence >= 0.72 ? "medium" : "low";
      const item = {
        index: idx++,
        char: ch,
        display: ch,
        harakat: "",
        harakat_names: [],
        name: meta.name,
        makhraj: meta.makhraj,
        confidence,
        confidence_pct: confPct,
        status,
        start_ms: 0,
        end_ms: 0,
        alternatives: [],
      };
      letters.push(item);
      actions.push({
        type: "LETTER_DETECTED",
        char: ch,
        display: ch,
        name: meta.name,
        confidence_pct: confPct,
        status,
      });
    }
  }
  return { letters, actions };
}

class QuranVoiceClient {
  constructor(options = {}) {
    const base = (options.apiBase || "").replace(/\/+$/, "");
    this.apiBase = base;
    if (base) {
      this.wsUrl = base.replace(/^http/, "ws") + "/ws/stream";
      this.diacritizeUrl = base + "/api/diacritize";
    } else {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      this.wsUrl = options.wsUrl || `${proto}//${window.location.host}/ws/stream`;
      this.diacritizeUrl = options.diacritizeUrl || "/api/diacritize";
    }

    this.enableHarakat = options.enableHarakat !== false;
    this.targetSampleRate = 16000;
    this.mode = options.mode || (this.supportsWebSpeech() ? "instant" : "whisper");

    this.onStatus = options.onStatus || (() => {});
    this.onVad = options.onVad || (() => {});
    this.onProcessing = options.onProcessing || (() => {});
    this.onInterim = options.onInterim || (() => {});
    this.onResult = options.onResult || (() => {});
    this.onLetterDetected = options.onLetterDetected || (() => {});
    this.onError = options.onError || (() => {});

    this.ws = null;
    this.audioCtx = null;
    this.gainNode = null;
    this.mediaStream = null;
    this.sourceNode = null;
    this.processorNode = null;
    this.recognition = null;
    this.isListening = false;
    this._lastStoppedAt = 0;
  }

  supportsWebSpeech() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  setMode(mode) {
    if (this.isListening) this.stopListening();
    this.mode = mode;
  }

  connect() {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }
      this.ws = new WebSocket(this.wsUrl);
      this.ws.binaryType = "arraybuffer";
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => {
        this.onError("WebSocket bağlantı hatası", err);
        reject(err);
      };
      this.ws.onclose = () => this.onStatus({ connected: false });
      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "status") {
            this.onStatus({ connected: true, ...data });
          } else if (data.type === "vad") {
            this.onVad(data);
          } else if (data.type === "processing") {
            this.onProcessing(data);
          } else if (data.type === "result") {
            this.onResult(data);
            for (const l of (data.ctc_letters || [])) {
              this.onLetterDetected(l, data);
            }
          } else if (data.type === "error") {
            this.onError(data.message || "Sunucu hatası", data);
          }
        } catch (e) {
          this.onError("Mesaj ayrıştırma hatası", e);
        }
      };
    });
  }

  preloadModels() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "preload" }));
    }
  }

  flush() {
    if (this.mode === "whisper" && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "flush" }));
    }
  }

  async startListening() {
    if (this.isListening) return;
    if (this.mode === "instant") {
      if (!this.supportsWebSpeech()) {
        this.onError("Bu tarayıcı Anlık Canlı modu desteklemiyor. 'Yerel Whisper' moduna geçiliyor.");
        this.mode = "whisper";
      } else {
        await this._startInstantMode();
        return;
      }
    }
    await this._startWhisperMode();
  }

  async _startInstantMode() {
    if (this._lastStoppedAt && Date.now() - this._lastStoppedAt < 250) {
      await new Promise((r) => setTimeout(r, 250));
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = "ar-SA";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this.recognition = rec;

    rec.onresult = async (event) => {
      if (this.recognition !== rec) return;
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = (res[0]?.transcript || "").trim();
        const conf = res[0]?.confidence > 0 ? res[0].confidence : 0.94;

        if (res.isFinal) {
          if (transcript) {
            this.onInterim("");
            let payload = null;
            if (this.enableHarakat) {
              try {
                const resp = await fetch(this.diacritizeUrl, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ text: transcript, confidence: conf }),
                });
                if (resp.ok) {
                  payload = await resp.json();
                  payload.type = "result";
                }
              } catch (_) {}
            }
            if (!payload) {
              const { letters, actions } = tokenizeArabicText(transcript, conf);
              payload = {
                type: "result",
                quran_diacritized_text: transcript,
                raw_ctc_text: transcript,
                ctc_letters: letters,
                actions,
              };
            }
            this.onResult(payload);
            for (const l of (payload.ctc_letters || [])) {
              this.onLetterDetected(l, payload);
            }
          }
        } else {
          interimText += transcript + " ";
        }
      }
      if (interimText.trim()) {
        this.onInterim(interimText.trim());
      }
    };

    rec.onerror = (event) => {
      if (this.recognition !== rec) return;
      if (event.error === "not-allowed" || event.error === "audio-capture" || event.error === "service-not-allowed") {
        this.isListening = false;
        this.onError(`Mikrofon/Servis hatası: ${event.error}`);
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        this.onError(`Ses tanıma hatası: ${event.error}`);
      }
    };

    rec.onend = () => {
      if (this.recognition !== rec) return;
      if (this.isListening && this.mode === "instant") {
        setTimeout(() => {
          if (this.isListening && this.recognition === rec) {
            try { rec.start(); } catch (_) { this.isListening = false; }
          }
        }, 120);
      }
    };

    this.isListening = true;
    try {
      rec.start();
    } catch (err) {
      this.isListening = false;
      this.recognition = null;
      throw err;
    }
  }

  async _startWhisperMode() {
    await this.connect();
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });

    try {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: this.targetSampleRate });
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);
    } catch (_) {
      if (this.audioCtx) this.audioCtx.close().catch(() => {});
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);
    }
    const inputRate = this.audioCtx.sampleRate;

    this.processorNode = this.audioCtx.createScriptProcessor(2048, 1, 1);
    this.gainNode = this.audioCtx.createGain();
    this.gainNode.gain.value = 0;

    this.processorNode.onaudioprocess = (e) => {
      if (!this.isListening || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const inputData = e.inputBuffer.getChannelData(0);
      const pcm = inputRate === this.targetSampleRate
        ? new Float32Array(inputData)
        : this._downsample(inputData, inputRate, this.targetSampleRate);
      this.ws.send(pcm.buffer);
    };

    this.sourceNode.connect(this.processorNode);
    this.processorNode.connect(this.gainNode);
    this.gainNode.connect(this.audioCtx.destination);
    this.isListening = true;
  }

  stopListening() {
    if (!this.isListening && !this.recognition) return;
    this.isListening = false;
    this._lastStoppedAt = Date.now();

    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try { rec.abort(); } catch (_) { try { rec.stop(); } catch (_) {} }
    }

    if (this.mode === "whisper") this.flush();
    if (this.processorNode) { this.processorNode.disconnect(); this.processorNode = null; }
    if (this.gainNode) { this.gainNode.disconnect(); this.gainNode = null; }
    if (this.sourceNode) { this.sourceNode.disconnect(); this.sourceNode = null; }
    if (this.mediaStream) { this.mediaStream.getTracks().forEach((t) => t.stop()); this.mediaStream = null; }
    if (this.audioCtx) { this.audioCtx.close(); this.audioCtx = null; }
  }

  _downsample(buffer, inputRate, targetRate) {
    if (inputRate === targetRate) return new Float32Array(buffer);
    const ratio = inputRate / targetRate;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        accum += buffer[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  }
}

window.QuranVoiceClient = QuranVoiceClient;
window.tokenizeArabicText = tokenizeArabicText;

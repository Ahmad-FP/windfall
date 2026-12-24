export type VoiceSessionState =
  | "idle"
  | "connecting"
  | "recording"
  | "stopping"
  | "error";

export interface VoiceSessionOptions {
  getToken: () => Promise<{ token: string }>;
  onPartial?: (fullTranscript: string, activeTurn: string) => void;
  onFinal?: (fullTranscript: string) => void;
  onError?: (message: string) => void;
  onStateChange?: (state: VoiceSessionState) => void;
}

interface AssemblyTurnMessage {
  type?: string;
  transcript?: string;
  end_of_turn?: boolean;
  turn_order?: number;
  error?: string;
  message?: string;
}

const TARGET_SAMPLE_RATE = 16000;
// 100ms of 16kHz PCM16 keeps chunks well inside AssemblyAI v3 streaming bounds
const SAMPLES_PER_CHUNK = 1600;

function resamplePcm16(
  input: Int16Array,
  fromRate: number,
  toRate: number
): Int16Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(low + 1, input.length - 1);
    const frac = srcIndex - low;
    output[i] = Math.round(input[low] * (1 - frac) + input[high] * frac);
  }
  return output;
}

function float32ToPcm16(channel: Float32Array): Int16Array {
  const pcm16 = new Int16Array(channel.length);
  for (let i = 0; i < channel.length; i++) {
    const clamped = Math.max(-1, Math.min(1, channel[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return pcm16;
}

export class VoiceTranscriber {
  private readonly options: VoiceSessionOptions;
  private state: VoiceSessionState = "idle";
  private ws: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;

  private pendingSamples: number[] = [];
  private finalizedTurns: string[] = [];
  private turnMap = new Map<number, string>();
  private currentTurn = "";
  private stoppedManually = false;

  constructor(options: VoiceSessionOptions) {
    this.options = options;
  }

  public getState(): VoiceSessionState {
    return this.state;
  }

  public getTranscript(): string {
    return this.composeTranscript();
  }

  private setState(next: VoiceSessionState) {
    if (this.state === next) return;
    this.state = next;
    this.options.onStateChange?.(next);
  }

  private composeTranscript(): string {
    if (this.turnMap.size > 0) {
      const ordered = Array.from(this.turnMap.entries())
        .sort(([a], [b]) => a - b)
        .map(([, text]) => text.trim())
        .filter(Boolean);
      return ordered.join(" ").trim();
    }

    const parts = [...this.finalizedTurns];
    if (this.currentTurn.trim()) {
      parts.push(this.currentTurn.trim());
    }
    return parts.join(" ").trim();
  }

  public async start(): Promise<void> {
    if (this.state === "connecting" || this.state === "recording") {
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      const msg = "Microphone recording is not supported in this browser.";
      this.setState("error");
      this.options.onError?.(msg);
      throw new Error(msg);
    }

    this.stoppedManually = false;
    this.pendingSamples = [];
    this.finalizedTurns = [];
    this.turnMap.clear();
    this.currentTurn = "";
    this.setState("connecting");

    try {
      const [stream, tokenResult] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: TARGET_SAMPLE_RATE,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        }),
        this.options.getToken(),
      ]);

      if (this.stoppedManually) {
        stream.getTracks().forEach((track) => track.stop());
        this.setState("idle");
        return;
      }

      if (!tokenResult?.token) {
        stream.getTracks().forEach((track) => track.stop());
        throw new Error("Voice token was empty. Please try again.");
      }

      this.stream = stream;
      await this.openWebSocket(tokenResult.token);
      await this.setupAudioPipeline(stream);
      this.setState("recording");
    } catch (err) {
      const message = this.formatError(err);
      await this.cleanup();
      this.setState("error");
      this.options.onError?.(message);
      throw new Error(message);
    }
  }

  public async stop(): Promise<string> {
    if (this.state === "idle") {
      return this.composeTranscript();
    }

    this.stoppedManually = true;
    this.setState("stopping");

    this.flushPendingAudio();

    const socket = this.ws;
    if (socket && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify({ type: "Terminate" }));
      } catch {
        // Ignore send errors on closing socket
      }
    }

    await this.cleanup();
    const finalTranscript = this.composeTranscript();
    this.setState("idle");
    this.options.onFinal?.(finalTranscript);
    return finalTranscript;
  }

  private openWebSocket(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsUrl = `wss://streaming.assemblyai.com/v3/ws?sample_rate=${TARGET_SAMPLE_RATE}&token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      let settled = false;

      ws.onopen = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        this.handleMessage(event.data);
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error("Could not connect to live voice transcription."));
        } else if (!this.stoppedManually) {
          this.options.onError?.("Voice connection dropped.");
          void this.cleanup().then(() => this.setState("error"));
        }
      };

      ws.onclose = () => {
        if (!settled) {
          settled = true;
          reject(new Error("Voice session closed before recording started."));
        } else if (!this.stoppedManually && this.state === "recording") {
          const finalText = this.composeTranscript();
          void this.cleanup().then(() => {
            this.setState("idle");
            this.options.onFinal?.(finalText);
          });
        }
      };
    });
  }

  private async setupAudioPipeline(stream: MediaStream): Promise<void> {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    const audioContext = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });
    this.audioContext = audioContext;

    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const source = audioContext.createMediaStreamSource(stream);
    this.sourceNode = source;

    const silentGain = audioContext.createGain();
    silentGain.gain.value = 0;
    this.silentGain = silentGain;

    const handlePcm = (pcm16: Int16Array) => {
      const normalized = resamplePcm16(
        pcm16,
        audioContext.sampleRate,
        TARGET_SAMPLE_RATE
      );
      this.enqueueSamples(normalized);
    };

    if (audioContext.audioWorklet) {
      try {
        await audioContext.audioWorklet.addModule("/pcm-worklet.js");
        const worklet = new AudioWorkletNode(
          audioContext,
          "pcm-capture-processor"
        );
        worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
          if (!event.data) return;
          handlePcm(new Int16Array(event.data));
        };
        this.workletNode = worklet;
        source.connect(worklet);
        worklet.connect(silentGain);
        silentGain.connect(audioContext.destination);
        return;
      } catch {
        // Fall through to ScriptProcessorNode fallback
      }
    }

    const scriptNode = audioContext.createScriptProcessor(4096, 1, 1);
    scriptNode.onaudioprocess = (event: AudioProcessingEvent) => {
      const channel = event.inputBuffer.getChannelData(0);
      handlePcm(float32ToPcm16(channel));
    };
    this.scriptNode = scriptNode;
    source.connect(scriptNode);
    scriptNode.connect(silentGain);
    silentGain.connect(audioContext.destination);
  }

  private enqueueSamples(samples: Int16Array) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    for (let i = 0; i < samples.length; i++) {
      this.pendingSamples.push(samples[i]);
    }

    while (this.pendingSamples.length >= SAMPLES_PER_CHUNK) {
      const chunk = new Int16Array(
        this.pendingSamples.splice(0, SAMPLES_PER_CHUNK)
      );
      this.ws.send(chunk.buffer);
    }
  }

  private flushPendingAudio() {
    if (
      !this.ws ||
      this.ws.readyState !== WebSocket.OPEN ||
      this.pendingSamples.length === 0
    ) {
      return;
    }

    const chunk = new Int16Array(this.pendingSamples.splice(0));
    try {
      this.ws.send(chunk.buffer);
    } catch {
      // Ignore send errors while tearing down
    }
  }

  private handleMessage(raw: string) {
    let data: AssemblyTurnMessage;
    try {
      data = JSON.parse(raw) as AssemblyTurnMessage;
    } catch {
      return;
    }

    if (data.type === "Error" || data.error) {
      const msg =
        data.error || data.message || "Voice transcription encountered an error.";
      this.options.onError?.(msg);
      return;
    }

    if (data.type === "Turn") {
      const text = typeof data.transcript === "string" ? data.transcript.trim() : "";

      if (typeof data.turn_order === "number") {
        if (text) {
          this.turnMap.set(data.turn_order, text);
        }
        this.currentTurn = text;
        const full = this.composeTranscript();
        this.options.onPartial?.(full, text);
        if (data.end_of_turn) {
          this.options.onFinal?.(full);
        }
        return;
      }

      if (data.end_of_turn) {
        if (text) {
          this.finalizedTurns.push(text);
        }
        this.currentTurn = "";
        const full = this.composeTranscript();
        this.options.onPartial?.(full, "");
        this.options.onFinal?.(full);
      } else {
        this.currentTurn = text;
        const full = this.composeTranscript();
        this.options.onPartial?.(full, text);
      }
    }
  }

  private async cleanup(): Promise<void> {
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }

    if (this.scriptNode) {
      this.scriptNode.onaudioprocess = null;
      this.scriptNode.disconnect();
      this.scriptNode = null;
    }

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.silentGain) {
      this.silentGain.disconnect();
      this.silentGain = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    if (this.audioContext) {
      try {
        await this.audioContext.close();
      } catch {
        // Ignore already-closed AudioContext
      }
      this.audioContext = null;
    }

    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        try {
          socket.close();
        } catch {
          // Ignore close error
        }
      }
    }

    this.pendingSamples = [];
  }

  private formatError(err: unknown): string {
    if (err instanceof DOMException) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        return "Microphone permission was denied. Allow mic access or type your bill instead.";
      }
      if (err.name === "NotFoundError") {
        return "No microphone was found on this device.";
      }
    }
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return "Could not start voice recording. Try again or type your bill.";
  }
}

export async function startVoiceSession(
  options: VoiceSessionOptions
): Promise<{ stop: () => Promise<string>; transcriber: VoiceTranscriber }> {
  const transcriber = new VoiceTranscriber(options);
  await transcriber.start();
  return {
    stop: () => transcriber.stop(),
    transcriber,
  };
}

import * as Tone from 'tone';
import type { FolkSongId, JangdanPreset } from '../constants/jangdanPresets';

interface MelodyNote {
  /** 마디 내 시작 스텝 (소수 가능) */
  step: number;
  /** 지속 스텝 길이 */
  durSteps: number;
  /** 주파수 (Hz) */
  freq: number;
  /** 음량 가중치 (0~1) */
  vel?: number;
}

/**
 * 장단별 4마디(Loop) 대표 민요 멜로디 정의 (산조 단소 Ab 계면조/평조 음역 기준)
 */
const FOLK_MELODIES: Record<FolkSongId, { totalSteps: number; notes: MelodyNote[] }> = {
  // 밀양 아리랑 (세마치: 9스텝 × 4마디 = 36스텝)
  // 날 좀 보소~ 날 좀 보소~ 날 좀 보소~ 동지섣달 꽃 본 듯이 날 좀 보소~
  'miryang-arirang': {
    totalSteps: 36,
    notes: [
      // 1마디 (0~8)
      { step: 0, durSteps: 2, freq: 622.25, vel: 0.9 }, // 황(Eb5)
      { step: 2, durSteps: 1, freq: 698.46, vel: 0.85 }, // 태(F5)
      { step: 3, durSteps: 2, freq: 830.61, vel: 0.95 }, // 청중(Ab5)
      { step: 5, durSteps: 1, freq: 698.46, vel: 0.8 }, // 태(F5)
      { step: 6, durSteps: 3, freq: 622.25, vel: 0.9 }, // 황(Eb5)
      // 2마디 (9~17)
      { step: 9, durSteps: 2, freq: 830.61, vel: 0.95 }, // 청중(Ab5)
      { step: 11, durSteps: 1, freq: 932.33, vel: 0.9 }, // 청임(Bb5)
      { step: 12, durSteps: 2, freq: 830.61, vel: 0.9 }, // 청중(Ab5)
      { step: 14, durSteps: 1, freq: 698.46, vel: 0.85 }, // 태(F5)
      { step: 15, durSteps: 3, freq: 622.25, vel: 0.88 }, // 황(Eb5)
      // 3마디 (18~26)
      { step: 18, durSteps: 2, freq: 554.37, vel: 0.88 }, // 무(Db5)
      { step: 20, durSteps: 1, freq: 622.25, vel: 0.85 }, // 황(Eb5)
      { step: 21, durSteps: 2, freq: 698.46, vel: 0.9 }, // 태(F5)
      { step: 23, durSteps: 1, freq: 622.25, vel: 0.8 }, // 황(Eb5)
      { step: 24, durSteps: 3, freq: 466.16, vel: 0.86 }, // 임(Bb4)
      // 4마디 (27~35)
      { step: 27, durSteps: 2, freq: 554.37, vel: 0.85 }, // 무(Db5)
      { step: 29, durSteps: 1, freq: 622.25, vel: 0.85 }, // 황(Eb5)
      { step: 30, durSteps: 2, freq: 466.16, vel: 0.82 }, // 임(Bb4)
      { step: 32, durSteps: 1, freq: 415.3, vel: 0.85 }, // 중(Ab4)
      { step: 33, durSteps: 3, freq: 415.3, vel: 0.9 }, // 중(Ab4)
    ],
  },

  // 군밤 타령 (자진모리: 12스텝 × 4마디 = 48스텝)
  // 바람이 분다~ 바람이 불어~ 연평 바다에 어얼싸 군밤이요~
  'gunbam-taryeong': {
    totalSteps: 48,
    notes: [
      // 1마디 (0~11)
      { step: 0, durSteps: 2, freq: 622.25, vel: 0.92 },
      { step: 2, durSteps: 1, freq: 698.46, vel: 0.82 },
      { step: 3, durSteps: 2, freq: 830.61, vel: 0.95 },
      { step: 5, durSteps: 1, freq: 698.46, vel: 0.8 },
      { step: 6, durSteps: 2, freq: 622.25, vel: 0.88 },
      { step: 8, durSteps: 1, freq: 554.37, vel: 0.8 },
      { step: 9, durSteps: 3, freq: 466.16, vel: 0.88 },
      // 2마디 (12~23)
      { step: 12, durSteps: 2, freq: 554.37, vel: 0.9 },
      { step: 14, durSteps: 1, freq: 622.25, vel: 0.84 },
      { step: 15, durSteps: 2, freq: 698.46, vel: 0.92 },
      { step: 17, durSteps: 1, freq: 622.25, vel: 0.82 },
      { step: 18, durSteps: 3, freq: 554.37, vel: 0.88 },
      { step: 21, durSteps: 3, freq: 466.16, vel: 0.86 },
      // 3마디 (24~35)
      { step: 24, durSteps: 2, freq: 830.61, vel: 0.95 },
      { step: 26, durSteps: 1, freq: 932.33, vel: 0.9 },
      { step: 27, durSteps: 2, freq: 830.61, vel: 0.92 },
      { step: 29, durSteps: 1, freq: 698.46, vel: 0.84 },
      { step: 30, durSteps: 2, freq: 622.25, vel: 0.88 },
      { step: 32, durSteps: 1, freq: 554.37, vel: 0.84 },
      { step: 33, durSteps: 3, freq: 466.16, vel: 0.88 },
      // 4마디 (36~47)
      { step: 36, durSteps: 2, freq: 415.3, vel: 0.9 },
      { step: 38, durSteps: 1, freq: 466.16, vel: 0.85 },
      { step: 39, durSteps: 2, freq: 554.37, vel: 0.9 },
      { step: 41, durSteps: 1, freq: 466.16, vel: 0.84 },
      { step: 42, durSteps: 6, freq: 415.3, vel: 0.94 },
    ],
  },

  // 흥타령 (휘모리: 8스텝 × 4마디 = 32스텝)
  'heung-taryeong': {
    totalSteps: 32,
    notes: [
      // 1마디 (0~7)
      { step: 0, durSteps: 1.5, freq: 622.25, vel: 0.95 },
      { step: 1.5, durSteps: 0.5, freq: 698.46, vel: 0.85 },
      { step: 2, durSteps: 1, freq: 830.61, vel: 0.95 },
      { step: 3, durSteps: 1, freq: 698.46, vel: 0.85 },
      { step: 4, durSteps: 2, freq: 622.25, vel: 0.92 },
      { step: 6, durSteps: 1, freq: 554.37, vel: 0.85 },
      { step: 7, durSteps: 1, freq: 466.16, vel: 0.85 },
      // 2마디 (8~15)
      { step: 8, durSteps: 1.5, freq: 554.37, vel: 0.92 },
      { step: 9.5, durSteps: 0.5, freq: 622.25, vel: 0.85 },
      { step: 10, durSteps: 1, freq: 698.46, vel: 0.92 },
      { step: 11, durSteps: 1, freq: 622.25, vel: 0.85 },
      { step: 12, durSteps: 2, freq: 466.16, vel: 0.9 },
      { step: 14, durSteps: 2, freq: 415.3, vel: 0.88 },
      // 3마디 (16~23)
      { step: 16, durSteps: 1, freq: 830.61, vel: 0.95 },
      { step: 17, durSteps: 1, freq: 698.46, vel: 0.88 },
      { step: 18, durSteps: 1, freq: 830.61, vel: 0.95 },
      { step: 19, durSteps: 1, freq: 932.33, vel: 0.92 },
      { step: 20, durSteps: 2, freq: 830.61, vel: 0.95 },
      { step: 22, durSteps: 1, freq: 698.46, vel: 0.88 },
      { step: 23, durSteps: 1, freq: 622.25, vel: 0.85 },
      // 4마디 (24~31)
      { step: 24, durSteps: 1, freq: 554.37, vel: 0.9 },
      { step: 25, durSteps: 1, freq: 622.25, vel: 0.88 },
      { step: 26, durSteps: 1, freq: 466.16, vel: 0.88 },
      { step: 27, durSteps: 1, freq: 554.37, vel: 0.85 },
      { step: 28, durSteps: 4, freq: 415.3, vel: 0.94 },
    ],
  },

  // 천안삼거리 (굿거리: 12스텝 × 4마디 = 48스텝)
  'cheonan-samgeori': {
    totalSteps: 48,
    notes: [
      { step: 0, durSteps: 3, freq: 622.25, vel: 0.9 },
      { step: 3, durSteps: 3, freq: 698.46, vel: 0.88 },
      { step: 6, durSteps: 3, freq: 830.61, vel: 0.92 },
      { step: 9, durSteps: 3, freq: 698.46, vel: 0.85 },
      { step: 12, durSteps: 3, freq: 622.25, vel: 0.88 },
      { step: 15, durSteps: 3, freq: 554.37, vel: 0.86 },
      { step: 18, durSteps: 6, freq: 466.16, vel: 0.9 },
      { step: 24, durSteps: 3, freq: 830.61, vel: 0.92 },
      { step: 27, durSteps: 3, freq: 698.46, vel: 0.88 },
      { step: 30, durSteps: 3, freq: 622.25, vel: 0.86 },
      { step: 33, durSteps: 3, freq: 554.37, vel: 0.85 },
      { step: 36, durSteps: 3, freq: 466.16, vel: 0.88 },
      { step: 39, durSteps: 3, freq: 554.37, vel: 0.86 },
      { step: 42, durSteps: 6, freq: 415.3, vel: 0.92 },
    ],
  },
};

/** AudioBuffer를 16-bit PCM WAV Blob URL로 인코딩합니다. */
function audioBufferToWavBlobUrl(buffer: AudioBuffer): string {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels = Array.from({ length: numChannels }, (_, ch) =>
    buffer.getChannelData(ch),
  );

  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }

  const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

/**
 * 현재 BPM과 정확히 일치하는 4마디 루프 민요 BGM(가야금 뜯기 + 단소/대금 선율 + 거문고 저음)을
 * OfflineAudioContext로 합성해 Tone.Player용 WAV URL을 생성합니다.
 */
async function renderFolkSongWavUrl(
  songId: FolkSongId,
  stepSec: number,
): Promise<string> {
  const melody = FOLK_MELODIES[songId];
  const sampleRate = 22050;
  const durationSec = melody.totalSteps * stepSec;
  const totalSamples = Math.max(1, Math.round(durationSec * sampleRate));

  const offline = new OfflineAudioContext(1, totalSamples, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.72;
  master.connect(offline.destination);

  // 각 멜로디 노트 합성 (전통 가야금 탄현 + 부드러운 관악 배음)
  for (const note of melody.notes) {
    const startSec = note.step * stepSec;
    const durSec = Math.max(0.12, note.durSteps * stepSec * 0.92);
    const vel = note.vel ?? 0.85;

    // 1) 가야금 뜯는 어택음 (Triangle + 2배음)
    const pluckOsc = offline.createOscillator();
    const pluckGain = offline.createGain();
    pluckOsc.type = 'triangle';
    pluckOsc.frequency.setValueAtTime(note.freq, startSec);

    pluckGain.gain.setValueAtTime(0.0001, startSec);
    pluckGain.gain.linearRampToValueAtTime(0.26 * vel, startSec + 0.012);
    pluckGain.gain.exponentialRampToValueAtTime(
      0.0001,
      Math.min(durationSec, startSec + Math.max(0.28, durSec * 1.15)),
    );

    pluckOsc.connect(pluckGain);
    pluckGain.connect(master);
    pluckOsc.start(startSec);
    pluckOsc.stop(Math.min(durationSec, startSec + durSec + 0.15));

    // 2) 부드러운 관악 선율음 (Sine)
    const windOsc = offline.createOscillator();
    const windGain = offline.createGain();
    windOsc.type = 'sine';
    windOsc.frequency.setValueAtTime(note.freq, startSec);

    windGain.gain.setValueAtTime(0.0001, startSec);
    windGain.gain.linearRampToValueAtTime(0.16 * vel, startSec + 0.045);
    windGain.gain.exponentialRampToValueAtTime(
      0.0001,
      Math.min(durationSec, startSec + durSec),
    );

    windOsc.connect(windGain);
    windGain.connect(master);
    windOsc.start(startSec);
    windOsc.stop(Math.min(durationSec, startSec + durSec + 0.05));
  }

  // 마디 첫 박마다 은은한 거문고/저음 드론(Ab2 = 103.83Hz / Eb3 = 155.56Hz) 추가
  const stepsPerMeasure = melody.totalSteps / 4;
  for (let m = 0; m < 4; m += 1) {
    const bassStart = m * stepsPerMeasure * stepSec;
    const bassDur = stepsPerMeasure * stepSec * 0.85;
    const bassFreq = m % 2 === 0 ? 103.83 : 155.56;

    const bassOsc = offline.createOscillator();
    const bassGain = offline.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(bassFreq, bassStart);

    bassGain.gain.setValueAtTime(0.0001, bassStart);
    bassGain.gain.linearRampToValueAtTime(0.16, bassStart + 0.025);
    bassGain.gain.exponentialRampToValueAtTime(
      0.0001,
      Math.min(durationSec, bassStart + bassDur),
    );

    bassOsc.connect(bassGain);
    bassGain.connect(master);
    bassOsc.start(bassStart);
    bassOsc.stop(Math.min(durationSec, bassStart + bassDur + 0.05));
  }

  const renderedBuffer = await offline.startRendering();
  return audioBufferToWavBlobUrl(renderedBuffer);
}

export interface TransportSessionConfig {
  preset: JangdanPreset;
  bpm: number;
  useBgm: boolean;
  bgmVolume: number;
  leadInSec: number;
  onStepTick: (stepIndex: number) => void;
}

/**
 * Tone.Player(민요 BGM 로드) + Tone.Transport(노래 박자 & 게임 틱 동기화) 관리 엔진.
 */
export class FolkTransportEngine {
  private player: Tone.Player | null = null;
  private bgmGain: Tone.Gain | null = null;
  private repeatEventId: number | null = null;
  private objectUrls: string[] = [];

  private ensureBgmGain(initialVolume: number): Tone.Gain {
    if (!this.bgmGain) {
      this.bgmGain = new Tone.Gain(initialVolume).toDestination();
    } else {
      this.bgmGain.gain.value = initialVolume;
    }
    return this.bgmGain;
  }

  setBgmVolume(volume: number): void {
    if (this.bgmGain) {
      this.bgmGain.gain.rampTo(Math.max(0, Math.min(1, volume)), 0.04);
    }
  }

  getTransportElapsedMs(): number {
    return Tone.getTransport().seconds * 1000;
  }

  async startSession(config: TransportSessionConfig): Promise<void> {
    const { preset, bpm, useBgm, bgmVolume, leadInSec, onStepTick } = config;

    await Tone.start();
    this.stopSession();

    const transport = Tone.getTransport();
    transport.cancel(0);
    transport.seconds = 0;
    transport.bpm.value = bpm;

    const stepSec = 60 / bpm / preset.subdivisionsPerBeat;
    const gainNode = this.ensureBgmGain(useBgm ? bgmVolume : 0);

    // 민요 연동형일 경우 Tone.Player로 음원 로드 후 Transport와 동기화
    if (useBgm && preset.folkSong) {
      let bgmUrl = preset.folkSong.bgmUrl;
      if (!bgmUrl) {
        bgmUrl = await renderFolkSongWavUrl(preset.folkSong.id, stepSec);
        this.objectUrls.push(bgmUrl);
      }

      const player = new Tone.Player({
        url: bgmUrl,
        loop: true,
        fadeIn: 0.02,
        fadeOut: 0.04,
      }).connect(gainNode);

      await Tone.loaded();
      player.sync().start(leadInSec);
      this.player = player;
    }

    // Transport 시계에 맞춰 장단 틱(Tick)과 UI 콜백 정확히 동기화
    let stepCursor = 0;
    this.repeatEventId = transport.scheduleRepeat(
      (time) => {
        const currentStep = stepCursor;
        stepCursor += 1;
        Tone.Draw.schedule(() => {
          onStepTick(currentStep);
        }, time);
      },
      stepSec,
      leadInSec,
    );

    transport.start();
  }

  pauseSession(): void {
    const transport = Tone.getTransport();
    if (transport.state === 'started') {
      transport.pause();
    }
  }

  async resumeSession(): Promise<void> {
    await Tone.start();
    const transport = Tone.getTransport();
    if (transport.state !== 'started') {
      transport.start();
    }
  }

  stopSession(): void {
    const transport = Tone.getTransport();

    if (this.repeatEventId !== null) {
      transport.clear(this.repeatEventId);
      this.repeatEventId = null;
    }

    transport.stop();
    transport.cancel(0);
    transport.seconds = 0;

    if (this.player) {
      this.player.unsync();
      this.player.stop();
      this.player.dispose();
      this.player = null;
    }
  }

  dispose(): void {
    this.stopSession();
    if (this.bgmGain) {
      this.bgmGain.dispose();
      this.bgmGain = null;
    }
    for (const url of this.objectUrls) {
      URL.revokeObjectURL(url);
    }
    this.objectUrls = [];
  }
}

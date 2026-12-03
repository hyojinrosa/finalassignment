import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';

interface YTPlayerInstance {
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume?: () => number;
  getDuration?: () => number;
  unMute: () => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No browser window'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to expose YT.Player'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export interface YouTubeAudioPlayerHandle {
  play: (videoId: string, volume01: number) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setVolume: (volume01: number) => void;
  getDuration: () => number;
  fadeOut: (durationMs?: number) => void;
}

interface YouTubeAudioPlayerProps {
  onStatusChange?: (status: 'idle' | 'loading' | 'playing' | 'paused' | 'error') => void;
  onDurationDetected?: (durationSec: number) => void;
}

/**
 * 화면에 노출되지 않는 백그라운드 YouTube IFrame API 오디오 플레이어.
 * - 곡별 YouTube 링크의 Video ID를 스트리밍 재생하며, 일시정지/재개/정지/페이드아웃/음원 길이(getDuration) 조회를 제공합니다.
 */
export const YouTubeAudioPlayer = forwardRef<
  YouTubeAudioPlayerHandle,
  YouTubeAudioPlayerProps
>(function YouTubeAudioPlayer({ onStatusChange, onDurationDetected }, ref) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const isReadyRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const baseVolumeRef = useRef(0.7);
  const pendingActionRef = useRef<{
    videoId: string;
    volume01: number;
    shouldPlay: boolean;
  } | null>(null);
  const activeVideoIdRef = useRef<string | null>(null);
  const reportedDurationForVideoRef = useRef<string | null>(null);

  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  const onDurationDetectedRef = useRef(onDurationDetected);
  onDurationDetectedRef.current = onDurationDetected;

  const clearFadeTimer = () => {
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  };

  const tryReportDuration = (target: YTPlayerInstance, videoId: string | null) => {
    const duration = target.getDuration?.() ?? 0;
    if (duration > 0 && reportedDurationForVideoRef.current !== `${videoId}:${Math.round(duration)}`) {
      reportedDurationForVideoRef.current = `${videoId}:${Math.round(duration)}`;
      onDurationDetectedRef.current?.(duration);
    }
  };

  const ensurePlayer = async (initialVideoId: string) => {
    if (playerRef.current && isReadyRef.current) {
      return playerRef.current;
    }

    const YT = await loadYouTubeIframeApi();
    if (!containerRef.current) {
      throw new Error('YouTube player container missing');
    }

    if (playerRef.current) {
      return playerRef.current;
    }

    await new Promise<void>((resolve) => {
      const mountTarget = document.createElement('div');
      containerRef.current!.innerHTML = '';
      containerRef.current!.appendChild(mountTarget);

      playerRef.current = new YT.Player(mountTarget, {
        width: '200',
        height: '200',
        videoId: initialVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            isReadyRef.current = true;
            activeVideoIdRef.current = initialVideoId;
            const pending = pendingActionRef.current;
            if (pending) {
              ev.target.setVolume(Math.round(pending.volume01 * 100));
              ev.target.unMute();
              if (pending.videoId !== initialVideoId) {
                ev.target.loadVideoById({
                  videoId: pending.videoId,
                  startSeconds: 0,
                });
                activeVideoIdRef.current = pending.videoId;
              }
              if (pending.shouldPlay) {
                ev.target.playVideo();
              } else {
                ev.target.pauseVideo();
              }
            }
            tryReportDuration(ev.target, activeVideoIdRef.current);
            resolve();
          },
          onStateChange: (ev) => {
            if (ev.data === 1 || ev.data === 5) {
              tryReportDuration(ev.target, activeVideoIdRef.current);
            }
            if (ev.data === 1) {
              onStatusChangeRef.current?.('playing');
            } else if (ev.data === 2) {
              onStatusChangeRef.current?.('paused');
            }
          },
          onError: () => {
            onStatusChangeRef.current?.('error');
          },
        },
      });
    });

    return playerRef.current!;
  };

  useImperativeHandle(
    ref,
    () => ({
      play: async (videoId: string, volume01: number) => {
        clearFadeTimer();
        baseVolumeRef.current = volume01;
        reportedDurationForVideoRef.current = null;
        pendingActionRef.current = { videoId, volume01, shouldPlay: true };
        onStatusChangeRef.current?.('loading');
        try {
          const player = await ensurePlayer(videoId);
          if (!pendingActionRef.current?.shouldPlay) {
            return;
          }
          player.setVolume(Math.round(Math.max(0, Math.min(1, volume01)) * 100));
          player.unMute();
          if (activeVideoIdRef.current !== videoId) {
            activeVideoIdRef.current = videoId;
            player.loadVideoById({ videoId, startSeconds: 0 });
          } else {
            player.seekTo(0, true);
            player.playVideo();
          }
          tryReportDuration(player, videoId);
          onStatusChangeRef.current?.('playing');
        } catch {
          onStatusChangeRef.current?.('error');
        }
      },
      pause: () => {
        clearFadeTimer();
        if (pendingActionRef.current) {
          pendingActionRef.current.shouldPlay = false;
        }
        try {
          if (playerRef.current && isReadyRef.current) {
            playerRef.current.pauseVideo();
          }
          onStatusChangeRef.current?.('paused');
        } catch {
          // ignore
        }
      },
      resume: () => {
        clearFadeTimer();
        if (pendingActionRef.current) {
          pendingActionRef.current.shouldPlay = true;
        }
        try {
          if (playerRef.current && isReadyRef.current) {
            playerRef.current.unMute();
            playerRef.current.setVolume(
              Math.round(Math.max(0, Math.min(1, baseVolumeRef.current)) * 100),
            );
            playerRef.current.playVideo();
            onStatusChangeRef.current?.('playing');
          }
        } catch {
          onStatusChangeRef.current?.('error');
        }
      },
      stop: () => {
        clearFadeTimer();
        pendingActionRef.current = null;
        reportedDurationForVideoRef.current = null;
        try {
          if (playerRef.current && isReadyRef.current) {
            playerRef.current.stopVideo();
          }
        } catch {
          // ignore
        }
        onStatusChangeRef.current?.('idle');
      },
      setVolume: (volume01: number) => {
        baseVolumeRef.current = volume01;
        if (pendingActionRef.current) {
          pendingActionRef.current.volume01 = volume01;
        }
        try {
          if (playerRef.current && isReadyRef.current) {
            playerRef.current.setVolume(
              Math.round(Math.max(0, Math.min(1, volume01)) * 100),
            );
          }
        } catch {
          // ignore
        }
      },
      getDuration: () => {
        try {
          if (playerRef.current && isReadyRef.current) {
            return playerRef.current.getDuration?.() ?? 0;
          }
        } catch {
          // ignore
        }
        return 0;
      },
      fadeOut: (durationMs = 2800) => {
        clearFadeTimer();
        if (!playerRef.current || !isReadyRef.current) return;
        const player = playerRef.current;
        const startVol = Math.round(
          Math.max(0, Math.min(1, baseVolumeRef.current)) * 100,
        );
        if (startVol <= 0) return;

        const steps = Math.max(8, Math.round(durationMs / 80));
        let currentStep = 0;
        fadeTimerRef.current = window.setInterval(() => {
          currentStep += 1;
          const ratio = Math.max(0, 1 - currentStep / steps);
          try {
            player.setVolume(Math.round(startVol * ratio));
          } catch {
            // ignore
          }
          if (currentStep >= steps) {
            clearFadeTimer();
          }
        }, 80);
      },
    }),
    [],
  );

  useEffect(() => {
    return () => {
      clearFadeTimer();
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
      isReadyRef.current = false;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed -left-[9999px] -top-[9999px] h-[200px] w-[200px] opacity-0"
    />
  );
});

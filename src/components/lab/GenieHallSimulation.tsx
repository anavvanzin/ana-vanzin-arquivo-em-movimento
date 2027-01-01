import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Compass, Loader2, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { ATLAS_ENTRIES } from '../../data/atlasCatalog';

type MovementKey =
  | 'key_w'
  | 'key_a'
  | 'key_s'
  | 'key_d'
  | 'arrow_up'
  | 'arrow_down'
  | 'arrow_left'
  | 'arrow_right';

const KEY_MAP: Record<string, MovementKey> = {
  w: 'key_w',
  a: 'key_a',
  s: 'key_s',
  d: 'key_d',
  arrowup: 'arrow_up',
  arrowdown: 'arrow_down',
  arrowleft: 'arrow_left',
  arrowright: 'arrow_right',
};

const WORLD_PROMPT =
  'Continuous first-person point-of-view walk through the monumental 19th-century marble staircase hall of Palácio Cruz e Sousa in Florianópolis, Brazil, slowly gliding forward from the arched stone entrance toward a patinated cast-iron neoclassical bust of Marianne–République on a stone pedestal at the foot of the stairs. Warm afternoon coastal daylight streams through tall arched colonial windows onto polished checkered limestone floors, carved plaster stucco moldings, and dark rosewood balustrades. Physical contact Foley only: soft leather footsteps echoing across marble, subtle hall ambience; no music soundtrack, no hum, no drone, no camera cuts.';

const PROMPT_NUDGES = [
  {
    id: 'approach',
    label: 'Approach the bust',
    text: 'Walk steadily closer to the patinated cast-iron bust of Marianne–République on its stone pedestal at the foot of the staircase, revealing crisp metallic drapery and the Phrygian cap.',
  },
  {
    id: 'ceiling',
    label: 'Look up at stucco ceiling',
    text: 'Slowly tilt gaze upward toward the tall neoclassical arched windows, ornate white plaster stucco ceiling moldings, and warm sunlit dust motes.',
  },
  {
    id: 'afternoon',
    label: 'Warm afternoon light',
    text: 'Shift the sunlight streaming through the palace windows into rich golden late-afternoon light casting long architectural shadows across the marble staircase.',
  },
  {
    id: 'entrance',
    label: 'Step back to entrance',
    text: 'Step backward gently toward the wide arched entrance doorway to frame the full symmetry of the marble staircase and the republican bust below.',
  },
];

const SESSION_CAP_SECONDS = 120;

interface GenieHallSimulationProps {
  onNotify: (msg: string) => void;
}

interface LiveSessionLike {
  transport: { setVideoElement: (el: HTMLVideoElement) => void };
  receive: () => AsyncIterable<{ event_type?: string; error?: { message?: string } }>;
  send: (payload: unknown) => Promise<void>;
  complete: () => Promise<void>;
  detach: () => void;
}

async function encodeSeedImageUnder45Kb(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = 640;
        const h = 360;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const imgRatio = img.width / Math.max(1, img.height);
        const targetRatio = w / h;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (imgRatio > targetRatio) {
          sw = img.height * targetRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / targetRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

        for (const quality of [0.68, 0.56, 0.44, 0.34]) {
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1] || '';
          const approxBytes = Math.floor((base64.length * 3) / 4);
          if (approxBytes < 43_000) {
            resolve(base64);
            return;
          }
        }
        resolve(null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function GenieHallSimulation({ onNotify }: GenieHallSimulationProps) {
  const bustPlate = useMemo(
    () => ATLAS_ENTRIES.find((e) => e.id === 'busto-palacio-1906') || ATLAS_ENTRIES[0],
    []
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<LiveSessionLike | null>(null);
  const endedPromiseRef = useRef<Promise<void> | null>(null);
  const heldKeysRef = useRef<Set<MovementKey>>(new Set());
  const cooldownUntilRef = useRef<number>(0);
  const steeringRef = useRef<boolean>(false);
  const isStoppingRef = useRef<boolean>(false);

  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'ended'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(SESSION_CAP_SECONDS);
  const [muted, setMuted] = useState<boolean>(false);
  const [activeNudgeId, setActiveNudgeId] = useState<string | null>(null);
  const [cooldownActive, setCooldownActive] = useState<boolean>(false);

  const sendKey = useCallback(async (action: 'key_down' | 'key_up', input: MovementKey) => {
    const sess = sessionRef.current;
    if (!sess) return;
    try {
      await sess.send({ event_type: 'user_action', action, input });
    } catch {
      // Ignore send errors during teardown
    }
  }, []);

  const releaseAllKeys = useCallback(() => {
    heldKeysRef.current.forEach((key) => {
      void sendKey('key_up', key);
    });
    heldKeysRef.current.clear();
  }, [sendKey]);

  const stopSession = useCallback(
    async (nextStatus: 'idle' | 'ended' = 'ended') => {
      if (isStoppingRef.current) return;
      isStoppingRef.current = true;
      releaseAllKeys();

      const sess = sessionRef.current;
      sessionRef.current = null;
      if (sess) {
        try {
          await sess.complete();
          if (endedPromiseRef.current) {
            await Promise.race([
              endedPromiseRef.current,
              new Promise((resolve) => setTimeout(resolve, 1500)),
            ]);
          }
        } catch {
          try {
            sess.detach();
          } catch {
            // Already closed
          }
        }
      }
      endedPromiseRef.current = null;
      setStatus(nextStatus);
      setActiveNudgeId(null);
      isStoppingRef.current = false;
    },
    [releaseAllKeys]
  );

  const startSession = async () => {
    if (status === 'connecting' || status === 'live') return;
    setError(null);
    setStatus('connecting');
    setRemainingSeconds(SESSION_CAP_SECONDS);

    try {
      const resp = await fetch('/api/lab/genie/session', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || `Failed to create Genie 4 session (${resp.status}).`);
      }

      const { interactionId, authToken } = data as {
        interactionId: string;
        authToken: string;
      };
      if (!interactionId || !authToken) {
        throw new Error('Server did not return valid Genie 4 session credentials.');
      }

      const seedJpegBase64 = await encodeSeedImageUnder45Kb(bustPlate.imageSrc);

      const clientAi = new GoogleGenAI({
        apiKey: authToken,
        apiVersion: 'v1beta',
      });

      const session = (await clientAi.interactions.connect(interactionId, {
        transport: 'webrtc',
      } as never)) as unknown as LiveSessionLike;

      sessionRef.current = session;
      if (videoRef.current) {
        session.transport.setVideoElement(videoRef.current);
      }

      endedPromiseRef.current = (async () => {
        try {
          for await (const event of session.receive()) {
            if (event.event_type === 'error') {
              setError(event.error?.message || 'Genie 4 session error.');
            } else if (event.event_type === 'interaction.completed') {
              setStatus('ended');
              sessionRef.current = null;
            }
          }
        } catch (err) {
          if (sessionRef.current) {
            setError(err instanceof Error ? err.message : String(err));
            setStatus('ended');
            sessionRef.current = null;
          }
        }
      })();

      const setupPayload: Record<string, unknown> = {
        event_type: 'world_setup',
        world_prompt: { text: WORLD_PROMPT },
      };
      if (seedJpegBase64) {
        setupPayload.reference_image = {
          mime_type: 'image/jpeg',
          data: seedJpegBase64,
        };
      }

      await session.send(setupPayload);
      setStatus('live');
      onNotify('Historical Hall live. Use WASD or Arrow keys to move; Esc stops.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start Genie 4 historical hall simulation.'
      );
      await stopSession('idle');
    }
  };

  const steerWorld = async (nudgeId: string, text: string) => {
    const sess = sessionRef.current;
    if (!sess || status !== 'live' || steeringRef.current) return;
    if (Date.now() < cooldownUntilRef.current) return;

    steeringRef.current = true;
    setActiveNudgeId(nudgeId);
    setCooldownActive(true);
    cooldownUntilRef.current = Date.now() + 2000;

    try {
      for (let i = 0; i < 10; i++) {
        if (!sessionRef.current) break;
        await sessionRef.current.send(text);
        await new Promise((r) => setTimeout(r, 150));
      }
    } catch {
      // Ignore steering errors during teardown
    } finally {
      steeringRef.current = false;
      setActiveNudgeId(null);
      window.setTimeout(() => {
        if (Date.now() >= cooldownUntilRef.current) {
          setCooldownActive(false);
        }
      }, 2100);
    }
  };

  useEffect(() => {
    if (status !== 'live') return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          void stopSession('ended');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, stopSession]);

  useEffect(() => {
    if (status !== 'live') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        void stopSession('ended');
        return;
      }
      if (e.repeat) return;
      const mapped = KEY_MAP[e.key.toLowerCase()];
      if (!mapped) return;
      e.preventDefault();
      if (!heldKeysRef.current.has(mapped)) {
        heldKeysRef.current.add(mapped);
        void sendKey('key_down', mapped);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = KEY_MAP[e.key.toLowerCase()];
      if (!mapped) return;
      if (heldKeysRef.current.has(mapped)) {
        heldKeysRef.current.delete(mapped);
        void sendKey('key_up', mapped);
      }
    };

    const onBlur = () => releaseAllKeys();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [releaseAllKeys, sendKey, status, stopSession]);

  useEffect(() => {
    return () => {
      void stopSession('ended');
    };
  }, [stopSession]);

  const mins = Math.floor(remainingSeconds / 60);
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f] dark:text-[#e5988b]">
            Palácio Cruz e Sousa · Genie 4 Live World (720p · 24 fps)
          </p>
          <p className="text-xs text-[#1c1c1c]/70 dark:text-[#f2efeb]/75">
            Walkable reconstruction seeded from <span className="font-mono">{bustPlate.accessionCode}</span>. Max session length is 120 seconds with no resumption.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status === 'live' && (
            <>
              <span className="font-mono text-xs tabular-nums px-2.5 py-1.5 border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 text-[#1c1c1c] dark:text-[#f2efeb]">
                {mins}:{secs}
              </span>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute simulation audio' : 'Mute simulation audio'}
                className="p-2 min-h-[40px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => void stopSession('ended')}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-[0.1em] hover:opacity-90"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Session</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="relative w-full aspect-[16/9] bg-[#141312] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/35 overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className={`w-full h-full object-cover ${status === 'live' ? 'block' : 'hidden'}`}
        />

        {status !== 'live' && (
          <div className="relative w-full h-full">
            <img
              src={bustPlate.imageSrc}
              alt={bustPlate.imageAlt}
              className="w-full h-full object-cover opacity-50"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#12100e]/90 via-[#12100e]/45 to-[#12100e]/35 flex flex-col items-center justify-center text-center px-6 space-y-4">
              <Compass className="w-8 h-8 text-[#f2efeb]/80" />
              <div className="space-y-1.5 max-w-lg">
                <h3 className="font-serif text-2xl sm:text-3xl text-[#f2efeb]">
                  {status === 'connecting'
                    ? 'Connecting to Genie 4…'
                    : status === 'ended'
                    ? 'Session ended'
                    : 'Enter the Staircase Hall'}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[#f2efeb]/75">
                  {status === 'connecting'
                    ? 'Minting ephemeral auth token and establishing WebRTC world stream.'
                    : 'Interactive historical reconstruction inspired by the Palácio Cruz e Sousa staircase hall. Use W/A/S/D or Arrow keys to walk and turn, and Esc to exit.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void startSession()}
                disabled={status === 'connecting'}
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] bg-[#f2efeb] text-[#141312] hover:bg-[#e5988b] disabled:opacity-60 font-mono text-[11px] uppercase tracking-[0.12em] font-bold transition-colors"
              >
                {status === 'connecting' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Initializing…</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{status === 'ended' ? 'Start New Session' : 'Enter Hall'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 border border-[#7e2a1f] dark:border-[#e5988b] bg-[#7e2a1f]/5 dark:bg-[#e5988b]/10 text-xs text-[#7e2a1f] dark:text-[#f3b8ad]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#1c1c1c]/15 dark:border-[#f2efeb]/20">
        <div className="flex flex-wrap items-center gap-2">
          {PROMPT_NUDGES.map((nudge) => (
            <button
              key={nudge.id}
              type="button"
              onClick={() => void steerWorld(nudge.id, nudge.text)}
              disabled={status !== 'live' || cooldownActive}
              className={`px-3 py-2 min-h-[38px] border font-mono text-[10px] uppercase tracking-wider transition-colors disabled:opacity-40 whitespace-nowrap ${
                activeNudgeId === nudge.id
                  ? 'bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] border-[#7e2a1f] dark:border-[#e5988b]'
                  : 'border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]'
              }`}
            >
              {nudge.label}
            </button>
          ))}
        </div>

        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65 shrink-0">
          WASD / Arrows move · Esc stops billing
        </span>
      </div>
    </div>
  );
}

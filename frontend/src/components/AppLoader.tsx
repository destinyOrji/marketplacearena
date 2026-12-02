/**
 * AppLoader + MinSuspense
 *
 * AppLoader    — full-screen branded splash screen shown during route loading
 * MinSuspense  — wraps React Suspense and guarantees the loader stays visible
 *               for at least MIN_MS milliseconds, even if the chunk loads faster.
 */
import React, {
  useEffect, useState, useRef, Suspense, ReactNode, useCallback,
} from 'react';
import logo from '../logo.png';

const MIN_MS = 2200; // minimum loader display time

// ── Animated progress bar value ───────────────────────────────────────────────
const useProgress = (durationMs: number) => {
  const [p, setP] = useState(0);
  useEffect(() => {
    const steps = [5, 15, 28, 42, 56, 68, 79, 88, 94, 98];
    const delay = durationMs / (steps.length + 1);
    let i = 0;
    const id = setInterval(() => {
      if (i < steps.length) { setP(steps[i]); i++; }
      else { clearInterval(id); }
    }, delay);
    return () => clearInterval(id);
  }, [durationMs]);
  return p;
};

// ── Splash loader UI ──────────────────────────────────────────────────────────
const AppLoader: React.FC<{ fadeOut?: boolean }> = ({ fadeOut = false }) => {
  const progress = useProgress(MIN_MS);

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white select-none"
      style={{
        transition: 'opacity 0.4s ease',
        opacity: fadeOut ? 0 : 1,
        pointerEvents: fadeOut ? 'none' : 'auto',
      }}
    >
      {/* Background grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(rgba(37,99,235,0.04) 1px,transparent 1px),' +
            'linear-gradient(to right,rgba(37,99,235,0.04) 1px,transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative flex flex-col items-center gap-8 px-8 z-10">

        {/* Logo with animated rings */}
        <div className="relative flex items-center justify-center">
          {/* Outer slow ping */}
          <div
            className="absolute rounded-full border border-blue-200"
            style={{
              width: 160, height: 160,
              animation: 'ping 2.5s cubic-bezier(0,0,0.2,1) infinite',
              opacity: 0.25,
            }}
          />
          {/* Inner pulse */}
          <div
            className="absolute rounded-full border border-blue-300"
            style={{ width: 128, height: 128, animation: 'pulse 1.8s ease-in-out infinite' }}
          />
          {/* Logo card */}
          <div className="relative w-24 h-24 rounded-2xl bg-white shadow-2xl shadow-blue-100/60 flex items-center justify-center border border-gray-100 z-10">
            <img
              src={logo}
              alt="Health Market Arena"
              className="w-16 h-16 object-contain"
              style={{ animation: 'pulse 2s ease-in-out infinite' }}
            />
          </div>
        </div>

        {/* Name + tagline */}
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Health Market Arena
          </h1>
          <p className="text-sm text-gray-400 mt-1 font-medium">
            Your health, our marketplace
          </p>
        </div>

        {/* Progress bar + dots */}
        <div className="w-64 space-y-3">
          <div className="relative h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
            {/* Shimmer */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'linear-gradient(90deg,transparent 0%,rgba(255,255,255,0.6) 50%,transparent 100%)',
                backgroundSize: '200% 100%',
                animation: 'shimmer 1.5s infinite',
              }}
            />
            {/* Fill */}
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress}%`,
                background: 'linear-gradient(90deg,#3b82f6,#2563eb)',
                transition: `width ${MIN_MS / 11}ms ease-out`,
              }}
            />
          </div>

          {/* Bouncing dots */}
          <div className="flex items-center justify-center gap-2">
            {[0, 1, 2].map(i => (
              <div
                key={i}
                className="w-2 h-2 bg-blue-400 rounded-full"
                style={{
                  animation: `bounce 1s ease-in-out infinite`,
                  animationDelay: `${i * 160}ms`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <p className="absolute bottom-6 text-xs text-gray-300 tracking-wide">
        © {new Date().getFullYear()} Health Market Arena
      </p>

      {/* Shimmer keyframe */}
      <style>{`
        @keyframes shimmer {
          0%   { background-position: -200% 0; }
          100% { background-position:  200% 0; }
        }
      `}</style>
    </div>
  );
};

// ── MinSuspense: Suspense that holds the loader for MIN_MS ────────────────────
interface MinSuspenseProps { children: ReactNode; }

export const MinSuspense: React.FC<MinSuspenseProps> = ({ children }) => {
  const [loading,  setLoading]  = useState(true);
  const [fadeOut,  setFadeOut]  = useState(false);
  const startTime               = useRef(Date.now());

  const handleChunkLoaded = useCallback(() => {
    const elapsed   = Date.now() - startTime.current;
    const remaining = Math.max(0, MIN_MS - elapsed);
    // Start fade-out, then hide after transition
    setTimeout(() => setFadeOut(true),  remaining);
    setTimeout(() => setLoading(false), remaining + 420);
  }, []);

  return (
    <>
      {loading && <AppLoader fadeOut={fadeOut} />}
      <Suspense fallback={<ChunkWatcher onLoaded={handleChunkLoaded} />}>
        <ChunkReady onLoaded={handleChunkLoaded}>{children}</ChunkReady>
      </Suspense>
    </>
  );
};

// Renders inside Suspense as the fallback — fires onLoaded immediately
const ChunkWatcher: React.FC<{ onLoaded: () => void }> = ({ onLoaded }) => {
  const fired = useRef(false);
  useEffect(() => {
    if (!fired.current) { fired.current = true; onLoaded(); }
  }, [onLoaded]);
  return null;
};

// Renders when the lazy chunk has resolved — fires onLoaded
const ChunkReady: React.FC<{ onLoaded: () => void; children: ReactNode }> = ({ onLoaded, children }) => {
  const fired = useRef(false);
  useEffect(() => {
    if (!fired.current) { fired.current = true; onLoaded(); }
  }, [onLoaded]);
  return <>{children}</>;
};

export default AppLoader;

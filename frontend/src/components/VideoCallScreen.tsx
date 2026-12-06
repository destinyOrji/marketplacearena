/**
 * VideoCallScreen — powered by Jitsi Meet
 *
 * Uses the Jitsi Meet External API loaded from meet.jit.si.
 * Free, no API key, no billing required.
 *
 * Modes:
 *   video_call  — camera + audio
 *   phone_call  — audio only (startWithVideoMuted)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';

declare global {
  interface Window {
    JitsiMeetExternalAPI: any;
  }
}

export interface VideoCallScreenProps {
  appointmentId:     string;
  roomUrl:           string;   // full URL e.g. https://meet.jit.si/hma-xxx
  roomName?:         string;   // e.g. hma-xxx  (derived from roomUrl if omitted)
  jitsiDomain?:      string;   // defaults to meet.jit.si
  callMode:          'video_call' | 'phone_call';
  displayName:       string;
  remoteDisplayName: string;
  remoteInitial:     string;
  serviceTitle?:     string;
  onEnd:             () => void;
}

// ─── Elapsed timer ─────────────────────────────────────────────────────────────
const useElapsed = (running: boolean) => {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setS(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// ─── Load Jitsi external API script once ───────────────────────────────────────
const loadJitsiScript = (domain: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (window.JitsiMeetExternalAPI) { resolve(); return; }
    const existing = document.getElementById('jitsi-api-script');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      return;
    }
    const script   = document.createElement('script');
    script.id      = 'jitsi-api-script';
    script.src     = `https://${domain}/external_api.js`;
    script.async   = true;
    script.onload  = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Jitsi API'));
    document.head.appendChild(script);
  });
};

// ─── Main component ────────────────────────────────────────────────────────────
const VideoCallScreen: React.FC<VideoCallScreenProps> = ({
  roomUrl,
  roomName,
  jitsiDomain = 'meet.jit.si',
  callMode,
  displayName,
  remoteDisplayName,
  remoteInitial,
  serviceTitle,
  onEnd,
}) => {
  const isPhone  = callMode === 'phone_call';
  const domain   = jitsiDomain || 'meet.jit.si';

  // Derive room name from URL if not provided
  const room = roomName || roomUrl.split('/').pop() || 'hma-call';

  const containerRef            = useRef<HTMLDivElement>(null);
  const apiRef                  = useRef<any>(null);
  const [phase, setPhase]       = useState<'connecting' | 'connected' | 'ended'>('connecting');
  const [ended, setEnded]       = useState(false);
  const elapsed                 = useElapsed(phase === 'connected');

  // ── Init Jitsi ─────────────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;

    loadJitsiScript(domain)
      .then(() => {
        if (!mounted || !containerRef.current || apiRef.current) return;

        const api = new window.JitsiMeetExternalAPI(domain, {
          roomName: room,
          parentNode: containerRef.current,
          width:   '100%',
          height:  '100%',
          userInfo: { displayName },
          configOverwrite: {
            startWithVideoMuted:      isPhone,
            startWithAudioMuted:      false,
            disableDeepLinking:       true,
            enableWelcomePage:        false,
            prejoinPageEnabled:       false,
            disableInviteFunctions:   true,
            disableProfile:           false,
            hideConferenceSubject:    true,
            hideConferenceTimer:      false,
            toolbarButtons: isPhone
              ? ['microphone', 'hangup', 'chat', 'tileview']
              : ['microphone', 'camera', 'hangup', 'chat', 'tileview', 'fullscreen'],
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK:         false,
            SHOW_BRAND_WATERMARK:         false,
            SHOW_POWERED_BY:              false,
            DISPLAY_WELCOME_PAGE_CONTENT: false,
            TOOLBAR_ALWAYS_VISIBLE:       true,
            MOBILE_APP_PROMO:             false,
          },
        });

        apiRef.current = api;

        api.addEventListener('videoConferenceJoined', () => {
          if (mounted) setPhase('connected');
        });

        api.addEventListener('videoConferenceLeft', () => {
          if (mounted) handleEnd();
        });

        api.addEventListener('readyToClose', () => {
          if (mounted) handleEnd();
        });

        // Fallback: mark connected after 4s
        setTimeout(() => {
          if (mounted && phase === 'connecting') setPhase('connected');
        }, 4000);
      })
      .catch(err => {
        console.error('Jitsi load error:', err);
        if (mounted) setPhase('connected'); // still show iframe
      });

    return () => {
      mounted = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── End call ───────────────────────────────────────────────────────────────
  const handleEnd = useCallback(() => {
    if (ended) return;
    setEnded(true);
    setPhase('ended');
    try { apiRef.current?.executeCommand('hangup'); } catch {}
    setTimeout(() => {
      try { apiRef.current?.dispose(); } catch {}
      onEnd();
    }, 1200);
  }, [ended, onEnd]);

  return (
    <div className="fixed inset-0 bg-gray-950 flex flex-col overflow-hidden">

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3
                      bg-gray-950/90 backdrop-blur-sm border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold
                           text-white text-sm flex-shrink-0 ${
            isPhone
              ? 'bg-gradient-to-br from-green-500 to-emerald-600'
              : 'bg-gradient-to-br from-blue-500 to-indigo-600'
          }`}>
            {remoteInitial}
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-tight">{remoteDisplayName}</p>
            {serviceTitle && <p className="text-white/50 text-xs">{serviceTitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
            isPhone ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'
          }`}>
            {isPhone ? '📞 Phone Call' : '📹 Video Call'}
          </span>

          {phase === 'connected' && (
            <span className="text-white/60 text-xs font-mono bg-white/10 px-2 py-1 rounded-full">
              {elapsed}
            </span>
          )}
          {phase === 'connecting' && (
            <span className="text-white/50 text-xs animate-pulse">Connecting…</span>
          )}

          <div className="hidden sm:flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-full">
            <svg className="w-3 h-3 text-green-400" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd"
                d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                clipRule="evenodd" />
            </svg>
            <span className="text-white/60 text-xs">Encrypted</span>
          </div>
        </div>
      </div>

      {/* ── Jitsi container ─────────────────────────────────────────────── */}
      <div className="flex-1 relative">

        {/* Connecting overlay */}
        {phase === 'connecting' && (
          <div className="absolute inset-0 z-10 bg-gray-950 flex flex-col items-center justify-center gap-5">
            <div className="relative">
              <div className="absolute w-32 h-32 rounded-full bg-white/5 animate-ping"
                   style={{ animationDuration: '2s' }} />
              <div className={`w-24 h-24 rounded-full flex items-center justify-center shadow-2xl
                               ring-4 ring-white/20 z-10 relative ${
                isPhone
                  ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                  : 'bg-gradient-to-br from-blue-500 to-indigo-600'
              }`}>
                <span className="text-white font-bold text-4xl">{remoteInitial}</span>
              </div>
            </div>
            <div className="text-center">
              <p className="text-white text-xl font-bold">{remoteDisplayName}</p>
              {serviceTitle && <p className="text-white/50 text-sm mt-1">{serviceTitle}</p>}
              <p className="text-white/40 text-sm mt-3 animate-pulse">
                {isPhone ? 'Starting audio call…' : 'Starting video call…'}
              </p>
            </div>
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent mt-2" />
          </div>
        )}

        {/* Jitsi mounts here */}
        <div ref={containerRef} className="w-full h-full" />
      </div>

      {/* ── End call button ──────────────────────────────────────────────── */}
      {!ended && (
        <div className="relative z-20 flex justify-center py-4
                        bg-gray-950/90 backdrop-blur-sm border-t border-white/10 flex-shrink-0">
          <button
            onClick={handleEnd}
            className="flex items-center gap-2 px-8 py-3 bg-red-600 hover:bg-red-700
                       active:scale-95 text-white font-semibold rounded-full
                       shadow-lg shadow-red-600/30 transition-all"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15
                   15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0
                   00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1
                   1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
            </svg>
            End Call
          </button>
        </div>
      )}

      {/* ── Call ended overlay ───────────────────────────────────────────── */}
      {phase === 'ended' && (
        <div className="absolute inset-0 z-30 bg-gray-950/95 flex items-center justify-center">
          <div className="text-center">
            <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center
                            mx-auto mb-4 ring-2 ring-red-500/40">
              <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15
                     15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0
                     00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1
                     1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
              </svg>
            </div>
            <p className="text-white text-xl font-bold">Call Ended</p>
            <p className="text-white/50 text-sm mt-1">Duration: {elapsed}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoCallScreen;

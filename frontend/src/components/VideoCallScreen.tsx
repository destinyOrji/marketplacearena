/**
 * VideoCallScreen — Jitsi Meet via iFrame API
 *
 * Uses the official Jitsi iFrame API (loaded from meet.jit.si/external_api.js).
 * This is the ONLY reliable way to:
 *   - Skip the prejoin page on all devices including mobile
 *   - Auto-join with a display name
 *   - Hide Jitsi toolbar / watermarks
 *   - Detect when the remote party leaves
 *
 * BUILD CACHE BUSTER: v7
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const JITSI_DOMAIN = 'meet.jit.si';

const getToken = () =>
  localStorage.getItem('professionalToken') ||
  localStorage.getItem('gymPhysioToken')     ||
  localStorage.getItem('hospitalToken')      ||
  localStorage.getItem('ambulanceToken')     ||
  localStorage.getItem('authToken')          ||
  localStorage.getItem('token')              ||
  '';

declare global {
  interface Window { JitsiMeetExternalAPI: any; }
}

export interface VideoCallScreenProps {
  appointmentId:     string;
  roomUrl:           string;
  roomName?:         string;
  jitsiDomain?:      string;
  callMode:          'video_call' | 'phone_call';
  displayName:       string;
  remoteDisplayName: string;
  remoteInitial:     string;
  serviceTitle?:     string;
  onEnd:             () => void;
}

const useElapsed = (running: boolean) => {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setS(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return `${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`;
};

const VideoCallScreen: React.FC<VideoCallScreenProps> = ({
  appointmentId,
  roomName,
  jitsiDomain = JITSI_DOMAIN,
  callMode,
  displayName,
  remoteDisplayName,
  remoteInitial,
  serviceTitle,
  onEnd,
}) => {
  const isPhone   = callMode === 'phone_call';
  const domain    = jitsiDomain || JITSI_DOMAIN;
  const room      = roomName || `hma-${appointmentId}`;

  const containerRef          = useRef<HTMLDivElement>(null);
  const apiRef                = useRef<any>(null);
  const pollRef               = useRef<ReturnType<typeof setInterval> | null>(null);
  const endedRef              = useRef(false);
  const [phase, setPhase]     = useState<'loading' | 'connecting' | 'connected' | 'ended'>('loading');
  const elapsed               = useElapsed(phase === 'connected');

  // ── End call ───────────────────────────────────────────────────────────────
  const handleEnd = useCallback((remote = false) => {
    if (endedRef.current) return;
    endedRef.current = true;
    setPhase('ended');
    if (pollRef.current) clearInterval(pollRef.current);

    try { apiRef.current?.executeCommand('hangup'); } catch {}
    setTimeout(() => { try { apiRef.current?.dispose(); } catch {} }, 500);

    if (!remote) {
      fetch(`${API_URL}/calls/room/${appointmentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      }).catch(() => {});
    }
    setTimeout(onEnd, 2000);
  }, [appointmentId, onEnd]);

  // ── Load Jitsi External API script then init ───────────────────────────────
  useEffect(() => {
    let mounted = true;

    const init = () => {
      if (!mounted || !containerRef.current || apiRef.current) return;

      setPhase('connecting');

      const api = new window.JitsiMeetExternalAPI(domain, {
        roomName:   room,
        parentNode: containerRef.current,
        width:      '100%',
        height:     '100%',
        userInfo:   { displayName },
        configOverwrite: {
          prejoinPageEnabled:         false,   // skip prejoin on ALL devices
          startWithVideoMuted:        isPhone,
          startWithAudioMuted:        false,
          disableDeepLinking:         true,
          enableWelcomePage:          false,
          disableInviteFunctions:     true,
          hideConferenceSubject:      true,
          disableThirdPartyRequests:  true,
          // Show only mic + hangup (phone) or mic + cam + hangup (video)
          // We hide hangup in toolbar since we have our own End Call button
          toolbarButtons: isPhone
            ? ['microphone', 'chat']
            : ['microphone', 'camera', 'chat', 'tileview'],
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK:         false,
          SHOW_BRAND_WATERMARK:         false,
          SHOW_POWERED_BY:              false,
          MOBILE_APP_PROMO:             false,
          TOOLBAR_ALWAYS_VISIBLE:       true,
          DISPLAY_WELCOME_PAGE_CONTENT: false,
          GENERATE_ROOMNAMES_ON_WELCOME_PAGE: false,
        },
      });

      apiRef.current = api;

      api.addEventListener('videoConferenceJoined', () => {
        if (mounted) setPhase('connected');
      });

      // Don't use participantLeft — fires unreliably on phone/audio calls
      // and can trigger false end-call. Backend poll handles remote-end detection.

      api.addEventListener('videoConferenceLeft', () => {
        // Only fire if WE navigated away inside Jitsi (e.g. user pressed Jitsi's own leave btn)
        if (mounted) handleEnd(false);
      });

      api.addEventListener('readyToClose', () => {
        if (mounted) handleEnd(false);
      });
    };

    if (window.JitsiMeetExternalAPI) {
      init();
    } else {
      const existing = document.getElementById('jitsi-external-api');
      if (existing) {
        existing.addEventListener('load', init);
      } else {
        const script    = document.createElement('script');
        script.id       = 'jitsi-external-api';
        script.src      = `https://${domain}/external_api.js`;
        script.async    = true;
        script.onload   = init;
        script.onerror  = () => {
          // Script failed — fall back to plain iframe
          if (mounted && containerRef.current) {
            containerRef.current.innerHTML = `
              <iframe
                src="https://${domain}/${room}#config.prejoinPageEnabled=false&config.startWithVideoMuted=${isPhone}&userInfo.displayName=${encodeURIComponent(displayName)}"
                allow="camera; microphone; autoplay; fullscreen"
                style="width:100%;height:100%;border:none"
              ></iframe>`;
            setPhase('connected');
          }
        };
        document.head.appendChild(script);
      }
    }

    // Fallback: mark connected after 8s
    const fallback = setTimeout(() => {
      if (mounted && (phase === 'connecting' || phase === 'loading')) setPhase('connected');
    }, 8000);

    return () => {
      mounted = false;
      clearTimeout(fallback);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Poll backend for remote end — starts immediately, every 3s ───────────
  useEffect(() => {
    if (phase === 'ended') return;

    const doPoll = async () => {
      if (endedRef.current) return;
      try {
        const res  = await fetch(`${API_URL}/calls/room/${appointmentId}/status`, {
          headers: { Authorization: `Bearer ${getToken()}` },
        });
        if (!res.ok) return;
        const json = await res.json();
        // active: false means the other party (or we) already ended the room
        if (json.data?.active === false && !endedRef.current) {
          handleEnd(true);
        }
      } catch {}
    };

    // Poll immediately once, then every 3s
    doPoll();
    pollRef.current = setInterval(doPoll, 3000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [phase, appointmentId, handleEnd]);

  return (
    <div className="fixed inset-0 bg-gray-950 flex flex-col overflow-hidden" style={{ zIndex: 9000 }}>

      {/* Top bar */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-2
                      bg-gray-950 border-b border-white/10" style={{ zIndex: 9001 }}>
        {/* Remote */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold
                           text-white text-xs flex-shrink-0 ${
            isPhone ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                    : 'bg-gradient-to-br from-blue-500 to-indigo-600'
          }`}>{remoteInitial}</div>
          <div className="min-w-0">
            <p className="text-white font-semibold text-xs leading-tight truncate">{remoteDisplayName}</p>
            {serviceTitle && <p className="text-white/40 text-xs truncate">{serviceTitle}</p>}
          </div>
        </div>

        {/* Centre */}
        <div className="flex flex-col items-center px-2 flex-shrink-0">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
            isPhone ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'
          }`}>{isPhone ? '📞 Phone' : '📹 Video'}</span>
          {phase === 'connected' && (
            <span className="text-white/50 text-xs font-mono tabular-nums mt-0.5">{elapsed}</span>
          )}
          {(phase === 'connecting' || phase === 'loading') && (
            <span className="text-white/40 text-xs animate-pulse mt-0.5">connecting…</span>
          )}
        </div>

        {/* You */}
        <div className="flex items-center gap-2 justify-end min-w-0 flex-1">
          <div className="text-right hidden sm:block min-w-0">
            <p className="text-white/50 text-xs">You</p>
            <p className="text-white/80 text-xs font-medium truncate max-w-[80px]">{displayName}</p>
          </div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-600
                          flex items-center justify-center font-bold text-white text-xs flex-shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
        </div>
      </div>

      {/* Jitsi container */}
      <div className="flex-1 relative overflow-hidden">
        {/* Connecting overlay */}
        {(phase === 'loading' || phase === 'connecting') && (
          <div className="absolute inset-0 bg-gray-950 flex flex-col items-center justify-center gap-5"
               style={{ zIndex: 9002 }}>
            <div className="relative">
              <div className="absolute w-28 h-28 rounded-full bg-white/5 animate-ping"
                   style={{ animationDuration: '1.8s' }} />
              <div className={`w-24 h-24 rounded-full flex items-center justify-center
                               shadow-2xl ring-4 ring-white/20 relative ${
                isPhone ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                        : 'bg-gradient-to-br from-blue-500 to-indigo-600'
              }`}>
                <span className="text-white font-bold text-4xl">{remoteInitial}</span>
              </div>
            </div>
            <div className="text-center">
              <p className="text-white text-lg font-bold">{remoteDisplayName}</p>
              <p className="text-white/40 text-sm mt-2 animate-pulse">
                {isPhone ? 'Starting audio call…' : 'Starting video call…'}
              </p>
            </div>
            <div className="animate-spin rounded-full h-7 w-7 border-2 border-blue-500 border-t-transparent" />
          </div>
        )}
        <div ref={containerRef} className="w-full h-full" />
      </div>

      {/* End Call bar */}
      {phase !== 'ended' && (
        <div className="flex-shrink-0 flex items-center justify-center py-4 bg-gray-950
                        border-t border-white/10" style={{ zIndex: 9001 }}>
          <button
            onClick={() => handleEnd(false)}
            className="flex items-center gap-2.5 px-10 py-3.5 bg-red-600 hover:bg-red-700
                       active:scale-95 text-white font-bold text-base rounded-full
                       shadow-xl shadow-red-600/40 transition-all"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15
                   15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502
                   l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21
                   L9.228 3.683A1 1 0 008.279 3H5z" />
            </svg>
            End Call
          </button>
        </div>
      )}

      {/* Ended overlay */}
      {phase === 'ended' && (
        <div className="absolute inset-0 bg-gray-950/95 flex items-center justify-center"
             style={{ zIndex: 9010 }}>
          <div className="text-center px-6">
            <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center
                            mx-auto mb-4 ring-2 ring-red-500/40">
              <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15
                     15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502
                     l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21
                     L9.228 3.683A1 1 0 008.279 3H5z" />
              </svg>
            </div>
            <p className="text-white text-xl font-bold">Call Ended</p>
            <p className="text-white/50 text-sm mt-1">Duration: {elapsed}</p>
            <p className="text-white/30 text-xs mt-3 animate-pulse">Returning…</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoCallScreen;

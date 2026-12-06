/**
 * VideoCallScreen — Jitsi Meet iframe
 *
 * - Config injected via URL hash so Jitsi skips prejoin on all devices
 * - Jitsi toolbar hidden — we use our own End Call button only
 * - Polls /api/calls/room/:id/status every 4s so when Party A ends,
 *   Party B sees "Call Ended" and is redirected automatically
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';

const getToken = () =>
  localStorage.getItem('professionalToken') ||
  localStorage.getItem('gymPhysioToken')     ||
  localStorage.getItem('hospitalToken')      ||
  localStorage.getItem('ambulanceToken')     ||
  localStorage.getItem('authToken')          ||
  localStorage.getItem('token')              ||
  '';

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

// ── Elapsed timer ──────────────────────────────────────────────────────────────
const useElapsed = (running: boolean) => {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setS(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// ── Component ──────────────────────────────────────────────────────────────────
const VideoCallScreen: React.FC<VideoCallScreenProps> = ({
  appointmentId,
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
  const isPhone = callMode === 'phone_call';
  const domain  = jitsiDomain || 'meet.jit.si';
  const room    = roomName || roomUrl.split('/').pop() || 'hma-call';

  const iframeRef         = useRef<HTMLIFrameElement>(null);
  const pollRef           = useRef<ReturnType<typeof setInterval> | null>(null);
  const [phase, setPhase] = useState<'connecting' | 'connected' | 'ended'>('connecting');
  const [ended, setEnded] = useState(false);
  const elapsed           = useElapsed(phase === 'connected');

  // ── Build Jitsi URL ─────────────────────────────────────────────────────────
  // Use config. prefix in hash — works on all devices including mobile browsers.
  // We set toolbarButtons=[] to hide Jitsi's own toolbar so it doesn't cover
  // our End Call button.
  const jitsiSrc = (() => {
    const cfg = [
      'config.prejoinPageEnabled=false',
      'config.startWithVideoMuted=' + isPhone,
      'config.startWithAudioMuted=false',
      'config.disableDeepLinking=true',
      'config.enableWelcomePage=false',
      'config.disableInviteFunctions=true',
      'config.hideConferenceSubject=true',
      'config.disableThirdPartyRequests=true',
      // Hide Jitsi toolbar — we provide our own End Call button
      'config.toolbarButtons=[]',
      'config.filmStripOnly=false',
      // Set display name inside the room
      `userInfo.displayName=${encodeURIComponent(displayName)}`,
      // Interface
      'interfaceConfig.SHOW_JITSI_WATERMARK=false',
      'interfaceConfig.SHOW_BRAND_WATERMARK=false',
      'interfaceConfig.SHOW_POWERED_BY=false',
      'interfaceConfig.MOBILE_APP_PROMO=false',
      'interfaceConfig.TOOLBAR_ALWAYS_VISIBLE=false',
      'interfaceConfig.DISPLAY_WELCOME_PAGE_CONTENT=false',
    ].join('&');
    return `https://${domain}/${room}#${cfg}`;
  })();

  // ── Mark connected after iframe loads ──────────────────────────────────────
  const handleIframeLoad = useCallback(() => {
    setTimeout(() => setPhase(p => p === 'connecting' ? 'connected' : p), 2000);
  }, []);

  // Fallback: mark connected after 6s
  useEffect(() => {
    const t = setTimeout(() => setPhase(p => p === 'connecting' ? 'connected' : p), 6000);
    return () => clearTimeout(t);
  }, []);

  // ── End call handler ────────────────────────────────────────────────────────
  const handleEnd = useCallback((remote = false) => {
    if (ended) return;
    setEnded(true);
    setPhase('ended');
    if (pollRef.current) clearInterval(pollRef.current);

    // Tell backend the room is closed (only if WE ended it, not remote)
    if (!remote) {
      fetch(`${API_URL}/calls/room/${appointmentId}`, {
        method:  'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      }).catch(() => {});
    }

    setTimeout(onEnd, 2000);
  }, [ended, appointmentId, onEnd]);

  // ── Poll for remote party ending the call ───────────────────────────────────
  useEffect(() => {
    // Start polling once we're connected
    if (phase !== 'connected') return;

    pollRef.current = setInterval(async () => {
      try {
        const res  = await fetch(`${API_URL}/calls/room/${appointmentId}/status`, {
          headers: { Authorization: `Bearer ${getToken()}` },
        });
        if (!res.ok) return;
        const json = await res.json();
        // active: false means the other party called DELETE (ended the call)
        if (json.data?.active === false) {
          handleEnd(true); // remote ended
        }
      } catch {}
    }, 4000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [phase, appointmentId, handleEnd]);

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 bg-gray-950 flex flex-col overflow-hidden"
         style={{ zIndex: 9000 }}>

      {/* Top bar — both parties */}
      <div className="relative flex items-center justify-between px-3 py-2
                      bg-gray-950 border-b border-white/10 flex-shrink-0"
           style={{ zIndex: 9001 }}>

        {/* Remote party */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center
                           font-bold text-white text-xs flex-shrink-0 ${
            isPhone ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                    : 'bg-gradient-to-br from-blue-500 to-indigo-600'
          }`}>
            {remoteInitial}
          </div>
          <div className="min-w-0">
            <p className="text-white font-semibold text-xs leading-tight truncate">
              {remoteDisplayName}
            </p>
            {serviceTitle && (
              <p className="text-white/40 text-xs truncate">{serviceTitle}</p>
            )}
          </div>
        </div>

        {/* Centre — badge + timer */}
        <div className="flex flex-col items-center gap-0.5 px-2 flex-shrink-0">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
            isPhone ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'
          }`}>
            {isPhone ? '📞' : '📹'} {isPhone ? 'Phone' : 'Video'}
          </span>
          {phase === 'connected' && (
            <span className="text-white/50 text-xs font-mono tabular-nums">{elapsed}</span>
          )}
          {phase === 'connecting' && (
            <span className="text-white/40 text-xs animate-pulse">connecting…</span>
          )}
        </div>

        {/* You */}
        <div className="flex items-center gap-2 justify-end min-w-0 flex-1">
          <div className="text-right min-w-0 hidden xs:block">
            <p className="text-white/50 text-xs">You</p>
            <p className="text-white/80 text-xs font-medium truncate max-w-[80px]">{displayName}</p>
          </div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-600
                          flex items-center justify-center font-bold text-white text-xs flex-shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
        </div>
      </div>

      {/* Jitsi iframe — takes all remaining space above End Call bar */}
      <div className="relative flex-1 overflow-hidden">

        {/* Connecting overlay */}
        {phase === 'connecting' && (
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

        <iframe
          ref={iframeRef}
          src={jitsiSrc}
          allow="camera; microphone; autoplay; display-capture; fullscreen; screen-wake-lock"
          allowFullScreen
          style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
          title={isPhone ? 'Phone Call' : 'Video Call'}
          onLoad={handleIframeLoad}
        />
      </div>

      {/* End Call bar — always visible at bottom, never covered */}
      {!ended && (
        <div className="flex-shrink-0 flex items-center justify-center py-4 px-6
                        bg-gray-950 border-t border-white/10"
             style={{ zIndex: 9001 }}>
          <button
            onClick={() => handleEnd(false)}
            className="flex items-center gap-2.5 px-10 py-3.5 bg-red-600 hover:bg-red-700
                       active:scale-95 text-white font-bold text-base rounded-full
                       shadow-xl shadow-red-600/40 transition-all"
          >
            {/* Phone slash icon */}
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284
                   6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1
                   1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1
                   1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
            </svg>
            End Call
          </button>
        </div>
      )}

      {/* Call ended overlay */}
      {phase === 'ended' && (
        <div className="absolute inset-0 bg-gray-950/95 flex items-center justify-center"
             style={{ zIndex: 9010 }}>
          <div className="text-center px-6">
            <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center
                            mx-auto mb-4 ring-2 ring-red-500/40">
              <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284
                     6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1
                     1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1
                     1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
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

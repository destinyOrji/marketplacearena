/**
 * VideoCallScreen — Jitsi Meet iframe
 *
 * Both parties see each other's name and call type in the top bar.
 * Config passed via URL hash — no external script needed.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';

export interface VideoCallScreenProps {
  appointmentId:     string;
  roomUrl:           string;
  roomName?:         string;
  jitsiDomain?:      string;
  callMode:          'video_call' | 'phone_call';
  displayName:       string;        // THIS user's name shown inside Jitsi
  remoteDisplayName: string;        // Other party's name shown in our top bar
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
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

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
  const room     = roomName || roomUrl.split('/').pop() || 'hma-call';

  const iframeRef          = useRef<HTMLIFrameElement>(null);
  const [phase, setPhase]  = useState<'connecting' | 'connected' | 'ended'>('connecting');
  const [ended, setEnded]  = useState(false);
  const elapsed            = useElapsed(phase === 'connected');

  // Build Jitsi URL — settings passed as hash config
  const jitsiSrc = (() => {
    const toolbar = isPhone
      ? '["microphone","hangup","chat"]'
      : '["microphone","camera","hangup","chat","tileview","fullscreen"]';

    const params = [
      'config.prejoinPageEnabled=false',
      'config.startWithVideoMuted=' + isPhone,
      'config.startWithAudioMuted=false',
      'config.disableDeepLinking=true',
      'config.enableWelcomePage=false',
      'config.disableInviteFunctions=true',
      'config.hideConferenceSubject=true',
      'config.disableThirdPartyRequests=true',
      `config.toolbarButtons=${toolbar}`,
      `userInfo.displayName=${encodeURIComponent(displayName)}`,
      'interfaceConfig.SHOW_JITSI_WATERMARK=false',
      'interfaceConfig.SHOW_BRAND_WATERMARK=false',
      'interfaceConfig.SHOW_POWERED_BY=false',
      'interfaceConfig.MOBILE_APP_PROMO=false',
      'interfaceConfig.TOOLBAR_ALWAYS_VISIBLE=true',
    ].join('&');

    return `https://${domain}/${room}#${params}`;
  })();

  // Mark connected after iframe loads (Jitsi doesn't postMessage reliably cross-origin)
  const handleIframeLoad = useCallback(() => {
    setTimeout(() => setPhase('connected'), 1500);
  }, []);

  // Fallback: mark connected after 5s regardless
  useEffect(() => {
    const t = setTimeout(() => {
      if (phase === 'connecting') setPhase('connected');
    }, 5000);
    return () => clearTimeout(t);
  }, [phase]);

  const handleEnd = useCallback(() => {
    if (ended) return;
    setEnded(true);
    setPhase('ended');
    setTimeout(onEnd, 1500);
  }, [ended, onEnd]);

  return (
    <div className="fixed inset-0 bg-gray-950 flex flex-col overflow-hidden">

      {/* ── Top bar: shows BOTH parties ──────────────────────────────── */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3
                      bg-gray-950/95 backdrop-blur-sm border-b border-white/10 flex-shrink-0">

        {/* Left — remote party (who they're talking to) */}
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold
                           text-white text-sm flex-shrink-0 ${
            isPhone ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                    : 'bg-gradient-to-br from-blue-500 to-indigo-600'
          }`}>
            {remoteInitial}
          </div>
          <div className="min-w-0">
            <p className="text-white font-semibold text-sm leading-tight truncate">
              {remoteDisplayName}
            </p>
            {serviceTitle && (
              <p className="text-white/40 text-xs truncate">{serviceTitle}</p>
            )}
          </div>
        </div>

        {/* Centre — call type + timer */}
        <div className="flex flex-col items-center gap-0.5 px-2">
          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
            isPhone ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'
          }`}>
            {isPhone ? '📞 Phone' : '📹 Video'}
          </span>
          {phase === 'connected' && (
            <span className="text-white/50 text-xs font-mono">{elapsed}</span>
          )}
          {phase === 'connecting' && (
            <span className="text-white/40 text-xs animate-pulse">connecting…</span>
          )}
        </div>

        {/* Right — this user (you) */}
        <div className="flex items-center gap-2 justify-end min-w-0">
          <div className="text-right min-w-0">
            <p className="text-white/60 text-xs truncate">You</p>
            <p className="text-white/90 text-sm font-medium truncate">{displayName}</p>
          </div>
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-500 to-pink-600
                          flex items-center justify-center font-bold text-white text-sm flex-shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
        </div>
      </div>

      {/* ── Jitsi iframe ─────────────────────────────────────────────── */}
      <div className="flex-1 relative">

        {/* Connecting overlay */}
        {phase === 'connecting' && (
          <div className="absolute inset-0 z-10 bg-gray-950 flex flex-col items-center justify-center gap-5">
            <div className="relative">
              <div className="absolute w-32 h-32 rounded-full bg-white/5 animate-ping"
                   style={{ animationDuration: '2s' }} />
              <div className={`w-24 h-24 rounded-full flex items-center justify-center shadow-2xl
                               ring-4 ring-white/20 z-10 relative ${
                isPhone ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                        : 'bg-gradient-to-br from-blue-500 to-indigo-600'
              }`}>
                <span className="text-white font-bold text-4xl">{remoteInitial}</span>
              </div>
            </div>
            <div className="text-center">
              <p className="text-white text-xl font-bold">{remoteDisplayName}</p>
              {serviceTitle && (
                <p className="text-white/50 text-sm mt-1">{serviceTitle}</p>
              )}
              <p className="text-white/40 text-sm mt-3 animate-pulse">
                {isPhone ? 'Starting audio call…' : 'Starting video call…'}
              </p>
            </div>
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent" />
          </div>
        )}

        <iframe
          ref={iframeRef}
          src={jitsiSrc}
          allow="camera; microphone; autoplay; display-capture; fullscreen; screen-wake-lock"
          allowFullScreen
          className="w-full h-full border-0"
          title={isPhone ? 'Phone Call' : 'Video Call'}
          onLoad={handleIframeLoad}
        />
      </div>

      {/* ── End call button ──────────────────────────────────────────── */}
      {!ended && (
        <div className="relative z-20 flex items-center justify-between px-6 py-4
                        bg-gray-950/95 backdrop-blur-sm border-t border-white/10 flex-shrink-0">
          {/* Left label */}
          <div className="text-white/40 text-xs hidden sm:block">
            {isPhone ? '🔒 Encrypted audio' : '🔒 Encrypted video'}
          </div>

          {/* End button — centre */}
          <button
            onClick={handleEnd}
            className="mx-auto flex items-center gap-2 px-8 py-3 bg-red-600 hover:bg-red-700
                       active:scale-95 text-white font-bold rounded-full
                       shadow-lg shadow-red-600/40 transition-all"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716
                   15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0
                   00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1
                   1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
            </svg>
            End Call
          </button>

          {/* Right — duration */}
          {phase === 'connected' && (
            <div className="text-white/40 text-xs hidden sm:block">{elapsed}</div>
          )}
          {phase !== 'connected' && <div className="hidden sm:block w-20" />}
        </div>
      )}

      {/* ── Ended overlay ────────────────────────────────────────────── */}
      {phase === 'ended' && (
        <div className="absolute inset-0 z-30 bg-gray-950/95 flex items-center justify-center">
          <div className="text-center">
            <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center
                            mx-auto mb-4 ring-2 ring-red-500/40">
              <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716
                     15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0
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

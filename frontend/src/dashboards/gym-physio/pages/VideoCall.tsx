// Gym & Physio Video / Phone Call — Jitsi Meet
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { gymPhysioApiClient as apiClient } from '../services/api';
import VideoCallScreen from '../../../components/VideoCallScreen';

const getMyName = (): string => {
  try {
    const u = JSON.parse(localStorage.getItem('gymPhysio') || '{}');
    if (u.businessName) return u.businessName;
    if (u.user?.firstName) return `${u.user.firstName} ${u.user.lastName || ''}`.trim();
  } catch {}
  try {
    const u = JSON.parse(localStorage.getItem('user') || '{}');
    if (u.firstName) return `${u.firstName} ${u.lastName || ''}`.trim();
  } catch {}
  return 'Provider';
};

interface RoomData {
  roomUrl: string; roomName: string; jitsiDomain: string;
  callMode: 'video_call' | 'phone_call';
}
interface AppointmentInfo {
  id: string; clientName: string; serviceTitle: string;
  callMode: 'video_call' | 'phone_call';
}

const VideoCall: React.FC = () => {
  const { appointmentId } = useParams<{ appointmentId: string }>();
  const navigate          = useNavigate();
  const [searchParams]    = useSearchParams();
  const autoJoin          = searchParams.get('autoJoin') === 'true';

  const [apptInfo, setApptInfo] = useState<AppointmentInfo | null>(null);
  const [roomData, setRoomData] = useState<RoomData | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [joining,  setJoining]  = useState(false);
  const [started,  setStarted]  = useState(false);
  const autoJoinFired           = useRef(false);
  const myName                  = getMyName();

  const handleJoin = useCallback(async (info?: AppointmentInfo) => {
    if (!appointmentId) return;
    setJoining(true);
    try {
      const res  = await apiClient.post(`/calls/room/${appointmentId}`);
      const data = res.data?.data;
      setRoomData({
        roomUrl:     data.roomUrl,
        roomName:    data.roomName,
        jitsiDomain: data.jitsiDomain || 'meet.jit.si',
        callMode:    data.callMode || info?.callMode || apptInfo?.callMode || 'video_call',
      });
      setStarted(true);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to start call.');
    } finally {
      setJoining(false);
    }
  }, [appointmentId, apptInfo]);

  useEffect(() => {
    if (!appointmentId) return;
    apiClient.get('/gym-physio/appointments')
      .then(res => {
        const list: any[] = res.data?.data ?? res.data ?? [];
        const apt = list.find((a: any) => (a._id || a.id)?.toString() === appointmentId);
        if (!apt) throw new Error('Not found');
        const rawMode = apt.appointmentMode || apt.type || '';
        const callMode: 'video_call' | 'phone_call' =
          rawMode === 'phone_call' || rawMode === 'phone' ? 'phone_call' : 'video_call';
        const client = apt.client || apt.patient || {};
        const clientName = client.user?.firstName
          ? `${client.user.firstName} ${client.user.lastName || ''}`.trim()
          : client.name || client.firstName || 'Client';
        const info: AppointmentInfo = {
          id: apt._id || apt.id,
          clientName,
          serviceTitle: apt.service?.title || apt.reasonForVisit || 'Session',
          callMode,
        };
        setApptInfo(info);
        if (autoJoin && !autoJoinFired.current) {
          autoJoinFired.current = true;
          handleJoin(info);
        }
      })
      .catch(err => {
        toast.error(err.message || 'Failed to load appointment');
        setTimeout(() => navigate('/gym-physio/appointments'), 1500);
      })
      .finally(() => setLoading(false));
  }, [appointmentId]); // eslint-disable-line

  const handleEnd = useCallback(async () => {
    if (appointmentId) { try { await apiClient.delete(`/calls/room/${appointmentId}`); } catch {} }
    navigate('/gym-physio/appointments');
  }, [appointmentId, navigate]);

  if (loading || (autoJoin && joining && !started)) {
    return (
      <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-4">
        <div className="animate-spin rounded-full h-14 w-14 border-4 border-blue-500 border-t-transparent" />
        {joining && <p className="text-white/60 text-sm animate-pulse">Joining call…</p>}
      </div>
    );
  }

  if (started && roomData && apptInfo) {
    return (
      <VideoCallScreen
        appointmentId={appointmentId!}
        roomUrl={roomData.roomUrl}
        roomName={roomData.roomName}
        jitsiDomain={roomData.jitsiDomain}
        callMode={roomData.callMode}
        displayName={myName}
        remoteDisplayName={apptInfo.clientName}
        remoteInitial={apptInfo.clientName.charAt(0).toUpperCase()}
        serviceTitle={apptInfo.serviceTitle}
        onEnd={handleEnd}
      />
    );
  }

  const name    = apptInfo?.clientName  || 'Client';
  const title   = apptInfo?.serviceTitle || 'Session';
  const isPhone = apptInfo?.callMode === 'phone_call';

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="text-center max-w-sm w-full">
        <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-5 shadow-xl ring-4 ${
          isPhone ? 'bg-gradient-to-br from-green-500 to-emerald-600 ring-green-500/30'
                  : 'bg-gradient-to-br from-blue-500 to-indigo-600 ring-blue-500/30'
        }`}>
          <span className="text-white font-bold text-4xl">{name.charAt(0).toUpperCase()}</span>
        </div>
        <h2 className="text-xl font-bold text-white mb-1">{name}</h2>
        <p className="text-sm text-white/50 mb-6">{title}</p>
        <button onClick={() => handleJoin()} disabled={joining}
          className={`w-full inline-flex items-center justify-center gap-2 py-4 font-bold
                      text-base rounded-2xl transition-all shadow-lg active:scale-95
                      disabled:opacity-60 text-white ${
            isPhone ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'
          }`}>
          {joining
            ? <><div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />Joining…</>
            : isPhone ? '📞 Start Phone Call' : '📹 Start Video Call'
          }
        </button>
        <button onClick={() => navigate('/gym-physio/appointments')}
          className="mt-3 w-full py-3 text-sm text-white/40 hover:text-white/70">
          ← Back
        </button>
      </div>
    </div>
  );
};

export default VideoCall;

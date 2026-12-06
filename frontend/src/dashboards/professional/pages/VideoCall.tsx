// Professional Video / Phone Call — Jitsi Meet
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import apiClient from '../services/apiClient';
import VideoCallScreen from '../../../components/VideoCallScreen';

interface RoomData {
  roomUrl:     string;
  roomName:    string;
  jitsiDomain: string;
  callMode:    'video_call' | 'phone_call';
}

interface AppointmentInfo {
  id:           string;
  patientName:  string;
  serviceTitle: string;
  callMode:     'video_call' | 'phone_call';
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
      toast.error(err.response?.data?.message || 'Failed to start call. Try again.');
    } finally {
      setJoining(false);
    }
  }, [appointmentId, apptInfo]);

  // Load appointment then auto-join if flagged
  useEffect(() => {
    if (!appointmentId) return;

    const load = () =>
      apiClient.get(`/professionals/appointments/${appointmentId}`)
        .then(res => res.data?.data || res.data)
        .catch(() =>
          apiClient.get('/professionals/appointments')
            .then(res => {
              const list: any[] = res.data?.data ?? res.data ?? [];
              return list.find((a: any) => (a._id || a.id)?.toString() === appointmentId);
            })
        );

    load()
      .then(apt => {
        if (!apt) throw new Error('Appointment not found');
        const rawMode = apt.type || apt.appointmentMode || apt.consultationType || '';
        const callMode: 'video_call' | 'phone_call' =
          (rawMode === 'phone_call' || rawMode === 'phone') ? 'phone_call' : 'video_call';

        const info: AppointmentInfo = {
          id:           apt._id || apt.id,
          patientName:  apt.patient?.name || apt.clientName || apt.patientName || 'Patient',
          serviceTitle: apt.service?.title || apt.reasonForVisit || 'Consultation',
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
        setTimeout(() => navigate('/professional/appointments'), 1500);
      })
      .finally(() => setLoading(false));
  }, [appointmentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleEnd = useCallback(async () => {
    if (appointmentId) {
      try { await apiClient.delete(`/calls/room/${appointmentId}`); } catch {}
    }
    navigate('/professional/appointments');
  }, [appointmentId, navigate]);

  // Loading / auto-joining spinner
  if (loading || (autoJoin && !started && joining)) {
    return (
      <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-4">
        <div className="animate-spin rounded-full h-14 w-14 border-4 border-blue-500 border-t-transparent" />
        {joining && <p className="text-white/60 text-sm animate-pulse">Joining call…</p>}
      </div>
    );
  }

  // Active call — full screen
  if (started && roomData && apptInfo) {
    return (
      <VideoCallScreen
        appointmentId={appointmentId!}
        roomUrl={roomData.roomUrl}
        roomName={roomData.roomName}
        jitsiDomain={roomData.jitsiDomain}
        callMode={roomData.callMode}
        displayName="Provider"
        remoteDisplayName={apptInfo.patientName}
        remoteInitial={apptInfo.patientName.charAt(0).toUpperCase()}
        serviceTitle={apptInfo.serviceTitle}
        onEnd={handleEnd}
      />
    );
  }

  // Lobby (manual start — no autoJoin)
  const name    = apptInfo?.patientName  || 'Patient';
  const title   = apptInfo?.serviceTitle || 'Consultation';
  const initial = name.charAt(0).toUpperCase();
  const isPhone = apptInfo?.callMode === 'phone_call';

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="text-center max-w-sm w-full">

        <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-5 shadow-xl ring-4 ${
          isPhone
            ? 'bg-gradient-to-br from-green-500 to-emerald-600 ring-green-500/30'
            : 'bg-gradient-to-br from-blue-500 to-indigo-600 ring-blue-500/30'
        }`}>
          <span className="text-white font-bold text-4xl">{initial}</span>
        </div>

        <h2 className="text-xl font-bold text-white mb-1">{name}</h2>
        <p className="text-sm text-white/50 mb-1">{title}</p>
        <span className={`inline-block text-xs font-semibold px-3 py-1 rounded-full mb-8 ${
          isPhone ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'
        }`}>
          {isPhone ? '📞 Phone Call' : '📹 Video Call'}
        </span>

        <button
          onClick={() => handleJoin()}
          disabled={joining}
          className={`w-full inline-flex items-center justify-center gap-2 py-4 font-bold text-base
                      rounded-2xl transition-all shadow-lg active:scale-95 disabled:opacity-60 text-white ${
            isPhone ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {joining
            ? <><div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />Joining…</>
            : isPhone ? '📞 Start Phone Call' : '📹 Start Video Call'
          }
        </button>

        <button onClick={() => navigate('/professional/appointments')}
          className="mt-3 w-full py-3 text-sm text-white/40 hover:text-white/70 transition-colors">
          ← Back to Appointments
        </button>
      </div>
    </div>
  );
};

export default VideoCall;

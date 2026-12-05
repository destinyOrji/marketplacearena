import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiCalendar, FiClock } from 'react-icons/fi';
import { authService } from '../../services/authService';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const h = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const DAY_LABEL: Record<string, string> = {
  monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday',
  thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday',
};

const ProfessionalSchedules: React.FC = () => {
  const { professionalId } = useParams<{ professionalId: string }>();
  const navigate = useNavigate();
  const [schedule, setSchedule] = useState<any | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');

  useEffect(() => {
    if (!professionalId) return;
    setLoading(true);
    axios.get(`${API}/admin/professionals/${professionalId}/schedules`, h())
      .then(res => {
        const data = res.data?.data;
        // data could be an array (from Schedule.find) or a single object
        if (Array.isArray(data)) {
          setSchedule(data[0] || null);
        } else {
          setSchedule(data || null);
        }
      })
      .catch(() => setError('Failed to load schedule'))
      .finally(() => setLoading(false));
  }, [professionalId]);

  const hasAnyDay = schedule && DAYS.some(d => schedule[d]?.isAvailable);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(`/admin/professionals/${professionalId}`)}
          className="text-gray-600 hover:text-gray-900">
          <FiChevronLeft className="h-6 w-6" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Availability Schedule</h1>
          <p className="text-sm text-gray-500">Weekly availability set by the professional</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-48">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent" />
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center text-red-700">{error}</div>
      ) : !schedule || !hasAnyDay ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <FiCalendar className="h-8 w-8 text-gray-400" />
          </div>
          <p className="text-gray-700 font-medium">No schedule set</p>
          <p className="text-gray-400 text-sm mt-1">
            This professional has not configured their weekly availability yet.
          </p>
        </div>
      ) : (
        <>
          {/* Weekly grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {DAYS.map(day => {
              const dayData = schedule[day];
              const available = dayData?.isAvailable;
              const slots: Array<{ startTime: string; endTime: string }> = dayData?.timeSlots || [];

              return (
                <div key={day}
                  className={`bg-white rounded-xl border-2 p-4 ${
                    available ? 'border-green-200' : 'border-gray-100 opacity-60'
                  }`}>
                  <div className="flex items-center justify-between mb-3">
                    <p className="font-semibold text-gray-900 text-sm">{DAY_LABEL[day]}</p>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      available ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {available ? 'Available' : 'Off'}
                    </span>
                  </div>

                  {available && slots.length > 0 ? (
                    <div className="space-y-1.5">
                      {slots.map((slot, i) => (
                        <div key={i}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 border border-blue-100 rounded-lg">
                          <FiClock className="w-3 h-3 text-blue-500 flex-shrink-0" />
                          <span className="text-xs font-medium text-blue-800">
                            {slot.startTime} — {slot.endTime}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : available ? (
                    <p className="text-xs text-gray-400">No time slots set</p>
                  ) : (
                    <p className="text-xs text-gray-300 italic">Not working</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Summary */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Summary</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-gray-500">Working Days</p>
                <p className="text-2xl font-bold text-green-600">
                  {DAYS.filter(d => schedule[d]?.isAvailable).length}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Days Off</p>
                <p className="text-2xl font-bold text-gray-500">
                  {DAYS.filter(d => !schedule[d]?.isAvailable).length}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Total Time Slots</p>
                <p className="text-2xl font-bold text-blue-600">
                  {DAYS.reduce((sum, d) => sum + (schedule[d]?.timeSlots?.length || 0), 0)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Last Updated</p>
                <p className="text-sm font-semibold text-gray-900">
                  {schedule.updatedAt
                    ? new Date(schedule.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-4 text-xs text-gray-600">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              Available day
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-gray-300" />
              Day off
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-8 h-3 rounded bg-blue-100 border border-blue-200" />
              Time slot
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ProfessionalSchedules;

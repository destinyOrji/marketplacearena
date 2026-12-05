import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiXCircle, FiEye, FiFileText, FiDownload, FiExternalLink } from 'react-icons/fi';
import { authService } from '../../services/authService';
import axios from 'axios';
import { toast } from 'react-toastify';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const BASE = API.replace('/api', '');
const h = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

const isImage = (url: string) => /\.(jpe?g|png|gif|webp|svg)(\?.*)?$/i.test(url);
const fullUrl = (url: string) => {
  if (!url) return '';
  if (url.startsWith('http')) return url;
  return `${BASE}${url.startsWith('/') ? '' : '/'}${url}`;
};

const HospitalVerification: React.FC = () => {
  const navigate = useNavigate();
  const [hospitals,     setHospitals]     = useState<any[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [selected,      setSelected]      = useState<any | null>(null);
  const [docs,          setDocs]          = useState<any[]>([]);
  const [docsLoading,   setDocsLoading]   = useState(false);
  const [showDocModal,  setShowDocModal]  = useState(false);
  const [rejectModal,   setRejectModal]   = useState({ show: false, reason: '' });
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => { fetchPending(); }, []);

  const fetchPending = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/hospitals/verification/pending`, h());
      setHospitals(res.data?.data || []);
    } catch { toast.error('Failed to load pending hospitals'); }
    finally { setLoading(false); }
  };

  const handleViewDocs = async (hospital: any) => {
    setSelected(hospital);
    setDocsLoading(true);
    setShowDocModal(true);
    setDocs([]);
    try {
      const res = await axios.get(`${API}/admin/hospitals/${hospital.id || hospital._id}/documents`, h());
      setDocs(res.data?.data || []);
    } catch { toast.error('Failed to load documents'); }
    finally { setDocsLoading(false); }
  };

  const handleVerify = async (hospital: any) => {
    const id = hospital.id || hospital._id;
    setActionLoading(id + 'v');
    try {
      await axios.post(`${API}/admin/hospitals/${id}/verify`, {}, h());
      toast.success(`${hospital.hospitalName || 'Hospital'} verified! Email sent.`);
      setHospitals(prev => prev.filter(h => (h.id || h._id) !== id));
    } catch { toast.error('Failed to verify'); }
    finally { setActionLoading(null); }
  };

  const handleRejectConfirm = async () => {
    if (!selected || !rejectModal.reason.trim()) {
      toast.error('Please provide a rejection reason');
      return;
    }
    const id = selected.id || selected._id;
    setActionLoading(id + 'r');
    try {
      await axios.post(`${API}/admin/hospitals/${id}/reject`, { reason: rejectModal.reason }, h());
      toast.success('Hospital rejected');
      setHospitals(prev => prev.filter(h => (h.id || h._id) !== id));
      setRejectModal({ show: false, reason: '' });
      setSelected(null);
    } catch { toast.error('Failed to reject'); }
    finally { setActionLoading(null); }
  };

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent" />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hospital Verification</h1>
          <p className="text-sm text-gray-500 mt-0.5">{hospitals.length} pending</p>
        </div>
      </div>

      {hospitals.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm p-12 text-center">
          <FiCheckCircle className="h-12 w-12 text-green-500 mx-auto mb-3" />
          <p className="text-gray-700 font-medium">All caught up!</p>
          <p className="text-gray-400 text-sm mt-1">No hospitals pending verification</p>
        </div>
      ) : (
        <div className="space-y-4">
          {hospitals.map(hospital => {
            const id   = hospital.id || hospital._id;
            const name = hospital.hospitalName || hospital.hospital_name || 'Hospital';
            const busy = actionLoading?.startsWith(id);
            return (
              <div key={id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-2xl flex-shrink-0">🏥</div>
                      <div>
                        <h3 className="text-lg font-bold text-gray-900">{name}</h3>
                        <p className="text-sm text-gray-500 capitalize">{hospital.hospitalType || hospital.facility_type || '—'}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-600">
                      <div><span className="font-medium">Email:</span> {hospital.email || '—'}</div>
                      <div><span className="font-medium">Phone:</span> {hospital.phone || '—'}</div>
                      <div><span className="font-medium">Location:</span> {
                        [hospital.city, hospital.state,
                          typeof hospital.address === 'object'
                            ? `${hospital.address?.city || ''} ${hospital.address?.state || ''}`.trim()
                            : hospital.address
                        ].filter(Boolean).join(', ') || '—'
                      }</div>
                      <div><span className="font-medium">Reg No:</span> {hospital.registrationNumber || '—'}</div>
                      <div><span className="font-medium">Emergency:</span> {hospital.emergencyServices ? '✅ Yes' : '❌ No'}</div>
                      <div><span className="font-medium">Submitted:</span> {
                        hospital.submittedAt
                          ? new Date(hospital.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                          : hospital.createdAt
                          ? new Date(hospital.createdAt).toLocaleDateString('en-GB')
                          : '—'
                      }</div>
                    </div>
                  </div>

                  <div className="flex flex-row lg:flex-col gap-2 flex-shrink-0">
                    <button onClick={() => navigate(`/admin/hospitals/${id}`)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-100 transition-colors">
                      <FiEye className="w-4 h-4" /> View Details
                    </button>
                    <button onClick={() => handleViewDocs(hospital)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors">
                      <FiFileText className="w-4 h-4" /> View Documents
                    </button>
                    <button onClick={() => handleVerify(hospital)} disabled={!!busy}
                      className="flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors">
                      <FiCheckCircle className="w-4 h-4" />
                      {actionLoading === id + 'v' ? 'Verifying…' : 'Approve'}
                    </button>
                    <button onClick={() => { setSelected(hospital); setRejectModal({ show: true, reason: '' }); }}
                      disabled={!!busy}
                      className="flex items-center gap-1.5 px-3 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
                      <FiXCircle className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Documents Modal */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white">
              <h2 className="font-bold text-gray-900 text-lg">
                Documents — {selected?.hospitalName || selected?.hospital_name || 'Hospital'}
              </h2>
              <button onClick={() => { setShowDocModal(false); setDocs([]); }}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
            </div>

            <div className="p-6">
              {docsLoading ? (
                <div className="flex justify-center items-center h-32">
                  <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
                </div>
              ) : docs.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <FiFileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">No documents uploaded yet</p>
                  <p className="text-sm mt-1">The hospital has not uploaded any documents</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {docs.map((doc: any) => {
                    const url     = fullUrl(doc.document_url || doc.url || '');
                    const isImg   = isImage(url);
                    const label   = doc.document_type || doc.label || 'Document';
                    const dateStr = doc.uploaded_at || doc.uploadedAt;
                    return (
                      <div key={doc.id} className="border border-gray-200 rounded-xl overflow-hidden">
                        {/* Image preview */}
                        {isImg && url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer">
                            <img src={url} alt={label}
                              className="w-full max-h-56 object-contain bg-gray-50"
                              onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                          </a>
                        ) : url ? (
                          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 h-24 flex items-center justify-center">
                            <FiFileText className="w-10 h-10 text-blue-400" />
                          </div>
                        ) : null}

                        <div className="p-4 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{label}</p>
                            {dateStr && (
                              <p className="text-xs text-gray-400 mt-0.5">
                                Uploaded: {new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </p>
                            )}
                            <span className={`mt-1 inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                              doc.verification_status === 'verified' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                              {doc.verification_status || 'pending'}
                            </span>
                          </div>
                          {url && (
                            <div className="flex gap-2 flex-shrink-0">
                              <a href={url} target="_blank" rel="noopener noreferrer"
                                className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors">
                                {isImg ? <FiExternalLink className="w-3.5 h-3.5" /> : <FiDownload className="w-3.5 h-3.5" />}
                                {isImg ? 'View' : 'Download'}
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick approve from doc modal */}
              {!docsLoading && docs.length > 0 && (
                <div className="flex gap-3 mt-6 pt-4 border-t border-gray-100">
                  <button
                    onClick={() => { setShowDocModal(false); handleVerify(selected); }}
                    className="flex-1 py-2.5 bg-green-600 text-white font-semibold rounded-xl hover:bg-green-700 text-sm">
                    ✅ Approve Hospital
                  </button>
                  <button
                    onClick={() => { setShowDocModal(false); setRejectModal({ show: true, reason: '' }); }}
                    className="flex-1 py-2.5 bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 text-sm">
                    ❌ Reject
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal.show && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Reject Hospital</h3>
            <p className="text-sm text-gray-500 mb-4">
              <strong>{selected?.hospitalName || selected?.hospital_name}</strong> will be notified with this reason.
            </p>
            <textarea rows={3} value={rejectModal.reason}
              onChange={e => setRejectModal(m => ({ ...m, reason: e.target.value }))}
              placeholder="e.g. License document is not legible, please re-upload"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 mb-4 resize-none"
            />
            <div className="flex gap-3">
              <button onClick={() => { setRejectModal({ show: false, reason: '' }); setSelected(null); }}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 text-sm font-medium">Cancel</button>
              <button onClick={handleRejectConfirm} disabled={!rejectModal.reason.trim() || !!actionLoading}
                className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 text-sm font-semibold">
                {actionLoading ? 'Rejecting…' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HospitalVerification;

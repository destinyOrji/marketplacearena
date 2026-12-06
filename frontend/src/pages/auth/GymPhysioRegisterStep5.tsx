import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../dashboards/patient/contexts/AuthContext';
import { validatePassword } from '../../utils/validatePassword';

interface UploadedFile {
  id: string;
  name: string;
  size: number;
}

const GymPhysioRegisterStep5: React.FC = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [files, setFiles]                   = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging]         = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [loading, setLoading]               = useState(false);
  const [error, setError]                   = useState('');

  // Validate all prior steps exist on mount
  useEffect(() => {
    const s1 = localStorage.getItem('gymPhysioRegisterStep1');
    const s2 = localStorage.getItem('gymPhysioRegisterStep2');
    const s4 = localStorage.getItem('gymPhysioRegisterStep4');
    if (!s1 || !s2 || !s4) navigate('/register/gym-physio');
  }, [navigate]);

  /* ── file helpers ───────────────────────────────────────────────── */
  const addFiles = (raw: File[]) => {
    const valid = raw.filter(f => {
      if (f.size > 5 * 1024 * 1024) { setError(`${f.name} exceeds 5 MB limit`); return false; }
      return true;
    });
    setFiles(prev => [
      ...prev,
      ...valid.map((f, i) => ({ id: `${Date.now()}-${i}`, name: f.name, size: f.size })),
    ]);
    setError('');
  };
  const fmt = (b: number) =>
    b < 1024 ? `${b} B` : b < 1048576 ? `${(b/1024).toFixed(1)} KB` : `${(b/1048576).toFixed(1)} MB`;

  /* ── submit ─────────────────────────────────────────────────────── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const s1 = JSON.parse(localStorage.getItem('gymPhysioRegisterStep1') || '{}');
      const s2 = JSON.parse(localStorage.getItem('gymPhysioRegisterStep2') || '{}');
      const s4 = JSON.parse(localStorage.getItem('gymPhysioRegisterStep4') || '{}');

      /* ── validate required fields before hitting the API ── */
      if (!s1.email || !s1.firstName || !s1.lastName || !s1.phone) {
        setError('Step 1 data missing. Please restart registration.');
        setLoading(false);
        return;
      }
      if (!s2.businessName || !s2.businessType) {
        setError('Business details missing. Please restart registration.');
        setLoading(false);
        return;
      }
      if (!s4.password) {
        setError('Password missing. Please go back to Step 4 and set a password.');
        setLoading(false);
        return;
      }
      const pwCheck = validatePassword(s4.password);
      if (!pwCheck.valid) {
        setError(`Password issue: ${pwCheck.message} Please go back to Step 4.`);
        setLoading(false);
        return;
      }

      await register({
        email:            s1.email,
        password:         s4.password,
        firstName:        s1.firstName,
        lastName:         s1.lastName,
        phone:            s1.phone,
        role:             'gym-physio',
        phoneVerified:    true,
        businessType:     s2.businessType,
        businessName:     s2.businessName,
        licenseNumber:    s2.licenseNumber    || '',
        specialization:   s2.specialization   || '',
        yearsInBusiness:  parseInt(s2.yearsInBusiness) || 0,
        address:          s2.streetAddress    || '',
        city:             s2.city             || '',
        state:            s2.state            || '',
      });

      // Success — clear all step data
      localStorage.removeItem('gymPhysioRegisterStep1');
      localStorage.removeItem('gymPhysioRegisterStep2');
      localStorage.removeItem('gymPhysioRegisterStep4');
      setShowSuccessModal(true);

    } catch (err: any) {
      // Show the REAL error — do not silently swallow
      const msg = err?.response?.data?.message || err?.message || 'Registration failed. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-white flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-2xl w-full">

        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-6">
            <img src="/logo512.png" alt="Health Market Arena" className="w-16 h-16 rounded-2xl shadow-lg" />
          </div>
          <h1 className="text-2xl font-bold text-orange-600 mb-1">Almost there!</h1>
          <p className="text-gray-600 text-sm">
            Upload supporting documents (optional — you can also do this later from Settings)
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-xl p-8">

          {error && (
            <div className="mb-5 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-700 font-medium">{error}</p>
            </div>
          )}

          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={e => { e.preventDefault(); setIsDragging(false); addFiles(Array.from(e.dataTransfer.files)); }}
            className={`border-2 border-dashed rounded-xl p-10 text-center transition-all ${
              isDragging ? 'border-orange-500 bg-orange-50' : 'border-gray-300 bg-gray-50'
            }`}
          >
            <svg className="w-14 h-14 text-gray-400 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-gray-600 mb-3">Drag & drop files here or</p>
            <label className="inline-block cursor-pointer">
              <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png"
                onChange={e => e.target.files && addFiles(Array.from(e.target.files))}
                className="hidden" />
              <span className="bg-orange-600 hover:bg-orange-700 text-white font-semibold py-2 px-6 rounded-lg transition-colors">
                Browse Files
              </span>
            </label>
            <p className="text-xs text-gray-400 mt-3">PDF, JPG, PNG — max 5 MB each</p>
          </div>

          {/* File list */}
          {files.length > 0 && (
            <ul className="mt-4 space-y-2">
              {files.map(f => (
                <li key={f.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-red-100 rounded-lg flex items-center justify-center flex-shrink-0">
                      <svg className="w-5 h-5 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd"
                          d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
                          clipRule="evenodd" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-800">{f.name}</p>
                      <p className="text-xs text-gray-400">{fmt(f.size)}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => setFiles(p => p.filter(x => x.id !== f.id))}
                    className="text-gray-400 hover:text-red-500 transition-colors ml-3">
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd"
                        d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                        clipRule="evenodd" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button type="submit" disabled={loading}
            className="w-full mt-8 bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 px-4 rounded-lg
                       transition-colors shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
            {loading
              ? <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Creating your account…
                </span>
              : 'Submit Registration'
            }
          </button>

          <p className="text-center text-xs text-gray-400 mt-4">
            Documents can also be uploaded later from your Settings page after login.
          </p>
        </form>
      </div>

      {/* Success modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
              <svg className="w-12 h-12 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Registration Successful!</h2>
            <p className="text-gray-600 leading-relaxed mb-6">
              Your account has been created. Log in to complete your profile and
              upload documents for verification.
            </p>
            <button
              onClick={() => navigate('/login', { state: { accountType: 'gym-physio', registered: true } })}
              className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 px-6 rounded-lg transition-colors">
              Continue to Login
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GymPhysioRegisterStep5;

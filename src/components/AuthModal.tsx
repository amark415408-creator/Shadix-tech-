import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, ArrowLeft, ShieldCheck, Gift } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    setAuthModalMode,
    closeAuthModal,
    setupStatus,
    loginWithPassword,
    registerWithPassword,
    claimFirstAdmin,
    loginWithGooglePopup,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [ign, setIgn] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [accountType, setAccountType] = useState<'participant' | 'captain'>('participant');
  const [showPassword, setShowPassword] = useState(false);

  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewCodeNote, setPreviewCodeNote] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setError(null);
    setSuccessMsg(null);
    setPreviewCodeNote(null);
    setResetStep('request');
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginWithPassword(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await registerWithPassword({
        email,
        password,
        displayName,
        ign: ign.trim() || undefined,
        ffUid: ffUid.trim() || undefined,
        phone: phone.trim() || undefined,
        referralCode: referralCode.trim().toUpperCase() || undefined,
        accountType,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await claimFirstAdmin({ email, displayName, password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        previewCode?: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSuccessMsg(res.message);
      if (res.previewCode) {
        setPreviewCodeNote(res.previewCode);
        setResetCode(res.previewCode);
      }
      setResetStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send recovery code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code: resetCode, newPassword }),
      });
      setSuccessMsg(res.message);
      setTimeout(() => {
        setAuthModalMode('login');
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await loginWithGooglePopup();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    authModalMode === 'register'
      ? 'Create Your Account'
      : authModalMode === 'forgot'
        ? 'Recover Password'
        : authModalMode === 'claim-admin'
          ? 'Set Up First Administrator'
          : 'Sign In to SHADIX ESPORTS';

  const inputCls =
    'w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 text-sm text-white placeholder-[#7C68A6] focus:border-[#A855F7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl neon-card bg-[#100B1D] p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-lg p-2 text-[#A78BFA] hover:bg-[#17102B] hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 id="auth-modal-title" className="font-display text-3xl font-bold text-white pr-8">
          {title}
        </h2>
        <p className="mt-1 text-sm text-[#A78BFA]">
          {authModalMode === 'register'
            ? 'Join Free Fire India tournaments as a player or team captain.'
            : authModalMode === 'forgot'
              ? 'Verify your email with a 6-digit recovery code to reset your password.'
              : authModalMode === 'claim-admin'
                ? 'One-time setup to claim administrator access. Locks automatically once saved.'
                : 'Access your matches, wallet, squad rosters, and Room ID credentials.'}
        </p>

        {(authModalMode === 'login' || authModalMode === 'register') && (
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#07050E] border border-[#2E1B54] p-1">
            <button
              type="button"
              onClick={() => setAuthModalMode('login')}
              className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                authModalMode === 'login'
                  ? 'neon-btn text-white'
                  : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthModalMode('register')}
              className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                authModalMode === 'register'
                  ? 'neon-btn text-white'
                  : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              Register
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mt-4 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-3 text-sm text-[#6EE7B7]">
            {successMsg}
          </div>
        )}

        {previewCodeNote && (
          <div className="mt-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-xs text-[#FDE68A]">
            Preview verification code (SMTP not configured):{' '}
            <span className="font-mono text-sm font-bold tabular-nums text-white ml-1">
              {previewCodeNote}
            </span>
          </div>
        )}

        {/* LOGIN FORM */}
        {authModalMode === 'login' && (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="captain@example.com"
                className={inputCls}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-[#DDD6FE]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setAuthModalMode('forgot')}
                  className="text-xs font-semibold text-[#C084FC] hover:text-white hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${inputCls} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2.5 text-[#A78BFA] hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="neon-btn w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* REGISTER FORM */}
        {authModalMode === 'register' && (
          <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
            <div>
              <span className="block text-xs font-medium text-[#DDD6FE] mb-1.5">Account Role</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccountType('participant')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    accountType === 'participant'
                      ? 'border-[#A855F7] bg-[#9333EA]/20 text-white'
                      : 'border-[#2E1B54] bg-[#07050E] text-[#A78BFA] hover:text-white'
                  }`}
                >
                  Participant
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType('captain')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    accountType === 'captain'
                      ? 'border-[#A855F7] bg-[#9333EA]/20 text-white'
                      : 'border-[#2E1B54] bg-[#07050E] text-[#A78BFA] hover:text-white'
                  }`}
                >
                  Team Captain
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="reg-phone" className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  WhatsApp / Phone
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-ign" className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  Free Fire IGN
                </label>
                <input
                  id="reg-ign"
                  type="text"
                  value={ign}
                  onChange={(e) => setIgn(e.target.value)}
                  placeholder="SDX×Aarav"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="reg-uid" className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  FF India UID
                </label>
                <input
                  id="reg-uid"
                  type="text"
                  inputMode="numeric"
                  value={ffUid}
                  onChange={(e) => setFfUid(e.target.value.replace(/\D/g, ''))}
                  placeholder="2481904412"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[#DDD6FE] mb-1">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-[#DDD6FE] mb-1">
                Password (min. 8 characters)
              </label>
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="reg-referral" className="flex items-center gap-1.5 text-xs font-medium text-[#FDE68A] mb-1">
                <Gift className="h-3.5 w-3.5 text-[#F59E0B]" />
                Referral Code (optional)
              </label>
              <input
                id="reg-referral"
                type="text"
                maxLength={20}
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="e.g. SDX4A9B"
                className={`${inputCls} font-mono uppercase`}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="neon-btn mt-1 w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD FORM */}
        {authModalMode === 'forgot' && (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setAuthModalMode('login')}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </button>

            {resetStep === 'request' ? (
              <form onSubmit={handleForgotRequest} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                    Registered Email Address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputCls}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="neon-btn w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer min-h-[44px]"
                >
                  {submitting ? 'Sending Code...' : 'Send Recovery Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetConfirm} className="space-y-4">
                <div>
                  <label htmlFor="reset-code" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                    6-Digit Recovery Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    required
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className={`${inputCls} font-mono text-base tracking-[0.3em] text-center tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-pw" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                    New Password
                  </label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className={inputCls}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="neon-btn w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer min-h-[44px]"
                >
                  {submitting ? 'Updating Password...' : 'Reset Password'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* FIRST-RUN ADMIN SETUP */}
        {authModalMode === 'claim-admin' && (
          <form onSubmit={handleClaimAdmin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-name" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                Administrator Name
              </label>
              <input
                id="admin-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tournament Owner"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="admin-email" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@shadixesports.in"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-[#DDD6FE] mb-1.5">
                Set Admin Password (min. 8 characters)
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a secure password"
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="neon-btn w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {submitting ? 'Setting Up...' : 'Claim Admin Access'}
            </button>
          </form>
        )}

        {/* Google Sign-In Option */}
        {(authModalMode === 'login' || authModalMode === 'register') && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-[#7C68A6]">
              <span className="h-px flex-1 bg-[#2E1B54]" />
              or continue with
              <span className="h-px flex-1 bg-[#2E1B54]" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#2E1B54] bg-[#17102B] py-2.5 text-sm font-medium text-white hover:border-[#A855F7] disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.7-5.5 3.7-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.3 12 2.3 6.7 2.3 2.4 6.6 2.4 11.9S6.7 21.5 12 21.5c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                />
              </svg>
              Continue with Google
            </button>
          </>
        )}

        {setupStatus.needsAdminClaim && authModalMode === 'login' && (
          <div className="mt-5 pt-4 border-t border-[#2E1B54] text-center">
            <button
              type="button"
              onClick={() => setAuthModalMode('claim-admin')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B] hover:underline cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              First-run setup: Claim Administrator Account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

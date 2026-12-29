import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { user, refreshUser } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [ign, setIgn] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user && open) {
      setDisplayName(user.displayName);
      setIgn(user.ign || '');
      setFfUid(user.ffUid || '');
      setPhone(user.phone || '');
      setError(null);
      setSaved(false);
    }
  }, [user, open]);

  if (!open || !user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          ign: ign.trim() || undefined,
          ffUid: ffUid.trim() || undefined,
          phone: phone.trim() || undefined,
        }),
      });
      await refreshUser();
      setSaved(true);
      setTimeout(() => onClose(), 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 text-sm text-white focus:border-[#A855F7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl neon-card bg-[#100B1D] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile dialog"
          className="absolute right-4 top-4 rounded-lg p-2 text-[#A78BFA] hover:bg-[#17102B] hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <h3 id="profile-modal-title" className="font-display text-3xl font-bold text-white pr-8">
          Player Profile
        </h3>
        <p className="mt-1 text-xs text-[#A78BFA]">
          {user.email}
          {user.referralCode ? ` · Referral: ${user.referralCode}` : ''}
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]">
            {error}
          </div>
        )}
        {saved && (
          <div className="mt-4 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-3 text-sm text-[#6EE7B7]">
            Profile updated.
          </div>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-[#DDD6FE] mb-1">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="prof-ign" className="block text-xs font-medium text-[#DDD6FE] mb-1">
              Free Fire India IGN
            </label>
            <input
              id="prof-ign"
              type="text"
              value={ign}
              onChange={(e) => setIgn(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="prof-uid" className="block text-xs font-medium text-[#DDD6FE] mb-1">
              Free Fire India UID (6–14 digits)
            </label>
            <input
              id="prof-uid"
              type="text"
              inputMode="numeric"
              value={ffUid}
              onChange={(e) => setFfUid(e.target.value.replace(/\D/g, ''))}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-medium text-[#DDD6FE] mb-1">
              WhatsApp / Phone
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2E1B54] px-4 py-2.5 text-sm font-medium text-[#DDD6FE] hover:bg-[#17102B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="neon-btn rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

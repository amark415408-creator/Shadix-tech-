import React, { useState, useEffect, useCallback } from 'react';
import { Copy, Check, Lock, KeyRound, RefreshCw, Clock } from 'lucide-react';
import type { MyMatchRegistration } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatINR } from '../utils/scoring';
import { formatCountdown, formatShortDate, getPaymentStatusLabel, ROOM_UNLOCK_WINDOW_MS } from '../utils/validation';

interface MyMatchesViewProps {
  onBrowseTournaments: () => void;
}

export function MyMatchesView({ onBrowseTournaments }: MyMatchesViewProps) {
  const { user, openAuthModal } = useAuth();
  const [matches, setMatches] = useState<MyMatchRegistration[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const loadMatches = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ matches: MyMatchRegistration[] }>('/api/my-matches');
      setMatches(data.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your matches.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  // Live 1-second countdown ticker for the 15-minute Room ID unlock window
  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-[900px] px-4 py-16 text-center sm:px-6">
        <KeyRound className="mx-auto h-10 w-10 text-[#A855F7]" />
        <h2 className="mt-4 font-display text-4xl font-bold text-white">
          Sign in to view your matches
        </h2>
        <p className="mt-2 text-sm text-[#C4B5FD]">
          Registered participants and team captains receive verified slot numbers and Room IDs/passwords 15 minutes before match start.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="neon-btn mt-6 rounded-lg px-6 py-3 text-sm font-semibold cursor-pointer min-h-[44px]"
        >
          Sign In
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#2E1B54]">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
            My Matches &amp; Room Access
          </h2>
          <p className="mt-1 text-sm text-[#C4B5FD]/80">
            Custom Room ID &amp; Password unlock automatically exactly 15 minutes before match start for confirmed entries.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMatches}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#2E1B54] bg-[#100B1D] px-4 py-2.5 text-sm font-medium text-white hover:border-[#A855F7] cursor-pointer min-h-[44px] self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Credentials
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {loading && matches.length === 0 ? (
        <div className="mt-8 space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-[#2E1B54] bg-[#100B1D]" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="mt-8 neon-card rounded-xl p-12 text-center">
          <p className="text-base font-medium text-white">You haven&apos;t registered for any matches yet</p>
          <p className="mt-1 text-sm text-[#A78BFA]">
            Join a Free Fire India lobby to get your slot assignment and 15-minute Room ID unlock timer.
          </p>
          <button
            type="button"
            onClick={onBrowseTournaments}
            className="neon-btn mt-5 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px]"
          >
            Browse Tournaments
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          {matches.map((m) => {
            const unlockAtMs = m.unlockAtIso
              ? new Date(m.unlockAtIso).getTime()
              : new Date(m.startsAt).getTime() - ROOM_UNLOCK_WINDOW_MS;
            const liveRemainingMs = Math.max(0, unlockAtMs - nowMs);
            const isWindowReady = liveRemainingMs === 0;

            return (
              <article
                key={m.id}
                className="neon-card grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-xl p-5 sm:p-6"
              >
                <div className="lg:col-span-7 space-y-3">
                  <p className="text-xs font-medium text-[#C084FC]">
                    <span>{m.mode}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{m.mapName}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Starts {formatShortDate(m.startsAt)}</span>
                  </p>

                  <h3 className="font-display text-3xl font-bold text-white">{m.tournamentTitle}</h3>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#DDD6FE]">
                    <span>
                      Squad: <strong className="text-white">{m.teamName}</strong>
                    </span>
                    <span>
                      IGN: <strong className="text-white">{m.captainIgn}</strong>
                    </span>
                    <span>
                      UID: <span className="font-mono tabular-nums text-white">{m.captainFfUid}</span>
                    </span>
                    {m.slotNumber && (
                      <span>
                        Slot:{' '}
                        <span className="font-mono font-bold tabular-nums text-[#F59E0B]">
                          #{m.slotNumber}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                    <span
                      className={
                        m.paymentStatus === 'approved' || m.paymentStatus === 'free'
                          ? 'text-[#34D399] font-semibold'
                          : m.paymentStatus === 'rejected'
                            ? 'text-[#F87171] font-semibold'
                            : 'text-[#FBBF24] font-semibold'
                      }
                    >
                      {getPaymentStatusLabel(m.paymentStatus)} ({m.paymentMethod})
                    </span>
                    <span className="text-[#A78BFA]">
                      Fee: <span className="font-mono tabular-nums">{formatINR(m.paymentAmount)}</span>
                    </span>
                    {m.paymentUtr && m.paymentUtr !== 'FREE_ENTRY' && m.paymentUtr !== 'WALLET_PAY' && (
                      <span className="text-[#A78BFA]">
                        UTR: <span className="font-mono tabular-nums text-white">{m.paymentUtr}</span>
                      </span>
                    )}
                  </div>

                  {m.paymentStatus === 'rejected' && m.rejectionReason && (
                    <p className="text-xs text-[#FCA5A5]">Reason: {m.rejectionReason}</p>
                  )}
                </div>

                {/* Room ID & Password Panel with 15-min countdown gate */}
                <div className="lg:col-span-5 flex flex-col justify-center rounded-xl border border-[#2E1B54] bg-[#07050E] p-5">
                  {m.canViewRoom && m.roomId ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#34D399]">
                          Room Unlocked · Join Now
                        </span>
                        {m.slotNumber && (
                          <span className="font-mono text-xs tabular-nums text-[#F59E0B]">
                            Slot #{m.slotNumber}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex items-center justify-between rounded-lg border border-[#A855F7]/40 bg-[#100B1D] px-3.5 py-2.5">
                          <div>
                            <p className="text-[11px] text-[#C4B5FD]">Room ID</p>
                            <p className="font-mono text-base font-bold tabular-nums text-white">
                              {m.roomId}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Copy Room ID for ${m.tournamentTitle}`}
                            onClick={() => copyValue(`id-${m.id}`, m.roomId || '')}
                            className="rounded-md p-2 text-[#DDD6FE] hover:bg-[#17102B] cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                          >
                            {copiedKey === `id-${m.id}` ? (
                              <Check className="h-4 w-4 text-[#10B981]" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-[#F59E0B]/40 bg-[#100B1D] px-3.5 py-2.5">
                          <div>
                            <p className="text-[11px] text-[#FCD34D]">Password</p>
                            <p className="font-mono text-base font-bold tabular-nums text-[#F59E0B]">
                              {m.roomPassword || '—'}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Copy Room Password for ${m.tournamentTitle}`}
                            onClick={() => copyValue(`pw-${m.id}`, m.roomPassword || '')}
                            className="rounded-md p-2 text-[#DDD6FE] hover:bg-[#17102B] cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                          >
                            {copiedKey === `pw-${m.id}` ? (
                              <Check className="h-4 w-4 text-[#10B981]" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : m.roomAccessReason === 'waiting_window' ? (
                    <div className="flex items-start gap-3">
                      <Clock className="h-5 w-5 text-[#F59E0B] shrink-0 mt-0.5" />
                      <div className="w-full">
                        <p className="text-sm font-semibold text-white">
                          Unlocks 15 minutes before match
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F59E0B]">
                          {isWindowReady ? 'Ready — click Refresh' : formatCountdown(liveRemainingMs)}
                        </p>
                        <p className="mt-1 text-xs text-[#A78BFA]">
                          Your slot is verified. Room ID &amp; password reveal automatically when the countdown ends.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <Lock className="h-5 w-5 text-[#A78BFA] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-white">Room Credentials Locked</p>
                        <p className="mt-1 text-xs text-[#A78BFA]">
                          {m.paymentStatus === 'pending'
                            ? 'Awaiting manual UPI UTR verification by an admin or moderator.'
                            : m.paymentStatus === 'rejected'
                              ? 'Payment verification rejected. Contact support in Helpdesk.'
                              : 'Room ID & password will be published by the moderator 15 minutes before match start.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

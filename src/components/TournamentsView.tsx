import React, { useState } from 'react';
import { X, Copy, Check, Trophy, Wallet, Info } from 'lucide-react';
import type { Tournament, Team } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatINR } from '../utils/scoring';
import { formatShortDate, getTournamentStatusLabel } from '../utils/validation';

interface TournamentsViewProps {
  tournaments: Tournament[];
  teams: Team[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSelectLeaderboard: (tournamentId: number) => void;
  onRegistered: () => void;
}

export function TournamentsView({
  tournaments,
  teams,
  loading,
  onRefresh,
  onSelectLeaderboard,
  onRegistered,
}: TournamentsViewProps) {
  const { user, openAuthModal, refreshUser } = useAuth();
  const [filter, setFilter] = useState<'all' | 'live' | 'upcoming' | 'completed'>('all');
  const [detailsTournament, setDetailsTournament] = useState<Tournament | null>(null);
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);

  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [teamName, setTeamName] = useState('');
  const [captainIgn, setCaptainIgn] = useState('');
  const [captainFfUid, setCaptainFfUid] = useState('');
  const [paymentMode, setPaymentMode] = useState<'wallet' | 'upi'>('wallet');
  const [paymentUtr, setPaymentUtr] = useState('');
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = tournaments.filter((t) => (filter === 'all' ? true : t.status === filter));

  const openRegisterModal = (t: Tournament) => {
    setDetailsTournament(null);
    if (!user) {
      openAuthModal('login');
      return;
    }
    setSelectedTournament(t);
    setError(null);
    setPaymentUtr('');
    setPaymentProofUrl('');
    setPaymentMode(user.walletBalance >= t.entryFee ? 'wallet' : 'upi');
    const firstTeam = teams[0];
    if (firstTeam) {
      setSelectedTeamId(String(firstTeam.id));
      setTeamName(firstTeam.name);
      setCaptainIgn(firstTeam.members[0]?.ign || user.ign || user.displayName);
      setCaptainFfUid(firstTeam.members[0]?.ffUid || user.ffUid || '');
    } else {
      setSelectedTeamId('');
      setTeamName(user.displayName);
      setCaptainIgn(user.ign || user.displayName);
      setCaptainFfUid(user.ffUid || '');
    }
  };

  const handleTeamSelect = (val: string) => {
    setSelectedTeamId(val);
    const found = teams.find((tm) => String(tm.id) === val);
    if (found) {
      setTeamName(found.name);
      if (found.members[0]) {
        setCaptainIgn(found.members[0].ign);
        setCaptainFfUid(found.members[0].ffUid);
      }
    }
  };

  const copyUpi = async (upi: string) => {
    try {
      await navigator.clipboard.writeText(upi);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTournament) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/tournaments/${selectedTournament.id}/register`, {
        method: 'POST',
        body: JSON.stringify({
          teamId: selectedTeamId ? Number(selectedTeamId) : null,
          teamName: teamName.trim(),
          captainIgn: captainIgn.trim(),
          captainFfUid: captainFfUid.trim(),
          paymentMode: selectedTournament.entryFee > 0 ? paymentMode : 'upi',
          paymentUtr:
            selectedTournament.entryFee > 0 && paymentMode === 'upi' ? paymentUtr.trim() : undefined,
          paymentProofUrl: paymentProofUrl.trim() || undefined,
        }),
      });
      setSelectedTournament(null);
      await Promise.all([onRefresh(), refreshUser()]);
      onRegistered();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#2E1B54]">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Active Tournaments
          </h2>
          <p className="mt-1 text-sm text-[#C4B5FD]/80">
            Battle Royale, Clash Squad &amp; Lone Wolf 1v1 lobbies · Pay via Wallet or UPI UTR.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter tournaments by status"
          className="inline-flex items-center gap-1 rounded-lg bg-[#100B1D] p-1 border border-[#2E1B54] self-start sm:self-auto"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'live', label: 'Live' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[36px] ${
                filter === tab.id ? 'neon-btn' : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-[400px] animate-pulse rounded-xl border border-[#2E1B54] bg-[#100B1D]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8 neon-card rounded-xl p-10 text-center">
          <p className="text-base font-medium text-white">No tournaments match this filter</p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-4 rounded-lg border border-[#2E1B54] px-4 py-2 text-sm text-white hover:border-[#A855F7] cursor-pointer"
          >
            Show All Tournaments
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((t) => {
            const pct = Math.min(100, Math.round((t.approvedSlots / Math.max(1, t.maxSlots)) * 100));
            const isClosed = t.status === 'completed' || t.status === 'cancelled';
            const isFull = t.approvedSlots >= t.maxSlots;

            return (
              <article key={t.id} className="neon-card flex flex-col overflow-hidden rounded-xl transition-colors">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#17102B]">
                  <img
                    src={t.imageUrl}
                    alt={`${t.mapName} battlefield for ${t.title}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#100B1D] via-transparent to-transparent"
                    aria-hidden="true"
                  />
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs font-medium text-[#C4B5FD]">
                    <span
                      className={
                        t.status === 'live'
                          ? 'text-[#10B981] font-semibold'
                          : t.status === 'completed'
                            ? 'text-[#A78BFA]'
                            : 'text-[#3B82F6] font-semibold'
                      }
                    >
                      {getTournamentStatusLabel(t.status)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{t.mode}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{t.mapName}</span>
                  </p>

                  <h3 className="mt-1.5 font-display text-2xl font-bold leading-tight text-white">
                    {t.title}
                  </h3>

                  <p className="mt-1 text-xs text-[#A78BFA]">
                    Starts {formatShortDate(t.startsAt)}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-4 py-3 border-y border-[#2E1B54]">
                    <div>
                      <p className="text-xs text-[#FCD34D]">Prize Pool</p>
                      <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#F59E0B]">
                        {formatINR(t.prizePool)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#C4B5FD]">Entry Fee</p>
                      <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-white">
                        {formatINR(t.entryFee)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs text-[#A78BFA]">
                      <span>Slots</span>
                      <span className="font-mono tabular-nums text-white">
                        {t.approvedSlots} / {t.maxSlots}
                        {t.pendingSlots > 0 ? ` (${t.pendingSlots} pending)` : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2E1B54]">
                      <div
                        className="h-full bg-gradient-to-r from-[#9333EA] to-[#3B82F6]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-5 pt-1 flex items-center gap-2">
                    {!isClosed ? (
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => openRegisterModal(t)}
                        className="neon-btn flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[44px]"
                      >
                        {isFull ? 'Lobby Full' : 'Join Tournament'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectLeaderboard(t.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#F59E0B]/40 bg-[#17102B] px-4 py-2.5 text-sm font-semibold text-[#FCD34D] cursor-pointer min-h-[44px]"
                      >
                        <Trophy className="h-4 w-4" />
                        Results
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDetailsTournament(t)}
                      aria-label={`Details for ${t.title}`}
                      className="rounded-lg border border-[#2E1B54] bg-[#07050E] p-2.5 text-[#DDD6FE] hover:border-[#A855F7] cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      <Info className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectLeaderboard(t.id)}
                      className="rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 text-xs font-medium text-[#DDD6FE] hover:border-[#A855F7] cursor-pointer min-h-[44px]"
                    >
                      Rank
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* TOURNAMENT DETAILS MODAL */}
      {detailsTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg rounded-2xl border border-[#A855F7]/50 bg-[#100B1D] p-6 shadow-2xl space-y-4">
            <button
              type="button"
              onClick={() => setDetailsTournament(null)}
              aria-label="Close tournament details"
              className="absolute right-4 top-4 rounded-lg p-2 text-[#C4B5FD] hover:bg-[#17102B] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <p className="text-xs font-semibold text-[#C084FC]">
              {detailsTournament.mode} · {detailsTournament.mapName}
            </p>
            <h3 className="font-display text-3xl font-bold text-white pr-8">
              {detailsTournament.title}
            </h3>
            <div className="grid grid-cols-2 gap-3 text-sm border-y border-[#2E1B54] py-3">
              <div>
                <p className="text-xs text-[#A78BFA]">Start Time</p>
                <p className="text-white font-medium">{formatShortDate(detailsTournament.startsAt)}</p>
              </div>
              <div>
                <p className="text-xs text-[#A78BFA]">Room ID &amp; Password</p>
                <p className="text-[#6EE7B7] font-medium">15 mins before start</p>
              </div>
              <div>
                <p className="text-xs text-[#FCD34D]">Prize Pool</p>
                <p className="font-mono text-lg font-bold text-[#F59E0B] tabular-nums">
                  {formatINR(detailsTournament.prizePool)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#A78BFA]">Entry Fee</p>
                <p className="font-mono text-lg font-bold text-white tabular-nums">
                  {formatINR(detailsTournament.entryFee)}
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#C4B5FD] mb-1">Rules &amp; Guidelines</p>
              <p className="text-sm text-[#DDD6FE] leading-relaxed">{detailsTournament.rules}</p>
            </div>
            {detailsTournament.winnerTeamName && (
              <p className="text-sm font-semibold text-[#F59E0B]">
                Champion: {detailsTournament.winnerTeamName}
              </p>
            )}
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailsTournament(null)}
                className="rounded-lg border border-[#2E1B54] px-4 py-2 text-sm text-[#DDD6FE] cursor-pointer"
              >
                Close
              </button>
              {detailsTournament.status !== 'completed' && detailsTournament.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => openRegisterModal(detailsTournament)}
                  className="neon-btn rounded-lg px-5 py-2 text-sm font-semibold cursor-pointer"
                >
                  Join Tournament
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REGISTRATION MODAL WITH WALLET OR MANUAL UPI PAYMENT */}
      {selectedTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#A855F7]/50 bg-[#100B1D] p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setSelectedTournament(null)}
              aria-label="Close registration modal"
              className="absolute right-4 top-4 rounded-lg p-2 text-[#C4B5FD] hover:bg-[#17102B] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="text-xs font-medium text-[#C084FC]">
              {selectedTournament.mode} · {selectedTournament.mapName}
            </p>
            <h3 className="mt-1 font-display text-3xl font-bold text-white pr-8">
              Join {selectedTournament.title}
            </h3>

            {error && (
              <div role="alert" className="mt-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmitRegistration} className="mt-5 space-y-4">
              {teams.length > 0 && (
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Saved Squad</label>
                  <select
                    value={selectedTeamId}
                    onChange={(e) => handleTeamSelect(e.target.value)}
                    className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="">Enter manually</option>
                    {teams.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.name} [{tm.tag}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Squad / Player Name</label>
                <input
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Captain IGN</label>
                  <input
                    type="text"
                    required
                    value={captainIgn}
                    onChange={(e) => setCaptainIgn(e.target.value)}
                    className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">FF India UID</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    value={captainFfUid}
                    onChange={(e) => setCaptainFfUid(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 font-mono text-sm tabular-nums text-white"
                  />
                </div>
              </div>

              {selectedTournament.entryFee > 0 && (
                <div className="rounded-xl border border-[#2E1B54] bg-[#07050E] p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMode('wallet')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                        paymentMode === 'wallet'
                          ? 'border-[#10B981] bg-[#064E3B]/40 text-[#6EE7B7]'
                          : 'border-[#2E1B54] text-[#C4B5FD]'
                      }`}
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Wallet (₹{user?.walletBalance ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMode('upi')}
                      className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                        paymentMode === 'upi'
                          ? 'border-[#A855F7] bg-[#9333EA]/25 text-white'
                          : 'border-[#2E1B54] text-[#C4B5FD]'
                      }`}
                    >
                      Manual UPI UTR
                    </button>
                  </div>

                  {paymentMode === 'wallet' ? (
                    <p className="text-xs text-[#A7F3D0]">
                      Instant slot confirmation — ₹{selectedTournament.entryFee} will be deducted from your SHADIX Wallet.
                      {(user?.walletBalance ?? 0) < selectedTournament.entryFee && (
                        <span className="block mt-1 text-[#FCA5A5]">
                          Insufficient balance. Add money in the Wallet tab or pay via UPI UTR.
                        </span>
                      )}
                    </p>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] text-[#A78BFA]">Send {formatINR(selectedTournament.entryFee)} to UPI:</p>
                          <p className="font-mono text-sm font-semibold text-white">{selectedTournament.upiId}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyUpi(selectedTournament.upiId)}
                          className="rounded-md border border-[#2E1B54] bg-[#100B1D] px-3 py-1.5 text-xs text-white cursor-pointer flex items-center gap-1"
                        >
                          {copiedUpi ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedUpi ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        value={paymentUtr}
                        onChange={(e) => setPaymentUtr(e.target.value)}
                        placeholder="Enter 12-digit UPI UTR / Ref"
                        className="w-full rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3 py-2 font-mono text-sm text-white"
                      />
                      <input
                        type="url"
                        value={paymentProofUrl}
                        onChange={(e) => setPaymentProofUrl(e.target.value)}
                        placeholder="Screenshot URL (Optional)"
                        className="w-full rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3 py-2 text-sm text-white"
                      />
                    </>
                  )}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedTournament(null)}
                  className="rounded-lg border border-[#2E1B54] px-4 py-2.5 text-sm text-[#DDD6FE] cursor-pointer min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="neon-btn rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px] disabled:opacity-60"
                >
                  {submitting
                    ? 'Submitting...'
                    : selectedTournament.entryFee <= 0
                      ? 'Confirm Free Slot'
                      : paymentMode === 'wallet'
                        ? `Pay ₹${selectedTournament.entryFee} & Join`
                        : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

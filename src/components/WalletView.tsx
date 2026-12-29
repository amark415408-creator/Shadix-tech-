import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet as WalletIcon,
  ArrowDownLeft,
  ArrowUpRight,
  Copy,
  Check,
  Gift,
  RefreshCw,
} from 'lucide-react';
import type { WalletTransaction } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatINR } from '../utils/scoring';
import { formatShortDate, getPaymentStatusLabel } from '../utils/validation';

interface WalletPayload {
  walletBalance: number;
  winningTotal: number;
  referralCode: string | null;
  defaultUpiId: string;
  minDeposit: number;
  minWithdrawal: number;
  referralBonus: number;
  transactions: WalletTransaction[];
}

export function WalletView() {
  const { user, openAuthModal, refreshUser } = useAuth();
  const [data, setData] = useState<WalletPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');

  const [amount, setAmount] = useState('100');
  const [utr, setUtr] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [upiId, setUpiId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadWallet = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<WalletPayload>('/api/wallet');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Could not load wallet.' });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const copy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-[900px] px-4 py-16 text-center">
        <WalletIcon className="mx-auto h-10 w-10 text-[#A855F7]" />
        <h2 className="mt-4 font-display text-4xl font-bold text-white">
          Sign in to access your SHADIX Wallet
        </h2>
        <p className="mt-2 text-sm text-[#A78BFA]">
          Add money via UPI for instant tournament entry, track winnings, and request fast withdrawals.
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

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(amount),
          utr: utr.trim(),
          proofUrl: proofUrl.trim() || undefined,
        }),
      });
      setUtr('');
      setProofUrl('');
      setFeedback({
        type: 'ok',
        msg: 'Add money request submitted. Balance updates once an admin verifies your UTR.',
      });
      await loadWallet();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Deposit failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(amount),
          upiId: upiId.trim(),
        }),
      });
      setUpiId('');
      setFeedback({
        type: 'ok',
        msg: 'Withdrawal request submitted. Amount reserved and queued for UPI payout.',
      });
      await Promise.all([loadWallet(), refreshUser()]);
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Withdrawal failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const balance = data?.walletBalance ?? user.walletBalance ?? 0;
  const winnings = data?.winningTotal ?? user.winningTotal ?? 0;
  const adminUpi = data?.defaultUpiId ?? 'shadixesports@upi';

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#2E1B54]">
        <div>
          <h2 className="font-display text-4xl font-bold text-white">Wallet &amp; Payouts</h2>
          <p className="mt-1 text-sm text-[#C4B5FD]/80">
            Add money via UPI, pay tournament fees in one tap, or withdraw winnings to your UPI ID.
          </p>
        </div>
        <button
          type="button"
          onClick={loadWallet}
          className="inline-flex items-center gap-2 rounded-lg border border-[#2E1B54] bg-[#100B1D] px-4 py-2 text-sm text-white hover:border-[#A855F7] cursor-pointer self-start sm:self-auto min-h-[42px]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Balance KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#A855F7]/50 bg-gradient-to-br from-[#2E1065]/70 to-[#100B1D] p-5">
          <p className="text-xs font-medium text-[#C4B5FD]">Available Balance</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
            ₹{balance.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-[#A78BFA]">Usable for tournament entry &amp; withdrawal</p>
        </div>

        <div className="rounded-xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#451A03]/50 to-[#100B1D] p-5">
          <p className="text-xs font-medium text-[#FCD34D]">Total Winnings</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#F59E0B]">
            ₹{winnings.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-[#FDE68A]/70">Verified prize payouts credited</p>
        </div>

        <div className="rounded-xl border border-[#10B981]/40 bg-gradient-to-br from-[#064E3B]/40 to-[#100B1D] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#6EE7B7] flex items-center gap-1.5">
              <Gift className="h-3.5 w-3.5" />
              Refer &amp; Earn (₹{data?.referralBonus ?? 15} / signup)
            </p>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="font-mono text-2xl font-bold text-white">
              {data?.referralCode || user.referralCode || 'Generating...'}
            </p>
            {(data?.referralCode || user.referralCode) && (
              <button
                type="button"
                onClick={() => copy('ref', data?.referralCode || user.referralCode || '')}
                className="rounded-lg border border-[#10B981]/40 bg-[#064E3B]/40 px-3 py-1.5 text-xs font-medium text-[#6EE7B7] hover:bg-[#064E3B]/60 cursor-pointer flex items-center gap-1"
              >
                {copiedKey === 'ref' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'ref' ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-[#A7F3D0]/70">Share this code when friends register</p>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7]'
              : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Action Panel + Transaction History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 neon-card rounded-xl p-6">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#07050E] p-1 border border-[#2E1B54]">
            <button
              type="button"
              onClick={() => {
                setMode('deposit');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium cursor-pointer min-h-[40px] ${
                mode === 'deposit' ? 'neon-btn' : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              Add Money
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('withdraw');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium cursor-pointer min-h-[40px] ${
                mode === 'withdraw' ? 'neon-btn' : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              Withdraw
            </button>
          </div>

          {mode === 'deposit' ? (
            <form onSubmit={handleDeposit} className="mt-5 space-y-4">
              <div className="rounded-lg border border-[#2E1B54] bg-[#07050E] p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-[#A78BFA]">Send via GPay / PhonePe / Paytm</p>
                  <p className="font-mono text-sm font-semibold text-white">{adminUpi}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copy('upi', adminUpi)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#2E1B54] bg-[#17102B] px-3 py-1.5 text-xs text-white cursor-pointer"
                >
                  {copiedKey === 'upi' ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'upi' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  Amount (INR · Min ₹{data?.minDeposit ?? 20})
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {['50', '100', '200', '500'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(preset)}
                      className={`rounded-md border py-1.5 font-mono text-xs tabular-nums cursor-pointer ${
                        amount === preset
                          ? 'border-[#A855F7] bg-[#A855F7]/20 text-white'
                          : 'border-[#2E1B54] bg-[#07050E] text-[#A78BFA]'
                      }`}
                    >
                      ₹{preset}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  required
                  min={data?.minDeposit ?? 20}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 font-mono text-sm tabular-nums text-white focus:border-[#A855F7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  12-Digit UPI UTR / Transaction Ref
                </label>
                <input
                  type="text"
                  required
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="432198765432"
                  className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#A855F7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  Screenshot URL (Optional)
                </label>
                <input
                  type="url"
                  value={proofUrl}
                  onChange={(e) => setProofUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 text-sm text-white focus:border-[#A855F7] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="neon-btn w-full rounded-lg py-3 text-sm font-semibold cursor-pointer min-h-[44px] disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : `Submit Add Money (₹${amount || 0})`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleWithdraw} className="mt-5 space-y-4">
              <p className="text-xs text-[#C4B5FD]">
                Minimum withdrawal: ₹{data?.minWithdrawal ?? 50}. Payouts are manually verified and transferred to your UPI ID.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  Withdrawal Amount (INR)
                </label>
                <input
                  type="number"
                  required
                  min={data?.minWithdrawal ?? 50}
                  max={balance}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 font-mono text-sm tabular-nums text-white focus:border-[#A855F7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#DDD6FE] mb-1">
                  Your Receiving UPI ID
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@ybl"
                  className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#A855F7] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || balance < (data?.minWithdrawal ?? 50)}
                className="neon-btn w-full rounded-lg py-3 text-sm font-semibold cursor-pointer min-h-[44px] disabled:opacity-50"
              >
                {submitting ? 'Requesting...' : `Request Withdrawal (₹${amount || 0})`}
              </button>
            </form>
          )}
        </div>

        {/* Transaction History */}
        <div className="lg:col-span-7 neon-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#2E1B54]">
            <h3 className="font-display text-2xl font-bold text-white">Transaction History</h3>
          </div>
          {!data?.transactions?.length ? (
            <div className="p-10 text-center text-sm text-[#A78BFA]">
              No wallet transactions yet. Add funds or join a tournament to see history here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Reference / Note</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2E1B54]">
                  {data.transactions.map((tx) => {
                    const isCredit =
                      tx.type === 'deposit' ||
                      tx.type === 'prize_payout' ||
                      tx.type === 'referral_bonus' ||
                      tx.type === 'refund';
                    return (
                      <tr key={tx.id} className="hover:bg-[#17102B]/50">
                        <td className="py-3 px-4">
                          <p className="font-medium text-white capitalize">
                            {tx.type.replace('_', ' ')}
                          </p>
                          <p className="text-[11px] text-[#A78BFA]">{formatShortDate(tx.createdAt)}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#DDD6FE]">
                          <p>{tx.note || '—'}</p>
                          {(tx.utr || tx.upiId) && (
                            <p className="font-mono text-[11px] text-[#A78BFA]">
                              {tx.utr ? `UTR: ${tx.utr}` : `UPI: ${tx.upiId}`}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span
                            className={
                              tx.status === 'approved' || tx.status === 'completed'
                                ? 'text-[#34D399]'
                                : tx.status === 'rejected'
                                  ? 'text-[#F87171]'
                                  : 'text-[#FBBF24]'
                            }
                          >
                            {getPaymentStatusLabel(tx.status)}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                            isCredit ? 'text-[#34D399]' : 'text-[#F87171]'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

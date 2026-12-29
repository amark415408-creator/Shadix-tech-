import React, { useState, useEffect, useCallback } from 'react';
import { Bell, CheckCheck, MessageSquare, ShieldCheck, Info, Trash2 } from 'lucide-react';
import type { NotificationItem, SupportTicket } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatShortDate } from '../utils/validation';

interface HubProps {
  initialSection?: 'notifications' | 'support' | 'about';
  onUnreadChange?: (count: number) => void;
}

export function CommunityHubView({ initialSection = 'notifications', onUnreadChange }: HubProps) {
  const { user, openAuthModal, logout } = useAuth();
  const [section, setSection] = useState<'notifications' | 'support' | 'about'>(initialSection);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [category, setCategory] = useState('Payment');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/notifications',
      );
      setNotifs(res.notifications);
      onUnreadChange?.(res.unreadCount);
    } catch {
      // ignore
    }
  }, [user, onUnreadChange]);

  const loadTickets = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ tickets: SupportTicket[] }>('/api/support');
      setTickets(res.tickets);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
    loadTickets();
  }, [loadNotifications, loadTickets]);

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ markAll: true }),
    });
    await loadNotifications();
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/support', {
        method: 'POST',
        body: JSON.stringify({ category, subject: subject.trim(), message: message.trim() }),
      });
      setSubject('');
      setMessage('');
      setFeedback({ type: 'ok', msg: 'Support ticket submitted. Our team will reply shortly.' });
      await loadTickets();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to submit ticket.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await apiRequest('/api/auth/account', { method: 'DELETE' });
      await logout();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Could not delete account.' });
    }
  };

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#2E1B54]">
        <div>
          <h2 className="font-display text-4xl font-bold text-white">
            Notifications, Support &amp; Account
          </h2>
          <p className="mt-1 text-sm text-[#C4B5FD]/80">
            Stay updated on Room ID releases, wallet approvals, and platform rules.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#100B1D] p-1 border border-[#2E1B54]">
          {(
            [
              { id: 'notifications', label: 'Notifications', icon: Bell },
              { id: 'support', label: 'Support', icon: MessageSquare },
              { id: 'about', label: 'Privacy & About', icon: Info },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap min-h-[36px] ${
                  section === tab.id ? 'neon-btn' : 'text-[#C4B5FD] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {section === 'notifications' && (
        <>
          {!user ? (
            <div className="neon-card rounded-xl p-10 text-center">
              <p className="text-white font-medium">Sign in to view your notifications</p>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="neon-btn mt-4 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3.5 py-2 text-xs font-medium text-[#DDD6FE] hover:border-[#A855F7] cursor-pointer"
                >
                  <CheckCheck className="h-4 w-4 text-[#10B981]" />
                  Mark All Read
                </button>
              </div>
              {notifs.length === 0 ? (
                <div className="neon-card rounded-xl p-10 text-center text-sm text-[#A78BFA]">
                  No notifications yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {notifs.map((n) => (
                    <article
                      key={n.id}
                      className={`neon-card rounded-xl p-5 flex items-start justify-between gap-4 ${
                        !n.isRead ? 'border-[#A855F7]/70 bg-[#17102B]/90' : ''
                      }`}
                    >
                      <div>
                        <p className="text-xs text-[#A78BFA]">
                          <span className="capitalize font-medium text-[#C084FC]">{n.type}</span>
                          {' · '}
                          {formatShortDate(n.createdAt)}
                          {!n.isRead ? ' · Unread' : ''}
                        </p>
                        <h3 className="mt-1 text-base font-semibold text-white">{n.title}</h3>
                        <p className="mt-1 text-sm text-[#DDD6FE]">{n.message}</p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {section === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {!user ? (
            <div className="lg:col-span-12 neon-card rounded-xl p-10 text-center">
              <p className="text-white font-medium">Sign in to contact SHADIX ESPORTS support</p>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="neon-btn mt-4 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmitTicket} className="lg:col-span-5 neon-card rounded-xl p-6 space-y-4">
                <h3 className="font-display text-2xl font-bold text-white">Submit Support Ticket</h3>
                {feedback && (
                  <div
                    role={feedback.type === 'err' ? 'alert' : 'status'}
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      feedback.type === 'ok'
                        ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7]'
                        : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]'
                    }`}
                  >
                    {feedback.msg}
                  </div>
                )}
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-sm text-white"
                  >
                    <option>Payment</option>
                    <option>Withdrawal</option>
                    <option>Room Access</option>
                    <option>Tournament</option>
                    <option>Account</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="UTR verification pending"
                    className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Message</label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Include tournament name, UTR number, or Free Fire India UID..."
                    className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="neon-btn w-full rounded-lg py-2.5 text-sm font-semibold cursor-pointer min-h-[42px]"
                >
                  {submitting ? 'Sending...' : 'Send Ticket'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h3 className="font-display text-2xl font-bold text-white">My Tickets</h3>
                {tickets.length === 0 ? (
                  <div className="neon-card rounded-xl p-8 text-center text-sm text-[#A78BFA]">
                    No support tickets submitted yet.
                  </div>
                ) : (
                  tickets.map((tk) => (
                    <article key={tk.id} className="neon-card rounded-xl p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#C084FC]">{tk.category}</span>
                        <span
                          className={
                            tk.status === 'resolved'
                              ? 'text-[#34D399] font-semibold'
                              : 'text-[#FBBF24] font-semibold'
                          }
                        >
                          {tk.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h4 className="text-base font-semibold text-white">{tk.subject}</h4>
                      <p className="text-sm text-[#DDD6FE]">{tk.message}</p>
                      {tk.adminReply && (
                        <div className="mt-3 rounded-lg border border-[#10B981]/30 bg-[#064E3B]/20 p-3 text-xs text-[#A7F3D0]">
                          <strong>Admin Reply:</strong> {tk.adminReply}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {section === 'about' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="neon-card rounded-xl p-6 space-y-3">
            <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#10B981]" />
              Fair Play, Privacy &amp; Rules
            </h3>
            <p className="text-sm text-[#DDD6FE] leading-relaxed">
              SHADIX ESPORTS operates mobile-only Free Fire India custom room tournaments. Emulators, scripts, or teaming outside assigned slots result in immediate disqualification without refund.
            </p>
            <p className="text-sm text-[#DDD6FE] leading-relaxed">
              Custom Room IDs and passwords are never public and unlock strictly 15 minutes before match start inside My Matches for confirmed participants and team captains only.
            </p>
          </div>

          <div className="neon-card rounded-xl p-6 space-y-3">
            <h3 className="font-display text-2xl font-bold text-white">About SHADIX ESPORTS</h3>
            <p className="text-sm text-[#DDD6FE] leading-relaxed">
              Supported Modes: Battle Royale (Solo, Duo, Squad), Clash Squad 4v4, and Lone Wolf 1v1. Prize payouts and UPI withdrawals are processed manually by verified moderators.
            </p>
            {user && user.role !== 'admin' && (
              <div className="pt-4 border-t border-[#2E1B54]">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F87171] hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete My Account
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirm Permanent Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-xs text-[#C4B5FD] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

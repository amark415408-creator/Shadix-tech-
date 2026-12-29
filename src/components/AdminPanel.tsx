import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  Users,
  Trophy,
  CreditCard,
  Shield,
  KeyRound,
  BarChart3,
  Crown,
  Bell,
  Headphones,
  Settings,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Wallet,
  UserCheck,
  Rocket,
  Clock,
  Pencil,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type {
  AdminOverview,
  AdminRegistration,
  AuditLogItem,
  AuthUser,
  MatchResultItem,
  SupportTicket,
  Team,
  Tournament,
  WalletTransaction,
} from '../types/api';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { calculateMatchScore, formatINR } from '../utils/scoring';
import {
  formatShortDate,
  getPaymentStatusLabel,
  getRoleLabel,
  isStaffRole,
} from '../utils/validation';

interface AdminPanelProps {
  tournaments: Tournament[];
  onRefreshTournaments: () => Promise<void>;
}

type AdminSection =
  | 'dashboard'
  | 'users'
  | 'tournaments'
  | 'payments'
  | 'participants'
  | 'teams'
  | 'rooms'
  | 'results'
  | 'notifications'
  | 'support'
  | 'audit'
  | 'settings';

export function AdminPanel({ tournaments, onRefreshTournaments }: AdminPanelProps) {
  const { user, openAuthModal } = useAuth();
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [recentActivities, setRecentActivities] = useState<AuditLogItem[]>([]);
  const [registrations, setRegistrations] = useState<AdminRegistration[]>([]);
  const [walletTxns, setWalletTxns] = useState<WalletTransaction[]>([]);
  const [paySubTab, setPaySubTab] = useState<'entries' | 'deposits' | 'withdrawals'>('entries');
  const [payFilter, setPayFilter] = useState<string>('all');

  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<AuthUser | null>(null);
  const [walletDelta, setWalletDelta] = useState('50');
  const [walletNote, setWalletNote] = useState('Bonus credit');

  const [teamsList, setTeamsList] = useState<Team[]>([]);
  const [participantsTournamentId, setParticipantsTournamentId] = useState<string>('all');

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, { reply: string; status: string }>>({});

  const [config, setConfig] = useState<Record<string, string>>({
    default_upi_id: 'shadixesports@upi',
    min_deposit: '20',
    min_withdrawal: '50',
    referral_bonus: '15',
    support_whatsapp: '',
    room_release_minutes: '15',
  });

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Create tournament form
  const [newTitle, setNewTitle] = useState('');
  const [newMode, setNewMode] = useState<'Squad' | 'Duo' | 'Solo' | 'Clash Squad' | 'Lone Wolf 1v1'>('Squad');
  const [newMap, setNewMap] = useState<'Bermuda' | 'Purgatory' | 'Kalahari' | 'Alpine' | 'NeXTerra'>('Bermuda');
  const [newEntryFee, setNewEntryFee] = useState('100');
  const [newPrizePool, setNewPrizePool] = useState('10000');
  const [newMaxSlots, setNewMaxSlots] = useState('12');
  const [newStartsAt, setNewStartsAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [newUpiId, setNewUpiId] = useState('shadixesports@upi');
  const [newRules, setNewRules] = useState('Official Free Fire India Esports rules apply. No emulators or hacks allowed.');

  // Edit tournament modal
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [editDraft, setEditDraft] = useState({
    title: '',
    status: 'upcoming',
    entryFee: '0',
    prizePool: '0',
    maxSlots: '12',
    startsAt: '',
    upiId: '',
  });

  // Room publisher drafts
  const [roomDrafts, setRoomDrafts] = useState<
    Record<
      number,
      {
        roomId: string;
        roomPassword: string;
        roomPublished: boolean;
        roomEarlyOverride: boolean;
        startsAt: string;
        status: string;
      }
    >
  >({});

  // Results & winner payout
  const [scoreTournamentId, setScoreTournamentId] = useState<number>(tournaments[0]?.id ?? 0);
  const [matchResultsList, setMatchResultsList] = useState<MatchResultItem[]>([]);
  const [matchNumber, setMatchNumber] = useState('1');
  const [scoreTeamName, setScoreTeamName] = useState('');
  const [scoreTeamTag, setScoreTeamTag] = useState('SDX');
  const [scorePlacement, setScorePlacement] = useState('1');
  const [scoreKills, setScoreKills] = useState('6');
  const [winnerTeamName, setWinnerTeamName] = useState('');
  const [winnerUserId, setWinnerUserId] = useState('');
  const [winnerPayout, setWinnerPayout] = useState('0');

  // Notifications composer
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifTarget, setNotifTarget] = useState<'all' | 'captain' | 'participant' | 'moderator' | 'user'>('all');
  const [notifUserId, setNotifUserId] = useState('');
  const [notifType, setNotifType] = useState<'info' | 'room' | 'wallet' | 'tournament' | 'winner'>('info');

  const notify = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4500);
  };

  useEffect(() => {
    if (!scoreTournamentId && tournaments.length > 0) {
      setScoreTournamentId(tournaments[0].id);
    }
    const drafts: typeof roomDrafts = {};
    for (const t of tournaments) {
      drafts[t.id] = {
        roomId: t.roomId ?? '',
        roomPassword: t.roomPassword ?? '',
        roomPublished: t.roomPublished,
        roomEarlyOverride: t.roomEarlyOverride,
        startsAt: t.startsAt ? new Date(t.startsAt).toISOString().slice(0, 16) : '',
        status: t.status,
      };
    }
    setRoomDrafts(drafts);
  }, [tournaments, scoreTournamentId]);

  const loadOverview = useCallback(async () => {
    if (!isStaffRole(user?.role)) return;
    try {
      const data = await apiRequest<{ overview: AdminOverview; recentActivities: AuditLogItem[] }>(
        '/api/admin/overview',
      );
      setOverview(data.overview);
      setRecentActivities(data.recentActivities || []);
    } catch (err) {
      console.error(err);
    }
  }, [user?.role]);

  const loadRegistrations = useCallback(async () => {
    if (!isStaffRole(user?.role)) return;
    setLoading(true);
    try {
      const q = section === 'participants' ? 'all' : payFilter;
      const data = await apiRequest<{ registrations: AdminRegistration[] }>(
        `/api/admin/registrations?status=${encodeURIComponent(q)}`,
      );
      setRegistrations(data.registrations);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load registrations.');
    } finally {
      setLoading(false);
    }
  }, [user?.role, payFilter, section]);

  const loadWalletTxns = useCallback(async (type: 'deposit' | 'withdrawal') => {
    if (!isStaffRole(user?.role)) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ transactions: WalletTransaction[] }>(
        `/api/admin/wallet-transactions?type=${type}`,
      );
      setWalletTxns(data.transactions);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load wallet queue.');
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  const loadUsers = useCallback(async () => {
    if (!isStaffRole(user?.role)) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ users: AuthUser[] }>('/api/admin/users');
      setUsersList(data.users);
      if (selectedUser) {
        const refreshed = data.users.find((u) => u.id === selectedUser.id);
        if (refreshed) setSelectedUser(refreshed);
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [user?.role, selectedUser]);

  const loadTeams = useCallback(async () => {
    if (!isStaffRole(user?.role)) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ teams: Team[] }>('/api/teams');
      setTeamsList(data.teams);
    } catch {
      setTeamsList([]);
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  const loadResults = useCallback(async () => {
    if (!scoreTournamentId) return;
    try {
      const data = await apiRequest<{ matches: MatchResultItem[] }>(
        `/api/tournaments/${scoreTournamentId}/leaderboard`,
      );
      setMatchResultsList(data.matches);
    } catch (err) {
      console.error(err);
    }
  }, [scoreTournamentId]);

  const loadSupport = useCallback(async () => {
    if (!isStaffRole(user?.role)) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ tickets: SupportTicket[] }>('/api/admin/support');
      setTickets(data.tickets);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load tickets.');
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  const loadAuditLogs = useCallback(async () => {
    if (!isStaffRole(user?.role)) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ logs: AuditLogItem[] }>('/api/admin/audit-logs');
      setAuditLogs(data.logs);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  const loadConfig = useCallback(async () => {
    if (user?.role !== 'admin') return;
    try {
      const data = await apiRequest<{ config: Record<string, string> }>('/api/admin/config');
      setConfig((prev) => ({ ...prev, ...data.config }));
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load settings.');
    }
  }, [user?.role]);

  useEffect(() => {
    if (!isStaffRole(user?.role)) return;
    loadOverview();
    if (section === 'payments') {
      if (paySubTab === 'entries') loadRegistrations();
      else loadWalletTxns(paySubTab === 'deposits' ? 'deposit' : 'withdrawal');
    }
    if (section === 'participants') loadRegistrations();
    if (section === 'users' || section === 'results' || section === 'notifications') loadUsers();
    if (section === 'teams') loadTeams();
    if (section === 'results') loadResults();
    if (section === 'support') loadSupport();
    if (section === 'audit') loadAuditLogs();
    if (section === 'settings') loadConfig();
  }, [
    section,
    paySubTab,
    user?.role,
    loadOverview,
    loadRegistrations,
    loadWalletTxns,
    loadUsers,
    loadTeams,
    loadResults,
    loadSupport,
    loadAuditLogs,
    loadConfig,
  ]);

  // Real database chart series for Platform Overview
  const chartData = useMemo(() => {
    if (tournaments.length === 0) {
      return [{ name: 'No Data', slots: 0, approved: 0, pending: 0 }];
    }
    return tournaments.slice(0, 6).map((t) => ({
      name: t.title.length > 14 ? `${t.title.slice(0, 14)}…` : t.title,
      slots: t.maxSlots,
      approved: t.approvedSlots,
      pending: t.pendingSlots,
    }));
  }, [tournaments]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.ign && u.ign.toLowerCase().includes(q)) ||
        (u.ffUid && u.ffUid.includes(q)),
    );
  }, [usersList, userSearch]);

  const filteredParticipants = useMemo(() => {
    if (participantsTournamentId === 'all') return registrations;
    return registrations.filter((r) => String(r.tournamentId) === participantsTournamentId);
  }, [registrations, participantsTournamentId]);

  if (!user || !isStaffRole(user.role)) {
    return (
      <section className="mx-auto max-w-[900px] px-4 py-16 text-center sm:px-6">
        <Shield className="mx-auto h-10 w-10 text-[#A855F7]" />
        <h2 className="mt-4 font-display text-4xl font-bold text-white">Staff Access Required</h2>
        <p className="mt-2 text-sm text-[#A78BFA]">
          Sign in with an Administrator or Moderator account to manage tournaments, verify payments &amp; wallets, and release Room IDs.
        </p>
        {!user && (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="neon-btn mt-6 rounded-lg px-6 py-3 text-sm font-semibold text-white cursor-pointer min-h-[44px]"
          >
            Sign In
          </button>
        )}
      </section>
    );
  }

  // Action Handlers
  const handleReviewEntry = async (reg: AdminRegistration, decision: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/admin/registrations/${reg.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          rejectionReason: decision === 'rejected' ? 'UTR could not be verified in UPI statement.' : undefined,
        }),
      });
      notify('ok', `Entry for ${reg.teamNameSnapshot} marked ${decision}.`);
      await Promise.all([loadRegistrations(), loadOverview(), onRefreshTournaments()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Review update failed.');
    }
  };

  const handleReviewWallet = async (txn: WalletTransaction, decision: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/admin/wallet-transactions/${txn.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          rejectionReason:
            decision === 'rejected'
              ? txn.type === 'withdrawal'
                ? 'UPI ID verification failed — amount refunded to wallet.'
                : 'Deposit UTR could not be matched.'
              : undefined,
        }),
      });
      notify('ok', `${txn.type === 'deposit' ? 'Deposit' : 'Withdrawal'} ₹${txn.amount} ${decision}.`);
      await Promise.all([
        loadWalletTxns(txn.type === 'deposit' ? 'deposit' : 'withdrawal'),
        loadOverview(),
      ]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Wallet review failed.');
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          mode: newMode,
          mapName: newMap,
          entryFee: Number(newEntryFee) || 0,
          prizePool: Number(newPrizePool) || 0,
          maxSlots: Number(newMaxSlots) || 12,
          startsAt: new Date(newStartsAt).toISOString(),
          upiId: newUpiId.trim(),
          rules: newRules.trim(),
          status: 'upcoming',
        }),
      });
      setNewTitle('');
      notify('ok', 'Tournament created & broadcast notification sent.');
      await Promise.all([onRefreshTournaments(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create tournament.');
    }
  };

  const handleOpenEditTournament = (t: Tournament) => {
    setEditingTournament(t);
    setEditDraft({
      title: t.title,
      status: t.status,
      entryFee: String(t.entryFee),
      prizePool: String(t.prizePool),
      maxSlots: String(t.maxSlots),
      startsAt: t.startsAt ? new Date(t.startsAt).toISOString().slice(0, 16) : '',
      upiId: t.upiId,
    });
  };

  const handleSaveEditTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTournament) return;
    try {
      await apiRequest(`/api/admin/tournaments/${editingTournament.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editDraft.title.trim(),
          status: editDraft.status,
          entryFee: Number(editDraft.entryFee) || 0,
          prizePool: Number(editDraft.prizePool) || 0,
          maxSlots: Number(editDraft.maxSlots) || 12,
          startsAt: editDraft.startsAt ? new Date(editDraft.startsAt).toISOString() : undefined,
          upiId: editDraft.upiId.trim(),
        }),
      });
      setEditingTournament(null);
      notify('ok', 'Tournament updated.');
      await Promise.all([onRefreshTournaments(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleSaveRoom = async (tId: number) => {
    const draft = roomDrafts[tId];
    if (!draft) return;
    try {
      await apiRequest(`/api/admin/tournaments/${tId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          roomId: draft.roomId.trim() || null,
          roomPassword: draft.roomPassword.trim() || null,
          roomPublished: draft.roomPublished,
          roomEarlyOverride: draft.roomEarlyOverride,
          startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : undefined,
          status: draft.status,
        }),
      });
      notify(
        'ok',
        draft.roomPublished
          ? draft.roomEarlyOverride
            ? 'Room published & unlocked immediately (override enabled).'
            : 'Room saved. Auto-unlocks for approved squads 15 mins before start.'
          : 'Room settings saved.',
      );
      await Promise.all([onRefreshTournaments(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save room settings.');
    }
  };

  const handleDeleteTournament = async (tId: number) => {
    try {
      await apiRequest(`/api/admin/tournaments/${tId}`, { method: 'DELETE' });
      notify('ok', 'Tournament deleted.');
      await Promise.all([onRefreshTournaments(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleAddScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreTournamentId) return;
    try {
      await apiRequest(`/api/admin/tournaments/${scoreTournamentId}/results`, {
        method: 'POST',
        body: JSON.stringify({
          matchNumber: Number(matchNumber) || 1,
          teamName: scoreTeamName.trim(),
          teamTag: scoreTeamTag.trim().toUpperCase(),
          placement: Number(scorePlacement) || 12,
          kills: Number(scoreKills) || 0,
        }),
      });
      setScoreTeamName('');
      notify('ok', 'Match score added to live leaderboard.');
      await Promise.all([loadResults(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not add score.');
    }
  };

  const handleDeleteScore = async (resultId: number) => {
    try {
      await apiRequest(`/api/admin/results/${resultId}`, { method: 'DELETE' });
      await loadResults();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete result.');
    }
  };

  const handleAnnounceWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreTournamentId) return;
    try {
      await apiRequest(`/api/admin/tournaments/${scoreTournamentId}/winner`, {
        method: 'POST',
        body: JSON.stringify({
          winnerTeamName: winnerTeamName.trim(),
          winnerUserId: winnerUserId ? Number(winnerUserId) : null,
          payoutAmount: Number(winnerPayout) || 0,
        }),
      });
      setWinnerTeamName('');
      setWinnerPayout('0');
      notify('ok', 'Winner announced, tournament completed, and wallet prize credited!');
      await Promise.all([onRefreshTournaments(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Winner announcement failed.');
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          title: notifTitle.trim(),
          message: notifMsg.trim(),
          targetRole: notifTarget,
          userId: notifTarget === 'user' && notifUserId ? Number(notifUserId) : null,
          type: notifType,
        }),
      });
      setNotifTitle('');
      setNotifMsg('');
      notify('ok', 'Notification sent successfully.');
      await loadOverview();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Notification failed.');
    }
  };

  const handleReplyTicket = async (ticketId: number) => {
    const draft = replyDrafts[ticketId];
    if (!draft?.reply?.trim()) {
      notify('err', 'Write a reply message before saving.');
      return;
    }
    try {
      await apiRequest(`/api/admin/support/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: draft.status || 'resolved',
          adminReply: draft.reply.trim(),
        }),
      });
      notify('ok', 'Ticket reply sent & user notified.');
      await Promise.all([loadSupport(), loadOverview()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Reply failed.');
    }
  };

  const handleRoleUpdate = async (targetUser: AuthUser, role: string, isActive?: boolean) => {
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({
          role,
          ...(typeof isActive === 'boolean' ? { isActive } : {}),
        }),
      });
      notify('ok', `Updated ${targetUser.displayName}.`);
      await loadUsers();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  const handleAdjustWallet = async (targetUser: AuthUser, direction: 1 | -1) => {
    const amount = Math.abs(Number(walletDelta) || 0);
    if (!amount) return;
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({
          walletDelta: amount * direction,
          walletNote: walletNote.trim() || 'Admin manual adjustment',
        }),
      });
      notify('ok', `${direction > 0 ? 'Credited' : 'Debited'} ₹${amount} for ${targetUser.displayName}.`);
      await loadUsers();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Wallet adjustment failed.');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/config', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      notify('ok', 'Global platform settings saved.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const totalPendingQueues =
    (overview?.pendingPayments ?? 0) +
    (overview?.pendingDeposits ?? 0) +
    (overview?.pendingWithdrawals ?? 0);

  const navGroups: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'Manage Users', icon: Users },
    { id: 'tournaments', label: 'Manage Tournaments', icon: Trophy },
    { id: 'payments', label: 'Payments & Wallet', icon: CreditCard, badge: totalPendingQueues },
    { id: 'participants', label: 'Participants', icon: UserCheck },
    { id: 'teams', label: 'Manage Teams', icon: Shield },
    { id: 'rooms', label: 'Publish Room', icon: KeyRound },
    { id: 'results', label: 'Results & Winners', icon: Crown },
    { id: 'notifications', label: 'Send Notification', icon: Bell },
    { id: 'support', label: 'Manage Support', icon: Headphones, badge: overview?.openTickets ?? 0 },
    { id: 'audit', label: 'Audit Logs', icon: FileText },
    { id: 'settings', label: 'Admin Settings', icon: Settings, adminOnly: true },
  ];

  const visibleNav = navGroups.filter((item) => !item.adminOnly || user.role === 'admin');
  const previewScore = calculateMatchScore(Number(scorePlacement) || 12, Number(scoreKills) || 0);
  const inputCls =
    'w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-sm text-white placeholder-[#7C68A6] focus:border-[#A855F7] focus:outline-none';

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* LEFT SIDEBAR (Matches SHADIX Admin Panel Blueprint) */}
        <aside className="lg:w-64 shrink-0 rounded-2xl neon-card bg-[#0D0819] p-4 flex flex-col">
          <div className="pb-4 mb-3 border-b border-[#2E1B54] text-center">
            <div className="inline-flex items-center justify-center h-11 w-11 rounded-xl bg-gradient-to-br from-[#9333EA] to-[#F59E0B] shadow-[0_0_20px_rgba(168,85,247,0.45)]">
              <Crown className="h-6 w-6 text-white" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tracking-wider text-white">
              SHADIX <span className="text-[#A855F7]">ESPORTS</span>
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-[#F59E0B]">
              {getRoleLabel(user.role)} Panel
            </p>
          </div>

          <nav
            aria-label="Admin sidebar navigation"
            className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0"
          >
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'neon-btn text-white'
                      : 'text-[#C4B5FD]/85 hover:bg-[#17102B] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="rounded-full bg-[#EF4444] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              loadOverview();
              onRefreshTournaments();
              if (section === 'payments') {
                if (paySubTab === 'entries') loadRegistrations();
                else loadWalletTxns(paySubTab === 'deposits' ? 'deposit' : 'withdrawal');
              }
              if (section === 'users') loadUsers();
              if (section === 'teams') loadTeams();
              if (section === 'results') loadResults();
              if (section === 'support') loadSupport();
              if (section === 'audit') loadAuditLogs();
            }}
            className="mt-4 hidden lg:inline-flex items-center justify-center gap-2 rounded-xl border border-[#2E1B54] bg-[#17102B] px-3 py-2.5 text-xs font-semibold text-[#DDD6FE] hover:border-[#A855F7] hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#A855F7]" />
            Sync Live Data
          </button>
        </aside>

        {/* MAIN CONTENT AREA */}
        <div className="flex-1 min-w-0 space-y-6">
          {feedback && (
            <div
              role={feedback.type === 'err' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 text-sm ${
                feedback.type === 'ok'
                  ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#6EE7B7]'
                  : 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#FCA5A5]'
              }`}
            >
              {feedback.msg}
            </div>
          )}

          {/* ==================== DASHBOARD ==================== */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              {/* Welcome Back Banner */}
              <div className="relative overflow-hidden rounded-2xl neon-card bg-[#100B1D] p-6 sm:p-7">
                <img
                  src="/src/assets/images/hero_esports_arena_1798522071006.jpg"
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full object-cover opacity-25"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
                      Welcome Back, <span className="text-[#F59E0B]">{user.displayName}!</span>
                    </h2>
                    <p className="mt-1 text-sm text-[#DDD6FE]">
                      Manage. Organize. Grow SHADIX ESPORTS Free Fire India tournaments, wallets, and rooms.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs font-mono">
                    <div className="rounded-xl border border-[#10B981]/40 bg-[#07050E]/80 px-4 py-2.5">
                      <p className="text-[#6EE7B7]">Entry Revenue</p>
                      <p className="mt-0.5 text-base font-bold text-white tabular-nums">
                        {formatINR(overview?.totalEntryRevenue ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#F59E0B]/40 bg-[#07050E]/80 px-4 py-2.5">
                      <p className="text-[#FDE68A]">Prizes Paid</p>
                      <p className="mt-0.5 text-base font-bold text-white tabular-nums">
                        {formatINR(overview?.totalPrizePayouts ?? 0)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Colorful KPI Cards */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-[#3B82F6]/45 bg-gradient-to-br from-[#0F234A] to-[#0A1328] p-5 shadow-[0_0_24px_rgba(59,130,246,0.16)]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#BFDBFE]">Total Users</p>
                    <Users className="h-5 w-5 text-[#60A5FA]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                    {overview?.totalUsers ?? 0}
                  </p>
                  <p className="mt-1 text-[11px] text-[#93C5FD]">
                    {overview?.openTickets ?? 0} open support tickets
                  </p>
                </div>

                <div className="rounded-2xl border border-[#F59E0B]/45 bg-gradient-to-br from-[#3B2A09] to-[#1A1205] p-5 shadow-[0_0_24px_rgba(245,158,11,0.16)]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#FDE68A]">Total Tournaments</p>
                    <Trophy className="h-5 w-5 text-[#F59E0B]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                    {overview?.totalTournaments ?? tournaments.length}
                  </p>
                  <p className="mt-1 text-[11px] text-[#FCD34D]">
                    {overview?.liveTournaments ?? 0} live right now
                  </p>
                </div>

                <div className="rounded-2xl border border-[#10B981]/45 bg-gradient-to-br from-[#083528] to-[#051B15] p-5 shadow-[0_0_24px_rgba(16,185,129,0.16)]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#A7F3D0]">Total Teams</p>
                    <Shield className="h-5 w-5 text-[#34D399]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                    {overview?.totalTeams ?? 0}
                  </p>
                  <p className="mt-1 text-[11px] text-[#6EE7B7]">
                    {overview?.approvedRegistrations ?? 0} approved slots
                  </p>
                </div>

                <div className="rounded-2xl border border-[#A855F7]/50 bg-gradient-to-br from-[#301053] to-[#170829] p-5 shadow-[0_0_24px_rgba(168,85,247,0.2)]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#E9D5FF]">Match Results</p>
                    <BarChart3 className="h-5 w-5 text-[#C084FC]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                    {overview?.totalMatches ?? 0}
                  </p>
                  <p className="mt-1 text-[11px] text-[#D8B4FE]">
                    {totalPendingQueues} pending approval
                  </p>
                </div>
              </div>

              {/* Platform Overview Chart + Recent Tournaments */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-7 rounded-2xl neon-card bg-[#100B1D] p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                      <BarChart3 className="h-5 w-5 text-[#A855F7]" />
                      Platform Overview
                    </h3>
                    <span className="text-xs text-[#A78BFA]">Slots Filled by Tournament</span>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradApproved" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="gradSlots" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#A855F7" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#A855F7" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#2E1B54" />
                        <XAxis dataKey="name" tick={{ fill: '#C4B5FD', fontSize: 11 }} />
                        <YAxis tick={{ fill: '#C4B5FD', fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0D0819',
                            border: '1px solid #6D28D9',
                            borderRadius: '10px',
                            color: '#fff',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="slots"
                          name="Max Slots"
                          stroke="#A855F7"
                          strokeWidth={2}
                          fill="url(#gradSlots)"
                        />
                        <Area
                          type="monotone"
                          dataKey="approved"
                          name="Confirmed"
                          stroke="#10B981"
                          strokeWidth={2}
                          fill="url(#gradApproved)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="xl:col-span-5 rounded-2xl neon-card bg-[#100B1D] p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-[#F59E0B]" />
                      Recent Tournaments
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSection('tournaments')}
                      className="text-xs font-semibold text-[#C084FC] hover:text-white cursor-pointer"
                    >
                      View All →
                    </button>
                  </div>
                  <div className="space-y-3">
                    {tournaments.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#2E1B54] bg-[#07050E]/70 p-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={t.imageUrl}
                            alt=""
                            className="h-11 w-14 rounded-lg object-cover shrink-0 border border-[#2E1B54]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{t.title}</p>
                            <p className="text-[11px] text-[#A78BFA]">
                              {t.mode} · {formatShortDate(t.startsAt)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize shrink-0 ${
                            t.status === 'live'
                              ? 'bg-[#10B981]/20 text-[#34D399]'
                              : t.status === 'upcoming'
                                ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
                                : 'bg-[#A855F7]/20 text-[#D8B4FE]'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Activities (real audit logs) + Quick Actions */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-6 rounded-2xl neon-card bg-[#100B1D] p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                      <Clock className="h-5 w-5 text-[#A855F7]" />
                      Recent Activities
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSection('audit')}
                      className="text-xs font-semibold text-[#C084FC] hover:text-white cursor-pointer"
                    >
                      Audit Log →
                    </button>
                  </div>
                  {recentActivities.length === 0 ? (
                    <p className="text-sm text-[#A78BFA] py-4">No staff or user actions recorded yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {recentActivities.slice(0, 6).map((act) => (
                        <div
                          key={act.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#2E1B54]/70 bg-[#07050E]/60 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-white">{act.actorName || 'System'}</span>{' '}
                            <span className="text-[#C084FC] font-mono">{act.action}</span>
                            {act.details ? (
                              <span className="text-[#A78BFA]"> · {act.details}</span>
                            ) : null}
                          </div>
                          <span className="text-[#7C68A6] shrink-0 whitespace-nowrap">
                            {formatShortDate(act.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="xl:col-span-6 rounded-2xl neon-card bg-[#100B1D] p-5">
                  <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2 mb-4">
                    <Rocket className="h-5 w-5 text-[#EC4899]" />
                    Quick Actions
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      {
                        label: 'Add Tournament',
                        onClick: () => setSection('tournaments'),
                        cls: 'from-[#6D28D9] to-[#4C1D95] border-[#A855F7]/50',
                        icon: Trophy,
                      },
                      {
                        label: 'Manage Users',
                        onClick: () => setSection('users'),
                        cls: 'from-[#2563EB] to-[#1E3A8A] border-[#60A5FA]/50',
                        icon: Users,
                      },
                      {
                        label: 'Payments Queue',
                        onClick: () => setSection('payments'),
                        cls: 'from-[#059669] to-[#064E3B] border-[#34D399]/50',
                        icon: Wallet,
                      },
                      {
                        label: 'Send Notification',
                        onClick: () => setSection('notifications'),
                        cls: 'from-[#C026D3] to-[#701A75] border-[#F0ABFC]/50',
                        icon: Bell,
                      },
                      {
                        label: 'Publish Room',
                        onClick: () => setSection('rooms'),
                        cls: 'from-[#D97706] to-[#78350F] border-[#FBBF24]/50',
                        icon: KeyRound,
                      },
                      {
                        label: 'Support Tickets',
                        onClick: () => setSection('support'),
                        cls: 'from-[#0284C7] to-[#0C4A6E] border-[#38BDF8]/50',
                        icon: Headphones,
                      },
                    ].map((qa) => {
                      const QIcon = qa.icon;
                      return (
                        <button
                          key={qa.label}
                          type="button"
                          onClick={qa.onClick}
                          className={`flex flex-col items-center justify-center gap-2 rounded-xl border bg-gradient-to-br p-4 text-center text-xs font-semibold text-white hover:brightness-110 transition-all cursor-pointer min-h-[92px] ${qa.cls}`}
                        >
                          <QIcon className="h-5 w-5" />
                          {qa.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== PAYMENTS & WALLET QUEUE ==================== */}
          {section === 'payments' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-3xl font-bold text-white">Payments &amp; Wallet Approvals</h2>
                <div className="flex flex-wrap gap-1 rounded-xl bg-[#100B1D] border border-[#2E1B54] p-1">
                  <button
                    type="button"
                    onClick={() => setPaySubTab('entries')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                      paySubTab === 'entries' ? 'neon-btn text-white' : 'text-[#A78BFA] hover:text-white'
                    }`}
                  >
                    UPI Entries ({overview?.pendingPayments ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaySubTab('deposits')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                      paySubTab === 'deposits' ? 'neon-btn text-white' : 'text-[#A78BFA] hover:text-white'
                    }`}
                  >
                    Add Money ({overview?.pendingDeposits ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaySubTab('withdrawals')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                      paySubTab === 'withdrawals' ? 'neon-btn text-white' : 'text-[#A78BFA] hover:text-white'
                    }`}
                  >
                    Withdrawals ({overview?.pendingWithdrawals ?? 0})
                  </button>
                </div>
              </div>

              {paySubTab === 'entries' && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {['all', 'pending', 'approved', 'rejected', 'free'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPayFilter(st)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                          payFilter === st
                            ? 'border-[#A855F7] bg-[#9333EA]/20 text-white'
                            : 'border-[#2E1B54] bg-[#100B1D] text-[#A78BFA] hover:text-white'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <div className="overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                    {loading ? (
                      <div className="p-8 text-sm text-[#A78BFA]">Loading entries...</div>
                    ) : registrations.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#A78BFA]">No registrations found.</div>
                    ) : (
                      <table className="w-full min-w-[820px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                            <th className="py-3.5 px-4">Squad / Captain</th>
                            <th className="py-3.5 px-4">Tournament</th>
                            <th className="py-3.5 px-4">Amount / Method / UTR</th>
                            <th className="py-3.5 px-4">Status</th>
                            <th className="py-3.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#2E1B54] text-sm">
                          {registrations.map((r) => (
                            <tr key={r.id} className="hover:bg-[#17102B]/70">
                              <td className="py-3 px-4">
                                <p className="font-semibold text-white">{r.teamNameSnapshot}</p>
                                <p className="text-xs text-[#A78BFA]">
                                  {r.captainIgn} · UID {r.captainFfUid}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="text-white">{r.tournamentTitle}</p>
                                <p className="text-xs text-[#A78BFA]">
                                  {r.slotNumber ? `Slot #${r.slotNumber}` : 'Unassigned'} · {formatShortDate(r.createdAt)}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-mono text-white">
                                  {formatINR(r.paymentAmount)}{' '}
                                  <span className="text-[11px] text-[#C084FC]">({r.paymentMethod})</span>
                                </p>
                                <p className="font-mono text-xs text-[#A78BFA]">{r.paymentUtr || '—'}</p>
                                {r.paymentProofUrl && (
                                  <a
                                    href={r.paymentProofUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-[#C084FC] hover:underline"
                                  >
                                    View proof
                                  </a>
                                )}
                              </td>
                              <td className="py-3 px-4 text-xs font-semibold">
                                <span
                                  className={
                                    r.paymentStatus === 'approved' || r.paymentStatus === 'free'
                                      ? 'text-[#34D399]'
                                      : r.paymentStatus === 'rejected'
                                        ? 'text-[#F87171]'
                                        : 'text-[#F59E0B]'
                                  }
                                >
                                  {getPaymentStatusLabel(r.paymentStatus)}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleReviewEntry(r, 'approved')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#10B981]/20 border border-[#10B981]/40 px-3 py-1.5 text-xs font-medium text-[#6EE7B7] hover:bg-[#10B981]/30 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewEntry(r, 'rejected')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 px-3 py-1.5 text-xs font-medium text-[#FCA5A5] hover:bg-[#EF4444]/25 cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Reject
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              )}

              {(paySubTab === 'deposits' || paySubTab === 'withdrawals') && (
                <div className="overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                  {loading ? (
                    <div className="p-8 text-sm text-[#A78BFA]">Loading wallet queue...</div>
                  ) : walletTxns.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#A78BFA]">
                      No {paySubTab === 'deposits' ? 'deposit' : 'withdrawal'} requests yet.
                    </div>
                  ) : (
                    <table className="w-full min-w-[760px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                          <th className="py-3.5 px-4">Player</th>
                          <th className="py-3.5 px-4">Amount</th>
                          <th className="py-3.5 px-4">
                            {paySubTab === 'deposits' ? 'UTR / Proof' : 'Payout UPI ID'}
                          </th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2E1B54] text-sm">
                        {walletTxns.map((tx) => (
                          <tr key={tx.id} className="hover:bg-[#17102B]/70">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-white">{tx.userName || `User #${tx.userId}`}</p>
                              <p className="text-xs text-[#A78BFA]">{tx.userEmail}</p>
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-[#F59E0B] tabular-nums">
                              {formatINR(tx.amount)}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-mono text-xs text-white">
                                {paySubTab === 'deposits' ? tx.utr || '—' : tx.upiId || '—'}
                              </p>
                              {tx.proofUrl && (
                                <a
                                  href={tx.proofUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-[#C084FC] hover:underline"
                                >
                                  View proof
                                </a>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold capitalize">
                              <span
                                className={
                                  tx.status === 'approved' || tx.status === 'completed'
                                    ? 'text-[#34D399]'
                                    : tx.status === 'rejected'
                                      ? 'text-[#F87171]'
                                      : 'text-[#F59E0B]'
                                }
                              >
                                {tx.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {tx.status === 'pending' ? (
                                <div className="inline-flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleReviewWallet(tx, 'approved')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#10B981]/20 border border-[#10B981]/40 px-3 py-1.5 text-xs font-medium text-[#6EE7B7] hover:bg-[#10B981]/30 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewWallet(tx, 'rejected')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 px-3 py-1.5 text-xs font-medium text-[#FCA5A5] hover:bg-[#EF4444]/25 cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    {tx.type === 'withdrawal' ? 'Reject & Refund' : 'Reject'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-[#7C68A6]">Processed</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ==================== MANAGE TOURNAMENTS ==================== */}
          {section === 'tournaments' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateTournament}
                className="rounded-2xl neon-card bg-[#100B1D] p-6 space-y-4"
              >
                <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                  <Plus className="h-6 w-6 text-[#A855F7]" />
                  Add New Tournament
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#DDD6FE] mb-1">Title</label>
                    <input
                      type="text"
                      required
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Sunday Lone Wolf Clash"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Mode</label>
                    <select
                      value={newMode}
                      onChange={(e) => setNewMode(e.target.value as typeof newMode)}
                      className={inputCls}
                    >
                      <option value="Squad">Squad</option>
                      <option value="Duo">Duo</option>
                      <option value="Solo">Solo</option>
                      <option value="Clash Squad">Clash Squad</option>
                      <option value="Lone Wolf 1v1">Lone Wolf 1v1</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Map</label>
                    <select
                      value={newMap}
                      onChange={(e) => setNewMap(e.target.value as typeof newMap)}
                      className={inputCls}
                    >
                      <option value="Bermuda">Bermuda</option>
                      <option value="Purgatory">Purgatory</option>
                      <option value="Kalahari">Kalahari</option>
                      <option value="Alpine">Alpine</option>
                      <option value="NeXTerra">NeXTerra</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Entry Fee (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={newEntryFee}
                      onChange={(e) => setNewEntryFee(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Prize Pool (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={newPrizePool}
                      onChange={(e) => setNewPrizePool(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Max Slots</label>
                    <input
                      type="number"
                      min={2}
                      max={1000}
                      value={newMaxSlots}
                      onChange={(e) => setNewMaxSlots(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Start Time</label>
                    <input
                      type="datetime-local"
                      required
                      value={newStartsAt}
                      onChange={(e) => setNewStartsAt(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Receiving UPI ID</label>
                    <input
                      type="text"
                      required
                      value={newUpiId}
                      onChange={(e) => setNewUpiId(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#DDD6FE] mb-1">Rules Summary</label>
                    <input
                      type="text"
                      value={newRules}
                      onChange={(e) => setNewRules(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="neon-btn inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Create Tournament
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                      <th className="py-3.5 px-4">Tournament</th>
                      <th className="py-3.5 px-4">Mode / Map</th>
                      <th className="py-3.5 px-4">Fee / Prize</th>
                      <th className="py-3.5 px-4">Slots</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E1B54] text-sm">
                    {tournaments.map((t) => (
                      <tr key={t.id} className="hover:bg-[#17102B]/70">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-white">{t.title}</p>
                          <p className="text-xs text-[#A78BFA]">{formatShortDate(t.startsAt)}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#DDD6FE]">
                          {t.mode} · {t.mapName}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs">
                          <span className="text-white">{formatINR(t.entryFee)}</span> /{' '}
                          <span className="text-[#F59E0B]">{formatINR(t.prizePool)}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#34D399]">
                          {t.approvedSlots}/{t.maxSlots}
                        </td>
                        <td className="py-3 px-4 text-xs capitalize font-semibold text-[#C084FC]">
                          {t.status}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditTournament(t)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#2E1B54] px-2.5 py-1.5 text-xs text-[#DDD6FE] hover:border-[#A855F7] hover:text-white cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            {user.role === 'admin' && (
                              <button
                                type="button"
                                aria-label={`Delete ${t.title}`}
                                onClick={() => handleDeleteTournament(t.id)}
                                className="rounded-lg border border-[#EF4444]/40 p-1.5 text-[#F87171] hover:bg-[#EF4444]/15 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== PUBLISH ROOM (15-MIN GATE) ==================== */}
          {section === 'rooms' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                  <KeyRound className="h-6 w-6 text-[#A855F7]" />
                  Publish Custom Room ID &amp; Password
                </h2>
                <p className="mt-1 text-sm text-[#A78BFA]">
                  Rooms automatically unlock for verified participants <strong>15 minutes before match start</strong>. Check &ldquo;Release Early&rdquo; to override the timer immediately.
                </p>
              </div>
              {tournaments.map((t) => {
                const draft = roomDrafts[t.id] ?? {
                  roomId: '',
                  roomPassword: '',
                  roomPublished: false,
                  roomEarlyOverride: false,
                  startsAt: '',
                  status: t.status,
                };
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl neon-card bg-[#100B1D] p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">{t.title}</p>
                        <p className="text-xs text-[#A78BFA]">
                          {t.mode} · {t.mapName} · {t.approvedSlots}/{t.maxSlots} confirmed squads
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          draft.roomPublished
                            ? draft.roomEarlyOverride
                              ? 'bg-[#F59E0B]/20 text-[#FCD34D]'
                              : 'bg-[#10B981]/20 text-[#34D399]'
                            : 'bg-[#2E1B54]/60 text-[#C4B5FD]'
                        }`}
                      >
                        {draft.roomPublished
                          ? draft.roomEarlyOverride
                            ? 'Unlocked Early'
                            : 'Auto-unlock at T-15m'
                          : 'Hidden / Draft'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#A78BFA] mb-1">Status</label>
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, status: e.target.value },
                            }))
                          }
                          className={inputCls}
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="live">Live</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#A78BFA] mb-1">Match Start Time</label>
                        <input
                          type="datetime-local"
                          value={draft.startsAt}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, startsAt: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#A78BFA] mb-1">Custom Room ID</label>
                        <input
                          type="text"
                          value={draft.roomId}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, roomId: e.target.value },
                            }))
                          }
                          placeholder="e.g. 88421059"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#A78BFA] mb-1">Room Password</label>
                        <input
                          type="text"
                          value={draft.roomPassword}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, roomPassword: e.target.value },
                            }))
                          }
                          placeholder="e.g. SDX4"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-5 text-xs text-[#DDD6FE]">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.roomPublished}
                            onChange={(e) =>
                              setRoomDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...draft, roomPublished: e.target.checked },
                              }))
                            }
                            className="accent-[#A855F7]"
                          />
                          Publish Room to Approved Squads
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer text-[#FDE68A]">
                          <input
                            type="checkbox"
                            checked={draft.roomEarlyOverride}
                            onChange={(e) =>
                              setRoomDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...draft, roomEarlyOverride: e.target.checked },
                              }))
                            }
                            className="accent-[#F59E0B]"
                          />
                          Release Early (before 15m window)
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveRoom(t.id)}
                        className="neon-btn rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Save Room Settings
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== PARTICIPANTS ==================== */}
          {section === 'participants' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-3xl font-bold text-white">Tournament Participants</h2>
                <select
                  value={participantsTournamentId}
                  onChange={(e) => setParticipantsTournamentId(e.target.value)}
                  className="rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3 py-2 text-sm text-white"
                >
                  <option value="all">All Tournaments ({registrations.length})</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                <table className="w-full min-w-[720px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                      <th className="py-3.5 px-4">Slot</th>
                      <th className="py-3.5 px-4">Squad / Captain</th>
                      <th className="py-3.5 px-4">FF India UID</th>
                      <th className="py-3.5 px-4">Tournament</th>
                      <th className="py-3.5 px-4">Entry Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E1B54] text-sm">
                    {filteredParticipants.map((p) => (
                      <tr key={p.id} className="hover:bg-[#17102B]/70">
                        <td className="py-3 px-4 font-mono text-xs text-[#F59E0B]">
                          {p.slotNumber ? `#${p.slotNumber}` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-white">{p.teamNameSnapshot}</p>
                          <p className="text-xs text-[#A78BFA]">{p.captainIgn} · {p.userEmail}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#DDD6FE]">{p.captainFfUid}</td>
                        <td className="py-3 px-4 text-xs text-[#DDD6FE]">{p.tournamentTitle}</td>
                        <td className="py-3 px-4 text-xs font-semibold text-[#34D399]">
                          {getPaymentStatusLabel(p.paymentStatus)} ({p.paymentMethod})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== MANAGE TEAMS ==================== */}
          {section === 'teams' && (
            <div className="space-y-4">
              <h2 className="font-display text-3xl font-bold text-white">Registered Squads &amp; Rosters</h2>
              {teamsList.length === 0 ? (
                <div className="rounded-2xl neon-card bg-[#100B1D] p-10 text-center text-sm text-[#A78BFA]">
                  No teams have been created yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teamsList.map((tm) => (
                    <div key={tm.id} className="rounded-2xl neon-card bg-[#100B1D] p-5 space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-display text-2xl font-bold text-white">
                            {tm.name}{' '}
                            <span className="font-mono text-sm text-[#A855F7]">[{tm.tag}]</span>
                          </p>
                          <p className="text-xs text-[#A78BFA]">
                            Captain: {tm.captainName || 'Captain'} · {tm.region}
                          </p>
                        </div>
                        {tm.inviteCode && (
                          <span className="rounded-lg border border-[#A855F7]/40 bg-[#9333EA]/15 px-2.5 py-1 font-mono text-xs text-[#E9D5FF]">
                            {tm.inviteCode}
                          </span>
                        )}
                      </div>
                      <div className="divide-y divide-[#2E1B54] text-xs">
                        {tm.members.map((m, i) => (
                          <div key={i} className="flex items-center justify-between py-1.5">
                            <span className="text-white font-medium">{m.ign}</span>
                            <span className="text-[#A78BFA]">
                              {m.role} · <span className="font-mono">{m.ffUid}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================== RESULTS & WINNERS ==================== */}
          {section === 'results' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                  <Crown className="h-6 w-6 text-[#F59E0B]" />
                  Results &amp; Winner Payout
                </h2>
                <select
                  value={scoreTournamentId}
                  onChange={(e) => setScoreTournamentId(Number(e.target.value))}
                  className="rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3 py-2 text-sm text-white"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Announce Winner & Credit Wallet */}
              <form
                onSubmit={handleAnnounceWinner}
                className="rounded-2xl border border-[#F59E0B]/40 bg-[#1B1306] p-5 space-y-3"
              >
                <h3 className="font-display text-2xl font-bold text-[#FDE68A]">
                  Announce Winner &amp; Credit Prize to Wallet
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#FDE68A] mb-1">Winning Squad / Player</label>
                    <input
                      type="text"
                      required
                      value={winnerTeamName}
                      onChange={(e) => setWinnerTeamName(e.target.value)}
                      placeholder="Garuda Esports"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#FDE68A] mb-1">Recipient User (optional)</label>
                    <select
                      value={winnerUserId}
                      onChange={(e) => setWinnerUserId(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">No wallet credit</option>
                      {usersList.map((u) => (
                        <option key={u.id} value={String(u.id)}>
                          {u.displayName} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#FDE68A] mb-1">Prize Amount (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={winnerPayout}
                      onChange={(e) => setWinnerPayout(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-[#F59E0B] px-5 py-2 text-sm font-bold text-[#07050E] hover:bg-[#FBBF24] cursor-pointer"
                  >
                    Crown Winner &amp; Complete Match
                  </button>
                </div>
              </form>

              {/* Log Match Row */}
              <form
                onSubmit={handleAddScore}
                className="rounded-2xl neon-card bg-[#100B1D] p-5 space-y-4"
              >
                <h3 className="font-display text-2xl font-bold text-white">Log Match Result Row</h3>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Match #</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={matchNumber}
                      onChange={(e) => setMatchNumber(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-[#DDD6FE] mb-1">Squad Name</label>
                    <input
                      type="text"
                      required
                      value={scoreTeamName}
                      onChange={(e) => setScoreTeamName(e.target.value)}
                      placeholder="Garuda Esports"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Tag</label>
                    <input
                      type="text"
                      maxLength={5}
                      value={scoreTeamTag}
                      onChange={(e) => setScoreTeamTag(e.target.value.toUpperCase())}
                      className={`${inputCls} font-mono uppercase`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Placement</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={scorePlacement}
                      onChange={(e) => setScorePlacement(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#DDD6FE] mb-1">Kills</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={scoreKills}
                      onChange={(e) => setScoreKills(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#A78BFA]">
                    Preview:{' '}
                    <span className="font-mono text-white">
                      {previewScore.placementPoints} place + {previewScore.killPoints} kills ={' '}
                      <strong className="text-[#F59E0B]">{previewScore.totalPoints} pts</strong>
                    </span>
                    {previewScore.isBooyah ? ' · Booyah!' : ''}
                  </p>
                  <button
                    type="submit"
                    className="neon-btn rounded-lg px-5 py-2 text-sm font-semibold text-white cursor-pointer"
                  >
                    Add Result Row
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                <table className="w-full min-w-[640px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                      <th className="py-3 px-4">Match</th>
                      <th className="py-3 px-4">Squad</th>
                      <th className="py-3 px-4 text-right">Finish</th>
                      <th className="py-3 px-4 text-right">Kills</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E1B54] text-sm">
                    {matchResultsList.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 px-4 font-mono text-xs text-[#A78BFA]">M{row.matchNumber}</td>
                        <td className="py-2.5 px-4 text-white font-medium">
                          {row.teamName} <span className="text-xs font-mono text-[#A78BFA]">[{row.teamTag}]</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#DDD6FE]">
                          {row.isBooyah ? 'Booyah' : `#${row.placement}`}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#34D399]">{row.kills}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#F59E0B]">
                          {row.totalPoints}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteScore(row.id)}
                            className="text-xs text-[#F87171] hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== MANAGE USERS ==================== */}
          {section === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-3xl font-bold text-white">Manage Users &amp; Roles</h2>
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 text-[#A78BFA] absolute left-3 top-3" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, IGN, UID..."
                    className={`${inputCls} pl-9`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-8 overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                  <table className="w-full min-w-[640px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                        <th className="py-3.5 px-4">Player</th>
                        <th className="py-3.5 px-4">Wallet</th>
                        <th className="py-3.5 px-4">Role</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2E1B54] text-sm">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[#17102B]/70">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-white">{u.displayName}</p>
                            <p className="text-xs text-[#A78BFA]">{u.email}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#34D399]">
                            {formatINR(u.walletBalance)}
                          </td>
                          <td className="py-3 px-4">
                            {user.role === 'admin' ? (
                              <select
                                aria-label={`Role for ${u.displayName}`}
                                value={u.role}
                                onChange={(e) => handleRoleUpdate(u, e.target.value)}
                                className="rounded-md border border-[#2E1B54] bg-[#07050E] px-2 py-1 text-xs text-white"
                              >
                                <option value="participant">Participant</option>
                                <option value="captain">Team Captain</option>
                                <option value="moderator">Moderator</option>
                                <option value="admin">Admin</option>
                              </select>
                            ) : (
                              <span className="text-xs text-[#DDD6FE]">{getRoleLabel(u.role)}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {user.role === 'admin' && u.id !== user.id ? (
                              <button
                                type="button"
                                onClick={() => handleRoleUpdate(u, u.role, !u.isActive)}
                                className={`text-xs font-semibold cursor-pointer ${
                                  u.isActive ? 'text-[#34D399]' : 'text-[#F87171]'
                                }`}
                              >
                                {u.isActive ? 'Active' : 'Suspended'}
                              </button>
                            ) : (
                              <span className={`text-xs font-semibold ${u.isActive ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
                                {u.isActive ? 'Active' : 'Suspended'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedUser(u)}
                              className="text-xs font-semibold text-[#C084FC] hover:text-white cursor-pointer"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* User Details & Wallet Adjust Panel */}
                <div className="xl:col-span-4 rounded-2xl neon-card bg-[#100B1D] p-5 space-y-4">
                  <h3 className="font-display text-2xl font-bold text-white">User Details</h3>
                  {!selectedUser ? (
                    <p className="text-sm text-[#A78BFA]">Select a user row to inspect FF India UID, winnings, and adjust wallet balance.</p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="rounded-xl border border-[#2E1B54] bg-[#07050E]/70 p-3.5 space-y-1.5">
                        <p className="text-base font-bold text-white">{selectedUser.displayName}</p>
                        <p className="text-[#A78BFA]">{selectedUser.email}</p>
                        <p className="text-[#DDD6FE]">IGN: {selectedUser.ign || '—'} · UID: {selectedUser.ffUid || '—'}</p>
                        <p className="text-[#DDD6FE]">Phone: {selectedUser.phone || '—'}</p>
                        <p className="text-[#DDD6FE]">Referral: <span className="font-mono text-[#F59E0B]">{selectedUser.referralCode || '—'}</span></p>
                        <div className="pt-2 flex justify-between border-t border-[#2E1B54]">
                          <span className="text-[#34D399] font-mono">Wallet: {formatINR(selectedUser.walletBalance)}</span>
                          <span className="text-[#F59E0B] font-mono">Won: {formatINR(selectedUser.winningTotal)}</span>
                        </div>
                      </div>
                      {user.role === 'admin' && (
                        <div className="space-y-2 pt-1">
                          <label className="block text-[#DDD6FE] font-semibold">Manual Wallet Adjustment</label>
                          <input
                            type="number"
                            min={1}
                            value={walletDelta}
                            onChange={(e) => setWalletDelta(e.target.value)}
                            className={`${inputCls} font-mono`}
                            placeholder="Amount (INR)"
                          />
                          <input
                            type="text"
                            value={walletNote}
                            onChange={(e) => setWalletNote(e.target.value)}
                            className={inputCls}
                            placeholder="Reason / Note"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleAdjustWallet(selectedUser, 1)}
                              className="rounded-lg bg-[#10B981]/20 border border-[#10B981]/40 py-2 text-xs font-semibold text-[#6EE7B7] hover:bg-[#10B981]/30 cursor-pointer"
                            >
                              + Credit Wallet
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdjustWallet(selectedUser, -1)}
                              className="rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/25 cursor-pointer"
                            >
                              - Debit Wallet
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== SEND NOTIFICATION ==================== */}
          {section === 'notifications' && (
            <form
              onSubmit={handleSendNotification}
              className="rounded-2xl neon-card bg-[#100B1D] p-6 space-y-4 max-w-2xl"
            >
              <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                <Bell className="h-6 w-6 text-[#A855F7]" />
                Send Notification Broadcast
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Target Audience</label>
                  <select
                    value={notifTarget}
                    onChange={(e) => setNotifTarget(e.target.value as typeof notifTarget)}
                    className={inputCls}
                  >
                    <option value="all">All Users</option>
                    <option value="captain">Team Captains</option>
                    <option value="participant">Participants</option>
                    <option value="moderator">Moderators</option>
                    <option value="user">Specific User</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Alert Type</label>
                  <select
                    value={notifType}
                    onChange={(e) => setNotifType(e.target.value as typeof notifType)}
                    className={inputCls}
                  >
                    <option value="info">Announcement</option>
                    <option value="room">Room ID / Match</option>
                    <option value="tournament">Tournament Update</option>
                    <option value="wallet">Wallet / Payout</option>
                    <option value="winner">Winner Alert</option>
                  </select>
                </div>
              </div>
              {notifTarget === 'user' && (
                <div>
                  <label className="block text-xs text-[#DDD6FE] mb-1">Select User</label>
                  <select
                    value={notifUserId}
                    required
                    onChange={(e) => setNotifUserId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Choose player...</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={String(u.id)}>
                        {u.displayName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="Room ID Drops in 15 Minutes!"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Message</label>
                <textarea
                  rows={4}
                  required
                  value={notifMsg}
                  onChange={(e) => setNotifMsg(e.target.value)}
                  placeholder="Join custom lobby quickly with your registered Free Fire India UID."
                  className={inputCls}
                />
              </div>
              <button
                type="submit"
                className="neon-btn inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                Send Notification
              </button>
            </form>
          )}

          {/* ==================== MANAGE SUPPORT ==================== */}
          {section === 'support' && (
            <div className="space-y-4">
              <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                <Headphones className="h-6 w-6 text-[#3B82F6]" />
                Manage Support Tickets
              </h2>
              {tickets.length === 0 ? (
                <div className="rounded-2xl neon-card bg-[#100B1D] p-10 text-center text-sm text-[#A78BFA]">
                  No support tickets submitted yet.
                </div>
              ) : (
                tickets.map((tk) => {
                  const draft = replyDrafts[tk.id] ?? {
                    reply: tk.adminReply ?? '',
                    status: tk.status === 'resolved' ? 'resolved' : 'resolved',
                  };
                  return (
                    <div key={tk.id} className="rounded-2xl neon-card bg-[#100B1D] p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">
                            [{tk.category}] {tk.subject}
                          </p>
                          <p className="text-xs text-[#A78BFA]">
                            {tk.userName} ({tk.userEmail}) · {formatShortDate(tk.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            tk.status === 'resolved'
                              ? 'bg-[#10B981]/20 text-[#34D399]'
                              : tk.status === 'in_progress'
                                ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
                                : 'bg-[#F59E0B]/20 text-[#FCD34D]'
                          }`}
                        >
                          {tk.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm text-[#DDD6FE] bg-[#07050E]/60 rounded-lg p-3 border border-[#2E1B54]">
                        {tk.message}
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={draft.reply}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [tk.id]: { ...draft, reply: e.target.value },
                            }))
                          }
                          placeholder="Write reply to player..."
                          className={`${inputCls} flex-1`}
                        />
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [tk.id]: { ...draft, status: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-xs text-white"
                        >
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleReplyTicket(tk.id)}
                          className="neon-btn rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          Send Reply
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ==================== AUDIT LOGS ==================== */}
          {section === 'audit' && (
            <div className="space-y-4">
              <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                <FileText className="h-6 w-6 text-[#A855F7]" />
                Platform Audit Logs
              </h2>
              <div className="overflow-x-auto rounded-2xl neon-card bg-[#100B1D]">
                <table className="w-full min-w-[700px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs text-[#A78BFA]">
                      <th className="py-3 px-4">Actor</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Target</th>
                      <th className="py-3 px-4">Details</th>
                      <th className="py-3 px-4 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E1B54] text-xs">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#17102B]/70">
                        <td className="py-2.5 px-4 font-semibold text-white">{log.actorName || 'System'}</td>
                        <td className="py-2.5 px-4 font-mono text-[#C084FC]">{log.action}</td>
                        <td className="py-2.5 px-4 text-[#DDD6FE]">
                          {log.targetType} #{log.targetId}
                        </td>
                        <td className="py-2.5 px-4 text-[#A78BFA] max-w-xs truncate">{log.details || '—'}</td>
                        <td className="py-2.5 px-4 text-right text-[#7C68A6]">
                          {formatShortDate(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== ADMIN SETTINGS ==================== */}
          {section === 'settings' && user.role === 'admin' && (
            <form
              onSubmit={handleSaveConfig}
              className="rounded-2xl neon-card bg-[#100B1D] p-6 space-y-4 max-w-xl"
            >
              <h2 className="font-display text-3xl font-bold text-white flex items-center gap-2">
                <Settings className="h-6 w-6 text-[#A855F7]" />
                Admin Settings
              </h2>
              {[
                { key: 'default_upi_id', label: 'Default Receiving UPI ID' },
                { key: 'min_deposit', label: 'Minimum Wallet Deposit (INR)' },
                { key: 'min_withdrawal', label: 'Minimum Wallet Withdrawal (INR)' },
                { key: 'referral_bonus', label: 'Referral Bonus (INR)' },
                { key: 'room_release_minutes', label: 'Room ID Auto-Release Window (Minutes)' },
                { key: 'support_whatsapp', label: 'Support WhatsApp / Contact' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-xs text-[#DDD6FE] mb-1">{field.label}</label>
                  <input
                    type="text"
                    value={config[field.key] ?? ''}
                    onChange={(e) => setConfig((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              ))}
              <button
                type="submit"
                className="neon-btn rounded-lg px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Save Global Settings
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Edit Tournament Modal */}
      {editingTournament && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveEditTournament}
            className="relative w-full max-w-lg rounded-2xl neon-card bg-[#100B1D] p-6 space-y-4"
          >
            <button
              type="button"
              onClick={() => setEditingTournament(null)}
              className="absolute right-4 top-4 text-[#A78BFA] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-2xl font-bold text-white">Edit Tournament</h3>
            <div>
              <label className="block text-xs text-[#DDD6FE] mb-1">Title</label>
              <input
                type="text"
                required
                value={editDraft.title}
                onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Status</label>
                <select
                  value={editDraft.status}
                  onChange={(e) => setEditDraft((d) => ({ ...d, status: e.target.value }))}
                  className={inputCls}
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="live">Live</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Start Time</label>
                <input
                  type="datetime-local"
                  value={editDraft.startsAt}
                  onChange={(e) => setEditDraft((d) => ({ ...d, startsAt: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Entry Fee (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={editDraft.entryFee}
                  onChange={(e) => setEditDraft((d) => ({ ...d, entryFee: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Prize Pool (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={editDraft.prizePool}
                  onChange={(e) => setEditDraft((d) => ({ ...d, prizePool: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">Max Slots</label>
                <input
                  type="number"
                  min={2}
                  value={editDraft.maxSlots}
                  onChange={(e) => setEditDraft((d) => ({ ...d, maxSlots: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs text-[#DDD6FE] mb-1">UPI ID</label>
                <input
                  type="text"
                  value={editDraft.upiId}
                  onChange={(e) => setEditDraft((d) => ({ ...d, upiId: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTournament(null)}
                className="rounded-lg border border-[#2E1B54] px-4 py-2 text-sm text-[#DDD6FE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="neon-btn rounded-lg px-5 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

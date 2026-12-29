export type UserRole = 'participant' | 'captain' | 'moderator' | 'admin';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  ign: string;
  ffUid: string;
  phone: string;
  role: UserRole;
  authProvider: 'password' | 'google';
  walletBalance: number;
  winningTotal: number;
  referralCode: string | null;
  referredBy: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface TeamMember {
  ign: string;
  ffUid: string;
  role: 'IGL' | 'Rusher' | 'Sniper' | 'Support' | 'Sub';
}

export interface Team {
  id: number;
  name: string;
  tag: string;
  captainUserId: number;
  captainName?: string;
  inviteCode?: string | null;
  region: string;
  logoColor: string;
  members: TeamMember[];
  createdAt: string;
}

export interface Tournament {
  id: number;
  title: string;
  slug: string;
  mode: 'Squad' | 'Duo' | 'Solo' | 'Clash Squad' | 'Lone Wolf 1v1';
  mapName: string;
  imageUrl: string;
  entryFee: number;
  prizePool: number;
  maxSlots: number;
  approvedSlots: number;
  pendingSlots: number;
  startsAt: string;
  status: 'upcoming' | 'live' | 'completed' | 'cancelled';
  rules: string;
  upiId: string;
  roomPublished: boolean;
  roomEarlyOverride: boolean;
  roomOpensNote: string;
  winnerTeamName?: string | null;
  roomId?: string | null;
  roomPassword?: string | null;
}

export interface MyMatchRegistration {
  id: number;
  tournamentId: number;
  tournamentTitle: string;
  mode: string;
  mapName: string;
  imageUrl: string;
  startsAt: string;
  tournamentStatus: string;
  teamName: string;
  captainIgn: string;
  captainFfUid: string;
  slotNumber: number | null;
  paymentAmount: number;
  paymentMethod: string;
  paymentUtr: string | null;
  paymentStatus: 'pending' | 'approved' | 'rejected' | 'free';
  rejectionReason: string | null;
  roomPublished: boolean;
  roomEarlyOverride: boolean;
  roomOpensNote: string;
  canViewRoom: boolean;
  roomAccessReason: string;
  unlockAtIso: string | null;
  msRemaining: number;
  roomId: string | null;
  roomPassword: string | null;
  createdAt: string;
}

export interface WalletTransaction {
  id: number;
  userId: number;
  userName?: string;
  userEmail?: string;
  type: 'deposit' | 'withdrawal' | 'entry_fee' | 'prize_payout' | 'referral_bonus' | 'refund';
  amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  upiId: string | null;
  utr: string | null;
  proofUrl: string | null;
  note: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  targetRole: string;
  isRead: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  userId: number;
  userName?: string;
  userEmail?: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  teamName: string;
  teamTag: string;
  matchesPlayed: number;
  booyahs: number;
  kills: number;
  placementPoints: number;
  totalPoints: number;
  bestPlacement: number;
}

export interface MatchResultItem {
  id: number;
  tournamentId: number;
  matchNumber: number;
  teamName: string;
  teamTag: string;
  placement: number;
  kills: number;
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  isBooyah: boolean;
}

export interface AdminRegistration {
  id: number;
  tournamentId: number;
  tournamentTitle: string;
  userId: number;
  userEmail: string;
  userName: string;
  teamNameSnapshot: string;
  captainIgn: string;
  captainFfUid: string;
  slotNumber: number | null;
  paymentAmount: number;
  paymentUtr: string | null;
  paymentMethod: string;
  paymentNote: string | null;
  paymentProofUrl: string | null;
  paymentStatus: 'pending' | 'approved' | 'rejected' | 'free';
  rejectionReason: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  details: string | null;
  createdAt: string;
}

export interface AdminOverview {
  totalTournaments: number;
  liveTournaments: number;
  pendingPayments: number;
  pendingDeposits: number;
  pendingWithdrawals: number;
  openTickets: number;
  approvedRegistrations: number;
  totalTeams: number;
  totalUsers: number;
  totalMatches: number;
  totalEntryRevenue: number;
  totalPrizePayouts: number;
}

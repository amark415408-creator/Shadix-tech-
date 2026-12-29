export type UserRole = 'participant' | 'captain' | 'moderator' | 'admin';

export const STAFF_ROLES: ReadonlyArray<UserRole> = ['moderator', 'admin'];
export const CAPTAIN_OR_HIGHER: ReadonlyArray<UserRole> = ['captain', 'moderator', 'admin'];

export const ROOM_UNLOCK_WINDOW_MS = 15 * 60 * 1000; // Exactly 15 minutes before match start

export function isStaffRole(role: string | undefined | null): boolean {
  return role === 'admin' || role === 'moderator';
}

export function canManageTeam(role: string | undefined | null): boolean {
  return role === 'captain' || role === 'moderator' || role === 'admin';
}

export interface RoomAccessResult {
  allowed: boolean;
  reason: 'staff' | 'unlocked' | 'payment_pending' | 'payment_rejected' | 'not_published' | 'waiting_window';
  unlockAtIso: string | null;
  msRemaining: number;
}

export function evaluateRoomAccess(params: {
  paymentStatus: string | undefined | null;
  roomPublished: boolean;
  roomEarlyOverride?: boolean;
  startsAt: string | Date;
  userRole: string | undefined | null;
  nowMs?: number;
}): RoomAccessResult {
  const startDate = typeof params.startsAt === 'string' ? new Date(params.startsAt) : params.startsAt;
  const startMs = Number.isNaN(startDate.getTime()) ? 0 : startDate.getTime();
  const unlockAtMs = startMs > 0 ? startMs - ROOM_UNLOCK_WINDOW_MS : 0;
  const now = params.nowMs ?? Date.now();
  const msRemaining = Math.max(0, unlockAtMs - now);
  const unlockAtIso = unlockAtMs > 0 ? new Date(unlockAtMs).toISOString() : null;

  if (isStaffRole(params.userRole)) {
    return { allowed: true, reason: 'staff', unlockAtIso, msRemaining: 0 };
  }
  if (params.paymentStatus === 'rejected') {
    return { allowed: false, reason: 'payment_rejected', unlockAtIso, msRemaining };
  }
  if (params.paymentStatus !== 'approved' && params.paymentStatus !== 'free') {
    return { allowed: false, reason: 'payment_pending', unlockAtIso, msRemaining };
  }
  if (!params.roomPublished) {
    return { allowed: false, reason: 'not_published', unlockAtIso, msRemaining };
  }
  if (!params.roomEarlyOverride && msRemaining > 0) {
    return { allowed: false, reason: 'waiting_window', unlockAtIso, msRemaining };
  }
  return { allowed: true, reason: 'unlocked', unlockAtIso, msRemaining: 0 };
}

export function canViewRoomCredentials(
  paymentStatus: string | undefined | null,
  roomPublished: boolean,
  userRole: string | undefined | null,
  startsAt?: string | Date,
  roomEarlyOverride?: boolean,
): boolean {
  if (!startsAt) {
    if (isStaffRole(userRole)) return true;
    if (!roomPublished) return false;
    return paymentStatus === 'approved' || paymentStatus === 'free';
  }
  return evaluateRoomAccess({
    paymentStatus,
    roomPublished,
    roomEarlyOverride,
    startsAt,
    userRole,
  }).allowed;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    return `${days}d ${pad(remHrs)}h ${pad(mins)}m`;
  }
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function isValidSafeUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidFfUid(uid: string): boolean {
  return /^\d{6,14}$/.test(uid.trim());
}

export function isValidUtr(utr: string): boolean {
  return /^[A-Za-z0-9]{8,24}$/.test(utr.trim());
}

export function isValidUpiId(upi: string): boolean {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(upi.trim());
}

export function getRoleLabel(role: string): string {
  switch (role) {
    case 'admin':
      return 'Super Admin';
    case 'moderator':
      return 'Moderator';
    case 'captain':
      return 'Team Captain';
    default:
      return 'Participant';
  }
}

export function getPaymentStatusLabel(status: string): string {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'completed':
      return 'Completed';
    case 'rejected':
      return 'Rejected';
    case 'free':
      return 'Confirmed (Free)';
    default:
      return 'Pending Approval';
  }
}

export function getTournamentStatusLabel(status: string): string {
  switch (status) {
    case 'live':
      return 'Live';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Upcoming';
  }
}

export function formatShortDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

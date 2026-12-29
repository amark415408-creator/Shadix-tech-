// Official Free Fire India Battle Royale scoring system
export const PLACEMENT_POINTS_MAP: Record<number, number> = {
  1: 12,
  2: 9,
  3: 8,
  4: 7,
  5: 6,
  6: 5,
  7: 4,
  8: 3,
  9: 2,
  10: 1,
  11: 0,
  12: 0,
};

export interface ScoreBreakdown {
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  isBooyah: boolean;
}

export function calculateMatchScore(placement: number, kills: number): ScoreBreakdown {
  const safePlacement = Math.max(1, Math.min(50, Math.floor(placement)));
  const safeKills = Math.max(0, Math.floor(kills));
  const placementPoints = PLACEMENT_POINTS_MAP[safePlacement] ?? 0;
  const killPoints = safeKills;
  return {
    placementPoints,
    killPoints,
    totalPoints: placementPoints + killPoints,
    isBooyah: safePlacement === 1,
  };
}

export interface MatchResultRow {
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

export interface LeaderboardStanding {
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

export function aggregateLeaderboard(rows: MatchResultRow[]): LeaderboardStanding[] {
  const map = new Map<string, Omit<LeaderboardStanding, 'rank'>>();

  for (const row of rows) {
    const key = row.teamName.trim().toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        teamName: row.teamName,
        teamTag: row.teamTag,
        matchesPlayed: 1,
        booyahs: row.isBooyah ? 1 : 0,
        kills: row.kills,
        placementPoints: row.placementPoints,
        totalPoints: row.totalPoints,
        bestPlacement: row.placement,
      });
    } else {
      existing.matchesPlayed += 1;
      existing.booyahs += row.isBooyah ? 1 : 0;
      existing.kills += row.kills;
      existing.placementPoints += row.placementPoints;
      existing.totalPoints += row.totalPoints;
      existing.bestPlacement = Math.min(existing.bestPlacement, row.placement);
    }
  }

  // Tie-breakers per Free Fire esports rules:
  // 1. Total points desc
  // 2. Booyahs desc
  // 3. Kill points desc
  // 4. Best single-match placement asc
  // 5. Team name asc
  const sorted = Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.booyahs !== a.booyahs) return b.booyahs - a.booyahs;
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (a.bestPlacement !== b.bestPlacement) return a.bestPlacement - b.bestPlacement;
    return a.teamName.localeCompare(b.teamName);
  });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}

export function formatINR(amount: number): string {
  if (!amount || amount <= 0) return 'Free';
  return `₹${amount.toLocaleString('en-IN')}`;
}

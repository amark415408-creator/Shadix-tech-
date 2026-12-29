import { db } from './index.ts';
import {
  tournaments,
  matchResults,
  notifications,
  appConfig,
} from './schema.ts';
import { calculateMatchScore } from '../utils/scoring.ts';
import { sql } from 'drizzle-orm';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    console.error('Seed failed:', err);
  });
  return seedPromise;
}

async function runSeed() {
  // Ensure default app config exists
  const existingCfg = await db.select({ count: sql<number>`count(*)::int` }).from(appConfig);
  if ((existingCfg[0]?.count ?? 0) === 0) {
    await db
      .insert(appConfig)
      .values([
        { key: 'default_upi_id', value: 'shadixesports@upi' },
        { key: 'min_deposit', value: '20' },
        { key: 'min_withdrawal', value: '50' },
        { key: 'referral_bonus', value: '15' },
        { key: 'support_whatsapp', value: '+91 98765 43210' },
        { key: 'room_release_minutes', value: '15' },
        { key: 'maintenance_mode', value: 'false' },
      ])
      .onConflictDoNothing();
  }

  // Ensure initial announcement notification exists
  const existingNotifs = await db.select({ count: sql<number>`count(*)::int` }).from(notifications);
  if ((existingNotifs[0]?.count ?? 0) === 0) {
    await db.insert(notifications).values([
      {
        userId: null,
        targetRole: 'all',
        title: 'Welcome to SHADIX ESPORTS Season 4',
        message:
          'Add funds to your wallet via UPI for instant tournament entry. Room ID and password unlock automatically 15 minutes before match start.',
        type: 'tournament',
      },
      {
        userId: null,
        targetRole: 'all',
        title: 'Anti-Emulator Fair Play Notice',
        message:
          'All Free Fire India rooms are strictly mobile-only. Captains must verify all squad UIDs before lobby lock.',
        type: 'info',
      },
    ]);
  }

  const existing = await db.select({ count: sql<number>`count(*)::int` }).from(tournaments);
  if ((existing[0]?.count ?? 0) > 0) {
    return;
  }

  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;

  const seededTournaments = await db
    .insert(tournaments)
    .values([
      {
        title: 'SHADIX India Pro Series — Week 4',
        slug: 'shadix-india-pro-series-week-4',
        mode: 'Squad',
        mapName: 'Bermuda',
        imageUrl: '/src/assets/images/map_bermuda_tactical_1798522071126.jpg',
        entryFee: 200,
        prizePool: 25000,
        maxSlots: 12,
        startsAt: new Date(now + 10 * min),
        status: 'live',
        rules:
          'Official Free Fire India Esports rules apply. No emulators, panels, or third-party scripts. Squad captains must share exact 4-player UIDs before room lock. Room ID and password unlock 15 minutes before lobby drop for verified teams.',
        upiId: 'shadixesports@upi',
        roomId: '88421059',
        roomPassword: 'SDX4',
        roomPublished: true,
        roomEarlyOverride: false,
        roomOpensNote: 'Unlocks 15 minutes before match start',
      },
      {
        title: 'Purgatory Night Scrims Championship',
        slug: 'purgatory-night-scrims-championship',
        mode: 'Squad',
        mapName: 'Purgatory',
        imageUrl: '/src/assets/images/map_purgatory_tactical_1798522069571.jpg',
        entryFee: 100,
        prizePool: 10000,
        maxSlots: 12,
        startsAt: new Date(now + 26 * hour),
        status: 'upcoming',
        rules:
          'Best of 3 matches on Purgatory. Official placement scoring (12 pts Booyah, 1 pt per kill). Room ID unlocks 15 minutes prior to Match 1.',
        upiId: 'shadixesports@upi',
        roomId: null,
        roomPassword: null,
        roomPublished: false,
        roomEarlyOverride: false,
        roomOpensNote: 'Unlocks 15 minutes before match start',
      },
      {
        title: 'Kalahari Desert Duel Showdown',
        slug: 'kalahari-desert-duel-showdown',
        mode: 'Duo',
        mapName: 'Kalahari',
        imageUrl: '/src/assets/images/map_kalahari_tactical_1798522070809.jpg',
        entryFee: 0,
        prizePool: 5000,
        maxSlots: 24,
        startsAt: new Date(now + 50 * hour),
        status: 'upcoming',
        rules:
          'Free community duo cup hosted on Kalahari. No entry fee required — instant slot confirmation on registration. Room ID unlocks 15 minutes before start.',
        upiId: 'shadixesports@upi',
        roomId: null,
        roomPassword: null,
        roomPublished: false,
        roomEarlyOverride: false,
        roomOpensNote: 'Unlocks 15 minutes before match start',
      },
      {
        title: 'Lone Wolf 1v1 Headshot Cup',
        slug: 'lone-wolf-1v1-headshot-cup',
        mode: 'Lone Wolf 1v1',
        mapName: 'Bermuda',
        imageUrl: '/src/assets/images/hero_esports_arena_1798522071006.jpg',
        entryFee: 50,
        prizePool: 3000,
        maxSlots: 32,
        startsAt: new Date(now + 8 * hour),
        status: 'upcoming',
        rules:
          '1v1 Iron Cage rules. Unlimited ammo off, Desert Eagle / M1887 allowed. Winner receives instant wallet credit.',
        upiId: 'shadixesports@upi',
        roomId: null,
        roomPassword: null,
        roomPublished: false,
        roomEarlyOverride: false,
        roomOpensNote: 'Unlocks 15 minutes before match start',
      },
      {
        title: 'SHADIX Monsoon Clash Finals',
        slug: 'shadix-monsoon-clash-finals',
        mode: 'Clash Squad',
        mapName: 'Bermuda',
        imageUrl: '/src/assets/images/hero_esports_arena_1798522071006.jpg',
        entryFee: 150,
        prizePool: 15000,
        maxSlots: 16,
        startsAt: new Date(now - 48 * hour),
        status: 'completed',
        rules:
          '4v4 Clash Squad knockout bracket. No double vector or grenade spam rule applied during qualifiers.',
        upiId: 'shadixesports@upi',
        roomId: '77102944',
        roomPassword: 'DONE',
        roomPublished: false,
        roomEarlyOverride: false,
        roomOpensNote: 'Tournament completed',
        winnerTeamName: 'Deccan Wolves',
      },
    ])
    .returning();

  const liveTournament = seededTournaments[0];
  const completedTournament = seededTournaments[4];

  const liveRows = [
    { m: 1, name: 'Garuda Esports', tag: 'GRD', p: 1, k: 11 },
    { m: 1, name: 'Shadow Vipers', tag: 'SDV', p: 2, k: 8 },
    { m: 1, name: 'Deccan Wolves', tag: 'DCW', p: 3, k: 7 },
    { m: 1, name: 'Apex Reapers', tag: 'APX', p: 4, k: 6 },
    { m: 1, name: 'Mumbai Strikers', tag: 'MST', p: 5, k: 4 },
    { m: 1, name: 'Kalinga Titans', tag: 'KLT', p: 6, k: 5 },
    { m: 2, name: 'Shadow Vipers', tag: 'SDV', p: 1, k: 9 },
    { m: 2, name: 'Garuda Esports', tag: 'GRD', p: 3, k: 8 },
    { m: 2, name: 'Deccan Wolves', tag: 'DCW', p: 2, k: 6 },
    { m: 2, name: 'Kalinga Titans', tag: 'KLT', p: 4, k: 7 },
  ];

  await db.insert(matchResults).values(
    liveRows.map((r) => {
      const score = calculateMatchScore(r.p, r.k);
      return {
        tournamentId: liveTournament.id,
        matchNumber: r.m,
        teamName: r.name,
        teamTag: r.tag,
        placement: r.p,
        kills: r.k,
        placementPoints: score.placementPoints,
        killPoints: score.killPoints,
        totalPoints: score.totalPoints,
        isBooyah: score.isBooyah,
      };
    }),
  );

  const completedRows = [
    { m: 1, name: 'Deccan Wolves', tag: 'DCW', p: 1, k: 12 },
    { m: 1, name: 'Garuda Esports', tag: 'GRD', p: 2, k: 9 },
    { m: 1, name: 'Vajra Squad', tag: 'VJR', p: 3, k: 7 },
  ];

  await db.insert(matchResults).values(
    completedRows.map((r) => {
      const score = calculateMatchScore(r.p, r.k);
      return {
        tournamentId: completedTournament.id,
        matchNumber: r.m,
        teamName: r.name,
        teamTag: r.tag,
        placement: r.p,
        kills: r.k,
        placementPoints: score.placementPoints,
        killPoints: score.killPoints,
        totalPoints: score.totalPoints,
        isBooyah: score.isBooyah,
      };
    }),
  );
}

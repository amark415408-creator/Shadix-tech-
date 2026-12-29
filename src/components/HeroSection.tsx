import React from 'react';
import { ArrowRight, Trophy, Wallet } from 'lucide-react';
import { formatINR } from '../utils/scoring';

interface HeroSectionProps {
  tournamentCount: number;
  liveCount: number;
  totalPrizePool: number;
  onExploreTournaments: () => void;
  onViewLeaderboard: () => void;
  onOpenWallet: () => void;
}

export function HeroSection({
  tournamentCount,
  liveCount,
  totalPrizePool,
  onExploreTournaments,
  onViewLeaderboard,
  onOpenWallet,
}: HeroSectionProps) {
  return (
    <section className="relative border-b border-[#2E1B54] bg-[#07050E]">
      <div className="relative mx-auto max-w-[1380px] overflow-hidden">
        <div className="relative min-h-[390px] sm:min-h-[460px] lg:min-h-[500px] flex items-end">
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#2E1065] via-[#07050E] to-[#17102B]"
            aria-hidden="true"
          />
          <img
            src="/src/assets/images/hero_esports_arena_1798522071006.jpg"
            alt="SHADIX ESPORTS Free Fire India competitive tournament stage arena"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55 mix-blend-luminosity"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#07050E] via-[#120724]/70 to-[#2E1065]/35"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#07050E]/95 via-[#07050E]/55 to-transparent"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <p className="text-sm font-semibold text-[#C084FC]">
              Free Fire India · Battle Royale, Clash Squad &amp; Lone Wolf 1v1
            </p>
            <h1 className="mt-3 max-w-2xl font-display text-5xl sm:text-6xl lg:text-7xl font-bold leading-[0.95] tracking-tight text-white [text-wrap:balance]">
              Play. Compete. Win with{' '}
              <span className="text-[#F59E0B]">SHADIX ESPORTS</span>
            </h1>
            <p className="mt-4 max-w-xl text-base sm:text-lg leading-relaxed text-[#DDD6FE]/90">
              Add funds via UPI, join daily Free Fire India rooms, track live Booyah leaderboards, withdraw winnings instantly, and unlock custom Room IDs 15 minutes before match drop.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onExploreTournaments}
                className="neon-btn inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                Join Tournament
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onViewLeaderboard}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#F59E0B]/50 bg-[#100B1D]/90 px-6 py-3 text-sm font-semibold text-[#FCD34D] hover:bg-[#17102B] transition-colors cursor-pointer min-h-[44px]"
              >
                <Trophy className="h-4 w-4" />
                Live Leaderboard
              </button>
              <button
                type="button"
                onClick={onOpenWallet}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#10B981]/50 bg-[#100B1D]/90 px-5 py-3 text-sm font-semibold text-[#6EE7B7] hover:bg-[#17102B] transition-colors cursor-pointer min-h-[44px]"
              >
                <Wallet className="h-4 w-4" />
                Add Money / Withdraw
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4-column futuristic neon KPI summary strip */}
      <div className="border-t border-[#2E1B54] bg-[#100B1D]">
        <div className="mx-auto grid max-w-[1380px] grid-cols-2 lg:grid-cols-4 px-4 sm:px-6 lg:px-8">
          <div className="border-b border-r border-[#2E1B54] lg:border-b-0 py-5 pr-4 lg:pr-6">
            <p className="text-xs font-medium text-[#93C5FD]">Active Tournaments</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
              {tournamentCount > 0 ? tournamentCount : '—'}
            </p>
          </div>
          <div className="border-b lg:border-b-0 lg:border-r border-[#2E1B54] py-5 pl-4 lg:px-6">
            <p className="text-xs font-medium text-[#C084FC]">Live Lobbies</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#C084FC]">
              {tournamentCount > 0 ? liveCount : '—'}
            </p>
          </div>
          <div className="border-r border-[#2E1B54] py-5 pr-4 lg:px-6">
            <p className="text-xs font-medium text-[#FCD34D]">Total Prize Pool</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F59E0B]">
              {totalPrizePool > 0 ? formatINR(totalPrizePool) : '—'}
            </p>
          </div>
          <div className="py-5 pl-4 lg:pl-6">
            <p className="text-xs font-medium text-[#6EE7B7]">Room Release</p>
            <p className="mt-1 text-sm sm:text-base font-semibold text-white whitespace-nowrap">
              15 mins before match
            </p>
            <p className="text-xs text-[#A7F3D0]/70">Auto-unlocked in My Matches</p>
          </div>
        </div>
      </div>
    </section>
  );
}

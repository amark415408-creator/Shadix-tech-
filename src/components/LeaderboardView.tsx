import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import type { Tournament, LeaderboardEntry, MatchResultItem } from '../types/api';
import { apiRequest } from '../lib/api';

interface LeaderboardViewProps {
  tournaments: Tournament[];
  initialTournamentId: number | null;
}

export function LeaderboardView({ tournaments, initialTournamentId }: LeaderboardViewProps) {
  const defaultId =
    initialTournamentId ??
    tournaments.find((t) => t.status === 'live')?.id ??
    tournaments[0]?.id ??
    null;

  const [selectedId, setSelectedId] = useState<number | null>(defaultId);
  const [standings, setStandings] = useState<LeaderboardEntry[]>([]);
  const [matches, setMatches] = useState<MatchResultItem[]>([]);
  const [matchFilter, setMatchFilter] = useState<string>('overall');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTournamentId) {
      setSelectedId(initialTournamentId);
    } else if (!selectedId && tournaments.length > 0) {
      const live = tournaments.find((t) => t.status === 'live') ?? tournaments[0];
      setSelectedId(live.id);
    }
  }, [initialTournamentId, tournaments, selectedId]);

  const loadLeaderboard = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        standings: LeaderboardEntry[];
        matches: MatchResultItem[];
      }>(`/api/tournaments/${selectedId}/leaderboard`);
      setStandings(data.standings);
      setMatches(data.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadLeaderboard();
    const interval = setInterval(() => {
      if (selectedId) loadLeaderboard();
    }, 20000);
    return () => clearInterval(interval);
  }, [loadLeaderboard, selectedId]);

  const matchNumbers = Array.from(new Set(matches.map((m) => m.matchNumber))).sort((a, b) => a - b);
  const activeMatchRows =
    matchFilter === 'overall'
      ? []
      : matches
          .filter((m) => String(m.matchNumber) === matchFilter)
          .sort((a, b) => a.placement - b.placement);

  const selectedTournament = tournaments.find((t) => t.id === selectedId);

  return (
    <section className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#2E1B54]">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Live Match <span className="text-[#A855F7]">Leaderboard</span>
          </h2>
          <p className="mt-1 text-sm text-[#A78BFA]">
            Official Free Fire India standings · Tie-breaker: Total Points → Booyahs → Kills → Best Placement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select tournament leaderboard"
            value={selectedId ?? ''}
            onChange={(e) => {
              setSelectedId(Number(e.target.value));
              setMatchFilter('overall');
            }}
            className="rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3.5 py-2.5 text-sm text-white focus:border-[#A855F7] focus:outline-none min-h-[44px]"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadLeaderboard}
            disabled={loading}
            aria-label="Refresh leaderboard"
            className="inline-flex items-center gap-2 rounded-lg border border-[#2E1B54] bg-[#100B1D] px-4 py-2.5 text-sm font-medium text-white hover:border-[#A855F7] cursor-pointer min-h-[44px]"
          >
            <RefreshCw className={`h-4 w-4 text-[#A855F7] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Match Filter Tabs */}
      {matchNumbers.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-1 rounded-lg bg-[#100B1D] p-1 border border-[#2E1B54] w-fit">
          <button
            type="button"
            onClick={() => setMatchFilter('overall')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer min-h-[34px] transition-colors ${
              matchFilter === 'overall'
                ? 'neon-btn text-white'
                : 'text-[#C4B5FD]/80 hover:text-white'
            }`}
          >
            Overall Standings
          </button>
          {matchNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setMatchFilter(String(num))}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer min-h-[34px] transition-colors ${
                matchFilter === String(num)
                  ? 'neon-btn text-white'
                  : 'text-[#C4B5FD]/80 hover:text-white'
              }`}
            >
              Match {num}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="mt-6 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {selectedTournament?.winnerTeamName && (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-5 py-3.5 text-sm">
          <Trophy className="h-5 w-5 text-[#F59E0B] shrink-0" />
          <span className="text-[#FDE68A]">
            Official Winner:{' '}
            <strong className="text-white">{selectedTournament.winnerTeamName}</strong>
          </span>
        </div>
      )}

      {/* Standings Table */}
      <div className="mt-6 overflow-hidden rounded-xl neon-card bg-[#100B1D]">
        {loading && standings.length === 0 ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-[#17102B]" />
            ))}
          </div>
        ) : standings.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="mx-auto h-10 w-10 text-[#A855F7]/70" />
            <p className="mt-3 text-base font-medium text-white">No match results posted yet</p>
            <p className="mt-1 text-sm text-[#A78BFA]">
              Standings for {selectedTournament?.title ?? 'this tournament'} will appear live once referees log Match 1 results.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {matchFilter === 'overall' ? (
              <table className="w-full min-w-[680px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs font-medium text-[#A78BFA]">
                    <th className="py-3.5 pl-5 pr-3 w-16">Rank</th>
                    <th className="py-3.5 px-3">Squad</th>
                    <th className="py-3.5 px-3 text-right">Matches</th>
                    <th className="py-3.5 px-3 text-right">Booyahs</th>
                    <th className="py-3.5 px-3 text-right">Kills</th>
                    <th className="py-3.5 px-3 text-right">Placement</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Total Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2E1B54]">
                  {standings.map((row) => (
                    <tr
                      key={row.teamName}
                      className={`h-12 hover:bg-[#17102B]/80 transition-colors ${
                        row.rank === 1 ? 'bg-[#F59E0B]/5' : ''
                      }`}
                    >
                      <td
                        className={`py-3 pl-5 pr-3 font-mono text-sm font-bold tabular-nums ${
                          row.rank === 1
                            ? 'text-[#F59E0B]'
                            : row.rank === 2
                              ? 'text-[#60A5FA]'
                              : row.rank === 3
                                ? 'text-[#C084FC]'
                                : 'text-[#A78BFA]'
                        }`}
                      >
                        #{row.rank}
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-sm font-semibold text-white">{row.teamName}</span>
                        <span className="ml-2 font-mono text-xs text-[#A78BFA]">[{row.teamTag}]</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm tabular-nums text-[#DDD6FE]">
                        {row.matchesPlayed}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm font-semibold tabular-nums text-[#F59E0B]">
                        {row.booyahs}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm tabular-nums text-[#34D399]">
                        {row.kills}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm tabular-nums text-[#DDD6FE]">
                        {row.placementPoints}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono text-base font-bold tabular-nums text-white">
                        {row.totalPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full min-w-[620px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2E1B54] bg-[#07050E]/70 text-xs font-medium text-[#A78BFA]">
                    <th className="py-3.5 pl-5 pr-3 w-24">Finish</th>
                    <th className="py-3.5 px-3">Squad</th>
                    <th className="py-3.5 px-3 text-right">Kills</th>
                    <th className="py-3.5 px-3 text-right">Place Pts</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2E1B54]">
                  {activeMatchRows.map((row) => (
                    <tr key={row.id} className="h-12 hover:bg-[#17102B]/80 transition-colors">
                      <td
                        className={`py-3 pl-5 pr-3 font-mono text-sm font-bold tabular-nums ${
                          row.isBooyah ? 'text-[#F59E0B]' : 'text-[#A78BFA]'
                        }`}
                      >
                        {row.isBooyah ? 'Booyah' : `#${row.placement}`}
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-sm font-semibold text-white">{row.teamName}</span>
                        <span className="ml-2 font-mono text-xs text-[#A78BFA]">[{row.teamTag}]</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm tabular-nums text-[#34D399]">
                        {row.kills}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm tabular-nums text-[#DDD6FE]">
                        {row.placementPoints}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono text-base font-bold tabular-nums text-white">
                        {row.totalPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Scoring Reference Legend + Trophy Showcase */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 rounded-xl neon-card bg-[#100B1D] p-6">
          <h3 className="font-display text-2xl font-bold text-white">
            Free Fire India Point System
          </h3>
          <p className="mt-1 text-sm text-[#A78BFA]">
            Each elimination awards 1 kill point. Final match placement awards points as shown below.
          </p>
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-x-6 gap-y-3.5">
            {[
              { pos: '1st (Booyah)', pts: 12 },
              { pos: '2nd', pts: 9 },
              { pos: '3rd', pts: 8 },
              { pos: '4th', pts: 7 },
              { pos: '5th', pts: 6 },
              { pos: '6th', pts: 5 },
              { pos: '7th', pts: 4 },
              { pos: '8th', pts: 3 },
              { pos: '9th', pts: 2 },
              { pos: '10th', pts: 1 },
            ].map((item) => (
              <div
                key={item.pos}
                className="flex items-center justify-between border-b border-[#2E1B54] pb-2 text-xs"
              >
                <span className={item.pts === 12 ? 'text-[#F59E0B] font-semibold' : 'text-[#C4B5FD]'}>
                  {item.pos}
                </span>
                <span className="font-mono font-semibold tabular-nums text-white">{item.pts}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl neon-card bg-[#07050E] min-h-[190px]">
          <img
            src="/src/assets/images/shadix_trophy_cup_1798522071386.jpg"
            alt="SHADIX ESPORTS Championship Trophy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center opacity-85"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07050E]/95 via-[#17102B]/35 to-transparent flex items-end p-5">
            <div>
              <p className="text-xs font-semibold text-[#F59E0B]">Season 4 Championship</p>
              <p className="font-display text-2xl font-bold text-white">Top Squad Claims the Cup</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

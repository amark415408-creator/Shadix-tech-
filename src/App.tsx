import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar, type NavTab } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { TournamentsView } from './components/TournamentsView';
import { LeaderboardView } from './components/LeaderboardView';
import { MyMatchesView } from './components/MyMatchesView';
import { TeamsView } from './components/TeamsView';
import { WalletView } from './components/WalletView';
import { CommunityHubView } from './components/CommunityHubView';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { ProfileModal } from './components/ProfileModal';
import { apiRequest } from './lib/api';
import type { Tournament, Team } from './types/api';

function ShadixAppShell() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('tournaments');
  const [hubSection, setHubSection] = useState<'notifications' | 'support' | 'about'>('notifications');
  const [leaderboardTournamentId, setLeaderboardTournamentId] = useState<number | null>(null);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingTournaments, setLoadingTournaments] = useState(true);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadTournaments = useCallback(async () => {
    setLoadingTournaments(true);
    setErrorBanner(null);
    try {
      const data = await apiRequest<{ tournaments: Tournament[] }>('/api/tournaments');
      setTournaments(data.tournaments);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load tournaments.');
    } finally {
      setLoadingTournaments(false);
    }
  }, []);

  const loadTeams = useCallback(async () => {
    if (!user) {
      setTeams([]);
      return;
    }
    setLoadingTeams(true);
    try {
      const data = await apiRequest<{ teams: Team[] }>('/api/teams');
      setTeams(data.teams);
    } catch {
      setTeams([]);
    } finally {
      setLoadingTeams(false);
    }
  }, [user]);

  const loadUnreadNotifications = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadCount(data.unreadCount);
    } catch {
      setUnreadCount(0);
    }
  }, [user]);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments, user?.id]);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    loadUnreadNotifications();
    if (!user) return;
    const timer = setInterval(loadUnreadNotifications, 30000);
    return () => clearInterval(timer);
  }, [loadUnreadNotifications, user]);

  const liveCount = tournaments.filter((t) => t.status === 'live').length;
  const totalPrizePool = tournaments.reduce((sum, t) => sum + t.prizePool, 0);

  const openLeaderboardFor = (tournamentId: number) => {
    setLeaderboardTournamentId(tournamentId);
    setActiveTab('leaderboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: NavTab) => {
    if (tab === 'hub') {
      setHubSection('notifications');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07050E] text-[#F5F3FF]">
      <Navbar
        activeTab={activeTab}
        unreadCount={unreadCount}
        onSelectTab={handleSelectTab}
        onOpenProfile={() => setProfileOpen(true)}
      />

      <main className="flex-1">
        {errorBanner && (
          <div role="alert" className="mx-auto max-w-[1380px] px-4 pt-6 sm:px-6 lg:px-8">
            <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]">
              {errorBanner}
            </div>
          </div>
        )}

        {activeTab === 'tournaments' && (
          <>
            <HeroSection
              tournamentCount={tournaments.length}
              liveCount={liveCount}
              totalPrizePool={totalPrizePool}
              onExploreTournaments={() => {
                document.getElementById('tournaments-grid')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onViewLeaderboard={() => handleSelectTab('leaderboard')}
              onOpenWallet={() => handleSelectTab('wallet')}
            />
            <div id="tournaments-grid">
              <TournamentsView
                tournaments={tournaments}
                teams={teams}
                loading={loadingTournaments}
                onRefresh={loadTournaments}
                onSelectLeaderboard={openLeaderboardFor}
                onRegistered={() => {
                  loadUnreadNotifications();
                  handleSelectTab('my-matches');
                }}
              />
            </div>
          </>
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardView
            tournaments={tournaments}
            initialTournamentId={leaderboardTournamentId}
          />
        )}

        {activeTab === 'my-matches' && (
          <MyMatchesView onBrowseTournaments={() => handleSelectTab('tournaments')} />
        )}

        {activeTab === 'teams' && (
          <TeamsView
            teams={teams}
            loading={loadingTeams}
            onRefresh={loadTeams}
          />
        )}

        {activeTab === 'wallet' && <WalletView />}

        {activeTab === 'hub' && (
          <CommunityHubView
            initialSection={hubSection}
            onUnreadChange={setUnreadCount}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPanel
            tournaments={tournaments}
            onRefreshTournaments={loadTournaments}
          />
        )}
      </main>

      <footer className="mt-16 border-t border-[#2E1B54] bg-[#07050E]">
        <div className="mx-auto flex max-w-[1380px] flex-col sm:flex-row items-center justify-between gap-4 px-4 py-8 sm:px-6 lg:px-8 text-xs text-[#A78BFA]">
          <p className="font-display text-xl font-bold tracking-wider">
            <span className="text-white">SHADIX </span>
            <span className="text-[#A855F7]">ESPORTS</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => {
                setHubSection('support');
                setActiveTab('hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-white cursor-pointer"
            >
              Support Center
            </button>
            <button
              type="button"
              onClick={() => {
                setHubSection('about');
                setActiveTab('hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-white cursor-pointer"
            >
              Rules &amp; Privacy
            </button>
            <span>Room ID releases 15 mins before match</span>
          </div>
          <p>&copy; {new Date().getFullYear()} SHADIX ESPORTS</p>
        </div>
      </footer>

      <AuthModal />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ShadixAppShell />
    </AuthProvider>
  );
}

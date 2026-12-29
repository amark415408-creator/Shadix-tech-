import React, { useState, useRef, useEffect } from 'react';
import { Menu, X, LogOut, User as UserIcon, Bell, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleLabel, isStaffRole } from '../utils/validation';

export type NavTab =
  | 'tournaments'
  | 'leaderboard'
  | 'my-matches'
  | 'teams'
  | 'wallet'
  | 'hub'
  | 'admin';

interface NavbarProps {
  activeTab: NavTab;
  unreadCount: number;
  onSelectTab: (tab: NavTab) => void;
  onOpenProfile: () => void;
}

export function Navbar({ activeTab, unreadCount, onSelectTab, onOpenProfile }: NavbarProps) {
  const { user, openAuthModal, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'tournaments', label: 'Tournaments' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'my-matches', label: 'My Matches' },
    { id: 'teams', label: 'Teams' },
    { id: 'wallet', label: 'Wallet' },
    ...(isStaffRole(user?.role) ? [{ id: 'admin' as NavTab, label: 'Admin' }] : []),
  ];

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#2E1B54] bg-[#07050E]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1380px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('tournaments')}
          className="font-display text-2xl font-bold tracking-wider whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] rounded-sm"
        >
          <span className="text-white">SHADIX </span>
          <span className="text-[#A855F7]">ESPORTS</span>
        </button>

        {/* Zone 2: Nav Links */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-6">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-[#C4B5FD]/80 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#A855F7] shadow-[0_0_10px_#A855F7]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Notification Bell + Account / Sign In */}
        <div className="flex items-center gap-2.5 shrink-0" ref={menuRef}>
          {user && (
            <button
              type="button"
              onClick={() => handleNav('hub')}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex items-center justify-center rounded-lg border border-[#2E1B54] bg-[#100B1D] p-2.5 text-[#DDD6FE] hover:border-[#A855F7] hover:text-white cursor-pointer min-h-[40px] min-w-[40px]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          )}

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                className="flex items-center gap-2 rounded-lg border border-[#2E1B54] bg-[#100B1D] px-3 py-2 text-sm font-medium text-white hover:border-[#A855F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserIcon className="h-4 w-4 text-[#A855F7]" />
                <span className="max-w-[110px] truncate hidden sm:inline">{user.displayName}</span>
                <span className="font-mono text-xs text-[#F59E0B] tabular-nums">
                  ₹{user.walletBalance}
                </span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#2E1B54] bg-[#100B1D] p-2 shadow-[0_12px_40px_rgba(0,0,0,0.75)]">
                  <div className="px-3 py-2 border-b border-[#2E1B54]">
                    <p className="text-sm font-semibold text-white truncate">{user.displayName}</p>
                    <p className="text-xs text-[#A78BFA] truncate">{user.email}</p>
                    <p className="mt-1 text-xs text-[#F59E0B] font-medium">
                      {getRoleLabel(user.role)}
                      {user.ffUid ? ` · UID ${user.ffUid}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      handleNav('wallet');
                    }}
                    className="mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm text-[#DDD6FE] hover:bg-[#17102B] hover:text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-[#10B981]" />
                      Wallet &amp; Withdraw
                    </span>
                    <span className="font-mono text-xs text-[#34D399] tabular-nums">
                      ₹{user.walletBalance}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenProfile();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-[#DDD6FE] hover:bg-[#17102B] hover:text-white cursor-pointer"
                  >
                    <UserIcon className="h-4 w-4 text-[#A855F7]" />
                    Edit Player Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      handleNav('hub');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-[#DDD6FE] hover:bg-[#17102B] hover:text-white cursor-pointer"
                  >
                    <Bell className="h-4 w-4 text-[#3B82F6]" />
                    Notifications &amp; Support
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setAccountMenuOpen(false);
                      await logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-[#F87171] hover:bg-[#17102B] cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="neon-btn rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((o) => !o)}
            className="inline-flex lg:hidden items-center justify-center rounded-lg border border-[#2E1B54] bg-[#100B1D] p-2.5 text-white hover:border-[#A855F7] cursor-pointer min-h-[42px] min-w-[42px]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-b border-[#2E1B54] bg-[#100B1D] px-4 py-3 shadow-2xl">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex items-center justify-between rounded-lg px-4 py-3 text-left text-base font-medium min-h-[44px] cursor-pointer ${
                    active ? 'bg-[#9333EA]/25 text-white' : 'text-[#DDD6FE] hover:bg-[#17102B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNav('hub')}
              className="flex items-center justify-between rounded-lg px-4 py-3 text-left text-base font-medium text-[#DDD6FE] hover:bg-[#17102B] min-h-[44px] cursor-pointer"
            >
              Notifications &amp; Support
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}

import React, { useState } from 'react';
import { Plus, Trash2, Users, Pencil, X, Copy, Check, UserPlus } from 'lucide-react';
import type { Team, TeamMember } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface TeamsViewProps {
  teams: Team[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

const DEFAULT_MEMBERS: TeamMember[] = [
  { ign: '', ffUid: '', role: 'IGL' },
  { ign: '', ffUid: '', role: 'Rusher' },
  { ign: '', ffUid: '', role: 'Sniper' },
  { ign: '', ffUid: '', role: 'Support' },
];

export function TeamsView({ teams, loading, onRefresh }: TeamsViewProps) {
  const { user, openAuthModal, refreshUser } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [region, setRegion] = useState('India');
  const [members, setMembers] = useState<TeamMember[]>(DEFAULT_MEMBERS);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Join team by invite code
  const [inviteCode, setInviteCode] = useState('');
  const [joinIgn, setJoinIgn] = useState('');
  const [joinUid, setJoinUid] = useState('');
  const [joinRole, setJoinRole] = useState<'Rusher' | 'Sniper' | 'Support' | 'Sub'>('Sub');

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openCreate = () => {
    setEditingTeamId(null);
    setName('');
    setTag('');
    setRegion('India');
    setMembers([
      { ign: user?.ign || '', ffUid: user?.ffUid || '', role: 'IGL' },
      { ign: '', ffUid: '', role: 'Rusher' },
      { ign: '', ffUid: '', role: 'Sniper' },
      { ign: '', ffUid: '', role: 'Support' },
    ]);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (tm: Team) => {
    setEditingTeamId(tm.id);
    setName(tm.name);
    setTag(tm.tag);
    setRegion(tm.region);
    setMembers(tm.members.length ? tm.members : [{ ign: '', ffUid: '', role: 'IGL' }]);
    setError(null);
    setModalOpen(true);
  };

  const copyInvite = async (tm: Team) => {
    if (!tm.inviteCode) return;
    try {
      await navigator.clipboard.writeText(tm.inviteCode);
      setCopiedId(tm.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ teamName: string }>('/api/teams/join', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCode.trim().toUpperCase(),
          ign: joinIgn.trim(),
          ffUid: joinUid.trim(),
          role: joinRole,
        }),
      });
      setJoinOpen(false);
      setInviteCode('');
      setSuccessMsg(`Joined squad "${res.teamName}" successfully.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join team.');
    } finally {
      setSubmitting(false);
    }
  };

  const updateMember = (idx: number, field: keyof TeamMember, value: string) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedMembers = members.filter((m) => m.ign.trim() && m.ffUid.trim());
    if (!cleanedMembers.length) {
      setError('Add at least one squad member with IGN and 6–14 digit FF India UID.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingTeamId) {
        await apiRequest(`/api/teams/${editingTeamId}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: name.trim(), tag: tag.trim().toUpperCase(), region, members: cleanedMembers }),
        });
      } else {
        await apiRequest('/api/teams', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), tag: tag.trim().toUpperCase(), region, members: cleanedMembers }),
        });
        await refreshUser();
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save team.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (tm: Team) => {
    try {
      await apiRequest(`/api/teams/${tm.id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete team.');
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-[900px] px-4 py-16 text-center">
        <Users className="mx-auto h-10 w-10 text-[#A855F7]" />
        <h2 className="mt-4 font-display text-4xl font-bold text-white">Build your Free Fire India squad</h2>
        <p className="mt-2 text-sm text-[#C4B5FD]">
          Create a team as Captain, share your Invite Code, or join a friend&apos;s squad roster.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('register')}
          className="neon-btn mt-6 rounded-lg px-6 py-3 text-sm font-semibold cursor-pointer min-h-[44px]"
        >
          Create Account
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#2E1B54]">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Team Captain &amp; Squads
          </h2>
          <p className="mt-1 text-sm text-[#C4B5FD]/80">
            Manage squad rosters or join a teammate&apos;s squad using their Invite Code.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setJoinIgn(user.ign || user.displayName);
              setJoinUid(user.ffUid || '');
              setError(null);
              setJoinOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E1B54] bg-[#100B1D] px-4 py-2.5 text-sm font-medium text-white hover:border-[#A855F7] cursor-pointer min-h-[44px]"
          >
            <UserPlus className="h-4 w-4 text-[#10B981]" />
            Join by Code
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="neon-btn inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            Create Team
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="mt-5 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-3 text-sm text-[#6EE7B7]">
          {successMsg}
        </div>
      )}

      {loading && teams.length === 0 ? (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl border border-[#2E1B54] bg-[#100B1D]" />
          ))}
        </div>
      ) : teams.length === 0 ? (
        <div className="mt-8 neon-card rounded-xl p-12 text-center">
          <p className="text-base font-medium text-white">No squads yet</p>
          <p className="mt-1 text-sm text-[#A78BFA]">Create your first team or join a squad with an Invite Code.</p>
          <button type="button" onClick={openCreate} className="neon-btn mt-5 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer">
            Create First Squad
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {teams.map((tm) => (
            <article key={tm.id} className="neon-card rounded-xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-[#A78BFA]">
                    Tag <span className="font-mono text-[#C084FC]">[{tm.tag}]</span> · {tm.region}
                  </p>
                  <h3 className="mt-1 font-display text-3xl font-bold text-white">{tm.name}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label={`Edit ${tm.name}`} onClick={() => openEdit(tm)} className="rounded-lg border border-[#2E1B54] p-2 text-[#DDD6FE] hover:border-[#A855F7] cursor-pointer">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" aria-label={`Delete ${tm.name}`} onClick={() => handleDelete(tm)} className="rounded-lg border border-[#2E1B54] p-2 text-[#F87171] hover:bg-[#EF4444]/10 cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {tm.inviteCode && (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-xs">
                  <span className="text-[#A78BFA]">
                    Invite Code: <strong className="font-mono text-[#F59E0B]">{tm.inviteCode}</strong>
                  </span>
                  <button type="button" onClick={() => copyInvite(tm)} className="text-[#C084FC] hover:text-white flex items-center gap-1 cursor-pointer">
                    {copiedId === tm.id ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === tm.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              <div className="mt-4 divide-y divide-[#2E1B54] border-t border-[#2E1B54]">
                {tm.members.map((member, idx) => (
                  <div key={`${tm.id}-${idx}`} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium text-white">{member.ign}</span>
                      <span className="ml-2 text-xs text-[#A78BFA]">{member.role}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#DDD6FE]">UID {member.ffUid}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* JOIN BY INVITE CODE MODAL */}
      {joinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="relative w-full max-w-md rounded-2xl border border-[#A855F7]/50 bg-[#100B1D] p-6 shadow-2xl">
            <button type="button" onClick={() => setJoinOpen(false)} aria-label="Close join modal" className="absolute right-4 top-4 rounded-lg p-2 text-[#C4B5FD] cursor-pointer">
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-3xl font-bold text-white">Join Team by Code</h3>
            {error && <div role="alert" className="mt-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">{error}</div>}
            <form onSubmit={handleJoinByCode} className="mt-4 space-y-3">
              <input type="text" required value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} placeholder="TMXXXXXX" className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 font-mono text-sm uppercase text-white" />
              <input type="text" required value={joinIgn} onChange={(e) => setJoinIgn(e.target.value)} placeholder="Your Free Fire IGN" className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 text-sm text-white" />
              <input type="text" required value={joinUid} onChange={(e) => setJoinUid(e.target.value.replace(/\D/g, ''))} placeholder="Your FF India UID" className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 font-mono text-sm text-white" />
              <select value={joinRole} onChange={(e) => setJoinRole(e.target.value as typeof joinRole)} className="w-full rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2.5 text-sm text-white">
                <option value="Rusher">Rusher</option>
                <option value="Sniper">Sniper</option>
                <option value="Support">Support</option>
                <option value="Sub">Substitute</option>
              </select>
              <button type="submit" disabled={submitting} className="neon-btn w-full rounded-lg py-2.5 text-sm font-semibold cursor-pointer">
                {submitting ? 'Joining...' : 'Join Squad'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / EDIT TEAM MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#A855F7]/50 bg-[#100B1D] p-6 shadow-2xl">
            <button type="button" onClick={() => setModalOpen(false)} aria-label="Close team modal" className="absolute right-4 top-4 rounded-lg p-2 text-[#C4B5FD] cursor-pointer">
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-3xl font-bold text-white">{editingTeamId ? 'Edit Squad' : 'Create Squad'}</h3>
            {error && <div role="alert" className="mt-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">{error}</div>}
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Squad Name" className="col-span-2 rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-sm text-white" />
                <input type="text" required maxLength={5} value={tag} onChange={(e) => setTag(e.target.value.toUpperCase())} placeholder="TAG" className="rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 font-mono text-sm uppercase text-white" />
              </div>
              <div className="space-y-2">
                {members.map((m, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input type="text" placeholder={`Player ${idx + 1} IGN`} value={m.ign} onChange={(e) => updateMember(idx, 'ign', e.target.value)} className="col-span-5 rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 text-xs text-white" />
                    <input type="text" placeholder="FF UID" value={m.ffUid} onChange={(e) => updateMember(idx, 'ffUid', e.target.value.replace(/\D/g, ''))} className="col-span-4 rounded-lg border border-[#2E1B54] bg-[#07050E] px-3 py-2 font-mono text-xs text-white" />
                    <select value={m.role} onChange={(e) => updateMember(idx, 'role', e.target.value)} className="col-span-2 rounded-lg border border-[#2E1B54] bg-[#07050E] px-1.5 py-2 text-xs text-white">
                      <option value="IGL">IGL</option>
                      <option value="Rusher">Rusher</option>
                      <option value="Sniper">Sniper</option>
                      <option value="Support">Support</option>
                      <option value="Sub">Sub</option>
                    </select>
                    <button type="button" onClick={() => members.length > 1 && setMembers((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-[#A78BFA] hover:text-[#F87171] cursor-pointer">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {members.length < 6 && (
                  <button type="button" onClick={() => setMembers((p) => [...p, { ign: '', ffUid: '', role: 'Sub' }])} className="text-xs text-[#C084FC] hover:underline cursor-pointer">
                    + Add Substitute
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-[#2E1B54] px-4 py-2 text-sm text-[#DDD6FE] cursor-pointer">Cancel</button>
                <button type="submit" disabled={submitting} className="neon-btn rounded-lg px-5 py-2 text-sm font-semibold cursor-pointer">
                  {submitting ? 'Saving...' : 'Save Squad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ApiError, dashboardApi } from './api';

type ProfileDetails = {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
};

type ProfilePanelProps = {
  isOpen: boolean;
  onClose: () => void;
  onAuthFailure: () => void;
  onUserUpdated: (profile: Pick<ProfileDetails, 'user_id' | 'full_name' | 'email' | 'role'>) => void;
  pageMode?: boolean;
};

const profileRequest = dashboardApi;

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).format(date);
}

function roleLabel(role: string) {
  return role.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function notifyUserUpdated(profile: ProfileDetails) {
  window.dispatchEvent(new CustomEvent('arves-user-updated', { detail: profile }));
}

export default function ProfilePanel({ isOpen, onClose, onAuthFailure, onUserUpdated, pageMode = false }: ProfilePanelProps) {
  const [profile, setProfile] = useState<ProfileDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [fullName, setFullName] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordError, setPasswordError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [showPassword, setShowPassword] = useState({ current: false, next: false, confirm: false });

  function resetPasswordForm() {
    setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPasswordError('');
    setPasswordMessage('');
    setShowPassword({ current: false, next: false, confirm: false });
  }

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    profileRequest<ProfileDetails>('/api/profile/me')
      .then((profileResponse) => {
        if (cancelled) return;
        setProfile(profileResponse);
        setFullName(profileResponse.full_name);
        onUserUpdated(profileResponse);
      })
      .catch((requestError: unknown) => {
        if (cancelled) return;
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          onAuthFailure();
          return;
        }
        setError('We could not load your profile. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, onAuthFailure, onUserUpdated]);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setProfileMessage('');
      setError('Full name must contain at least 2 characters.');
      return;
    }
    if (!/^[A-Za-z][A-Za-z\s'-]*$/.test(trimmedName)) {
      setProfileMessage('');
      setError('Full name contains invalid characters.');
      return;
    }

    setIsSavingProfile(true);
    setError('');
    setProfileMessage('');
    try {
      const updatedProfile = await profileRequest<ProfileDetails>('/api/profile/me', {
        method: 'PUT',
        body: { full_name: trimmedName },
      });
      setProfile(updatedProfile);
      setFullName(updatedProfile.full_name);
      setIsEditingProfile(false);
      setProfileMessage('Profile updated successfully.');
      onUserUpdated(updatedProfile);
      notifyUserUpdated(updatedProfile);
    } catch (requestError) {
      if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
        onAuthFailure();
      } else {
        setError(requestError instanceof ApiError ? requestError.message : 'Profile could not be updated.');
      }
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { currentPassword, newPassword, confirmPassword } = passwordForm;
    setPasswordError('');
    setPasswordMessage('');

    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      setPasswordError('New password must be 8+ characters with uppercase, lowercase, number, and special character.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from the current password.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await profileRequest<{ message: string }>('/api/profile/me/password', {
        method: 'PUT',
        body: { current_password: currentPassword, new_password: newPassword },
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordMessage('Password changed successfully.');
      setShowPassword({ current: false, next: false, confirm: false });
    } catch (requestError) {
      if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
        onAuthFailure();
      } else if (requestError instanceof ApiError && requestError.status === 400) {
        setPasswordError(requestError.message);
      } else {
        setPasswordError('Password could not be changed. Please try again.');
      }
    } finally {
      setIsChangingPassword(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className={pageMode ? 'min-w-0' : 'fixed inset-0 z-50 flex min-w-0 items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm'}>
      <section aria-labelledby="profile-panel-title" aria-modal={pageMode ? undefined : true} className={pageMode ? 'w-full min-w-0' : 'max-h-[92vh] w-full min-w-0 max-w-2xl overflow-x-hidden overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0b1729] p-6 shadow-2xl sm:p-8'} role={pageMode ? undefined : 'dialog'}>
        <div className="flex min-w-0 items-start justify-between gap-4">
          <div className="min-w-0"><h1 className={pageMode ? 'break-words text-3xl font-bold text-slate-900 dark:text-slate-100' : 'mt-2 truncate text-2xl font-bold text-slate-900 dark:text-slate-100'} id="profile-panel-title">Profile</h1></div>
          {!pageMode && <button aria-label="Close profile" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white" onClick={onClose} type="button">×</button>}
        </div>

        {isLoading && <div className="mt-8 space-y-4 animate-pulse"><div className="h-24 rounded-xl bg-white/[0.06]" /><div className="h-44 rounded-xl bg-white/[0.06]" /></div>}
        {!isLoading && error && <div className="mt-8 rounded-xl border border-red-400/20 bg-red-400/[0.08] p-4 text-sm text-red-200" role="alert">{error}</div>}

        {!isLoading && !error && profile && <div className="mx-auto mt-6 max-w-3xl space-y-4">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.045] p-4"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-400 text-base font-bold text-white">{profile.full_name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</div><div className="min-w-0 flex-1"><p className="break-words text-base font-semibold text-white">{profile.full_name}</p><p className="break-all text-sm text-slate-400">{profile.email}</p></div><span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${profile.is_active ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-red-400/20 bg-red-400/10 text-red-300'}`}>{profile.is_active ? 'Active' : 'Inactive'}</span></div><div className="mt-4 grid gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2"><div><p className="text-xs uppercase tracking-[0.12em] text-slate-500">Role</p><p className="mt-1 text-sm font-medium text-slate-200">{roleLabel(profile.role)}</p></div><div><p className="text-xs uppercase tracking-[0.12em] text-slate-500">Account created</p><p className="mt-1 text-sm font-medium text-slate-200">{formatDate(profile.created_at)}</p></div></div></div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.045] p-4"><div className="flex items-center justify-between gap-4"><div><h3 className="text-base font-semibold text-white">Personal information</h3><p className="mt-1 text-xs text-slate-500">Your display name can be updated here.</p></div>{!isEditingProfile && <button className="rounded-lg border border-white/[0.1] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.06]" onClick={() => { setError(''); setProfileMessage(''); setIsEditingProfile(true); }} type="button">Edit profile</button>}</div>{isEditingProfile ? <form className="mt-4 space-y-3" onSubmit={handleProfileSubmit}><div><label className="mb-1.5 block text-sm font-semibold text-slate-200" htmlFor="profile-full-name">Full name <span className="font-normal text-slate-500">(required)</span></label><input autoFocus className="w-full rounded-lg border border-white/[0.1] bg-[#07111f] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" id="profile-full-name" maxLength={100} onChange={(event) => { setFullName(event.target.value); setError(''); }} value={fullName} /></div><div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button className="rounded-lg border border-white/[0.1] px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/[0.05]" onClick={() => { setFullName(profile.full_name); setIsEditingProfile(false); setError(''); }} type="button">Cancel</button><button className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={isSavingProfile} type="submit">{isSavingProfile ? 'Saving…' : 'Save changes'}</button></div></form> : <div className="mt-4"><p className="text-sm text-slate-300">{profile.full_name}</p>{profileMessage && <p className="mt-2 text-sm text-emerald-300" role="status">{profileMessage}</p>}</div>}</div>

          {!isPasswordOpen && <button className="w-full rounded-xl border border-blue-400/30 bg-blue-500/[0.08] px-5 py-4 text-left text-sm font-semibold text-blue-300 transition hover:border-blue-400/50 hover:bg-blue-500/[0.14] focus-visible:ring-2 focus-visible:ring-blue-400" onClick={() => { setPasswordError(''); setPasswordMessage(''); setIsPasswordOpen(true); }} type="button">Change Password</button>}
          {isPasswordOpen && <div className="rounded-xl border border-blue-400/30 bg-blue-500/[0.06] p-5 shadow-sm"><div><h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Change Password</h3><p className="mt-1 text-sm text-slate-500">Update your password securely.</p></div><form className="mt-5 space-y-4" onSubmit={handlePasswordSubmit}><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="current-password">Current Password</label><div className="relative"><input autoComplete="current-password" className="w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 pr-20 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" id="current-password" onChange={(event) => setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))} type={showPassword.current ? 'text' : 'password'} value={passwordForm.currentPassword} /><button aria-label={showPassword.current ? 'Hide current password' : 'Show current password'} className="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-slate-400 hover:text-blue-300" onClick={() => setShowPassword((current) => ({ ...current, current: !current.current }))} type="button">{showPassword.current ? 'Hide' : 'Show'}</button></div></div><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="new-password">New Password</label><div className="relative"><input autoComplete="new-password" className="w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 pr-20 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" id="new-password" onChange={(event) => setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))} placeholder="Create a strong password" type={showPassword.next ? 'text' : 'password'} value={passwordForm.newPassword} /><button aria-label={showPassword.next ? 'Hide new password' : 'Show new password'} className="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-slate-400 hover:text-blue-300" onClick={() => setShowPassword((current) => ({ ...current, next: !current.next }))} type="button">{showPassword.next ? 'Hide' : 'Show'}</button></div></div><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="confirm-new-password">Confirm New Password</label><div className="relative"><input autoComplete="new-password" className="w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 pr-20 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" id="confirm-new-password" onChange={(event) => setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))} type={showPassword.confirm ? 'text' : 'password'} value={passwordForm.confirmPassword} /><button aria-label={showPassword.confirm ? 'Hide confirmed password' : 'Show confirmed password'} className="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-slate-400 hover:text-blue-300" onClick={() => setShowPassword((current) => ({ ...current, confirm: !current.confirm }))} type="button">{showPassword.confirm ? 'Hide' : 'Show'}</button></div></div>{passwordError && <p className="text-sm text-red-300" role="alert">{passwordError}</p>}{passwordMessage && <p className="text-sm text-emerald-300" role="status">{passwordMessage}</p>}<div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button className="rounded-xl border border-white/[0.1] px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/[0.05]" onClick={() => { resetPasswordForm(); setIsPasswordOpen(false); }} type="button">Cancel</button><button className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={isChangingPassword} type="submit">{isChangingPassword ? 'Updating...' : 'Update Password'}</button></div></form></div>}
        </div>}
      </section>
    </div>
  );
}

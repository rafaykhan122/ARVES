import type { UserProfile } from './dashboard-types';

export type SavedAccount = UserProfile;

const STORAGE_KEY = 'arves-authenticated-accounts';

export function readSavedAccounts(): SavedAccount[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((account): account is SavedAccount => Boolean(account) && typeof account === 'object' && typeof (account as SavedAccount).user_id === 'string' && typeof (account as SavedAccount).full_name === 'string' && typeof (account as SavedAccount).email === 'string' && typeof (account as SavedAccount).role === 'string');
  } catch {
    return [];
  }
}

export function saveAuthenticatedAccount(account: SavedAccount) {
  try {
    const accounts = readSavedAccounts().filter((saved) => saved.user_id !== account.user_id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([account, ...accounts].slice(0, 10)));
  } catch {
    // Account metadata is an optional convenience; authentication must still work.
  }
}

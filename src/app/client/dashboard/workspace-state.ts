import type { UserProfile } from '../../dashboard/dashboard-types';

export type SubmissionState = { id: string; status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'REVIEWED' };

export function overviewAction(submission: SubmissionState | null, count: number | null) {
  if (!submission) return ['Start intake', 'intake'];
  if (submission.status === 'DRAFT') return ['Continue intake', 'intake'];
  return count ? ['Answer questions', 'clarifications'] : null;
}

export async function openClarifications(submission: SubmissionState | null, fetchItems: (id: string) => Promise<{ status: string }[]>) {
  if (!submission || !['SUBMITTED', 'UNDER_REVIEW', 'REVIEWED'].includes(submission.status)) return 0;
  try {
    return (await fetchItems(submission.id)).filter(item => item.status === 'OPEN').length;
  } catch (error) {
    // A service outage is not an empty list. Keep access and missing-resource errors visible.
    const status = (error as { status?: number } | null)?.status;
    if (status && status < 500) throw error;
    return null;
  }
}

export function updatedClient(current: UserProfile, detail?: Partial<UserProfile>): UserProfile | null {
  if (!detail || detail.user_id !== current.user_id || detail.role !== 'CLIENT' || current.role !== 'CLIENT'
    || typeof detail.full_name !== 'string' || !detail.full_name.trim() || typeof detail.email !== 'string') return null;
  return { ...current, full_name: detail.full_name, email: detail.email };
}

export function initials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export async function refreshCount(read: () => Promise<{ unread_count: number }>, current: () => boolean,
  publish: (count: number) => void, deny: () => void) {
  try {
    const { unread_count: count } = await read();
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid unread count');
    if (current()) publish(count);
  } catch (error) {
    if (!current()) return;
    const status = (error as { status?: number } | null)?.status;
    if (status === 401 || status === 403) deny();
    else throw error; // polling backs off; keep the last valid count
  }
}

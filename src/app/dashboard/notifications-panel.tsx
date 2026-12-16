'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, dashboardApi } from './api';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

type NotificationItem = { id: string; title: string; message: string; type: string; is_read: boolean; created_at: string; project_id: string | null; related_entity_id: string | null };
type NotificationsPanelProps = { isOpen: boolean; onClose: () => void; onAuthFailure: () => void; onUnreadCountChange: (count: number) => void; pageMode?: boolean };

function isAuthError(error: unknown) { return error instanceof ApiError && (error.status === 401 || error.status === 403); }
function notifyNotificationChange() { window.dispatchEvent(new Event('arves-notifications-changed')); }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date); }
function relativeDate(value: string) { const date = new Date(value); if (Number.isNaN(date.getTime())) return 'Date unavailable'; const days = Math.round((date.getTime() - Date.now()) / 86400000); if (Math.abs(days) < 1) return 'Today'; if (Math.abs(days) === 1) return days < 0 ? 'Yesterday' : 'Tomorrow'; return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(days, 'day'); }

function destination(notification: NotificationItem, clientView: boolean) {
  if (!notification.project_id) return null;
  const type = notification.type.toLowerCase();
  if (clientView) return `/client/dashboard/projects/${notification.project_id}`;
  if (type.includes('clarification') || type.includes('intake')) return `/dashboard/projects/${notification.project_id}?section=client-submissions`;
  return `/dashboard/projects/${notification.project_id}?section=members`;
}

function TypeIcon({ type }: { type: string }) { const kind = type.toLowerCase(); const color = kind.includes('delete') ? 'text-red-300 bg-red-400/10' : kind.includes('update') ? 'text-amber-300 bg-amber-400/10' : kind.includes('clarification') ? 'text-violet-300 bg-violet-400/10' : 'text-blue-300 bg-blue-400/10'; return <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}`}><svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d={kind.includes('delete') ? 'M6 7h12M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5M14 11v5' : kind.includes('update') ? 'M4 17.5V20h2.5L18 8.5 15.5 6 4 17.5ZM14.5 7l2.5 2.5' : 'M7 3.5h7l3.5 3.5v13.5H7zM14 3.5V8h3.5M9.5 12h5M9.5 15.5h5'} /></svg></span>; }

export default function NotificationsPanel({ isOpen, onClose, onAuthFailure, onUnreadCountChange, pageMode = false }: NotificationsPanelProps) {
  const pathname = usePathname();
  const clientView = pathname.startsWith('/client/');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [busyNotificationId, setBusyNotificationId] = useState('');

  useEffect(() => { if (!isOpen) return; let cancelled = false; dashboardApi<NotificationItem[]>('/api/notifications/').then((response) => { if (!cancelled) { setNotifications(response); onUnreadCountChange(response.filter((item) => !item.is_read).length); } }).catch((requestError: unknown) => { if (cancelled) return; if (isAuthError(requestError)) onAuthFailure(); else setError('We could not load your notifications. Please try again.'); }).finally(() => { if (!cancelled) setIsLoading(false); }); return () => { cancelled = true; }; }, [isOpen, onAuthFailure, onUnreadCountChange]);
  async function handleMarkRead(notification: NotificationItem) { if (notification.is_read) return; setBusyNotificationId(notification.id); setActionError(''); try { const updated = await dashboardApi<NotificationItem>(`/api/notifications/${notification.id}/read`, { method: 'PATCH' }); setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item)); onUnreadCountChange(Math.max(0, notifications.filter((item) => !item.is_read).length - 1)); notifyNotificationChange(); } catch (requestError) { if (isAuthError(requestError)) onAuthFailure(); else setActionError('This notification could not be marked as read.'); } finally { setBusyNotificationId(''); } }
  async function handleMarkAllRead() { setIsMarkingAll(true); setActionError(''); try { await dashboardApi('/api/notifications/read-all', { method: 'PATCH' }); setNotifications((current) => current.map((item) => ({ ...item, is_read: true }))); onUnreadCountChange(0); notifyNotificationChange(); } catch (requestError) { if (isAuthError(requestError)) onAuthFailure(); else setActionError('Notifications could not be updated.'); } finally { setIsMarkingAll(false); } }
  async function handleDelete(notification: NotificationItem) { if (!window.confirm(`Delete “${notification.title}”?`)) return; setBusyNotificationId(notification.id); setActionError(''); try { await dashboardApi<void>(`/api/notifications/${notification.id}`, { method: 'DELETE' }); setNotifications((current) => current.filter((item) => item.id !== notification.id)); if (!notification.is_read) onUnreadCountChange(Math.max(0, notifications.filter((item) => !item.is_read).length - 1)); notifyNotificationChange(); } catch (requestError) { if (isAuthError(requestError)) onAuthFailure(); else setActionError('This notification could not be deleted.'); } finally { setBusyNotificationId(''); } }
  async function refreshNotifications() {
    try {
      const response = await dashboardApi<NotificationItem[]>('/api/notifications/');
      setNotifications(response);
      onUnreadCountChange(response.filter((item) => !item.is_read).length);
    } catch (requestError: unknown) {
      if (isAuthError(requestError)) onAuthFailure();
    }
  }
  useCollaborationPolling(() => refreshNotifications(), { enabled: isOpen, dependencyKey: String(isOpen), intervalMs: 10000 });
  if (!isOpen) return null;
  const unreadCount = notifications.filter((notification) => !notification.is_read).length;
  return <div className={pageMode ? 'min-w-0' : 'fixed inset-0 z-50 flex min-w-0 items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm'}><section aria-labelledby="notifications-panel-title" aria-modal={pageMode ? undefined : true} className={pageMode ? 'w-full min-w-0' : 'max-h-[92vh] w-full min-w-0 max-w-2xl overflow-x-hidden overflow-y-auto rounded-xl border border-white/[0.1] bg-[#0b1729] p-5 shadow-2xl sm:p-6'} role={pageMode ? undefined : 'dialog'}><div className="flex items-start justify-between gap-4"><div><h1 className={pageMode ? 'text-3xl font-bold text-slate-900 dark:text-slate-100' : 'text-2xl font-bold text-slate-900 dark:text-slate-100'} id="notifications-panel-title">Notifications</h1>{!pageMode && <p className="mt-1 text-sm text-slate-500">Workspace updates</p>}</div>{!pageMode && <button aria-label="Close notifications" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06]" onClick={onClose} type="button">×</button>}</div>{!isLoading && !error && <div className="mt-5 flex items-center justify-between border-b border-white/[0.08] pb-3"><p className="text-xs text-slate-500">{notifications.length} total · {unreadCount} unread</p><button className="text-xs font-semibold text-blue-300 hover:text-blue-200 disabled:cursor-not-allowed disabled:opacity-50" disabled={!unreadCount || isMarkingAll} onClick={handleMarkAllRead} type="button">{isMarkingAll ? 'Marking...' : 'Mark all as read'}</button></div>}{isLoading && <div className="mt-5 space-y-2 animate-pulse"><div className="h-16 rounded-lg bg-white/[0.06]" /><div className="h-16 rounded-lg bg-white/[0.06]" /></div>}{!isLoading && error && <div className="mt-5 rounded-lg border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-200" role="alert">{error}</div>}{!isLoading && !error && notifications.length === 0 && <div className="mt-5 rounded-lg border border-dashed border-white/[0.12] px-6 py-12 text-center"><h2 className="text-sm font-semibold text-slate-200">You&apos;re all caught up</h2><p className="mt-1 text-xs leading-5 text-slate-500">New workspace activity will appear here.</p></div>}{actionError && <p className="mt-3 text-sm text-red-300" role="alert">{actionError}</p>}{!isLoading && !error && notifications.length > 0 && <div className="mt-3 divide-y divide-white/[0.08]">{notifications.map((notification) => { const href = destination(notification, clientView); return <article className={`flex min-w-0 gap-3 py-4 first:pt-2 ${notification.is_read ? '' : 'bg-blue-500/[0.04]'}`} key={notification.id}><TypeIcon type={notification.type} /><div className="min-w-0 flex-1"><div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between"><h2 className={`break-words text-sm ${notification.is_read ? 'font-medium text-slate-300' : 'font-semibold text-slate-100'}`}>{notification.title}</h2><time className="shrink-0 text-[11px] text-slate-500" dateTime={notification.created_at} title={formatDate(notification.created_at)}>{relativeDate(notification.created_at)}</time></div><p className="mt-1 break-words text-sm leading-5 text-slate-400">{notification.message}</p><div className="mt-2 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/[0.08] px-2 py-1 text-[10px] uppercase tracking-wide text-slate-500">{notification.type.replaceAll('_', ' ')}</span>{!notification.is_read && <span className="text-[11px] font-medium text-blue-300">Unread</span>}{!notification.is_read && <button className="text-xs font-semibold text-blue-300 hover:text-blue-200 disabled:opacity-50" disabled={busyNotificationId === notification.id} onClick={() => handleMarkRead(notification)} type="button">{busyNotificationId === notification.id ? 'Updating...' : 'Mark as read'}</button>}{href && <Link className="text-xs font-semibold text-blue-300 hover:text-blue-200" href={href} onClick={() => void handleMarkRead(notification)}>Open</Link>}<button aria-label={`Delete ${notification.title}`} className="text-xs font-semibold text-slate-500 hover:text-red-300 disabled:opacity-50" disabled={busyNotificationId === notification.id} onClick={() => handleDelete(notification)} type="button">{busyNotificationId === notification.id ? 'Deleting...' : 'Delete'}</button></div></div></article>; })}</div>}</section></div>;
}

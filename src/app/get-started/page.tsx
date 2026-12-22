'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';

type OnboardingRole = 'engineer' | 'client';

function RoleIcon({ role }: { role: OnboardingRole }) {
  if (role === 'engineer') {
    return (
      <svg aria-hidden="true" fill="none" height="26" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24" width="26">
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v7a2.5 2.5 0 0 1-2.5 2.5h-4.1L10 19v-4H6.5A2.5 2.5 0 0 1 4 12.5z" />
        <path d="m8 9 1.6 1.6L8 12.2M11.8 12.2h3.7" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" fill="none" height="26" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24" width="26">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 20a6.5 6.5 0 0 1 13 0M18 5.5h2.5M19.25 4.25v2.5" />
    </svg>
  );
}

export default function GetStartedPage() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<OnboardingRole | null>(null);
  const selectionHeadingRef = useRef<HTMLHeadingElement>(null);
  const isClientSelected = selectedRole === 'client';

  function chooseRole(role: OnboardingRole) {
    setSelectedRole(role);
  }

  function returnToSelection() {
    setSelectedRole(null);
    window.setTimeout(() => selectionHeadingRef.current?.focus(), 0);
  }

  return (
    <main className="arves-auth onboarding-page relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[var(--theme-page)] px-4 py-4 font-['Segoe_UI_Variable',_'Segoe_UI',_Arial,_sans-serif] text-[var(--theme-text)] sm:px-6 sm:py-6 lg:py-8">
      <ThemeToggle className="pointer-events-auto absolute right-5 top-5 z-50 sm:right-8 sm:top-7" />
      <div className="onboarding-ambient pointer-events-none absolute inset-0" />

      <section className="onboarding-container relative grid w-full max-w-[1000px] overflow-hidden rounded-[1.75rem] border bg-[var(--theme-card)] shadow-[0_22px_60px_-42px_rgba(15,23,42,0.55)] lg:grid-cols-[0.43fr_0.57fr]" aria-label="ARVES onboarding">
        <aside className="relative grid min-h-[270px] grid-rows-[auto_1fr] overflow-hidden bg-[linear-gradient(145deg,_#0b1226_0%,_#101d3b_56%,_#0f172a_100%)] p-7 text-white sm:p-10 lg:min-h-[520px] lg:px-12 lg:py-11">
          <div className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.055] [background-image:linear-gradient(rgba(148,163,184,0.45)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.45)_1px,transparent_1px)] [background-size:34px_34px]" />
          <div className="relative z-10 flex items-center gap-3">
              <ArvesMark className="h-11 w-11" />
              <span className="text-sm font-bold tracking-[0.12em] text-slate-100">ARVES</span>
          </div>
          <div className="relative z-10 flex items-center pb-24">
            <div>
            <h2 aria-label="Better requirements. Better software." className="max-w-[21rem] text-[1.75rem] font-bold leading-[1.08] tracking-[-0.035em] text-slate-50 sm:text-[2rem]"><span aria-hidden="true"><span className="onboarding-headline-word onboarding-headline-word-1">Better</span>{' '}<span className="onboarding-headline-word onboarding-headline-word-2">requirements.</span><br className="hidden sm:block" />{' '}<span className="onboarding-headline-word onboarding-headline-word-3">Better</span>{' '}<span className="onboarding-headline-word onboarding-headline-word-4">software.</span></span></h2>
            <p className="mt-2 max-w-[22rem] text-[0.95rem] leading-6 text-slate-300">Capture, clarify, and validate requirements together.</p>
            </div>
          </div>
        </aside>

        <section className="onboarding-panel flex items-start border-slate-200/80 p-7 sm:p-10 lg:border-l lg:px-12 lg:py-10 xl:px-14" aria-labelledby="onboarding-title">
          <div className="mx-auto w-full max-w-[510px]">
            <header className="mb-[46px]">
              <h1 className="text-[2.15rem] font-bold leading-[1.05] tracking-[-0.035em] text-[var(--theme-text)] sm:text-[2.5rem]" id="onboarding-title">{isClientSelected ? 'Client Access' : 'Choose your role'}</h1>
            </header>

            {isClientSelected ? (
              <div aria-live="polite" className="onboarding-client-message rounded-2xl border p-5 sm:p-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--theme-accent-soft)] text-[var(--theme-accent)]"><RoleIcon role="client" /></div>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--theme-text)]">An invitation is required</h2>
                <p className="mt-2 text-sm leading-6 text-[var(--theme-text-secondary)]">Ask your Requirements Engineer for an invitation to join a project.</p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <Link className="onboarding-primary-action inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-5 py-3 text-sm font-bold" href="/login">Sign in</Link>
                  <button className="onboarding-secondary-action min-h-11 flex-1 rounded-xl px-5 py-3 text-sm font-bold" onClick={returnToSelection} type="button">Back</button>
                </div>
              </div>
            ) : (
              <>
                <h2 className="sr-only" ref={selectionHeadingRef} tabIndex={-1}>Choose your ARVES role</h2>
                <div aria-label="Choose your ARVES role" className="space-y-3" role="radiogroup">
                  <button aria-checked={selectedRole === 'engineer'} className={`onboarding-role-card group flex w-full cursor-pointer items-start gap-4 rounded-2xl border p-4 text-left sm:p-5 ${selectedRole === 'engineer' ? 'onboarding-role-card-selected' : ''}`} onClick={() => chooseRole('engineer')} role="radio" type="button">
                    <span className="onboarding-role-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"><RoleIcon role="engineer" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-base font-bold text-[var(--theme-text)]">Requirements Engineer</span><span className="mt-1.5 block text-sm leading-5 text-[var(--theme-muted)]">Manage projects and requirements</span></span>
                    <span aria-hidden="true" className="onboarding-radio mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"><span className="h-2.5 w-2.5 rounded-full bg-[var(--theme-accent)] opacity-0 transition-opacity group-aria-[checked=true]:opacity-100" /></span>
                  </button>
                  <button aria-checked={isClientSelected} className={`onboarding-role-card group flex w-full cursor-pointer items-start gap-4 rounded-2xl border p-4 text-left sm:p-5 ${isClientSelected ? 'onboarding-role-card-selected' : ''}`} onClick={() => chooseRole('client')} role="radio" type="button">
                    <span className="onboarding-role-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"><RoleIcon role="client" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-base font-bold text-[var(--theme-text)]">Client</span><span className="mt-1.5 block text-sm leading-5 text-[var(--theme-muted)]">Share requirements and answer questions</span></span>
                    <span aria-hidden="true" className="onboarding-radio mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"><span className="h-2.5 w-2.5 rounded-full bg-[var(--theme-accent)] opacity-0 transition-opacity group-aria-[checked=true]:opacity-100" /></span>
                  </button>
                </div>
                <div className="mt-6 flex flex-col gap-3">
                  <button aria-disabled={selectedRole !== 'engineer'} className="onboarding-primary-action min-h-11 w-full rounded-xl px-5 py-3 text-sm font-bold" disabled={selectedRole !== 'engineer'} onClick={() => router.push('/signup')} type="button">Create Engineer Account</button>
                  <p className="onboarding-back-link text-center text-sm font-semibold">Already have an account? <Link className="onboarding-signin-link font-bold" href="/login">Sign in</Link></p>
                </div>
              </>
            )}
          </div>
        </section>
      </section>

      <style>{`
        .onboarding-ambient { background: radial-gradient(circle at 12% 10%, rgba(37,99,235,.14), transparent 30%), radial-gradient(circle at 86% 92%, rgba(14,116,144,.1), transparent 32%); }
        .onboarding-container { border-color: var(--theme-border); }
        .onboarding-panel { background: color-mix(in srgb, var(--theme-card) 94%, transparent); }
        .onboarding-role-card { border-color: color-mix(in srgb, var(--theme-text-secondary) 42%, var(--theme-border)); background: var(--theme-card-secondary); transition: border-color .16s ease, background-color .16s ease, box-shadow .16s ease, transform .16s ease; }
        .onboarding-role-card:hover { border-color: color-mix(in srgb, var(--theme-accent) 58%, var(--theme-border)); background: var(--theme-accent-soft); transform: translateY(-1px); }
        .onboarding-role-card-selected:hover { border-color: var(--theme-accent); background: var(--theme-accent-soft); }
        .onboarding-role-card:focus-visible, .onboarding-primary-action:focus-visible, .onboarding-secondary-action:focus-visible, .onboarding-back-link:focus-visible { outline: 2px solid var(--theme-accent); outline-offset: 3px; }
        .onboarding-role-card-selected { border-color: var(--theme-accent); background: var(--theme-accent-soft); box-shadow: inset 3px 0 0 var(--theme-accent), var(--theme-shadow); }
        .onboarding-role-icon { background: var(--theme-accent-soft); color: var(--theme-accent); }
        .onboarding-role-card > span:nth-child(2) > span:last-child { color: var(--theme-text-secondary); }
        .onboarding-radio { border-color: color-mix(in srgb, var(--theme-text-secondary) 68%, var(--theme-border)); background: color-mix(in srgb, var(--theme-card) 82%, transparent); }
        .onboarding-role-card-selected .onboarding-radio { border-color: var(--theme-accent); }
        .onboarding-role-card-selected .onboarding-radio > span { opacity: 1; }
        .onboarding-primary-action { background: var(--theme-accent); color: #fff; box-shadow: 0 10px 20px -16px var(--theme-accent); transition: background-color .16s ease, opacity .16s ease, box-shadow .16s ease; }
        .onboarding-primary-action:hover:not(:disabled) { background: var(--theme-accent-hover); box-shadow: 0 12px 24px -16px var(--theme-accent); }
        .onboarding-primary-action:disabled { cursor: not-allowed; border: 1px solid var(--theme-border); background: var(--theme-card-secondary); box-shadow: none; color: var(--theme-muted); opacity: 1; }
        .onboarding-secondary-action { border: 1px solid var(--theme-border); background: var(--theme-card-secondary); color: var(--theme-text-secondary); transition: border-color .16s ease, background-color .16s ease; }
        .onboarding-secondary-action:hover { border-color: var(--theme-accent); background: var(--theme-accent-soft); }
        .onboarding-client-message { border-color: color-mix(in srgb, var(--theme-accent) 35%, var(--theme-border)); background: var(--theme-card-secondary); }
        .onboarding-back-link { color: var(--theme-text-secondary); }
        .onboarding-signin-link { color: var(--theme-accent); text-decoration: underline; text-underline-offset: 4px; transition: color .16s ease; }
        .onboarding-signin-link:hover { color: var(--theme-accent-hover); }
        .onboarding-headline-word { display: inline-block; opacity: 0; transform: translateY(8px); animation: onboarding-word-enter 620ms cubic-bezier(.22,1,.36,1) forwards; }
        .onboarding-headline-word-1 { animation-delay: 0ms; }
        .onboarding-headline-word-2 { animation-delay: 180ms; }
        .onboarding-headline-word-3 { animation-delay: 360ms; }
        .onboarding-headline-word-4 { animation-delay: 540ms; }
        @keyframes onboarding-word-enter { to { opacity: 1; transform: translateY(0); } }
        @media (max-width: 1023px) { .onboarding-container { display: flex; flex-direction: column-reverse; } .onboarding-container aside { min-height: 0; padding: 2rem; } .onboarding-container aside h2 { font-size: 2rem; } }
        @media (max-width: 767px) { .onboarding-container aside { padding: 1.5rem; } .onboarding-container aside h2 { font-size: 1.85rem; } .onboarding-panel { padding: 1.5rem; } }
        @media (max-width: 420px) { .onboarding-panel { padding: 1rem; } .onboarding-panel header { margin-bottom: 1.25rem; } .onboarding-panel .space-y-3 { row-gap: .5rem; } .onboarding-panel .mt-7 { margin-top: 1rem; } .onboarding-role-card { gap: .75rem; padding: .75rem; } .onboarding-role-icon { width: 2.5rem; height: 2.5rem; } .onboarding-role-icon svg { width: 1.25rem; height: 1.25rem; } .onboarding-radio { width: 1.125rem; height: 1.125rem; } .onboarding-primary-action, .onboarding-secondary-action { white-space: nowrap; } }
        @media (max-width: 359px) { .onboarding-role-card { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; column-gap: .75rem; row-gap: .625rem; } .onboarding-role-card > span:nth-child(2) { grid-column: 1 / -1; grid-row: 2; } .onboarding-role-card > span:nth-child(3) { grid-column: 3; grid-row: 1; margin-top: .25rem; } }
        @media (prefers-reduced-motion: reduce) { .arves-auth button.onboarding-role-card, .arves-auth button.onboarding-primary-action, .arves-auth button.onboarding-secondary-action, .arves-auth .onboarding-back-link { transition: none !important; } .arves-auth button.onboarding-role-card:hover { transform: none !important; } .onboarding-headline-word { animation: none; opacity: 1; transform: none; } }
      `}</style>
    </main>
  );
}

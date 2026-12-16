'use client';
import { apiBase } from '@/lib/api-base';

import Link from 'next/link';
import { SessionEntry, returningToInvitation, workspaceFor } from '@/components/role-routing';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import ThemeToggle from '@/components/theme-toggle';
import ArvesMark from '@/components/arves-mark';
import { saveAuthenticatedAccount } from '../dashboard/account-store';
import { tabSessionHeaders } from '@/lib/tab-session';
import { setSessionAccessToken } from '../dashboard/api';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() { return <SessionEntry mode="login"><LoginPageForm /></SessionEntry>; }

function LoginPageForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({ email: '', password: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [submitMessageType, setSubmitMessageType] = useState<'error' | 'success' | ''>('');
  const [verificationRecovery, setVerificationRecovery] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitMessage('');
    setSubmitMessageType('');
    setVerificationRecovery(false);

    const nextErrors = {
      email: !email.trim()
        ? 'Email address is required.'
        : !emailPattern.test(email)
          ? 'Please enter a valid email address.'
          : '',
      password: !password ? 'Password is required.' : '',
    };
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) return;

    setIsSubmitting(true);

    try {
      const response = await fetch(`${apiBase()}/api/auth/login`, {
        method: 'POST',
        headers: tabSessionHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: email.trim(),
          password,
          remember_me: rememberMe,
        }),
        credentials: 'include',
      });

      if (response.status === 200) {
        const responseBody = await response.json().catch(() => null);

        if (typeof responseBody?.access_token !== 'string' || !responseBody.access_token) {
          setSubmitMessage('Login succeeded, but no access token was returned. Please try again.');
          setSubmitMessageType('error');
          return;
        }

        setSessionAccessToken(responseBody.access_token);
        if (typeof responseBody.user_id === 'string' && typeof responseBody.full_name === 'string' && typeof responseBody.email === 'string' && typeof responseBody.role === 'string') {
          saveAuthenticatedAccount({ user_id: responseBody.user_id, full_name: responseBody.full_name, email: responseBody.email, role: responseBody.role });
        }
        const returnToInvitation = returningToInvitation();
        router.replace(returnToInvitation ? '/invite/accept' : workspaceFor(responseBody.role));
        return;
      }

      const errorBody = await response.json().catch(() => null) as { detail?: unknown } | null;
      if (response.status === 401) {
        setSubmitMessage('Invalid email or password.');
      } else if (response.status === 403) {
        const requiresVerification = typeof errorBody?.detail === 'string' && errorBody.detail.includes('verify');
        if (requiresVerification) {
          sessionStorage.setItem('arves_pending_verification_email', email.trim());
          sessionStorage.setItem('arves_verification_delivery', 'failed');
          setVerificationRecovery(true);
        }
        setSubmitMessage(requiresVerification ? errorBody?.detail as string : 'Your account is inactive.');
      } else {
        setSubmitMessage('We could not sign you in right now. Please try again.');
      }
      setSubmitMessageType('error');
    } catch {
      setSubmitMessage('Unable to reach the login service. Check your connection and try again.');
      setSubmitMessageType('error');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleEmailChange(value: string) {
    setEmail(value);
    if (errors.email) setErrors((current) => ({ ...current, email: '' }));
  }

  function handlePasswordChange(value: string) {
    setPassword(value);
    if (errors.password) setErrors((current) => ({ ...current, password: '' }));
  }

  return (
    <main className="arves-auth login-page-shell relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[var(--theme-page)] px-4 py-4 font-['Segoe_UI_Variable',_'Segoe_UI',_Arial,_sans-serif] text-slate-900 sm:px-6 sm:py-6 lg:py-8">
      <ThemeToggle className="pointer-events-auto absolute right-4 top-4 z-50 sm:right-6 sm:top-6" />
      <div className="login-ambient pointer-events-none absolute inset-0" />
      <div className="login-ambient-orb login-ambient-orb-left pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full blur-3xl" />
      <div className="login-ambient-orb login-ambient-orb-right pointer-events-none absolute -right-24 bottom-1/4 h-96 w-96 rounded-full blur-3xl" />

      <section className="login-auth-container relative grid w-full max-w-[1000px] overflow-hidden rounded-[1.75rem] border border-white/15 bg-white lg:grid-cols-[0.46fr_0.54fr]">
        <aside className="relative flex min-h-[330px] flex-col justify-between overflow-hidden bg-[linear-gradient(145deg,_#0b1226_0%,_#101d3b_56%,_#0f172a_100%)] p-8 text-white sm:p-10 lg:min-h-[540px] lg:p-12 xl:p-14">
          <div className="pointer-events-none absolute -right-24 top-12 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.055] [background-image:linear-gradient(rgba(148,163,184,0.45)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.45)_1px,transparent_1px)] [background-size:34px_34px]" />
          <div className="pointer-events-none absolute bottom-24 left-0 h-32 w-px bg-gradient-to-b from-transparent via-blue-400/70 to-transparent" />

          <div className="relative z-10">
            <div className="mb-9 flex items-center gap-3 login-reveal">
              <ArvesMark className="h-11 w-11" />
              <span className="text-sm font-bold tracking-[0.12em] text-slate-100">ARVES PLATFORM</span>
            </div>

            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-blue-300 login-reveal login-reveal-delay-1">Build with confidence</p>
            <h2 className="max-w-md text-[2.35rem] font-bold leading-[1.1] tracking-[-0.035em] text-slate-50 sm:text-[2.65rem]">
              <span className="lg:block lg:whitespace-nowrap"><span className="arves-word-reveal" style={{ animationDelay: '150ms' }}>Turn</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '480ms' }}>ideas</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '810ms' }}>into</span></span>{' '}
              <span className="lg:block lg:whitespace-nowrap"><span className="arves-word-reveal" style={{ animationDelay: '1140ms' }}>validated</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '1470ms' }}>software.</span></span>
            </h2>
            <p className="login-promo-description mt-6 max-w-md text-[0.95rem] leading-7 text-slate-300 login-reveal login-reveal-delay-2">A focused workspace for generating, reviewing, and validating software with the help of AI.</p>
          </div>

          <p className="login-promo-footer relative z-10 mt-12 text-sm text-slate-300 login-reveal login-reveal-delay-1">Secure workspace access for your project team.</p>
        </aside>

        <section className="border-slate-200/80 bg-white/95 p-8 sm:p-10 lg:border-l lg:px-12 lg:py-10 xl:px-14 xl:py-12">
          <div className="mx-auto w-full max-w-[480px]">
            <header className="mb-7">
              <p className="welcome-words mb-3 text-left text-xs font-bold leading-5 uppercase tracking-[0.16em] text-blue-700" aria-label="Welcome back">
                <span className="welcome-word welcome-word-first">Welcome</span>
                <span className="welcome-word welcome-word-second">Back</span>
              </p>
              <h1 className="text-[2.2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 login-reveal login-reveal-delay-2 sm:text-[2.5rem]">Sign in to your workspace</h1>
              <p className="mt-4 max-w-md text-[0.95rem] leading-6 text-slate-700 login-reveal login-reveal-delay-3">Access the AI-Assisted Software Generation and Validation System.</p>
            </header>

            <form className="space-y-5" noValidate onSubmit={handleSubmit}>
              <div className="login-reveal login-reveal-delay-4">
                <label className="mb-2.5 block text-sm font-semibold text-slate-800" htmlFor="email">Email Address</label>
                <input
                  aria-describedby={errors.email ? 'email-error' : undefined}
                  aria-invalid={Boolean(errors.email)}
                  autoComplete="email"
                  className={`w-full rounded-xl border bg-slate-50/80 px-4 py-3.5 text-sm text-slate-950 outline-none transition duration-200 placeholder:text-slate-600 hover:border-slate-300 focus:ring-2 focus:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.9)] ${errors.email ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200 focus:border-blue-600 focus:ring-blue-200'}`}
                  id="email"
                  name="email"
                  onChange={(event) => handleEmailChange(event.target.value)}
                  placeholder="you@example.com"
                  type="email"
                  value={email}
                />
                {errors.email && <p className="mt-2 text-sm text-red-600" id="email-error" role="alert">{errors.email}</p>}
              </div>

              <div className="login-reveal login-reveal-delay-5">
                <div className="mb-2.5 flex items-center justify-between gap-4">
                  <label className="block text-sm font-semibold text-slate-800" htmlFor="password">Password</label>
                  <Link className="link-underline text-sm font-medium text-blue-700 transition-colors hover:text-blue-900" href="/forgot-password">Forgot Password?</Link>
                </div>
                <div className="relative">
                  <input
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    aria-invalid={Boolean(errors.password)}
                    autoComplete="current-password"
                    className={`w-full rounded-xl border bg-slate-50/80 px-4 py-3.5 pr-20 text-sm text-slate-950 outline-none transition duration-200 placeholder:text-slate-600 hover:border-slate-300 focus:ring-2 focus:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.9)] ${errors.password ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200 focus:border-blue-600 focus:ring-blue-200'}`}
                    id="password"
                    name="password"
                    onChange={(event) => handlePasswordChange(event.target.value)}
                    placeholder="Enter your password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                  />
                  <button aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 z-10 rounded-lg px-4 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200" onClick={() => setShowPassword((current) => !current)} type="button">
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {errors.password && <p className="mt-2 text-sm text-red-600" id="password-error" role="alert">{errors.password}</p>}
              </div>

              <label className="relative z-10 flex cursor-pointer items-center gap-2.5 text-sm leading-5 text-slate-600 login-reveal login-reveal-delay-6" htmlFor="remember-me">
                <input checked={rememberMe} className="h-4 w-4 rounded-md border border-slate-300 bg-white accent-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 focus-visible:ring-offset-1" id="remember-me" name="remember-me" onChange={(event) => setRememberMe(event.target.checked)} type="checkbox" />
                Remember me
              </label>

              {submitMessage && <div className={`login-error flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${submitMessageType === 'success' ? 'login-success' : ''}`} role="alert" aria-live="polite"><svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></svg><span>{submitMessage}{verificationRecovery && <Link className="mt-2 block font-bold underline" href="/check-email">Resend verification email</Link>}</span></div>}
              <button aria-disabled={isSubmitting} className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-bold text-white shadow-[0_8px_18px_-14px_rgba(30,64,175,0.65)] transition-colors hover:bg-blue-800 active:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:ring-offset-2 login-reveal login-reveal-delay-7 disabled:cursor-not-allowed disabled:opacity-70" disabled={isSubmitting} type="submit">{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              Don&apos;t have an account?{' '}
              <Link className="link-underline font-semibold text-blue-700 transition-colors hover:text-blue-900" href="/get-started">Get started</Link>
            </p>
          </div>
        </section>
      </section>

      <style>{`
        @keyframes welcomeWordReveal {
          0% {
            opacity: 0;
            transform: translateY(14px) scale(0.96);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        .welcome-words {
          display: flex;
          justify-content: flex-start;
          gap: 0.35em;
        }

        .welcome-word {
          display: inline-block;
          opacity: 0;
          transform: translateY(14px) scale(0.96);
          animation-name: welcomeWordReveal;
          animation-duration: 650ms;
          animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
          animation-iteration-count: 1;
          animation-fill-mode: both;
          will-change: opacity, transform;
        }

        .welcome-word-first { animation-delay: 100ms; }
        .welcome-word-second { animation-delay: 320ms; }

        @keyframes loginRevealUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .login-reveal {
          animation: loginRevealUp 480ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .login-reveal-delay-1 { animation-delay: 90ms; }
        .login-reveal-delay-2 { animation-delay: 150ms; }
        .login-reveal-delay-3 { animation-delay: 230ms; }
        .login-reveal-delay-4 { animation-delay: 310ms; }
        .login-reveal-delay-5 { animation-delay: 390ms; }
        .login-reveal-delay-6 { animation-delay: 470ms; }
        .login-reveal-delay-7 { animation-delay: 550ms; }

        .link-underline {
          position: relative;
          text-decoration: none;
        }

        .link-underline::after {
          position: absolute;
          right: 0;
          bottom: -3px;
          left: 0;
          height: 1px;
          border-radius: 999px;
          background: currentColor;
          content: '';
          transform: scaleX(0);
          transform-origin: right;
          transition: transform 220ms ease;
        }

        .link-underline:hover::after,
        .link-underline:focus-visible::after {
          transform: scaleX(1);
          transform-origin: left;
        }

        .login-ambient {
          background: radial-gradient(circle at 12% 10%, rgba(37,99,235,0.18), transparent 30%), radial-gradient(circle at 86% 92%, rgba(14,116,144,0.12), transparent 32%), linear-gradient(135deg, #020617 0%, #0b1120 54%, #111827 100%);
        }

        .login-ambient-orb-left { background: rgba(37,99,235,0.07); }
        .login-ambient-orb-right { background: rgba(14,116,144,0.07); }
        .login-page-shell { scrollbar-gutter: stable; }
        .login-auth-container { border-color: var(--theme-border); box-shadow: 0 18px 48px -34px rgba(15,23,42,0.32); }
        html[data-theme='dark'] .login-auth-container { box-shadow: 0 20px 48px -36px rgba(2,6,23,0.72); }
        html[data-theme='dark'] .login-page-shell input:not([type='checkbox']) { border-color: rgba(148,163,184,0.32) !important; }
        html[data-theme='dark'] .login-page-shell input:not([type='checkbox'])::placeholder { color: #94a3b8 !important; }
        .login-page-shell #remember-me { min-height: 1rem; width: 1rem; appearance: none; display: grid; place-content: center; border: 1px solid var(--theme-input-border) !important; border-radius: 0.3rem; background: var(--theme-input) !important; }
        .login-page-shell #remember-me:checked { border-color: var(--theme-accent) !important; background: var(--theme-accent) !important; }
        .login-page-shell #remember-me:checked::before { width: 0.28rem; height: 0.52rem; border-right: 2px solid #fff; border-bottom: 2px solid #fff; content: ''; transform: rotate(45deg) translate(-0.02rem, -0.03rem); }
        .login-page-shell #remember-me:focus-visible { outline: 2px solid var(--theme-accent); outline-offset: 2px; }
        .login-error { border-color: color-mix(in srgb, var(--theme-error) 35%, var(--theme-border)); background: color-mix(in srgb, var(--theme-error) 8%, var(--theme-card)); color: var(--theme-error); }
        .login-success { border-color: color-mix(in srgb, var(--theme-accent) 35%, var(--theme-border)); background: color-mix(in srgb, var(--theme-accent) 8%, var(--theme-card)); color: var(--theme-accent); }
        html[data-theme='light'] .login-ambient { background: radial-gradient(circle at 12% 10%, rgba(37,99,235,0.06), transparent 30%), radial-gradient(circle at 86% 92%, rgba(14,116,144,0.05), transparent 32%); }
        html[data-theme='light'] .login-ambient-orb-left { background: rgba(37,99,235,0.025); }
        html[data-theme='light'] .login-ambient-orb-right { background: rgba(14,116,144,0.025); }

        @media (prefers-reduced-motion: reduce) {
          .welcome-word,
          .login-reveal {
            animation: none;
            opacity: 1;
            transform: none;
          }
        }

        @media (max-height: 760px) and (min-width: 768px) {
          .login-page-shell > section > aside { min-height: 0; padding-top: 2rem; padding-bottom: 2rem; }
          .login-page-shell > section > section { padding-top: 2rem; padding-bottom: 2rem; }
        }

        @media (max-width: 767px) {
          .login-auth-container { display: flex; flex-direction: column-reverse; }
          .login-auth-container > aside { min-height: 0 !important; padding: 1.5rem !important; }
          .login-auth-container > aside h2 { font-size: 1.85rem; }
          .login-auth-container .login-promo-description { margin-top: 1rem; line-height: 1.5rem; }
          .login-auth-container .login-promo-footer { margin-top: 1.5rem; }
        }
      `}</style>
    </main>
  );
}

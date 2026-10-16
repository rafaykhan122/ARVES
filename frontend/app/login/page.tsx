'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({ email: '', password: '' });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({
      email: !email.trim()
        ? 'Email address is required.'
        : !emailPattern.test(email)
          ? 'Please enter a valid email address.'
          : '',
      password: !password ? 'Password is required.' : '',
    });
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
    <main className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[#020617] px-4 py-6 font-['Segoe_UI_Variable',_'Segoe_UI',_Arial,_sans-serif] text-slate-900 sm:px-6 lg:py-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_10%,_rgba(37,99,235,0.24),_transparent_30%),radial-gradient(circle_at_86%_92%,_rgba(14,116,144,0.18),_transparent_32%),linear-gradient(135deg,_#020617_0%,_#0b1120_54%,_#111827_100%)]" />
      <div className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-blue-600/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />

      <section className="relative grid w-full max-w-[1000px] overflow-hidden rounded-[1.75rem] border border-white/15 bg-white shadow-[0_28px_90px_-26px_rgba(2,6,23,0.92)] lg:grid-cols-[0.46fr_0.54fr]">
        <aside className="relative flex min-h-[330px] flex-col justify-between overflow-hidden bg-[linear-gradient(145deg,_#0b1226_0%,_#101d3b_56%,_#0f172a_100%)] p-8 text-white sm:p-10 lg:min-h-[540px] lg:p-12 xl:p-14">
          <div className="pointer-events-none absolute -right-24 top-12 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.055] [background-image:linear-gradient(rgba(148,163,184,0.45)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.45)_1px,transparent_1px)] [background-size:34px_34px]" />
          <div className="pointer-events-none absolute bottom-24 left-0 h-32 w-px bg-gradient-to-b from-transparent via-blue-400/70 to-transparent" />

          <div className="relative z-10">
            <div className="mb-12 flex items-center gap-3 login-reveal">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]">AI</div>
              <span className="text-sm font-bold tracking-[0.12em] text-slate-100">ARVES PLATFORM</span>
            </div>

            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-blue-300 login-reveal login-reveal-delay-1">Build with confidence</p>
            <h2 className="max-w-md text-[2.35rem] font-bold leading-[1.1] tracking-[-0.035em] text-slate-50 sm:text-[2.65rem]">
              <span className="lg:block lg:whitespace-nowrap"><span className="arves-word-reveal" style={{ animationDelay: '150ms' }}>Turn</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '480ms' }}>ideas</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '810ms' }}>into</span></span>{' '}
              <span className="lg:block lg:whitespace-nowrap"><span className="arves-word-reveal" style={{ animationDelay: '1140ms' }}>validated</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '1470ms' }}>software.</span></span>
            </h2>
            <p className="mt-7 max-w-md text-[0.95rem] leading-7 text-slate-300 login-reveal login-reveal-delay-2">A focused workspace for generating, reviewing, and validating software with the help of AI.</p>
          </div>

          <p className="relative z-10 mt-12 text-sm text-slate-300 login-reveal login-reveal-delay-1">Secure workspace access for your project team.</p>
        </aside>

        <section className="border-slate-200/80 bg-white/95 p-8 sm:p-10 lg:border-l lg:px-12 lg:py-10 xl:px-14 xl:py-12">
          <div className="mx-auto w-full max-w-[480px]">
            <header className="mb-9">
              <p className="welcome-words mb-5 text-center text-base font-bold leading-5 uppercase tracking-[0.12em] text-blue-700" aria-label="Welcome back">
                <span className="welcome-word welcome-word-first">Welcome</span>
                <span className="welcome-word welcome-word-second">Back</span>
              </p>
              <h1 className="text-[2.2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 login-reveal login-reveal-delay-2 sm:text-[2.5rem]">Sign in to your workspace</h1>
              <p className="mt-5 max-w-md text-[0.95rem] leading-6 text-slate-700 login-reveal login-reveal-delay-3">Access the AI-Assisted Software Generation and Validation System.</p>
            </header>

            <form className="space-y-6" noValidate onSubmit={handleSubmit}>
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
                  placeholder="you@gmail.com"
                  type="email"
                  value={email}
                />
                {errors.email && <p className="mt-2 text-sm text-red-600" id="email-error" role="alert">{errors.email}</p>}
              </div>

              <div className="login-reveal login-reveal-delay-5">
                <div className="mb-2.5 flex items-center justify-between gap-4">
                  <label className="block text-sm font-semibold text-slate-800" htmlFor="password">Password</label>
                  <a className="link-underline text-sm font-medium text-blue-700 transition-colors hover:text-blue-900" href="#forgot-password" onClick={(event) => event.preventDefault()}>Forgot Password?</a>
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
                  <button aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 rounded-lg px-4 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200" onClick={() => setShowPassword((current) => !current)} type="button">
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {errors.password && <p className="mt-2 text-sm text-red-600" id="password-error" role="alert">{errors.password}</p>}
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm leading-5 text-slate-600 login-reveal login-reveal-delay-6" htmlFor="remember-me">
                <input checked={rememberMe} className="h-4 w-4 rounded-md border border-slate-300 bg-white accent-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 focus-visible:ring-offset-1" id="remember-me" name="remember-me" onChange={(event) => setRememberMe(event.target.checked)} type="checkbox" />
                Remember Me
              </label>

              <button className="w-full rounded-xl bg-gradient-to-r from-blue-800 to-blue-700 px-4 py-3.5 text-sm font-bold text-white shadow-[0_12px_26px_-16px_rgba(30,64,175,0.8)] transition duration-200 hover:scale-[1.01] hover:from-blue-900 hover:to-blue-800 hover:shadow-[0_16px_30px_-16px_rgba(30,64,175,0.85)] active:scale-[0.99] active:shadow-[0_8px_16px_-12px_rgba(30,64,175,0.75)] focus:outline-none focus:ring-2 focus:ring-blue-200 focus:ring-offset-2 login-reveal login-reveal-delay-7" type="submit">Login</button>
            </form>

            <p className="mt-8 text-center text-sm text-slate-500">
              Don&apos;t have an account?{' '}
              <Link className="link-underline font-semibold text-blue-700 transition-colors hover:text-blue-900" href="/signup">Sign Up</Link>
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
          justify-content: center;
          gap: 0.45em;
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

        @media (prefers-reduced-motion: reduce) {
          .welcome-word,
          .login-reveal {
            animation: none;
            opacity: 1;
            transform: none;
          }
        }
      `}</style>
    </main>
  );
}

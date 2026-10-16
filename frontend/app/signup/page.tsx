'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const namePattern = /^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/;

type FormValues = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

type FormErrors = Record<keyof FormValues, string>;

const initialValues: FormValues = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
};

const initialErrors: FormErrors = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
};

function validateValues(values: FormValues): FormErrors {
  const trimmedName = values.fullName.trim();
  const passwordIsValid =
    values.password.length >= 8 &&
    /[A-Z]/.test(values.password) &&
    /[a-z]/.test(values.password) &&
    /\d/.test(values.password) &&
    /[^A-Za-z0-9]/.test(values.password);

  return {
    fullName: !trimmedName
      ? 'Full name is required.'
      : trimmedName.length < 2
        ? 'Please enter at least 2 characters.'
        : !namePattern.test(trimmedName)
          ? 'Use letters and spaces only for your name.'
          : '',
    email: !values.email.trim()
      ? 'Email address is required.'
      : !emailPattern.test(values.email)
        ? 'Please enter a valid email address.'
        : '',
    password: !values.password
      ? 'Password is required.'
      : !passwordIsValid
        ? 'Use 8+ characters with uppercase, lowercase, number, and special character.'
        : '',
    confirmPassword: !values.confirmPassword
      ? 'Please confirm your password.'
      : values.confirmPassword !== values.password
        ? 'Passwords do not match.'
        : '',
  };
}

export default function SignupPage() {
  const router = useRouter();
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FormErrors>(initialErrors);
  const [touched, setTouched] = useState<Record<keyof FormValues, boolean>>({
    fullName: false,
    email: false,
    password: false,
    confirmPassword: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  function updateField<Field extends keyof FormValues>(field: Field, value: string) {
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);
    if (touched[field]) setErrors(validateValues(nextValues));
  }

  function handleBlur(field: keyof FormValues) {
    setTouched((current) => ({ ...current, [field]: true }));
    setErrors(validateValues(values));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validateValues(values);
    setTouched({ fullName: true, email: true, password: true, confirmPassword: true });
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) return;

    // Temporary frontend-only behavior until backend account creation succeeds.
    router.push('/login');
  }

  const passwordChecks = {
    minLength: values.password.length >= 8,
    uppercase: /[A-Z]/.test(values.password),
    lowercase: /[a-z]/.test(values.password),
    number: /\d/.test(values.password),
    special: /[^A-Za-z0-9]/.test(values.password),
  };
  const passwordScore = Object.values(passwordChecks).filter(Boolean).length;
  const strengthLabel = passwordScore >= 5 ? 'Strong' : passwordScore >= 3 ? 'Medium' : passwordScore > 0 ? 'Weak' : '';
  const strengthWidth = `${(passwordScore / 5) * 100}%`;

  return (
    <main className="relative flex min-h-screen items-start justify-center overflow-x-hidden bg-[#020617] px-4 py-6 font-['Segoe_UI_Variable',_'Segoe_UI',_Arial,_sans-serif] text-slate-900 sm:px-6 lg:py-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_10%,_rgba(37,99,235,0.24),_transparent_30%),radial-gradient(circle_at_86%_92%,_rgba(14,116,144,0.18),_transparent_32%),linear-gradient(135deg,_#020617_0%,_#0b1120_54%,_#111827_100%)]" />
      <div className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-blue-600/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />

      <section className="relative grid w-full max-w-[1060px] overflow-hidden rounded-[2rem] border border-white/15 bg-white shadow-[0_28px_90px_-26px_rgba(2,6,23,0.92)] lg:grid-cols-[0.45fr_0.55fr]">
        <aside className="relative flex min-h-[300px] flex-col justify-between overflow-hidden bg-[linear-gradient(145deg,_#0b1226_0%,_#101d3b_56%,_#0f172a_100%)] p-8 text-white sm:p-10 lg:min-h-[680px] lg:p-12 xl:p-14">
          <div className="pointer-events-none absolute -right-24 top-12 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.055] [background-image:linear-gradient(rgba(148,163,184,0.45)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.45)_1px,transparent_1px)] [background-size:34px_34px]" />
          <div className="pointer-events-none absolute bottom-24 left-0 h-32 w-px bg-gradient-to-b from-transparent via-blue-400/70 to-transparent" />

          <div className="relative z-10">
            <div className="mb-12 flex items-center gap-3 signup-reveal">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]">AI</div>
              <span className="text-sm font-bold tracking-[0.12em] text-slate-100">ARVES PLATFORM</span>
            </div>
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-blue-300 signup-reveal signup-reveal-delay-2">Build with confidence</p>
            <h2 className="max-w-md text-[2.35rem] font-bold leading-[1.1] tracking-[-0.035em] text-slate-50 sm:text-[2.65rem]">
              <span className="lg:block lg:whitespace-nowrap"><span className="arves-word-reveal" style={{ animationDelay: '150ms' }}>Turn</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '480ms' }}>ideas</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '810ms' }}>into</span></span>{' '}
              <span className="lg:block lg:whitespace-nowrap"><span className="arves-word-reveal" style={{ animationDelay: '1140ms' }}>validated</span>{' '}<span className="arves-word-reveal" style={{ animationDelay: '1470ms' }}>software.</span></span>
            </h2>
            <p className="mt-7 max-w-md text-[0.95rem] leading-7 text-slate-300 signup-reveal signup-reveal-delay-3">A focused workspace for generating, reviewing, and validating software with the help of AI.</p>
          </div>
          <p className="relative z-10 mt-12 text-sm text-slate-300 signup-reveal signup-reveal-delay-1">Secure workspace access for your project team.</p>
        </aside>

        <section className="border-slate-200/80 bg-white/95 p-8 sm:p-10 lg:border-l lg:px-12 lg:py-6 xl:px-14 xl:py-8">
          <div className="mx-auto w-full max-w-[520px]">
            <header className="mb-5">
              <p className="signup-words mb-3 text-center text-base font-bold leading-5 uppercase tracking-[0.18em] text-blue-700" aria-label="Get started">
                <span className="signup-word signup-word-first">Get</span>
                <span className="signup-word signup-word-second">Started</span>
              </p>
              <h1 className="text-[2.2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 signup-reveal signup-reveal-delay-2 sm:text-[2.5rem]">Create your account</h1>
              <p className="mt-1 max-w-md text-[0.95rem] leading-6 text-slate-700 signup-reveal signup-reveal-delay-3">Join the AI-Assisted Software Generation and Validation System.</p>
            </header>

            <form className="space-y-3" noValidate onSubmit={handleSubmit}>
              <div className="signup-reveal signup-reveal-delay-4">
                <label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor="fullName">Full Name</label>
                <input
                  aria-describedby={touched.fullName && errors.fullName ? 'full-name-error' : undefined}
                  aria-invalid={Boolean(touched.fullName && errors.fullName)}
                  autoComplete="name"
                  className={`w-full rounded-xl border bg-slate-50/80 px-4 py-3 text-sm text-slate-950 outline-none transition duration-200 placeholder:text-slate-500 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-200 focus:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.9)] ${touched.fullName && errors.fullName ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200'}`}
                  id="fullName"
                  name="fullName"
                  onBlur={() => handleBlur('fullName')}
                  onChange={(event) => updateField('fullName', event.target.value)}
                  placeholder="Enter your full name"
                  type="text"
                  value={values.fullName}
                />
                {touched.fullName && errors.fullName && <p className="mt-1.5 text-sm text-red-600" id="full-name-error" role="alert">{errors.fullName}</p>}
              </div>

              <div className="signup-reveal signup-reveal-delay-5">
                <label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor="email">Email Address</label>
                <input
                  aria-describedby={touched.email && errors.email ? 'signup-email-error' : undefined}
                  aria-invalid={Boolean(touched.email && errors.email)}
                  autoComplete="email"
                  className={`w-full rounded-xl border bg-slate-50/80 px-4 py-3 text-sm text-slate-950 outline-none transition duration-200 placeholder:text-slate-500 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-200 focus:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.9)] ${touched.email && errors.email ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200'}`}
                  id="email"
                  name="email"
                  onBlur={() => handleBlur('email')}
                  onChange={(event) => updateField('email', event.target.value)}
                  placeholder="you@gmail.com"
                  type="email"
                  value={values.email}
                />
                {touched.email && errors.email && <p className="mt-1.5 text-sm text-red-600" id="signup-email-error" role="alert">{errors.email}</p>}
              </div>

              <div className="signup-reveal signup-reveal-delay-6">
                <label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor="password">Password</label>
                <div className="relative">
                  <input
                    aria-describedby={touched.password && errors.password ? 'signup-password-error' : 'password-requirements'}
                    aria-invalid={Boolean(touched.password && errors.password)}
                    autoComplete="new-password"
                    className={`w-full rounded-xl border bg-slate-50/80 px-4 py-3 pr-20 text-sm text-slate-950 outline-none transition duration-200 placeholder:text-slate-500 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-200 focus:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.9)] ${touched.password && errors.password ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200'}`}
                    id="password"
                    name="password"
                    onBlur={() => handleBlur('password')}
                    onChange={(event) => updateField('password', event.target.value)}
                    placeholder="Create a strong password"
                    type={showPassword ? 'text' : 'password'}
                    value={values.password}
                  />
                  <button aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 rounded-lg px-4 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200" onClick={() => setShowPassword((current) => !current)} type="button">{showPassword ? 'Hide' : 'Show'}</button>
                </div>
                {touched.password && errors.password && <p className="mt-1.5 text-sm text-red-600" id="signup-password-error" role="alert">{errors.password}</p>}

                <div className="mt-1 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-1.5" id="password-requirements">
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs font-medium text-slate-500">
                    <span>Password must contain</span>
                    {strengthLabel && <span className={strengthLabel === 'Strong' ? 'text-blue-700' : 'text-slate-600'}>{strengthLabel}</span>}
                  </div>
                  <div className="mb-1.5 h-1 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-blue-600 transition-all duration-300" style={{ width: strengthWidth }} /></div>
                  <div className="grid grid-cols-2 items-center gap-x-3 gap-y-0.5 text-xs leading-4 text-slate-500 sm:grid-cols-3 sm:gap-x-4">
                    {Object.entries({ minLength: '8+ characters', uppercase: 'Uppercase letter', lowercase: 'Lowercase letter', number: 'Number', special: 'Special character' }).map(([key, label]) => (
                      <span className={passwordChecks[key as keyof typeof passwordChecks] ? 'text-blue-700' : 'text-slate-500'} key={key}>
                        {passwordChecks[key as keyof typeof passwordChecks] ? '✓' : '○'} {label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="signup-reveal signup-reveal-delay-7">
                <label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor="confirmPassword">Confirm Password</label>
                <div className="relative">
                  <input
                    aria-describedby={touched.confirmPassword && errors.confirmPassword ? 'confirm-password-error' : undefined}
                    aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                    autoComplete="new-password"
                    className={`w-full rounded-xl border bg-slate-50/80 px-4 py-3 pr-20 text-sm text-slate-950 outline-none transition duration-200 placeholder:text-slate-500 hover:border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-200 focus:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.9)] ${touched.confirmPassword && errors.confirmPassword ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200'}`}
                    id="confirmPassword"
                    name="confirmPassword"
                    onBlur={() => handleBlur('confirmPassword')}
                    onChange={(event) => updateField('confirmPassword', event.target.value)}
                    placeholder="Re-enter your password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={values.confirmPassword}
                  />
                  <button aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'} className="absolute inset-y-0 right-0 rounded-lg px-4 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200" onClick={() => setShowConfirmPassword((current) => !current)} type="button">{showConfirmPassword ? 'Hide' : 'Show'}</button>
                </div>
                {touched.confirmPassword && errors.confirmPassword && <p className="mt-1.5 text-sm text-red-600" id="confirm-password-error" role="alert">{errors.confirmPassword}</p>}
              </div>

              <button className="w-full rounded-xl bg-gradient-to-r from-blue-800 to-blue-700 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_12px_26px_-16px_rgba(30,64,175,0.8)] transition duration-200 hover:scale-[1.01] hover:from-blue-900 hover:to-blue-800 hover:shadow-[0_16px_30px_-16px_rgba(30,64,175,0.85)] active:scale-[0.99] active:shadow-[0_8px_16px_-12px_rgba(30,64,175,0.75)] focus:outline-none focus:ring-2 focus:ring-blue-200 focus:ring-offset-2 signup-reveal signup-reveal-delay-8" type="submit">Create Account</button>
            </form>

            <p className="mt-3 text-center text-sm text-slate-500">
              Already have an account?{' '}
              <Link className="link-underline font-semibold text-blue-700 transition-colors hover:text-blue-900" href="/login">Login</Link>
            </p>
          </div>
        </section>
      </section>

      <style>{`
        @keyframes signupWordReveal {
          0% { opacity: 0; transform: translateY(14px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        .signup-words {
          display: flex;
          justify-content: center;
          gap: 0.45em;
        }

        .signup-word {
          display: inline-block;
          opacity: 0;
          transform: translateY(14px) scale(0.96);
          animation: signupWordReveal 560ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .signup-word-first { animation-delay: 80ms; }
        .signup-word-second { animation-delay: 280ms; }

        @keyframes signupRevealUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .signup-reveal {
          animation: signupRevealUp 460ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .signup-reveal-delay-1 { animation-delay: 90ms; }
        .signup-reveal-delay-2 { animation-delay: 140ms; }
        .signup-reveal-delay-3 { animation-delay: 220ms; }
        .signup-reveal-delay-4 { animation-delay: 300ms; }
        .signup-reveal-delay-5 { animation-delay: 360ms; }
        .signup-reveal-delay-6 { animation-delay: 420ms; }
        .signup-reveal-delay-7 { animation-delay: 480ms; }
        .signup-reveal-delay-8 { animation-delay: 560ms; }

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
          .signup-word,
          .signup-reveal {
            animation: none;
            opacity: 1;
            transform: none;
          }
        }
      `}</style>
    </main>
  );
}

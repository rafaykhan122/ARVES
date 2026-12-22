'use client';

import Link from 'next/link';
import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';

export type SignupValues = { fullName: string; email: string; password: string; confirmPassword: string };
type Field = keyof SignupValues;
type Errors = Record<Field, string>;
export type SignupSubmitResult = { message?: string; messageType?: 'error' | 'success'; recovery?: boolean; success?: boolean };

const fields: Field[] = ['fullName', 'email', 'password', 'confirmPassword'];
const empty: SignupValues = { fullName: '', email: '', password: '', confirmPassword: '' };

export function validateSignup(values: SignupValues): Errors {
  const name = values.fullName.trim();
  const strong = values.password.length >= 8 && /[A-Z]/.test(values.password) && /[a-z]/.test(values.password) && /\d/.test(values.password) && /[^A-Za-z0-9]/.test(values.password);
  return {
    fullName: !name ? 'Full name is required.' : name.length < 2 ? 'Please enter at least 2 characters.' : !/^[A-Za-z]+(?:[ \'-][A-Za-z]+)*$/.test(name) ? 'Use letters and spaces only for your name.' : '',
    email: !values.email.trim() ? 'Email address is required.' : !/^\S+@\S+\.\S+$/.test(values.email) ? 'Please enter a valid email address.' : '',
    password: !values.password ? 'Password is required.' : !strong ? 'Use 8+ characters with uppercase, lowercase, number, and special character.' : '',
    confirmPassword: !values.confirmPassword ? 'Please confirm your password.' : values.confirmPassword !== values.password ? 'Passwords do not match.' : '',
  };
}

export function SignupAuthFrame({ children, brandName = 'ARVES PLATFORM', promoEyebrow = 'Build with confidence', promoTitle = 'Turn ideas into validated requirements.', promoDescription = 'An AI-assisted workspace for analyzing, reviewing, and validating software requirements in collaboration with clients.', promoContentClassName = '', showPromoFooter = true }: { children: ReactNode; brandName?: string; promoEyebrow?: string; promoTitle?: string; promoDescription?: string; promoContentClassName?: string; showPromoFooter?: boolean }) {
  return <main className="arves-auth signup-page relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[var(--theme-page)] px-4 py-4 font-['Segoe_UI_Variable','Segoe_UI',_Arial,_sans-serif] text-slate-900"><ThemeToggle className="absolute right-4 top-4 z-50 sm:right-6 sm:top-6" /><section className="signup-auth-container relative grid w-full max-w-[1000px] overflow-hidden rounded-[1.75rem] border border-white/15 bg-white lg:grid-cols-[0.46fr_0.54fr]"><aside className="signup-promo relative flex min-h-[300px] flex-col justify-between overflow-hidden bg-[linear-gradient(145deg,_#0b1226_0%,_#101d3b_56%,_#0f172a_100%)] p-7 text-white sm:p-9 lg:min-h-[540px] lg:p-11"><div className="pointer-events-none absolute inset-0 opacity-[0.055] [background-image:linear-gradient(rgba(148,163,184,0.45)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.45)_1px,transparent_1px)] [background-size:34px_34px]" /><div className="relative z-10"><div className="mb-7 flex items-center gap-3"><ArvesMark className="h-11 w-11" /><span className="text-sm font-bold tracking-[0.12em] text-slate-100">{brandName}</span></div>{promoEyebrow && <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">{promoEyebrow}</p>}<h2 className={`max-w-md text-[2.1rem] font-bold leading-[1.08] tracking-[-0.035em] text-slate-50 sm:text-[2.4rem] ${promoContentClassName}`}>{promoTitle}</h2><p className="mt-4 max-w-md text-[0.95rem] leading-6 text-slate-300">{promoDescription}</p></div>{showPromoFooter && <p className="relative z-10 mt-6 text-sm text-slate-300">Secure workspace access for your project team.</p>}</aside><section className="signup-form-panel border-slate-200/80 bg-white/95 p-6 sm:p-8 lg:border-l lg:px-10 lg:py-6 xl:px-12 xl:py-7"><div className="mx-auto w-full max-w-[480px]">{children}</div></section></section></main>;
}

export function SignupForm({ initialEmail = '', emailReadOnly = false, emailAriaLabel, emailHint, confirmPasswordToggleLabel = 'confirm password', eyebrow = 'Requirements Engineer registration', title = 'Create your Engineer account', description = 'Create projects, analyze requirements, and collaborate with clients in ARVES.', submitLabel = 'Create account', submittingLabel = 'Creating account…', footer, onSubmit }: { initialEmail?: string; emailReadOnly?: boolean; emailAriaLabel?: string; emailHint?: ReactNode; confirmPasswordToggleLabel?: string; eyebrow?: string; title?: string; description?: ReactNode; submitLabel?: string; submittingLabel?: string; footer: ReactNode; onSubmit: (values: SignupValues) => Promise<SignupSubmitResult> }) {
  const [values, setValues] = useState<SignupValues>({ ...empty, email: initialEmail });
  const [errors, setErrors] = useState<Errors>({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [touched, setTouched] = useState<Record<Field, boolean>>({ fullName: false, email: false, password: false, confirmPassword: false });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'error' | 'success' | ''>('');
  const [recovery, setRecovery] = useState(false);
  const focusInvalid = useRef(false);
  const checks = { minLength: values.password.length >= 8, uppercase: /[A-Z]/.test(values.password), lowercase: /[a-z]/.test(values.password), number: /\d/.test(values.password), special: /[^A-Za-z0-9]/.test(values.password) };
  const showRequirements = passwordFocused || values.password.length > 0 || Boolean(errors.password);
  const allRequirementsMet = Object.values(checks).every(Boolean);

  useEffect(() => { if (!focusInvalid.current) return; const first = fields.find((field) => touched[field] && errors[field]); focusInvalid.current = false; if (first) window.setTimeout(() => document.getElementById(first)?.focus(), 0); }, [errors, touched]);

  function update(field: Field, value: string) {
    const next = { ...values, [field]: value };
    const nextErrors = validateSignup(next);
    setValues(next);
    if (touched[field] || (field === 'password' && touched.confirmPassword)) setErrors((current) => ({ ...current, ...(touched[field] ? { [field]: nextErrors[field] } : {}), ...(field === 'password' && touched.confirmPassword ? { confirmPassword: nextErrors.confirmPassword } : {}) }));
    setMessage(''); setMessageType(''); setRecovery(false);
  }

  function blur(field: Field) {
    const nextErrors = validateSignup(values);
    setTouched((current) => ({ ...current, [field]: true }));
    setErrors((current) => ({ ...current, [field]: nextErrors[field], ...(field === 'password' && touched.confirmPassword ? { confirmPassword: nextErrors.confirmPassword } : {}) }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const next = validateSignup(values); setTouched({ fullName: true, email: true, password: true, confirmPassword: true }); setErrors(next); setMessage(''); setMessageType(''); setRecovery(false);
    if (Object.values(next).some(Boolean)) { focusInvalid.current = true; return; }
    setSubmitting(true);
    try { const result = await onSubmit(values); if (result.message) { setMessage(result.message); setMessageType(result.messageType || 'error'); } setRecovery(Boolean(result.recovery)); }
    catch { setMessage('Unable to complete this request. Check your connection and try again.'); setMessageType('error'); }
    finally { setSubmitting(false); }
  }

  const labels = { minLength: '8+ characters', uppercase: 'Uppercase letter', lowercase: 'Lowercase letter', number: 'Number', special: 'Special character' };
  const field = (name: 'fullName' | 'email') => <div><label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor={name}>{name === 'fullName' ? 'Full name' : 'Email address'}</label><input aria-describedby={touched[name] && errors[name] ? `${name}-error` : undefined} aria-invalid={Boolean(touched[name] && errors[name])} aria-label={name === 'email' ? emailAriaLabel : undefined} autoComplete={name === 'fullName' ? 'name' : 'email'} className={`signup-input ${touched[name] && errors[name] ? 'signup-input-error' : ''}`} id={name} onBlur={() => blur(name)} onChange={(event) => update(name, event.target.value)} placeholder={name === 'fullName' ? 'Enter your full name' : 'you@example.com'} readOnly={name === 'email' && emailReadOnly} type={name === 'email' ? 'email' : 'text'} value={values[name]} />{name === 'email' && emailHint && <p className="mt-1 text-xs text-slate-500">{emailHint}</p>}{touched[name] && errors[name] && <p className="signup-error" id={`${name}-error`} role="alert">{errors[name]}</p>}</div>;

  return <><header className="mb-4">{eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">{eyebrow}</p>}<h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">{title}</h1>{description && (typeof description === 'string' ? <p className="mt-2 text-[0.9rem] leading-5 text-slate-700">{description}</p> : <div className="mt-2 text-[0.9rem] leading-5 text-slate-700">{description}</div>)}</header><form className="space-y-3" noValidate onSubmit={submit}>{field('fullName')}{field('email')}<div><label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor="password">Password</label><div className="relative"><input aria-describedby={touched.password && errors.password ? 'password-error' : 'password-hint'} aria-invalid={Boolean(touched.password && errors.password)} autoComplete="new-password" className="signup-input pr-20" id="password" onBlur={() => blur('password')} onChange={(event) => update('password', event.target.value)} onFocus={() => setPasswordFocused(true)} placeholder="Create a strong password" type={showPassword ? 'text' : 'password'} value={values.password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} className="signup-password-toggle" onClick={() => setShowPassword((current) => !current)} type="button">{showPassword ? 'Hide' : 'Show'}</button></div>{touched.password && errors.password && <p className="signup-error" id="password-error" role="alert">{errors.password}</p>}{!showRequirements && <p className="mt-1.5 text-xs text-slate-500" id="password-hint">Use 8+ characters with uppercase, lowercase, number and symbol.</p>}{showRequirements && <div className="signup-requirements" aria-label="Password requirements"><div className="flex items-center justify-between text-xs font-semibold"><span>Password must contain</span><span aria-live="polite">{Object.values(checks).filter(Boolean).length}/5</span></div><div className="signup-strength-track"><div className="signup-strength-fill" style={{ width: `${Object.values(checks).filter(Boolean).length * 20}%` }} /></div><div className="signup-requirement-grid">{Object.entries(labels).map(([key, label]) => <span className={checks[key as keyof typeof checks] ? 'signup-rule signup-rule-met' : 'signup-rule'} key={key}><span aria-hidden="true">{checks[key as keyof typeof checks] ? '✓' : '○'}</span>{label}</span>)}</div>{allRequirementsMet && <p className="mt-2 text-xs font-semibold text-emerald-600" role="status">All password requirements met.</p>}</div>}</div><div><label className="mb-1.5 block text-sm font-semibold text-slate-800" htmlFor="confirmPassword">Confirm password</label><div className="relative"><input aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)} autoComplete="new-password" className="signup-input pr-20" id="confirmPassword" onBlur={() => blur('confirmPassword')} onChange={(event) => update('confirmPassword', event.target.value)} placeholder="Confirm your password" type={showConfirm ? 'text' : 'password'} value={values.confirmPassword} /><button aria-label={showConfirm ? `Hide ${confirmPasswordToggleLabel}` : `Show ${confirmPasswordToggleLabel}`} className="signup-password-toggle" onClick={() => setShowConfirm((current) => !current)} type="button">{showConfirm ? 'Hide' : 'Show'}</button></div>{touched.confirmPassword && errors.confirmPassword && <p className="signup-error" role="alert">{errors.confirmPassword}</p>}</div>{message && <div className={`signup-submit-message ${messageType === 'success' ? 'signup-submit-success' : ''}`} role="alert">{message}{recovery && <Link className="mt-2 block font-bold underline" href="/check-email">Open verification recovery</Link>}</div>}<button className="signup-submit-button" disabled={submitting} type="submit">{submitting ? submittingLabel : submitLabel}</button></form>{footer}</>;
}

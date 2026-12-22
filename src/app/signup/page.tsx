'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SessionEntry } from '@/components/role-routing';
import { apiBase } from '@/lib/api-base';
import { SignupAuthFrame, SignupForm } from '@/components/signup-experience';

export default function SignupPage() {
  return <SessionEntry mode="signup"><EngineerSignupForm /></SessionEntry>;
}

function EngineerSignupForm() {
  const router = useRouter();
  return <SignupAuthFrame brandName="ARVES" promoEyebrow="" promoTitle="Better requirements. Better software." promoDescription="Capture, clarify, and validate requirements together." promoContentClassName="mt-6 lg:mt-[92px]" showPromoFooter={false}><SignupForm eyebrow="" description="" title="Create your account" footer={<div className="mt-5 space-y-2 text-center text-sm"><p className="text-slate-500">Already have an account? <Link className="font-semibold text-blue-700 hover:text-blue-900" href="/login">Sign in</Link></p><p className="text-slate-500">Joining as a Client? <Link className="font-semibold text-blue-700 hover:text-blue-900" href="/get-started">Client access</Link></p></div>} onSubmit={async (values) => { sessionStorage.setItem('arves_pending_verification_email', values.email.trim()); try { const response = await fetch(`${apiBase()}/api/auth/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ full_name: values.fullName.trim(), email: values.email.trim(), password: values.password }) }); if (response.status === 201) { sessionStorage.setItem('arves_verification_delivery', 'accepted'); window.setTimeout(() => router.push('/check-email'), 500); return { message: 'Account created successfully. Check your email to verify your address.', messageType: 'success', success: true }; } const body = await response.json().catch(() => null) as { detail?: unknown } | null; const detail = typeof body?.detail === 'string' ? body.detail : ''; if (response.status === 503) sessionStorage.setItem('arves_verification_delivery', 'failed'); return { message: response.status === 409 ? detail || 'An account with this email already exists.' : response.status === 422 ? detail || 'Please check your information and try again.' : detail || 'Your account was created, but the verification email could not be delivered.', recovery: response.status === 503 }; } catch { return { message: 'Unable to reach the signup service. Check your connection and try again.' }; } }} submitLabel="Create account" submittingLabel="Creating account…" /> </SignupAuthFrame>;
}

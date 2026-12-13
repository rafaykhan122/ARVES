import { expect, test } from '@playwright/test';
import { captureState, extractVerificationToken, waitForVerificationToken } from './capture-helpers';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

function mimeMessage(recipient: string, body: string) { return `Subject: Verify your ARVES email address\nFrom: ARVES <arves@example.test>\nTo: ${recipient}\nMIME-Version: 1.0\nContent-Type: multipart/alternative; boundary="arves-boundary"\n\n--arves-boundary\nContent-Type: text/plain; charset="utf-8"\nContent-Transfer-Encoding: quoted-printable\n\n${body.replace('?token=', '?token=3D')}\n\n--arves-boundary--\n`; }

test('parses only the requested recipient and verification URL', async () => {
  const currentToken = 'current-token-abcdefghijklmnopqrstuvwxyz';
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arves-capture-')); const currentFile = path.join(directory, 'current.eml'); const otherFile = path.join(directory, 'other.eml'); await fs.writeFile(currentFile, mimeMessage('current@example.com', `https://localhost/verify-email?token=${currentToken}`)); await fs.writeFile(otherFile, mimeMessage('other@example.com', 'https://localhost/verify-email?token=old-token-abcdefghijklmnopqrstuvwxyz'));
  try { await expect(extractVerificationToken(currentFile, 'current@example.com')).resolves.toBe(currentToken); await expect(extractVerificationToken(otherFile, 'current@example.com')).resolves.toBeNull(); } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('decodes quoted-printable URL line wrapping without truncating the token', async () => {
  const token = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMN';
  const wrapped = mimeMessage('current@example.com', `https://localhost/verify-email?token=${token.slice(0, 36)}=\n${token.slice(36)}`);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arves-capture-')); const file = path.join(directory, 'latest.eml'); await fs.writeFile(file, wrapped);
  try { await expect(extractVerificationToken(file, 'current@example.com')).resolves.toBe(token); } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('parses the SMTP capture service physical line wrapping format', async () => {
  const token = '3Dx-J97R9hEBxzxGi1W1BZ1_Ag9fVHA_agmI';
  const message = mimeMessage('browser-engineer@example.com', `http://localhost:3004/verify-email?token=${token.slice(0, 36)}\n${token.slice(36)}\n`);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arves-capture-')); const file = path.join(directory, 'latest.eml'); await fs.writeFile(file, message);
  try { await expect(extractVerificationToken(file, 'browser-engineer@example.com')).resolves.toBe(token); } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('does not concatenate prose after the wrapped token', async () => {
  const token = 'abcdefghij-1234567890_KLMNOPQRSTUVWX';
  const message = mimeMessage('current@example.com', `http://localhost/verify-email?token=${token.slice(0, 20)}\n${token.slice(20)}\n\nIf you did not create this account, ignore this email.`);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arves-capture-')); const file = path.join(directory, 'latest.eml'); await fs.writeFile(file, message);
  try { await expect(extractVerificationToken(file, 'current@example.com')).resolves.toBe(token); } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('waits for a fresh delayed capture and ignores stale content', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arves-capture-'));
  const file = path.join(directory, 'latest.eml');
  await fs.writeFile(file, mimeMessage('stale@example.com', '/verify-email?token=stale-token-abcdefghijklmnopqrstuvwxyz'));
  const before = await captureState(file);
  const delayed = setTimeout(() => { void fs.writeFile(file, mimeMessage('fresh@example.com', 'https://localhost/verify-email?token=fresh-token-abcdefghijklmnopqrstuvwxyz')); }, 100);
  try { await expect(waitForVerificationToken(file, 'fresh@example.com', before, 20, 25)).resolves.toBe('fresh-token-abcdefghijklmnopqrstuvwxyz'); } finally { clearTimeout(delayed); await fs.rm(directory, { recursive: true, force: true }); }
});

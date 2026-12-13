import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
export type CaptureState = { mtimeMs: number; size: number; hash: string };

export async function captureState(filePath: string): Promise<CaptureState | null> {
  try { const [stat, content] = await Promise.all([fs.stat(filePath), fs.readFile(filePath)]); return { mtimeMs: stat.mtimeMs, size: stat.size, hash: crypto.createHash('sha256').update(content).digest('hex') }; } catch { return null; }
}

export async function extractVerificationToken(filePath: string, recipient: string, kind = 'verification'): Promise<string | null> {
  const python = process.env.ARVES_PARSER_PYTHON || path.resolve(process.cwd(), 'backend', '.venv', 'Scripts', 'python.exe');
  const utility = path.resolve(process.cwd(), 'backend', 'tests', 'verification_mime_parser.py');
  try { const result = await execFileAsync(python, [utility, '--capture-file', filePath, '--recipient', recipient, '--kind', kind], { windowsHide: true }); return (JSON.parse(result.stdout) as { token?: string | null }).token || null; } catch { return null; }
}

export async function waitForVerificationToken(filePath: string, recipient: string, previous: CaptureState | null, attempts = 40, delayMs = 250): Promise<string> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const current = await captureState(filePath);
    if (current && (!previous || current.hash !== previous.hash || current.mtimeMs > previous.mtimeMs)) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const stable = await captureState(filePath);
      if (!stable || stable.hash !== current.hash) continue;
      const token = await extractVerificationToken(filePath, recipient);
      if (token) return token;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error(`No fresh verification message captured for ${recipient}`);
}

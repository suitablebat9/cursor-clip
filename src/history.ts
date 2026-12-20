import { randomUUID, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

export const RETENTION = 30 * 24 * 60 * 60 * 1000;
export type Payload = Record<string, string>;
export type Entry = { id: string; created: number; fingerprint: string; text: string; image?: string; payload: Payload[] };
export interface Cipher { encrypt(s: string): Promise<Buffer>; decrypt(b: Buffer): Promise<string> }
export function fingerprint(payload: Payload[]) { return createHash('sha256').update(JSON.stringify(payload)).digest('hex'); }
export function position(cursor: {x:number;y:number}, area: {x:number;y:number;width:number;height:number}, width: number, height:number) {
  return { x: Math.max(area.x, Math.min(cursor.x + 12, area.x + area.width - width)), y: Math.max(area.y, Math.min(cursor.y + 16, area.y + area.height - height)) };
}
export class History {
  entries: Entry[] = [];
  private queue: Promise<void> = Promise.resolve();
  constructor(readonly file: string, private cipher: Cipher, private now = Date.now) {}
  async load() {
    let bytes: Buffer;
    try { bytes = readFileSync(this.file); } catch (e: any) { if (e.code === 'ENOENT') return; throw e; }
    const parsed = JSON.parse(await this.cipher.decrypt(bytes));
    if (!Array.isArray(parsed) || parsed.some(e => typeof e.id !== 'string' || !Number.isFinite(e.created) || !Array.isArray(e.payload))) throw Error('Invalid history');
    this.entries = parsed;
    await this.prune();
  }
  async save() {
    const snapshot = JSON.stringify(this.entries);
    const operation = this.queue.then(async () => {
      const bytes = await this.cipher.encrypt(snapshot);
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      chmodSync(dirname(this.file), 0o700);
      writeFileSync(this.file + '.tmp', bytes, { mode: 0o600 });
      renameSync(this.file + '.tmp', this.file);
    });
    this.queue = operation.catch(() => {});
    await operation;
  }
  async prune() {
    const length = this.entries.length;
    this.entries = this.entries.filter(e => e.created > this.now() - RETENTION && e.created <= this.now());
    if (length !== this.entries.length) await this.save();
  }
  async add(payload: Payload[], text: string, image?: string) {
    await this.prune();
    const hash = fingerprint(payload);
    // A repeated copy refreshes its 30-day lifetime without producing duplicate rows.
    this.entries = this.entries.filter(e => e.fingerprint !== hash);
    this.entries.unshift({ id: randomUUID(), created: this.now(), fingerprint: hash, text, image, payload });
    await this.save();
  }
  async delete(id: string) { this.entries = this.entries.filter(e => e.id !== id); await this.save(); }
}

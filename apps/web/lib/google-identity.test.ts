import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createNonce } from './google-identity';

describe('createNonce', () => {
  it('gives Google the SHA-256 hex of the raw value, fresh each time', async () => {
    const first = await createNonce();
    const second = await createNonce();

    expect(first.raw).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hashed).toBe(createHash('sha256').update(first.raw).digest('hex'));
    expect(second.raw).not.toBe(first.raw);
  });
});

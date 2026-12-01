import { describe, expect, it, vi, beforeEach } from 'vitest';

const { dnsLookup, httpsGet } = vi.hoisted(() => ({ dnsLookup: vi.fn(), httpsGet: vi.fn() }));
vi.mock('node:dns', () => ({ lookup: dnsLookup }));
vi.mock('node:https', () => ({ default: { get: httpsGet } }));

import { assertFetchableUrl, isPublicAddress, safeFetchText } from './safeFetch';

function resolvesTo(...addresses: string[]) {
  dnsLookup.mockImplementation((_host: string, _options: unknown, callback: (...args: unknown[]) => void) =>
    callback(null, addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))),
  );
}

beforeEach(() => vi.clearAllMocks());

describe('isPublicAddress', () => {
  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.31.255.255',
    '192.168.1.1',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'not-an-address',
  ])('rejects %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each(['8.8.8.8', '172.32.0.1', '93.184.216.34', '2606:4700:4700::1111'])('allows %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });
});

describe('assertFetchableUrl', () => {
  it.each([
    'http://localhost/admin',
    'http://app.localhost/',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://[::1]/',
    'http://[::ffff:10.0.0.1]/',
    'http://169.254.169.254/latest/meta-data',
    'http://printer.local./',
    'https://user:secret@example.com/',
    'https://example.com:8080/',
  ])('blocks %s', (url) => {
    expect(() => assertFetchableUrl(url)).toThrowError(expect.objectContaining({ code: 'blocked_url' }));
  });

  it('rejects non-web protocols, including as a redirect target', () => {
    expect(() => assertFetchableUrl('file:///etc/passwd')).toThrowError(
      expect.objectContaining({ code: 'invalid_url' }),
    );
    expect(() => assertFetchableUrl('ftp://example.com/x', new URL('https://example.com'))).toThrowError(
      expect.objectContaining({ code: 'invalid_url' }),
    );
  });

  it('allows an ordinary public page', () => {
    expect(assertFetchableUrl('https://example.com/notes').hostname).toBe('example.com');
  });
});

describe('safeFetchText', () => {
  it('re-checks redirect targets', async () => {
    httpsGet.mockImplementation((_url: URL, _options: unknown, onResponse: (response: unknown) => void) => {
      onResponse({ statusCode: 302, headers: { location: 'http://169.254.169.254/' }, destroy: vi.fn() });
      return { on: vi.fn() };
    });
    await expect(safeFetchText('https://example.com/')).rejects.toMatchObject({ code: 'blocked_url' });
    expect(httpsGet).toHaveBeenCalledTimes(1);
  });

  it('blocks a public-looking name that resolves to a private address', async () => {
    resolvesTo('127.0.0.1');
    await expect(safeFetchText('http://sneaky.example.com/')).rejects.toMatchObject({ code: 'blocked_url' });
  });

  it('blocks a name when any of its addresses is private', async () => {
    resolvesTo('93.184.216.34', '10.0.0.5');
    await expect(safeFetchText('http://mixed.example.com/')).rejects.toMatchObject({ code: 'blocked_url' });
  });
});

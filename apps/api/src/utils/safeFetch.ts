import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

/**
 * Fetches text from a URL supplied by a user without letting it reach private
 * infrastructure (SSRF). Checking the typed hostname is not enough: a public
 * name can resolve to a private address, and a public page can redirect to one.
 * So the address is validated inside the socket's own DNS lookup (the address
 * checked is the address connected to), and every redirect is checked again.
 */

export type SafeFetchErrorCode = 'invalid_url' | 'blocked_url' | 'fetch_failed' | 'unsupported_type';

export class SafeFetchError extends Error {
  constructor(
    readonly code: SafeFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SafeFetchError';
  }
}

const MAX_REDIRECTS = 3;
const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 15_000;

const privateV4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  privateV4.addSubnet(network, prefix, 'ipv4');
}

// IPv6 is allow-listed: only global unicast, minus the special ranges inside it.
// Loopback, link-local, unique-local and IPv4-mapped addresses all fall outside.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const specialV6 = new BlockList();
specialV6.addSubnet('2001::', 23, 'ipv6');
specialV6.addSubnet('2001:db8::', 32, 'ipv6');
specialV6.addSubnet('2002::', 16, 'ipv6');
specialV6.addSubnet('3fff::', 20, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !privateV4.check(address, 'ipv4');
  if (family === 6) return globalV6.check(address, 'ipv6') && !specialV6.check(address, 'ipv6');
  return false;
}

const BLOCKED_MESSAGE = 'Private or local network URLs cannot be ingested.';

/** Parses and validates one URL (the first one, or a redirect target). */
export function assertFetchableUrl(urlString: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(urlString, base);
  } catch {
    throw new SafeFetchError('invalid_url', 'Please provide a valid http or https URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SafeFetchError('invalid_url', 'Only http and https URLs are supported.');
  }
  if (url.username || url.password || url.port) {
    throw new SafeFetchError('blocked_url', 'URLs with credentials or custom ports are not supported.');
  }
  // URL keeps brackets around IPv6 literals. Literals skip DNS, so check them here.
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new SafeFetchError('blocked_url', BLOCKED_MESSAGE);
  }
  if (isIP(host) && !isPublicAddress(host)) {
    throw new SafeFetchError('blocked_url', BLOCKED_MESSAGE);
  }
  return url;
}

export const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, '', 0);
    const first = addresses[0];
    if (!first || !addresses.every((entry) => isPublicAddress(entry.address))) {
      return callback(new SafeFetchError('blocked_url', BLOCKED_MESSAGE), '', 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, first.address, first.family);
  });
};

function request(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.get(
      url,
      {
        lookup: publicOnlyLookup,
        // A fresh connection each time, so the lookup check always runs.
        agent: false,
        signal,
        headers: { 'User-Agent': 'Tattva-Ingestion/1.0', 'Accept-Encoding': 'identity' },
      },
      resolve,
    );
    req.on('error', reject);
  });
}

/** Reads at most MAX_BYTES, so a huge response cannot exhaust memory. */
async function readCapped(response: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    chunks.push(chunk.subarray(0, MAX_BYTES - size));
    size += chunk.length;
    if (size >= MAX_BYTES) break;
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function safeFetchText(urlString: string): Promise<{ body: string; contentType: string }> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = assertFetchableUrl(urlString);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await request(url, signal);
      const status = response.statusCode ?? 0;

      if (status >= 300 && status < 400 && response.headers.location) {
        response.destroy();
        url = assertFetchableUrl(response.headers.location, url);
        continue;
      }
      if (status < 200 || status >= 300) {
        response.destroy();
        throw new SafeFetchError('fetch_failed', `Target URL returned status ${status}.`);
      }
      const contentType = response.headers['content-type'] ?? '';
      const encoding = response.headers['content-encoding'] ?? 'identity';
      if (!/^(text\/|application\/(xhtml\+xml|json|xml))/i.test(contentType) || encoding !== 'identity') {
        response.destroy();
        throw new SafeFetchError('unsupported_type', 'Only plain text and web pages can be ingested.');
      }
      return { body: await readCapped(response), contentType };
    }
    throw new SafeFetchError('fetch_failed', 'The URL redirected too many times.');
  } catch (error) {
    if (error instanceof SafeFetchError) throw error;
    throw new SafeFetchError('fetch_failed', 'Could not reach the provided URL.');
  }
}

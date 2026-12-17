import { isIP, isIPv4, isIPv6 } from 'net';

export function normalizeIp(rawIp?: string | null): string {
  if (!rawIp) {
    return '';
  }
  const trimmed = rawIp.trim();
  if (trimmed.toLowerCase().startsWith('::ffff:')) {
    const mapped = trimmed.slice(7);
    if (isIPv4(mapped)) {
      return mapped;
    }
  }
  return trimmed;
}

function ipv4ToUint32(ip: string): number {
  const parts = ip.split('.').map((part) => Number(part));
  return (
    ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
  );
}

export function isValidWhitelistEntry(entry: string): boolean {
  if (typeof entry !== 'string') {
    return false;
  }
  const trimmed = entry.trim();
  if (!trimmed) {
    return false;
  }

  if (trimmed.includes('/')) {
    const [ipPart, prefixPart, ...rest] = trimmed.split('/');
    if (rest.length > 0 || !ipPart || !prefixPart) {
      return false;
    }
    if (!/^\d+$/.test(prefixPart)) {
      return false;
    }
    const prefix = Number(prefixPart);
    return isIPv4(ipPart) && prefix >= 0 && prefix <= 32;
  }

  const normalized = normalizeIp(trimmed);
  return isIP(normalized) !== 0;
}

export function isIpAllowed(
  clientIp: string | null | undefined,
  whitelist: string[] | null | undefined,
): boolean {
  if (!whitelist || whitelist.length === 0) {
    return true;
  }

  const normalizedClient = normalizeIp(clientIp);
  if (!normalizedClient) {
    return false;
  }

  for (const rawEntry of whitelist) {
    const entry = rawEntry.trim();
    if (!entry) {
      continue;
    }

    if (entry.includes('/')) {
      const [ipPart, prefixPart] = entry.split('/');
      if (
        !ipPart ||
        !prefixPart ||
        !isIPv4(ipPart) ||
        !isIPv4(normalizedClient)
      ) {
        continue;
      }
      const prefix = Number(prefixPart);
      if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
        continue;
      }
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      const clientInt = ipv4ToUint32(normalizedClient);
      const baseInt = ipv4ToUint32(ipPart);
      if ((clientInt & mask) === (baseInt & mask)) {
        return true;
      }
      continue;
    }

    const normalizedEntry = normalizeIp(entry);
    if (isIPv6(normalizedClient) && isIPv6(normalizedEntry)) {
      if (normalizedClient.toLowerCase() === normalizedEntry.toLowerCase()) {
        return true;
      }
    } else if (normalizedClient === normalizedEntry) {
      return true;
    }
  }

  return false;
}

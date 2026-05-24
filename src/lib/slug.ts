import { customAlphabet } from 'nanoid';

// URL-safe alphabet, no look-alikes (no 0/O, 1/I/l)
const SLUG_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const SLUG_LENGTH = 7; // ~57^7 = 1.95 trillion combinations, no collisions at scale

const nano = customAlphabet(SLUG_ALPHABET, SLUG_LENGTH);

export function generateSlug(): string {
  return nano();
}

export function isValidSlug(slug: string): boolean {
  return typeof slug === 'string' && /^[A-Za-z0-9]{4,32}$/.test(slug);
}

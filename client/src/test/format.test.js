import { describe, it, expect } from 'vitest';
import { inr, inrCompact, toPaise, fromPaise, initials, titleCase } from '../lib/format';

describe('money formatting', () => {
  it('formats paise as Indian rupees', () => {
    expect(inr(149900)).toBe('₹1,499');
    expect(inr(1234567890)).toBe('₹1,23,45,679');
  });
  it('compacts large amounts', () => {
    expect(inrCompact(50000000)).toBe('₹5.0L');
    expect(inrCompact(2500000000)).toBe('₹2.5Cr');
  });
  it('round-trips rupees and paise', () => {
    expect(toPaise('1499.99')).toBe(149999);
    expect(fromPaise(149999)).toBe(1499.99);
  });
});

describe('text helpers', () => {
  it('builds initials and title case', () => {
    expect(initials('Priya Nair')).toBe('PN');
    expect(titleCase('PENDING_APPROVAL')).toBe('Pending Approval');
  });
});

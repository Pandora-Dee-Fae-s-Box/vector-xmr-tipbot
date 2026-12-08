import { describe, expect, it } from 'vitest';
import { parseCommand } from '../src/commands.js';
import { piconeroToXmr, xmrToPiconero } from '../src/config.js';

describe('parseCommand', () => {
  it('parses a simple command', () => {
    expect(parseCommand('!balance')).toEqual({ name: 'balance', args: [] });
  });

  it('parses a command with args', () => {
    expect(parseCommand('!tip npub1abc 0.5')).toEqual({ name: 'tip', args: ['npub1abc', '0.5'] });
  });

  it('ignores non-command text', () => {
    expect(parseCommand('hello world')).toBeNull();
  });
});

describe('xmr conversions', () => {
  it('converts 1 XMR to 1e12 piconero', () => {
    expect(xmrToPiconero(1)).toBe(BigInt(1e12));
  });

  it('converts piconero back to XMR', () => {
    expect(piconeroToXmr(BigInt(1e12))).toBe(1);
  });
});

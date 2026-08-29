import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getReminderKind, dispatchReminderEmails } from '@/lib/reminders';
import { WillStatus } from '@sorowill/sdk';

describe('getReminderKind', () => {
  it('returns well-before for 30 days remaining', () => {
    expect(getReminderKind(30)).toBe('well-before');
  });

  it('returns imminent for 14 days remaining', () => {
    expect(getReminderKind(14)).toBe('imminent');
  });

  it('returns imminent for 7 days remaining', () => {
    expect(getReminderKind(7)).toBe('imminent');
  });

  it('returns imminent for 0 days remaining', () => {
    expect(getReminderKind(0)).toBe('imminent');
  });

  it('returns imminent for negative days remaining', () => {
    expect(getReminderKind(-1)).toBe('imminent');
  });
});

vi.mock('node:fs', () => {
  const store = { subscriptions: {}, history: {} };
  return {
    promises: {
      readFile: vi.fn(async () => JSON.stringify(store)),
      writeFile: vi.fn(async () => undefined),
      mkdir: vi.fn(async () => undefined),
    },
  };
});

vi.mock('@/lib/sorowill', () => ({
  getSoroWillClient: () => ({
    getWill: vi.fn(async () => ({
      id: 'will-1',
      status: WillStatus.Active,
      lastCheckin: new Date(Date.now() - 10 * 86_400_000),
      checkinPeriodDays: 60,
      beneficiaries: [],
      guardians: [],
      balance: 0n,
      token: '',
      gracePeriodDays: 7,
      guardianVotes: 0,
      owner: 'GABC',
    })),
  }),
}));

describe('dispatchReminderEmails without provider configured', () => {
  const originalResendKey = process.env.RESEND_API_KEY;
  const originalFromEmail = process.env.RESEND_FROM_EMAIL;

  beforeEach(async () => {
    // Inject a subscription into the mocked store
    const fs = await import('node:fs');
    const storeWithSub = {
      subscriptions: {
        'will-1:test@example.com': {
          willId: 'will-1',
          email: 'test@example.com',
          owner: 'GABC',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      history: {},
    };
    vi.mocked(fs.promises.readFile).mockResolvedValue(JSON.stringify(storeWithSub) as unknown as Buffer);
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);

    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
  });

  afterEach(() => {
    process.env.RESEND_API_KEY = originalResendKey;
    process.env.RESEND_FROM_EMAIL = originalFromEmail;
    vi.clearAllMocks();
  });

  it('does not write history entries when RESEND_API_KEY is not set', async () => {
    const result = await dispatchReminderEmails();

    // Email was not dispatched due to unconfigured provider
    expect(result.unconfigured).toBe(1);
    expect(result.sent).toBe(0);

    // The store should NOT have been written (no history persisted)
    const fs = await import('node:fs');
    expect(vi.mocked(fs.promises.writeFile)).not.toHaveBeenCalled();
  });
});

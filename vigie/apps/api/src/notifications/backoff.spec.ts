import { nextAttemptDelaySeconds, nextAttemptAt, isDue } from './backoff';

const DELAY_1 = 60;
const DELAY_2 = 300;
const DELAY_3 = 1500;
const DELAY_4 = 7500;
const CAP = 21600;
const ATTEMPT_2 = 2;
const ATTEMPT_3 = 3;
const ATTEMPT_4 = 4;
const MS_PER_SECOND = 1000;
const EPOCH = 0;
const ONE_MINUTE_MS = 60_000;
const PAST_MS = 1_000;
const FUTURE_MS = 10_000;

describe('backoff', () => {
  it('croît de façon exponentielle à chaque échec', () => {
    expect(nextAttemptDelaySeconds(1)).toBe(DELAY_1);
    expect(nextAttemptDelaySeconds(ATTEMPT_2)).toBe(DELAY_2);
    expect(nextAttemptDelaySeconds(ATTEMPT_3)).toBe(DELAY_3);
    expect(nextAttemptDelaySeconds(ATTEMPT_4)).toBe(DELAY_4);
  });

  it('plafonne le délai (pas de report infini)', () => {
    const FAR = 99;
    expect(nextAttemptDelaySeconds(FAR)).toBe(CAP);
  });

  it('ne reporte rien sans échec', () => {
    expect(nextAttemptDelaySeconds(0)).toBe(EPOCH);
    const NEGATIVE = -3;
    expect(nextAttemptDelaySeconds(NEGATIVE)).toBe(EPOCH);
  });

  it('calcule une échéance ISO cohérente avec le délai', () => {
    expect(nextAttemptAt(1, EPOCH)).toBe(new Date(DELAY_1 * MS_PER_SECOND).toISOString());
    expect(Date.parse(nextAttemptAt(ATTEMPT_2, EPOCH))).toBe(DELAY_2 * MS_PER_SECOND);
  });

  it('considère une notification jamais tentée comme due', () => {
    expect(isDue(null, Date.now())).toBe(true);
  });

  it('considère une échéance passée comme due et une future comme non due', () => {
    const now = ONE_MINUTE_MS;
    expect(isDue(new Date(PAST_MS).toISOString(), now)).toBe(true);
    expect(isDue(new Date(FUTURE_MS + now).toISOString(), now)).toBe(false);
  });

  it('traite une échéance illisible comme due (fail-safe, pas de blocage)', () => {
    expect(isDue('pas-une-date', Date.now())).toBe(true);
  });
});

/**
 * The talk screen and the vote held out loud. After the last reveal the app shows who starts the
 * (spoken) clues, the clockwise turn order, an optional timer and two ways to vote; "We voted out loud"
 * opens a sheet where the host taps who the table voted out, or nobody, and REPORT_VOTE runs the same
 * outcome as the phone vote: the Guess screen for a caught Imposter, then Results, which say the vote was
 * held out loud and show no tally. Also: the timer running out, and a snapshot from a build that still
 * had the 'clues' phase resuming on the talk screen. On short phones: the vote buttons stay pinned in
 * view, the started timer is scrolled clear of them, its clock fits the ring, the sheet stays on screen
 * and its list scrolls by finger; and the second tap of a fast double tap never starts the timer, votes,
 * or gives up the caught Imposter's guess.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addPlayers,
  expectTalkScreen,
  finishWithGuess,
  gotoHome,
  holdDown,
  holdUp,
  openSetup,
  parseClock,
  PLAYERS,
  readCard,
  readRound,
  readSnapshot,
  reportVerbalVote,
  revealAllHold,
  seedSnapshot,
  setRevealMethod,
  startRound,
  verbalOption,
  voteOnPhone,
  waitForArmed,
} from './helpers';

/** The outcome persisted with the round (loosely typed: the specs read a few fields). */
async function readOutcome(page: Page): Promise<Record<string, unknown> | null> {
  return ((await readRound(page))?.outcome as Record<string, unknown> | null | undefined) ?? null;
}

test.describe('talk screen and the vote held out loud', () => {
  test('out loud, the table names the Imposter: Guess screen, then Results "voted out loud" with no tally', async ({ page }) => {
    test.setTimeout(120_000);

    await gotoHome(page);
    await openSetup(page);
    await setRevealMethod(page, 'hold');
    await addPlayers(page, PLAYERS);
    await startRound(page);
    const { word, imposter } = await revealAllHold(page, PLAYERS, { lookTwice: false });
    await expectTalkScreen(page, PLAYERS);

    // The sheet lists the whole table (with their characters) plus "Nobody"; nothing is preselected.
    await page.getByTestId('discussion-verbal').click();
    const sheet = page.getByTestId('verbal-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Who did the table vote out?');
    const options = sheet.getByTestId('verbal-opt');
    await expect(options).toHaveCount(PLAYERS.length);
    await expect(sheet.locator('[aria-checked="true"]')).toHaveCount(0);
    await expect(page.getByTestId('verbal-confirm')).toBeDisabled();
    await expect(page.getByTestId('verbal-confirm')).toHaveText('Confirm');
    const players = ((await readSnapshot(page))?.players ?? []) as Array<{ id: string; name: string; avatar: string }>;
    for (const p of players) {
      const opt = sheet.locator(`[data-testid="verbal-opt"][data-player-id="${p.id}"]`);
      await expect(opt).toContainText(p.name);
      await expect(opt.locator('svg[data-avatar]')).toHaveAttribute('data-avatar', p.avatar);
    }
    await expect(verbalOption(page, null)).toHaveText(/Nobody/);

    // Cancel and Escape close it without reporting anything; reopening starts with no selection.
    await verbalOption(page, imposter).click();
    await expect(page.getByTestId('verbal-confirm')).toBeEnabled();
    await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await page.getByTestId('discussion-verbal').click();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[aria-checked="true"]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    expect((await readSnapshot(page))?.phase).toBe('discussion');

    // Report the Imposter: caught, so they get their guess (the default rule), and miss.
    await reportVerbalVote(page, imposter, PLAYERS);
    const guess = page.getByTestId('guess-screen');
    await expect(guess).toBeVisible();
    await expect(guess).toContainText(imposter);
    await finishWithGuess(page, 'definitely not the word');

    const results = page.getByTestId('results-screen');
    await expect(page.getByTestId('results-banner')).toHaveAttribute('data-winner', 'table');
    await expect(page.getByTestId('results-winner')).toContainText(/table wins/);
    await expect(page.locator('.results__voted')).toHaveText(`${imposter} was voted out`);
    await expect(page.getByTestId('results-verbal')).toHaveText('The table voted out loud');
    await expect(results.locator('.tally')).toHaveCount(0);
    await expect(results.locator('.tally__row')).toHaveCount(0);
    await expect(page.getByTestId('results-word')).toHaveText(word);
    await expect(results).toContainText(`The Imposter was ${imposter}`);
    await expect(page.getByTestId('results-scoreboard')).toContainText('+1');

    const imposterId = players.find((p) => p.name === imposter)?.id;
    expect(await readOutcome(page)).toMatchObject({
      verbal: true,
      votedOutId: imposterId,
      tie: false,
      tally: {},
      imposterCaught: true,
      guessCorrect: false,
      winner: 'table',
    });
    expect((await readRound(page))?.votes).toEqual({});

    // The next round starts as usual.
    await page.getByTestId('results-next').click();
    await expect(page.getByTestId('pass-screen')).toBeVisible();
    await expect(page.getByTestId('pass-name')).toHaveText(PLAYERS[0]);
  });

  test('out loud, "Nobody / a tie": straight to Results, the Imposter survives and wins', async ({ page }) => {
    await seedSnapshot(page, talkSnapshot());
    expect(await expectTalkScreen(page, PLAYERS)).toBe('Bob');

    await reportVerbalVote(page, null, PLAYERS);
    const results = page.getByTestId('results-screen');
    await expect(results).toBeVisible();
    await expect(page.getByTestId('guess-screen')).toHaveCount(0);
    await expect(page.getByTestId('results-banner')).toHaveAttribute('data-winner', 'imposter');
    await expect(page.getByTestId('results-winner')).toContainText(/Imposter wins/);
    await expect(page.locator('.results__sub')).toHaveText('Nobody was voted out');
    await expect(page.locator('.results__voted')).toHaveText('Nobody was voted out');
    await expect(page.getByTestId('results-verbal')).toHaveText('The table voted out loud');
    await expect(results.locator('.tally')).toHaveCount(0);
    await expect(results).toContainText('The Imposter was Carol');
    await expect(page.getByTestId('results-scoreboard')).toContainText('+3');
    expect(await readOutcome(page)).toMatchObject({
      verbal: true,
      votedOutId: null,
      tie: true,
      imposterCaught: false,
      guessCorrect: null,
      winner: 'imposter',
      points: { p1: 0, p2: 0, p3: 3, p4: 0 },
    });
  });

  test('out loud, the wrong player: no guess, the Imposter wins', async ({ page }) => {
    await seedSnapshot(page, talkSnapshot());
    await expectTalkScreen(page, PLAYERS);

    await reportVerbalVote(page, 'Alice');
    await expect(page.getByTestId('results-screen')).toBeVisible();
    await expect(page.getByTestId('guess-screen')).toHaveCount(0);
    await expect(page.getByTestId('results-banner')).toHaveAttribute('data-winner', 'imposter');
    await expect(page.locator('.results__voted')).toHaveText('Alice was voted out');
    await expect(page.getByTestId('results-verbal')).toHaveText('The table voted out loud');
    await expect(page.getByTestId('results-screen').locator('.tally')).toHaveCount(0);
    expect(await readOutcome(page)).toMatchObject({ verbal: true, votedOutId: 'p1', tie: false, imposterCaught: false, winner: 'imposter' });
  });

  test('the timer runs out: "Time\'s up" at 0:00, survives a reload, and the vote is still open', async ({ page }) => {
    // Started 30 s ago with a 30 s timer: just ran out.
    await seedSnapshot(page, talkSnapshot({ discussionSeconds: 30, discussionEndsAt: Date.now() - 500 }));
    await expectTalkScreen(page, PLAYERS);
    const clock = page.getByTestId('discussion-clock');
    const timeUp = page.getByTestId('discussion-screen').getByRole('status');
    await expect(clock).toBeVisible();
    expect(parseClock(await clock.textContent())).toBe(0);
    await expect(timeUp).toHaveText("Time's up");
    await expect(page.getByTestId('discussion-timer-start')).toHaveCount(0);

    await page.reload();
    await expectTalkScreen(page, PLAYERS);
    await expect(clock).toBeVisible();
    expect(parseClock(await clock.textContent())).toBe(0);
    await expect(timeUp).toHaveText("Time's up");
    await expect(page.getByTestId('discussion-timer-start')).toHaveCount(0);
    await voteOnPhone(page);
    await expect(page.getByTestId('pass-name')).toHaveText(PLAYERS[0]);
  });

  test('a snapshot from a build with the old clue phase resumes on the talk screen', async ({ page }) => {
    await seedSnapshot(page, LEGACY_CLUES_SNAPSHOT);
    expect(await expectTalkScreen(page, PLAYERS)).toBe('Bob');
    expect((await readSnapshot(page))?.phase).toBe('discussion');
    // The round's 60 s timer is offered, idle (older snapshots had no discussionEndsAt).
    await expect(page.getByTestId('discussion-timer-start')).toContainText('1:00');
    expect((await readRound(page))?.discussionEndsAt).toBeNull();
    await voteOnPhone(page);
  });
});

/** The element's box in viewport coordinates (it must be rendered). */
async function box(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await locator.boundingBox();
  expect(b, 'element has a box').not.toBeNull();
  return b!;
}

/** Fully inside the viewport (nothing cut off at the bottom or the top). */
async function expectInViewport(page: Page, locator: Locator, what: string): Promise<void> {
  const b = await box(locator);
  const h = page.viewportSize()!.height;
  expect(b.y, `${what} top`).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height, `${what} bottom (viewport ${h})`).toBeLessThanOrEqual(h + 0.5);
}

/** Wait for the element's own animations (the sheet's rise) to finish. */
async function settled(locator: Locator): Promise<void> {
  await locator.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}

/** The centre of the element, in viewport coordinates. */
async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const b = await box(locator);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/**
 * The second tap of a fast double tap that lands on the next screen: tap `first`, then, well inside the
 * tap guard (TAP_GUARD_MS = 400), tap each of `seconds` as soon as it is on screen. Returns the time
 * from the first tap to the last.
 */
async function tapThenTap(page: Page, first: Locator, seconds: Locator[]): Promise<number> {
  const a = await centre(first);
  const t0 = Date.now();
  await page.touchscreen.tap(a.x, a.y);
  for (const second of seconds) {
    const b = await centre(second);
    await page.touchscreen.tap(b.x, b.y);
  }
  return Date.now() - t0;
}

/** A one-finger upward swipe inside `locator` (CDP touch events, as a phone sends them). */
async function swipeUp(page: Page, locator: Locator): Promise<void> {
  const b = await box(locator);
  const x = b.x + b.width / 2;
  const from = b.y + b.height - 12;
  const to = b.y + 12;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + ((to - from) * i) / 10 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test.describe('talk screen on a short phone (390x664, a phone browser with its toolbars)', () => {
  test.use({ viewport: { width: 390, height: 664 } });

  test('ten players: the vote buttons stay pinned in view, the started timer scrolls clear of them, the clock fits its ring', async ({ page }) => {
    await seedSnapshot(page, talkSnapshot({ players: 10 }));
    await expectTalkScreen(page, TALK_PLAYERS.map((p) => p.name));
    const vote = page.getByTestId('discussion-vote');
    const verbal = page.getByTestId('discussion-verbal');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectInViewport(page, vote, 'Vote on the phone');
    await expectInViewport(page, verbal, 'We voted out loud');

    await page.getByTestId('discussion-timer-start').click();
    const ring = page.locator('.discussion__ring');
    await expect(ring).toBeVisible();
    // Brought up from under the pinned buttons (smooth scroll: wait for it to settle).
    await expect
      .poll(async () => (await box(ring)).y + (await box(ring)).height - (await box(page.locator('.talk__actions'))).y)
      .toBeLessThanOrEqual(0.5);
    await expectInViewport(page, vote, 'Vote on the phone');
    await expectInViewport(page, verbal, 'We voted out loud');

    // The digits sit inside the ring's stroke (104px ring, 8px stroke: an 88px hole).
    const clock = page.getByTestId('discussion-clock');
    expect(parseClock(await clock.textContent())).toBeGreaterThan(50);
    const ringBox = await box(ring);
    const clockBox = await box(clock);
    expect(clockBox.width, `clock ${clockBox.width}px in a ${ringBox.width}px ring`).toBeLessThanOrEqual(ringBox.width - 2 * 8 - 8);
    expect(clockBox.x).toBeGreaterThan(ringBox.x + 8);
    expect(clockBox.x + clockBox.width).toBeLessThan(ringBox.x + ringBox.width - 8);

    // Scrolled back to the top, the buttons are still there; the sheet opens on screen, not below it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectInViewport(page, verbal, 'We voted out loud');
    await verbal.click();
    await expect(page.getByTestId('verbal-sheet')).toBeVisible();
    await settled(page.getByTestId('verbal-sheet'));
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expectInViewport(page, page.getByTestId('verbal-sheet'), 'verbal sheet');
    await expectInViewport(page, page.getByTestId('verbal-confirm'), 'Confirm');
  });

  test('the second tap of a double tap on the last "Got it, pass" neither starts the timer nor votes', async ({ page }) => {
    await seedSnapshot(page, talkSnapshot({ phase: 'reveal' }));
    await expect(page.getByTestId('pass-name')).toHaveText('Dan');
    await waitForArmed(page);
    await holdDown(page);
    await readCard(page);
    await holdUp(page);
    const pass = page.getByTestId('reveal-pass');
    await expect(pass).toBeEnabled();

    // Where it lands depends on the phone's height: "Start timer" or a vote button. Try both.
    const startTimer = page.getByTestId('discussion-timer-start');
    const elapsed = await tapThenTap(page, pass, [startTimer, page.getByTestId('discussion-vote')]);
    expect(elapsed, 'both taps inside the guard').toBeLessThan(400);
    await expect(page.getByTestId('discussion-screen')).toBeVisible();
    await page.waitForTimeout(600);
    expect((await readSnapshot(page))?.phase).toBe('discussion');
    expect((await readRound(page))?.discussionEndsAt).toBeNull();
    await expect(page.getByTestId('discussion-clock')).toHaveCount(0);
    // Afterwards the timer starts as usual.
    await expect(startTimer).toBeEnabled();
    await startTimer.click();
    await expect(page.getByTestId('discussion-clock')).toBeVisible();
  });

  test('a double tap on the verbal vote\'s Confirm does not give up the caught Imposter\'s guess', async ({ page }) => {
    await seedSnapshot(page, talkSnapshot({ players: 5 }));
    await expectTalkScreen(page, TALK_PLAYERS.slice(0, 5).map((p) => p.name));
    await page.getByTestId('discussion-verbal').click();
    await settled(page.getByTestId('verbal-sheet'));
    await verbalOption(page, 'Carol').click();
    const confirm = page.getByTestId('verbal-confirm');
    await expect(confirm).toBeEnabled();

    const giveUp = page.getByTestId('guess-giveup');
    const elapsed = await tapThenTap(page, confirm, [giveUp]);
    expect(elapsed, 'both taps inside the guard').toBeLessThan(400);
    const guess = page.getByTestId('guess-screen');
    await expect(guess).toBeVisible();
    await page.waitForTimeout(600);
    await expect(guess).toBeVisible();
    expect((await readSnapshot(page))?.phase).toBe('guess');
    expect((await readRound(page))?.guess).toBeNull();
    // After the guard the guess goes through as usual.
    await finishWithGuess(page, 'Penguin');
    await expect(page.getByTestId('results-banner')).toHaveAttribute('data-winner', 'imposter');
  });
});

test.describe('the verbal-vote sheet on a small phone (375x560, iPhone SE / mini in a browser)', () => {
  test.use({ viewport: { width: 375, height: 560 } });

  test('its list scrolls by finger, so the last players and "Nobody / a tie" can be reached', async ({ page }) => {
    await seedSnapshot(page, talkSnapshot({ players: 6 }));
    await expectTalkScreen(page, TALK_PLAYERS.slice(0, 6).map((p) => p.name));
    await page.getByTestId('discussion-verbal').click();
    const sheet = page.getByTestId('verbal-sheet');
    await expect(sheet).toBeVisible();
    await settled(sheet);
    await expectInViewport(page, page.getByTestId('verbal-confirm'), 'Confirm');

    const list = sheet.locator('.verbal-sheet__opts');
    const nobody = page.getByTestId('verbal-nobody');
    const listBox = await box(list);
    expect((await box(nobody)).y, '"Nobody" starts below the visible part of the list').toBeGreaterThan(listBox.y + listBox.height);

    await swipeUp(page, list);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect
      .poll(async () => {
        const n = await box(nobody);
        return n.y + n.height <= listBox.y + listBox.height + 0.5 && n.y >= listBox.y - 0.5;
      })
      .toBe(true);
    await nobody.click();
    await expect(nobody).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('verbal-confirm').click();
    await expect(page.getByTestId('results-screen')).toBeVisible();
    await expect(page.locator('.results__voted')).toHaveText('Nobody was voted out');
  });
});

/**
 * Round 1 in English (hold mode) on the talk screen: everyone has seen their card; Bob starts, Carol is
 * the Imposter. `players` takes the first 4-10 of the table below; `phase: 'reveal'` stops at the last
 * player's reveal instead.
 */
const TALK_PLAYERS = [
  { id: 'p1', name: 'Alice', avatar: 'glow' },
  { id: 'p2', name: 'Bob', avatar: 'hoop' },
  { id: 'p3', name: 'Carol', avatar: 'fig' },
  { id: 'p4', name: 'Dan', avatar: 'jet' },
  { id: 'p5', name: 'Eve', avatar: 'bean' },
  { id: 'p6', name: 'Frank', avatar: 'bolt' },
  { id: 'p7', name: 'Grace', avatar: 'bubble' },
  { id: 'p8', name: 'Heidi', avatar: 'cloud' },
  { id: 'p9', name: 'Ivan', avatar: 'dot' },
  { id: 'p10', name: 'Judy', avatar: 'echo' },
];

function talkSnapshot({
  discussionSeconds = 60,
  discussionEndsAt = null as number | null,
  players = 4,
  phase = 'discussion' as 'discussion' | 'reveal',
} = {}) {
  const table = TALK_PLAYERS.slice(0, players);
  const order = table.map((p) => p.id);
  return {
    version: 1,
    phase,
    players: table,
    settings: {
      language: 'en',
      wordLanguage: 'auto',
      categoryId: 'animals',
      imposterCount: 1,
      discussionSeconds,
      imposterSeesCategory: true,
      imposterGuess: true,
      revealMethod: 'hold',
      difficulty: 'normal',
      penalty: 'off',
      sounds: false,
    },
    scores: Object.fromEntries(order.map((id) => [id, 0])),
    round: {
      number: 1,
      word: { word: 'Penguin', category: 'animals', difficulty: 1, aliases: [] },
      categoryId: 'animals',
      categoryName: 'Animals',
      order,
      imposterIds: ['p3'],
      starterId: 'p2',
      config: { discussionSeconds, imposterSeesCategory: true, imposterGuess: true, penalty: 'off' },
      revealIndex: order.length - 1,
      voteIndex: 0,
      votes: {},
      guess: null,
      outcome: null,
      discussionEndsAt,
    },
    history: [],
    usedWords: ['en:animals:Penguin'],
    benched: [],
  };
}

/** As written by the clue-stepper build: phase 'clues', clue-round fields, no discussionEndsAt yet. */
const LEGACY_CLUES_SNAPSHOT = (() => {
  const s = talkSnapshot();
  const round: Record<string, unknown> = { ...s.round, config: { ...s.round.config, clueRounds: 2 }, clueRound: 1, clueTurn: 2 };
  delete round.discussionEndsAt;
  return { ...s, phase: 'clues', settings: { ...s.settings, clueRounds: 2 }, round };
})();

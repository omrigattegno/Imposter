/**
 * Hebrew: RTL document, Hebrew UI on Home / How to play / Setup, a Hebrew word on the reveal card, the
 * talk screen in Hebrew (turn order laid out right to left) and a vote held out loud reported in Hebrew,
 * interpolated names wrapped in bidi isolates, the "Continue (round n)" flow between rounds of an
 * evening, and platform Back popping the in-app screen stack instead of leaving the app.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  addPlayers,
  expectCardHidden,
  expectTalkScreen,
  gotoHome,
  HEBREW,
  holdDown,
  holdUp,
  openSetup,
  passReveal,
  PLAYERS_HE,
  readCard,
  readSnapshot,
  reportVerbalVote,
  seedSnapshot,
  setLanguage,
  setRevealMethod,
  startRound,
  verbalOption,
  waitForArmed,
} from './helpers';

/** First-strong isolate marks translate() puts around string params in Hebrew sentences. */
const FSI = '⁨';
const PDI = '⁩';

test.describe('Hebrew', () => {
  test('switches the document to RTL Hebrew, renders a Hebrew card and the talk screen in Hebrew', async ({ page }) => {
    test.setTimeout(120_000);

    await gotoHome(page);
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await setLanguage(page, 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.getByTestId('home-play')).toHaveText(HEBREW);
    await expect(page.getByTestId('home-howto')).toHaveText(HEBREW);

    // How to play in Hebrew.
    await page.getByTestId('home-howto').click();
    await expect(page.getByTestId('howto-screen')).toBeVisible();
    await expect(page.getByTestId('howto-screen')).toContainText(HEBREW);
    await expect(page.getByTestId('howto-screen').locator('.howto__step')).toHaveCount(6);
    await expect(page.getByTestId('howto-done')).toHaveText(HEBREW);
    await page.getByTestId('howto-done').click();
    await expect(page.getByTestId('home-screen')).toBeVisible();

    // Setup in Hebrew, then a hold-mode round.
    await openSetup(page);
    await expect(page.getByTestId('setup-screen')).toContainText(HEBREW);
    await expect(page.getByTestId('setup-start')).toHaveText(HEBREW);
    await expect(page.getByTestId('setup-name-input')).toHaveAttribute('placeholder', HEBREW);
    await setRevealMethod(page, 'hold');
    await addPlayers(page, PLAYERS_HE);
    await startRound(page);

    // The pass screen names the player inside a Hebrew sentence (bidi-isolated, still matched by text).
    const pass = page.getByTestId('pass-screen');
    await expect(page.getByTestId('pass-name')).toHaveText(PLAYERS_HE[0]);
    await expect(pass).toContainText(HEBREW);
    expect(await pass.getAttribute('aria-label')).toContain(`${FSI}${PLAYERS_HE[0]}${PDI}`);
    await waitForArmed(page);
    await expectCardHidden(page);
    await holdDown(page);
    const card = await readCard(page);
    expect(card.text).toMatch(HEBREW);
    await holdUp(page);
    await expectCardHidden(page);
    await passReveal(page);

    // The rest of the table looks and passes the phone on; then the talk screen, in Hebrew.
    for (const name of PLAYERS_HE.slice(1)) {
      await expect(page.getByTestId('pass-name')).toHaveText(name);
      await waitForArmed(page);
      await holdDown(page);
      expect((await readCard(page)).text).toMatch(HEBREW);
      await holdUp(page);
      await expectCardHidden(page);
      await passReveal(page);
    }
    await expectTalkHebrew(page, await expectTalkScreen(page, PLAYERS_HE));

    // The settings persist: a reload keeps Hebrew and RTL, and the round resumes on the talk screen.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expectTalkHebrew(page, await expectTalkScreen(page, PLAYERS_HE));
  });

  test('a vote held out loud, reported in Hebrew: Guess, then Results without a tally', async ({ page }) => {
    await seedSnapshot(page, HE_TALK_SNAPSHOT);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const starter = await expectTalkScreen(page, PLAYERS_HE);
    expect(starter).toBe(PLAYERS_HE[1]);
    await expectTalkHebrew(page, starter);

    // RTL: the turn order reads right to left, so the starter's seat is the right-most of the row.
    const seats = page.locator('.turn-seat');
    await expect(seats).toHaveCount(PLAYERS_HE.length);
    const first = await seats.nth(0).boundingBox();
    const second = await seats.nth(1).boundingBox();
    expect(first && second && first.x > second.x, `seat boxes ${JSON.stringify([first, second])}`).toBe(true);

    // The sheet is in Hebrew too (title, hint, "nobody", buttons).
    await page.getByTestId('discussion-verbal').click();
    const sheet = page.getByTestId('verbal-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading')).toHaveText('את מי השולחן הדיח?');
    await expect(verbalOption(page, null)).toHaveText(HEBREW);
    await expect(page.getByTestId('verbal-confirm')).toHaveText('אישור');
    await sheet.getByRole('button', { name: 'ביטול', exact: true }).click();
    await expect(sheet).toHaveCount(0);

    // The table voted out loud for נועה, the Imposter: she gets her guess, then the table wins.
    await reportVerbalVote(page, HE_TALK_IMPOSTER, PLAYERS_HE);
    const guess = page.getByTestId('guess-screen');
    await expect(guess).toBeVisible();
    await expect(guess).toContainText(HEBREW);
    await expect(guess).toContainText(HE_TALK_IMPOSTER);
    await page.getByTestId('guess-giveup').click();

    const results = page.getByTestId('results-screen');
    await expect(results).toBeVisible();
    await expect(page.getByTestId('results-banner')).toHaveAttribute('data-winner', 'table');
    await expect(page.getByTestId('results-winner')).toHaveText(HEBREW);
    const voted = page.locator('.results__voted');
    await expect(voted).toContainText('הצביעו נגד');
    expect(await voted.textContent()).toContain(`${FSI}${HE_TALK_IMPOSTER}${PDI}`);
    await expect(page.getByTestId('results-verbal')).toHaveText('השולחן הצביע בעל פה');
    await expect(results.locator('.tally')).toHaveCount(0);
    const outcome = ((await readSnapshot(page))?.round as { outcome?: Record<string, unknown> } | null)?.outcome;
    expect(outcome).toMatchObject({ verbal: true, votedOutId: 'p3', imposterCaught: true, winner: 'table' });
  });

  test('How to play renders in English too', async ({ page }) => {
    await gotoHome(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByTestId('home-howto').click();
    const howto = page.getByTestId('howto-screen');
    await expect(howto).toBeVisible();
    await expect(howto).toContainText('How to play');
    await expect(howto).toContainText('Lift to reveal');
    await expect(howto.locator('.howto__step')).toHaveCount(6);
    await expect(howto).not.toContainText(HEBREW);
    await expect(page.getByTestId('howto-done')).toHaveText('Got it');
    await page.getByTestId('howto-done').click();
    await expect(page.getByTestId('home-screen')).toBeVisible();
  });

  test('Results -> Players -> Home offers "Continue (round n)"; New game clears the evening', async ({ page }) => {
    await seedSnapshot(page, HE_RESULTS_SNAPSHOT);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const results = page.getByTestId('results-screen');
    await expect(results).toBeVisible();
    await expect(page.getByTestId('results-winner')).toHaveText(HEBREW);
    await expect(page.getByTestId('results-word')).toHaveText(HE_WORD);
    // Names interpolated into Hebrew sentences are wrapped in first-strong isolates and still readable.
    await expect(results).toContainText(HE_IMPOSTER);
    expect(await page.locator('.results__imposters').textContent()).toContain(`${FSI}${HE_IMPOSTER}${PDI}`);

    // Platform Back from Settings opened on Results returns to Results.
    await page.getByTestId('results-settings').click();
    await expect(page.getByTestId('settings-screen')).toBeVisible();
    await page.goBack();
    await expect(results).toBeVisible();

    // Players (EDIT_PLAYERS) keeps the scores: Setup is titled "Round 2" and Home offers to continue.
    await page.getByTestId('results-players').click();
    const setup = page.getByTestId('setup-screen');
    await expect(setup).toBeVisible();
    await expect(setup).toContainText('סיבוב 2');
    for (const name of PLAYERS_HE) await expect(page.locator('.prow__name', { hasText: name })).toBeVisible();

    await page.getByTestId('setup-back').click();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    const cont = page.getByTestId('home-continue');
    await expect(cont).toBeVisible();
    await expect(cont).toHaveText(HEBREW);
    await expect(cont).toContainText('2');
    await expect(page.getByTestId('home-play')).toHaveCount(0);
    await expect(page.getByTestId('home-resume')).toHaveCount(0);
    await cont.click();
    await expect(setup).toBeVisible();
    await expect(setup).toContainText('סיבוב 2');

    // New game (confirmed) clears scores and history: Home is back to plain Play.
    await page.getByTestId('setup-back').click();
    await page.getByTestId('home-new-game').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(HEBREW);
    await dialog.getByRole('button', { name: 'משחק חדש', exact: true }).click();
    await expect(setup).toBeVisible();
    await expect(setup).not.toContainText('סיבוב 2');
    await page.getByTestId('setup-back').click();
    await expect(page.getByTestId('home-play')).toBeVisible();
    await expect(page.getByTestId('home-continue')).toHaveCount(0);
  });

  test('platform Back pops the in-app screen stack instead of leaving the app', async ({ page }) => {
    await gotoHome(page);
    await setLanguage(page, 'he');
    await openSetup(page);
    const url = page.url();
    await page.getByTestId('setup-settings').click();
    await expect(page.getByTestId('settings-screen')).toBeVisible();
    await expect.poll(() => guardArmed(page)).toBe(true);

    await page.goBack();
    await expect(page.getByTestId('setup-screen')).toBeVisible();
    expect(page.url()).toBe(url);
    await expect.poll(() => guardArmed(page)).toBe(true); // re-armed: Home is still below Setup

    await page.goBack();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    expect(page.url()).toBe(url);
    // At the root nothing is pushed, so the next Back leaves the app as the platform intends.
    await expect.poll(() => guardArmed(page)).toBe(false);
  });
});

/** The talk screen's own texts are Hebrew: the starter line, both vote buttons and the timer button. */
async function expectTalkHebrew(page: Page, starter: string): Promise<void> {
  const talk = page.getByTestId('discussion-screen');
  await expect(page.getByTestId('talk-starter')).toHaveText(starter);
  await expect(talk).toContainText('מתחילים עם');
  await expect(talk.locator('.bubble')).toHaveText('רמזים בקול, עם כיוון השעון. אחר כך דנים מי המתחזה.');
  await expect(talk.locator('.turn-list')).toHaveAttribute('aria-label', HEBREW);
  await expect(page.getByTestId('discussion-vote')).toHaveText('להצביע בטלפון');
  await expect(page.getByTestId('discussion-verbal')).toHaveText('הצבענו בעל פה');
  await expect(page.getByTestId('discussion-timer-start')).toHaveText(HEBREW);
  await expect(talk).not.toContainText(/Vote|Start|clockwise/i);
}

/** Whether the current history entry is the nav guard (nav.tsx pushes { imposterNav: true }). */
function guardArmed(page: Page): Promise<boolean> {
  return page.evaluate(() => (window.history.state as { imposterNav?: boolean } | null)?.imposterNav === true);
}

/** Round 1 just finished in Hebrew (hold mode): the table caught נועה, who guessed wrong. */
const HE_PLAYERS = PLAYERS_HE.map((name, i) => ({ id: `p${i + 1}`, name }));
const HE_IMPOSTER = PLAYERS_HE[2];
const HE_WORD = 'רופא שיניים';
const HE_RESULTS_SNAPSHOT = {
  version: 1,
  phase: 'results',
  players: HE_PLAYERS,
  settings: {
    language: 'he',
    categoryId: 'professions',
    imposterCount: 1,
    discussionSeconds: 60,
    imposterSeesCategory: true,
    imposterGuess: true,
    revealMethod: 'hold',
    difficulty: 'normal',
    penalty: 'off',
  },
  scores: { p1: 1, p2: 1, p3: 0, p4: 1 },
  round: {
    number: 1,
    word: { word: HE_WORD, category: 'professions', difficulty: 1, aliases: [] },
    categoryId: 'professions',
    categoryName: 'מקצועות',
    order: ['p1', 'p2', 'p3', 'p4'],
    imposterIds: ['p3'],
    starterId: 'p2',
    config: { discussionSeconds: 60, imposterSeesCategory: true, imposterGuess: true, penalty: 'off' },
    revealIndex: 3,
    voteIndex: 3,
    votes: { p1: 'p3', p2: 'p3', p3: 'p1', p4: 'p3' },
    guess: 'וטרינר',
    outcome: {
      tally: { p3: 3, p1: 1 },
      votedOutId: 'p3',
      tie: false,
      imposterCaught: true,
      guessCorrect: false,
      winner: 'table',
      points: { p1: 1, p2: 1, p3: 0, p4: 1 },
    },
    discussionEndsAt: null,
  },
  history: [{ number: 1, word: HE_WORD, categoryId: 'professions', imposterIds: ['p3'], winner: 'table' }],
  usedWords: [`he:professions:${HE_WORD}`],
};

/** Round 1 in Hebrew on the talk screen (everyone has seen their card); יוסי starts, נועה is the Imposter. */
const HE_TALK_IMPOSTER = PLAYERS_HE[2];
const HE_TALK_SNAPSHOT = {
  ...HE_RESULTS_SNAPSHOT,
  phase: 'discussion',
  scores: { p1: 0, p2: 0, p3: 0, p4: 0 },
  round: {
    ...HE_RESULTS_SNAPSHOT.round,
    voteIndex: 0,
    votes: {},
    guess: null,
    outcome: null,
    discussionEndsAt: null,
  },
  history: [],
};

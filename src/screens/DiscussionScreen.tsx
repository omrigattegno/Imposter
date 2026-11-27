/**
 * Talk screen, right after everyone has seen their role. Clues and the discussion happen out loud:
 * the screen shows who starts (going clockwise, with the turn order), an optional discussion timer the
 * table can start, and the two ways to vote: privately on the phone (DISCUSSION_DONE -> vote phase), or
 * out loud, with the host reporting who was voted out (REPORT_VOTE from VerbalVoteSheet).
 *
 * The two vote buttons sit in a footer pinned to the bottom of the screen, so they stay in reach when a
 * big table's turn order or the running timer makes the content taller than a short phone.
 *
 * The timer's deadline lives in the round (round.discussionEndsAt, set once by DISCUSSION_START when
 * someone taps "Start timer") so a reload, a remount or another window resumes the countdown.
 */
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../avatars';
import { Button } from '../components/Button';
import { GameMenu } from '../components/GameMenu';
import { TopBar } from '../components/TopBar';
import { useAvatars } from '../components/game/avatarOf';
import { Ring } from '../components/game/Ring';
import { SpeechBubble } from '../components/game/SpeechBubble';
import { TurnOrder, type TurnOrderItem } from '../components/game/TurnOrder';
import { VerbalVoteSheet } from '../components/game/VerbalVoteSheet';
import { formatClock, useCountdown } from '../components/game/useCountdown';
import { DISCUSSION_BEEP_AT_SECONDS } from '../game/constants';
import { clueOrder, playerById, playerName } from '../game/engine';
import { useGame } from '../game/store';
import { useTapGuard } from '../hooks/useTapGuard';
import { useT } from '../i18n';
import { beep, unlockAudio, vibrate } from '../lib/audio';
import '../styles/game.css';

export function DiscussionScreen() {
  const t = useT();
  const { state, dispatch } = useGame();
  const avatarOf = useAvatars();
  // Absorbs the second tap of a double tap on the last "Got it, pass": depending on the phone's height
  // it lands on a vote button (pinned to the bottom, like "Got it, pass") or on "Start timer", so all
  // three are disabled for a moment after the screen mounts.
  const [guarded] = useTapGuard();
  const [sheetOpen, setSheetOpen] = useState(false);
  const round = state.round;
  if (!round) return null;

  const starter = playerById(state, round.starterId);
  const order = clueOrder(round);
  const items: TurnOrderItem[] = order.map((id, i) => ({
    id,
    name: playerName(state, id),
    avatar: avatarOf(id),
    status: i === 0 ? 'current' : 'todo',
  }));
  const timerSeconds = round.config.discussionSeconds;

  const onVotePhone = () => {
    unlockAudio();
    dispatch({ type: 'DISCUSSION_DONE' });
  };

  return (
    <main className="screen discussion-screen talk anim-screen-enter" data-testid="discussion-screen">
      <TopBar title={t('common.round', { n: round.number })} trailing={<GameMenu />} />

      <div className="game-stack talk__body">
        <section className="clues__stage" aria-live="polite">
          <div className="clues__scene">
            <SpeechBubble className="clues__bubble">{t('talk.hint')}</SpeechBubble>
            <div className="clues__avatar talk__avatar anim-pop-in">
              <Avatar id={avatarOf(round.starterId)} size={88} mood="happy" animate="bob" />
            </div>
          </div>
          <div className="clues__speaker-label">{t('talk.starts')}</div>
          <h2 className="clues__speaker-name" data-testid="talk-starter">
            {starter?.name ?? ''}
          </h2>
        </section>

        <TurnOrder items={items} />

        {timerSeconds > 0 && <DiscussionTimer seconds={timerSeconds} guarded={guarded} />}
      </div>

      <div className="game-actions talk__actions">
        <Button
          variant="primary"
          size="xl"
          block
          className={guarded ? 'is-guarded' : ''}
          disabled={guarded}
          data-testid="discussion-vote"
          onClick={onVotePhone}
        >
          {t('talk.votePhone')}
        </Button>
        <Button
          variant="secondary"
          size="l"
          block
          className={guarded ? 'is-guarded' : ''}
          disabled={guarded}
          data-testid="discussion-verbal"
          onClick={() => setSheetOpen(true)}
        >
          {t('talk.voteVerbal')}
        </Button>
      </div>

      <VerbalVoteSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </main>
  );
}

/** Optional timer: idle until someone taps Start; then a ring countdown with the 10 s beep and end beep. */
function DiscussionTimer({ seconds, guarded }: { seconds: number; guarded: boolean }) {
  const t = useT();
  const { state, dispatch } = useGame();
  const endsAt = state.round?.discussionEndsAt ?? null;
  const totalMs = seconds * 1000;
  const boxRef = useRef<HTMLDivElement>(null);

  const start = () => {
    if (guarded) return;
    unlockAudio();
    dispatch({ type: 'DISCUSSION_START', endsAt: Date.now() + totalMs });
    // The ring is taller than the button it replaces: on a short phone with a big table, bring it up
    // from under the pinned vote buttons (the box's scroll-margin keeps it clear of them).
    requestAnimationFrame(() => boxRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
  };

  return (
    <div className="talk__timer" ref={boxRef}>
      {endsAt === null ? (
        <Button
          variant="ghost"
          className={guarded ? 'is-guarded' : ''}
          disabled={guarded}
          data-testid="discussion-timer-start"
          onClick={start}
        >
          {t('talk.startTimer', { time: formatClock(seconds) })}
        </Button>
      ) : (
        <RunningTimer endsAt={endsAt} totalMs={totalMs} />
      )}
    </div>
  );
}

function RunningTimer({ endsAt, totalMs }: { endsAt: number; totalMs: number }) {
  const t = useT();
  const remaining = useCountdown(endsAt, 200);
  // A timer that already ran out before this mount (reload, remount) must not beep again.
  const warnedRef = useRef(remaining <= DISCUSSION_BEEP_AT_SECONDS * 1000);
  const endedRef = useRef(remaining <= 0);
  useEffect(() => {
    if (!warnedRef.current && remaining > 0 && remaining <= DISCUSSION_BEEP_AT_SECONDS * 1000) {
      warnedRef.current = true;
      beep('tick');
      vibrate(80);
    }
    if (!endedRef.current && remaining <= 0) {
      endedRef.current = true;
      beep('end');
      vibrate([120, 60, 120]);
    }
  }, [remaining]);

  const done = remaining <= 0;
  const secondsLeft = Math.ceil(remaining / 1000);
  const clock = formatClock(secondsLeft);
  const lastSeconds = !done && secondsLeft <= DISCUSSION_BEEP_AT_SECONDS;
  return (
    <>
      <Ring
        fraction={remaining / totalMs}
        size={104}
        stroke={8}
        danger={secondsLeft <= DISCUSSION_BEEP_AT_SECONDS}
        className={`discussion__ring ${done ? 'is-done' : ''} ${lastSeconds ? 'anim-pulse' : ''}`.trim()}
        ariaLabel={done ? t('discussion.timeUp') : t('discussion.remaining', { time: clock })}
      >
        <span className="tabular" aria-hidden="true" data-testid="discussion-clock">
          {clock}
        </span>
      </Ring>
      {done && (
        <p className="discussion__timeup" role="status">
          {t('discussion.timeUp')}
        </p>
      )}
    </>
  );
}

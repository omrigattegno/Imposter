/**
 * Guess: the caught Imposter (guessingImposter) types one guess at the secret word, under their own
 * shocked, unmasked-to-be avatar and a "Caught!" sticker.
 * Submit -> SUBMIT_GUESS {guess}; "I give up" -> SUBMIT_GUESS {guess: ''}.
 * Both buttons are tap-guarded: the screen opens from the last "Lock vote and pass" or the verbal
 * vote's confirm, and the second tap of a double tap there must not give up the guess.
 */
import { useState, type FormEvent } from 'react';
import { Avatar } from '../avatars';
import { Button } from '../components/Button';
import { GameMenu } from '../components/GameMenu';
import { TopBar } from '../components/TopBar';
import { useAvatars } from '../components/game/avatarOf';
import { guessingImposter } from '../game/engine';
import { useGame } from '../game/store';
import { useTapGuard } from '../hooks/useTapGuard';
import { useT } from '../i18n';
import '../styles/game.css';

export function GuessScreen() {
  const t = useT();
  const { state, dispatch } = useGame();
  const avatarOf = useAvatars();
  const [guess, setGuess] = useState('');
  const [guarded] = useTapGuard();
  const round = state.round;
  const imposter = guessingImposter(state);
  if (!round || !imposter) return null;

  const trimmed = guess.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || guarded) return;
    dispatch({ type: 'SUBMIT_GUESS', guess: trimmed });
  };

  const giveUp = () => {
    if (!guarded) dispatch({ type: 'SUBMIT_GUESS', guess: '' });
  };

  return (
    <main className="screen guess anim-screen-enter" data-testid="guess-screen">
      <TopBar title={t('common.round', { n: round.number })} trailing={<GameMenu />} />
      <div className="game-stack">
        <div className="guess__hero">
          <div className="guess__avatar anim-shake anim-delay-2">
            <div className="anim-pop-in">
              <Avatar id={avatarOf(imposter.id)} size={128} mood="shocked" />
            </div>
          </div>
          <h2 className="guess__title anim-bounce-in anim-delay-2">{t('guess.title')}</h2>
        </div>
        <p className="guess__prompt">{t('guess.prompt', { name: imposter.name })}</p>
        {round.config.imposterSeesCategory ? (
          <p className="guess__category" data-testid="guess-category">
            {t('guess.category', { name: round.categoryName })}
          </p>
        ) : (
          // The frozen round rule hides the category here too: the guess is where it matters most.
          <p className="guess__category" data-testid="guess-category-hidden">
            {t('reveal.categoryHidden')}
          </p>
        )}

        <form className="guess__form" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="guess-input">
            {t('guess.label')}
          </label>
          <input
            id="guess-input"
            data-testid="guess-input"
            className="guess__input"
            type="text"
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder={t('guess.placeholder')}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            inputMode="text"
            dir="auto"
            maxLength={60}
          />
          <Button
            type="submit"
            variant="primary"
            size="xl"
            block
            className={guarded && trimmed ? 'is-guarded' : ''}
            data-testid="guess-submit"
            disabled={!trimmed || guarded}
          >
            {t('guess.submit')}
          </Button>
          <Button
            variant="ghost"
            size="l"
            block
            className={guarded ? 'is-guarded' : ''}
            data-testid="guess-giveup"
            disabled={guarded}
            onClick={giveUp}
          >
            {t('guess.giveUp')}
          </Button>
        </form>
      </div>
    </main>
  );
}

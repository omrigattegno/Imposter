/**
 * Bottom sheet for a vote held out loud: the host taps who the table voted out (or "Nobody / tie")
 * and confirms; REPORT_VOTE then runs the same outcome as the phone vote (guess or results).
 * Markup reuses the confirm sheet (Modal.css) and the ballot option styles; the option list scrolls
 * (by finger too: see .verbal-sheet__opts) when the table does not fit a short phone.
 * Confirm reports once per opening; the second tap of a double tap then lands on the next screen,
 * whose buttons have their own tap guard (GuessScreen).
 */
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../../avatars';
import { useGame } from '../../game/store';
import { useT } from '../../i18n';
import { Button } from '../Button';
import '../Modal.css';
import '../../styles/game.css';
import { useAvatars } from './avatarOf';
import { IconCheck } from './icons';

const NOBODY = '__nobody__';

export function VerbalVoteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const { state, dispatch } = useGame();
  const avatarOf = useAvatars();
  const [selected, setSelected] = useState<string | null>(null);
  const confirmedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      return;
    }
    confirmedRef.current = false;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const round = state.round;
  if (!open || !round) return null;
  const players = round.order.map((id) => state.players.find((p) => p.id === id)).filter((p) => !!p);

  const confirm = () => {
    if (selected === null || confirmedRef.current) return;
    confirmedRef.current = true;
    dispatch({ type: 'REPORT_VOTE', votedOutId: selected === NOBODY ? null : selected });
    onClose();
  };

  const option = (id: string, label: string, face: React.ReactNode, testId: string) => {
    const isSelected = selected === id;
    return (
      <button
        type="button"
        key={id}
        role="radio"
        aria-checked={isSelected}
        className={`ballot__opt ${isSelected ? 'is-selected' : ''}`.trim()}
        data-testid={testId}
        data-player-id={id === NOBODY ? undefined : id}
        onClick={() => setSelected(id)}
      >
        <span className="ballot__opt-face">
          {face}
          <span className="ballot__opt-check" aria-hidden="true">
            <IconCheck />
          </span>
        </span>
        <span className="ballot__opt-name">{label}</span>
      </button>
    );
  };

  return (
    <div className="modal__backdrop" onClick={onClose} role="presentation">
      <div
        className="modal verbal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="verbal-title"
        data-testid="verbal-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="modal__title" id="verbal-title">
          {t('verbal.title')}
        </h2>
        <p className="modal__body verbal-sheet__hint">{t('verbal.hint')}</p>
        <div
          className={`ballot__opts ${players.length > 6 ? 'ballot__opts--two' : ''} verbal-sheet__opts`.trim()}
          role="radiogroup"
          aria-labelledby="verbal-title"
        >
          {players.map((p) => option(p.id, p.name, <Avatar id={avatarOf(p.id)} size={40} mood={selected === p.id ? 'shocked' : 'idle'} />, 'verbal-opt'))}
          {option(NOBODY, t('verbal.nobody'), <span className="verbal-sheet__nobody" aria-hidden="true">🤷</span>, 'verbal-nobody')}
        </div>
        <div className="modal__actions">
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" disabled={selected === null} data-testid="verbal-confirm" onClick={confirm}>
            {t('verbal.confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}

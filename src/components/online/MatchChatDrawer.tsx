import { FormEvent, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Button } from '../ui';

export interface ChatLine {
  id: string;
  sender: string;
  text: string;
}

interface Props {
  lines: ChatLine[];
  draft: string;
  onDraft: (value: string) => void;
  onSend: () => void;
}

/**
 * Chat de texto do lobby. Fica no fluxo normal da coluna (nunca flutua por cima dos botões) e só tem
 * campo de texto: sem frases prontas e sem reações.
 */
export default function MatchChatDrawer({ lines, draft, onDraft, onSend }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const seen = useRef(0);

  useEffect(() => {
    if (open) {
      seen.current = lines.length;
      setUnread(0);
      return;
    }
    if (lines.length > seen.current) setUnread(lines.length - seen.current);
  }, [lines.length, open]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSend();
  };

  return (
    <div className="flex w-full flex-col gap-2" data-testid="match-chat">
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? t('chatClose') : t('chatToggle')}
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-10 w-full items-center justify-center gap-2 rounded-full border-[3px] border-ink bg-candy-yellow px-4 text-sm font-bold text-ink shadow-pop-sm"
      >
        <span aria-hidden="true">💬</span>
        <span>{open ? t('chatClose') : t('chatToggle')}</span>
        {unread > 0 && !open && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-candy-pink px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="flex w-full flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white p-2 text-ink shadow-pop-sm">
          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto" aria-live="polite">
            {lines.length === 0 && <p className="text-xs font-semibold opacity-60">{t('lobbyChatEmpty')}</p>}
            {lines.map((msg) => (
              <p key={msg.id} className="break-words text-sm font-semibold leading-snug">
                <b className="text-grape-700">{msg.sender}:</b> <span>{msg.text}</span>
              </p>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={submit}>
            <input
              value={draft}
              maxLength={140}
              placeholder={t('lobbyChatPlaceholder')}
              aria-label={t('lobbyChatPlaceholder')}
              onChange={(event) => onDraft(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-2xl border-[3px] border-ink bg-white px-3 text-sm font-semibold text-ink"
            />
            <Button type="submit" variant="blue" size="sm" disabled={!draft.trim()}>
              {t('lobbyChatSend')}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

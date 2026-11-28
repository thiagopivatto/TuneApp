import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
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
  reactions?: readonly string[];
  onReact?: (emoji: string) => void;
  footer?: ReactNode;
}

/** Botão no canto que abre o chat e avisa quando chega mensagem com ele fechado. */
export default function MatchChatDrawer({ lines, draft, onDraft, onSend, reactions, onReact, footer }: Props) {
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
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2">
      {open && (
        <div className="flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white p-2 text-ink shadow-pop">
          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto" aria-live="polite">
            {lines.length === 0 && <p className="text-xs font-semibold opacity-60">{t('lobbyQuickChat')}</p>}
            {lines.map((msg) => (
              <p key={msg.id} className="text-sm font-semibold leading-snug">
                <b className="text-grape-700">{msg.sender}:</b> <span>{msg.text}</span>
              </p>
            ))}
          </div>
          {reactions && onReact && (
            <div role="group" aria-label={t('gameReact')} className="flex gap-1 overflow-x-auto">
              {reactions.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={emoji}
                  onClick={() => onReact(emoji)}
                  className="h-8 w-8 shrink-0 rounded-full border-[3px] border-ink bg-white text-base leading-none"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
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
          {footer}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? t('chatClose') : t('chatToggle')}
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-ink bg-candy-yellow text-xl shadow-pop-sm"
      >
        💬
        {unread > 0 && !open && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-candy-pink px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
    </div>
  );
}

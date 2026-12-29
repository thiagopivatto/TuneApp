import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import MatchChatDrawer, { type ChatLine } from './MatchChatDrawer';

/** Chat da sala durante a partida, no mesmo canal broadcast do lobby. */
export default function OnlineMatchChat({ matchId, docked = false }: { matchId: string; docked?: boolean }) {
  const auth = useAuth();
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState('');
  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`match-lobby:${matchId}`)
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const msg = payload as ChatLine;
        if (!msg?.id || !msg.text) return;
        setLines((prev) => [...prev.filter((line) => line.id !== msg.id).slice(-40), msg]);
      })
      .subscribe();
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase?.removeChannel(channel);
    };
  }, [matchId]);

  const send = async () => {
    const text = draft.trim().slice(0, 140);
    if (!text || !channelRef.current) return;
    const msg: ChatLine = { id: `${Date.now()}_${Math.random()}`, sender: auth.displayName, text };
    setLines((prev) => [...prev.slice(-40), msg]);
    setDraft('');
    await channelRef.current.send({ type: 'broadcast', event: 'chat', payload: msg });
  };

  return (
    <MatchChatDrawer
      docked={docked}
      compact={!docked}
      lines={lines}
      draft={draft}
      onDraft={setDraft}
      onSend={() => void send()}
    />
  );
}

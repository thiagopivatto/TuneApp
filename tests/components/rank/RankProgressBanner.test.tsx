// Testes de regressao do banner de progresso de rank (RankProgressBanner).
import { act, screen } from '@testing-library/react';
import RankProgressBanner from '../../../src/components/rank/RankProgressBanner';
import { setReducedMotion } from '../../mocks/motionState';
import { makeOnlinePlayer, renderWithProviders } from '../../helpers/g7-fixtures';
import type { OnlineMatchPlayer } from '../../../src/types/online';

function renderBanner(overrides: Partial<OnlineMatchPlayer> = {}, matchesPlayedAfter = 20) {
  const player = makeOnlinePlayer(overrides);
  const utils = renderWithProviders(<RankProgressBanner player={player} matchesPlayedAfter={matchesPlayedAfter} />);
  return { ...utils, player };
}

/** Elemento "NNN MMR (+/-d)". */
function mmrBadge(): HTMLElement {
  return screen.getByText(/MMR/);
}

function barWidth(container: HTMLElement): string | undefined {
  return container.querySelector<HTMLElement>('[role="progressbar"] > div')?.style.width;
}

describe('RankProgressBanner', () => {
  beforeEach(() => {
    // Reduced motion por padrao: o delta aparece imediatamente (sem animacao).
    setReducedMotion(true);
  });

  describe('titulo do rank e emblema', () => {
    it('mostra o nome completo (familia + subtier + divisao) do tier apos a partida', () => {
      const { container } = renderBanner();
      // tier 11 = Platinum II, divisao 2 => "Platinum II · Div II"
      expect(screen.getByText('Platinum II · Div II')).toBeInTheDocument();
      // Emblema do tier atual (md).
      expect(container.querySelector('linearGradient')?.getAttribute('id')).toBe('rk-grad-11-md');
    });

    it('cai para tierBefore/divBefore quando tierAfter/divAfter sao nulos', () => {
      renderBanner({ tierBefore: 4, tierAfter: null, divBefore: 3, divAfter: null });
      expect(screen.getByText('Silver I · Div III')).toBeInTheDocument();
    });

    it('SSL mostra apenas o nome da familia (sem divisao)', () => {
      renderBanner({ tierBefore: 22, tierAfter: 22, divBefore: 0, divAfter: 0, mmrBefore: 1500, mmrAfter: 1510 });
      expect(screen.getByText('Supersonic Legend')).toBeInTheDocument();
    });
  });

  describe('delta de MMR', () => {
    it('delta positivo: mostra "+N" com estilo verde', () => {
      renderBanner({ mmrBefore: 700, mmrAfter: 730 });
      const badge = mmrBadge();
      expect(badge.textContent).toBe('730 MMR (+30)');
      expect(badge.className).toContain('bg-candy-green');
    });

    it('delta negativo: mostra "-N" (valor absoluto) com estilo vermelho', () => {
      renderBanner({ mmrBefore: 730, mmrAfter: 705 });
      const badge = mmrBadge();
      expect(badge.textContent).toBe('705 MMR (-25)');
      expect(badge.className).toContain('bg-candy-pink');
    });

    it('delta zero: mostra "+0" com estilo verde', () => {
      renderBanner({ mmrBefore: 700, mmrAfter: 700 });
      expect(mmrBadge().textContent).toBe('700 MMR (+0)');
      expect(mmrBadge().className).toContain('bg-candy-green');
    });

    it('mmrAfter nulo usa mmrBefore (delta 0)', () => {
      renderBanner({ mmrBefore: 650, mmrAfter: null });
      expect(mmrBadge().textContent).toBe('650 MMR (+0)');
    });

    it('com animacao, o delta sobe de 0 ate o valor final', () => {
      setReducedMotion(false);
      vi.useFakeTimers({
        toFake: [
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'requestAnimationFrame',
          'cancelAnimationFrame',
          'performance',
          'Date',
        ],
      });
      renderBanner({ mmrBefore: 700, mmrAfter: 760 });
      expect(mmrBadge().textContent).toBe('760 MMR (+0)');
      act(() => {
        vi.advanceTimersByTime(1200);
      });
      expect(mmrBadge().textContent).toBe('760 MMR (+60)');
    });
  });

  describe('barra de progresso / colocacao', () => {
    it('tier ranqueado: mostra barra proporcional ao MMR dentro do tier', () => {
      // Tier 11 comeca em 700 e tem 60 de largura: 730 => 50%.
      const { container } = renderBanner({ mmrBefore: 700, mmrAfter: 730 });
      expect(barWidth(container)).toBe('50%');
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
      expect(screen.queryByText(/Placement:/)).not.toBeInTheDocument();
    });

    it('Unranked: mostra o progresso de colocacao x/10 em vez da barra', () => {
      const { container } = renderBanner(
        { tierBefore: 0, tierAfter: 0, divBefore: 0, divAfter: 0, mmrBefore: 600, mmrAfter: 610 },
        3
      );
      expect(screen.getByText('Placement: 3/10 matches')).toBeInTheDocument();
      expect(barWidth(container)).toBeUndefined();
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(screen.getByText('Unranked')).toBeInTheDocument();
    });

    it('limita a colocacao a 10 mesmo se matchesPlayedAfter for maior', () => {
      renderBanner({ tierBefore: 0, tierAfter: 0, divBefore: 0, divAfter: 0 }, 14);
      expect(screen.getByText('Placement: 10/10 matches')).toBeInTheDocument();
    });
  });

  describe('selos de promocao / divisao / rebaixamento', () => {
    it('sem mudanca de tier ou divisao: nenhum selo', () => {
      renderBanner();
      expect(screen.queryByText(/Promotion!/)).not.toBeInTheDocument();
      expect(screen.queryByText('Division Up!')).not.toBeInTheDocument();
      expect(screen.queryByText('Tier Down')).not.toBeInTheDocument();
      expect(screen.queryByText(/Rank Unlocked!/)).not.toBeInTheDocument();
    });

    it('unranked -> ranked: mostra "Rank Unlocked!" (ranking definido)', () => {
      renderBanner({ tierBefore: 0, tierAfter: 6, divBefore: 0, divAfter: 2, mmrBefore: 500, mmrAfter: 480 });
      expect(screen.getByText('★ Rank Unlocked!')).toBeInTheDocument();
      expect(screen.queryByText(/Promotion!/)).not.toBeInTheDocument();
      expect(screen.queryByText('Tier Down')).not.toBeInTheDocument();
    });

    it('subida de tier: mostra "Promotion!" e suprime "Division Up!"', () => {
      renderBanner({ tierBefore: 5, tierAfter: 6, divBefore: 3, divAfter: 4 });
      expect(screen.getByText('★ Promotion!')).toBeInTheDocument();
      expect(screen.queryByText('Division Up!')).not.toBeInTheDocument();
    });

    it('subida de divisao no mesmo tier: mostra "Division Up!"', () => {
      renderBanner({ tierBefore: 5, tierAfter: 5, divBefore: 1, divAfter: 2 });
      expect(screen.getByText('Division Up!')).toBeInTheDocument();
      expect(screen.queryByText(/Promotion!/)).not.toBeInTheDocument();
    });

    it('divisao menor no mesmo tier nao mostra "Division Up!"', () => {
      renderBanner({ tierBefore: 5, tierAfter: 5, divBefore: 3, divAfter: 2 });
      expect(screen.queryByText('Division Up!')).not.toBeInTheDocument();
    });

    it('divisao nao e considerada em Unranked (tier 0 -> 0)', () => {
      renderBanner({ tierBefore: 0, tierAfter: 0, divBefore: 1, divAfter: 3 });
      expect(screen.queryByText('Division Up!')).not.toBeInTheDocument();
    });

    it('queda de tier: mostra "Tier Down"', () => {
      renderBanner({ tierBefore: 7, tierAfter: 6, mmrBefore: 520, mmrAfter: 480 });
      expect(screen.getByText('Tier Down')).toBeInTheDocument();
      expect(screen.queryByText(/Promotion!/)).not.toBeInTheDocument();
    });

    it('tierAfter = 0 vindo de um tier ranqueado nao e tratado como queda', () => {
      renderBanner({ tierBefore: 5, tierAfter: 0 });
      expect(screen.queryByText('Tier Down')).not.toBeInTheDocument();
    });
  });

  describe('recompensa de temporada', () => {
    it('sem recompensa (nivel 0): mostra Unranked e proximo nivel Bronze com vitorias', () => {
      renderBanner({ rewardLevelAfter: 0, rewardWinsAfter: 4 });
      expect(screen.getByText(/Season Reward: Unranked \(4\/10 → Bronze\)/)).toBeInTheDocument();
    });

    it('campos de recompensa ausentes/nulos equivalem a nivel 0 e 0 vitorias', () => {
      renderBanner({ rewardLevelAfter: null, rewardWinsAfter: null });
      expect(screen.getByText(/Season Reward: Unranked \(0\/10 → Bronze\)/)).toBeInTheDocument();
    });

    it('nivel intermediario mostra a familia atual e a proxima', () => {
      renderBanner({ rewardLevelAfter: 3, rewardWinsAfter: 7 });
      expect(screen.getByText(/Season Reward: Gold \(7\/10 → Platinum\)/)).toBeInTheDocument();
    });

    it('nivel 7 aponta para Supersonic Legend como proxima recompensa', () => {
      renderBanner({ rewardLevelAfter: 7, rewardWinsAfter: 9 });
      expect(screen.getByText(/Season Reward: Grand Champion \(9\/10 → Supersonic Legend\)/)).toBeInTheDocument();
    });

    it('nivel maximo (8) nao mostra a parte "proxima recompensa"', () => {
      renderBanner({ rewardLevelAfter: 8, rewardWinsAfter: 10 });
      const label = screen.getByText(/Season Reward:/);
      expect(label.textContent?.trim()).toBe('Season Reward: Supersonic Legend');
      expect(label.textContent).not.toContain('/10');
    });

    it('nivel fora da faixa (acima de 8) cai para Unranked sem proxima recompensa', () => {
      renderBanner({ rewardLevelAfter: 9, rewardWinsAfter: 0 });
      const label = screen.getByText(/Season Reward:/);
      expect(label.textContent?.trim()).toBe('Season Reward: Unranked');
    });

    it('nivel negativo (dado invalido) usa os padroes defensivos Unranked/SSL', () => {
      renderBanner({ rewardLevelAfter: -5, rewardWinsAfter: 2 });
      expect(screen.getByText(/Season Reward: Unranked \(2\/10 → Supersonic Legend\)/)).toBeInTheDocument();
    });
  });

  describe('reduced motion', () => {
    it('renderiza o mesmo conteudo com e sem reduced motion', () => {
      setReducedMotion(false);
      const { unmount } = renderBanner({ mmrBefore: 700, mmrAfter: 730 });
      expect(screen.getByText('Platinum II · Div II')).toBeInTheDocument();
      unmount();
      setReducedMotion(true);
      renderBanner({ mmrBefore: 700, mmrAfter: 730 });
      expect(mmrBadge().textContent).toBe('730 MMR (+30)');
    });
  });
});

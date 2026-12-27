import { defineText } from './defineText';

/** Textos da area "game" (tela de jogo solo, versus e online). Chaves com prefixo "game". */
export default defineText({
  en: {
    gameRoundShort: 'Round {n}/{total}',
    gameNextIn: 'Next song in {n}s',
    gameResultsIn: 'Results in {n}s',
    gameResultCorrect: 'Correct!',
    gameResultWrong: 'Wrong',
    gamePause: 'Pause',
    gamePaused: 'Paused',
  },
  pt: {
    gameRoundShort: 'Rodada {n}/{total}',
    gameNextIn: 'Próxima em {n}s',
    gameResultsIn: 'Resultado em {n}s',
    gameResultCorrect: 'Acertou!',
    gameResultWrong: 'Errou',
    gamePause: 'Pausar',
    gamePaused: 'Pausado',
  },
  es: {
    gameRoundShort: 'Ronda {n}/{total}',
    gameNextIn: 'Siguiente en {n}s',
    gameResultsIn: 'Resultado en {n}s',
    gameResultCorrect: '¡Acertaste!',
    gameResultWrong: 'Fallaste',
    gamePause: 'Pausar',
    gamePaused: 'Pausado',
  },
});

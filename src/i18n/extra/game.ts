import { defineText } from './defineText';

/** Textos da area "game" (tela de jogo solo, versus e online). Chaves com prefixo "game". */
export default defineText({
  en: {
    gameRoundShort: 'Round {n}/{total}',
    gameNextIn: 'Next song in {n}s',
    gameResultsIn: 'Results in {n}s',
    gameResultCorrect: 'Correct!',
    gameResultWrong: 'Wrong',
    gameReact: 'Quick reactions',
    gameLike: 'Like',
    gameDislike: 'Dislike',
  },
  pt: {
    gameRoundShort: 'Rodada {n}/{total}',
    gameNextIn: 'Próxima em {n}s',
    gameResultsIn: 'Resultado em {n}s',
    gameResultCorrect: 'Acertou!',
    gameResultWrong: 'Errou',
    gameReact: 'Reações rápidas',
    gameLike: 'Curtir',
    gameDislike: 'Não curtir',
  },
  es: {
    gameRoundShort: 'Ronda {n}/{total}',
    gameNextIn: 'Siguiente en {n}s',
    gameResultsIn: 'Resultado en {n}s',
    gameResultCorrect: '¡Acertaste!',
    gameResultWrong: 'Fallaste',
    gameReact: 'Reacciones rápidas',
    gameLike: 'Me gusta',
    gameDislike: 'No me gusta',
  },
});

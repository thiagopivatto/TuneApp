# Bento Grid Arcade

## Tokens

| Token | Valor inicial | Uso |
|---|---:|---|
| --bento-gap | clamp(.5rem, 1.2vw, .875rem) | Ritmo entre cards |
| --bento-radius | 1.375rem | Cards, header e shell |
| --bento-border | Branco 13% | Separacao sem contorno pesado |
| --bento-surface | Azul-noite 78% | Card sobre o fundo |
| --bento-surface-raised | Azul-noite 92% | Modal e deck de acao |
| --bento-shadow | 14px / 34px, 22% | Elevacao contida |
| --bento-action-height | 44px | Alvo minimo de toque |

As cores de texto continuam sendo as cores acessiveis do tema ativo. Glass e blur ficam restritos a superficies e nao cobrem a capa ou waveform durante a escuta.

## Matriz de efeitos

| Efeito | Marca | Gameplay |
|---|---|---|
| Spotlight | Hover direcional sutil em cards interativos | Desligado |
| Glass | Header, cards de lobby, loja e perfil | HUD opaco; overlay de audio apenas para bloqueio |
| Transicao | Aba/modo com transform e opacity | Troca curta de rodada |
| Stagger | Lista de modos, itens e resultados | Alternativas com stagger de 50 ms, sem parallax |
| Acerto | CTA com brilho discreto | Pulse de alternativa, placar e multiplicador |
| Erro | Sem tremor | Tremor contido no erro; confete so em marco de combo |
| Reduced motion | Remove spotlight animado, stagger e shine | Remove pulse, shake, confete e movimento do waveform |

## Mapa responsivo

| Tela | Web | Mobile |
|---|---|---|
| Lobby | 3 areas Bento: modos, musica e ajustes/CTA | Colunas empilhadas; escolha de musica rola dentro do card |
| Busca | Categorias em grade, campo e resultados em painel | Busca no topo, categorias 2 colunas e drawer/modal de detalhe |
| Loading | Card de progresso e estado da requisicao | Card central com safe-area e mensagem curta |
| Partida/HUD | Header de modo/progresso, player central, alternativas abaixo | HUD compacto, player em primeiro plano e deck de respostas no rodape |
| Feedback | Resultado inline no player e pontos no HUD | Feedback inline, sem cobrir alternativas por mais que a transicao |
| Power-ups | Grupo compacto abaixo das alternativas | Deck com botoes >=44px e descricoes expansivas |
| Pausa/Sair | Dialog Bento com continuar/sair | Bottom sheet com alvos grandes |
| Placar final | Resumo e lista de faixas em colunas | Resumo primeiro, acoes fixas no deck inferior |
| Loja/Moedas | Slot previsto no header e tela de loja Bento | Bottom sheet para saldo, itens e compra |
| Perfil/DNA | Perfil em cards Bento com tabs | Header do perfil, tabs rolaveis e conteudo por secao |
| Sala online | Codigo, jogadores, votacao e chat em cards | Codigo e CTA no topo/base; lista e voto empilhados |

## Fluxos de audio

- Buffering: manter HUD e cronometro montados; pausar contagem enquanto a tag de audio estiver em waiting, mostrar estado discreto no timer.
- Autoplay bloqueado: overlay de um botao com instrucao explicita; unlockAudio e retomada partem do gesto.
- Sem capa/artista: usar fallback tipografico no card; manter titulo e prompt disponiveis para leitores de tela.
- Stream falhou: avancar para spare/failover ja existente; preservar combo e registrar a rodada como faixa indisponivel, nunca como resposta errada.
- Web Audio indisponivel: audio HTML segue como fonte; efeitos sonoros falham em silencio e waveform usa fallback nao essencial.

## Fluxos de rede

- Online -> oscilando: manter o HUD, mostrar banner nao bloqueante e conservar a resposta pendente.
- Offline: desabilitar nova submissao sem apagar a resposta atual; quando o browser voltar, reenviar a mesma resposta idempotente por sala/rodada/jogador.
- Reconexao: Realtime volta a assinar e a busca de bundle corrige placar/host; broadcast e RPC permanecem complementares.
- Host sai: lobby atualiza a lista pelo bundle; sala removida encerra o lobby com retorno seguro.
- Duplo clique: refs sincronas bloqueiam resposta repetida e starting bloqueia o CTA de inicio.

## Limite de produto encontrado

O app atual nao tem carteira de moedas nem uma tela de loja persistente. O header pode reservar esse espaco, mas o saldo, precos e compra precisam de uma regra de economia e persistencia antes de habilitar controles de compra. O perfil existente cobre identidade, XP, rank, DNA musical, amigos e conquistas.

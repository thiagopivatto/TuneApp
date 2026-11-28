# TuneApp - Guess That Tune

Jogo dinâmico de adivinhação de músicas construído com React, TypeScript, Tailwind CSS, Framer Motion e o catálogo da Deezer.

## Funcionalidades

**Modos de jogo**
- **Clássico**: descubra o título entre 4 opções
- **Adivinhe o Artista**: quem está cantando?
- **Complete o Título**: digite o título; letras são reveladas com o tempo e pequenos erros são perdoados
- **Trechos Crescentes**: acerte com 1 segundo de música e ganhe pontos extras; os trechos aumentam
- **Sobrevivência**: 3 vidas e tempo cada vez menor

**Dinâmica**
- Pontuação por velocidade, **combo** (x1,5 até x5), bônus de jogo perfeito e dificuldade real (tempo, popularidade das músicas e pontos)
- **Power-ups**: 50/50 (`Q`), Pular (`W`), +5s (`E`) e Dobrar pontos (`R`)
- Visualizador de áudio, capa que "desembaça", confete, tremor e flash no erro, pontos flutuantes e sons de feedback
- **Multijogador local** para 2 jogadores: Duelo (teclas `A S D F` x `J K L ;`) e Revezamento
- Perfil com nível, recordes por modo, **ranking local top 10** e 14 **conquistas** (salvos no navegador)

**Fontes de música**
- Busca por artistas e playlists, gêneros, décadas (80/90/2000/2010), artistas em alta, "Surpreenda-me" e recentes

**Interface sem rolagem**
- Todas as telas cabem na janela (100dvh) em qualquer tamanho: a Home mostra 1) quem joga, 2) modo de jogo e 3) música em colunas numeradas (no celular viram etapas com Voltar/Avançar)
- Listas longas (gêneros, histórico, ranking, conquistas) são paginadas; Perfil e Regras usam abas
- A busca abre sobre todos os elementos (lista com até 6 resultados e navegação por setas/Enter/Esc)

**Tempo e revelação**
- Cronômetro em milissegundos, **crescente** (ex.: `3.482s / 10.000s`), com a barra enchendo até o limite
- Ao revelar, mostra capa, **música, banda, álbum e ano de lançamento**, pontos, tempo de resposta e (no multijogador) o resultado de cada jogador; o histórico final também traz álbum e ano

**Efeitos**
- Fundo animado que pulsa com o grave da música, brilho de combo e chamas, banner "COMBO xN!", vinheta de tensão e batimentos nos últimos 3 segundos, ondas na contagem regressiva, capa que gira ao revelar, partículas nos acertos e ondulação nos cliques

**Perfis, Modo Anônimo e DNA Musical**
- **Sign Up ultra-rápido (só 3 campos)**: `@apelido`, `e-mail` e `senha` — ou login em 1 clique com **Google, Spotify ou Discord**, migrando automaticamente o progresso local
- **Modo Anônimo sem login**: jogue Local, Casual Online e Salas com Amigos sem criar conta (apenas as filas Ranked ficam bloqueadas até criar um perfil)
- **Perfil rico em 5 abas (sem scroll)**: Identidade customizável (avatar, banner, título, bio, região, código `TUNE-XXXX`), Ranks e Leaderboard Regional/Global, DNA Musical, Amigos com status online em tempo real + convite de 1 clique, e Conquistas (com inspeção de perfis públicos de outros jogadores)
- **DNA Musical + Plataformas opcionais**: salve bandas, gêneros e décadas favoritas manualmente, deixe o jogo aprender suas afinidades mais rápidas automaticamente, ou importe gostos via **Spotify** (OAuth ou link público), **YouTube Music** (OAuth Google ou link), **Deezer** (link/ID de perfil ou playlist pública) e **Tidal** (link de playlist pública ou OAuth)

**Multiplayer Online e Ranked (estilo Rocket League)**
- **Matchmaking por Região** (`SA`, `NA`, `EU`, `ASIA`, múltipla escolha) nas filas **1v1 Duelo Solo**, **2v2 Duplas** (Azul vs Laranja), **Arena Livre (3–6 jogadores)** e **Casual Regional**
- **Jogar com Amigos**: crie uma sala privada com **código de 6 letras** + link direto compartilhável (`?room=CODIGO`) ou envie convite em tempo real
- **Votação de Tema no Lobby**: cada sala vota rapidamente entre 3 repertórios gerados a partir do DNA Musical dos jogadores presentes + hits globais, com **Quick Chat** estilo Rocket League
- **Sistema de MMR e Ranks idêntico ao Rocket League**: 10 partidas de colocação (`Sem Rank`), **Bronze I–III → Prata I–III → Ouro I–III → Platina I–III → Diamante I–III → Campeão I–III → Grande Campeão I–III → Lenda Supersônica**, **Divisões I a IV** com histerese de 12 MMR, brasões vetoriais e **Recompensas de Temporada** (10 vitórias por tier)

**Outros**
- Música e cronômetro sincronizados: o áudio é pré-carregado e o tempo só começa quando o som realmente toca (e pausa se o áudio engasgar)
- Atalhos de teclado (`1` a `4`, `Enter`/`Espaço` para avançar, `Esc` para pausar)
- Suporte a Português, Inglês e Espanhol (com detecção automática)
- Respeita `prefers-reduced-motion` e anuncia resultados para leitores de tela

## Instalação e Execução (Modo Simples - Windows)

Basta dar **duplo clique** no arquivo `iniciar.bat` na raiz do projeto:
- Funciona inclusive em pastas de rede (`\\NAS\...`)
- Instala as dependências automaticamente na primeira execução
- Inicia o servidor e abre o navegador em `http://localhost:5173`

## Instalação e Execução via Terminal

Requisito: [Node.js](https://nodejs.org/) (v18+).

```bash
npm install
npm start
```

> Nota: no Windows, o `npm start` funciona também em caminhos de rede UNC (`\\servidor\pasta`). O script `scripts/vite-run.mjs` detecta o caminho e mapeia temporariamente uma letra de unidade (`pushd`) antes de iniciar o Vite, evitando o erro 404 causado pelo `cmd.exe`.

## Configuração do Online / Supabase (Nuvem)

Sem configurar o `.env.local`, o TuneApp já abre normalmente no **Modo Anônimo Local**. Para habilitar contas na nuvem, Matchmaking Regional, Salas Online e Ranked MMR:

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No painel do Supabase, abra **SQL Editor**, cole o conteúdo de [`supabase/migrations/001_profiles_ranks_online.sql`](supabase/migrations/001_profiles_ranks_online.sql) e clique em **Run**.
3. Para o **histórico de partidas na nuvem**, rode também [`supabase/migrations/002_game_history.sql`](supabase/migrations/002_game_history.sql) no SQL Editor. Sem ela o histórico continua funcionando, mas só neste navegador (localStorage).
4. Copie `.env.example` para `.env.local` na raiz do projeto e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (em *Project Settings → API*). **Nunca** use a chave `sb_secret_`/`service_role` no front-end.
5. **Entrar com 1 clique (Google / Discord / Spotify)** — em *Authentication → Providers*, ative o provedor e preencha Client ID/Secret. Em *Authentication → URL Configuration*:
   - **Site URL**: o domínio principal (ex.: `https://seu-app.vercel.app`);
   - **Redirect URLs**: todos os domínios do Vercel (`https://seu-app.vercel.app/**`, previews etc.) e `http://localhost:5173/**`.

   O login social pede apenas os escopos básicos (perfil/e-mail). As permissões de música (YouTube/Spotify) só são pedidas quando você conecta a plataforma no Perfil. Se o provedor devolver um erro, o app mostra o motivo na tela. Cadastro por e-mail: se *Authentication → Providers → Email → Confirm email* estiver ligado, o jogador precisa confirmar o e-mail antes de entrar (o app avisa).
6. **Deploy na Vercel** (`https://tune-app-virid.vercel.app`). O Vite grava `VITE_*` no JavaScript no momento do build. O `.env.local` não vai para o deploy. Sem as variáveis no projeto da Vercel, o site publicado abre só o modo anônimo e o login mostra que online e nuvem estão indisponíveis.
   - Abra [vercel.com](https://vercel.com) e entre no projeto **tune-app** (o nome fica na lista de projetos, não dentro de um deployment).
   - No topo da página do projeto, clique em **Settings**. No menu da esquerda, **Environment Variables**. Se esse menu não aparecer, a conta precisa ser dona do projeto ou membro do time.
   - Crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` para o ambiente **Production**, com os mesmos valores do `.env.local`. Não commite o `.env.local` nem a chave `service_role`.
   - Volte em **Deployments**, abra o menu do último deploy e escolha **Redeploy** (ou faça um push). Reiniciar sem rebuild não basta: o bundle antigo saiu sem as variáveis.
   - No Supabase, em **Authentication → URL Configuration**, coloque `https://tune-app-virid.vercel.app` na **Site URL** e em **Redirect URLs** (`https://tune-app-virid.vercel.app/**`), junto com `http://localhost:5173/**`.
   - No SQL Editor, rode também [`supabase/migrations/003_online_tabs.sql`](supabase/migrations/003_online_tabs.sql) e [`supabase/migrations/004_guest_rooms.sql`](supabase/migrations/004_guest_rooms.sql). Sem o 004, o visitante pode não conseguir criar sala casual nem sala com amigos.
7. *(Opcional — Edge Functions)* Para isolar no servidor a geração de faixas e o parser de links externos:
   ```bash
   npx supabase functions deploy match-create
   npx supabase functions deploy music-sync
   ```

## Scripts Disponíveis

- `npm start` — Inicia o servidor de desenvolvimento e abre no navegador
- `npm run dev` — Inicia o servidor de desenvolvimento
- `npm run build` — Verifica tipos TypeScript e gera build de produção
- `npm run preview` — Visualiza o build de produção localmente
- `npm run typecheck` — Executa apenas a checagem de tipos TypeScript
- `npm run typecheck:tests` — Checagem de tipos dos testes
- `npm test` — Roda a suíte de regressão (Vitest)
- `npm run test:coverage` — Suíte com cobertura (meta e limite: 100%)

## Estrutura do Projeto

```
src/
├── audio/
│   ├── audioEngine.ts       # Pool de áudios pré-carregados, play() que só resolve ao tocar, analisador
│   └── context.ts           # AudioContext compartilhado e desbloqueio por gesto
├── components/
│   ├── game/                # AudioVisualizer, Confetti, AnswerOptions, TitleInput, PowerUpBar...
│   ├── home/                # SourcePicker (abas de fontes) e ModePicker
│   ├── Game.tsx             # Tela da partida (usa gameReducer + useRound)
│   ├── GameOver.tsx         # Resultado, recorde, ranking, conquistas
│   ├── Home.tsx             # Fonte, jogadores, modo e configurações
│   ├── Profile.tsx          # Nível, recordes, ranking e conquistas
│   └── ...                  # Search, RulesModal, VolumeModal, LanguageSelector
├── game/
│   ├── gameReducer.ts       # Máquina de estados da partida (fases, jogadores, power-ups)
│   ├── useRound.ts          # Áudio + cronômetro sincronizados de cada rodada
│   ├── rules.ts / scoring.ts / text.ts / achievements.ts / summary.ts
├── storage/
│   └── progress.ts          # Perfil, recordes, ranking e recentes (localStorage)
├── services/
│   └── music.ts             # API da Deezer via proxy Vite e geração de perguntas por modo
├── i18n/translations.ts     # EN (base) + PT + ES com chaves verificadas pelo TypeScript
├── context/                 # Idioma e volume
├── utils/sound.ts           # Efeitos sonoros via Web Audio API
└── App.tsx
```

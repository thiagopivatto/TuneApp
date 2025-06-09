# TuneApp - Jogo de Adivinhação Musical

TuneApp é um jogo de adivinhação musical onde os jogadores tentam adivinhar o nome da música que está tocando. O jogo oferece uma experiência interativa e divertida com uma interface moderna e animações suaves.

## 🚀 Tecnologias

- [React](https://reactjs.org/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Framer Motion](https://www.framer.com/motion/)
- [Vite](https://vitejs.dev/)

## 📋 Pré-requisitos

- [Node.js](https://nodejs.org/) (versão 14 ou superior)
- [npm](https://www.npmjs.com/) ou [yarn](https://yarnpkg.com/)

## 🔧 Configuração do Projeto

1. Clone o repositório:
```bash
git clone https://github.com/thiagopivatto/TuneApp.git
cd TuneApp
```

2. Instale as dependências:
```bash
npm install
# ou
yarn install
```

## 🎮 Desenvolvimento Local

1. Inicie o servidor de desenvolvimento:
```bash
npm run dev
# ou
yarn dev
```

2. Abra [http://localhost:5173](http://localhost:5173) no seu navegador.

## 🚀 Deploy na Vercel

1. Certifique-se de que o arquivo `vercel.json` está na raiz do projeto com a seguinte configuração:
```json
{
  "version": 2,
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/static-build",
      "config": {
        "buildCommand": "npm run build",
        "outputDirectory": "dist"
      }
    }
  ],
  "routes": [
    {
      "src": "/(.*)",
      "dest": "/"
    }
  ]
}
```

2. Acesse [Vercel](https://vercel.com) e crie uma conta se ainda não tiver

3. Na dashboard da Vercel, clique em "Add New..." e selecione "Project"

4. Importe o projeto do GitHub:
   - Conecte sua conta GitHub se ainda não estiver conectada
   - Selecione o repositório `thiagopivatto/TuneApp`
   - A Vercel detectará automaticamente as configurações do projeto

5. Na seção de configuração do projeto:
   - Framework Preset: Vite
   - Root Directory: ./
   - Build Command: deixe em branco (será usado o do vercel.json)
   - Output Directory: deixe em branco (será usado o do vercel.json)Rea

6. Clique em "Deploy"

A Vercel irá automaticamente:
- Fazer build do projeto usando as configurações do vercel.json
- Gerar a versão de produção
- Fazer deploy e fornecer uma URL para acesso

Cada novo commit no repositório resultará em um novo deploy automático.

## 🎮 Como Jogar

1. Escolha um artista ou playlist
2. Selecione a dificuldade
3. Escute a música e tente adivinhar o nome correto
4. Ganhe pontos por respostas corretas e bônus por tempo

## 🏗️ Estrutura do Projeto

```
TuneApp/
├── src/
│   ├── components/     # Componentes React
│   ├── services/      # Serviços e APIs
│   ├── styles/        # Estilos globais
│   └── types/         # Definições de tipos TypeScript
├── public/           # Arquivos estáticos
└── package.json     # Dependências e scripts
```

## 🤝 Contribuindo

1. Faça um fork do projeto
2. Crie uma branch para sua feature (`git checkout -b feature/AmazingFeature`)
3. Commit suas mudanças (`git commit -m 'Add some AmazingFeature'`)
4. Push para a branch (`git push origin feature/AmazingFeature`)
5. Abra um Pull Request

## 📝 Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

## 👥 Autores

- Thiago Pivatto - [GitHub](https://github.com/thiagopivatto)

## 🙏 Agradecimentos

- Comunidade Open Source
- Todos os contribuidores

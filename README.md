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
- [Git](https://git-scm.com/)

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

## 📁 Arquivos de Configuração Necessários

Certifique-se de que os seguintes arquivos estão presentes na raiz do projeto com as configurações corretas:

1. `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",

    /* Linting */
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

2. `tsconfig.node.json`:
```json
{
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}
```

3. `vite.config.ts`:
```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()]
})
```

4. `vercel.json`:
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

## 🎮 Desenvolvimento Local

1. Inicie o servidor de desenvolvimento:
```bash
npm run dev
# ou
yarn dev
```

2. Abra [http://localhost:5173](http://localhost:5173) no seu navegador.

## 🚀 Deploy na Vercel

### Preparação do Projeto

1. Certifique-se de que todos os arquivos de configuração listados acima estão presentes no seu projeto.

2. Verifique se o `package.json` tem os scripts corretos:
```json
{
  "scripts": {
    "dev": "vite",
    "build": "rm -rf dist && tsc && vite build",
    "preview": "vite preview"
  }
}
```

3. Faça commit de todas as alterações:
```bash
git add .
git commit -m "Configuração para deploy na Vercel"
git push
```

### Deploy na Vercel

1. Acesse [Vercel](https://vercel.com) e crie uma conta se ainda não tiver

2. Na dashboard da Vercel, clique em "Add New..." e selecione "Project"

3. Importe o projeto do GitHub:
   - Conecte sua conta GitHub se ainda não estiver conectada
   - Selecione o repositório `thiagopivatto/TuneApp`
   - A Vercel detectará automaticamente as configurações do projeto

4. Na seção de configuração do projeto:
   - Framework Preset: Vite
   - Root Directory: ./
   - Build Command: deixe em branco (será usado o do vercel.json)
   - Output Directory: deixe em branco (será usado o do vercel.json)

5. Clique em "Deploy"

### Verificação do Deploy

1. Aguarde o processo de build e deploy completar
2. A Vercel fornecerá uma URL para acesso ao seu projeto
3. Verifique se a aplicação está funcionando corretamente na URL fornecida

### Deploys Automáticos

- Cada novo commit no repositório resultará em um novo deploy automático
- Você pode verificar o status dos deploys na dashboard da Vercel
- Para forçar um novo deploy, você pode usar o botão "Redeploy" na dashboard da Vercel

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

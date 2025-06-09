# Tune App - Music Guessing Game

A fun and interactive music guessing game built with React, TypeScript, and the Deezer API.

## Features

- Search for genres, playlists, or artists
- Play music guessing game with 10 songs
- Time-based scoring system (5 seconds per question)
- Beautiful animations and transitions
- Star rating system based on performance
- Modern UI with glassmorphism effects

## Installation

1. Clone the repository:
```bash
git clone <your-repo-url>
cd tune-app
```

2. Install the base dependencies:
```bash
npm install
```

3. Install additional required dependencies:
```bash
npm install framer-motion@11.0.3 lodash@4.17.21 @types/lodash@4.14.202
```

4. Install development dependencies:
```bash
npm install -D tailwindcss@3.4.1 postcss@8.4.33 autoprefixer@10.4.17
```

5. Initialize Tailwind CSS:
```bash
npx tailwindcss init -p
```

## Development

Run the development server:
```bash
npm run dev
```

## Project Structure

```
src/
├── components/
│   ├── Search.tsx       # Unified search component
│   ├── Game.tsx        # Main game component
│   └── Countdown.tsx   # Countdown timer component
├── services/
│   └── music.ts        # Deezer API integration
├── types/
│   └── spotify.ts      # TypeScript interfaces
└── App.tsx            # Main application component
```

## Game Rules

1. Search for a genre, playlist, or artist
2. The game will load 10 random songs
3. For each song:
   - You have 5 seconds to guess the correct title
   - Score is based on how quickly you answer
   - Maximum 1000 points per question
4. Final rating:
   - ⭐⭐⭐⭐⭐ Perfect score (10/10)
   - ⭐⭐⭐⭐½ 8+ correct with high speed
   - ⭐⭐⭐⭐ 8+ correct
   - ⭐⭐⭐½ 6+ correct with good speed
   - ⭐⭐⭐ 6+ correct
   - ⭐⭐½ 4+ correct with decent speed
   - ⭐⭐ 4+ correct
   - ⭐ 2+ correct
   - No stars for less than 2 correct answers

## Dependencies

Main dependencies in package.json:
```json
{
  "dependencies": {
    "@types/lodash": "^4.14.202",
    "framer-motion": "^11.0.3",
    "lodash": "^4.17.21",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.43",
    "@types/react-dom": "^18.2.17",
    "@typescript-eslint/eslint-plugin": "^6.14.0",
    "@typescript-eslint/parser": "^6.14.0",
    "@vitejs/plugin-react": "^4.2.1",
    "autoprefixer": "^10.4.17",
    "eslint": "^8.55.0",
    "eslint-plugin-react-hooks": "^4.6.0",
    "eslint-plugin-react-refresh": "^0.4.5",
    "postcss": "^8.4.33",
    "tailwindcss": "^3.4.1",
    "typescript": "^5.2.2",
    "vite": "^5.0.8"
  }
}
```

## CORS Proxy

The app uses a CORS proxy to access the Deezer API. If you encounter CORS issues, you may need to:
1. Visit https://cors-anywhere.herokuapp.com/corsdemo
2. Click the button to temporarily unlock access to the demo server

## Contributing

Feel free to open issues and pull requests for any improvements you'd like to add.

## License

MIT License - feel free to use this project for learning or building your own version!

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchItem, GameSettings, Question, Difficulty, GameMode } from './types/spotify';
import Game from './components/Game';
import Home from './components/Home';
import GameOver from './components/GameOver';
import { getArtistTracks } from './services/music';

const App = () => {
  const [gameState, setGameState] = useState<'home' | 'game' | 'gameover' | 'loading'>('home');
  const [currentItem, setCurrentItem] = useState<SearchItem | null>(null);
  const [currentSettings, setCurrentSettings] = useState<GameSettings>({
    difficulty: Difficulty.Easy,
    mode: GameMode.SinglePlayer,
    questionsCount: 10,
    timeLimit: 30000
  });
  const [questions, setQuestions] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleGameStart = async (item: SearchItem, settings: GameSettings, tracks: any[]) => {
    try {
      setGameState('loading');
      setError(null);
      setCurrentSettings(settings);
      setCurrentItem(item);

      if (!tracks || tracks.length === 0) {
        throw new Error('No tracks found for this selection. Please try another one.');
      }

      if (tracks.length < settings.questionsCount * 4) {
        throw new Error('Not enough tracks found. Please try another selection.');
      }

      const questions: Question[] = [];
      const usedTracks = new Set<string>();
      const audioPreloadPromises: Promise<void>[] = [];

      // Create questions and start preloading audio
      for (let i = 0; i < settings.questionsCount; i++) {
        const availableCorrectTracks = tracks.filter(t => !usedTracks.has(t.id));
        if (availableCorrectTracks.length === 0) break;

        const correctTrack = availableCorrectTracks[Math.floor(Math.random() * availableCorrectTracks.length)];
        usedTracks.add(correctTrack.id);

        const wrongOptions = tracks
          .filter(t => t.id !== correctTrack.id)
          .sort(() => Math.random() - 0.5)
          .slice(0, 3)
          .map(t => t.title);

        questions.push({
          track: correctTrack,
          options: [correctTrack.title, ...wrongOptions].sort(() => Math.random() - 0.5),
          correctAnswer: correctTrack.title,
          answered: false,
          isCorrect: false,
          startTime: 0,
          endTime: 0,
          timeLeft: settings.timeLimit
        });

        // Preload audio for this track
        const preloadPromise = new Promise<void>((resolve, reject) => {
          const audio = new Audio(correctTrack.preview);
          audio.addEventListener('loadeddata', () => {
            audio.pause();
            audio.currentTime = 0;
            resolve();
          });
          audio.addEventListener('error', reject);
          audio.load();
        }).catch(error => {
          console.error(`Failed to preload audio for track ${correctTrack.title}:`, error);
          // Resolve anyway to not block the game from starting
        });

        audioPreloadPromises.push(preloadPromise);
      }

      // Wait for all audio files to be preloaded
      await Promise.all(audioPreloadPromises);

      setQuestions(questions);
      setGameState('game');
    } catch (error) {
      console.error('Error starting game:', error);
      setError(error instanceof Error ? error.message : 'Failed to start game. Please try again.');
      setGameState('home');
    }
  };

  const handleGameOver = (playedQuestions: Question[]) => {
    setQuestions(playedQuestions);
    setGameState('gameover');
  };

  const handlePlayAgain = async () => {
    if (currentItem) {
      try {
        setGameState('loading');
        setError(null);
        
        const tracks = await getArtistTracks(currentItem.id);
        
        if (!tracks || tracks.length === 0) {
          throw new Error('No tracks found for this selection. Please try another one.');
        }

        if (tracks.length < currentSettings.questionsCount * 4) {
          throw new Error('Not enough tracks found. Please try another selection.');
        }

        const questions: Question[] = [];
        const usedTracks = new Set<string>();

        for (let i = 0; i < currentSettings.questionsCount; i++) {
          const availableCorrectTracks = tracks.filter(t => !usedTracks.has(t.id));
          if (availableCorrectTracks.length === 0) break;

          const correctTrack = availableCorrectTracks[Math.floor(Math.random() * availableCorrectTracks.length)];
          usedTracks.add(correctTrack.id);

          const wrongOptions = tracks
            .filter(t => t.id !== correctTrack.id)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3)
            .map(t => t.title);

          questions.push({
            track: correctTrack,
            options: [correctTrack.title, ...wrongOptions].sort(() => Math.random() - 0.5),
            correctAnswer: correctTrack.title,
            answered: false,
            isCorrect: false,
            startTime: 0,
            endTime: 0,
            timeLeft: currentSettings.timeLimit
          });
        }

        setQuestions(questions);
        setGameState('game');
      } catch (error) {
        console.error('Error restarting game:', error);
        setError(error instanceof Error ? error.message : 'Failed to restart game. Please try again.');
        setGameState('gameover');
      }
    }
  };

  const handleHome = () => {
    setGameState('home');
    setQuestions([]);
    setCurrentItem(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-900 to-black">
      <AnimatePresence mode="wait">
        {gameState === 'home' && (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Home onGameStart={handleGameStart} />
          </motion.div>
        )}

        {gameState === 'game' && currentItem && (
          <motion.div
            key="game"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Game
              item={currentItem}
              questions={questions}
              onGameOver={handleGameOver}
              onQuit={handleHome}
            />
          </motion.div>
        )}

        {gameState === 'gameover' && (
          <motion.div
            key="gameover"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <GameOver
              playedSongs={questions}
              onPlayAgain={handlePlayAgain}
              onBackToHome={handleHome}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="fixed top-4 right-4 bg-red-500 text-white px-4 py-2 rounded-lg">
          {error}
        </div>
      )}
    </div>
  );
};

export default App; 
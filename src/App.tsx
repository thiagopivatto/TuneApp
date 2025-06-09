import React, { useState } from 'react';
import { SearchItem, GameSettings, Question } from './types/spotify';
import Home from './components/Home';
import Game from './components/Game';
import GameOver from './components/GameOver';
import LoadingSpinner from './components/LoadingSpinner';
import { Difficulty, GameMode } from './types/spotify';
import { getArtistTracks } from './services/music';

function App() {
  const [gameState, setGameState] = useState<'home' | 'loading' | 'playing' | 'over'>('home');
  const [selectedItem, setSelectedItem] = useState<SearchItem | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [score, setScore] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [totalTime, setTotalTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [currentSettings, setCurrentSettings] = useState<GameSettings>({
    difficulty: Difficulty.Medium,
    mode: GameMode.SinglePlayer,
    questionsCount: 10,
    timeLimit: 10000
  });

  const handleGameStart = async (item: SearchItem, settings: GameSettings, tracks: any[]) => {
    try {
      setGameState('loading');
      setError(null);
      setCurrentSettings(settings);
      setSelectedItem(item);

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
      setGameState('playing');
    } catch (error) {
      console.error('Error starting game:', error);
      setError(error instanceof Error ? error.message : 'Failed to start game. Please try again.');
      setGameState('home');
    }
  };

  const handleGameOver = (playedQuestions: Question[]) => {
    const finalScore = playedQuestions.reduce((acc, q) => {
      if (q.isCorrect) {
        const timeBonus = Math.floor((q.timeLeft / currentSettings.timeLimit) * 100);
        return acc + 100 + timeBonus;
      }
      return acc;
    }, 0);

    const finalCorrectAnswers = playedQuestions.filter(q => q.isCorrect).length;
    const finalTotalTime = playedQuestions.reduce((acc, q) => 
      acc + (currentSettings.timeLimit - q.timeLeft), 0);

    setScore(finalScore);
    setCorrectAnswers(finalCorrectAnswers);
    setTotalTime(finalTotalTime);
    setQuestions(playedQuestions);
    setGameState('over');
  };

  const handlePlayAgain = async () => {
    if (selectedItem) {
      try {
        setGameState('loading');
        setError(null);
        setScore(0);
        setCorrectAnswers(0);
        setTotalTime(0);
        
        const tracks = await getArtistTracks(selectedItem.id);
        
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
        setGameState('playing');
      } catch (error) {
        console.error('Error restarting game:', error);
        setError(error instanceof Error ? error.message : 'Failed to restart game. Please try again.');
        setGameState('over');
      }
    }
  };

  const handlePlayWithSuggestion = async (item: SearchItem) => {
    try {
      setGameState('loading');
      const tracks = await getArtistTracks(item.id);
      handleGameStart(item, currentSettings, tracks);
    } catch (error) {
      console.error('Error starting game with suggestion:', error);
      setError('Failed to start game. Please try again.');
      setGameState('home');
    }
  };

  const handleHome = () => {
    setGameState('home');
    setScore(0);
    setCorrectAnswers(0);
    setTotalTime(0);
    setQuestions([]);
    setSelectedItem(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-spotify-black to-blue-900">
      {gameState === 'home' && (
        <Home onGameStart={handleGameStart} />
      )}

      {gameState === 'loading' && (
        <div className="min-h-screen flex items-center justify-center">
          <LoadingSpinner />
        </div>
      )}

      {gameState === 'playing' && selectedItem && (
        <Game
          questions={questions}
          settings={currentSettings}
          source={selectedItem}
          onGameOver={handleGameOver}
          onQuit={handleHome}
        />
      )}

      {gameState === 'over' && selectedItem && (
        <GameOver
          playedSongs={questions}
          onPlayAgain={handlePlayAgain}
          onBackToHome={handleHome}
        />
      )}

      {error && (
        <div className="fixed top-4 right-4 bg-red-500 text-white px-6 py-3 rounded-lg shadow-lg">
          {error}
        </div>
      )}
    </div>
  );
}

export default App; 
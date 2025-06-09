import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Question, GameSettings, SearchItem } from '../types/spotify';
import LoadingSpinner from './LoadingSpinner';
import Countdown from './Countdown';

interface PreloadedAudio {
  audio: HTMLAudioElement;
  loaded: boolean;
}

interface Props {
  questions: Question[];
  settings: GameSettings;
  source: SearchItem;
  onGameOver: (playedSongs: Question[]) => void;
  onQuit: () => void;
}

export default function Game({ questions, settings, source, onGameOver, onQuit }: Props) {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [totalTime, setTotalTime] = useState(0);
  const [timeLeft, setTimeLeft] = useState(settings.timeLimit);
  const [isPlaying, setIsPlaying] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);
  const [showCountdown, setShowCountdown] = useState(false);
  const [isPreloading, setIsPreloading] = useState(true);
  const [countdownValue, setCountdownValue] = useState(3);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [gameEnded, setGameEnded] = useState(false);
  const [loadedAudios, setLoadedAudios] = useState<HTMLAudioElement[]>([]);

  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const fadeOutRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const currentQuestion = questions[currentQuestionIndex];

  // Sound effects
  const tickSound = new Audio('/sounds/tick.mp3');
  const startSound = new Audio('/sounds/start.mp3');

  const formatTime = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    const decimals = Math.floor((ms % 1000) / 10);
    return `${seconds}.${decimals.toString().padStart(2, '0')}`;
  };

  const cleanup = () => {
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.currentTime = 0;
    }
    if (fadeOutRef.current) {
      clearInterval(fadeOutRef.current);
      fadeOutRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // Preload all audio files when component mounts
  useEffect(() => {
    const preloadAudios = async () => {
      setIsPreloading(true);
      console.log('Starting to preload audios for questions:', questions);
      
      const audioElements: HTMLAudioElement[] = [];
      
      for (let i = 0; i < questions.length; i++) {
        const question = questions[i];
        console.log(`Preloading audio for track ${i}:`, question.track.title);
        
        try {
          const audio = new Audio();
          await new Promise<void>((resolve, reject) => {
            audio.addEventListener('loadeddata', () => {
              console.log(`Audio ${i} loaded successfully:`, question.track.title);
              resolve();
            }, { once: true });
            
            audio.addEventListener('error', (error) => {
              console.error(`Error preloading audio ${i}:`, error);
              reject(error);
            }, { once: true });
            
            audio.src = question.track.preview;
            audio.load();
          });
          
          audioElements[i] = audio;
        } catch (error) {
          console.error(`Failed to load audio ${i}:`, error);
        }
      }
      
      console.log('All audios preloaded successfully:', audioElements.length);
      setLoadedAudios(audioElements);
      setIsPreloading(false);
      setShowCountdown(true);
    };

    preloadAudios();

    return () => {
      cleanup();
      loadedAudios.forEach(audio => {
        audio.pause();
        audio.src = '';
      });
      setLoadedAudios([]);
    };
  }, [questions]);

  const startNewQuestion = async () => {
    if (!currentQuestion) return;
    
    console.log('Starting new question:', {
      questionIndex: currentQuestionIndex,
      questionTitle: currentQuestion.track.title
    });
    
    cleanup();
    setIsTransitioning(false);
    setShowAnswer(false);
    setSelectedAnswer(null);
    setTimeLeft(settings.timeLimit);
    setTimerActive(false);
    setIsPlaying(false);

    try {
      const audioElement = loadedAudios[currentQuestionIndex];
      console.log('Retrieved audio element:', {
        found: !!audioElement,
        currentIndex: currentQuestionIndex,
        questionTitle: currentQuestion.track.title
      });

      if (!audioElement) {
        throw new Error('Audio not found for current question');
      }

      audioElement.currentTime = 0;
      audioElement.volume = 1;
      currentAudioRef.current = audioElement;
      
      await audioElement.play();
      setIsPlaying(true);
      setTimerActive(true);

      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          const newTime = Math.max(0, prev - 10);
          if (newTime === 0) {
            handleAnswer('');
            return 0;
          }
          return newTime;
        });
      }, 10);
    } catch (error) {
      console.error('Error playing audio:', error);
    }
  };

  const fadeOutAudio = () => {
    if (!currentAudioRef.current) return Promise.resolve();

    return new Promise<void>((resolve) => {
      const startVolume = currentAudioRef.current!.volume;
      const steps = 30;
      const fadeOutDuration = 1000;
      const stepTime = fadeOutDuration / steps;
      const volumeStep = startVolume / steps;
      
      let currentStep = 0;
      
      fadeOutRef.current = setInterval(() => {
        if (!currentAudioRef.current || currentStep >= steps) {
          if (fadeOutRef.current) {
            clearInterval(fadeOutRef.current);
            fadeOutRef.current = null;
          }
          resolve();
          return;
        }
        
        currentStep++;
        currentAudioRef.current.volume = Math.max(0, startVolume - (volumeStep * currentStep));
        
        if (currentStep === steps) {
          if (fadeOutRef.current) {
            clearInterval(fadeOutRef.current);
            fadeOutRef.current = null;
          }
          resolve();
        }
      }, stepTime);
    });
  };

  const handleAnswer = async (answer: string) => {
    if (showAnswer || !currentQuestion || isTransitioning) return;

    console.log('Handling answer:', {
      questionIndex: currentQuestionIndex,
      questionTitle: currentQuestion.track.title,
      givenAnswer: answer
    });

    // Clear the timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setIsTransitioning(true);
    setTimerActive(false);
    setSelectedAnswer(answer);
    setShowAnswer(true);

    // Calculate score
    const isCorrect = answer === currentQuestion.track.title;
    if (isCorrect) {
      const timeBonus = Math.floor((timeLeft / settings.timeLimit) * 100);
      setScore(prev => prev + 100 + timeBonus);
      setCorrectAnswers(prev => prev + 1);
    }

    // Update current question state
    const updatedQuestion = {
      ...currentQuestion,
      answered: true,
      isCorrect,
      timeLeft
    };
    questions[currentQuestionIndex] = updatedQuestion;

    setTotalTime(prev => prev + (settings.timeLimit - timeLeft));

    // Stop current audio immediately
    if (currentAudioRef.current) {
      await fadeOutAudio();
      currentAudioRef.current.pause();
      currentAudioRef.current.currentTime = 0;
    }

    // Check if game should end
    if (currentQuestionIndex + 1 >= questions.length) {
      console.log('Game ended');
      setGameEnded(true);
    } else {
      console.log('Moving to next question:', currentQuestionIndex + 1);
      
      // Wait before showing next question
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Move to next question
      setCurrentQuestionIndex(prev => prev + 1);
      setIsTransitioning(false);
      setShowAnswer(false);
      setSelectedAnswer(null);
      setTimeLeft(settings.timeLimit);
      
      // Start playing next audio
      try {
        const nextAudio = loadedAudios[currentQuestionIndex + 1];
        if (nextAudio) {
          console.log('Playing next audio:', questions[currentQuestionIndex + 1].track.title);
          nextAudio.currentTime = 0;
          nextAudio.volume = 1;
          currentAudioRef.current = nextAudio;
          await nextAudio.play();
          setTimerActive(true);
          
          // Start new timer
          timerRef.current = setInterval(() => {
            setTimeLeft(prev => {
              const newTime = Math.max(0, prev - 10);
              if (newTime === 0) {
                handleAnswer('');
                return 0;
              }
              return newTime;
            });
          }, 10);
        }
      } catch (error) {
        console.error('Error playing next audio:', error);
      }
    }
  };

  // Initial countdown
  useEffect(() => {
    if (!showCountdown) return;

    const startCountdown = () => {
      if (countdownValue > 0) {
        tickSound.play();
        const timer = setTimeout(() => {
          setCountdownValue(prev => prev - 1);
        }, 1000);
        return () => clearTimeout(timer);
      } else if (countdownValue === 0) {
        startSound.play();
        const timer = setTimeout(() => {
          setShowCountdown(false);
          startNewQuestion();
        }, 1000);
        return () => clearTimeout(timer);
      }
    };

    return startCountdown();
  }, [showCountdown, countdownValue]);

  useEffect(() => {
    if (gameEnded) {
      cleanup();
      const playedQuestions = questions.slice(0, currentQuestionIndex + 1).map(q => ({
        ...q,
        answered: true,
        isCorrect: q === currentQuestion ? selectedAnswer === q.track.title : q.isCorrect
      }));
      onGameOver(playedQuestions);
    }
  }, [gameEnded, questions, currentQuestionIndex, currentQuestion, selectedAnswer, onGameOver]);

  if (isPreloading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-spotify-black to-blue-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-white mb-4"></div>
          <div className="text-xl text-gray-300">Loading songs...</div>
        </div>
      </div>
    );
  }

  if (showCountdown) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-spotify-black to-blue-900 flex items-center justify-center">
        <div className="text-center">
          <div className="text-8xl font-bold text-white mb-8">
            {countdownValue === 0 ? "GO!" : countdownValue}
          </div>
          <div className="text-xl text-gray-300">Get ready to guess the song!</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-spotify-black to-blue-900">
      <div className="container mx-auto max-w-4xl min-h-screen p-4 md:p-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-2xl font-bold mb-2">
              Question {currentQuestionIndex + 1} of {questions.length}
            </h2>
            <p className="text-gray-300">Score: {score}</p>
          </div>
          <button
            onClick={() => setShowQuitConfirm(true)}
            className="px-4 py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
          >
            Quit Game
          </button>
        </div>

        <div className="glass-card p-6 rounded-xl mb-8">
          <div className="flex items-center justify-center mb-8">
            <div className="w-32 h-32 relative">
              {source.image && (
                <img
                  src={source.image}
                  alt={source.name}
                  className="w-full h-full object-cover rounded-lg"
                />
              )}
            </div>
          </div>

          <div className="text-center mb-8">
            <div className={`font-mono text-4xl mb-2 ${timeLeft <= 3000 ? 'text-red-500 animate-pulse' : ''}`}>
              {formatTime(timeLeft)}
            </div>
            <div className="text-gray-400">
              Guess the song from {source.name}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {currentQuestion.options.map((option) => (
              <motion.button
                key={option}
                onClick={() => !showAnswer && !isTransitioning && handleAnswer(option)}
                className={`
                  p-4 rounded-xl text-center transition-colors text-lg
                  ${showAnswer
                    ? option === currentQuestion.track.title
                      ? 'bg-green-500/20 text-green-400'
                      : option === selectedAnswer
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-gray-800/50 text-gray-400'
                    : 'bg-purple-500/10 hover:bg-purple-500/20 text-white'
                  }
                  ${isTransitioning ? 'cursor-not-allowed opacity-50' : ''}
                `}
                whileHover={!showAnswer && !isTransitioning ? { scale: 1.02 } : {}}
                whileTap={!showAnswer && !isTransitioning ? { scale: 0.98 } : {}}
                disabled={showAnswer || isTransitioning}
              >
                {option}
              </motion.button>
            ))}
          </div>
        </div>

        <AnimatePresence>
          {showQuitConfirm && (
            <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="glass-card p-6 rounded-xl max-w-md w-full"
              >
                <h3 className="text-xl font-bold mb-4">Quit Game?</h3>
                <p className="text-gray-300 mb-6">
                  Are you sure you want to quit? Your progress will be lost.
                </p>
                <div className="flex justify-end gap-4">
                  <button
                    onClick={() => setShowQuitConfirm(false)}
                    className="px-4 py-2 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={onQuit}
                    className="px-4 py-2 rounded-lg bg-red-500 text-white hover:bg-red-600"
                  >
                    Quit Game
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
} 
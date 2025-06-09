import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Question, GameSettings, SearchItem } from '../types/spotify';
import { useVolume } from '../context/VolumeContext';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  questions: Question[];
  settings: GameSettings;
  source: SearchItem;
  onGameOver: (playedSongs: Question[]) => void;
  onQuit: () => void;
}

export default function Game({ questions, settings, source, onGameOver, onQuit }: Props) {
  const { volume, isMuted } = useVolume();
  const { t } = useLanguage();
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(settings.timeLimit);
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
  const countdownSoundRef = useRef<HTMLAudioElement | null>(null);

  const currentQuestion = questions[currentQuestionIndex];

  // Sound effects
  const tickSound = useRef<HTMLAudioElement | null>(null);
  const startSound = useRef<HTMLAudioElement | null>(null);

  // Initialize sound effects
  useEffect(() => {
    tickSound.current = new Audio('/sounds/tick.mp3');
    startSound.current = new Audio('/sounds/start.mp3');

    return () => {
      // Cleanup sound effects
      if (tickSound.current) {
        tickSound.current.pause();
        tickSound.current.src = '';
      }
      if (startSound.current) {
        startSound.current.pause();
        startSound.current.src = '';
      }
      if (countdownSoundRef.current) {
        countdownSoundRef.current.pause();
        countdownSoundRef.current.src = '';
      }
    };
  }, []);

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
    if (countdownSoundRef.current) {
      countdownSoundRef.current.pause();
      countdownSoundRef.current.currentTime = 0;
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

  // Update audio volume when volume context changes
  useEffect(() => {
    const audioElements = [
      currentAudioRef.current,
      tickSound.current,
      startSound.current,
      countdownSoundRef.current,
      ...loadedAudios
    ].filter(Boolean);

    audioElements.forEach(audio => {
      if (audio) {
        audio.volume = isMuted ? 0 : volume / 100;
      }
    });
  }, [volume, isMuted, loadedAudios]);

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
    setSelectedAnswer(answer);
    setShowAnswer(true);

    // Update current question state
    const isCorrect = answer === currentQuestion.track.title;
    const updatedQuestion = {
      ...currentQuestion,
      answered: true,
      isCorrect,
      timeLeft
    };
    questions[currentQuestionIndex] = updatedQuestion;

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

    const playCountdownSound = async () => {
      if (countdownValue > 0) {
        // Stop previous sound if playing
        if (countdownSoundRef.current) {
          countdownSoundRef.current.pause();
          countdownSoundRef.current.currentTime = 0;
        }

        // Play tick sound
        if (tickSound.current) {
          countdownSoundRef.current = tickSound.current;
          try {
            countdownSoundRef.current.currentTime = 0;
            await countdownSoundRef.current.play();
          } catch (error) {
            console.error('Error playing tick sound:', error);
          }
        }

        const timer = setTimeout(() => {
          setCountdownValue(prev => prev - 1);
        }, 1000);
        return () => clearTimeout(timer);
      } else if (countdownValue === 0) {
        // Play start sound
        if (startSound.current) {
          countdownSoundRef.current = startSound.current;
          try {
            countdownSoundRef.current.currentTime = 0;
            await countdownSoundRef.current.play();
          } catch (error) {
            console.error('Error playing start sound:', error);
          }
        }

        const timer = setTimeout(() => {
          setShowCountdown(false);
          startNewQuestion();
        }, 1000);
        return () => clearTimeout(timer);
      }
    };

    playCountdownSound();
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
      <div className="min-h-screen bg-gradient-to-br from-[#0f1729] via-[#0a0f1d] to-[#1a0f2e] flex items-center justify-center font-['Outfit']">
        <div className="text-center">
          <div className="w-16 h-16 border-t-2 border-[#4ff4f9] border-solid rounded-full animate-spin mb-6"></div>
          <div className="text-xl text-[#4ff4f9]">{t('loading')}</div>
        </div>
      </div>
    );
  }

  if (showCountdown) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0f1729] via-[#0a0f1d] to-[#1a0f2e] flex items-center justify-center font-['Outfit']">
        <div className="text-center">
          <motion.div
            key={countdownValue}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            className="text-9xl font-black mb-8 bg-gradient-to-r from-[#4ff4f9] via-[#4facff] to-[#9c6fff] text-transparent bg-clip-text drop-shadow-[0_0_10px_rgba(79,244,249,0.3)]"
          >
            {countdownValue === 0 ? "GO!" : countdownValue}
          </motion.div>
          <div className="text-2xl font-medium text-[#4ff4f980]">{t('getReady')}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f1729] via-[#0a0f1d] to-[#1a0f2e] font-['Outfit']">
      <div className="container mx-auto max-w-4xl min-h-screen p-4 md:p-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-3xl font-bold mb-3 text-white">
              {t('question')} {currentQuestionIndex + 1} {t('of')} {questions.length}
            </h2>
            <p className="text-xl text-[#4ff4f980]">
              {t('score')}:{" "}
              <span className="text-[#4ff4f9]">
                {questions.slice(0, currentQuestionIndex + 1).reduce((acc, q) => {
                  if (q.isCorrect) {
                    const timeBonus = Math.floor((q.timeLeft / settings.timeLimit) * 100);
                    return acc + 100 + timeBonus;
                  }
                  return acc;
                }, 0)}
              </span>
            </p>
          </div>
          <button
            onClick={() => setShowQuitConfirm(true)}
            className="px-6 py-3 rounded-xl bg-[#ff4f4f20] text-[#ff4f4f] hover:bg-[#ff4f4f30] transition-all duration-300 font-medium"
          >
            {t('quit')}
          </button>
        </div>

        <div className="glass-card p-8 rounded-2xl bg-[#ffffff05] backdrop-blur-xl border border-[#ffffff10] shadow-[0_0_15px_rgba(79,244,249,0.1)] mb-8">
          <div className="flex items-center justify-center mb-8">
            <div className="w-40 h-40 relative rounded-2xl overflow-hidden shadow-[0_0_20px_rgba(79,244,249,0.2)]">
              {source.image && (
                <img
                  src={source.image}
                  alt={source.name}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          </div>

          <div className="text-center mb-12">
            <div className={`font-mono text-5xl mb-3 transition-colors duration-300 ${
              timeLeft <= 3000 ? 'text-[#ff4f4f] animate-pulse' : 'text-[#4ff4f9]'
            }`}>
              {formatTime(timeLeft)}
            </div>
            <div className="text-xl text-[#4ff4f980]">
              {t('guessFrom')} {source.name}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {currentQuestion.options.map((option) => (
              <motion.button
                key={option}
                onClick={() => !showAnswer && !isTransitioning && handleAnswer(option)}
                className={`
                  p-6 rounded-xl text-center transition-all duration-300 text-lg font-medium
                  ${showAnswer
                    ? option === currentQuestion.track.title
                      ? 'bg-[#4ff94f20] border-2 border-[#4ff94f] text-[#4ff94f] shadow-[0_0_15px_rgba(79,249,79,0.2)]'
                      : option === selectedAnswer
                        ? 'bg-[#ff4f4f20] border-2 border-[#ff4f4f] text-[#ff4f4f] shadow-[0_0_15px_rgba(255,79,79,0.2)]'
                        : 'bg-[#ffffff08] border border-[#ffffff10] text-[#ffffff60]'
                    : 'bg-[#ffffff08] border border-[#ffffff10] text-white hover:bg-[#ffffff10] hover:shadow-[0_0_15px_rgba(79,244,249,0.1)]'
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
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="glass-card p-8 rounded-2xl bg-[#ffffff08] backdrop-blur-xl border border-[#ffffff10] max-w-md w-full"
              >
                <h3 className="text-2xl font-bold mb-4 text-white">Quit Game?</h3>
                <p className="text-[#4ff4f980] mb-8 text-lg">
                  Are you sure you want to quit? Your progress will be lost.
                </p>
                <div className="flex justify-end gap-4">
                  <button
                    onClick={() => setShowQuitConfirm(false)}
                    className="px-6 py-3 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-white hover:bg-[#ffffff10] transition-all duration-300"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={onQuit}
                    className="px-6 py-3 rounded-xl bg-[#ff4f4f20] text-[#ff4f4f] hover:bg-[#ff4f4f30] transition-all duration-300"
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
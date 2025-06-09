import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { SearchItem } from '../types/spotify';
import { Question } from '../types/spotify';

interface GameProps {
  item: SearchItem;
  questions: Question[];
  onGameOver: (playedSongs: Question[]) => void;
  onQuit: () => void;
}

const Game = ({ item, questions, onGameOver, onQuit }: GameProps) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);

  const currentQuestion = questions[currentQuestionIndex];

  useEffect(() => {
    if (currentQuestion && audioRef.current) {
      audioRef.current.src = currentQuestion.track.preview;
      audioRef.current.play();
    }
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [currentQuestion]);

  const handleAnswer = (answer: string) => {
    if (showAnswer) return;

    const isCorrect = answer === currentQuestion.track.title;
    setShowAnswer(true);
    setSelectedAnswer(answer);

    const updatedQuestion = {
      ...currentQuestion,
      answered: true,
      isCorrect,
      selectedAnswer: answer
    };

    questions[currentQuestionIndex] = updatedQuestion;

    if (isCorrect) {
      setScore(prev => prev + 100);
    }

    setTimeout(() => {
      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex(prev => prev + 1);
        setShowAnswer(false);
        setSelectedAnswer(null);
      } else {
        onGameOver(questions);
      }
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-900 to-black text-white p-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={onQuit}
            className="text-gray-400 hover:text-white transition-colors"
          >
            ← Back
          </button>
          <div className="text-2xl font-bold">Score: {score}</div>
        </div>

        <div className="bg-purple-900 bg-opacity-30 rounded-lg p-6">
          <div className="flex items-center justify-center mb-8">
            <div className="w-32 h-32 relative">
              {item.image && (
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-full h-full object-cover rounded-lg"
                />
              )}
            </div>
          </div>

          <div className="text-center mb-8">
            <div className="text-2xl font-bold mb-2">
              Question {currentQuestionIndex + 1} of {questions.length}
            </div>
            <div className="text-gray-400">
              Guess the song from {item.name}
            </div>
          </div>

          <audio ref={audioRef} />

          <div className="grid grid-cols-2 gap-4">
            {currentQuestion.options.map((option, index) => (
              <motion.button
                key={index}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleAnswer(option)}
                disabled={showAnswer}
                className={`p-4 rounded-lg text-left transition-all ${
                  showAnswer
                    ? option === currentQuestion.track.title
                      ? 'bg-green-500'
                      : option === selectedAnswer
                      ? 'bg-red-500'
                      : 'bg-purple-900 bg-opacity-30'
                    : 'bg-purple-900 bg-opacity-30 hover:bg-opacity-40'
                }`}
              >
                {option}
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Game; 
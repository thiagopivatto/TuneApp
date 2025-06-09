import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { GameSettings, Difficulty, GameMode } from '../types/spotify';

interface Props {
  onComplete: (playerName: string, settings: GameSettings) => void;
}

export default function GameSetup({ onComplete }: Props) {
  const [playerName, setPlayerName] = useState('');
  const [settings, setSettings] = useState<GameSettings>({
    difficulty: Difficulty.Medium,
    mode: GameMode.SinglePlayer,
    questionsCount: 10,
    timeLimit: 10000
  });

  const difficultyOptions = [
    {
      value: Difficulty.Easy,
      label: 'Easy',
      description: 'More time to answer, simpler songs'
    },
    {
      value: Difficulty.Medium,
      label: 'Medium',
      description: 'Balanced difficulty'
    },
    {
      value: Difficulty.Hard,
      label: 'Hard',
      description: 'Less time, more challenging songs'
    }
  ];

  const questionCountOptions = [
    { value: 5, label: '5 Questions' },
    { value: 10, label: '10 Questions' },
    { value: 15, label: '15 Questions' },
    { value: 20, label: '20 Questions' }
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete(playerName.trim(), settings);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-spotify-black to-blue-900 p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-8 rounded-2xl"
        >
          <h1 className="text-3xl font-bold mb-8 text-center bg-clip-text text-transparent bg-gradient-to-r from-purple-400 via-pink-500 to-red-500">
            Game Setup
          </h1>

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Player Name */}
            <div>
              <label className="block text-lg font-medium mb-4">What's your name?</label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-purple-500/10 border border-purple-500/20 focus:border-purple-500/50 focus:outline-none text-white placeholder-purple-300/50"
                placeholder="Enter your name"
                required
              />
            </div>

            {/* Difficulty */}
            <div>
              <label className="block text-lg font-medium mb-4">Select Difficulty</label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {difficultyOptions.map((option) => (
                  <motion.button
                    key={option.value}
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, difficulty: option.value }))}
                    className={`p-4 rounded-xl text-left transition-all duration-300 ${
                      settings.difficulty === option.value
                        ? 'bg-purple-500/30 border-2 border-purple-500'
                        : 'bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/20'
                    }`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <div className="font-bold mb-1">{option.label}</div>
                    <div className="text-sm text-purple-300">{option.description}</div>
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Questions */}
            <div>
              <label className="block text-lg font-medium mb-4">Number of Questions</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {questionCountOptions.map((option) => (
                  <motion.button
                    key={option.value}
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, questionsCount: option.value }))}
                    className={`p-4 rounded-xl text-center transition-all duration-300 ${
                      settings.questionsCount === option.value
                        ? 'bg-purple-500/30 border-2 border-purple-500'
                        : 'bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/20'
                    }`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {option.label}
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Time Limit */}
            <div>
              <label className="block text-lg font-medium mb-4">Time Limit</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[5, 10, 15, 20].map((seconds) => (
                  <motion.button
                    key={seconds}
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, timeLimit: seconds * 1000 }))}
                    className={`p-4 rounded-xl text-center transition-all duration-300 ${
                      settings.timeLimit === seconds * 1000
                        ? 'bg-purple-500/30 border-2 border-purple-500'
                        : 'bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/20'
                    }`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {seconds} seconds
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Submit Button */}
            <motion.button
              type="submit"
              className="w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl font-bold text-lg shadow-lg hover:from-purple-700 hover:to-pink-700"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={!playerName.trim()}
            >
              Start Game
            </motion.button>
          </form>
        </motion.div>
      </div>
    </div>
  );
} 
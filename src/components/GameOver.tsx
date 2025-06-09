import React from 'react';
import { Question } from '../types/spotify';
import { motion } from 'framer-motion';

interface Props {
  playedSongs: Question[];
  onPlayAgain: () => void;
  onBackToHome: () => void;
}

export default function GameOver({ playedSongs, onPlayAgain, onBackToHome }: Props) {
  // Calculate statistics
  const totalQuestions = playedSongs.length;
  const correctAnswers = playedSongs.filter(song => song.isCorrect).length;
  const score = playedSongs.reduce((acc, song) => {
    if (song.isCorrect) {
      const timeBonus = Math.floor((song.timeLeft / 10000) * 100); // Assuming 10s time limit
      return acc + 100 + timeBonus;
    }
    return acc;
  }, 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-spotify-black to-blue-900 p-4">
      <div className="container mx-auto max-w-4xl">
        <div className="glass-card p-6 rounded-xl">
          <h1 className="text-4xl font-bold text-center mb-8">Game Over</h1>

          {/* Statistics Section */}
          <div className="grid grid-cols-2 gap-4 mb-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="glass-card p-4 rounded-lg text-center"
            >
              <h3 className="text-lg text-gray-400 mb-2">Score</h3>
              <p className="text-3xl font-bold text-gradient">{score}</p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="glass-card p-4 rounded-lg text-center"
            >
              <h3 className="text-lg text-gray-400 mb-2">Correct</h3>
              <p className="text-3xl font-bold text-gradient">{correctAnswers}/{totalQuestions}</p>
            </motion.div>
          </div>

          {/* Songs List */}
          <div className="space-y-4 mb-8">
            <h2 className="text-2xl font-semibold mb-4">Songs Played:</h2>
            {playedSongs.map((song, index) => (
              <motion.div
                key={song.track.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`flex items-center space-x-4 p-4 rounded-lg ${
                  song.isCorrect ? 'bg-green-500/20' : 'bg-red-500/20'
                }`}
              >
                {song.track.album?.cover && (
                  <img
                    src={song.track.album.cover}
                    alt={song.track.album.title}
                    className="w-16 h-16 rounded-md"
                  />
                )}
                <div className="flex-1">
                  <h3 className="font-semibold">{song.track.title}</h3>
                  <p className="text-gray-400">{song.track.artist.name}</p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${song.isCorrect ? 'text-green-400' : 'text-red-400'}`}>
                    {song.isCorrect ? '+100' : '0'}
                  </p>
                  {song.isCorrect && song.timeLeft && (
                    <p className="text-green-400">+{Math.floor((song.timeLeft / 10000) * 100)}</p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex justify-center space-x-4">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onPlayAgain}
              className="px-6 py-3 rounded-lg bg-green-500 text-white font-semibold hover:bg-green-600 transition-colors"
            >
              Play Again
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onBackToHome}
              className="px-6 py-3 rounded-lg bg-gray-800 text-gray-300 font-semibold hover:bg-gray-700 transition-colors"
            >
              Back to Home
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
} 
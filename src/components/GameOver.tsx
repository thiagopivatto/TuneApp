import { motion } from 'framer-motion';
import { Question } from '../types/spotify';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  playedSongs: Question[];
  onPlayAgain: () => void;
  onBackToHome: () => void;
}

export default function GameOver({ playedSongs, onPlayAgain, onBackToHome }: Props) {
  const { t } = useLanguage();
  
  // Calculate statistics
  const totalQuestions = playedSongs.length;
  const correctAnswers = playedSongs.filter(song => song.isCorrect).length;
  const score = playedSongs.reduce((acc, song) => {
    if (song.isCorrect) {
      const timeBonus = Math.floor((song.timeLeft / 10000) * 100);
      return acc + 100 + timeBonus;
    }
    return acc;
  }, 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f1729] via-[#0a0f1d] to-[#1a0f2e] p-4 font-['Outfit']">
      <div className="container mx-auto max-w-4xl">
        <div className="glass-card p-8 rounded-2xl bg-[#ffffff05] backdrop-blur-xl border border-[#ffffff10] shadow-[0_0_15px_rgba(79,244,249,0.1)]">
          <h1 className="text-5xl font-black text-center mb-12 bg-gradient-to-r from-[#4ff4f9] via-[#4facff] to-[#9c6fff] text-transparent bg-clip-text drop-shadow-[0_0_10px_rgba(79,244,249,0.3)]">
            {t('gameOver')}
          </h1>

          {/* Statistics Section */}
          <div className="grid grid-cols-2 gap-6 mb-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="glass-card p-6 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-center"
            >
              <h3 className="text-lg text-[#4ff4f980] mb-2">{t('score')}</h3>
              <p className="text-4xl font-bold text-[#4ff4f9]">{score}</p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="glass-card p-6 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-center"
            >
              <h3 className="text-lg text-[#4ff4f980] mb-2">{t('correct')}</h3>
              <p className="text-4xl font-bold text-[#4ff4f9]">{correctAnswers}/{totalQuestions}</p>
            </motion.div>
          </div>

          {/* Songs List */}
          <div className="space-y-6 mb-12">
            <h2 className="text-2xl font-bold mb-6 text-white">{t('songsPlayed')}</h2>
            {playedSongs.map((song, index) => (
              <motion.div
                key={song.track.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`flex items-center space-x-4 p-4 rounded-xl ${
                  song.isCorrect 
                    ? 'bg-[#4ff94f10] border border-[#4ff94f40]' 
                    : 'bg-[#ff4f4f10] border border-[#ff4f4f40]'
                }`}
              >
                {song.track.album?.cover && (
                  <img
                    src={song.track.album.cover}
                    alt={song.track.album.title}
                    className="w-20 h-20 rounded-lg object-cover"
                  />
                )}
                <div className="flex-1">
                  <h3 className="font-semibold text-white text-lg">{song.track.title}</h3>
                  <p className="text-[#4ff4f980]">{song.track.artist.name}</p>
                </div>
                <div className="text-right">
                  <p className={`font-bold text-lg ${
                    song.isCorrect ? 'text-[#4ff94f]' : 'text-[#ff4f4f]'
                  }`}>
                    {song.isCorrect ? '+100' : '0'}
                  </p>
                  {song.isCorrect && song.timeLeft && (
                    <p className="text-[#4ff94f]">+{Math.floor((song.timeLeft / 10000) * 100)}</p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-4">
            <button
              onClick={onPlayAgain}
              className="flex-1 py-4 px-8 rounded-xl font-bold text-lg transition-all duration-300
                bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] hover:shadow-[0_0_20px_rgba(79,244,249,0.4)]
                text-black hover:scale-[1.02]"
            >
              {t('playAgain')}
            </button>
            <button
              onClick={onBackToHome}
              className="flex-1 py-4 px-8 rounded-xl font-bold text-lg transition-all duration-300
                bg-[#ffffff08] border border-[#ffffff20] text-white
                hover:bg-[#ffffff10] hover:border-[#ffffff30] hover:scale-[1.02]"
            >
              {t('backToHome')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
} 
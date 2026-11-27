import { useLanguage } from '../context/LanguageContext';
import { Language } from '../context/LanguageContext';

export default function LanguageSelector() {
  const { language, setLanguage } = useLanguage();

  const languages: { code: Language; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'pt', name: 'Português' },
    { code: 'es', name: 'Español' }
  ];

  return (
    <select
      value={language}
      onChange={(e) => setLanguage(e.target.value as Language)}
      className="py-2 px-4 rounded-xl font-medium transition-all duration-300
        bg-[#ffffff08] border border-[#ffffff20] text-white
        hover:bg-[#ffffff10] hover:border-[#ffffff30] hover:scale-[1.02]
        focus:outline-none focus:border-[#4ff4f940] focus:ring-1 focus:ring-[#4ff4f940]
        appearance-none cursor-pointer"
      style={{
        backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 1rem center',
        backgroundSize: '1em',
        paddingRight: '2.5rem'
      }}
    >
      {languages.map((lang) => (
        <option key={lang.code} value={lang.code} className="bg-[#0f1729] text-white">
          {lang.name}
        </option>
      ))}
    </select>
  );
} 
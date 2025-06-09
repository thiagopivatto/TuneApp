export const API_CONFIG = {
  DEEZER_API_URL: 'https://api.deezer.com',
  CORS_PROXIES: [
    'https://corsproxy.io/?',
    'https://proxy.cors.sh/',
    'https://api.allorigins.win/raw?url='
  ],
  TIMEOUT: 15000, // 15 seconds
  CACHE_DURATION: 5 * 60 * 1000, // 5 minutes
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000, // 1 second
};

export const getProxyUrl = (index: number = 0) => {
  return API_CONFIG.CORS_PROXIES[index % API_CONFIG.CORS_PROXIES.length];
};

export const buildProxyUrl = (url: string, proxyIndex: number = 0) => {
  const proxyUrl = getProxyUrl(proxyIndex);
  return `${proxyUrl}${encodeURIComponent(url)}`;
}; 
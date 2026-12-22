import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.nossaagenda',
  appName: 'Nossa Agenda',
  webDir: 'dist',
  // O APK carrega o site ao vivo: cada deploy na Vercel atualiza o PWA
  // e o APK juntos, sem reinstalar. Contrapartida: sem internet o APK
  // não abre (não há mais cópia local dos arquivos web).
  server: {
    url: 'https://app-casal-felipeabdos-projects.vercel.app',
    cleartext: false,
  },
};

export default config;

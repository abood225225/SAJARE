import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.sediqi.familytree',
  appName: 'شجره صدیقی',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      'mashayekhkarian.ir',
      '*.mashayekhkarian.ir',
      '*.googleapis.com',
      '*.firebaseapp.com',
      '*.google.com',
      'ais-pre-gc2mw65bwstjkcrctnijm2-64644908333.europe-west1.run.app',
    ],
  },
  android: {
    backgroundColor: '#122e23',
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;

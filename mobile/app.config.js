// Төрт қосымша бір кодтан жиналады. Қайсысы екенін EXPO_PUBLIC_APP айтады: seller, client, courier, admin
const apps = require('./apps.json');
const key = process.env.EXPO_PUBLIC_APP || 'seller';
const app = apps[key];
if (!app) throw new Error(`EXPO_PUBLIC_APP қате: ${key}. Мүмкін мәндер: ${Object.keys(apps).join(', ')}`);
if (process.env.EAS_BUILD && !/^https:/.test(process.env.EXPO_PUBLIC_API_URL || '')) throw new Error('EXPO_PUBLIC_API_URL берілмеген: сервердің https мекенжайын көрсетіңіз');

module.exports = {
  expo: {
    name: app.name,
    slug: `tasy-${key}`,
    scheme: `tasy-${key}`,
    version: '1.0.0',
    orientation: 'portrait',
    icon: `./assets/${key}/icon.png`,
    userInterfaceStyle: 'automatic',
    ios: { supportsTablet: false, bundleIdentifier: `kz.tasy.${key}` },
    android: { package: `kz.tasy.${key}`, adaptiveIcon: { backgroundColor: app.color, foregroundImage: `./assets/${key}/foreground.png` } },
    web: { favicon: `./assets/${key}/icon.png` },
    plugins: ['expo-secure-store'],
    splash: { backgroundColor: app.color, image: `./assets/${key}/icon.png`, resizeMode: 'contain' },
  },
};

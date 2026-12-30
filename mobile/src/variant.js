import apps from '../apps.json';
// В вебе приложение выбирает страница (window.TASY_APP), в сборке для телефона — EXPO_PUBLIC_APP
export const KEY = globalThis.TASY_APP || process.env.EXPO_PUBLIC_APP || 'seller';
export const APP = apps[KEY];
export const appFor = (role) => Object.values(apps).find((a) => a.roles.includes(role));
export const DEMO_LOGIN = { seller: ['77000000004', 'seller123'], client: ['77000000005', 'client123'], courier: ['77000000003', 'courier123'], admin: ['77000000001', 'admin123'] }[KEY];

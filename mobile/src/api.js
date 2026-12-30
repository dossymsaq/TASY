import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { KEY as APP_KEY } from './variant';

// Адрес сервера. Задайте EXPO_PUBLIC_API_URL, например: EXPO_PUBLIC_API_URL=https://api.example.kz
// Веб-версия без этой настройки обращается к тому же серверу, с которого открыта
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'web' && !__DEV__ ? globalThis.location.origin : 'http://localhost:3000')).replace(/\/$/, '');
export const trackLink = (o) => `${globalThis.TASY_SITE || API_URL}/t/${o.code}`;

let token = null;
const KEY = 'tasy_token_' + APP_KEY;

const read = async (k) => { try { return Platform.OS === 'web' ? globalThis.localStorage.getItem(k) : await SecureStore.getItemAsync(k); } catch { return null; } };
const write = async (k, v) => {
  try {
    if (Platform.OS === 'web') v ? globalThis.localStorage.setItem(k, v) : globalThis.localStorage.removeItem(k);
    else v ? await SecureStore.setItemAsync(k, v) : await SecureStore.deleteItemAsync(k);
  } catch {}
};
// Последние отслеживаемые коды хранятся только на этом телефоне
const CODES = 'tasy_codes';
export const loadCodes = async () => { try { return JSON.parse(await read(CODES)) || []; } catch { return []; } };
export const saveCodes = (list) => write(CODES, JSON.stringify(list));
export const loadToken = async () => (token = await read(KEY));
export async function saveToken(t) { token = t; await write(KEY, t); }

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(API_URL + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error('Сервермен байланыс жоқ'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Қате'); e.status = res.status; throw e; }
  return data;
}

export const money = (n) => Number(n || 0).toLocaleString('ru-RU') + ' ₸';
export const phone = (p) => (p ? `+${p[0]} ${p.slice(1, 4)} ${p.slice(4, 7)} ${p.slice(7, 9)} ${p.slice(9)}` : '');
export const date = (s) => {
  if (!s) return '';
  const d = new Date(s.replace(' ', 'T') + 'Z');
  const z = (n) => String(n).padStart(2, '0');
  return `${z(d.getDate())}.${z(d.getMonth() + 1)} ${z(d.getHours())}:${z(d.getMinutes())}`;
};

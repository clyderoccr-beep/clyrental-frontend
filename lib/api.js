import axios from 'axios';
import { getCurrentFirebaseToken } from './firebase';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const api = axios.create({ baseURL: API_BASE_URL });

api.interceptors.request.use(async (config) => {
  if (typeof window !== 'undefined') {
    const firebaseToken = await getCurrentFirebaseToken();
    const token = firebaseToken || window.localStorage.getItem('clyrental_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function isLoggedIn() {
  return typeof window !== 'undefined' && Boolean(window.localStorage.getItem('clyrental_token'));
}

export default api;

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

interface User {
  id: string;
  username: string;
  createdAt?: string;
}

const API = '/auth';

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(localStorage.getItem('accessToken'));
  const refreshTokenValue = ref<string | null>(localStorage.getItem('refreshToken'));
  const user = ref<User | null>(null);
  const faceDescriptorRaw = localStorage.getItem('faceDescriptor');
  const faceDescriptor = ref<number[] | null>(faceDescriptorRaw ? JSON.parse(faceDescriptorRaw) : null);

  const isAuthenticated = computed(() => !!accessToken.value);

  function persist() {
    if (accessToken.value) {
      localStorage.setItem('accessToken', accessToken.value);
    } else {
      localStorage.removeItem('accessToken');
    }
    if (refreshTokenValue.value) {
      localStorage.setItem('refreshToken', refreshTokenValue.value);
    } else {
      localStorage.removeItem('refreshToken');
    }
    if (faceDescriptor.value) {
      localStorage.setItem('faceDescriptor', JSON.stringify(faceDescriptor.value));
    } else {
      localStorage.removeItem('faceDescriptor');
    }
  }

  function clearAll() {
    accessToken.value = null;
    refreshTokenValue.value = null;
    user.value = null;
    faceDescriptor.value = null;
    persist();
  }

  async function apiCall(path: string, options: RequestInit = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };
    if (accessToken.value) {
      headers['Authorization'] = `Bearer ${accessToken.value}`;
    }
    return fetch(`${API}${path}`, { ...options, headers });
  }

  async function register(username: string, password: string, fd: number[]) {
    const res = await apiCall('/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, faceDescriptor: fd }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    accessToken.value = data.accessToken;
    refreshTokenValue.value = data.refreshToken;
    user.value = data.user;
    faceDescriptor.value = fd;
    persist();
  }

  async function login(fd: number[]) {
    const res = await apiCall('/login', {
      method: 'POST',
      body: JSON.stringify({ faceDescriptor: fd }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Face not recognized');
    accessToken.value = data.accessToken;
    refreshTokenValue.value = data.refreshToken;
    user.value = data.user;
    faceDescriptor.value = data.faceDescriptor ?? null;
    persist();
  }

  async function loginWithPassword(username: string, password: string) {
    const res = await apiCall('/login/password', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Invalid credentials');
    accessToken.value = data.accessToken;
    refreshTokenValue.value = data.refreshToken;
    user.value = data.user;
    faceDescriptor.value = data.faceDescriptor ?? null;
    persist();
  }

  async function refreshToken() {
    if (!refreshTokenValue.value) throw new Error('No refresh token');
    const res = await apiCall('/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refreshTokenValue.value }),
    });
    const data = await res.json();
    if (!res.ok) {
      logout();
      throw new Error(data.error || 'Token refresh failed');
    }
    accessToken.value = data.accessToken;
    refreshTokenValue.value = data.refreshToken;
    persist();
  }

  async function fetchDescriptor() {
    try {
      const res = await apiCall('/descriptor');
      if (res.ok) {
        const data = await res.json();
        faceDescriptor.value = data.faceDescriptor ?? null;
        persist();
      }
    } catch { /* ignore */ }
  }

  async function fetchMe() {
    try {
      const res = await apiCall('/me');
      if (!res.ok) {
        if (res.status === 401) {
          await refreshToken();
          const retry = await apiCall('/me');
          if (!retry.ok) { logout(); return; }
          user.value = (await retry.json()).user;
          return;
        }
        logout();
        return;
      }
      user.value = (await res.json()).user;
    } catch {
      logout();
    }
  }

  function logout() {
    if (refreshTokenValue.value) {
      apiCall('/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: refreshTokenValue.value }),
      }).catch(() => {});
    }
    clearAll();
  }

  return {
    accessToken,
    refreshToken: refreshTokenValue,
    user,
    faceDescriptor,
    isAuthenticated,
    register,
    login,
    loginWithPassword,
    doRefreshToken: refreshToken,
    fetchDescriptor,
    fetchMe,
    logout,
  };
});

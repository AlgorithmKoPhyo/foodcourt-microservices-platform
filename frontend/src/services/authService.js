import { apiRequest, SERVICES } from '@/lib/apiClient';

export const authService = {
  login: (payload) =>
    apiRequest(SERVICES.auth, '/api/v1/auth/login', { method: 'POST', body: payload }),
  verify2FA: (payload) =>
    apiRequest(SERVICES.auth, '/api/v1/auth/2fa/verify', { method: 'POST', body: payload }),
};

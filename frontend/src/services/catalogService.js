import { apiRequest, SERVICES } from '@/lib/apiClient';

export const catalogService = {
  getStalls: (token) =>
    apiRequest(SERVICES.menu, '/api/v1/stalls', { token }).catch(() => ({ data: [] })),
  getMenuItems: (token) =>
    apiRequest(SERVICES.menu, '/api/v1/menu-items', { token }).catch(() => ({ data: [] })),
};

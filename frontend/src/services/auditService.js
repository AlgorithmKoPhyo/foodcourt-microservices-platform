import { apiRequest, SERVICES } from '@/lib/apiClient';

export const auditService = {
  getLogs: (limit = 25, token) =>
    apiRequest(SERVICES.audit, `/api/v1/audit/logs?limit=${limit}`, { token }).catch(() => ({ logs: [] })),
  getHeartbeats: (token) =>
    apiRequest(SERVICES.audit, '/api/v1/health-monitor/heartbeats', { token }).catch(() => ({ heartbeats: [] })),
  sendHeartbeat: (payload, token) =>
    apiRequest(SERVICES.audit, '/api/v1/health-monitor/heartbeat', {
      method: 'POST',
      body: payload,
      token,
    }),
};

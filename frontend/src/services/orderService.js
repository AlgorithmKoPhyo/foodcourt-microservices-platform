import { apiRequest, SERVICES } from '@/lib/apiClient';

export const orderService = {
  createOrder: (payload, token) =>
    apiRequest(SERVICES.order, '/api/v1/orders', { method: 'POST', body: payload, token }),
};

export const billingService = {
  confirmPayment: (payload, idempotencyKey, token) =>
    apiRequest(SERVICES.billing, '/api/v1/payments/confirm', {
      method: 'POST',
      body: payload,
      token,
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
};

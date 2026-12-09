'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CreditCard, CheckCircle2 } from 'lucide-react';
import { orderService } from '@/services/orderService';
import { useFoodCourt } from '@/context/FoodCourtContext';

export default function PosPage() {
  const { auth } = useFoodCourt();
  const [orderId, setOrderId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const idemKey = `pos-${orderId.trim()}-${Date.now()}`;
      const res = await orderService.confirmPayment(
        {
          order_id: orderId.trim(),
          idempotency_key: idemKey,
          payment_method: method,
          amount: Number(amount),
        },
        idemKey,
        auth?.token
      );
      setReceipt(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <header className="mb-6 flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Cashier Payment POS</h1>
            <p className="text-xs text-slate-400">Idempotent payment confirmation (CASH / MMQR / WALLET)</p>
          </div>
        </div>
        <Link href="/dashboard" className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">
          Dashboard
        </Link>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-800 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleConfirm} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/85 p-6">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Order ID</label>
          <input
            type="text"
            required
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="ord_123456"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Amount (MMK)</label>
            <input
              type="number"
              required
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Payment Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            >
              <option value="CASH">CASH</option>
              <option value="MMQR">MMQR</option>
              <option value="WALLET">WALLET</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {loading ? 'Confirming...' : 'Confirm Payment'}
        </button>
      </form>

      {receipt && (
        <div className="mt-6 rounded-2xl border border-emerald-800/70 bg-emerald-950/30 p-5">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            <span>Payment Confirmed</span>
          </div>
          <pre className="max-h-60 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] text-slate-200">
            {JSON.stringify(receipt, null, 2)}
          </pre>
        </div>
      )}
    </main>
  );
}

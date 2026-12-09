'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Minus, Plus, Receipt } from 'lucide-react';
import { orderService, billingService } from '@/services/orderService';
import { useFoodCourt } from '@/context/FoodCourtContext';

export default function CheckoutPage() {
  const {
    auth,
    tableCode,
    setTableCode,
    groupedByStall,
    totalAmount,
    updateQty,
    clearCart,
  } = useFoodCourt();

  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderResult, setOrderResult] = useState(null);

  const handleCheckout = async () => {
    if (groupedByStall.length === 0) return;
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        table_code: tableCode,
        payment_method: paymentMethod,
        stalls: groupedByStall.map((group) => ({
          stall_id: group.stall_id,
          items: group.items.map((i) => ({
            menu_item_id: i.item_id,
            name: i.name,
            qty: i.qty,
            price: i.price,
          })),
        })),
      };

      const orderRes = await orderService.createOrder(payload, auth?.token);
      const orderId = orderRes.data?._id || orderRes.data?.id || orderRes.order_id || orderRes._id;
      const idempotencyKey = `idem-${orderId || Date.now()}`;

      let paymentRes = null;
      if (orderId) {
        paymentRes = await billingService
          .confirmPayment(
            {
              order_id: orderId,
              idempotency_key: idempotencyKey,
              payment_method: paymentMethod,
              amount: totalAmount,
            },
            idempotencyKey,
            auth?.token
          )
          .catch(() => null);
      }

      setOrderResult({ order: orderRes, payment: paymentRes });
      clearCart();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/menu"
          className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-amber-400"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Menu</span>
        </Link>
        <h1 className="text-lg font-semibold text-white">Multi-Stall Cart Checkout</h1>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-800 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {orderResult ? (
        <div className="rounded-2xl border border-emerald-800/70 bg-emerald-950/30 p-6">
          <div className="mb-3 flex items-center gap-2 text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
            <h2 className="text-base font-semibold">Order Submitted</h2>
          </div>
          <p className="mb-4 text-xs text-slate-300">
            Order routing to stalls and billing confirmation recorded.
          </p>
          <pre className="max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] text-slate-200">
            {JSON.stringify(orderResult, null, 2)}
          </pre>
          <div className="mt-4">
            <Link
              href="/menu"
              className="inline-block rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              Order More Items
            </Link>
          </div>
        </div>
      ) : groupedByStall.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <p className="mb-4 text-sm text-slate-400">Your multi-stall cart is empty.</p>
          <Link
            href="/menu"
            className="inline-block rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Browse QR Menu
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Table Code</label>
              <input
                type="text"
                value={tableCode}
                onChange={(e) => setTableCode(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              >
                <option value="CASH">CASH</option>
                <option value="MMQR">MMQR</option>
                <option value="WALLET">WALLET</option>
              </select>
            </div>
          </div>

          {groupedByStall.map((group) => (
            <div
              key={group.stall_id}
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-4"
            >
              <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-sm font-semibold text-amber-300">{group.stall_name}</span>
                <span className="text-xs text-slate-400">
                  Subtotal: {group.subtotal.toLocaleString()} MMK
                </span>
              </div>

              <div className="divide-y divide-slate-800/70">
                {group.items.map((item) => (
                  <div key={item.cartKey} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm font-medium text-white">{item.name}</p>
                      <p className="text-xs text-slate-400">
                        {Number(item.price).toLocaleString()} MMK each
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(item.cartKey, -1)}
                        className="rounded border border-slate-700 p-1 text-slate-200 hover:bg-slate-800"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-semibold">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.cartKey, 1)}
                        className="rounded border border-slate-700 p-1 text-slate-200 hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Receipt className="h-4 w-4 text-amber-400" />
              <span>Total Amount</span>
            </div>
            <span className="text-lg font-bold text-emerald-300">
              {totalAmount.toLocaleString()} MMK
            </span>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleCheckout}
            className="w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? 'Processing Order & Payment...' : 'Confirm Multi-Stall Order'}
          </button>
        </div>
      )}
    </main>
  );
}

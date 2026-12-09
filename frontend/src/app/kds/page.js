'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChefHat, Radio, RefreshCw } from 'lucide-react';
import { orderService } from '@/services/orderService';
import { useSocketRoom } from '@/hooks/useSocketRoom';
import { useFoodCourt } from '@/context/FoodCourtContext';

const NEXT_STATUS = {
  PENDING: 'PREPARING',
  PREPARING: 'READY',
  READY: 'SERVED',
};

export default function KdsPage() {
  const { auth } = useFoodCourt();
  const [stallFilter, setStallFilter] = useState('');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await orderService.getLiveQueue(stallFilter.trim() || undefined, auth?.token);
      const list = res.data || res.orders || res.sub_orders || (Array.isArray(res) ? res : []);
      setTickets(list);
    } finally {
      setLoading(false);
    }
  }, [stallFilter, auth?.token]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const rooms = stallFilter.trim() ? [`stall:${stallFilter.trim()}`, 'queue:court'] : ['queue:court'];
  const { connected } = useSocketRoom(rooms, useCallback(() => {
    loadQueue();
  }, [loadQueue]));

  const advanceStatus = async (ticket) => {
    const id = ticket._id || ticket.id || ticket.sub_order_id;
    const next = NEXT_STATUS[ticket.status] || 'PREPARING';
    if (!id) return;
    await orderService.updateSubOrderStatus(id, next, auth?.token);
    loadQueue();
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <ChefHat className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Stall KDS Live Board</h1>
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <Radio className={`h-3.5 w-3.5 ${connected ? 'text-emerald-400' : 'text-rose-400'}`} />
              <span>Realtime: {connected ? 'Connected (:4005)' : 'Disconnected'}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={stallFilter}
            onChange={(e) => setStallFilter(e.target.value)}
            placeholder="Filter by stall_id (optional)"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={loadQueue}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <Link href="/pos" className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">
            POS
          </Link>
          <Link href="/dashboard" className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">
            Dashboard
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-400">
          No active KDS tickets in queue.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tickets.map((t, idx) => {
            const id = t._id || t.id || t.sub_order_id || idx;
            const status = t.status || 'PENDING';
            return (
              <div key={id} className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/85 p-4">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-300">
                      Table {t.table_code || t.table_id || 'T01'}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                      {status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">Stall: {t.stall_id || 'N/A'}</p>
                  <ul className="mt-3 space-y-1 text-sm text-white">
                    {(t.items || []).map((item, i) => (
                      <li key={i} className="flex justify-between text-xs">
                        <span>{item.name || item.menu_item_id}</span>
                        <span className="text-amber-300">x{item.qty || 1}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {NEXT_STATUS[status] && (
                  <button
                    type="button"
                    onClick={() => advanceStatus(t)}
                    className="mt-4 w-full rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Mark {NEXT_STATUS[status]}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, ShieldAlert, Activity } from 'lucide-react';
import { catalogService } from '@/services/catalogService';
import { auditService } from '@/services/auditService';
import { orderService } from '@/services/orderService';
import { useFoodCourt } from '@/context/FoodCourtContext';

export default function DashboardPage() {
  const { auth } = useFoodCourt();
  const [items, setItems] = useState([]);
  const [logs, setLogs] = useState([]);
  const [heartbeats, setHeartbeats] = useState([]);
  const [zReport, setZReport] = useState(null);

  const loadAll = async () => {
    const [menuRes, logRes, hbRes, zRes] = await Promise.all([
      catalogService.getMenuItems(auth?.token),
      auditService.getLogs(15, auth?.token),
      auditService.getHeartbeats(auth?.token),
      orderService.getZReport(auth?.token),
    ]);
    setItems(menuRes.data || menuRes.items || menuRes.menuItems || (Array.isArray(menuRes) ? menuRes : []));
    setLogs(logRes.logs || logRes.data || []);
    setHeartbeats(hbRes.heartbeats || hbRes.data || []);
    setZReport(zRes.data || zRes.report || zRes || null);
  };

  useEffect(() => {
    loadAll();
  }, [auth?.token]);

  const handleToggle86 = async (item) => {
    const id = item._id || item.id;
    const next86 = !(item.is_86 || item.stock_status === '86');
    await catalogService.toggle86(id, next86, auth?.token);
    loadAll();
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Stall Owner & Manager Dashboard</h1>
            <p className="text-xs text-slate-400">86 Stock Controls • Z-Report Analytics • Device Heartbeats & WORM Audit</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/menu" className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">Menu</Link>
          <Link href="/kds" className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">KDS</Link>
          <Link href="/pos" className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800">POS</Link>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <h2 className="mb-3 text-sm font-semibold text-amber-300">Menu 86 Stock Manager</h2>
          <div className="divide-y divide-slate-800/70 max-h-72 overflow-auto">
            {items.map((item) => {
              const id = item._id || item.id;
              const is86 = Boolean(item.is_86 || item.stock_status === '86');
              return (
                <div key={id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-medium text-white">{item.name}</p>
                    <p className="text-slate-400">{item.stall_name || item.stall_id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle86(item)}
                    className={`rounded px-2.5 py-1 font-semibold ${
                      is86 ? 'bg-rose-600 text-white' : 'bg-emerald-600/20 text-emerald-300 border border-emerald-700/60'
                    }`}
                  >
                    {is86 ? '86 ON (Restore)' : 'Available (Set 86)'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <Activity className="h-4 w-4" />
            <span>Device Heartbeats ({heartbeats.length})</span>
          </div>
          <div className="space-y-2 max-h-72 overflow-auto text-xs">
            {heartbeats.map((hb) => (
              <div key={hb._id || hb.device_id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2">
                <span className="font-medium text-white">{hb.device_id}</span>
                <span className="text-emerald-400">{hb.status || 'ONLINE'}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <h2 className="mb-3 text-sm font-semibold text-sky-300">Z-Report Summary</h2>
          <pre className="max-h-60 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] text-slate-300">
            {JSON.stringify(zReport, null, 2)}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-300">
            <ShieldAlert className="h-4 w-4" />
            <span>Immutable WORM Audit Logs ({logs.length})</span>
          </div>
          <div className="space-y-2 max-h-60 overflow-auto text-[11px]">
            {logs.map((entry, idx) => (
              <div key={entry._id || idx} className="rounded-lg bg-slate-950/70 px-3 py-2">
                <span className="font-semibold text-amber-300">{entry.event_name || entry.routing_key}</span>
                <span className="ml-2 text-slate-400">{entry.created_at || ''}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

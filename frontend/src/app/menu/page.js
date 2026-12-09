'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ShoppingBag, Store, UtensilsCrossed, Plus } from 'lucide-react';
import { catalogService } from '@/services/catalogService';
import { useFoodCourt } from '@/context/FoodCourtContext';

function MenuContent() {
  const searchParams = useSearchParams();
  const { tableCode, setTableCode, addToCart, totalCount, totalAmount, auth } = useFoodCourt();

  const [stalls, setStalls] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [selectedStall, setSelectedStall] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const qTable = searchParams.get('table');
    if (qTable && qTable.trim()) {
      setTableCode(qTable.trim().toUpperCase());
    }
  }, [searchParams, setTableCode]);

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      setLoading(true);
      setError('');
      try {
        const [stallsRes, itemsRes] = await Promise.all([
          catalogService.getStalls(auth?.token),
          catalogService.getMenuItems(auth?.token),
        ]);
        if (!active) return;

        const stallList = stallsRes.data || stallsRes.stalls || (Array.isArray(stallsRes) ? stallsRes : []);
        const rawItems = itemsRes.data || itemsRes.items || itemsRes.menuItems || (Array.isArray(itemsRes) ? itemsRes : []);

        const stallNameById = new Map(
          stallList.map((s) => [String(s._id || s.id), s.name || s.stall_name || 'Stall'])
        );

        const normalizedItems = rawItems.map((item) => {
          const sid = String(item.stall_id || item.stallId || '');
          return {
            ...item,
            stall_id: sid,
            stall_name: item.stall_name || stallNameById.get(sid) || `Stall ${sid.slice(-4)}`,
          };
        });

        setStalls(stallList);
        setMenuItems(normalizedItems);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, [auth?.token]);

  const filteredItems =
    selectedStall === 'ALL'
      ? menuItems
      : menuItems.filter((item) => String(item.stall_id) === String(selectedStall));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Food Court QR Menu</h1>
            <p className="text-xs text-slate-400">
              Table: <span className="font-semibold text-amber-300">{tableCode}</span> • Multi-Stall Cart Enabled
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800"
          >
            {auth?.token ? 'Account' : 'Login'}
          </Link>
          <Link
            href="/checkout"
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Cart ({totalCount}) • {totalAmount.toLocaleString()}</span>
          </Link>
        </div>
      </header>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedStall('ALL')}
          className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
            selectedStall === 'ALL'
              ? 'bg-amber-500 text-slate-950'
              : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          All Stalls ({menuItems.length})
        </button>
        {stalls.map((stall) => {
          const sid = String(stall._id || stall.id);
          return (
            <button
              key={sid}
              type="button"
              onClick={() => setSelectedStall(sid)}
              className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition ${
                selectedStall === sid
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              <span>{stall.name || stall.stall_name || sid}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-800 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          No menu items available for this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isSoldOut = Boolean(item.is_86 || item.stock_status === '86' || item.available === false);
            return (
              <div
                key={item._id || item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/80 p-4"
              >
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-amber-400">{item.stall_name}</span>
                    {isSoldOut && (
                      <span className="rounded bg-rose-950 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                        86 Sold Out
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-white">{item.name}</h2>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.description}</p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between pt-2">
                  <span className="text-sm font-semibold text-emerald-300">
                    {Number(item.price || 0).toLocaleString()} MMK
                  </span>
                  <button
                    type="button"
                    disabled={isSoldOut}
                    onClick={() => addToCart(item)}
                    className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading menu...</div>}>
      <MenuContent />
    </Suspense>
  );
}

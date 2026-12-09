'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const FoodCourtContext = createContext(null);

const AUTH_STORAGE_KEY = 'fc_auth_session_v1';
const CART_STORAGE_KEY = 'fc_multi_stall_cart_v1';

export function FoodCourtProvider({ children }) {
  const [auth, setAuth] = useState({ token: null, user: null });
  const [tableCode, setTableCode] = useState('T01');
  const [cartItems, setCartItems] = useState([]);

  useEffect(() => {
    try {
      const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedAuth) setAuth(JSON.parse(savedAuth));

      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed.items)) setCartItems(parsed.items);
        if (parsed.tableCode) setTableCode(parsed.tableCode);
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    } catch (_) {}
  }, [auth]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ tableCode, items: cartItems }));
    } catch (_) {}
  }, [cartItems, tableCode]);

  const setSession = (token, user) => setAuth({ token, user });
  const logout = () => setAuth({ token: null, user: null });

  const addToCart = (item) => {
    if (item.is_86 || item.stock_status === '86') return;
    setCartItems((prev) => {
      const key = `${item.stall_id}::${item._id || item.id}`;
      const existingIndex = prev.findIndex((x) => x.cartKey === key);
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          qty: next[existingIndex].qty + 1,
        };
        return next;
      }
      return [
        ...prev,
        {
          cartKey: key,
          item_id: item._id || item.id,
          name: item.name,
          price: Number(item.price || 0),
          stall_id: item.stall_id,
          stall_name: item.stall_name || `Stall ${item.stall_id}`,
          qty: 1,
        },
      ];
    });
  };

  const updateQty = (cartKey, delta) => {
    setCartItems((prev) =>
      prev
        .map((row) => (row.cartKey === cartKey ? { ...row, qty: row.qty + delta } : row))
        .filter((row) => row.qty > 0)
    );
  };

  const clearCart = () => setCartItems([]);

  const groupedByStall = useMemo(() => {
    const map = new Map();
    for (const item of cartItems) {
      if (!map.has(item.stall_id)) {
        map.set(item.stall_id, {
          stall_id: item.stall_id,
          stall_name: item.stall_name,
          items: [],
          subtotal: 0,
        });
      }
      const group = map.get(item.stall_id);
      group.items.push(item);
      group.subtotal += Number(item.price || 0) * Number(item.qty || 0);
    }
    return Array.from(map.values());
  }, [cartItems]);

  const totalAmount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0), 0),
    [cartItems]
  );

  const totalCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.qty || 0), 0),
    [cartItems]
  );

  return (
    <FoodCourtContext.Provider
      value={{
        auth,
        setSession,
        logout,
        tableCode,
        setTableCode,
        cartItems,
        groupedByStall,
        totalAmount,
        totalCount,
        addToCart,
        updateQty,
        clearCart,
      }}
    >
      {children}
    </FoodCourtContext.Provider>
  );
}

export function useFoodCourt() {
  const ctx = useContext(FoodCourtContext);
  if (!ctx) throw new Error('useFoodCourt must be used inside FoodCourtProvider');
  return ctx;
}

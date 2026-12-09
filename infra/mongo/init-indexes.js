// ============================================================================
// Multi-Vendor Food Court — MongoDB 5-Database Index & Seed Initialization
// Idempotent script (အကြိမ်ကြိမ် ပြန် run လည်း error မတက်ပါ)
// ============================================================================

print("=== Starting MongoDB 5-DB Index & Seed Setup ===");

// ----------------------------------------------------------------------------
// 1. DB: fc_auth (Owner: auth-rbac :4001)
// ----------------------------------------------------------------------------
const authDb = db.getSiblingDB("fc_auth");

authDb.users.createIndex({ email: 1 }, { unique: true, name: "uk_users_email" });
authDb.users.createIndex({ role: 1, stall_id: 1 }, { name: "idx_users_role_stall" });

authDb.refresh_tokens.createIndex({ token_hash: 1 }, { unique: true, name: "uk_refresh_token_hash" });
authDb.refresh_tokens.createIndex({ user_id: 1 }, { name: "idx_refresh_user_id" });
authDb.refresh_tokens.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0, name: "ttl_refresh_expires" });

authDb.rbac_permissions.createIndex({ role_code: 1 }, { unique: true, name: "uk_rbac_role_code" });

const defaultRoles = [
  { role_code: "UR-01", name: "Customer", scope_type: "SELF", requires_2fa: false, allowed_routes: ["/api/v1/menus", "/api/v1/orders", "/api/v1/queue"] },
  { role_code: "UR-02", name: "Floor Waiter", scope_type: "ALL", requires_2fa: false, allowed_routes: ["/api/v1/menus", "/api/v1/orders", "/api/v1/tables"] },
  { role_code: "UR-03", name: "Stall Owner", scope_type: "STALL", requires_2fa: false, allowed_routes: ["/api/v1/stalls", "/api/v1/menus", "/api/v1/orders", "/api/v1/billing", "/api/v1/settlements"] },
  { role_code: "UR-04", name: "Stall KDS Staff", scope_type: "STALL", requires_2fa: false, allowed_routes: ["/api/v1/kds", "/api/v1/menus/86"] },
  { role_code: "UR-05", name: "Court Cashier / Accountant", scope_type: "ALL", requires_2fa: true, allowed_routes: ["/api/v1/billing", "/api/v1/payments", "/api/v1/settlements"] },
  { role_code: "UR-06", name: "Food Court Manager", scope_type: "ALL", requires_2fa: false, allowed_routes: ["/api/v1/stalls", "/api/v1/tables", "/api/v1/billing", "/api/v1/audit"] },
  { role_code: "UR-07", name: "System Super Admin", scope_type: "ALL", requires_2fa: true, allowed_routes: ["*"] }
];

defaultRoles.forEach((r) => {
  authDb.rbac_permissions.updateOne(
    { role_code: r.role_code },
    { $setOnInsert: r },
    { upsert: true }
  );
});
print("[OK] fc_auth indexes & default RBAC roles ready.");

// ----------------------------------------------------------------------------
// 2. DB: fc_tenant_menu (Owner: tenant-menu :4002)
// ----------------------------------------------------------------------------
const tenantDb = db.getSiblingDB("fc_tenant_menu");

tenantDb.stalls.createIndex({ owner_user_id: 1 }, { name: "idx_stalls_owner" });
tenantDb.stalls.createIndex({ status: 1 }, { name: "idx_stalls_status" });

tenantDb.table_qrs.createIndex({ table_number: 1 }, { unique: true, name: "uk_table_number" });
tenantDb.table_qrs.createIndex({ qr_token_sig: 1 }, { unique: true, name: "uk_qr_token_sig" });
tenantDb.table_qrs.createIndex({ stall_id: 1, is_active: 1 }, { name: "idx_table_stall_active" });

tenantDb.menu_items.createIndex({ stall_id: 1, is_available: 1, category: 1 }, { name: "idx_menu_stall_avail_cat" });
tenantDb.happy_hour_schedules.createIndex({ stall_id: 1, is_active: 1 }, { name: "idx_hh_stall_active" });

tenantDb.promo_vouchers.createIndex({ code: 1 }, { unique: true, name: "uk_voucher_code" });
tenantDb.promo_vouchers.createIndex({ scope: 1, stall_id: 1, valid_until: 1 }, { name: "idx_voucher_scope" });

tenantDb.inventory_logs.createIndex({ stall_id: 1, item_id: 1, created_at: -1 }, { name: "idx_inv_stall_item_date" });
print("[OK] fc_tenant_menu indexes ready.");

// ----------------------------------------------------------------------------
// 3. DB: fc_orders (Owner: order-kds :4003)
// ----------------------------------------------------------------------------
const orderDb = db.getSiblingDB("fc_orders");

orderDb.master_orders.createIndex({ client_uuid: 1 }, { unique: true, name: "uk_master_client_uuid" });
orderDb.master_orders.createIndex({ table_id: 1, created_at: -1 }, { name: "idx_master_table_date" });

orderDb.sub_orders.createIndex({ master_order_id: 1 }, { name: "idx_sub_master_id" });
orderDb.sub_orders.createIndex({ stall_id: 1, status: 1, created_at: 1 }, { name: "idx_sub_kds_board" });
orderDb.sub_orders.createIndex({ queue_number: 1, created_at: -1 }, { name: "idx_sub_queue_num" });

orderDb.outbox_events.createIndex({ published: 1, created_at: 1 }, { name: "idx_outbox_unprocessed" });
print("[OK] fc_orders indexes ready.");

// ----------------------------------------------------------------------------
// 4. DB: fc_billing (Owner: billing-settle :4004)
// ----------------------------------------------------------------------------
const billingDb = db.getSiblingDB("fc_billing");

billingDb.tax_configs.createIndex({ effective_from: -1 }, { name: "idx_tax_effective" });
billingDb.tax_configs.updateOne(
  { config_key: "DEFAULT_2026" },
  {
    $setOnInsert: {
      config_key: "DEFAULT_2026",
      commercial_tax_pct: NumberDecimal("5.0"),
      service_charge_pct: NumberDecimal("0.0"),
      default_commission_pct: NumberDecimal("10.0"),
      effective_from: new Date("2026-01-01T00:00:00Z")
    }
  },
  { upsert: true }
);

billingDb.invoices.createIndex({ sub_order_id: 1 }, { unique: true, name: "uk_invoice_sub_order" });
billingDb.invoices.createIndex({ master_order_id: 1 }, { name: "idx_invoice_master" });
billingDb.invoices.createIndex({ stall_id: 1, status: 1 }, { name: "idx_invoice_stall_status" });

billingDb.payments.createIndex({ idempotency_key: 1 }, { unique: true, name: "uk_payment_idempotency" });
billingDb.payments.createIndex({ invoice_id: 1 }, { name: "idx_payment_invoice" });
billingDb.payments.createIndex({ stall_id: 1, confirmed_at: -1 }, { name: "idx_payment_stall_date" });

billingDb.z_reports.createIndex({ report_type: 1, stall_id: 1, shift_date: -1 }, { name: "idx_zreport_lookup" });
billingDb.stall_settlements.createIndex({ stall_id: 1, period_start: -1 }, { name: "idx_settlement_stall" });
billingDb.analytics_daily_cqrs.createIndex({ date_key: 1, stall_id: 1, hour_bucket: 1 }, { unique: true, name: "uk_cqrs_bucket" });
print("[OK] fc_billing indexes & default tax config ready.");

// ----------------------------------------------------------------------------
// 5. DB: fc_audit (Owner: audit-logging :4006 — 5-Year WORM)
// ----------------------------------------------------------------------------
const auditDb = db.getSiblingDB("fc_audit");

auditDb.audit_logs.createIndex({ event_id: 1 }, { unique: true, name: "uk_audit_event_id" });
auditDb.audit_logs.createIndex({ actor_user_id: 1, created_at: -1 }, { name: "idx_audit_actor_date" });
auditDb.audit_logs.createIndex({ stall_id: 1, action_type: 1, created_at: -1 }, { name: "idx_audit_stall_action" });
auditDb.audit_logs.createIndex({ target_entity: 1, target_id: 1 }, { name: "idx_audit_target" });

auditDb.device_heartbeats.createIndex({ device_id: 1 }, { unique: true, name: "uk_heartbeat_device" });
auditDb.device_heartbeats.createIndex({ status: 1, last_seen_at: 1 }, { name: "idx_heartbeat_stale" });
print("[OK] fc_audit WORM indexes ready.");

print("=== All 5 MongoDB Databases Indexed Successfully ===");

const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const ZReport = require('../models/ZReport');
const StallSettlement = require('../models/StallSettlement');
const { publishPaymentConfirmed } = require('../events/paymentEventPublisher');

const VALID_METHODS = ['CASH', 'MMQR', 'WALLET'];

const toObjectIdOrNull = (val) => {
  if (!val || !mongoose.Types.ObjectId.isValid(val)) return null;
  return new mongoose.Types.ObjectId(val);
};

const confirmPayment = async (req, res) => {
  try {
    const rawKey =
      req.headers['idempotency-key'] ||
      req.headers['x-idempotency-key'] ||
      req.body.idempotency_key;

    if (!rawKey || typeof rawKey !== 'string' || !rawKey.trim()) {
      return res.status(400).json({ message: 'idempotency_key is required' });
    }
    const idempotencyKey = rawKey.trim();

    const existingPayment = await Payment.findOne({ idempotency_key: idempotencyKey });
    if (existingPayment) {
      return res.status(200).json({
        message: 'Payment already confirmed (idempotent)',
        payment: existingPayment,
      });
    }

    const { invoice_id, method, amount_paid, paid_amount, provider_ref, cashier_user_id } =
      req.body;
    const normalizedMethod = String(method || '').toUpperCase();

    const invoiceObjectId = toObjectIdOrNull(invoice_id);
    if (!invoiceObjectId) {
      return res.status(400).json({ message: 'Valid invoice_id is required' });
    }
    if (!VALID_METHODS.includes(normalizedMethod)) {
      return res.status(400).json({ message: 'method must be CASH, MMQR, or WALLET' });
    }

    const invoice = await Invoice.findById(invoiceObjectId);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    if (invoice.status === 'PAID') {
      const paidRecord = await Payment.findOne({
        invoice_id: invoice._id,
        status: 'CONFIRMED',
      });
      return res.status(200).json({
        message: 'Invoice is already PAID',
        invoice,
        payment: paidRecord,
      });
    }

    const rawAmount = amount_paid ?? paid_amount ?? invoice.total_amount;
    const numericPaid = Number(rawAmount);
    if (!Number.isFinite(numericPaid) || numericPaid < invoice.total_amount) {
      return res.status(400).json({
        message: `amount_paid must be at least invoice total (${invoice.total_amount})`,
      });
    }

    const confirmedAt = new Date();
    let payment;
    try {
      payment = await Payment.create({
        idempotency_key: idempotencyKey,
        invoice_id: invoice._id,
        master_order_id: invoice.master_order_id,
        method: normalizedMethod,
        amount_paid: Number(numericPaid.toFixed(2)),
        provider_ref: provider_ref ? String(provider_ref).trim() : null,
        status: 'CONFIRMED',
        cashier_user_id: toObjectIdOrNull(cashier_user_id),
        confirmed_at: confirmedAt,
      });
    } catch (err) {
      if (err && err.code === 11000) {
        const dup = await Payment.findOne({ idempotency_key: idempotencyKey });
        return res.status(200).json({
          message: 'Payment already confirmed (idempotent)',
          payment: dup,
        });
      }
      throw err;
    }

    invoice.status = 'PAID';
    invoice.paid_at = confirmedAt;
    await invoice.save();

    await publishPaymentConfirmed({
      payment_id: String(payment._id),
      invoice_id: String(invoice._id),
      invoice_number: invoice.invoice_number,
      master_order_id: String(invoice.master_order_id),
      order_number: invoice.order_number,
      table_code: invoice.table_code,
      method: payment.method,
      amount_paid: payment.amount_paid,
      provider_ref: payment.provider_ref,
      confirmed_at: confirmedAt.toISOString(),
    });

    return res.status(201).json({
      message: 'Payment confirmed',
      invoice,
      payment,
    });
  } catch (err) {
    console.error('[billing-settle] confirmPayment error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

const getZReport = async (req, res) => {
  try {
    const dateStr = req.query.date || new Date().toISOString().slice(0, 10);
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(`${dateStr}T23:59:59.999Z`);

    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({ message: 'Invalid date format (use YYYY-MM-DD)' });
    }

    const payments = await Payment.find({
      status: 'CONFIRMED',
      confirmed_at: { $gte: start, $lte: end },
    });

    const invoiceIds = [...new Set(payments.map((p) => String(p.invoice_id)))].map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const invoices = await Invoice.find({ _id: { $in: invoiceIds } });
    const invoiceMap = new Map(invoices.map((inv) => [String(inv._id), inv]));

    const breakdown = { CASH: 0, MMQR: 0, WALLET: 0 };
    let grossSales = 0;
    let totalTax = 0;
    let netCollected = 0;

    for (const p of payments) {
      const paid = Number(p.amount_paid || 0);
      if (breakdown[p.method] !== undefined) {
        breakdown[p.method] = Number((breakdown[p.method] + paid).toFixed(2));
      }
      netCollected = Number((netCollected + paid).toFixed(2));

      const inv = invoiceMap.get(String(p.invoice_id));
      if (inv) {
        grossSales = Number((grossSales + Number(inv.subtotal_amount || 0)).toFixed(2));
        totalTax = Number((totalTax + Number(inv.tax_amount || 0)).toFixed(2));
      } else {
        grossSales = Number((grossSales + paid).toFixed(2));
      }
    }

    const report = await ZReport.findOneAndUpdate(
      { report_date: dateStr },
      {
        report_date: dateStr,
        gross_sales: grossSales,
        total_tax: totalTax,
        net_collected: netCollected,
        total_invoices: invoiceIds.length,
        breakdown_by_method: breakdown,
        generated_by_user_id: toObjectIdOrNull(req.query.generated_by_user_id),
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({ z_report: report });
  } catch (err) {
    console.error('[billing-settle] getZReport error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

const createSettlement = async (req, res) => {
  try {
    const {
      stall_id,
      period_key,
      gross_suborder_amount,
      commission_rate,
      status,
    } = req.body;

    const stallObjectId = toObjectIdOrNull(stall_id);
    if (!stallObjectId) {
      return res.status(400).json({ message: 'Valid stall_id (ObjectId) is required' });
    }

    const periodKey = String(period_key || new Date().toISOString().slice(0, 10)).trim();
    const gross = Number(gross_suborder_amount ?? 0);
    const rate = Number(commission_rate ?? 0.15);

    if (!Number.isFinite(gross) || gross < 0) {
      return res.status(400).json({ message: 'gross_suborder_amount must be >= 0' });
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      return res.status(400).json({ message: 'commission_rate must be between 0 and 1' });
    }

    const commissionAmount = Number((gross * rate).toFixed(2));
    const netPayoutAmount = Number((gross - commissionAmount).toFixed(2));
    const normalizedStatus = status === 'SETTLED' ? 'SETTLED' : 'PENDING';

    const settlement = await StallSettlement.create({
      stall_id: stallObjectId,
      period_key: periodKey,
      gross_suborder_amount: Number(gross.toFixed(2)),
      commission_rate: rate,
      commission_amount: commissionAmount,
      net_payout_amount: netPayoutAmount,
      status: normalizedStatus,
      settled_at: normalizedStatus === 'SETTLED' ? new Date() : null,
    });

    return res.status(201).json({ settlement });
  } catch (err) {
    if (err && err.code === 11000) {
      return res
        .status(409)
        .json({ message: 'Settlement already exists for this stall_id and period_key' });
    }
    console.error('[billing-settle] createSettlement error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

const listSettlements = async (req, res) => {
  try {
    const filter = {};
    if (req.query.stall_id) {
      const stallObjectId = toObjectIdOrNull(req.query.stall_id);
      if (!stallObjectId) {
        return res.status(400).json({ message: 'Invalid stall_id filter' });
      }
      filter.stall_id = stallObjectId;
    }
    if (req.query.period_key) {
      filter.period_key = String(req.query.period_key).trim();
    }

    const settlements = await StallSettlement.find(filter).sort({ created_at: -1 });
    return res.status(200).json({ settlements });
  } catch (err) {
    console.error('[billing-settle] listSettlements error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = {
  confirmPayment,
  getZReport,
  createSettlement,
  listSettlements,
};

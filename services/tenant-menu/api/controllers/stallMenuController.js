const mongoose = require('mongoose');
const Stall = require('../models/Stall');
const MenuItem = require('../models/MenuItem');
const TableQr = require('../models/TableQr');
const InventoryLog = require('../models/InventoryLog');
const { publishMenuEvent } = require('../events/menuEventPublisher');
const { uploadBufferToBucket, signQrToken, verifyQrToken } = require('../config/s3');

const QR_BUCKET = process.env.S3_QR_BUCKET || 'fc-qrs';
const MENU_BUCKET = process.env.S3_MENU_BUCKET || 'fc-menus';

const buildQrPngBuffer = (qrText) => {
  const pngHex =
    '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de' +
    '0000000c49444154789c636060600000000500010d0a2db40000000049454e44ae426082';
  void qrText;
  return Buffer.from(pngHex, 'hex');
};

// GET /api/v1/stalls
const listStalls = async (req, res) => {
  try {
    const stalls = await Stall.find().sort({ created_at: -1 });
    return res.status(200).json({
      success: true,
      data: { stalls },
    });
  } catch (err) {
    console.error('[tenant-menu] listStalls error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve stalls' });
  }
};

// GET /api/v1/stalls/:stallId
const getStallById = async (req, res) => {
  try {
    const { stallId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(stallId)) {
      return res.status(400).json({ success: false, message: 'Invalid stallId format' });
    }

    const stall = await Stall.findById(stallId);
    if (!stall) {
      return res.status(404).json({ success: false, message: 'Stall not found' });
    }

    return res.status(200).json({ success: true, data: { stall } });
  } catch (err) {
    console.error('[tenant-menu] getStallById error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve stall' });
  }
};

// POST /api/v1/stalls (UR-06, UR-07)
const createStall = async (req, res) => {
  try {
    const { stall_code, name, description, cuisine_type, owner_user_id, commission_rate, logo_url } = req.body;

    if (!stall_code || !name || !cuisine_type || !owner_user_id) {
      return res.status(400).json({
        success: false,
        message: 'stall_code, name, cuisine_type, and owner_user_id are required',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(owner_user_id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid owner_user_id ObjectId is required',
      });
    }

    const existing = await Stall.findOne({ stall_code: stall_code.toUpperCase().trim() });
    if (existing) {
      return res.status(409).json({ success: false, message: 'stall_code already exists' });
    }

    const stall = await Stall.create({
      stall_code: stall_code.toUpperCase().trim(),
      name: name.trim(),
      description: description ? description.trim() : '',
      cuisine_type: cuisine_type.trim(),
      owner_user_id,
      commission_rate: commission_rate !== undefined ? commission_rate : 0.15,
      logo_url: logo_url || null,
    });

    await publishMenuEvent('tenant.stall_created', {
      stall_id: stall._id.toString(),
      stall_code: stall.stall_code,
      name: stall.name,
      owner_user_id: stall.owner_user_id.toString(),
    });

    return res.status(201).json({
      success: true,
      message: 'Stall created successfully',
      data: { stall },
    });
  } catch (err) {
    console.error('[tenant-menu] createStall error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create stall' });
  }
};

// PATCH /api/v1/stalls/:stallId (UR-03 own stall, UR-06, UR-07)
const updateStall = async (req, res) => {
  try {
    const { stallId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(stallId)) {
      return res.status(400).json({ success: false, message: 'Invalid stallId format' });
    }

    const allowedUpdates = ['name', 'description', 'cuisine_type', 'status', 'commission_rate', 'logo_url'];
    const updates = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        if ((key === 'commission_rate' || req.body[key] === 'SUSPENDED') && !['UR-06', 'UR-07'].includes(req.user.role)) {
          return res.status(403).json({
            success: false,
            message: 'Forbidden: only UR-06 or UR-07 can change commission_rate or suspend a stall',
          });
        }
        updates[key] = req.body[key];
      }
    }

    const stall = await Stall.findByIdAndUpdate(stallId, { $set: updates }, { new: true, runValidators: true });
    if (!stall) {
      return res.status(404).json({ success: false, message: 'Stall not found' });
    }

    await publishMenuEvent('tenant.stall_updated', {
      stall_id: stall._id.toString(),
      stall_code: stall.stall_code,
      status: stall.status,
    });

    return res.status(200).json({
      success: true,
      message: 'Stall updated successfully',
      data: { stall },
    });
  } catch (err) {
    console.error('[tenant-menu] updateStall error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update stall' });
  }
};

// GET /api/v1/stalls/:stallId/menus
const listMenuItemsByStall = async (req, res) => {
  try {
    const { stallId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(stallId)) {
      return res.status(400).json({ success: false, message: 'Invalid stallId format' });
    }

    const filter = { stall_id: stallId };
    if (req.query.available !== undefined) {
      filter.is_available = req.query.available === 'true';
    }
    if (req.query.category) {
      filter.category = req.query.category;
    }

    const items = await MenuItem.find(filter).sort({ created_at: -1 });
    return res.status(200).json({
      success: true,
      data: { items },
    });
  } catch (err) {
    console.error('[tenant-menu] listMenuItemsByStall error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load menu items' });
  }
};

// POST /api/v1/stalls/:stallId/menus (UR-03 own stall, UR-06, UR-07)
const createMenuItem = async (req, res) => {
  try {
    const { stallId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(stallId)) {
      return res.status(400).json({ success: false, message: 'Invalid stallId format' });
    }

    const stall = await Stall.findById(stallId);
    if (!stall) {
      return res.status(404).json({ success: false, message: 'Parent stall not found' });
    }

    const { name, description, category, price, currency, is_available, prep_time_mins, image_url, tags } = req.body;
    if (!name || !category || price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'name, category, and price are required',
      });
    }

    const item = await MenuItem.create({
      stall_id: stallId,
      name: name.trim(),
      description: description ? description.trim() : '',
      category: category.trim(),
      price: Number(price),
      currency: currency || 'MMK',
      is_available: is_available !== undefined ? Boolean(is_available) : true,
      prep_time_mins: prep_time_mins ? Number(prep_time_mins) : 10,
      image_url: image_url || null,
      tags: Array.isArray(tags) ? tags : [],
    });

    await publishMenuEvent('menu.item_created', {
      item_id: item._id.toString(),
      stall_id: stallId,
      name: item.name,
      price: item.price,
      is_available: item.is_available,
    });

    return res.status(201).json({
      success: true,
      message: 'Menu item created successfully',
      data: { item },
    });
  } catch (err) {
    console.error('[tenant-menu] createMenuItem error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create menu item' });
  }
};

// PATCH /api/v1/stalls/:stallId/menus/:itemId (UR-03 own stall, UR-06, UR-07)
const updateMenuItem = async (req, res) => {
  try {
    const { stallId, itemId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(stallId) || !mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(400).json({ success: false, message: 'Invalid stallId or itemId format' });
    }

    const allowedFields = ['name', 'description', 'category', 'price', 'currency', 'is_available', 'prep_time_mins', 'image_url', 'tags'];
    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const item = await MenuItem.findOneAndUpdate(
      { _id: itemId, stall_id: stallId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found in this stall' });
    }

    await publishMenuEvent('menu.item_updated', {
      item_id: item._id.toString(),
      stall_id: stallId,
      name: item.name,
      price: item.price,
      is_available: item.is_available,
    });

    return res.status(200).json({
      success: true,
      message: 'Menu item updated successfully',
      data: { item },
    });
  } catch (err) {
    console.error('[tenant-menu] updateMenuItem error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update menu item' });
  }
};

// DELETE /api/v1/stalls/:stallId/menus/:itemId (UR-03 own stall, UR-06, UR-07)
const deleteMenuItem = async (req, res) => {
  try {
    const { stallId, itemId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(stallId) || !mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(400).json({ success: false, message: 'Invalid stallId or itemId format' });
    }

    const deleted = await MenuItem.findOneAndDelete({ _id: itemId, stall_id: stallId });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Menu item not found in this stall' });
    }

    await publishMenuEvent('menu.item_deleted', {
      item_id: deleted._id.toString(),
      stall_id: stallId,
    });

    return res.status(200).json({
      success: true,
      message: 'Menu item deleted successfully',
    });
  } catch (err) {
    console.error('[tenant-menu] deleteMenuItem error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete menu item' });
  }
};

// POST /api/v1/tables/qr (UR-06, UR-07)
const generateTableQr = async (req, res) => {
  try {
    const { table_code, zone, seats, expires_in_hours } = req.body;
    if (!table_code || typeof table_code !== 'string') {
      return res.status(400).json({ success: false, message: 'table_code is required' });
    }

    const normalizedCode = table_code.trim().toUpperCase();
    const expiresAt = expires_in_hours
      ? new Date(Date.now() + Number(expires_in_hours) * 3600 * 1000)
      : null;

    const qrToken = signQrToken({
      table_code: normalizedCode,
      zone: zone || 'MAIN_HALL',
      exp: expiresAt ? expiresAt.getTime() : undefined,
    });

    const s3Key = `tables/${normalizedCode.toLowerCase()}-${Date.now()}.png`;
    let qrImageUrl = null;
    try {
      const uploaded = await uploadBufferToBucket({
        bucket: QR_BUCKET,
        key: s3Key,
        buffer: buildQrPngBuffer(qrToken),
        contentType: 'image/png',
      });
      qrImageUrl = uploaded.url;
    } catch (s3Err) {
      console.warn('[tenant-menu] QR S3 upload warning:', s3Err.message);
    }

    const record = await TableQr.findOneAndUpdate(
      { table_code: normalizedCode },
      {
        $set: {
          table_code: normalizedCode,
          zone: zone || 'MAIN_HALL',
          seats: seats ? Number(seats) : 4,
          qr_token: qrToken,
          qr_image_url: qrImageUrl,
          qr_s3_key: qrImageUrl ? s3Key : null,
          is_active: true,
          expires_at: expiresAt,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(201).json({
      success: true,
      message: 'HMAC-signed Table QR generated',
      data: { table_qr: record },
    });
  } catch (err) {
    console.error('[tenant-menu] generateTableQr error:', err);
    return res.status(500).json({ success: false, message: 'Failed to generate Table QR' });
  }
};

// GET /api/v1/tables/verify/:token (Public)
const verifyTableQr = async (req, res) => {
  try {
    const { token } = req.params;
    const verification = verifyQrToken(token);
    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        message: `Invalid Table QR: ${verification.reason}`,
      });
    }

    const tableDoc = await TableQr.findOne({ qr_token: token, is_active: true });
    if (!tableDoc) {
      return res.status(404).json({
        success: false,
        message: 'Table QR record not found or inactive',
      });
    }

    if (tableDoc.expires_at && new Date() > new Date(tableDoc.expires_at)) {
      return res.status(400).json({
        success: false,
        message: 'Table QR has expired',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Table QR verified successfully',
      data: {
        table_code: tableDoc.table_code,
        zone: tableDoc.zone,
        seats: tableDoc.seats,
        qr_image_url: tableDoc.qr_image_url,
      },
    });
  } catch (err) {
    console.error('[tenant-menu] verifyTableQr error:', err);
    return res.status(500).json({ success: false, message: 'Failed to verify Table QR' });
  }
};

// PATCH /api/v1/menus/:id/86 (UR-03 own stall, UR-06, UR-07)
const toggleMenuItem86 = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid menu item id' });
    }

    const item = await MenuItem.findById(id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    if (['UR-03', 'UR-04'].includes(req.user.role) && String(item.stall_id) !== String(req.user.stallId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: cross-stall 86 toggle denied' });
    }

    const previousAvailable = item.is_available;
    const nextAvailable =
      req.body && req.body.is_available !== undefined
        ? Boolean(req.body.is_available)
        : !previousAvailable;

    item.is_available = nextAvailable;
    await item.save();

    await InventoryLog.create({
      stall_id: item.stall_id,
      menu_item_id: item._id,
      actor_user_id: req.user.userId,
      reason_type: nextAvailable ? 'RESTORED_86' : 'SOLD_OUT_86',
      previous_available: previousAvailable,
      current_available: nextAvailable,
      notes: req.body?.reason || (nextAvailable ? 'Restored from 86' : 'Marked 86 (sold out)'),
    });

    await publishMenuEvent('menu.item_86ed', {
      item_id: item._id.toString(),
      stall_id: item.stall_id.toString(),
      name: item.name,
      is_available: item.is_available,
      actor_user_id: req.user.userId,
    });

    return res.status(200).json({
      success: true,
      message: nextAvailable ? 'Menu item restored (available)' : 'Menu item marked 86 (sold out)',
      data: { item },
    });
  } catch (err) {
    console.error('[tenant-menu] toggleMenuItem86 error:', err);
    return res.status(500).json({ success: false, message: 'Failed to toggle menu 86 status' });
  }
};

// POST /api/v1/menus/:id/image (UR-03 own stall, UR-06, UR-07)
const uploadMenuItemImage = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid menu item id' });
    }

    const item = await MenuItem.findById(id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    if (['UR-03', 'UR-04'].includes(req.user.role) && String(item.stall_id) !== String(req.user.stallId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: cross-stall image upload denied' });
    }

    const { image_base64, content_type } = req.body;
    if (!image_base64 || typeof image_base64 !== 'string') {
      return res.status(400).json({ success: false, message: 'image_base64 is required' });
    }

    const cleanedBase64 = image_base64.includes(',') ? image_base64.split(',')[1] : image_base64;
    const buffer = Buffer.from(cleanedBase64, 'base64');
    const mimeType = content_type || 'image/jpeg';
    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    const key = `menus/${item.stall_id.toString()}/${item._id.toString()}-${Date.now()}.${ext}`;

    const uploaded = await uploadBufferToBucket({
      bucket: MENU_BUCKET,
      key,
      buffer,
      contentType: mimeType,
    });

    item.image_url = uploaded.url;
    await item.save();

    return res.status(200).json({
      success: true,
      message: 'Menu item image uploaded to SeaweedFS',
      data: { item, s3_url: uploaded.url },
    });
  } catch (err) {
    console.error('[tenant-menu] uploadMenuItemImage error:', err);
    return res.status(500).json({ success: false, message: 'Failed to upload menu item image' });
  }
};

module.exports = {
  listStalls,
  getStallById,
  createStall,
  updateStall,
  listMenuItemsByStall,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  generateTableQr,
  verifyTableQr,
  toggleMenuItem86,
  uploadMenuItemImage,
};

const mongoose = require('mongoose');
const Stall = require('../models/Stall');
const MenuItem = require('../models/MenuItem');
const { publishMenuEvent } = require('../events/menuEventPublisher');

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
        // Only UR-06 / UR-07 can alter commission_rate or SUSPENDED status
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

module.exports = {
  listStalls,
  getStallById,
  createStall,
  updateStall,
  listMenuItemsByStall,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
};

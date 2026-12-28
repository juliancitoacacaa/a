const express = require('express');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const { requireAdminAuth } = require('./auth');
const { analyzeEventSpaces, normalizeCandidates, MAX_FINAL_SPACES } = require('../services/spaceAnalysis');
const { SPACE_CATALOG } = require('../constants/spaceCatalog');

const router = express.Router();
router.use(requireAdminAuth);

const serialize = event => ({
  _id: event._id, name: event.name, type: event.type, location: event.location,
  description: event.description || '', partyTypes: event.partyTypes || [],
  media: event.media || { photos: [], videos: [] }, espacios: event.espacios || [],
  spaceAnalysis: event.spaceAnalysis || null
});

router.get('/catalog', (_req, res) => res.json({ catalog: SPACE_CATALOG, maxSpaces: MAX_FINAL_SPACES, batchSize: 10 }));

router.get('/batch', async (req, res) => {
  try {
    const status = String(req.query.status || 'unanalyzed');
    const after = String(req.query.after || '');
    const query = {};
    if (status === 'unanalyzed') query['spaceAnalysis.analyzedAt'] = { $exists: false };
    if (status === 'pending') query['spaceAnalysis.status'] = 'pending';
    if (status === 'approved') query['spaceAnalysis.status'] = 'approved';
    if (status === 'failed') query['spaceAnalysis.status'] = 'failed';
    if (after && mongoose.isValidObjectId(after)) query._id = { $gt: after };
    const events = await Event.find(query).sort({ _id: 1 }).limit(10);
    const total = await Event.countDocuments(query);
    return res.json({ events: events.map(serialize), total, nextAfter: events.length === 10 ? String(events[9]._id) : null });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.post('/:id/analyze', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Establecimiento no encontrado' });
    try {
      event.spaceAnalysis = await analyzeEventSpaces(event, req.owner.email);
    } catch (error) {
      event.spaceAnalysis = { candidates: [], warnings: [], analyzedAt: new Date(), analyzedBy: req.owner.email, status: 'failed', error: error.message };
      await event.save();
      return res.status(502).json({ message: error.message, event: serialize(event) });
    }
    await event.save();
    return res.json({ event: serialize(event) });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.post('/analyze-batch', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 10) : [];
  if (!ids.length || ids.some(id => !mongoose.isValidObjectId(id))) return res.status(400).json({ message: 'Envia entre 1 y 10 IDs validos' });
  const results = [];
  for (const id of ids) {
    const event = await Event.findById(id);
    if (!event) { results.push({ id, ok: false, message: 'No encontrado' }); continue; }
    try {
      event.spaceAnalysis = await analyzeEventSpaces(event, req.owner.email);
      await event.save();
      results.push({ id, ok: true, event: serialize(event) });
    } catch (error) {
      event.spaceAnalysis = { candidates: [], warnings: [], analyzedAt: new Date(), analyzedBy: req.owner.email, status: 'failed', error: error.message };
      await event.save();
      results.push({ id, ok: false, message: error.message, event: serialize(event) });
    }
  }
  return res.status(207).json({ results });
});

router.put('/:id/proposal', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Establecimiento no encontrado' });
    if (!event.spaceAnalysis) return res.status(409).json({ message: 'Analiza el establecimiento antes de editar la propuesta' });
    event.spaceAnalysis.candidates = normalizeCandidates(req.body?.candidates);
    event.spaceAnalysis.status = 'pending';
    await event.save();
    return res.json({ event: serialize(event) });
  } catch (error) { return res.status(400).json({ message: error.message }); }
});

router.post('/:id/approve', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Establecimiento no encontrado' });
    const selected = normalizeCandidates(req.body?.spaces || event.spaceAnalysis?.candidates || []);
    if (selected.length > MAX_FINAL_SPACES) return res.status(400).json({ message: 'Selecciona como maximo 4 espacios' });
    event.espacios = selected;
    if (event.spaceAnalysis) event.spaceAnalysis.status = 'approved';
    await event.save();
    return res.json({ event: serialize(event) });
  } catch (error) { return res.status(400).json({ message: error.message }); }
});

router.post('/:id/reject', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Establecimiento no encontrado' });
    if (event.spaceAnalysis) event.spaceAnalysis.status = 'rejected';
    await event.save();
    return res.json({ event: serialize(event) });
  } catch (error) { return res.status(400).json({ message: error.message }); }
});

module.exports = router;

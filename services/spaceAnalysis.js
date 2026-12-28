const { SPACE_CATALOG, SPACE_CATALOG_SET } = require('../constants/spaceCatalog');

const MAX_CANDIDATES = 10;
const MAX_FINAL_SPACES = 4;

const cleanText = (value, max = 500) => String(value || '').trim().replace(/\s+/g, ' ').slice(0, max);
const slugify = (value) => cleanText(value, 80).toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const normalizeEvidence = (items) => (Array.isArray(items) ? items : []).slice(0, 6).map(item => ({
  source: ['description', 'photo', 'video', 'event-data', 'web'].includes(item?.source) ? item.source : 'event-data',
  detail: cleanText(item?.detail, 500),
  url: cleanText(item?.url, 1000)
})).filter(item => item.detail || item.url);

const normalizeCandidates = (items) => {
  const unique = new Map();
  for (const raw of Array.isArray(items) ? items : []) {
    const name = cleanText(raw?.name, 80);
    const key = slugify(raw?.key || name);
    if (!name || !key || unique.has(key)) continue;
    const catalogCandidate = slugify(raw?.catalogType || key);
    const catalogType = SPACE_CATALOG_SET.has(catalogCandidate) ? catalogCandidate : 'custom';
    const evidence = normalizeEvidence(raw?.evidence);
    if (!evidence.length) continue;
    unique.set(key, {
      key, name, catalogType,
      status: raw?.status === 'confirmed' ? 'confirmed' : 'inferred',
      confidence: Math.max(0, Math.min(1, Number(raw?.confidence) || 0)),
      evidence
    });
    if (unique.size >= MAX_CANDIDATES) break;
  }
  return [...unique.values()].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'confirmed' ? -1 : 1;
    return b.confidence - a.confidence;
  });
};

const aliases = {
  pileta: 'piletas?|piscinas?',
  jardin: 'jardines|jardin|parque arbolado',
  salon: 'salon(?:es)?',
  'cancha-futbol': 'canchas? de futbol',
  'cancha-padel': 'canchas? de padel',
  'horno-barro': 'hornos? de barro',
  'pista-baile': 'pistas? de baile',
  lago: 'lago privado'
};

const customSpaces = ['viñedo', 'cancha de golf', 'terraza panorámica'];

const analyzeEventSpaces = async (event, analyzedBy = '') => {
  const fields = [
    { source: 'description', text: event.description },
    ...(event.media?.photos || []).map(photo => ({ source: 'photo', text: photo.description }))
  ];
  const candidates = [];
  for (const name of [...customSpaces, ...SPACE_CATALOG]) {
    const key = slugify(name);
    const label = name.replace(/-/g, ' ');
    const pattern = new RegExp(`\\b(?:${aliases[key] || slugify(label).replace(/-/g, ' ')})\\b`);
    for (const field of fields) {
      const detail = String(field.text || '').split(/[.!?;\n]+/).map(part => part.trim()).find(part => {
        const normalized = part.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return pattern.test(normalized) &&
          !/\b(?:sin|no|cerca|proxim[oa]|ilustrativ[ao]s?|referencial|proyectad[oa])\b/.test(normalized);
      });
      if (!detail) continue;
      if (key === 'terraza' && candidates.some(item => item.key === 'terraza-panoramica')) break;
      candidates.push({
        key, name: label, catalogType: SPACE_CATALOG_SET.has(key) ? key : 'custom',
        status: field.source === 'description' ? 'confirmed' : 'inferred',
        confidence: field.source === 'description' ? 0.9 : 0.6,
        evidence: [{ source: field.source, detail }]
      });
      break;
    }
  }
  const normalized = normalizeCandidates(candidates);
  return {
    candidates: normalized,
    summary: normalized.length ? 'Coincidencias encontradas en los textos del establecimiento.' : 'Sin evidencia textual suficiente.',
    analyzedAt: new Date(),
    analyzedBy,
    status: 'pending'
  };
};

module.exports = { analyzeEventSpaces, normalizeCandidates, MAX_FINAL_SPACES };

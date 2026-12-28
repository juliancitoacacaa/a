const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeCandidates } = require('../services/spaceAnalysis');

const evidence = [{ source: 'description', detail: 'La descripcion confirma este sector' }];

test('normaliza, deduplica y limita las propuestas de espacios a diez', () => {
  const input = Array.from({ length: 12 }, (_, index) => ({
    name: index < 2 ? 'Pileta' : `Sector ${index}`,
    catalogType: index < 2 ? 'pileta' : 'inventado',
    status: index === 0 ? 'confirmed' : 'inferred',
    confidence: 2,
    evidence
  }));
  const result = normalizeCandidates(input);
  assert.equal(result.length, 10);
  assert.equal(result.filter(item => item.key === 'pileta').length, 1);
  assert.equal(result[0].status, 'confirmed');
  assert.equal(result[0].confidence, 1);
  assert.equal(result[1].catalogType, 'custom');
});

test('descarta candidatos sin nombre o evidencia concreta', () => {
  assert.deepEqual(normalizeCandidates([
    { name: '', evidence },
    { name: 'Jardin', evidence: [] }
  ]), []);
});

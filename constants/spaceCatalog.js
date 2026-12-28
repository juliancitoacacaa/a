const SPACE_CATALOG = Object.freeze([
  'pileta', 'quincho', 'jardin', 'salon', 'galeria', 'cancha-futbol',
  'cancha-padel', 'cocina', 'parrilla', 'horno-barro', 'escenario',
  'pista-baile', 'solarium', 'sector-infantil', 'estacionamiento',
  'iluminacion-profesional', 'terraza', 'patio', 'rooftop', 'playroom',
  'spa', 'gimnasio', 'muelle', 'lago', 'caballerizas'
]);

const SPACE_CATALOG_SET = new Set(SPACE_CATALOG);

module.exports = { SPACE_CATALOG, SPACE_CATALOG_SET };

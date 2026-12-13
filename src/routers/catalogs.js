// src/routers/catalogs.js
// Read-only reference data shared by every front-end (web client, web employee, Android):
// the breed catalog (which also carries species + size class), the clinical vocabularies
// used by the medical-record forms, and the breeding rules.
//
// Serving these from one place stops the option lists drifting apart between the
// Android app and the two web UIs, which is exactly what happened with breeds before.
const express = require('express');
const router = express.Router();

const breedCatalog = require('../utilities/breedCatalog');
const catalogs = require('../utilities/catalogs');
const {
  BREEDING_AGE,
  BREEDING_TYPES,
  BREEDING_PURPOSES,
  SIZES
} = require('../utilities/petUtils');

// GET /catalogs/breeds  → [{ breed, species, size, weight }]
// weight (kg): { male:[min,max], female:[min,max], breeding:[min,max] (female), under, over }
router.get('/breeds', (req, res) => {
  const species = req.query.species;
  const rows = Object.values(breedCatalog.BREEDS)
    .map((v) => ({
      breed: v.name,
      species: v.species,
      size: v.size,
      weight: v.weight
    }))
    .filter(r => !species || String(r.species).toLowerCase() === String(species).toLowerCase())
    .sort((a, b) => a.breed.localeCompare(b.breed));

  return res.json({ success: true, breeds: rows, species: breedCatalog.SPECIES_LIST });
});

// GET /catalogs/pet-options → everything the Add/Edit Pet form needs
router.get('/pet-options', (req, res) => {
  return res.json({
    success: true,
    sizes: SIZES,
    sexes: ['Male', 'Female'],
    breedingTypes: BREEDING_TYPES,
    breedingPurposes: BREEDING_PURPOSES,
    // Ideal breeding age in months — Female 18–24, Male 12–15
    breedingAge: BREEDING_AGE,
    breeds: breedCatalog.allBreeds(),
    // Proper weight per breed, keyed by breed name, so forms can show the range
    breedWeights: Object.fromEntries(Object.values(breedCatalog.BREEDS).map(v => [v.name, v.weight])),
    // lower-case alternative name → canonical breed name (e.g. "siberian husky" → "Husky / Malamute Mix")
    breedAliases: Object.fromEntries(Object.entries(breedCatalog.ALIASES).map(([a, k]) => [a, breedCatalog.BREEDS[k].name]))
  });
});

// GET /catalogs/medical → clinical vocabularies for the medical-record forms
router.get('/medical', (req, res) => {
  return res.json({ success: true, ...catalogs.medicalCatalogs() });
});

// GET /catalogs/breed-compatibility → the Breed Compatibility Table
// Reference data for the clinic: which crosses are compatible, which need a
// veterinary review, and which are not allowed.
router.get('/breed-compatibility', (req, res) => {
  const { allPairs, STATUS } = require('../utilities/breedCompatibility');
  return res.json({ success: true, statuses: STATUS, pairs: allPairs() });
});

// GET /catalogs/breeding-rules → how the compatibility score is composed
router.get('/breeding-rules', (req, res) => {
  const { WEIGHTS, RISK } = require('../models/breeding/compatibility');
  return res.json({
    success: true,
    weights: WEIGHTS,
    riskLevels: RISK,
    breedingAge: BREEDING_AGE,
    note: 'Scores are guidance only. The veterinarian is the final decision-maker; '
        + 'any pairing with elevated risk requires veterinary approval before breeding.'
  });
});

module.exports = router;
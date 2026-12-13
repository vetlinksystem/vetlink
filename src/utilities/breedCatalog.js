// src/utilities/breedCatalog.js
// Single source of truth for breeds, their species, and their size class.
//
// SCOPE: this clinic is DOGS ONLY. Every breed below is a dog, and `species` is
// always 'Dog'. The field is kept rather than deleted for two reasons:
//   1. Pet documents already in Firestore from before the dogs-only decision may
//      carry 'Cat' / 'Rabbit' / etc. Keeping the field lets the breeding rules
//      still refuse to pair a legacy cat with a dog.
//   2. Removing it would mean touching every read path for no functional gain.
//
// Why the field is derived rather than asked for: the client docs asked for the
// Species input to be removed from the registration form, so the server fills it in
// from the selected breed instead of asking the owner twice.
//
// Size class feeds the crossbreed compatibility check, where a large size gap
// between sire and dam raises pregnancy/delivery risk and forces veterinary review.

const SIZES = ['small', 'medium', 'large'];

// The only species this clinic registers. Unknown/free-text breeds resolve to this.
const DEFAULT_SPECIES = 'Dog';

// THE 15 COMMON BREEDS (2026-12-13). The clinic narrowed the list to the 15 breeds
// most common in its area, so breeding matches don't conflict, and supplied the proper
// weights for each ("Proper weights of the dogs.xlsx"). All weights are in kg:
//   male / female   — adult target weight range for that sex
//   breeding        — the weight range a FEMALE should be in to be bred
//   under / over    — below `under` is underweight, above `over` is overweight
//
// breed key (lower-case) -> { name, species, size, weight }
const w = (male, female, breeding, under, over) => ({ male, female, breeding, under, over });

const BREEDS = {
  'aspin':                { name: 'Aspin',                species: 'Dog', size: 'medium', weight: w([15, 25],    [12, 20],    [12, 20],    10,  28)  },
  'german shepherd':      { name: 'German Shepherd',      species: 'Dog', size: 'large',  weight: w([30, 40],    [22, 32],    [22, 32],    20,  42)  },
  'belgian malinois':     { name: 'Belgian Malinois',     species: 'Dog', size: 'large',  weight: w([25, 34],    [20, 27],    [20, 27],    18,  36)  },
  'american bully':       { name: 'American Bully',       species: 'Dog', size: 'large',  weight: w([30, 50],    [25, 40],    [25, 40],    22,  55)  },
  'doberman':             { name: 'Doberman',             species: 'Dog', size: 'large',  weight: w([34, 45],    [27, 41],    [27, 41],    24,  48)  },
  'shih tzu':             { name: 'Shih Tzu',             species: 'Dog', size: 'small',  weight: w([4.5, 7.3],  [4.5, 7.3],  [4.5, 7.3],  4.0, 8.5) },
  'pomeranian':           { name: 'Pomeranian',           species: 'Dog', size: 'small',  weight: w([1.8, 3.2],  [1.8, 3.5],  [2.3, 3.5],  1.5, 4.2) },
  'pug':                  { name: 'Pug',                  species: 'Dog', size: 'small',  weight: w([6.3, 8.1],  [6.0, 8.0],  [6.0, 8.0],  5.5, 9.5) },
  'chihuahua':            { name: 'Chihuahua',            species: 'Dog', size: 'small',  weight: w([1.8, 2.7],  [1.8, 3.0],  [2.0, 3.0],  1.5, 3.5) },
  'toy poodle':           { name: 'Toy Poodle',           species: 'Dog', size: 'small',  weight: w([3.0, 4.5],  [3.0, 4.5],  [3.0, 4.5],  2.5, 5.5) },
  'dachshund':            { name: 'Dachshund',            species: 'Dog', size: 'small',  weight: w([7.3, 14.0], [7.0, 12.0], [7.0, 12.0], 6.0, 15.0) },
  'golden retriever':     { name: 'Golden Retriever',     species: 'Dog', size: 'large',  weight: w([29.5, 34.0],[25.0, 29.5],[25.0, 29.5],22.0, 36.0) },
  'labrador retriever':   { name: 'Labrador Retriever',   species: 'Dog', size: 'large',  weight: w([29.5, 36.0],[25.0, 32.0],[25.0, 32.0],22.0, 38.0) },
  'beagle':               { name: 'Beagle',               species: 'Dog', size: 'medium', weight: w([10.0, 16.0],[9.0, 14.0], [9.0, 14.0], 8.0, 18.0) },
  'husky / malamute mix': { name: 'Husky / Malamute Mix', species: 'Dog', size: 'large',  weight: w([25.0, 38.0],[20.0, 32.0],[20.0, 32.0],18.0, 42.0) }
};

// Other spellings that mean one of the 15 (the sheet's full names, and names pets
// were saved under before the list was narrowed).
const ALIASES = {
  'aspin (askal)': 'aspin',
  'askal': 'aspin',
  'american bully (standard)': 'american bully',
  'doberman pinscher': 'doberman',
  'dachshund (standard)': 'dachshund',
  'siberian husky': 'husky / malamute mix',
  'husky': 'husky / malamute mix',
  'alaskan malamute': 'husky / malamute mix',
  'malamute': 'husky / malamute mix'
};

const norm = (v) => String(v ?? '').trim().toLowerCase();

/** Catalog entry for a breed (aliases resolved), or null when it isn't one of the 15. */
const breedEntry = (breed) => {
  const k = norm(breed);
  return BREEDS[k] || BREEDS[ALIASES[k]] || null;
};

/**
 * Species for a breed, or '' when the breed is unknown (e.g. "Other", free text).
 * Every known breed is a dog, so this returns 'Dog' or ''.
 */
const speciesForBreed = (breed) => {
  const entry = breedEntry(breed);
  return entry ? entry.species : '';
};

/**
 * Species class for a breed, used on save so `species` stays populated even though
 * the form no longer asks for it.
 *
 * Order matters: a known breed wins, then whatever the caller already had (which
 * preserves 'Cat' on legacy pets registered before the dogs-only decision), and
 * finally 'Dog' — because a free-text breed entered today can only be a dog.
 */
const resolveSpecies = (breed, fallback = '') => {
  return speciesForBreed(breed) || String(fallback || '').trim() || DEFAULT_SPECIES;
};

/**
 * Suggested size class for a breed ('' when unknown). The owner can still override it —
 * the form asks for size explicitly — this is only the default.
 */
const sizeForBreed = (breed) => {
  const entry = breedEntry(breed);
  return entry ? entry.size : '';
};

const fmtKg = (n) => `${Number(n).toFixed(1).replace(/\.0$/, '')}`;
const fmtRange = ([lo, hi]) => `${fmtKg(lo)}–${fmtKg(hi)} kg`;

/**
 * Proper-weight reference for a breed and sex, or null when the breed isn't one of
 * the 15. `target` is the adult range for that sex (female range when sex is unknown).
 */
const weightGuide = (breed, sex) => {
  const entry = breedEntry(breed);
  if (!entry) return null;
  const wt = entry.weight;
  const isMale = norm(sex) === 'male';
  const target = isMale ? wt.male : wt.female;
  return {
    breed: entry.name,
    sex: isMale ? 'male' : 'female',
    target,
    breeding: isMale ? null : wt.breeding,
    underweightBelow: wt.under,
    overweightAbove: wt.over,
    targetText: fmtRange(target),
    breedingText: isMale ? null : fmtRange(wt.breeding)
  };
};

/**
 * Where a pet's weight sits against its breed's proper weight.
 * status: 'underweight' | 'below_target' | 'ideal' | 'above_target' | 'overweight' | 'unknown'
 *   underweight / overweight — past the clinic's limits (a real concern)
 *   below_target / above_target — outside the sex's target range but within the limits
 */
const weightStatus = (pet = {}) => {
  const guide = weightGuide(pet.breed, pet.sex);
  const kg = Number(pet.weight);
  if (!guide) {
    return { status: 'unknown', label: 'No reference', guide: null,
      message: 'No proper-weight reference for this breed.' };
  }
  if (!Number.isFinite(kg) || kg <= 0) {
    return { status: 'unknown', label: 'Not recorded', guide,
      message: `Weight not recorded. Proper weight for a ${guide.sex} ${guide.breed}: ${guide.targetText}.` };
  }

  const [lo, hi] = guide.target;
  let status, label;
  if (kg < guide.underweightBelow)      { status = 'underweight';  label = 'Underweight'; }
  else if (kg > guide.overweightAbove)  { status = 'overweight';   label = 'Overweight'; }
  else if (kg < lo)                     { status = 'below_target'; label = 'Slightly under'; }
  else if (kg > hi)                     { status = 'above_target'; label = 'Slightly over'; }
  else                                  { status = 'ideal';        label = 'Ideal'; }

  const name = pet.name || 'This pet';
  const message = status === 'ideal'
    ? `${fmtKg(kg)} kg is within the proper weight for a ${guide.sex} ${guide.breed} (${guide.targetText}).`
    : status === 'underweight'
      ? `${name} is underweight: ${fmtKg(kg)} kg, below ${fmtKg(guide.underweightBelow)} kg for a ${guide.breed} (proper: ${guide.targetText}).`
      : status === 'overweight'
        ? `${name} is overweight: ${fmtKg(kg)} kg, above ${fmtKg(guide.overweightAbove)} kg for a ${guide.breed} (proper: ${guide.targetText}).`
        : `${name} is ${fmtKg(kg)} kg, outside the proper weight for a ${guide.sex} ${guide.breed} (${guide.targetText}).`;

  return { status, label, kg, guide, message };
};

/**
 * Breeding weight check. A female must be within her breed's breeding range; any pet
 * that is under- or overweight is a concern. Not a hard block — the vet decides.
 * Returns { ok, reason } where ok=null means it can't be judged (no weight / unknown breed).
 */
const breedingWeightCheck = (pet = {}) => {
  const ws = weightStatus(pet);
  if (ws.status === 'unknown') return { ok: null, status: ws.status, reason: null };
  const name = pet.name || 'This pet';

  if (ws.guide.breeding) {
    const [lo, hi] = ws.guide.breeding;
    if (ws.kg < lo || ws.kg > hi) {
      return { ok: false, status: ws.status,
        reason: `${name} weighs ${fmtKg(ws.kg)} kg, outside the breeding weight for a female ${ws.guide.breed} (${ws.guide.breedingText}).` };
    }
  }
  if (ws.status === 'underweight' || ws.status === 'overweight') {
    return { ok: false, status: ws.status, reason: ws.message };
  }
  return { ok: true, status: ws.status, reason: null };
};

/**
 * Effective size for a pet: what the owner selected, else the breed default.
 */
const resolveSize = (pet = {}) => {
  const explicit = norm(pet.size);
  if (SIZES.includes(explicit)) return explicit;
  return sizeForBreed(pet.breed) || '';
};

/** Numeric rank so a size gap can be measured (small=1, medium=2, large=3). */
const sizeRank = (size) => {
  const i = SIZES.indexOf(norm(size));
  return i === -1 ? 0 : i + 1;
};

/** All breeds for a species, display names, plus "Other". */
const breedsForSpecies = (species) => {
  const s = norm(species);
  const list = Object.values(BREEDS)
    .filter((v) => norm(v.species) === s)
    .map((v) => v.name)
    .sort();
  return [...list, 'Other'];
};

/** Every known breed's display name. Used by the "breed" dropdown now that species is hidden. */
const allBreeds = () => Object.values(BREEDS).map((v) => v.name).sort();

/** Display name for a breed (canonical name for one of the 15, else what was given). */
const breedDisplayName = (breed) => {
  const entry = breedEntry(breed);
  return entry ? entry.name : String(breed ?? '').trim();
};

const SPECIES_LIST = [...new Set(Object.values(BREEDS).map((v) => v.species))].sort();

/** True when a pet is something this clinic no longer registers (a legacy cat, etc.). */
const isLegacySpecies = (species) => {
  const s = norm(species);
  return !!s && s !== norm(DEFAULT_SPECIES);
};

module.exports = {
  SIZES,
  DEFAULT_SPECIES,
  SPECIES_LIST,
  isLegacySpecies,
  BREEDS,
  ALIASES,
  breedEntry,
  breedDisplayName,
  weightGuide,
  weightStatus,
  breedingWeightCheck,
  speciesForBreed,
  resolveSpecies,
  sizeForBreed,
  resolveSize,
  sizeRank,
  breedsForSpecies,
  allBreeds
};

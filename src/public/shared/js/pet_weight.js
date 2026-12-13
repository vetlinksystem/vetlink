// shared/js/pet_weight.js
// Proper weight per breed, for display. The table itself lives on the server
// (src/utilities/breedCatalog.js) and arrives via GET /catalogs/pet-options as
// `breedWeights` + `breedAliases`. This mirrors weightStatus() there — keep the
// two classifications in step.
//
//   vetlinkWeightStatus(pet, options) → { status, label, level, message, targetText, breedingText }
//   status: underweight | below_target | ideal | above_target | overweight | unknown
(function () {
  const fmt = (n) => Number(n).toFixed(1).replace(/\.0$/, '');
  const range = (r) => `${fmt(r[0])}–${fmt(r[1])} kg`;

  function guideFor(breed, sex, options) {
    const weights = (options && options.breedWeights) || {};
    const aliases = (options && options.breedAliases) || {};
    const raw = String(breed || '').trim();
    let name = Object.keys(weights).find(k => k.toLowerCase() === raw.toLowerCase());
    if (!name) name = aliases[raw.toLowerCase()];
    const w = name && weights[name];
    if (!w) return null;
    const male = String(sex || '').toLowerCase() === 'male';
    const target = male ? w.male : w.female;
    return {
      breed: name,
      sex: male ? 'male' : 'female',
      target,
      breeding: male ? null : w.breeding,
      under: w.under,
      over: w.over,
      targetText: range(target),
      breedingText: male ? null : range(w.breeding)
    };
  }

  function vetlinkWeightStatus(pet, options) {
    const g = guideFor(pet && pet.breed, pet && pet.sex, options);
    const kg = Number(pet && pet.weight);
    if (!g) return { status: 'unknown', label: '', level: 'info', message: '', targetText: '', breedingText: '' };

    const base = { targetText: g.targetText, breedingText: g.breedingText };
    if (!Number.isFinite(kg) || kg <= 0) {
      return { ...base, status: 'unknown', label: '', level: 'info',
        message: `Proper weight for a ${g.sex} ${g.breed}: ${g.targetText}.` };
    }

    let status, label, level;
    if (kg < g.under)            { status = 'underweight';  label = 'Underweight';    level = 'error'; }
    else if (kg > g.over)        { status = 'overweight';   label = 'Overweight';     level = 'error'; }
    else if (kg < g.target[0])   { status = 'below_target'; label = 'Slightly under'; level = 'warn'; }
    else if (kg > g.target[1])   { status = 'above_target'; label = 'Slightly over';  level = 'warn'; }
    else                         { status = 'ideal';        label = 'Ideal';          level = 'ok'; }

    let message = status === 'ideal'
      ? `Ideal weight for a ${g.sex} ${g.breed} (${g.targetText}).`
      : `${label}: proper weight for a ${g.sex} ${g.breed} is ${g.targetText}.`;
    if (g.breeding && (kg < g.breeding[0] || kg > g.breeding[1])) {
      message += ` Outside the breeding weight (${g.breedingText}) — the vet will review any breeding match.`;
      if (level === 'ok') level = 'warn';
    }
    return { ...base, status, label, level, message };
  }

  window.vetlinkWeightStatus = vetlinkWeightStatus;
})();

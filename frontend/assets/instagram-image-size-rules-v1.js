export function normalizeImageSize(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0
    ? Math.min(200, Math.max(50, Math.round(number)))
    : 100;
}

export function setImageSize(sizes, field, value) {
  return { ...sizes, [field]: normalizeImageSize(value) };
}
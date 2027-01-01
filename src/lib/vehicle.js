/** What the add and edit forms save: plate in capitals, no stray spaces. Null without a plate. */
export function cleanVehicle({ plate, model, color }) {
  const text = (s) => (s ?? '').trim()
  return text(plate) ? { plate: text(plate).toUpperCase(), model: text(model), color: text(color) } : null
}

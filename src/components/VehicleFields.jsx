const FIELDS = [
  ['plate', 'Immatriculation', 'LT 123 AB'],
  ['model', 'Modèle', 'Toyota Corolla'],
  ['color', 'Couleur', 'Jaune'],
]

// The same three fields to add and to edit a vehicle.
export default function VehicleFields({ form, setForm }) {
  return FIELDS.map(([k, l, ph]) => (
    <label key={k} className="grid gap-1 text-sm font-semibold">
      {l}
      <input className="field" placeholder={ph} required={k === 'plate'} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </label>
  ))
}

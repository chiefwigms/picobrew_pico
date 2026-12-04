import { useState } from 'react'
import { X } from 'lucide-react'
import Button from '../common/Button'

const API = ''

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

// Step locations each brewer has a slot for. They mirror PICO_LOCATION,
// ZYMATIC_LOCATION and ZSERIES_LOCATION in app/main/model.py; the server
// rejects a recipe with any other location.
const ADJUNCTS = [['Adjunct1', 'Adjunct 1'], ['Adjunct2', 'Adjunct 2'], ['Adjunct3', 'Adjunct 3'], ['Adjunct4', 'Adjunct 4']]
const STEP_LOCATIONS = {
  pico: [['Prime', 'Prime'], ['Mash', 'Mash'], ['PassThru', 'Pass Thru'], ...ADJUNCTS],
  zymatic: [['PassThru', 'Pass Thru'], ['Mash', 'Mash'], ...ADJUNCTS, ['Pause', 'Pause']],
  zseries: [['PassThru', 'Pass Thru'], ['Mash', 'Mash'], ...ADJUNCTS, ['Pause', 'Pause']],
}

function locationsFor(recipeType) {
  return STEP_LOCATIONS[recipeType] || STEP_LOCATIONS.pico
}

const defaultStep = {
  name: '',
  location: 'Mash',
  temperature: 152,
  step_time: 60,
  drain_time: 0,
}

const defaultRecipe = {
  name: '',
  notes: '',
  abv: 5.0,
  ibu: 30,
  image: '',
  steps: [{ ...defaultStep }],
}

export default function RecipeFormModal({ recipe, recipeType, onClose, onSuccess }) {
  const [formData, setFormData] = useState(recipe || { ...defaultRecipe })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const isEdit = Boolean(recipe?.id)

  function handleChange(e) {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  function handleStepChange(index, field, value) {
    setFormData(prev => {
      const steps = [...prev.steps]
      steps[index] = { ...steps[index], [field]: field === 'temperature' || field === 'step_time' || field === 'drain_time' ? parseInt(value) || 0 : value }
      return { ...prev, steps }
    })
  }

  function addStep() {
    setFormData(prev => ({
      ...prev,
      steps: [...prev.steps, { ...defaultStep }]
    }))
  }

  function removeStep(index) {
    if (formData.steps.length <= 1) return
    setFormData(prev => ({
      ...prev,
      steps: prev.steps.filter((_, i) => i !== index)
    }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      if (isEdit) {
        await fetchJSON(`/api/recipes/${recipeType}/${recipe.id}`, {
          method: 'PUT',
          body: JSON.stringify(formData),
        })
      } else {
        await fetchJSON(`/api/recipes/${recipeType}`, {
          method: 'POST',
          body: JSON.stringify(formData),
        })
      }
      onSuccess()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-surface border border-border rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold">{isEdit ? 'Edit Recipe' : 'Create Recipe'}</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-alt rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-4 mt-4 bg-red-500/10 border border-red-500/50 rounded-lg p-3 text-red-500 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Recipe Name</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="My Awesome Recipe"
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">ABV %</label>
              <input
                type="number"
                step="0.1"
                name="abv"
                value={formData.abv || ''}
                onChange={handleChange}
                placeholder="5.0"
                className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">IBU</label>
              <input
                type="number"
                name="ibu"
                value={formData.ibu || ''}
                onChange={handleChange}
                placeholder="30"
                className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Notes</label>
            <textarea
              name="notes"
              value={formData.notes || ''}
              onChange={handleChange}
              placeholder="Recipe notes..."
              rows={3}
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">Steps</label>
              <button
                type="button"
                onClick={addStep}
                className="text-xs text-primary hover:text-primary-hover"
              >
                + Add Step
              </button>
            </div>
            <div className="space-y-3">
              {formData.steps.map((step, index) => (
                <div key={index} className="bg-surface-alt rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500 w-6">#{index + 1}</span>
                    <input
                      type="text"
                      value={step.name}
                      onChange={e => handleStepChange(index, 'name', e.target.value)}
                      placeholder="Step name"
                      className="flex-1 px-2 py-1 bg-surface border border-border rounded text-sm"
                    />
                    {formData.steps.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeStep(index)}
                        className="p-1 text-zinc-500 hover:text-red-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <select
                      value={step.location}
                      onChange={e => handleStepChange(index, 'location', e.target.value)}
                      className="px-2 py-1 bg-surface border border-border rounded"
                    >
                      {locationsFor(recipeType).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={step.temperature || ''}
                      onChange={e => handleStepChange(index, 'temperature', e.target.value)}
                      placeholder="Temp (°F)"
                      className="px-2 py-1 bg-surface border border-border rounded"
                    />
                    <input
                      type="number"
                      value={step.step_time || ''}
                      onChange={e => handleStepChange(index, 'step_time', e.target.value)}
                      placeholder="Time (min)"
                      className="px-2 py-1 bg-surface border border-border rounded"
                    />
                    <input
                      type="number"
                      value={step.drain_time || ''}
                      onChange={e => handleStepChange(index, 'drain_time', e.target.value)}
                      placeholder="Drain (s)"
                      className="px-2 py-1 bg-surface border border-border rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving} className="flex-1">
              {saving ? (isEdit ? 'Saving...' : 'Creating...') : (isEdit ? 'Save Changes' : 'Create Recipe')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
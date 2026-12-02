import { useState } from 'react'
import { Search, Plus, Filter, Upload, Trash2, Copy, Download, FolderSync, Edit3, X, FileText, Archive } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import { Loader2 } from 'lucide-react'
import RecipeFormModal from '../components/recipe/RecipeFormModal'

const API = ''

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  if (!res.ok) throw new Error(await res.text())
  if (res.status === 204) return null
  return res.json()
}

async function fetchRecipes(type = 'all') {
  const endpoints = {
    all: '/api/recipes/pico',
    pico: '/api/recipes/pico',
    zymatic: '/api/recipes/zymatic',
    zseries: '/api/recipes/zseries',
  }
  const res = await fetch(endpoints[type] || '/api/recipes/pico')
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

const recipeTemplate = {
  id: "XXXXXXXXXXXXXX",
  name: "My Recipe Name",
  notes: "Recipe description and notes",
  abv: 6.0,
  ibu: 40,
  image: "",
  steps: [
    {
      name: "Mash In",
      location: "Mash",
      temperature: 152,
      step_time: 60,
      drain_time: 0
    },
    {
      name: "Mash Out",
      location: "Mash",
      temperature: 168,
      step_time: 30,
      drain_time: 0
    },
    {
      name: "Boil",
      location: "Boil",
      temperature: 0,
      step_time: 60,
      drain_time: 0
    },
    {
      name: "Pass Thru",
      location: "PassThru",
      temperature: 0,
      step_time: 0,
      drain_time: 10
    }
  ]
}

export default function Recipes() {
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [showImportModal, setShowImportModal] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editTarget, setEditTarget] = useState(null)

  const { data: recipes = [], isLoading, refetch } = useQuery({
    queryKey: ['recipes', filter],
    queryFn: () => fetchRecipes(filter),
  })

  const queryClient = useQueryClient()

  const deleteMutation = useMutation({
    mutationFn: ({ recipeId, recipeType }) =>
      fetchJSON(`/api/recipes/${recipeType}/${recipeId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries(['recipes', filter]),
  })

  const syncMutation = useMutation({
    mutationFn: ({ recipeId, recipeType, isArchived }) =>
      fetchJSON(`/api/recipes/${recipeType}/${recipeId}`, { method: 'PUT', body: JSON.stringify({ is_archived: isArchived }) }),
    onSuccess: () => queryClient.invalidateQueries(['recipes', filter]),
  })

  function downloadTemplate() {
    const blob = new Blob([JSON.stringify(recipeTemplate, null, 4)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'recipe_template.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredRecipes = (recipes || []).filter(recipe =>
    recipe.name?.toLowerCase().includes(search.toLowerCase())
  )

  const types = [
    { id: 'all', label: 'All Recipes' },
    { id: 'pico', label: 'Pico' },
    { id: 'zymatic', label: 'Zymatic' },
    { id: 'zseries', label: 'ZSeries' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Recipes</h1>
          <p className="text-zinc-500 text-sm mt-1">
            {filteredRecipes.length} recipes available
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={downloadTemplate}>
            <FileText className="w-4 h-4" />
            Download Template
          </Button>
          <Button variant="secondary" onClick={() => setShowImportModal(true)}>
            <Upload className="w-4 h-4" />
            Import Recipe
          </Button>
          <Button variant="primary" onClick={() => setShowCreateModal(true)}>
            <Plus className="w-4 h-4" />
            Create Recipe
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Search recipes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-surface border border-border rounded-lg
              text-sm focus:outline-none focus:border-primary"
          />
        </div>

        {/* Type Filters */}
        <div className="flex gap-2">
          {types.map((type) => (
            <button
              key={type.id}
              onClick={() => setFilter(type.id)}
              className={`
                px-4 py-2 rounded-lg text-sm font-medium transition-colors
                ${filter === type.id
                  ? 'bg-primary text-black'
                  : 'bg-surface text-zinc-400 hover:text-white'}
              `}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      )}

      {/* Recipe Grid */}
      {!isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredRecipes.map((recipe) => (
            <div key={recipe.id} className="bg-surface border border-border rounded-lg p-4">
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-medium truncate pr-2">{recipe.name}</h3>
                {recipe.is_archived && (
                  <Badge variant="secondary" className="text-xs">Archived</Badge>
                )}
              </div>

              {(recipe.abv || recipe.ibu) && (
                <p className="text-xs text-zinc-500 mb-2">
                  {recipe.abv && `ABV ${recipe.abv}`}
                  {recipe.abv && recipe.ibu && ' • '}
                  {recipe.ibu && `IBU ${recipe.ibu}`}
                </p>
              )}

              <div className="flex gap-2 mt-4 pt-2 border-t border-border">
                <button
                  onClick={() => setEditTarget(recipe)}
                  className="flex-1 flex items-center justify-center gap-1 text-xs text-zinc-400 hover:text-white p-1.5 rounded hover:bg-surface-alt"
                  title="Edit"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    syncMutation.mutate({
                      recipeId: recipe.id,
                      recipeType: filter === 'all' ? (recipe.is_pico ? 'pico' : 'zymatic') : filter,
                      isArchived: !recipe.is_archived,
                    })
                  }}
                  className={`flex-1 flex items-center justify-center gap-1 text-xs p-1.5 rounded hover:bg-surface-alt
                    ${recipe.is_archived ? 'text-zinc-500 hover:text-zinc-300' : 'text-primary hover:text-primary/80'}
                  `}
                  title={recipe.is_archived ? "Unarchive (Sync)" : "Archive (Unsync)"}
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    const filename = `${recipe.name.replace(/\s+/g, '_')}.json`
                    const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = filename
                    a.click()
                    URL.revokeObjectURL(url)
                  }}
                  className="flex-1 flex items-center justify-center gap-1 text-xs text-zinc-400 hover:text-white p-1.5 rounded hover:bg-surface-alt"
                  title="Download"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Delete recipe "${recipe.name}"?`)) {
                      deleteMutation.mutate({ recipeId: recipe.id, recipeType: filter === 'all' ? 'pico' : filter })
                    }
                  }}
                  className="flex-1 flex items-center justify-center gap-1 text-xs text-zinc-400 hover:text-red-500 p-1.5 rounded hover:bg-surface-alt"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && filteredRecipes.length === 0 && (
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-surface flex items-center justify-center">
            <span className="text-3xl">🍻</span>
          </div>
          <h3 className="text-lg font-medium">No recipes found</h3>
          <p className="text-zinc-500 text-sm mt-1">
            {search ? 'Try a different search term' : 'Import recipes to get started'}
          </p>
        </div>
      )}

      {/* Create/Edit Recipe Modal */}
      {(showCreateModal || editTarget) && (
        <RecipeFormModal
          recipe={editTarget}
          recipeType={filter === 'all' ? 'pico' : filter}
          onClose={() => {
            setShowCreateModal(false)
            setEditTarget(null)
          }}
          onSuccess={() => {
            setShowCreateModal(false)
            setEditTarget(null)
            refetch()
          }}
        />
      )}

      {/* Import Recipe Modal */}
      {showImportModal && (
        <ImportRecipeModal
          recipeType={filter === 'all' ? 'pico' : filter}
          onClose={() => setShowImportModal(false)}
          onSuccess={() => {
            setShowImportModal(false)
            refetch()
          }}
        />
      )}
    </div>
  )
}

function ImportRecipeModal({ onClose, onSuccess, recipeType }) {
  const [mode, setMode] = useState('rfid')
  const [formData, setFormData] = useState({
    uid: '',
    rfid: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function handleChange(e) {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      await fetchJSON(`/api/recipes/${recipeType}/import`, {
        method: 'POST',
        body: JSON.stringify(formData),
      })
      onSuccess()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-surface border border-border rounded-lg w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Import Recipe</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-alt rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-3 text-red-500 text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-zinc-500">
            Import a recipe from your Picopak using the RFID and equipment UID.
          </p>

          <div>
            <label className="block text-sm font-medium mb-1">Equipment UID</label>
            <input
              type="text"
              name="uid"
              value={formData.uid}
              onChange={handleChange}
              placeholder="Product ID from your device"
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Recipe RFID</label>
            <input
              type="text"
              name="rfid"
              value={formData.rfid}
              onChange={handleChange}
              placeholder="RFID number from Picopak"
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              required
            />
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving} className="flex-1">
              {saving ? 'Importing...' : 'Import'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
import { Beer, Archive, MoreVertical } from 'lucide-react'
import Badge from '../common/Badge'
import Card from '../common/Card'

export default function RecipeCard({ recipe, type }) {
  const typeColors = {
    pico: 'primary',
    zymatic: 'secondary',
    zseries: 'success',
  }

  return (
    <Card className="group hover:border-primary/50 transition-colors cursor-pointer">
      <div className="p-4">
        {/* Image */}
        <div className="aspect-video bg-surface-alt rounded-lg mb-3 flex items-center justify-center overflow-hidden">
          {recipe.image ? (
            <img src={recipe.image} alt={recipe.name} className="w-full h-full object-cover" />
          ) : (
            <Beer className="w-12 h-12 text-zinc-600" />
          )}
        </div>

        {/* Title */}
        <h3 className="font-medium truncate">{recipe.name}</h3>
        
        {/* Meta */}
        <div className="flex items-center gap-2 mt-2">
          <Badge variant={typeColors[type] || 'default'}>
            {type || 'pico'}
          </Badge>
          {recipe.is_archived && (
            <Badge variant="default">
              <Archive className="w-3 h-3 mr-1" />
              Archived
            </Badge>
          )}
        </div>

        {/* Stats */}
        {recipe.abv && (
          <div className="flex gap-4 mt-3 text-xs text-zinc-500">
            <span>ABV: {recipe.abv}%</span>
            {recipe.ibu && <span>IBU: {recipe.ibu}</span>}
          </div>
        )}
      </div>

      {/* Hover Actions */}
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button className="p-1.5 bg-surface/80 rounded-lg hover:bg-surface">
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </Card>
  )
}
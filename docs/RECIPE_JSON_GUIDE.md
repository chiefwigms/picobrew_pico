# PicoBrew Recipe JSON Guide

This guide explains how to manually create or edit PicoBrew recipe JSON files.

## File Location

Place your recipe JSON files in:
- **Active recipes**: `app/recipes/pico/`
- **Archived recipes**: `app/recipes/pico/archive/`

## File Naming

The filename should match the recipe name with spaces replaced by underscores:
```
My_Recipe_Name.json
```

## Recipe Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Unique identifier (14 chars, alphanumeric). Auto-generated if not provided. |
| `name` | string | Yes | Recipe name (a-z, 0-9, spaces, hyphens, parentheses only) |
| `notes` | string | No | Recipe description, brewing notes, ingredients, etc. |
| `abv` | number | No | Target alcohol by volume percentage (e.g., 5.5) |
| `ibu` | number | No | International Bitterness Units (e.g., 40) |
| `image` | string | No | Base64-encoded or path to recipe image |
| `steps` | array | Yes | Array of recipe steps (see below) |

## Step Fields

Each step in the `steps` array represents a stage in the brewing process.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Step name (e.g., "Mash In", "Boil") |
| `location` | string | Yes | Where this step occurs (see Locations below) |
| `temperature` | integer | Yes | Temperature in Fahrenheit (0 if not applicable) |
| `step_time` | integer | Yes | Duration of the step in minutes |
| `drain_time` | integer | Yes | Drain time after the step in minutes |

## Valid Locations (PicoBrew C/S/Pro)

| Location | Description |
|----------|-------------|
| `Mash` | Mash tun - starch conversion |
| `Boil` | Boiling stage |
| `PassThru` | Pass through - sparging/rinsing |
| `Cool` | Cooling stage |
| `Ferment` | Fermentation (if applicable) |

## Example Recipe

```json
{
    "id": "ABC123DEF45678",
    "name": "American Pale Ale",
    "notes": "A classic APA with citrusy hops",
    "abv": 5.6,
    "ibu": 42,
    "image": "",
    "steps": [
        {
            "name": "Mash In",
            "location": "Mash",
            "temperature": 148,
            "step_time": 45,
            "drain_time": 0
        },
        {
            "name": "Mash Out",
            "location": "Mash",
            "temperature": 170,
            "step_time": 15,
            "drain_time": 0
        },
        {
            "name": "Boil",
            "location": "Boil",
            "temperature": 0,
            "step_time": 60,
            "drain_time": 0
        },
        {
            "name": "Sparge",
            "location": "PassThru",
            "temperature": 0,
            "step_time": 0,
            "drain_time": 15
        }
    ]
}
```

## Step-by-Step Guide

### 1. Create the File

Copy the template from `app/recipes/pico/recipe_template.json` or create a new JSON file.

### 2. Set the ID

Generate a unique 14-character alphanumeric ID:
```bash
python -c "import uuid; print(uuid.uuid4().hex[:14])"
```

### 3. Name Your Recipe

Use a descriptive name with only allowed characters (a-z, 0-9, spaces, hyphens, parentheses).

### 4. Add Steps

Think about your brewing process and add appropriate steps:

1. **Mash In** - Heat water and add grains
2. **Mash** - Rest at conversion temperature
3. **Mash Out** - Raise temperature to stop enzymatic activity
4. **Boil** - Bring wort to boiling
5. **PassThru** - Sparge/rinsing the grain bed
6. **Cool** - Chill the wort (if applicable)

### 5. Temperature Notes

- Mash temperatures typically: 145-158°F
- Mash Out: 168-170°F
- Boil: 0 (temperature not controlled during boil)
- PassThru: 0

### 6. Timing Notes

- Mash steps: 30-90 minutes typically
- Boil: 60-90 minutes (hop additions add bitterness)
- Drain times vary based on equipment

## Importing Recipes

### Via RFID (Picopak)

Use the Recipe Import feature in the web interface with your Picopak RFID number.

### Manual Upload

1. Save your recipe JSON file to `app/recipes/pico/` (active) or `app/recipes/pico/archive/` (archived)
2. Restart the server or use the Refresh button in the UI

### Via API

```bash
curl -X POST http://localhost/api/recipes/pico \
  -H "Content-Type: application/json" \
  -d @my_recipe.json
```

## Troubleshooting

### Invalid Location

If you get an error about invalid location, check that you're using one of the valid locations listed above.

### Character Errors

Recipe names must only contain: a-z, 0-9, spaces, hyphens, and parentheses. No special characters.

### ID Already Exists

Each recipe ID must be unique. If importing fails, try generating a new ID.
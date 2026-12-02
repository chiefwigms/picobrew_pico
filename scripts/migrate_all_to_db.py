import sys
import os
import json
from pathlib import Path

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from app.main.db import upsert_device, upsert_recipe, set_setting
from ruamel.yaml import YAML

yaml = YAML()

def migrate_all():
    print("Starting all-inclusive SQLite database migration...")
    app = create_app()
    with app.app_context():
        # 1. Migrate config.yaml
        config_path = Path(app.config['BASE_PATH']) / 'config.yaml'
        if config_path.exists():
            print(f"Reading config from {config_path}")
            try:
                with open(config_path, 'r') as f:
                    config_data = yaml.load(f)
                
                # Global Settings
                if config_data:
                    # Update boot
                    update_boot = config_data.get('update_boot', True)
                    set_setting('update_boot', update_boot)
                    print(f"Migrated setting 'update_boot': {update_boot}")
                    
                    # Tilt monitoring
                    tilt_mon = config_data.get('tilt_monitoring', True)
                    set_setting('tilt_monitoring', tilt_mon)
                    print(f"Migrated setting 'tilt_monitoring': {tilt_mon}")
                    
                    tilt_mon_int = config_data.get('tilt_monitoring_interval', 10)
                    set_setting('tilt_monitoring_interval', tilt_mon_int)
                    print(f"Migrated setting 'tilt_monitoring_interval': {tilt_mon_int}")
                    
                    # Firmware OTA versions
                    firmware_ota = config_data.get('firmware', {})
                    if firmware_ota:
                        set_setting('firmware', firmware_ota)
                        print(f"Migrated setting 'firmware': {firmware_ota}")
                    
                    # Device Aliases
                    aliases = config_data.get('aliases', {})
                    if aliases:
                        for machine_type, uids in aliases.items():
                            if not uids:
                                continue
                            for uid, alias in uids.items():
                                if uid and uid != "uid" and alias:
                                    device_dict = {
                                        'uid': uid,
                                        'machine_type': machine_type,
                                        'alias': alias,
                                        'ip_address': None,
                                        'alt_firmware': (machine_type == 'PicoBrewC_Alt')
                                    }
                                    upsert_device(device_dict)
                                    print(f"Migrated device {machine_type} [{uid}] -> Alias: {alias}")
            except Exception as e:
                print(f"Error migrating config.yaml: {e}")
        else:
            print("config.yaml not found at root. Skipping config migration.")

        # 2. Migrate Recipes
        recipes_base = Path(app.config['RECIPES_PATH'])
        print(f"Scanning for recipe JSON files in {recipes_base}")
        
        # We search in recipes/pico, recipes/zseries, recipes/zymatic and their archives
        machine_dirs = ['pico', 'zseries', 'zymatic']
        for m_dir in machine_dirs:
            m_path = recipes_base / m_dir
            if not m_path.exists():
                continue
            
            # Find all json files
            for file_path in m_path.rglob('*.json'):
                # Ignore template file
                if file_path.name == 'recipe_template.json':
                    continue
                
                # Check if it is in an archive folder
                is_archived = 'archive' in file_path.parts
                
                try:
                    with open(file_path, 'r', encoding='utf-8') as rf:
                        recipe_data = json.load(rf)
                    
                    recipe_id = recipe_data.get('id')
                    if not recipe_id or recipe_id == 'XXXXXXXXXXXXXX':
                        continue
                    
                    # Normalize machine type
                    machine_type = 'pico'
                    if m_dir == 'zseries':
                        machine_type = 'zseries'
                    elif m_dir == 'zymatic':
                        machine_type = 'zymatic'
                    
                    recipe_dict = {
                        'id': recipe_id,
                        'machine_type': machine_type,
                        'name': recipe_data.get('name', 'Unknown'),
                        'notes': recipe_data.get('notes', ''),
                        'abv': float(recipe_data.get('abv') or 0.0),
                        'ibu': int(recipe_data.get('ibu') or 0),
                        'image': recipe_data.get('image', ''),
                        'steps': recipe_data.get('steps', []),
                        'is_archived': is_archived
                    }
                    upsert_recipe(recipe_dict)
                    print(f"Migrated recipe: [{recipe_id}] {recipe_dict['name']} (Archived: {is_archived})")
                except Exception as e:
                    print(f"Error parsing recipe file {file_path}: {e}")

    print("All-inclusive migration complete!")

if __name__ == "__main__":
    migrate_all()

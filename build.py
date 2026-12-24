#!/usr/bin/env python3
"""Bundle src/ into a single standalone rustfall.html."""
import pathlib

ROOT = pathlib.Path(__file__).parent
ORDER = ['defs', 'defs_crafting', 'defs_gear', 'defs_weather', 'defs_dog', 'defs_char', 'defs_life', 'defs_world', 'common', 'skills', 'skills_life', 'skills_char', 'sim', 'sim_skills', 'sim_crafting', 'sim_gather', 'sim_gear', 'sim_life', 'sim_mastery', 'sim_weather', 'sim_dog', 'sim_char', 'sim_world', 'client', 'client_skills', 'client_crafting', 'client_gear', 'client_life', 'client_mastery', 'client_weather', 'client_dog', 'client_char', 'client_world', 'render', 'render3d', 'fx_skills', 'fx_crafting', 'fx_gather', 'fx_life', 'fx_weather', 'fx_dog', 'fx_char', 'fx_look', 'fx_world', 'ui', 'ui_skills', 'ui_crafting', 'ui_gather', 'ui_gear', 'ui_life', 'ui_mastery', 'ui_weather', 'ui_dog', 'ui_char', 'ui_world', 'touch', 'sfx', 'main']

js = '\n'.join((ROOT / 'src' / f'{n}.js').read_text() for n in ORDER)
assert '</script' not in js.lower(), 'JS must not contain a closing script tag'
page = (ROOT / 'src' / 'page.html').read_text()
out = page.replace('/*__GAME_JS__*/', js)
(ROOT / 'rustfall.html').write_text(out)
(ROOT / 'index.html').write_text(out)  # GitHub Pages serves index.html at the site root
print(f'wrote rustfall.html + index.html ({len(out) // 1024} KB)')

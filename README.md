# Plant objects

Interactive 3D scene of objects that connect houseplants: a slide, a bridge and two horns.

**Open it:** https://lukori.github.io/plant-objects/

Drag to turn, scroll or pinch to zoom. The buttons let the plant speak, grow roots through the bridge, and send a ladybug down the slide. The setting switches between garden, sky and white studio.

## Files

- `index.html`, `viewer.js`, `shaders.js`: the page, the 3D viewer and its drawing code (plain WebGL 2, no libraries)
- `marva.js`: the live ambient score, from [marva](https://github.com/lukori/marva)
- `scene.json`, `shapes.png`: the shapes, with light calculated in Blender. `shapes.png` holds data, not a picture
- `cover.jpg`: the picture shown when the link is shared
- `light_*.png`, `wood.jpg`, `env_*.png`, `back_*.jpg`: light, table, reflections and backgrounds

To run it on your own computer, start a local server in this folder, for example `python3 -m http.server`, and open the address it prints.

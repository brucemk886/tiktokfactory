# Characters of a video template (2026-12-26)

## Goal

The owner sees, switches, renames and recolours the characters of a template without touching code.

## Decisions

- 管理角色 on a card of `/psychology-studio-templates` opens `?roles=<template id>`: sets in use, then switched-off sets. At most three and at least one are in use. Switching on a fourth asks which one it replaces.
- Defaults stay in `template.json` (`casts` in use, `parked` switched off). The owner's changes are in `psychology_studio_looks` (migration `0118_studio_looks.sql`) and win over the defaults. `factory-cloud/src/studio-looks.js` reads and checks them; both routes are in the unified API as `studio.looks.sheets` and `studio.looks.update`.
- New colours and hair travel with a film order as `script.dress` (`{person: {field: value}}`). They win over the set and over the storyboard's own characters. Films that are already made or ordered do not change.
- The version before the last change is kept, and 换回上一版 swaps the two.
- The preview is drawn in the browser. `studio-engine/wardrobe.py` renders each person once per shape, and once per colour as the share of that colour in every pixel. So any colour can be mixed without the engine.
- Neon lines (template 8) has no separate colours, so its sets can only be switched and renamed.

## After changing or adding characters

Run `python3 wardrobe.py <template id>` in `studio-engine` and commit `wardrobe.json` and `public/studio-looks/`. A new template with colours to change also needs an entry in `TEMPLATES` and `SCENES` there. A test fails when a set has no pictures.

## Not done

- New characters drawn by AI. They wait until the owner has approved the first sample.
- The small scene pictures show a set as made; a changed set shows its people instead.

## Going live

Migration, then the cloud, then `git pull` and restart of the factory program on the PC. In between, an older PC program draws the original colours.

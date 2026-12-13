# Faceplate Studio 3D

Application web locale de conception de faceplates modulaires inspirée de **Switchology.io**, orientée **impression 3D** (STL, 3MF multi-couleurs AMS/MMU, SVG 1:1 et DXF) avec gestion dédiée des **poches d'aimants au dos**.

## Fonctionnalités

- **Configurateur de boîtier & grille Switchology** : préréglage **Switchology Base 3×5 (178 × 107 mm)**, 3×6, 2×4 et mode DIY libre, avec tolérance d'impression 3D paramétrable.
- **Catalogue de modules** : Large Toggle, Dual Toggle, Guarded Toggle, boutons poussoirs Ø 12 / Ø 16, touches mécaniques MX, double/quadruple touches, encodeurs rotatifs, sélecteurs, mini-joystick, slider et découpes personnalisées.
- **Éditeur graphique 2D en millimètres** : textes vectorisés (3 polices cockpit TTF embarquées), cadres aéronautiques avec titre intégré, lignes, flèches, graduations radiales et icônes cockpit.
- **Emplacements d'aimants au dos** : configuré par défaut pour aimants **Ø 3 × 1 mm** (paramétrable), placement sur la **grille Switchology** (avec ajustement manuel), vue rayons X et alertes automatiques de collision / paroi fine.
- **Moteur 3D CSG étanche (`manifold-3d`) & aperçu `Three.js`** : modes **Incrustation multi-couleurs (Inlay)**, **Gravure en creux (Deboss)** et **Relief (Emboss)**, plus option d'orientation face vers le bas pour plateau texturé.
- **Exports complets** :
  - `.3mf` multi-corps / multi-couleurs (Bambu Studio, OrcaSlicer, PrusaSlicer)
  - `.stl` binaire unique ou ZIP multi-STL par couleur
  - `.svg` (1:1 en mm) et `.dxf` (calques CAO `OUTLINE`, `CUTOUTS`, `GRAPHICS`, `MAGNETS_BACK`)

## Lancement en local

```powershell
npm.cmd install
npm.cmd run dev
```

Puis ouvrez l'URL affichée dans votre navigateur (par défaut `http://localhost:5173`).

## Licence & Mentions

Copyright © 2026 sebdev.

Ce logiciel est distribué librement sous licence **GNU General Public License v3.0 (GPL-3.0)** — voir le fichier [LICENSE](./LICENSE) pour le texte complet, ainsi que [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md) pour les licences des bibliothèques et polices embarquées.

> **Note :** Faceplate Studio 3D est un projet communautaire indépendant et n'est ni affilié à, ni sponsorisé par Switchology.io.


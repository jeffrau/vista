# Vista

**A crystal-structure viewer for the web.** Open a CIF, MCIF or VESTA file and Vista shows the structure, its magnetic
moments, its symmetry and its Brillouin zone, with the group theory that goes with them.

**[Open Vista](https://jeffrau.ca/vista/)** · [How to use it](https://jeffrau.ca/vista/help/) ·
[The 230 space groups](https://jeffrau.ca/vista/230/)

<p align="center">
  <img src="docs/screenshot.webp" width="900" alt="Vista showing CoTa₃S₆: its cobalt moments in their tetrahedral triple-q order, with the CoS₆ polyhedra; its crystal, magnetic and spin groups in the bar, and its cell and groups in the sidebar.">
</p>

Vista runs entirely in the browser. There is nothing to install and no server: a file you open is read on your own
machine and never uploaded. It can be installed as an app, and it works offline once it has been opened.

## Features

### Structure

- Atoms, bonds, coordination polyhedra and magnetic moments, with covalent molecules kept whole and hydrogen bonds and
  short contacts drawn dashed.
- Displacement ellipsoids from the file's anisotropic displacement parameters, and partly occupied sites as pie charts.
- Cards for an atom, a bond or a polyhedron:
  - an atom's Wyckoff position and site symmetry;
  - distances and angles, with the file's standard uncertainties carried through;
  - a polyhedron's volume and distortion, and the bond-valence sum of its centre.
- Any range of cells along each axis, fractions included.

### Slabs

- Draw only the part of the crystal between two lattice planes (*hkl*): a single layer, or a surface.
- Type the plane, or pick its normal from the crystal's symmetry directions.
- Set the faces on a strip that marks every plane of atoms along the normal, so a face never cuts through a layer; or
  type their heights.
- Make the slab as wide as you like across, and show or hide its faces and its normal.

### Symmetry

- The space group, found from the structure and given in its standard setting nearest the file's own cell.
- An MCIF's magnetic space group.
- A magnetic structure's spin space group: its operations, its spin-only group, its international symbol and that of
  its spin point group.
- Every operation in Seitz notation, each one animated on the crystal.
- Symmetry elements drawn with the graphical symbols of *International Tables for Crystallography*, Vol. A.
- Site symmetries and Wyckoff orbits, and the symmetry of a chosen bond.
- Point groups in Hermann–Mauguin or Schoenflies notation.

### Representations

- Character tables of the crystal's point group and of each site's group, single- and double-valued, with product,
  correlation and compatibility tables.
- The permutation and magnetic representations (Γ_perm, Γ_mag) of each Wyckoff orbit, each part pictured on the atoms.
- The multipoles a site's symmetry allows, and how a free ion's levels split at the site.
- Pseudo-spin doublets (Kramers and non-Kramers) and the couplings allowed between them.

### Interactions

What the crystal's symmetry allows between spins:

- a site's single-ion anisotropy in Stevens operators (*k* = 2, 4, 6) and its *g*-tensor;
- a bond's exchange matrix, its Dzyaloshinskii–Moriya vector and its symmetric anisotropic part;
- every shell of bonds, each drawn on request, in the crystal's axes or each site's local ones.

### Brillouin Zone and Diffraction

- The Brillouin zone with its high-symmetry points and lines in Cracknell–Davies–Miller–Love notation, their stars and
  little co-groups, and an MCIF's propagation vectors.
- Bragg peaks for X-rays and neutrons, magnetic scattering included, with a zero-layer section.

### Display and Export

- Element colours as in Jmol, VESTA or XCrySDen, or of your own; fixed, ionic, covalent or atomic radii; a VESTA
  file's own look.
- Lighting, shadows, ambient occlusion, depth fog, and metallic, coated or glass finishes.
- Images saved as PNG at up to four times the screen's resolution, exactly as the screen shows them.
- Vector images saved as SVG: sharp at any size, every atom, bond and face a shape a drawing program can edit, with
  the pieces cut where they pass through each other so that they overlap correctly.
- Films of an operation or of a full turn, as GIF, MP4 (up to 2160p at 60 frames a second) or WebP.
- Display choices saved as your own defaults.

### Also

- 33 examples, from silicon and graphite to B-DNA, and magnetic structures from MnF₂ to Er₂Ti₂O₇.
- [The 230 space groups](https://jeffrau.ca/vista/230/): a crystal for each, inspired by Frank Hoffmann's
  [Space Group List Project](https://crystalsymmetry.wordpress.com/230-2/), and also available as
  [a poster](https://jeffrau.ca/space-groups/).
- A layout for phones, and an edition for virtual- and augmented-reality headsets (WebXR).
- Recently opened files kept in the browser, and an address for every page, so a link or a reload returns to the same
  view.

## File Formats

| Format | Extension | Notes |
|---|---|---|
| Crystallographic Information File | `.cif` | Structures, with occupancies and displacement parameters where given |
| Magnetic CIF | `.mcif` | Magnetic structures: moments, magnetic space group, propagation vectors |
| VESTA | `.vesta` | The structure, and optionally the file's own look (colours, bonds, polyhedra, boundary) |

Files as found in the wild are read with their common faults mended: typographic minus signs, repeated or shared sites,
unclosed text fields and the like.

## Running Vista Locally

Vista is a static page: its sources run as they are, with no build step and nothing to install. Serve the folder with
any static web server and open it, for example:

```bash
python3 -m http.server 8765
```

then open http://127.0.0.1:8765/. (Opening `index.html` straight from disk does not work: browsers load modules only
over HTTP.)

Node is needed only for the tests and for bundling:

```bash
npm install        # the symmetry library the Node tests use
npm test           # unit tests, and the page itself in headless Chromium
```

The page's tests also need Chromium. `node tools/build.mjs` bundles the page with esbuild, as the published site is.

### Source Layout

| Path | Contents |
|---|---|
| `src/io/` | Reading CIF, MCIF and VESTA files |
| `src/symmetry/` | Space, magnetic and spin space groups; settings, operations and symmetry elements |
| `src/groups/` | Point groups, character tables and representations |
| `src/analysis/` | Bonding, coordination, bond valence, uncertainties, interactions, scattering, slabs |
| `src/kspace/` | The Brillouin zone and Bragg peaks |
| `src/viewer/` | The 3D viewer and its sidebar |
| `src/ui/` | Interface components |
| `examples/`, `230/` | Example structures, and the 230 space groups |
| `help/`, `xr/` | The help page, and the headset edition |
| `tests/`, `tools/` | Tests, and the scripts for serving and bundling |

## Credits

### Software

- **[moyo](https://github.com/spglib/moyo)** (Kohei Shinohara; MIT or Apache-2.0), for finding the symmetry, as
  `@spglib/moyo-wasm`.
- **[three.js](https://threejs.org/)** (MIT), **[KaTeX](https://katex.org/)** (MIT),
  **[gifenc](https://github.com/mattdesl/gifenc)** (MIT) and **[mp4-muxer](https://github.com/Vanilagy/mp4-muxer)** (MIT);
  the **STIX Two** fonts (SIL Open Font License).
- **Spin space groups:** the operations by the method of spinspg (K. Shinohara, A. Togo, H. Watanabe, T. Nomoto,
  I. Tanaka and R. Arita, [*Acta Cryst.* A **80**, 94 (2024)](https://doi.org/10.1107/S2053273323009257); BSD 3-Clause), rewritten in `src/symmetry/spin.js`. The
  international symbols as [FINDSPINGROUP](https://github.com/LiuQH-lab/FindSpinGroup) writes them (Apache-2.0,
  Copyright 2026 Yutong Yu; its rules in `src/symmetry/spin-symbol.js`, its tables in
  `src/symmetry/spin-symbol-tables.js`, its licence beside them): Y. Yu, X. Chen, Y. Zhu, Y. Li, R. Xiong, J. Li,
  Y. Liu and Q. Liu, [arXiv:2604.21397](https://doi.org/10.48550/arXiv.2604.21397) (2026), after X. Chen et al., [*Phys. Rev. X* **14**, 031038 (2024)](https://doi.org/10.1103/PhysRevX.14.031038).

### Tables and Data

- **Labels of *k*-points:** A. P. Cracknell, B. L. Davies, S. C. Miller and W. F. Love, *Kronecker Product Tables*,
  Vol. 1 (IFI/Plenum, 1979), as tabulated in ISO-IR (H. T. Stokes, B. J. Campbell and R. Cordes,
  [*Acta Cryst.* A **69**, 388 (2013)](https://doi.org/10.1107/S0108767313007538)); checked against the Bilbao Crystallographic Server's Brillouin-zone database (M. I. Aroyo et al.,
  [*Acta Cryst.* A **70**, 126 (2014)](https://doi.org/10.1107/S205327331303091X)) and [Crystalline.jl](https://github.com/thchr/Crystalline.jl).
- **Character tables** (`src/groups/tables.js`): the single-valued irreducible representations of the Bilbao
  Crystallographic Server, in its 37 point-group settings, as Crystalline.jl (MIT; its notice in
  `src/groups/LICENSE-crystalline.txt`) tabulates them.
- **Double point groups** (`src/groups/koster.js`): G. F. Koster, J. O. Dimmock, R. G. Wheeler and H. Statz,
  *Properties of the Thirty-Two Point Groups* (MIT Press, 1963); checked against the Bilbao Crystallographic Server
  (L. Elcoro et al., [*J. Appl. Cryst.* **50**, 1457 (2017)](https://doi.org/10.1107/S1600576717011712)) as IrRep's tables give them (M. Iraola et al., [*Comput.
  Phys. Commun.* **272**, 108226 (2022)](https://doi.org/10.1016/j.cpc.2021.108226)).
- **Graphical symbols** for symmetry elements: *International Tables for Crystallography*, Vol. A,
  [ch. 2.1](https://doi.org/10.1107/97809553602060000926) (2016).
- **Magnetic space groups' names** (`src/symmetry/magnetic-names.js`): the 1,651 BNS symbols, as IrRep's tables list
  them (M. Iraola et al., cited above).
- **Element colours and atomic radii,** the numbers alone (`src/viewer/colours.js`): Jmol's colours from
  [pymatgen](https://github.com/materialsproject/pymatgen)'s `ElementColorSchemes.yaml` (MIT); VESTA's colours and
  atomic radii from VESTA 3.5 (K. Momma and F. Izumi,
  [*J. Appl. Cryst.* **44**, 1272 (2011)](https://doi.org/10.1107/S0021889811038970)); XCrySDen's colours, and the
  covalent radii it sizes atoms by, from XCrySDen 1.6.2 (A. Kokalj,
  [*J. Mol. Graph. Model.* **17**, 176 (1999)](https://doi.org/10.1016/S1093-3263%2899%2900028-5); GPL).
- **Radii:** ionic, R. D. Shannon, [*Acta Cryst.* A **32**, 751 (1976)](https://doi.org/10.1107/S0567739476001551)
  (six-fold coordination), with L. Pauling's for P³⁻ and As³⁻ (*The Nature of the Chemical Bond*, 1960)
  (`src/analysis/coordination.js`); covalent, B. Cordero et al.,
  [*Dalton Trans.* 2832 (2008)](https://doi.org/10.1039/B801115J); van der Waals, A. Bondi,
  [*J. Phys. Chem.* **68**, 441 (1964)](https://doi.org/10.1021/j100785a001), with M. Mantina et al.,
  [*J. Phys. Chem. A* **113**, 5806 (2009)](https://doi.org/10.1021/jp8111556) for the main-group elements Bondi left
  out; the last two as [ASE](https://gitlab.com/ase/ase) tabulates them (`src/analysis/bonding.js`).
- **Bond-valence parameters:** I. D. Brown's accumulated table (`bvparm2013.cif`, from the copy at
  [langner/bvparm](https://github.com/langner/bvparm)), used and distributed under its notice (non-profit use, no fee,
  the notice kept), in `src/analysis/bvparm.js`.
- **Scattering tables,** from [periodictable](https://github.com/python-periodictable/periodictable) (public domain):
  X-ray form factors (D. Waasmaier and A. Kirfel, [*Acta Cryst.* A **51**, 416 (1995)](https://doi.org/10.1107/S0108767394013292), via ESRF's DABAX); neutron
  scattering lengths (V. F. Sears, [*Neutron News* **3**, 26 (1992)](https://doi.org/10.1080/10448639208218770)); magnetic form factors ⟨*j*₀⟩ (P. J. Brown,
  *International Tables for Crystallography*, Vol. C, [ch. 4.4](https://doi.org/10.1107/97809553602060000594), §4.4.5).

### Structures

- Nonmagnetic examples from the [Crystallography Open Database](https://www.crystallography.net/) (public domain), and
  B-DNA from the [Protein Data Bank](https://www.rcsb.org/structure/1BNA)'s 1BNA (public domain), with hydrogens added.
- The 230 space groups from the Crystallography Open Database and the
  [AFLOW Library of Crystallographic Prototypes](https://aflow.org/prototype-encyclopedia/); each entry names its source
  and reference.
- Five of the magnetic examples (MnF₂, MnTe, Mn₃Ge, Cr₂O₃ and MnO) are models built from entries of the Bilbao
  Crystallographic Server's [MAGNDATA](https://www.cryst.ehu.es/magndata/) database, which each file cites
  (S. V. Gallego et al., [*J. Appl. Cryst.* **49**, 1750 (2016)](https://doi.org/10.1107/S1600576716012863) and
  [**49**, 1941 (2016)](https://doi.org/10.1107/S1600576716015491)); the others are built from their papers'
  published values. No MAGNDATA files are included.

## Licence

Vista is released under the [MIT License](LICENSE). Some files are derived from the work of others and carry their
terms with them:

| File | Derived from | Terms |
|---|---|---|
| `src/analysis/bvparm.js` | I. D. Brown's bond-valence table | Free for non-profit use, no fee charged, the notice kept (reproduced in the file) |
| `src/symmetry/spin-symbol.js`, `src/symmetry/spin-symbol-tables.js` | FINDSPINGROUP | Apache License 2.0 ([`src/symmetry/LICENSE-findspingroup.txt`](src/symmetry/LICENSE-findspingroup.txt)) |
| `src/symmetry/spin.js` | spinspg | BSD 3-Clause ([`src/symmetry/LICENSE-spinspg.txt`](src/symmetry/LICENSE-spinspg.txt)) |
| `src/groups/tables.js` | Crystalline.jl's tables | MIT ([`src/groups/LICENSE-crystalline.txt`](src/groups/LICENSE-crystalline.txt)) |

The structure files in `examples/` and `230/` come from the databases named under [Structures](#structures).

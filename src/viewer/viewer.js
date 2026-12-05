// The 3D view of a structure: atoms, magnetic moments, cell edges, bonds and coordination polyhedra, drawn with
// three.js, beside a sidebar of controls: the cells shown, sizes, the coordination rule, views, selection and
// measurement, export. Find-gamma's viewer (reference/find-gamma/static/viewer.js), made a viewer of its own:
// createViewer(container, data) builds it in the container from src/viewer/data.js's data, and dispose() takes it
// away again (for the next file). Γ's Symmetry page is not here; the space group's comes with the symmetry (M2).

import { math, spaceGroupTex } from '../ui/format.js';
import { elementsInBlock, symmetryElements } from '../symmetry/geometry.js';
import { symmetricEigen } from '../math/linalg.js';
import * as la_ from '../math/linalg.js';  // (the bond symmetry's settings)
import { LIGANDS, REACH, bondParameters, bondValenceSum, polyhedronMeasures } from '../analysis/polyhedra.js';
import { shapeMeasures } from '../analysis/shapes.js';
import { uncertaintyOf, written } from '../analysis/uncertainty.js';
import { bonding as findBonding, NON_METALS, COVALENT_RADII } from '../analysis/bonding.js';
import { IONIC, NEIGHBOURS, SHARE, centreLike as centreLike_, coordination, extraLigands } from '../analysis/coordination.js';
import { ELECTRONEGATIVITY } from '../io/elements.js';
import { canCarry } from '../analysis/ions.js';
import { atomPlanes, gaps as planeGaps, millerIndices, planeNormalTo, slabFrame } from '../analysis/slab.js';
import { mullikenTex } from '../groups/pointgroup.js';
import { loadThree } from './libraries.js';
import { MATRIX, axesTable, createInteractionsPage, linearTex, lettersMatrixTex } from './interactions.js';
import { PAIRS as QUADRUPOLE_PAIRS, allowedForms, coordinateForm } from '../symmetry/neumann.js';
import { pointGroup as identifyGroup } from '../symmetry/pointgroups.js';
import { triads } from './triad.js';
import { MULTIPOLES as MULTIPOLE_NAMES } from '../groups/site.js';
import { functionLines, functionTips } from '../ui/multipoles.js';
import { characterTableEvents, characterTableHtml, correlationGroups, correlationHtml } from '../ui/charactertables.js';
import { restriction, tableFor } from '../groups/charactertables.js';
import { keepNotation, pointGroupHtml, setNotation, siteNameCell } from '../ui/symmetry.js';
import { fraction, triplet } from '../symmetry/elements.js';  // (fraction: a Seitz translation's, the bond symmetry's too)
import { spinPartNames } from '../symmetry/spin-symbol.js';  // (a site's or a bond's own operations' U, in the spin group)
import { filmPopover, savePopover, turnPopover } from '../ui/save.js';
import { pdfOf } from './pdf.js';
import { tiffOf } from './tiff.js';
import { FORMATS, filmSize, rateOf, steppedClock, writer as filmWriter } from './film.js';
import { orthographic, perspective as perspectiveView, vectorImage } from './vector.js';
import { drawingImage } from './drawing.js';  // (perspective: the camera's name here)
import { remembered, remember } from '../ui/remember.js';
import { colourPicker, isColour } from '../ui/colour.js';
import { bottomSheet } from '../ui/sheet.js';
import { sideHandle, splitPage } from '../ui/panes.js';
import { numberBox, readNumber, showNumber } from '../ui/arithmetic.js';
import { ATOMIC, COVALENT, SCHEMES } from './colours.js';
import { BUDGET, gpuName, keepVerdict, knownVerdict, verdict } from './gpu.js';

const COLORS = {  // Jmol element colours
  H: 0xffffff, D: 0xffffc0, He: 0xd9ffff, Li: 0xcc80ff, Be: 0xc2ff00, B: 0xffb5b5, C: 0x909090, N: 0x3050f8,
  O: 0xff0d0d, F: 0x90e050, Ne: 0xb3e3f5, Na: 0xab5cf2, Mg: 0x8aff00, Al: 0xbfa6a6, Si: 0xf0c8a0, P: 0xff8000,
  S: 0xffff30, Cl: 0x1ff01f, Ar: 0x80d1e3, K: 0x8f40d4, Ca: 0x3dff00, Sc: 0xe6e6e6, Ti: 0xbfc2c7, V: 0xa6a6ab,
  Cr: 0x8a99c7, Mn: 0x9c7ac7, Fe: 0xe06633, Co: 0xf090a0, Ni: 0x50d050, Cu: 0xc88033, Zn: 0x7d80b0, Ga: 0xc28f8f,
  Ge: 0x668f8f, As: 0xbd80e3, Se: 0xffa100, Br: 0xa62929, Kr: 0x5cb8d1, Rb: 0x702eb0, Sr: 0x00ff00, Y: 0x94ffff,
  Zr: 0x94e0e0, Nb: 0x73c2c9, Mo: 0x54b5b5, Tc: 0x3b9e9e, Ru: 0x248f8f, Rh: 0x0a7d8c, Pd: 0x006985, Ag: 0xc0c0c0,
  Cd: 0xffd98f, In: 0xa67573, Sn: 0x668080, Sb: 0x9e63b5, Te: 0xd47a00, I: 0x940094, Xe: 0x429eb0, Cs: 0x57178f,
  Ba: 0x00c900, La: 0x70d4ff, Ce: 0xffffc7, Pr: 0xd9ffc7, Nd: 0xc7ffc7, Pm: 0xa3ffc7, Sm: 0x8fffc7, Eu: 0x61ffc7,
  Gd: 0x45ffc7, Tb: 0x30ffc7, Dy: 0x1fffc7, Ho: 0x00ff9c, Er: 0x00e675, Tm: 0x00d452, Yb: 0x00bf38, Lu: 0x00ab24,
  Hf: 0x4dc2ff, Ta: 0x4da6ff, W: 0x2194d6, Re: 0x267dab, Os: 0x266696, Ir: 0x175487, Pt: 0xd0d0e0, Au: 0xffd123,
  Hg: 0xb8b8d0, Tl: 0xa6544d, Pb: 0x575961, Bi: 0x9e4fb5, Po: 0xab5c00, At: 0x754f45, Rn: 0x428296, Fr: 0x420066,
  Ra: 0x007d00, Ac: 0x70abfa, Th: 0x00baff, Pa: 0x00a1ff, U: 0x008fff, Np: 0x0080ff, Pu: 0x006bff, Am: 0x545cf2,
  Cm: 0x785ce3, Bk: 0x8a4fe3, Cf: 0xa136d4, Es: 0xb31fd4, Fm: 0xb31fba,
};
const RADIUS = { magnetic: 0.42, other: 0.26, hydrogen: 0.16 };  // Å
const VESTA_BALLS = 0.4;  // VESTA's atoms and bonds drawn at 40 % of their radii, in all its models but the space-filling one
// The Lighting group's presets (A31): where the one light comes from, in the view's frame (x to the right, y up, z
// toward the eye). Studio, vista's: over the viewer's shoulder; Front, head-on (VESTA's); Side, from the upper left.
// (Flat, all the light from all round, is Ambient at 1.)
const normalised = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const LIGHTS = { studio: normalised([0, 0.6, 1]), front: [0, 0, 1], side: normalised([-0.7, 0.5, 0.5]) };
// Soft shadows (A31's rest, the user's: "soft shadows like a lamp of a given size (PCSS), with a Light Size slider"):
// three.js's shadow test (its shadowmap_pars_fragment, r170) given percentage-closer soft shadows (R. Fernando's PCSS)
// for the one light, as from a lamp of an angular size: the blockers found about the point shaded, within the widest
// shadow the lamp could cast there; their mean depth; the shadow there as wide as the depth between them and the point
// times the lamp's size, sampled over a disk (a golden-angle spiral, turned pixel by pixel by interleaved gradient
// noise: no banding, an even grain), each tap a bilinear test of four texels; the taps doubled where the disk is wide
// (past 12 texels), or the small atoms' wide shadows came out speckled (6°: lit pixels whose search had missed them).
// The lamp's size comes in the light's shadowRadius, which the PCF-soft map it draws leaves unused: k, the penumbra's
// width in the map for each unit of depth (castShadows); 0, today's sharp shadows, as three.js draws them.
const SOFT_SHADOWS = `
  #define VISTA_SAMPLES 16
  float vistaCompare( sampler2D shadowMap, vec2 shadowMapSize, vec2 uv, float z ) {
    vec2 texel = 1.0 / shadowMapSize, at = uv * shadowMapSize - 0.5, f = fract( at ), base = ( floor( at ) + 0.5 ) * texel;
    return mix( mix( texture2DCompare( shadowMap, base, z ), texture2DCompare( shadowMap, base + vec2( texel.x, 0.0 ), z ), f.x ),
      mix( texture2DCompare( shadowMap, base + vec2( 0.0, texel.y ), z ), texture2DCompare( shadowMap, base + texel, z ), f.x ), f.y );
  }
  float vistaSoftShadow( sampler2D shadowMap, vec2 shadowMapSize, float k, vec2 uv, float z ) {
    float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    float search = min( k * z, 0.08 ), blockers = 0.0, sum = 0.0;
    float looks = search * shadowMapSize.x > 12.0 ? 2.0 * float( VISTA_SAMPLES ) : float( VISTA_SAMPLES );
    for ( int i = 0; i < 2 * VISTA_SAMPLES; i ++ ) {
      if ( float( i ) >= looks ) break;
      float r = sqrt( ( float( i ) + 0.5 ) / looks ), a = float( i ) * 2.39996323 + turn;
      float depth = unpackRGBAToDepth( texture2D( shadowMap, uv + search * r * vec2( cos( a ), sin( a ) ) ) );
      if ( depth < z ) { sum += depth; blockers += 1.0; }
    }
    if ( blockers == 0.0 ) return 1.0;
    float penumbra = clamp( k * ( z - sum / blockers ), 1.5 / shadowMapSize.x, 0.08 );
    float lit = 0.0, taps = penumbra * shadowMapSize.x > 12.0 ? 2.0 * float( VISTA_SAMPLES ) : float( VISTA_SAMPLES );
    for ( int i = 0; i < 2 * VISTA_SAMPLES; i ++ ) {
      if ( float( i ) >= taps ) break;
      float r = sqrt( ( float( i ) + 0.5 ) / taps ), a = float( i ) * 2.39996323 + turn + 1.0;
      lit += vistaCompare( shadowMap, shadowMapSize, uv + penumbra * r * vec2( cos( a ), sin( a ) ), z );
    }
    return lit / taps;
  }
`;
function softenShadows(chunks) {  // (once; where three.js's chunk is not as r170's, left as it is)
  const text = chunks.shadowmap_pars_fragment;
  if (text.includes('vistaSoftShadow')) return;
  const start = text.indexOf('float getShadow('), opened = text.indexOf('if ( frustumTest ) {', start);
  const ending = text.indexOf('return mix( 1.0, shadow, shadowIntensity );', opened), closed = text.lastIndexOf('#endif', ending);
  if (start < 0 || opened < 0 || ending < 0 || closed < opened) return;
  const after = opened + 'if ( frustumTest ) {'.length, endif = closed + '#endif'.length;
  chunks.shadowmap_pars_fragment = text.slice(0, start) + SOFT_SHADOWS + text.slice(start, after)
    + '\n\t\tif ( shadowRadius > 0.0 ) { shadow = vistaSoftShadow( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xy, shadowCoord.z ); } else {'
    + text.slice(after, endif) + '\n\t\t}' + text.slice(endif);
}
// VESTA's own look, as it starts every file (the style.ini of VESTA 3.5), in the shape src/io/vesta.js reads a file's
// in: its atoms' and bonds' finish, its light, its depth-cueing, its polyhedra's opacity and edges, its cells' lines,
// its labels, its bonds' radius; and its arrows as it makes them reading a magnetic CIF (MnF₂'s and Fe₃O₄'s, saved by
// VESTA itself, 26 October): 0.5 Å, red, through their atoms, the scale such that the largest moment is 1.5 (drawn 3 Å
// long: MnF₂'s 4.6 μB at 0.326087; Fe₃O₄'s 4.09 μB at 0.366742, and at 0.380704 with its first moment made the smaller).
const VESTA_LOOK = {
  finish: { specular: 204 / 255, shininess: 25.6 / 128 }, bondFinish: { specular: 1, shininess: 1 },
  light: { ambient: 26 / 255, diffuse: 179 / 255, toward: [0, 0, 1] }, depth: { on: true, start: -0.5, end: 3.5 },
  arrows: { radius: 0.5, colour: '#ff0000', largest: 1.5, through: true },
  opacity: 204 / 255, edges: { on: true, width: 1, colour: '#b4b4b4' }, cell: { show: 1, width: 1, colour: '#000000' },
  label: { site: true, size: 12 }, bondRadius: 0.25, background: '#ffffff',
};
// A VESTA vector's radius r as vista's Tail Width, Head Size and Head Length (vista's shaft 0.06 Å in radius, its head
// 0.2 Å, 0.45 Å long): VESTA's shaft 0.4 r in radius (as its bonds are), its head 0.77 r and as long as r (MnF₂'s
// arrows measured in VESTA's own pictures, 26 October: at 0.3, 0.5 and 1.0 Å, heads 0.223, 0.379 and 0.777 Å in
// radius, 0.495 and 0.99 Å long; shafts 0.114 and 0.19 Å): a shorter head than vista's, the same at any size.
const VESTA_HEAD = 0.77, shaftOf = radius => (VESTA_BALLS * radius) / 0.06, headOf = radius => (VESTA_HEAD * radius) / 0.2;
const VESTA_HEAD_LENGTH = 0.2 / (0.45 * VESTA_HEAD);
// VESTA's numbers (a file's look, or VESTA_LOOK) as vista's settings, those it has.
function fromVesta(look) {
  const set = {};
  // (its atoms' and bonds' finish, its arrows' its atoms' (VESTA's own: the atoms' highlight taken away, the arrows'
  // went too); its first light's share from all round, its ambient's of its ambient and diffuse)
  if (look.finish) {
    Object.assign(set, { specular: look.finish.specular, shininess: look.finish.shininess, arrowSpecular: look.finish.specular, arrowShininess: look.finish.shininess });
  }
  if (look.bondFinish) Object.assign(set, { bondSpecular: look.bondFinish.specular, bondShininess: look.bondFinish.shininess });
  if (look.light) set.ambient = look.light.ambient / (look.light.ambient + look.light.diffuse);
  // (its light's strength, against VESTA's own, 0.1 from all round and 0.7 from it: Brightness, within its range; its
  // colours, the light's and the light from all round's)
  if (look.light) set.brightness = Math.round(100 * Math.min(1.5, Math.max(0.5, (look.light.ambient + look.light.diffuse) / 0.8))) / 100;
  if (look.light?.diffuseColour) Object.assign(set, { lightColour: look.light.diffuseColour, ambientColour: look.light.ambientColour });
  // (its first light's direction, in the view's frame: head-on unless the file turns it)
  if (look.light?.toward) Object.assign(set, { lightDirection: normalised(look.light.toward), lightFrame: 'view' });
  // (its depth-cueing, a fog from its starting depth to its ending one, the scene's middle at 0 and its back at 0.9:
  // Depth Fog as much at the back, vista's 1× three-fifths of the way to white there; VESTA's own, 35 %: 0.58×)
  if (look.depth) {
    const back = look.depth.end > look.depth.start ? Math.min(1, Math.max(0, (0.9 - look.depth.start) / (look.depth.end - look.depth.start))) : 0;
    set.fog = look.depth.on ? Math.round(100 * back / 0.6) / 100 : 0;
  }
  // (its arrows: their colour, each 2 |m| times its scale long, through its atom (Penetrate Atoms) or from it)
  if (look.arrows) {
    Object.assign(set, { arrowColour: look.arrows.colour, arrowPerMoment: 2 * look.arrows.scale, arrowScale: 1, shaftScale: shaftOf(look.arrows.radius),
      headScale: headOf(look.arrows.radius), headLength: VESTA_HEAD_LENGTH, arrowPivot: look.arrows.through === false ? 'tail' : 'centre' });
  }
  // (its polyhedra's edges: shown, width, colour; its cells' lines: shown, width, colour, its dotted and dashed drawn
  // solid; its labels: the site's, vista's numbered name, or the element's, their size against vista's 14 px, black)
  if (look.edges) Object.assign(set, { edges: look.edges.on, edgeWidth: look.edges.width, edgeColour: look.edges.colour });
  if (look.cell) Object.assign(set, { cell: look.cell.show > 0, cellWidth: look.cell.width, cellColour: look.cell.colour });
  if (look.label) Object.assign(set, { numbers: look.label.site, labelSize: Math.min(3, Math.max(0.5, look.label.size / 14)), labelColour: '#000000' });
  if (look.background) set.background = look.background;  // (its background)
  return set;
}
// (Ionic radii, the sidebar's Ionic Radii: src/analysis/coordination.js's IONIC, Shannon's.)
function covalentRadius(name) {  // a species' covalent radius (XCrySDen's table), as ionicRadius; 1 Å if unknown
  const parts = [...name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)].map(([, element, amount]) => [COVALENT[element === 'D' ? 'H' : element] ?? 1, amount ? parseFloat(amount) : 1]);
  const total = parts.reduce((sum, [, x]) => sum + x, 0);
  return total ? parts.reduce((sum, [r, x]) => sum + r * x, 0) / total : 1;
}
function atomicRadius(name) {  // a species' atomic radius (VESTA's table, by which it sizes atoms), as ionicRadius
  const parts = [...name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)].map(([, element, amount]) => [ATOMIC[element] ?? 1, amount ? parseFloat(amount) : 1]);
  const total = parts.reduce((sum, [, x]) => sum + x, 0);
  return total ? parts.reduce((sum, [r, x]) => sum + r * x, 0) / total : 1;
}
function ionicRadius(name) {  // a species' ionic radius; a shared site's (Cr0.5Mn0.5) by its amounts; 1 Å if unknown
  const parts = [...name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)].map(([, element, amount]) => [IONIC[element === 'D' ? 'H' : element] ?? 1, amount ? parseFloat(amount) : 1]);
  const total = parts.reduce((sum, [, x]) => sum + x, 0);
  return total ? parts.reduce((sum, [r, x]) => sum + r * x, 0) / total : 1;
}
const VACANT = 0xe6e6e6;  // the empty part of a partly occupied site
// Coordination polyhedra and bonds: each centre's ligands by src/analysis/coordination.js's rule (by bond valence,
// SHARE of the centre's valence; else within NEIGHBOURS times the nearest one's distance; no farther than REACH, a
// large ion's anions farther in proportion), which the sidebar's Valence, Within and Cutoff change. (LIGANDS and
// REACH: src/analysis/polyhedra.js's, which a valence the file lacks is inferred by.)
const MOST_LIGANDS = 8;  // a species whose atoms have more within REACH is not a centre of polyhedra by default
// The polyhedra's edges: half the faces' opacity, and stronger again as the faces fade below the default (0.3), to
// 0.5 with no faces, a wireframe.
const edgeOpacity = faces => Math.max(faces / 2, 0.5 - faces * 7 / 6);
const EDGE = 1e-5;  // fractional coordinates this close to a cell face are drawn on both faces (VESTA's way: the user's,
// #1's As at (−0.0013, 0.0003, 0.0001) one atom, not four)
const FADE = 250;  // ms, for what the switches show or hide
// How long a move takes (a turn of the camera; an operation's R, t and U; not the fades): each has a time for one
// of typical size (a quarter turn of the camera, a half turn of R or U, a translation as long as the drawing's
// radius) and lasts that time × (size / typical)^PACE, within PACE_RANGE of it, over PACE_SPEED. PACE = 0: every
// move takes its time, whatever its size; 1: every move goes at one speed; in between, a little of each.
// PACE_SPEED: how fast, 1 for the times as written (2/3: each move half as long again).
const PACE = 1;
const PACE_RANGE = [0.4, 2.5];
const PACE_SPEED = 2 / 3;
const paced = (time, size) => time * Math.min(PACE_RANGE[1], Math.max(PACE_RANGE[0], Number.isFinite(size) ? size ** PACE : 1)) / PACE_SPEED;
// A displacement ellipsoid's size: the surface within which the atom is found with probability p, √λ c along each
// principal axis (λ the eigenvalues of U), c from χ² with three degrees of freedom: P(χ₃ ≤ c) = p (1.5382 at 50 %).
function erf(x) {  // Abramowitz and Stegun 7.1.26, to 1.5e-7
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return Math.sign(x) * y;
}
export function probabilityRadius(p) {
  const below = c => erf(c / Math.SQRT2) - Math.sqrt(2 / Math.PI) * c * Math.exp(-c * c / 2);
  let lo = 0, hi = 8;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (below(mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
const GHOST = 0.15;  // the opacity of a faded species (Magnetic Only)
const LABELS_MAX = 2000;  // atoms drawn beyond which none are labelled (the Labels box disabled: build); all of #89's 1136
                         // cost 1.5 ms a frame here (0.4 to 2.0)
const ACCENT = 0x1f62c9;  // the viewer's blue
const SPATIAL = 0xc62828;  // the viewer's red
// The moment classes' colours (Sublattices): the viewer's red and blue, then four of the Okabe–Ito palette.
const CLASS_COLOURS = [SPATIAL, ACCENT, 0x009e73, 0xe69f00, 0xcc79a7, 0x56b4e9];

const elementsOf = name => [...name.matchAll(/([A-Z][a-z]?)/g)].map(([, element]) => element);
// Colours of one's own as kept (A38: a site's, an atom's), each { colour, arrow }: what reads as a colour, the rest left.
const ownColours = kept => Object.fromEntries(Object.entries(kept && typeof kept === 'object' ? kept : {})
  .map(([key, look]) => [key, Object.fromEntries(['colour', 'arrow'].filter(part => isColour(look?.[part])).map(part => [part, look[part]]))])
  .filter(([, look]) => Object.keys(look).length));

// A moment's colour by the spin axes it lies along, as find-gamma's texture spheres (and its viewer, past six
// sublattices) colour them: a pair of colours for each axis, + and − (x̂ red and blue, ŷ orange and purple, ẑ magenta
// and green), mixed by the squares of its components, in linear light. Returns [r, g, b] in 0..1 (sRGB).
const PAIRS = [[[198, 40, 40], [31, 98, 201]], [[230, 159, 0], [123, 50, 148]], [[208, 28, 139], [0, 158, 115]]];
const toLinear = x => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const toSrgb = x => Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
export function pairColour(components) {
  const norm = components.reduce((total, x) => total + x * x, 0) || 1;
  return [0, 1, 2].map(k => toSrgb(components.reduce((total, x, i) => (x ? total + x * x / norm * toLinear(PAIRS[i][x >= 0 ? 0 : 1][k]) : total), 0)));
}

// Species colour as [r, g, b] in 0..1 (sRGB); a shared site (Cr0.5Mn0.5) mixes its elements' colours.
function speciesColor(name, table = COLORS) {  // (table: a scheme's, src/viewer/colours.js)
  const mix = [0, 0, 0];
  let total = 0;
  for (const [, element, amount] of name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)) {
    const hex = table[element === 'D' ? 'H' : element] ?? COLORS[element] ?? 0x9a9a9a;
    const weight = amount ? parseFloat(amount) : 1;
    mix[0] += weight * ((hex >> 16) & 255); mix[1] += weight * ((hex >> 8) & 255); mix[2] += weight * (hex & 255);
    total += weight;
  }
  return total ? mix.map(v => v / total / 255) : [0.6, 0.6, 0.6];
}

// A legend swatch's background: the sphere's colour; a shared site's elements as segments (own: a species' own colour).
function swatchBackground(name, table = COLORS, own = null) {
  if (own) return own;
  const found = [...name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)];
  if (found.length > 1) {
    const total = found.reduce((sum, [, , amount]) => sum + (amount ? parseFloat(amount) : 1), 0);
    let edge = 0;
    const stops = found.map(([, element, amount]) => {
      const start = edge;
      edge += (amount ? parseFloat(amount) : 1) / total;
      return `#${(table[element] ?? COLORS[element] ?? 0x9a9a9a).toString(16).padStart(6, '0')} ${(100 * start).toFixed(1)}% ${(100 * edge).toFixed(1)}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }
  const [r, g, b] = speciesColor(name, table).map(v => Math.round(v * 255));
  return `rgb(${r}, ${g}, ${b})`;
}

const ICON = body => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICONS = {
  reset: ICON('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'),
  save: ICON('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
  record: ICON('<circle cx="12" cy="12" r="6.5"/>'),  // (as the player's Record)
};
// The right-click menu's (A32), drawn as these are: the view centred, hidden, the others hidden, shown, a label, bonds
// added, an orbit, a mirror's symmetry, two spins coupled (the Interactions page), a matrix in blocks (a representation
// reduced: the Representations page), a pencil.
const MENU_ICONS = {
  centre: ICON('<circle cx="12" cy="12" r="7"/><line x1="12" y1="1" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="1" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="23" y2="12"/><circle cx="12" cy="12" r="1.5"/>'),
  hide: ICON('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21"/>'),
  others: ICON('<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="9.5" stroke-dasharray="2.5 3"/>'),
  show: ICON('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  label: ICON('<path d="M3 3h8.5L21 12.5 12.5 21 3 11.5z"/><circle cx="7.5" cy="7.5" r="1.3"/>'),
  bonds: ICON('<circle cx="5.5" cy="18.5" r="3"/><circle cx="14.5" cy="9.5" r="3"/><line x1="7.6" y1="16.4" x2="12.4" y2="11.6"/><line x1="19" y1="2" x2="19" y2="8"/><line x1="16" y1="5" x2="22" y2="5"/>'),
  unbonds: ICON('<circle cx="5.5" cy="18.5" r="3"/><circle cx="14.5" cy="9.5" r="3"/><line x1="7.6" y1="16.4" x2="12.4" y2="11.6"/><line x1="16" y1="5" x2="22" y2="5"/>'),
  orbit: ICON('<ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="2"/>'),
  symmetry: ICON('<line x1="12" y1="2" x2="12" y2="22" stroke-dasharray="2.5 2.5"/><path d="M9 7 3 12l6 5z"/><path d="M15 7l6 5-6 5z"/>'),
  interactions: ICON('<line x1="5" y1="20" x2="5" y2="5"/><polyline points="2 8 5 4 8 8"/><line x1="19" y1="4" x2="19" y2="19"/><polyline points="16 16 19 20 22 16"/><path d="M8 12.5c1.3-2.2 2.7-2.2 4 0s2.7 2.2 4 0"/>'),
  representations: ICON('<rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="6" y="6" width="7" height="7"/><rect x="15" y="15" width="3" height="3"/>'),
  style: ICON('<path d="M4 20h4L19.5 8.5a2.8 2.8 0 0 0-4-4L4 16z"/><line x1="13.5" y1="6.5" x2="17.5" y2="10.5"/>'),
  reset: ICONS.reset,
  save: ICONS.save,
};

// The viewer's markup, as find-gamma's report page had it (templates/report.html): the tools above the stage, the
// sidebar, the legend and the switches below.
function markup(container, data) {
  const panel = document.createElement('section');
  panel.className = 'panel viewer app';
  panel.setAttribute('aria-label', 'Three-dimensional view of the unit cell');
  panel.dataset.name = data.name?.replace(/\.[^.]+$/, '') || 'cell';
  const legend = data.species.map((name, n) => `<button type="button" class="legend-item" data-index="${n}" aria-pressed="true"`
    + ` title="Show, fade or hide this species (right-click, or hold: its colour and size, on the Display page)"><span class="swatch" style="background: ${swatchBackground(name)}"></span>`
    + `<span>${data.labels[n]}</span></button>`).join('')
    // The moments, where the file has them: shown, faded or hidden as a species is.
    + (data.sites.some(site => Math.hypot(site[4], site[5], site[6]) > 1e-6)
      ? '<button type="button" class="legend-item legend-moments" data-moments aria-pressed="true" title="Show, fade or hide the moments">'
        + '<svg class="swatch-arrow" viewBox="0 0 16 11" aria-hidden="true"><line x1="1" y1="5.5" x2="11" y2="5.5"/><polygon points="10,1.5 15.5,5.5 10,9.5"/></svg>'
        + '<span>Moments</span></button>' : '');
  panel.innerHTML = `
    <div class="viewer-head">
      <span class="viewer-tools" role="group" aria-label="Projection"><button type="button" data-projection="orthographic" class="active" title="Orthographic"><span class="label-long">Orthographic</span><span class="label-short">Ortho</span></button><button type="button" data-projection="perspective" title="Perspective"><span class="label-long">Perspective</span><span class="label-short">Persp</span></button></span>
      <span class="viewer-tools" role="group" aria-label="View"><button type="button" data-view="a" title="View along a"><i>a</i></button><button type="button" data-view="b" title="View along b"><i>b</i></button><button type="button" data-view="c" title="View along c"><i>c</i></button></span>
      <span class="viewer-tools"><button type="button" data-view="reset" title="Reset the view" aria-label="Reset the view">${ICONS.reset}</button><button type="button" data-film-turn title="Record one turn of the view" aria-label="Record one turn of the view">${ICONS.record}</button><button type="button" data-save title="Save the view as a PNG" aria-label="Save the view as a PNG">${ICONS.save}</button></span>
    </div>
    <div class="viewer-stage"></div>
    <aside class="viewer-side" aria-label="View controls"></aside>
    <div class="viewer-foot">
      <span class="legend">${legend}</span>
      <span class="viewer-switches" hidden><span class="viewer-tools" data-hiding hidden><button type="button" data-undo-hide title="Undo the last hiding">Undo</button><button type="button" data-show-hidden title="Show every atom hidden">Show All</button></span><span class="viewer-tools" hidden><button type="button" data-sublattices aria-pressed="false" hidden>Sublattices</button></span><span class="viewer-tools" hidden><button type="button" data-polyhedra class="active" aria-pressed="true">Polyhedra</button><button type="button" data-bonds aria-pressed="false">Bonds</button></span><span class="viewer-tools" hidden><button type="button" data-disks aria-pressed="false" hidden>Plane</button><button type="button" data-magnetic aria-pressed="false">Magnetic Only</button></span></span>
    </div>`;
  container.append(panel);
  return { panel, stage: panel.querySelector('.viewer-stage'), side: panel.querySelector('.viewer-side') };
}

// The viewer in `container`, for `data` (src/viewer/data.js); resolves to { dispose }. options.sections: functions
// that add sections of their own to the sidebar, before the viewer's (side) => void.
export async function createViewer(container, data, options = {}) {
  const { panel, stage, side } = markup(container, data);
  const disposal = new AbortController();
  const { signal } = disposal;  // every listener outside the panel goes with it
  const unavailable = message => {
    stage.classList.add('unavailable');
    stage.textContent = message;
    return { dispose: () => { disposal.abort(); panel.remove(); } };
  };
  let THREE, OrbitControls, ConvexGeometry, RoomEnvironment, CSS2DRenderer, CSS2DObject, LineSegments2, LineSegmentsGeometry, LineMaterial;
  try {
    // (lines wider than a pixel: a cell's or a polyhedron's edges, as wide as asked)
    [THREE, { OrbitControls }, { ConvexGeometry }, , { RoomEnvironment }, { CSS2DRenderer, CSS2DObject }, { LineSegments2 }, { LineSegmentsGeometry }, { LineMaterial }] = await loadThree();
  } catch (error) {
    return unavailable('The 3D view could not be loaded.');
  }
  softenShadows(THREE.ShaderChunk);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });  // (read by the images)
  } catch (error) {
    return unavailable('This browser cannot show the 3D view (no WebGL).');
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0xffffff, 0);
  renderer.shadowMap.enabled = true;  // (drawn only while Shadows is on: the one light casts them then)
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.classList.add('live');
  stage.appendChild(renderer.domElement);
  const labelLayer = new CSS2DRenderer();  // site labels, as HTML over the drawing
  labelLayer.domElement.className = 'viewer-labels';
  stage.appendChild(labelLayer.domElement);

  const [a, b, c] = data.lattice.map(v => new THREE.Vector3(...v));
  const cartesian = f => a.clone().multiplyScalar(f[0]).add(b.clone().multiplyScalar(f[1])).add(c.clone().multiplyScalar(f[2]));
  const toFractional = new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert();
  const volume = a.dot(b.clone().cross(c));
  const reciprocal = [b.clone().cross(c), c.clone().cross(a), a.clone().cross(b)].map(v => v.multiplyScalar(1 / volume));
  const scene = new THREE.Scene();
  // The light: from all round (a sky over a grey ground) and from one sun, by default over the viewer's shoulder, 3.8 in
  // all (times Brightness), the share from all round Lighting's Ambient (by default 0.4: the user's, 26 October; 2.2 of
  // the 3.8 before). The sun aims at the structure's middle (its target), and casts shadows there while Shadows is on.
  const LIGHT = 3.8, AMBIENT = 0.4;
  const GROUND = new THREE.Color(0x8a8a8a);  // (the ground's share of the sky's light, in linear light)
  const sky = new THREE.HemisphereLight(0xffffff, GROUND, LIGHT * AMBIENT);  // (its sky above in the light's frame: lightAxes)
  const sun = new THREE.DirectionalLight(0xffffff, LIGHT * (1 - AMBIENT));
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow, { bias: -0.0004, normalBias: 0.03 });
  scene.add(sky, sun, sun.target);
  const fog = new THREE.Fog(0xffffff, 1, 2);
  scene.fog = fog;
  const matrix = new THREE.Matrix4();
  const unit = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  // The sites of the cell (fractional coordinates in [0, 1)), with their label, Wyckoff position and orbit.
  const sites = data.sites.map(([species, fx, fy, fz, mx, my, mz, magnetic, occupancy = 1], index) => {
    const frac = [fx, fy, fz].map(v => { v -= Math.floor(v); return v > 1 - EDGE ? 0 : v; });
    return { index, species, frac, position: cartesian(frac), moment: new THREE.Vector3(mx, my, mz),
             magnetic: Boolean(magnetic), occupancy, info: data.site_info?.[index] ?? null, oxidation: data.oxidations?.[index] ?? null };
  });
  // Each site's displacement ellipsoid, where the file gives its ADPs: U's principal axes (unit vectors) and the square
  // roots of its eigenvalues (Å), and whether it is isotropic (drawn without principal ellipses).
  sites.forEach((site, index) => {
    const d = data.displacements?.[index];
    if (!d) { site.adp = null; return; }
    const [xx, yy, zz, xy, xz, yz, isotropic] = d;
    const { values, vectors } = symmetricEigen([[xx, xy, xz], [xy, yy, yz], [xz, yz, zz]]);
    site.adp = { axes: vectors.map(v => new THREE.Vector3(...v)), sizes: values.map(v => Math.sqrt(Math.max(v, 0))), isotropic: Boolean(isotropic) };
  });
  // The spins' sites, the Interactions page's (its bonds, the user's, only between magnetic elements): an MCIF's
  // magnetic sites; else the sites of elements that can carry a moment (canCarry), none else, and then no such page.
  const spinSites = (() => {
    const magnetic_ = sites.filter(site => site.magnetic).map(site => site.index);
    if (magnetic_.length) return magnetic_;
    return sites.filter(site => elementsOf(data.species[site.species]).some(element => canCarry(element, site.oxidation))).map(site => site.index);
  })();
  // Bonds, molecules, hydrogen bonds and short contacts (A9: src/analysis/bonding.js), from the sites, once: each
  // site's bonded neighbours (shifts in cells from its frac), and the finite pieces of two atoms or more, the molecules.
  const bonded = findBonding({ lattice: data.lattice, sites: sites.map(site => ({ frac: site.frac, name: data.species[site.species], disorder: data.disorder?.[site.index] ?? null, occupancy: site.occupancy })) });
  let molecules = [], molecular = new Set();  // the molecules and their sites: set once the cations are known (below)
  const indexBy = (list, key) => { const map = new Map(); for (const item of list) { if (!map.has(key(item))) map.set(key(item), []); map.get(key(item)).push(item); } return map; };
  const hbondsFrom = indexBy(bonded.hbonds, hb => hb.h), contactsFrom = indexBy(bonded.contacts, contact => contact.i);
  const DASH = 0.1, DASH_PERIOD = 0.2;  // Å: the dashed bonds' dashes, and their spacing
  const BOND_STYLES = [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']];
  // Moment classes: the cell's magnetic sites grouped by equal moments, as vectors (a ferrimagnet's big and small
  // moments are classes of their own; the three of a 120° order are three), for the Sublattices switch. The
  // largest class first, then along the spin axis (so a collinear order's up and down are the first two).
  const MOMENT_TOLERANCE = 0.02;  // μB
  const momentClasses = [];
  for (const site of sites.filter(site => site.magnetic && site.moment.length() > 1e-6)) {
    let found = momentClasses.find(other => other.moment.distanceTo(site.moment) < MOMENT_TOLERANCE);
    if (!found) momentClasses.push(found = { moment: site.moment.clone(), count: 0 });
    found.count += 1;
  }
  const spinAxis = data.spin?.axis ? new THREE.Vector3(...data.spin.axis) : new THREE.Vector3();
  momentClasses.sort((p, q) => q.count - p.count || q.moment.dot(spinAxis) - p.moment.dot(spinAxis)
    || q.moment.x - p.moment.x || q.moment.y - p.moment.y || q.moment.z - p.moment.z);
  sites.forEach(site => { site.momentClass = momentClasses.findIndex(other => other.moment.distanceTo(site.moment) < MOMENT_TOLERANCE); });
  const MOST_CLASSES = 6;  // more are not told apart by colour: no switch
  const hasClasses = momentClasses.length >= 2 && momentClasses.length <= MOST_CLASSES;
  // More classes than colours tell apart: Show Sublattices colours each moment by the spin axes it lies along (the
  // crystal's ideal x̂, ŷ, ẑ, data.axes; else the file's frame), with their key.
  const byAxes = momentClasses.length > MOST_CLASSES;
  const spinAxes = data.axes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // (a sublattice's colour: its own (A38: the Legend's swatch, or a chosen atom's card), else vista's for its number)
  const classColour = n => settings.classColours[n] ?? `#${CLASS_COLOURS[n].toString(16).padStart(6, '0')}`;
  const momentColour = (m, n) => {  // (m: the moment, n: its class)
    if (!settings.sublattices || momentClasses.length < 2) return new THREE.Color(settings.arrowColour);
    if (!byAxes) return new THREE.Color(classColour(n));
    const components = spinAxes.map(([x, y, z]) => m.x * x + m.y * y + m.z * z);
    return new THREE.Color().setRGB(...pairColour(components), THREE.SRGBColorSpace);
  };
  // An atom's site (its orbit, by its first site) and its colours of its own (A38): its own, else its site's; its
  // sphere's colour so ([r, g, b], sRGB), else its species' (colourOf).
  const orbitOf = site => site.info?.[2] ?? site.index;
  const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const anyAtomOwn = () => { for (const key in settings.atomColours) return true; return false; };  // (no atom's key made else)
  const atomOwn = (site, position) => (anyAtomOwn() ? settings.atomColours[hideKey(site, position)] : undefined);
  const ownAtomColour = (site, position) => atomOwn(site, position)?.colour ?? settings.siteColours[orbitOf(site)]?.colour ?? null;
  const atomColourOf = (site, position) => { const own_ = ownAtomColour(site, position); return own_ ? rgbOf(own_) : colourOf(data.species[site.species]); };
  // An arrow's colour as the structure draws it (build), the most particular set winning (A38): its atom's own; its
  // sublattice's, or its spin axes', while Show Sublattices colours them; its site's; its species' own; the moments'
  // Colour. The Symmetry page's copies and chosen atoms drawn in it (the user's, 6 November: an operation's moments
  // had gone back to black, whatever the Display page said).
  const drawnArrowColour = (site, position, moment = site.moment) => {
    const own_ = atomOwn(site, position)?.arrow;
    if (own_) return new THREE.Color(own_);
    if (settings.sublattices && momentClasses.length >= 2) return momentColour(moment, site.momentClass);
    return new THREE.Color(settings.siteColours[orbitOf(site)]?.arrow ?? arrowOf(data.species[site.species]).colour);
  };
  const hasMoments = data.species.map((_, species) => sites.some(site => site.species === species && site.magnetic));
  // The species that may be the centres of polyhedra (src/analysis/coordination.js's centreLike: metals, and the
  // oxo-anions' non-metals with three more electronegative ligands at least).
  const negativity = name => {
    const values = elementsOf(name).map(element => ELECTRONEGATIVITY[element]).filter(Number.isFinite);
    return values.length ? values.reduce((sum, x) => sum + x, 0) / values.length : NaN;
  };
  const ligandLike = data.species.map(name => elementsOf(name).length > 0 && elementsOf(name).every(element => LIGANDS.has(element)));
  const metal = data.species.map(name => elementsOf(name).some(element => !NON_METALS.has(element)));  // (a shared site with one: Fe0.5Si0.5)
  const centreLike = centreLike_({ sites, species: data.species, bonded });
  // The species drawn large, and by default at the centres of polyhedra: the magnetic ions; in a structure without
  // moments, those that may be centres (an organic's, none: its atoms all drawn alike).
  const major = data.species.map((_, species) => (hasMoments.some(Boolean) ? hasMoments[species] : centreLike[species]));
  // The cations, for the covalent bonds (A9): the metals and the non-metal of a polyhedron (SiO₄, PO₄); no stick joins two
  // (Cr–Cr in Cr₂O₃, Si–Mg in olivine), nor one and a ligand's element (its polyhedron, or Ion–Ligand, shows those).
  const cation = data.species.map((_, species) => metal[species] || centreLike[species]);
  // (apart: the metals that stand apart from their ligands, their bonds to them sticks: set below)
  const apart = new Set();
  // (A carbon or hydride ligand, src/analysis/coordination.js's, as an O: B2, B3.)
  const extraElements = extraLigands({ sites, species: data.species, bonded });
  const ligandish = data.species.map((name, species) => ligandLike[species] || (extraElements.has(elementsOf(name)[0]) && elementsOf(name).length === 1));
  // (a carbon or hydride ligand's sticks where its metal is drawn without polyhedra: #89 ferrocene's Fe, ten C, crowded)
  const sticksTo = (cation_, ligand) => apart.has(cation_) || (!ligandLike[ligand] && !settings.centres.has(cation_));
  const stickable = (p, q) => !(cation[p] && cation[q]) && !(cation[p] && ligandish[q] && !sticksTo(p, q)) && !(cation[q] && ligandish[p] && !sticksTo(q, p));
  // A metal and a carbon: a bond only within their covalent radii summed, no more (as a carbon ligand is, B2; the
  // user's: #208's Cs–C at 3.57 Å, the bonds' 0.4 Å of slack past Cs's large radius, a cyanide's C bonded to its Fe at
  // 2.01; VESTA lists C with the transition metals alone).
  const carbonOf = species => elementsOf(data.species[species]).length === 1 && elementsOf(data.species[species])[0] === 'C';
  const near = (p, q, distance) => {
    const [m, c] = carbonOf(q) ? [p, q] : carbonOf(p) ? [q, p] : [null, null];
    if (m === null || !metal[m]) return true;
    const radius = elementsOf(data.species[m]).reduce((sum, e) => sum + (COVALENT_RADII[e] ?? 1.5), 0) / Math.max(1, elementsOf(data.species[m]).length);
    return distance <= radius + COVALENT_RADII.C;
  };
  const centreChoices = data.species.flatMap((_, species) => (centreLike[species] || major[species] ? [species] : []));
  // Radii (A3): Fixed (vista's: one for the large species, one for the rest), or each species' Ionic or Covalent
  // radius, scaled so that the large species keep their usual size on average; or its Atomic radius, VESTA's, drawn as
  // VESTA draws them (at 40 %, as in all its models but the space-filling one).
  const scaled = radiusOf => {
    const large = data.species.filter((_, species) => major[species]).map(radiusOf);
    return { large, scale: RADIUS.magnetic / (large.length ? large.reduce((sum, r) => sum + r, 0) / large.length : 1) };
  };
  const RADII = { ionic: { of: ionicRadius, ...scaled(ionicRadius) }, covalent: { of: covalentRadius, ...scaled(covalentRadius) },
    atomic: { of: atomicRadius, ...scaled(atomicRadius), scale: VESTA_BALLS } };
  const IONIC_SCALE = RADII.ionic.scale;
  const magneticRadius = () => {  // the largest
    const radii = RADII[settings.radii];
    return radii?.large.length ? radii.scale * Math.max(...radii.large) : RADIUS.magnetic;
  };
  const ligandElements = [...new Set(sites.filter(site => !major[site.species]).flatMap(site => elementsOf(data.species[site.species])))];

  // Settings: what the sidebar controls. The defaults are the page's view.
  //
  // Adding a display setting (the user's, 26 October: written down, the wiring left as it is; BRAINSTORMING's C3 would
  // make one table of them all). A setting is wired in up to seven places; each step below names what to search for:
  //   1. Its default: a key of `settings` below, with a comment. Null for "automatic" (a colour, Edge Opacity's Auto).
  //   2. Kept by Save as Default: its key in STYLE. Read back if its type is its default's; a key whose default is null
  //      needs its own check there (COLOUR_KEYS for colours; arrowPerMoment, edgeOpacity). Left out of STYLE: what
  //      belongs to one file (bondSets, by species number; bondClasses, by site number; siteColours, atomColours and
  //      classColours, by orbit, atom and sublattice: A38), and the selection.
  //   3. Its control, in its group of the Display page (Atoms, Moments, Bonds, Polyhedra, Unit Cells; or a row of the
  //      Display section): slider(), choice() or option() each push their own way back to the default (Reset All, the
  //      ↺); a colourPicker() or one made by hand needs `resets.push`. Every control also needs
  //      `shows.push(() => … .show(settings.key))`, so that a look set from outside (File's Look on and off, a Model)
  //      shows on it; finishControl() does both for a 0 to 1 slider.
  //   4. Its drawing: read in build() (the control then calls rebuild()), or in filter() or paint() for what changes at
  //      once (opacity, visibility, the light). Where a species may have its own, through a helper that takes its own
  //      first: `settings.species[name]?.key ?? settings.key` (sizeOf, finishOf, polyhedronOpacityOf, edgeOpacityOf,
  //      arrowOf, labelledOf…); a pair's bonds through bondLook().
  //   5. A species' or a pair's own, on the Display page's Selection (showDisplaySelection): a row on its card, an
  //      ownSlider() or a control in withBack(), whose ↺ deletes the own value; the key in that card's Reset list
  //      (ATOM_KEYS, ARROW_KEYS, POLYHEDRON_KEYS; a pair's Reset deletes it whole). The group's control then calls
  //      showDisplaySelection(true), so that the card shows the group's value where it has none. Own values live in
  //      settings.species (by species name) and settings.pairs ('F–Mn'), saved with them; a bond's card writes its
  //      class's (settings.bondClasses, A33: over the pair's, through bondLook; kept with the file, not by Save as Default).
  //   6. From a VESTA file, where VESTA has it: read in src/io/vesta.js (lookOf; per species, speciesLook), turned
  //      into the setting in fromVesta() (or in fileLook(), for what is a file's own), and its key in LOOK_KEYS, so that
  //      turning File's Look off gives back what was there. Its key in LOOK_SET, so that every look sets it (VESTA's
  //      from VESTA's own default, in VESTA_LOOK, where VESTA has one; vista's elsewhere).
  //   7. Its help (help/index.html's Display points; node tools/help-shots.mjs --only display or display-view where the
  //      screenshots change, then node tools/xr-page.mjs), a test (tests/page.test.js's "the style choices": the picture
  //      changes, and Reset All gives it back exactly), and a note in BRAINSTORMING.md.
  let labelsInput = null;  // the sidebar's Labels box, disabled when there are too many atoms to label
  let showLabelRows = () => {};  // Label Size and Label Colour shown while there are labels
  let showLooks = () => {};  // the Style group's Looks Like and Model as the settings now are (one, or none)
  let drawBall = () => {};  // Lighting's Direction sphere, lit as the light now is
  let showEdgeOpacity = () => {};  // the polyhedra's Edge Opacity as it is (Auto: the faces')
  let numbersInput = null;  // its Numbers box, which adds the site numbers to the labels (so needs them)
  const gpu = knownVerdict(gpuName(renderer.getContext()));  // (this GPU's verdict, if it has been timed: ./gpu.js)
  const settings = {
    bounds: [[0, 1], [0, 1], [0, 1]], atomScale: 1, radii: 'fixed', ellipsoids: false, probability: 0.5, arrowScale: 1, headScale: 1, shaftScale: 1, labels: false, numbers: false, sublattices: false,
    arrowColour: '#1b1b1b',  // the moments' arrows' colour (Show Sublattices colours them by class instead)
    sublatticeKey: true,  // Show Sublattices' key in the view's corner (the user's, 6 November: the colours without it)
    ambient: AMBIENT,  // the light's share from all round
    lightDirection: [...LIGHTS.studio], lightFrame: 'view',  // where the one light comes from, in the view's frame (turning
                                                             // with it) or the crystal's (Lighting's Direction, Turns With)
    brightness: 1,  // the whole light, times vista's
    lightColour: '#ffffff', ambientColour: '#ffffff',  // the one light's colour; the light from all round's (its sky, and
                                                       // its ground beneath, as much darker as ever)
    background: '#ffffff',  // the view's background (and a saved image's, a film's; Depth Fog fades to it)
    floor: false, floorColour: '#ffffff',  // a floor under the structure, and its colour (white: the user's)
    reflections: 'studio',  // what the coats, metal and glossy faces reflect: a studio from vista's light, or three.js's room
    lightSize: 0,  // the one light's angular size (°): its shadows as soft as a lamp of it casts (0: sharp, as at
                   // first: the user's)
    shadows: gpu?.shadows ?? false, occlusion: gpu?.occlusion ? 1 : 0,  // the one light's shadows; ambient occlusion, how
                                                                        // strongly (0: none); on where the GPU affords them
    specular: 0.2, shininess: 50 / 128,  // the atoms' finish (Phong's: their highlight's strength and sharpness)
    metal: false,  // the atoms as metal (the user's, 30 October: an experiment, off at first): their colour's, reflecting the
                   // room, as strongly as Specular says and as sharply as Shininess
    clearcoat: gpu?.clearcoat ?? false,  // the atoms under a clear coat (the user's, 30 October): a glossy layer over their colour, or
                                         // their metal, reflecting the room as sharply as Shininess; on where the GPU affords it
    bondStyle: 'solid', bondSpecular: 17 / 255, bondShininess: 30 / 128,  // the bonds' style (solid, dashed, dotted) and finish
    arrowSpecular: 17 / 255, arrowShininess: 30 / 128,  // the moments' arrows' finish
    bondMetal: false, bondClearcoat: gpu?.clearcoat ?? false, arrowMetal: false, arrowClearcoat: gpu?.clearcoat ?? false,  // the bonds and the
                                                                // arrows as metal, under a clear coat (the user's: as the atoms)
    polyhedraShininess: 0.5,  // the polyhedra's gloss (0 matte, 1 a mirror's)
    glass: false,  // the polyhedra as glass (the user's, 30 October: an experiment, off at first): clear and refracting, as
                   // deeply tinted with their colour as Opacity says, as smooth as Shininess
    edgeWidth: 1, edgeColour: null,  // the polyhedra's edges: px; their colour (null: their faces', darker)
    edgeOpacity: null,  // and their opacity (null: Auto, from their faces', as vista always had it)
    cellWidth: 1, cellColour: null, cellBack: 'solid',  // the cells' edges: px; colour (null: vista's greys); the back edges, solid or dashed
    // The boundary as a slab between two planes (A5), in place of the cells' ranges: { hkl, normal: [least, most] (in the
    // planes' spacing d), across: the ranges along the plane's two lattice vectors }, or null (the cells). A file's own.
    slab: null, slabFaces: true, slabNormal: true,  // (its two faces tinted, and its normal drawn as an arrow, named: each on or off)
    labelSize: 1, labelColour: null,  // the labels: times vista's size; their colour (null: the ink's)
    arrowPivot: 'centre',  // the arrows through their atoms (centre), or from them (tail)
    headLength: 1,  // the arrowheads' length, against vista's for their size (Head Size): 1 vista's shape, VESTA's 0.58
    ellipsoidStyle: 'octant',  // the ellipsoids: plain; with their principal ellipses; and a shaded octant (ORTEP's)
    outlines: 0,  // a dark outline round the atoms, bonds and moments' arrows, so wide (Å; 0 none)
    pairs: {},  // a pair of species' bonds as their own (the Display page's Selection), as the atoms are per species (the
                // user's): 'F–Mn' → { thickness, colour, style, specular, shininess }; the look of every Mn–F bond
                // (the bond card's Apply to All), kept by Save as Default
    bondClasses: Object.fromEntries(Object.entries(options.classes ?? {}).filter(([key, look]) => typeof key === 'string' && look && typeof look === 'object'
      && typeof look.pair === 'string')),  // a bond's symmetry class's own look (A33, the bond card's: the user's, 29 October: "default to
                                           // the class"), over its pair's: class key → { pair: 'F–Mn', thickness, … }; the
                                           // file's alone (one's own files keep it, with the recent files)
    // Colours below the species' (A38, the user's, 9 November: "Go forth and do it"), each the file's alone, kept as the
    // bond classes' looks are: a site's (its orbit's: every atom symmetry makes alike, Fe 16d), by its orbit's first
    // site, and an atom's own, by its site and cell (as Hide keys it), each { colour, arrow } (its sphere's, its
    // moment's); a sublattice's (Show Sublattices' class), by its number, a colour.
    siteColours: ownColours(options.colours?.sites), atomColours: ownColours(options.colours?.atoms),
    classColours: Object.fromEntries(Object.entries(options.colours?.classes ?? {}).filter(([, colour]) => isColour(colour))),
    arrowPerMoment: null,  // Length: null, Fitted (the longest arrow fitted to the structure, the others in proportion,
                           // scaled by arrowScale); else Per μB, so many Å to each μB, alike in every structure
    origin: false,  // the common-origin view in the stage's corner (Common Origin; by default where the window is wide)
    cell: true, crystal: true, fog: 1,  // fog: how strongly depth fades to white (0: none)
    triad: true,  // the axes a, b, c in the view's corner (and in its images and films; the user's: one to turn them off)
    elements: { axes: false, planes: false, centres: false, lattice: false, along: 'all' },  // the group's symmetry elements drawn, and the
                                                                            // axes' direction (all, or one: '0,0,1')
    opacity: 0.3, neighbours: NEIGHBOURS, reach: REACH, share: SHARE, ligands: new Set(ligandElements.filter(e => LIGANDS.has(e) || extraElements.has(e))),
    bondThickness: 0.1, bondColour: 'gray', disks: false,  // bonds 0.1 Å across, gray or in their second species' colour
    ligandBondsOutside: true,  // the ions' bonds reach their ligands beyond the cells drawn (the polyhedra always do)
    centres: new Set(major.flatMap((large, species) => (large ? [species] : []))),  // the species at the polyhedra's centres
    edges: true, ligandAtoms: true,  // the polyhedra's edges; the ligands' atoms (off: only the polyhedra show them)
    bondSets: [],  // more bonds: {a, b, min, max, on, outside, colour, polyhedra}, from the atoms shown of species a to those
                   // of species b (and, with outside, to b's atoms beyond the cells drawn), min ≤ distance ≤ max (Å); drawn
                   // where on, in their own colour where they have one; with polyhedra, a's polyhedra made of them
    colours: 'jmol',  // the element colours: Jmol's, VESTA's or XCrySDen's (src/viewer/colours.js)
    // A9: the covalent bonds drawn without asking, the hydrogen bonds, and the short contacts (dashed).
    covalent: true, hbonds: true, contacts: false,
    species: {},  // a species' own colour and size, from its legend chip: { [name]: { colour: '#rrggbb', size } }
  };
  // By default the polyhedra surround only the large species whose atoms have at most MOST_LIGANDS ligands each: TiO6
  // in SrTiO3, not the SrO12 that would hide it. The Polyhedra panel's Centres choose any.
  settings.centres = new Set(centreChoices);
  coordinate();
  // (Those within the Cutoff counted: a large ion's farther ones, #17's Cs with its O to 3.43 Å, are not.)
  const crowded = new Set(sites.filter(site => site.neighbours.filter(({ distance }) => distance <= settings.reach).length > MOST_LIGANDS).map(site => site.species));
  // A metal is a cation among its ligands, at a polyhedron's centre by default and with no sticks to them, only where it
  // is less electronegative than they and its atoms have four of them at least (the user's: valentinite's Sb³⁺, its three
  // O and its lone pair, was a bare triangle beside it; krennerite's Au, more electronegative than its Te, a polyhedron of
  // Te). Else it stands apart: its bonds to them sticks, as VESTA draws them.
  data.species.forEach((name, species) => {
    if (!metal[species] || !centreChoices.includes(species)) return;
    const own_ = sites.filter(site => site.species === species);
    const ligands = own_.flatMap(site => site.neighbours.map(({ ligand }) => negativity(data.species[ligand.species]))).filter(Number.isFinite);
    if (own_.some(site => site.neighbours.length < 4) || (ligands.length && negativity(name) >= Math.min(...ligands))) apart.add(species);
  });
  // (Crowded ones left out only where others stay: the user's, #165 LaF₃'s La with nine F, its only centre, bare.)
  const centred = major.flatMap((large, species) => (large && !apart.has(species) ? [species] : []));
  const uncrowded = centred.filter(species => !crowded.has(species));
  settings.centres = new Set(uncrowded.length ? uncrowded : centred);
  const hasCovalent = bonded.bonds.some(({ i, j }) => stickable(sites[i].species, sites[j].species));
  // The molecules (A9): the finite pieces of two atoms or more, drawn whole. A piece with a metal bonded to fewer than four
  // of its atoms is no complex (the Fe₁₂ wheel's Fe has six, [Cr(NH₃)₆]'s Cr six) but a salt's ions joined by the bonds'
  // rule (AgNO₂'s Ag–N 2.06 Å, its Ag–O 2.69 Å just beyond it: whole "AgNO₂"s drawn at every corner, half a cell out):
  // split at that metal's bonds, into its ions (NO₂), the metal an atom of its own.
  for (const piece of bonded.pieces.filter(piece => !piece.periodic && piece.sites.length > 1)) {
    const inPiece = new Set(piece.sites);
    const loose = new Set(piece.sites.filter(index => metal[sites[index].species] && bonded.neighbours[index].filter(({ j }) => inPiece.has(j)).length < 4));
    if (!loose.size) { molecules.push(piece); continue; }
    const root = new Map(piece.sites.map(index => [index, index]));
    const find = index => (root.get(index) === index ? index : find(root.get(index)));
    for (const { i, j } of bonded.bonds) if (inPiece.has(i) && inPiece.has(j) && !loose.has(i) && !loose.has(j)) root.set(find(i), find(j));
    const parts = new Map();
    for (const index of piece.sites) parts.set(find(index), [...(parts.get(find(index)) ?? []), index]);
    for (const part of parts.values()) if (part.length > 1) molecules.push({ ...piece, sites: part });
  }
  molecular = new Set(molecules.flatMap(piece => piece.sites));
  // (Clearcoat's three, on together by the GPU's verdict; off in VESTA's look; their boxes, each told the verdict's default)
  const COATS = ['clearcoat', 'bondClearcoat', 'arrowClearcoat'], COATS_OFF = Object.fromEntries(COATS.map(key => [key, false]));
  const coatBoxes = [];
  const DEFAULTS = { ...settings, bounds: settings.bounds.map(r => [...r]), ligands: new Set(settings.ligands), centres: new Set(settings.centres), bondSets: [],
    lightDirection: [...settings.lightDirection],
    elements: { ...settings.elements }, species: {}, pairs: {}, bondClasses: {}, siteColours: {}, atomColours: {}, classColours: {} };  // for Reset All
  // Defaults of one's own (U11, A3's rule): the display choices that belong to no one file, kept in the browser by Save
  // as Default and cleared by Reset All; each file starts with them. (The boundary too: −0.1 to 1.1 as a habit.)
  const STYLE = ['bounds', 'atomScale', 'radii', 'colours', 'species', 'ellipsoids', 'probability', 'arrowScale', 'headScale', 'headLength', 'shaftScale', 'arrowColour', 'arrowPerMoment', 'labels', 'numbers',
    'sublatticeKey', 'ambient', 'lightDirection', 'lightFrame', 'brightness', 'lightColour', 'ambientColour', 'reflections', 'lightSize', 'background', 'floor', 'floorColour', 'shadows', 'occlusion', 'specular', 'shininess', 'metal', 'clearcoat', 'bondStyle', 'bondSpecular', 'bondShininess', 'bondMetal', 'bondClearcoat', 'arrowSpecular', 'arrowShininess', 'arrowMetal', 'arrowClearcoat', 'polyhedraShininess', 'glass', 'pairs',
    'edgeWidth', 'edgeColour', 'edgeOpacity', 'cellWidth', 'cellColour', 'cellBack', 'slabFaces', 'slabNormal', 'labelSize', 'labelColour', 'arrowPivot', 'ellipsoidStyle', 'outlines',
    'sublattices', 'cell', 'crystal', 'fog', 'opacity', 'neighbours', 'reach', 'share', 'bondThickness', 'bondColour', 'disks', 'ligandBondsOutside',
    'edges', 'ligandAtoms', 'covalent', 'hbonds', 'contacts', 'triad'];
  const saved = remembered('display') ?? {};
  const COLOUR_KEYS = ['edgeColour', 'cellColour', 'labelColour'];  // (null, or a colour: either kept)
  if (saved.ionic === true && !saved.radii) saved.radii = 'ionic';  // (saved before Radii had three)
  for (const key of ['species', 'pairs']) if (saved[key] && (typeof saved[key] !== 'object' || Array.isArray(saved[key]))) delete saved[key];
  for (const key of STYLE) {
    const value = saved[key];
    if (key === 'bounds' ? Array.isArray(value) && value.length === 3 && value.flat().length === 6 && value.flat().every(Number.isFinite)
      : key === 'arrowPerMoment' ? value === null || value > 0 : key === 'edgeOpacity' ? value === null || (value >= 0 && value <= 1)
      : COLOUR_KEYS.includes(key) ? value === null || isColour(value)
      : key === 'lightDirection' ? Array.isArray(value) && value.length === 3 && value.every(Number.isFinite) && Math.hypot(...value) > 0.1
      : key === 'lightFrame' ? ['view', 'crystal'].includes(value)
      : key === 'reflections' ? ['studio', 'room'].includes(value)
      : ['lightColour', 'ambientColour', 'background', 'floorColour'].includes(key) ? isColour(value)
      : typeof value === typeof DEFAULTS[key]) settings[key] = key === 'bounds' ? value.map(r => [...r].sort((x, y) => x - y)) : key === 'lightDirection' ? normalised(value) : value;
  }
  // Common Origin follows the window's width (on where it is wide) until it is set; kept only once set.
  let originAuto = typeof saved.origin !== 'boolean';
  if (!originAuto) settings.origin = saved.origin;
  // (with the switches under the view: the polyhedra and the bonds, as a style sets them)
  const saveDefaults = () => remember('display', { ...Object.fromEntries(STYLE.map(key => [key, settings[key]])), polyhedra: polyhedraShown, bonds: bondsShown,
    ...(originAuto ? {} : { origin: settings.origin }) });
  // A species' colour (A3): its own (its chip's card), else the scheme's; its size, times its own.
  const ownColour = name => settings.species[name]?.colour ?? null;
  const colourOf = name => (ownColour(name) ? [1, 3, 5].map(i => parseInt(ownColour(name).slice(i, i + 2), 16) / 255)
    : speciesColor(name, SCHEMES[settings.colours] ?? COLORS));
  const sizeOf = name => settings.species[name]?.size ?? 1;
  // Its atoms' finish, Phong's (as VESTA's): their highlight's strength (Specular) and sharpness (Shininess, a fraction of
  // OpenGL's 128); its own (the Display page's Selection), else Shading's.
  const phong = (strength, sharpness) => ({ specular: new THREE.Color().setRGB(strength, strength, strength, THREE.SRGBColorSpace), shininess: Math.max(1, 128 * sharpness) });
  const finishOf = name => phong(settings.species[name]?.specular ?? settings.specular, settings.species[name]?.shininess ?? settings.shininess);
  // A kind's material (the atoms', the bonds', the arrows'), `options` its colour: Phong's, its highlight's strength and
  // sharpness (Specular, Shininess); or as metal (Metal), or under a clear coat (Clearcoat), the user's experiments: its
  // colour's, reflecting the room as the polyhedra do (reflections), as strongly as Specular says (reflect: 1 at vista's
  // 0.2, times the light's glow() as the polyhedra's, kept for relight) and as sharply as Shininess (as rough as
  // 0.5 (1 − s)²: 0.19 at the atoms' 0.39, a mirror at 1): the metal itself, or the coat over its colour (half rough) or
  // its metal (satin, 0.3); a coated colour as coatedColour() has it.
  const finished = (options, strength, sharpness, metal, coated) => {
    if (!metal && !coated) return new THREE.MeshPhongMaterial({ ...options, ...phong(strength, sharpness) });
    const reflect = (0.5 + 2.5 * strength) / 0.6 * (coated && !metal ? 0.6 : 1), rough = 0.5 * (1 - sharpness) ** 2;
    const material = new (coated ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ ...options, metalness: metal ? 1 : 0,
      roughness: !coated ? rough : metal ? 0.3 : 0.5, ...(coated ? { clearcoat: 1, clearcoatRoughness: rough } : {}), ...reflecting(), envMapIntensity: reflect * glow() });
    material.userData.reflect = reflect;
    if (coated && !metal) coatedColour(material);
    return material;
  };
  // A coated colour (the user's, 30 October: Clearcoat the default where the GPU affords it, the colours kept): lit as
  // the plain is, by the light from all round and the one light, not by the room as well (three.js's environment
  // irradiance left out of its lights: it had made the atoms 0.034–0.065 lighter in OKLab), with no gloss of its own
  // beneath (specularIntensity 0); the coat alone reflects the room, at 0.6 of the metal's (reflect, above): the
  // atoms' colours then within 0.018–0.025 of the plain's (OKLab ΔE; 0.02 just noticeable), 0.02–0.04 at 1. (Its own
  // program, by its cache key; copied with a material, the moving copy's.)
  const coatedColour = material => {
    material.specularIntensity = 0;
    material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', COAT_LIGHTS); };
    material.customProgramCacheKey = () => 'vista-coated-colour';
  };
  const COAT_LIGHTS = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');
  // Its atoms' finish, as finished() takes it.
  const atomFinish = name => [settings.species[name]?.specular ?? settings.specular, settings.species[name]?.shininess ?? settings.shininess, settings.metal, settings.clearcoat];
  // Polyhedra as glass (Glass, the user's experiment, three.js's transmission): clear, the view behind refracted through
  // them, tinted from white toward their colour as far as their Opacity, as smooth as their Shininess (as rough as
  // 0.1 (1 − g): 0.05 at vista's 0.5, clear at 1).
  const GLASS = { transmission: 0.98, ior: 1.5, thickness: 0.5 };  // (thickness, Å: a solid's, refracting)
  const glassTint = (colour, opacity) => new THREE.Color(0xffffff).lerp(colour, opacity);
  // Its polyhedra's opacity, gloss and edges: their own (the Display page's Selection), else the Polyhedra group's (the
  // edges' colour null: their faces', darker).
  const polyhedronOpacityOf = name => settings.species[name]?.polyhedronOpacity ?? settings.opacity;
  const polyhedronShininessOf = name => settings.species[name]?.polyhedronShininess ?? settings.polyhedraShininess;
  const edgeWidthOf = name => settings.species[name]?.edgeWidth ?? settings.edgeWidth;
  const edgeColourOf = name => settings.species[name]?.edgeColour ?? settings.edgeColour;
  const edgeOpacityOf = name => settings.species[name]?.edgeOpacity ?? settings.edgeOpacity ?? edgeOpacity(polyhedronOpacityOf(name));  // (Auto: the faces')
  // Its atoms' opacity (its own, else solid), whether they are labelled (its own, else Labels), and its arrows (their
  // colour, head and tail: their own, else the Moments group's).
  const atomOpacityOf = name => settings.species[name]?.opacity ?? 1;
  const labelledOf = name => settings.species[name]?.label ?? settings.labels;
  const arrowOf = name => ({ colour: settings.species[name]?.arrowColour ?? settings.arrowColour, head: settings.species[name]?.headScale ?? settings.headScale,
    length: settings.species[name]?.headLength ?? settings.headLength,
    shaft: settings.species[name]?.shaftScale ?? settings.shaftScale });
  // A pair of species' bonds (by their names, in order: one key for both ways), as their own, else the Bonds group's; a
  // class's own (A33) first, where it has one (classColour: its own colour, over a set's).
  const pairName = (a, b) => [data.species[a], data.species[b]].sort().join('\u2013');
  const bondLook = (a, b, key = null) => {
    const pair = settings.pairs[pairName(a, b)] ?? {}, mine = (key && settings.bondClasses[key]) || {};
    const of = name => mine[name] ?? pair[name];
    const strength = of('specular') ?? settings.bondSpecular, sharpness = of('shininess') ?? settings.bondShininess;
    return { thickness: of('thickness') ?? settings.bondThickness, colour: of('colour') ?? null, classColour: mine.colour ?? null, style: of('style') ?? settings.bondStyle,
      strength, sharpness, ...phong(strength, sharpness) };
  };
  // The polyhedra's opacity as each species has it, at once.
  function showPolyhedronOpacity() {
    polyhedra.forEach((list, species) => {
      const opacity = polyhedronOpacityOf(data.species[species]), edges = edgeOpacityOf(data.species[species]);
      list.forEach(object => {
        object.userData.full = object.userData.edges ? edges : object.userData.glass ? 1 : opacity;
        if (object.userData.glass) object.material.color.copy(glassTint(object.userData.colour, opacity));
      });
    });
    filter({ instant: true });
  }
  // Its polyhedra's colour: their own (the Display page's Selection, Polyhedron), else the species' own.
  const polyhedronColourOf = name => {
    const own_ = settings.species[name]?.polyhedron;
    return own_ ? [1, 3, 5].map(i => parseInt(own_.slice(i, i + 2), 16) / 255) : colourOf(name);
  };

  // The boundary: the fractional range drawn along each edge (atoms within it, faces included), and the box the cells'
  // edges are drawn in: the whole cells nearest it (at least one), cut off by it. [−0.1, 1.1] draws one cell and the
  // atoms just beyond it; [0, 0.5] along c, the cell's lower half, closed at the cut.
  const cellRange = ([lo, hi]) => { const start = Math.round(lo) || 0; return [start, Math.max(start + 1, Math.round(hi))]; };
  const edgeBox = () => settings.bounds.map(range => { const [c0, c1] = cellRange(range); return [Math.max(range[0], c0), Math.min(range[1], c1)]; });
  // The boundary is a block in a frame: three edges (Cartesian) and a range along each. The cells': a, b, c and the
  // ranges above. A slab's (A5, settings.slab; src/analysis/slab.js): two lattice vectors of its plane (hkl), and the
  // planes' normal one spacing d long, so that its third range is the height hx + ky + lz: a right prism. Each frame
  // with the matrix that takes a point to its coordinates in it, its faces' normals (reciprocal), and the block's
  // box in fractions of the cell (the cells': the ranges themselves).
  let slabMade = null;  // the slab's frame, for the plane it was made for
  const slabNow = () => {
    if (!settings.slab) return null;
    const key = settings.slab.hkl.join();
    if (slabMade?.key !== key) {
      const made = slabFrame(data.lattice, settings.slab.hkl);
      const edges = made.edges.map(e => new THREE.Vector3(...e));
      const inside = edges[0].dot(edges[1].clone().cross(edges[2]));
      slabMade = { key, ...made, edges,
        inverse: new THREE.Matrix3().set(edges[0].x, edges[1].x, edges[2].x, edges[0].y, edges[1].y, edges[2].y, edges[0].z, edges[1].z, edges[2].z).invert(),
        reciprocal: [edges[1].clone().cross(edges[2]), edges[2].clone().cross(edges[0]), edges[0].clone().cross(edges[1])].map(v => v.multiplyScalar(1 / inside)) };
    }
    return slabMade;
  };
  const frameCorners = ({ edges, ranges }) => {
    const corners = [];
    for (const i of ranges[0]) for (const j of ranges[1]) for (const k of ranges[2]) corners.push(edges[0].clone().multiplyScalar(i).add(edges[1].clone().multiplyScalar(j)).add(edges[2].clone().multiplyScalar(k)));
    return corners;
  };
  const boundary = () => {
    const slab = slabNow();
    if (!slab) return { slab: null, edges: [a, b, c], ranges: settings.bounds, inverse: toFractional, reciprocal, box: settings.bounds };
    const bounded = { slab, edges: slab.edges, ranges: [...settings.slab.across, settings.slab.normal], inverse: slab.inverse, reciprocal: slab.reciprocal };
    const corners = frameCorners(bounded).map(corner => corner.applyMatrix3(toFractional).toArray());
    bounded.box = [0, 1, 2].map(axis => [Math.min(...corners.map(f => f[axis])), Math.max(...corners.map(f => f[axis]))]);
    return bounded;
  };
  let bounded = boundary();  // (the boundary as it was last built: what is drawn)
  const inFrame = ({ ranges, inverse }, point) => {
    const q = point.clone().applyMatrix3(inverse).toArray();
    return q.every((x, i) => x > ranges[i][0] - EDGE && x < ranges[i][1] + EDGE);
  };
  const withinBounds = point => inFrame(bounded, point);
  // The lattice shifts that put a point (f: its fractions of the cell) within the boundary, its faces included.
  const shiftsWithin = f => {
    const lists = f.map((v, axis) => {
      const [lo, hi] = bounded.box[axis], list = [];
      for (let n = Math.ceil(lo - EDGE - v); n <= Math.floor(hi + EDGE - v); n++) list.push(n);
      return list;
    });
    const found = [];
    for (const i of lists[0]) for (const j of lists[1]) for (const k of lists[2]) {
      if (!bounded.slab || inFrame(bounded, cartesian([f[0] + i, f[1] + j, f[2] + k]))) found.push([i, j, k]);
    }
    return found;
  };

  // Two atoms' bond as the Interactions model keys it (src/analysis/interactions.js: its canonical key), for a set of
  // bonds that is one symmetry class (Add Bonds on a bond's card); null without the model.
  const rawFractions = data.sites.map(([, x, y, z]) => [x, y, z]);  // (the file's, as the model has them)
  function bondBetween(p, q) {
    const [fp, fq] = [p, q].map(atom => atom.position.clone().applyMatrix3(toFractional).toArray());
    const [i, j] = [p.site.index, q.site.index];
    return { i, j, shift: [0, 1, 2].map(k => Math.round(fq[k] - fp[k] - (rawFractions[j][k] - rawFractions[i][k]))) };
  }
  const bondKey = (p, q) => { const b = bondBetween(p, q); return options.interactions?.canonical(b.i, b.j, b.shift) ?? null; };
  // A bond's symmetry class (A33): its orbit under the crystal's operations (the Interactions model's: the paramagnetic
  // group, the user's), named by the least of its members' keys; cached by bond (its translates, and its orbit, share
  // the name). Without the model (no symmetry found), the pair of species at the same length.
  const classNames = new Map();
  function bondClassOf(bond) {
    const model = options.interactions;
    if (!model) {
      const d = cartesian([0, 1, 2].map(k => rawFractions[bond.j][k] + bond.shift[k] - rawFractions[bond.i][k])).length();
      return `${pairName(sites[bond.i].species, sites[bond.j].species)} ${d.toFixed(3)}`;
    }
    const own_ = model.canonical(bond.i, bond.j, bond.shift);
    if (!classNames.has(own_)) {
      const members = model.analyse(bond).orbit.map(member => model.canonical(member.i, member.j, member.shift));
      const name = members.reduce((least, key) => (key < least ? key : least), own_);
      for (const key of [own_, ...members]) classNames.set(key, name);
    }
    return classNames.get(own_);
  }

  function occupancyParts(name, occupancy, own_ = null) {  // [[colour (hex), fraction], ...], fractions summing to 1
    const table = SCHEMES[settings.colours] ?? COLORS;
    let found = [...name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)].map(([, element, amount]) => [table[element] ?? COLORS[element] ?? 0x9a9a9a, amount ? parseFloat(amount) : 1]);
    if (ownColour(name) && found.length === 1) found[0][0] = parseInt(ownColour(name).slice(1), 16);
    // (a site's or an atom's own colour (A38): its occupied part whole in it, a shared site's elements as one)
    if (own_) found = [[parseInt(own_.slice(1), 16), found.length > 1 ? found.reduce((sum, [, x]) => sum + x, 0) : occupancy]];
    const parts = found.length > 1 || own_ ? found : [[found[0]?.[0] ?? 0x9a9a9a, occupancy]];  // a shared site's name carries its occupancies
    const total = parts.reduce((sum, [, x]) => sum + x, 0);
    if (total < 0.995) return [...parts, [VACANT, 1 - total]];
    return parts.length > 1 ? parts.map(([color, x]) => [color, x / total]) : [[parts[0][0], 1]];
  }
  function segmentedSphere(parts) {  // segments around the sphere's axis (y), each a wedge of its own colour, edges exact
    // A part from turn t0 to t1 (of a whole turn, from x towards z) is the sphere's wedge from φ = π − 2π t1 (three.js
    // measures φ the other way, from −x).
    const pieces = [];
    let edge = 0;
    for (const [hex, fraction] of parts) {
      if (fraction <= 0) continue;
      const wedge = new THREE.SphereGeometry(1, Math.max(3, Math.ceil(64 * fraction)), 24, Math.PI - 2 * Math.PI * (edge + fraction), 2 * Math.PI * fraction).toNonIndexed();
      edge += fraction;
      const color = new THREE.Color().setHex(hex, THREE.SRGBColorSpace);
      pieces.push([wedge, color]);
    }
    const count = pieces.reduce((sum, [wedge]) => sum + wedge.getAttribute('position').count, 0);
    const [position, normal, colors] = [new Float32Array(3 * count), new Float32Array(3 * count), new Float32Array(3 * count)];
    let at = 0;
    for (const [wedge, color] of pieces) {
      const n = wedge.getAttribute('position').count;
      position.set(wedge.getAttribute('position').array, 3 * at);
      normal.set(wedge.getAttribute('normal').array, 3 * at);
      for (let v = 0; v < n; v++) colors.set([color.r, color.g, color.b], 3 * (at + v));
      at += n;
      wedge.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  }
  function nearestMagnetic() {  // shortest distance between magnetic sites, periodic images included (Å)
    const magnetic = sites.filter(site => site.magnetic).map(site => site.frac);
    let best = Infinity;
    for (let i = 0; i < magnetic.length; i++) {
      for (let j = i; j < magnetic.length; j++) {
        const d = [0, 1, 2].map(k => { const x = magnetic[i][k] - magnetic[j][k]; return x - Math.round(x); });
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) {
          if (i === j && !u && !v && !w) continue;
          const length = cartesian([d[0] + u, d[1] + v, d[2] + w]).length();
          if (length > 1e-3 && length < best) best = length;
        }
      }
    }
    return best;
  }
  const nearest = nearestMagnetic();

  // Coordination: each magnetic site's ligands by the current rule, as offsets from it (periodic images
  // included), and the name of their arrangement.
  function flatness(points) {  // largest distance of a point from the plane of the first three that span one
    const [p, q] = points;
    const normal = new THREE.Vector3();
    for (const r of points.slice(2)) {
      normal.subVectors(q, p).cross(new THREE.Vector3().subVectors(r, p));
      if (normal.length() > 1e-3) break;
    }
    if (normal.length() <= 1e-3) return [Infinity, normal];  // collinear
    normal.normalize();
    return [Math.max(...points.map(r => Math.abs(new THREE.Vector3().subVectors(r, p).dot(normal)))), normal];
  }
  // Whether a centre lies outside its ligands' hull by more than APEX: off their plane, for ligands in one (normal
  // given); else beyond one of the hull's faces.
  const APEX = 0.3;  // Å
  function outsideHull(points, centre, normal) {
    if (normal) return Math.abs(new THREE.Vector3().subVectors(centre, points[0]).dot(normal)) > APEX;
    let hull;
    try { hull = new ConvexGeometry(points); } catch { return false; }
    const corners = hull.getAttribute('position');
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let outside = false;
    for (let n = 0; n + 2 < corners.count && !outside; n += 3) {
      a.fromBufferAttribute(corners, n);
      b.fromBufferAttribute(corners, n + 1);
      c.fromBufferAttribute(corners, n + 2);
      const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      if (face.length() < 1e-9) continue;
      outside = face.normalize().dot(new THREE.Vector3().subVectors(centre, a)) > APEX;
    }
    hull.dispose();
    return outside;
  }
  function polygon(points, normal) {  // a flat convex polygon: triangles and edges, vertices in order around it
    const middle = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
    const u = new THREE.Vector3().subVectors(points[0], middle).normalize();
    const v = new THREE.Vector3().crossVectors(normal, u);
    const around = [...points].sort((p, q) => {
      const angle = r => Math.atan2(new THREE.Vector3().subVectors(r, middle).dot(v), new THREE.Vector3().subVectors(r, middle).dot(u));
      return angle(p) - angle(q);
    });
    const faces = [], edges = [];
    around.forEach((p, n) => {
      if (n > 0 && n < around.length - 1) faces.push(around[0], p, around[n + 1]);
      edges.push(p, around[(n + 1) % around.length]);
    });
    return [faces, edges];
  }
  function shape(offsets) {  // the coordination geometry's name, from the angles at the ion
    const n = offsets.length;
    const planar = n >= 3 && flatness(offsets)[0] < 0.1;
    const directions = offsets.map(p => p.clone().normalize());
    let opposite = 0;  // pairs of ligands roughly opposite each other (more than 150° apart)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (directions[i].dot(directions[j]) < -0.866) opposite++;
    if (n === 2) return opposite ? 'linear' : 'bent';
    if (n === 3) return planar ? 'trigonal planar' : 'trigonal pyramidal';
    if (n === 4) return planar ? 'square planar' : 'tetrahedral';
    if (n === 5) return opposite >= 2 ? 'square pyramidal' : 'trigonal bipyramidal';
    if (n === 6) return opposite >= 3 ? 'octahedral' : 'trigonal prismatic';
    return `${n}-coordinate`;
  }
  // The polyhedra the Bonds group's sets make (those with Polyhedra on): each its first species' polyhedra, of every atom
  // of its second within its range, in place of the coordination rule's for that species (src/analysis/coordination.js);
  // with Outside off, only where every ligand is within the boundary (drawn already). A species that is another's
  // polyhedra's ligand is no centre, and an atom that a polyhedron made before it has for a vertex none either (build),
  // as VESTA has them: the user's spin-ice figure, O-centred Dy₄ tetrahedra and no Dy-centred polyhedra, though a Dy–Dy
  // rule asks for them; the Ba₃Yb₂Zn₅O₁₁ figure's four Yb with every ligand inside, each the others' ligand, one.
  function polyhedraRules() {
    const sets = settings.bondSets.filter(set => set.polyhedra);
    const vertices = new Set(sets.filter(set => set.a !== set.b).map(set => set.b));
    return sets.filter(set => !vertices.has(set.a)).map(set => ({ centre: set.a, ligand: set.b, min: set.min, max: set.max, inside: !set.outside }));
  }
  // (a centre: the coordination rule's, or a set's; a ligand of a set's polyhedra)
  const isCentre = species => settings.centres.has(species) || polyhedraRules().some(rule => rule.centre === species);
  const ligandOfSets = species => polyhedraRules().some(rule => rule.ligand === species);
  function coordinate() {
    const rules = polyhedraRules();
    const found = coordination({ lattice: data.lattice, sites, species: data.species, bonded, centres: new Set([...settings.centres, ...rules.map(rule => rule.centre)]),
      ligands: settings.ligands, neighbours: settings.neighbours, reach: settings.reach, share: settings.share, rules: rules.length ? rules : null });
    for (const site of sites) {
      const own = found[site.index];
      site.neighbours = own ? own.neighbours.map(({ j, offset, distance }) => ({ ligand: sites[j], offset: new THREE.Vector3(...offset), distance })) : [];
      site.reached = own ? own.reached.map(({ j, distance }) => ({ ligand: sites[j], distance })) : [];  // (the bond valences')
      site.shape = site.neighbours.length >= 2 ? shape(site.neighbours.map(({ offset }) => offset)) : null;
    }
  }

  // Shared geometries; materials and the rest belong to each build.
  const sphere = new THREE.SphereGeometry(1, 28, 18);
  // Coarser where many atoms are drawn (the user's DNA, 12 498 of them: its first frame 15 s in a software renderer,
  // 5 s so); build chooses, by MANY.
  const coarseSphere = new THREE.SphereGeometry(1, 14, 9), coarseStick = new THREE.CylinderGeometry(1, 1, 1, 6);
  const MANY = 3000;
  // And finer where few are (the user's, 30 October: "for smaller models… the spheres a bit higher resolution"; "keep
  // in mind that I want this to run on mobile phones"): their spheres together about SPHERE_BUDGET triangles on a view
  // of 1200 × 800 px or more, from 64 segments round (5 376 triangles each, to 110 atoms) down to 28 (952, from 570
  // atoms: as all were); on a smaller view in proportion, down to a quarter (a phone's, 390 px wide: its atoms the
  // smaller on the screen, its GPU the weaker; 64 to 27 atoms, 28 from 145); a quarter too on a GPU timed too slow for
  // Shadows (./gpu.js), and none finer drawn in software (SwiftShader, the tests' too: CuSO₄·5H₂O's 156 atoms, 71 ms a
  // frame with 28, 165 with 52). Each made once asked for, kept while the viewer is.
  const SPHERE_BUDGET = 600000;
  const SOFTWARE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName(renderer.getContext()));
  const spheres = new Map([[28, sphere]]);
  const sphereFor = count => {
    const view = SOFTWARE ? 0 : Math.min(gpu && !gpu.shadows ? 0.25 : 1,
      Math.max(0.25, (stage.clientWidth || innerWidth) * (stage.clientHeight || innerHeight) / (1200 * 800)));
    const round = Math.max(28, Math.min(64, 4 * Math.floor(Math.sqrt(0.75 * SPHERE_BUDGET * view / Math.max(1, count)) / 4)));
    if (!spheres.has(round)) spheres.set(round, new THREE.SphereGeometry(1, round, Math.round(round * 2 / 3)));
    return spheres.get(round);
  };
  let ball = sphere, rod = null;
  // The arrows round (the user's: "they look a bit blocky": 14 sides to the shaft and 18 to the head, now 32 and 48),
  // and as they were where there are many (the user's: "Make sure it reduces if the arrow count is too large": past
  // MANY_ARROWS, arrowShapes); the bonds 24 sides (10 before), 6 past MANY atoms.
  const shaftGeometry = new THREE.CylinderGeometry(0.06, 0.06, 1, 32);
  const headGeometry = new THREE.ConeGeometry(0.2, 1, 48);  // (a quarter larger than at first, as is HEAD)
  const coarseShaft = new THREE.CylinderGeometry(0.06, 0.06, 1, 14), coarseHead = new THREE.ConeGeometry(0.2, 1, 18);
  const MANY_ARROWS = 1000;
  const arrowShapes = count => (count > MANY_ARROWS ? [coarseShaft, coarseHead] : [shaftGeometry, headGeometry]);
  const diskGeometry = new THREE.CircleGeometry(1, 48);
  const rimGeometry = new THREE.RingGeometry(0.96, 1, 48);
  const stick = new THREE.CylinderGeometry(1, 1, 1, 24);
  rod = stick;
  // What the coats, the metal and the glossy faces reflect (Reflections; A34, the user's, 30 October: "Studio from the
  // light"). Studio, made from vista's own light: a sky over a grey ground in the light from all round's colour (bright
  // above, GROUND's below, as the sky light), and the one light as a lamp 24° across in its colour, where the Direction
  // sphere puts it; the sky as strong as Ambient says, the lamp the rest. Made in the light's frame (x right, y up, z
  // toward the eye: the view's, or the view's as it was when the light was last turned with it), the materials' map
  // turned as that frame is, so that it turns with the view or stays with the crystal as the light does, made again
  // only when the light changes (1.6 ms on an RTX 5060 Ti). As bright on the whole as the room (STUDIO: a rough white
  // metal ball's mean, at vista's light, MnF₂'s view: the room's 0.716, the studio's 0.976 at 1). Room: three.js's
  // RoomEnvironment, as before, fixed in the scene, as strong as the light from all round (glow()).
  const pmrem = new THREE.PMREMGenerator(renderer);
  let roomMap = null;
  const STUDIO = 0.73, STUDIO_LAMP = 12, STUDIO_SHINE = 12;  // (the whole's scale; the lamp's radius, °; its radiance to the sky's)
  const studioSky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { sky: { value: new THREE.Color() }, ground: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform vec3 sky, ground; varying vec3 vDir; void main() { gl_FragColor = vec4( mix( ground, sky, 0.5 + 0.5 * vDir.y ), 1.0 ); }' });
  const studioLamp = new THREE.Mesh(new THREE.CircleGeometry(45 * Math.tan(THREE.MathUtils.degToRad(STUDIO_LAMP)), 48),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
  studioLamp.renderOrder = 1;
  const studioScene = new THREE.Scene().add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), studioSky), studioLamp);
  const studioCube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const studioCamera = new THREE.CubeCamera(0.1, 100, studioCube);
  let studioMap = null, studioKey = '';
  const studioTurn = new THREE.Euler();  // (the map's turn, every studio material's)
  function freshenStudio() {  // (in paint(): the map turned as the light's frame now is, and made again if the light has changed)
    if (renderer.xr.isPresenting && studioMap) return;
    if (!lightFramed) frameLight();
    // (three.js looks a map up turned by the rotation of its Euler's negated angles: that, the frame's inverse)
    const back = new THREE.Euler().setFromQuaternion(lightAxes.clone().invert());
    studioTurn.set(-back.x, -back.y, -back.z);
    const lamp = settings.lightFrame === 'view' ? new THREE.Vector3(...settings.lightDirection).normalize() : lightFrom().applyQuaternion(lightAxes.clone().invert());
    const key = [...lamp.toArray().map(x => x.toFixed(3)), settings.ambient, settings.lightColour, settings.ambientColour].join();
    if (key === studioKey && studioMap) return;
    studioKey = key;
    const shine = STUDIO * STUDIO_SHINE * (1 - settings.ambient) / (1 - AMBIENT);
    studioSky.uniforms.sky.value.set(settings.ambientColour).multiplyScalar(STUDIO * settings.ambient / AMBIENT);
    studioSky.uniforms.ground.value.copy(studioSky.uniforms.sky.value).multiply(GROUND);
    studioLamp.material.color.set(settings.lightColour).multiplyScalar(shine);
    studioLamp.visible = shine > 0;
    studioLamp.position.copy(lamp).multiplyScalar(45);
    studioLamp.lookAt(0, 0, 0);
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    studioCamera.update(renderer, studioScene);
    renderer.autoClear = autoClear;
    studioMap = pmrem.fromCubemap(studioCube.texture, studioMap);
  }
  // (a reflecting material's map, and its turn: the studio's, or the room's, unturned)
  const reflecting = () => {
    if (settings.reflections === 'studio' && !studioMap) freshenStudio();
    return settings.reflections === 'room' ? { envMap: (roomMap ??= pmrem.fromScene(new RoomEnvironment(), 0.04)).texture, envMapRotation: new THREE.Euler() }
      : { envMap: studioMap.texture, envMapRotation: studioTurn };
  };
  // (how strongly: the light's Brightness; the room as strongly as the light from all round, as Ambient has it, the
  // studio having it already)
  const glow = () => 0.6 * settings.brightness * (settings.reflections === 'room' ? settings.ambient / AMBIENT : 1);
  const HEAD = 0.45;  // Å, arrowhead length
  const PER_MOMENT = 0.4;  // Å to each μB: Per μB's length at first (MnF₂'s 4.6 μB, 1.8 Å)

  // The scene's content, rebuilt from the settings.
  const content = new THREE.Group();
  scene.add(content);
  const owned = [];  // materials and geometries of the current build, disposed with it
  const own = thing => { owned.push(thing); return thing; };
  // The build before's, kept until the new one has been drawn (the user's, 4 December, FeF3's slab: "really taxing my
  // computer"). three.js keeps a shader program while a material uses it: with the old materials let go first, every
  // program went with them and was compiled and linked again for the new build's, some twenty of them, a tenth of
  // a second and more each rebuild, and a slab's handle rebuilds at every move of the pointer. Let go after the
  // new materials have taken the programs up, none is made again.
  let retired = [];
  const letGo = () => { if (!retired.length) return; for (const thing of retired) thing.dispose(); retired = []; };
  // (the Floor: its disc, what it lies under, and the up it was last placed for; a fifth of the structure's radius below
  // its lowest point, 1.5 Å at least: the user's, "a decent distance below")
  const FLOOR_GAP = 0.2;
  let floorMesh = null, floorUnder = [], floorUp = null;
  function placeFloor() {
    const upward = camera.up.clone().normalize();
    if (floorUp && floorUp.distanceTo(upward) < 1e-6) return;
    floorUp = upward;
    const lowest = floorUnder.reduce((low, [point, radius]) => Math.min(low, point.dot(upward) - radius), Infinity);
    const height = (Number.isFinite(lowest) ? lowest : center.dot(upward) - reach) - FLOOR_GAP * Math.max(reach, 7.5);
    floorMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), upward);
    floorMesh.position.copy(center).addScaledVector(upward, height - center.dot(upward));
  }
  // (the marks' ink: dark, or light on a dark background)
  const darkBackground = () => { const shade = new THREE.Color(settings.background); return 0.2126 * shade.r + 0.7152 * shade.g + 0.0722 * shade.b < 0.18; };
  const markInk = () => (darkBackground() ? 0xeeeeee : 0x111111);
  // Line segments (points in pairs), a pixel wide, or wider: three.js's LineSegments2, its width in the stage's px, so
  // that a saved image, larger, has them as the screen does (paint sets their resolution). dashed: { dashSize, gapSize }.
  const wideMaterials = new Set();
  function lineSegments(points, { color, width = 1, dashed = null, ...rest } = {}) {
    let line;
    if (width <= 1) {
      line = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(points)),
        own(dashed ? new THREE.LineDashedMaterial({ color, ...dashed, ...rest }) : new THREE.LineBasicMaterial({ color, ...rest })));
    } else {
      const material = own(new LineMaterial({ color: new THREE.Color(color), linewidth: width, ...(dashed ? { dashed: true, ...dashed } : {}), ...rest }));
      material.resolution.set(...shownSize());
      wideMaterials.add(material);
      line = new LineSegments2(own(new LineSegmentsGeometry().setPositions(points.flatMap(point => point.toArray()))), material);
    }
    if (dashed) line.computeLineDistances();
    return line;
  }
  // Outlines (the user's): round an atom, a bond or an arrow, its back faces, dark, pushed out along their normals by the width
  // asked (Å) and drawn behind it, its own instances; faded as it is, and never picked. Its shape closed first: where
  // its faces meet, each has corners of its own (a cone's apex, one a side; a stick's rim, its side's and its end's),
  // which pushed apart along their own normals left gaps (an arrow's head drawn with a fan of hairs at its tip, the
  // triangles between its apex's corners being left out of the cone as nothing). Corners at one place are one, their
  // normal the mean of theirs; kept with the shape and let go with it.
  const closedShapes = new WeakMap();
  function closed(geometry) {
    if (!closedShapes.has(geometry)) {
      const at = geometry.attributes.position, normals = geometry.attributes.normal, keys = new Map(), one = new Uint32Array(at.count);
      const places = [], sums = [];
      for (let n = 0; n < at.count; n++) {
        const key = `${at.getX(n).toFixed(5)},${at.getY(n).toFixed(5)},${at.getZ(n).toFixed(5)}`;
        if (!keys.has(key)) { keys.set(key, places.length / 3); places.push(at.getX(n), at.getY(n), at.getZ(n)); sums.push(0, 0, 0); }
        const k = one[n] = keys.get(key);
        sums[3 * k] += normals.getX(n); sums[3 * k + 1] += normals.getY(n); sums[3 * k + 2] += normals.getZ(n);
      }
      for (let k = 0; k < sums.length; k += 3) {
        const l = Math.hypot(sums[k], sums[k + 1], sums[k + 2]) || 1;
        sums[k] /= l; sums[k + 1] /= l; sums[k + 2] /= l;
      }
      const corners = geometry.index ? Array.from(geometry.index.array, n => one[n]) : Array.from(one);
      const made = new THREE.BufferGeometry();
      made.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
      made.setAttribute('normal', new THREE.Float32BufferAttribute(sums, 3));
      made.setIndex(corners);
      closedShapes.set(geometry, made);
      geometry.addEventListener('dispose', () => made.dispose());
    }
    return closedShapes.get(geometry);
  }
  function addOutline(mesh) {
    if (!(settings.outlines > 0)) return;
    mesh.userData.outlined = true;  // (and in the vector image: vector())
    const material = own(new THREE.MeshBasicMaterial({ color: 0x1b1b1b, side: THREE.BackSide }));
    material.onBeforeCompile = shader => {
      shader.uniforms.outlineWidth = { value: settings.outlines };
      shader.vertexShader = `uniform float outlineWidth;\n${shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        vec3 outward = normal;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          outward = transpose(inverse(mat3(instanceMatrix))) * normal;  // (a normal's own carrying: a stretched head's or ellipsoid's tilted towards its long axis otherwise)
        #endif
        mvPosition.xyz += normalize(outward) * outlineWidth;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`)}`;
    };
    const hull = new THREE.InstancedMesh(closed(mesh.geometry), material, mesh.count);
    hull.instanceMatrix = mesh.instanceMatrix;
    hull.frustumCulled = false;
    hull.raycast = () => {};
    hull.userData.role = 'hull';
    hull.onBeforeRender = () => { material.opacity = mesh.material.opacity; material.transparent = mesh.material.transparent; };
    mesh.add(hull);
  }
  let atoms = [], extra = [], meshes = [], polyhedra = [], bonds = [], outside = [], labels = [], cellLines = [], crystalLines = [];
  let cellSides = [];  // the box's edges, each solid or dashed as it faces (Back Edges: Dashed)
  let slabMarks = { faces: [], normal: [] };  // a slab's two tinted faces, and its normal's arrow and name (A5)
  // Atoms hidden by hand (A30, HIDING-PLAN.md): each by its site and cell, `site|i,j,k`, so that it stays hidden through
  // every redraw; its bonds, polyhedron, arrow and label follow it, a polyhedron whole while its centre is shown. The
  // drawing alone: every count and analysis is the whole crystal's. Kept with one's own files (options.keepHidden, with
  // the recent files); an example's forgotten when it is left.
  const hidden = new Set(Array.isArray(options.hidden) ? options.hidden.filter(key => typeof key === 'string') : []);
  const hiddenSteps = [];  // each Hide's keys, for Undo
  const cellOfPoint = (site, point) => point.clone().applyMatrix3(toFractional).toArray().map((v, axis) => Math.round(v - site.frac[axis]));
  const hideKey = (site, point) => `${site.index}|${cellOfPoint(site, point).join(',')}`;
  const shownAtom = atom => !hidden.size || !hidden.has(hideKey(atom.site, atom.position));
  // (stage 2: a bond hidden alone, by its two ends, an atom or a ligand's site and point, `b:…~…`; a polyhedron, by its
  // centre, `p:…`; in the same set, so that Undo, Show All and the recent files keep them alike)
  const bondHideKey = (p, q) => `b:${[hideKey(p.site, p.position), hideKey(q.site, q.position)].sort().join('~')}`;
  const polyhedronHideKey = atom => `p:${hideKey(atom.site, atom.position)}`;
  const endsOf = (kind, item) => (kind === 'hbond' ? [item.h, item.a] : kind === 'contact' ? [item.p, item.q] : item);
  let reachedAtoms = [];  // the atoms beyond the cells that the Bonds group's sets reach (drawn, and chosen, with them)
  let pictureArrow = 1.5;  // Å (build sets it)
  let center = new THREE.Vector3(), reach = 1, extent = [], shadowReach = 1;  // (shadowReach: the sphere of all drawn)
  let hasPolyhedra = false, hasBonds = false;
  let polyhedraCount = 0;  // (the polyhedra drawn, each centre's one)
  let pies = [];  // the partly occupied sites' meshes, {mesh, members}, turned to the viewer as it draws (facePies)
  const shapeCache = new Map();  // each site's polyhedron's shape measures (A11: shapesOf), made again with each build
  // An ellipsoid's octant (the unit sphere's x, y, z ≥ 0), a hair outside its surface: shaded, as ORTEP draws them.
  const octant = new THREE.SphereGeometry(1.004, 16, 10, Math.PI / 2, Math.PI / 2, 0, Math.PI / 2);

  // A site's ellipsoid at the chosen probability, as a matrix (no translation) taking the unit sphere onto it, and its
  // largest radius; null when it has none or ellipsoids are off.
  function ellipsoidOf(site) {
    if (!settings.ellipsoids || !site.adp) return null;
    const c = probabilityRadius(settings.probability);
    const [u, v, w] = site.adp.axes.map((axis, i) => axis.clone().multiplyScalar(Math.max(c * site.adp.sizes[i], 0.02)));
    if (u.clone().cross(v).dot(w) < 0) w.negate();  // right-handed, so that its faces face out
    return { matrix: new THREE.Matrix4().makeBasis(u, v, w), radius: Math.max(u.length(), v.length(), w.length()) };
  }
  // An atom's sphere or ellipsoid at `position`, `factor` times its size.
  function atomMatrix(atom, position = atom.position, factor = 1) {
    if (atom.ellipsoid) return matrix.copy(atom.ellipsoid).scale(new THREE.Vector3().setScalar(factor)).setPosition(position);
    return matrix.compose(position, unit, new THREE.Vector3().setScalar(factor * atom.radius));
  }
  const ELLIPSE = Array.from({ length: 49 }, (_, n) => [Math.cos(2 * Math.PI * n / 48), Math.sin(2 * Math.PI * n / 48)]);

  function addSpheres(list, store) {  // the atoms of `list` as spheres, filed in `store` by species and kind
    const groups = new Map();
    for (const atom of list) {  // (and by a colour of their own, a site's or an atom's: A38)
      const key = `${atom.species}:${atom.magnetic}:${atom.occupancy}:${ownAtomColour(atom.site, atom.position) ?? ''}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(atom);
    }
    for (const [key, members] of groups) {
      const [species, magnetic, occupancy, ownHex] = key.split(':');
      const tone = ownHex ? rgbOf(ownHex) : colourOf(data.species[species]);
      const name = data.species[species];  // species names, in order
      const usual = major[species] ? RADIUS.magnetic : /^[HD](\d|$)/.test(name) ? RADIUS.hydrogen : RADIUS.other;
      const radii = RADII[settings.radii];
      const radius = settings.atomScale * sizeOf(name) * (radii ? radii.scale * radii.of(name) : usual);
      const segments = occupancyParts(name, Number(occupancy), ownHex || null);
      const material = own(finished(segments.length > 1 ? { vertexColors: true } : { color: new THREE.Color().setRGB(...tone, THREE.SRGBColorSpace) },
        ...atomFinish(name)));
      const mesh = new THREE.InstancedMesh(segments.length > 1 ? own(segmentedSphere(segments)) : ball, material, members.length);
      if (segments.length > 1) pies.push({ mesh, members });
      const outlines = [];  // the ellipsoids' principal ellipses, as ORTEP draws them
      const shaded = [];  // and the atoms with a shaded octant
      members.forEach((atom, n) => {
        const ellipsoid = ellipsoidOf(atom.site);
        atom.radius = ellipsoid?.radius ?? radius;
        atom.ellipsoid = ellipsoid?.matrix ?? null;
        mesh.setMatrixAt(n, atomMatrix(atom));
        if (!ellipsoid || settings.ellipsoidStyle === 'plain') return;  // (an isotropic one's along the frame's axes: every ellipsoid told from a sphere)
        if (settings.ellipsoidStyle === 'octant') shaded.push(atom);
        const onto = atomMatrix(atom, atom.position, 1.012);  // (just outside the surface)
        for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
          for (let k = 0; k < 48; k++) {
            for (const [x, y] of [ELLIPSE[k], ELLIPSE[k + 1]]) {
              const point = [0, 0, 0];
              point[i] = x; point[j] = y;
              outlines.push(new THREE.Vector3(...point).applyMatrix4(onto));
            }
          }
        }
      });
      mesh.userData.atoms = members;  // for hovering and selecting
      mesh.userData.opaque = true;
      addOutline(mesh);
      content.add(mesh);
      const kind = magnetic === 'true' ? 'magnetic' : 'other';
      store[species][kind].push(mesh);
      if (shaded.length) {  // the octants, darker than the atom's colour, on both faces (a mirrored octant turns over)
        const dark = new THREE.Color().setRGB(...tone, THREE.SRGBColorSpace).multiplyScalar(0.5);
        const shade = new THREE.InstancedMesh(octant, own(new THREE.MeshPhongMaterial({ color: dark, shininess: 30, side: THREE.DoubleSide,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), shaded.length);
        shade.userData.opaque = true;
        shaded.forEach((atom, n) => shade.setMatrixAt(n, octantMatrix(atom)));
        content.add(shade);
        store[species][kind].push(shade);
      }
      if (outlines.length) {
        const lines = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(outlines)), own(new THREE.LineBasicMaterial({ color: 0x2b2b2b })));
        lines.userData.role = 'outline';
        content.add(lines);
        store[species][kind].push(lines);
      }
    }
  }

  // The distances from an atom of species A to the atoms of species B, nearest first, up to `limit` (Å), each with how
  // many B atoms an A atom has at it (on average over A's sites); distances within 0.01 Å are one shell.
  function pairShells(A, B, limit = 6, most = 6) {
    const reach = reciprocal.map(r => Math.ceil(limit * r.length()) + 1);  // cells to look through along a, b, c
    const from = sites.filter(site => site.species === A), to = sites.filter(site => site.species === B);
    const found = [];
    for (const p of from) for (const q of to) {
      for (let i = -reach[0]; i <= reach[0]; i++) for (let j = -reach[1]; j <= reach[1]; j++) for (let k = -reach[2]; k <= reach[2]; k++) {
        const d = cartesian([q.frac[0] - p.frac[0] + i, q.frac[1] - p.frac[1] + j, q.frac[2] - p.frac[2] + k]).length();
        if (d > 1e-3 && d <= limit) found.push(d);
      }
    }
    found.sort((x, y) => x - y);
    const shells = [];
    for (const d of found) {
      const last = shells[shells.length - 1];
      if (last && d - last.max < 0.01) { last.count += 1; last.max = d; last.sum += d; }
      else shells.push({ count: 1, max: d, sum: d });
    }
    return shells.slice(0, most).map(({ count, sum }) => ({ distance: sum / count, count: count / from.length }));
  }

  // The crystal's symmetry elements in the cells shown (src/symmetry/geometry.js), drawn as International Tables draw
  // them: each axis a thin line, capped at both ends by its symbol lying across it (so that, seen down the axis, it is
  // the symbol of ITA's diagrams): 2 a lens, 3 a triangle, 4 a square, 6 a hexagon, filled; a screw's with tails at its
  // corners, turning one way (n_k, k < n/2) or the other (k > n/2), or both (k = n/2); n/m with an open circle inside;
  // 3̄ a triangle with an open circle, 4̄ an open square with a lens, 6̄ an open hexagon with a triangle. Mirror planes
  // faint, edged solid; glide planes edged dashed. Inversion centres open circles.
  // A magnetic group's (the Symmetry page's switch on Magnetic: N22, the user's) as Litvin's tables draw them (2008,
  // Acta Cryst. A64, 419): the same symbols, black where an element is not coupled with time reversal, red where it
  // is; and with Lattice, the group's translations as arrows from its origin, an antitranslation red (his lattice
  // diagram's generating vectors).
  let elementsFound = null;  // the group's elements, once (they do not depend on the cells shown)
  let elementsRegime = data.symmetries?.magnetic ? 'magnetic' : 'crystal';  // whose: the Symmetry page's switch's
  const PRIMED_INK = SPATIAL;  // (Litvin's red, the viewer's)
  const glyphs = new Map();  // symbol -> texture
  function glyph(order, screw, centred, primed = false) {
    const key = `${order}:${screw}:${centred}:${primed}`;
    if (glyphs.has(key)) return glyphs.get(key);
    const size = 128, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const g = canvas.getContext('2d');
    const ink = primed ? `#${PRIMED_INK.toString(16).padStart(6, '0')}` : '#111111', paper = '#ffffff';
    g.translate(size / 2, size / 2);
    g.lineJoin = 'round';
    const polygon = (n, r, fill, line = 0) => {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + 2 * Math.PI * i / n;
        g[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), -r * Math.sin(a));
      }
      g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (line) { g.lineWidth = line; g.strokeStyle = ink; g.stroke(); }
    };
    const lens = (w, h, fill, line = 0) => {
      g.beginPath();
      g.moveTo(-w, 0);
      g.quadraticCurveTo(0, -h * 2, w, 0);
      g.quadraticCurveTo(0, h * 2, -w, 0);
      g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (line) { g.lineWidth = line; g.strokeStyle = ink; g.stroke(); }
    };
    const circle = r => { g.beginPath(); g.arc(0, 0, r, 0, 2 * Math.PI); g.fillStyle = paper; g.fill(); g.lineWidth = 4; g.strokeStyle = ink; g.stroke(); };
    // A screw's tails: a short hook at each corner, all one way (k < n/2: +1; k > n/2: −1), or both ways (k = n/2).
    const tails = (n, r, k) => {
      if (!k) return;
      const turn = 2 * k === n ? 0 : 2 * k < n ? 1 : -1;
      g.lineWidth = 7;
      g.strokeStyle = ink;
      g.lineCap = 'round';
      const corners = n === 2 ? [0, Math.PI] : [...Array(n).keys()].map(i => Math.PI / 2 + 2 * Math.PI * i / n);
      corners.forEach((a, i) => {
        const [x, y] = n === 2 ? [r * Math.cos(a), 0] : [r * Math.cos(a), -r * Math.sin(a)];
        const sense = turn || (i % 2 ? -1 : 1);
        const t = n === 2 ? [0, -sense] : [-Math.sin(a) * sense, -Math.cos(a) * sense];  // along the tangent
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + t[0] * 26 + x * 0.25, y + t[1] * 26 + y * 0.25, x + t[0] * 34, y + t[1] * 34);
        g.stroke();
      });
    };
    const R = 40;
    if (order === 2) { lens(R + 4, 20, ink); tails(2, R + 4, screw); }
    else if (order === 3) { polygon(3, R, ink); tails(3, R, screw); }
    else if (order === 4) { polygon(4, R, ink); tails(4, R, screw); }
    else if (order === 6) { polygon(6, R, ink); tails(6, R, screw); }
    else if (order === -3) { polygon(3, R + 4, ink); circle(11); }
    else if (order === -4) { polygon(4, R, paper, 6); lens(R * 0.6, 11, ink); }
    else if (order === -6) { polygon(6, R, paper, 6); polygon(3, R * 0.62, ink); }
    if (centred && order > 0) circle(11);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    glyphs.set(key, texture);
    return texture;
  }
  const glyphGeometry = new THREE.PlaneGeometry(1, 1);
  // A plane's edge from p to q, as International Tables draw a plane seen edge-on (Table 2.1.2.2): a mirror solid; a, b,
  // c and g dashed; n dash-dotted; e dash-double-dotted; d dash-dotted, an arrow on each dash pointing along the glide
  // for which its part across the edge (toward the viewer, as International Tables' diagrams look down the positive
  // axis) is positive. Segments' ends, Cartesian; lengths in Å.
  const PLANE_PATTERNS = { axial: [0.3, 0.15], n: [0.3, 0.09, 0.03, 0.09], d: [0.3, 0.09, 0.03, 0.09], e: [0.3, 0.08, 0.03, 0.08, 0.03, 0.08] };
  // (Each edge is walked toward the positive axes, its pattern in step with the origin's: an edge seen end-on over
  // its parallel partner, as a plane's top and bottom are, keeps its dashes over the other's.)
  const positive = v => (v.clone().applyMatrix3(toFractional).toArray().find(x => Math.abs(x) > 1e-6) ?? 0) >= 0;
  function patterned(p, q, plane, normal) {
    const pattern = PLANE_PATTERNS[plane.kind];
    if (!plane.glide || !pattern) return [p, q];
    if (!positive(q.clone().sub(p))) [p, q] = [q, p];
    const along = q.clone().sub(p);
    const length = along.length();
    along.normalize();
    const period = pattern.reduce((sum, x) => sum + x, 0);
    const phase = ((p.dot(along) % period) + period) % period;
    let sense = 0;  // d's arrows: +1 along the edge, −1 against it, 0 for none
    if (plane.kind === 'd') {
      const g = new THREE.Vector3(...plane.glideVector);
      const across = normal.clone().cross(along);  // the edge's partner in the plane, toward the positive axes
      if (!positive(across)) across.negate();
      const [ge, gf] = [g.dot(along), g.dot(across)];
      if (Math.abs(ge) > 1e-4 && Math.abs(gf) > 1e-4) sense = Math.sign(ge * gf);
    }
    const out = [];
    const point = t => p.clone().addScaledVector(along, t);
    for (let t = -phase, k = 0; t < length; t += pattern[k % pattern.length], k++) {
      const end = Math.min(t + pattern[k % pattern.length], length);
      if (k % 2 || end <= 0) continue;
      const start = Math.max(t, 0);
      out.push(point(start), point(end));
      if (sense && k % pattern.length === 0 && start === t && end - t > 0.2) {  // (an arrowhead at a whole dash's leading end, its barbs across the plane)
        const tip = point(sense > 0 ? end : start);
        const back = tip.clone().addScaledVector(along, -0.09 * sense);
        out.push(tip, back.clone().addScaledVector(normal, 0.05), tip, back.clone().addScaledVector(normal, -0.05));
      }
    }
    return out;
  }

  function drawElements() {
    const wanted = settings.elements;
    const group = (elementsRegime === 'magnetic' && data.symmetries?.magnetic) || data.symmetries?.crystal;
    if (!group || !(wanted.axes || wanted.planes || wanted.centres || wanted.lattice)) return;
    // (an antitranslation: a translation of the group's coupled with time reversal, {1′|t})
    const primedOf = i => Boolean(group.names[i]?.primed);
    if (!elementsFound) {
      // Every operation with every centring (the group's coset representatives carry none), a magnetic group's
      // anti-centrings too (each a prime more), and the group's translations near the origin, for the screws' periods
      // and the planes' lattices: the conventional cell's and its centrings' (a magnetic cell, as MnO's 2a, holds more
      // than its own edges: the crystal's are finer).
      const anti = group.translations.filter(primedOf).map(i => group.operations[i][1]);
      const shifts = [...group.centerings.map(c => [c, false]), ...anti.map(c => [c, true])];
      const operations = group.order.flat(2).flatMap(i => shifts.map(([c, primed]) => {
        const [W, tau] = group.operations[i];
        return { W, tau: [tau[0] + c[0], tau[1] + c[1], tau[2] + c[2]], primed: primedOf(i) !== primed };
      }));
      const translations = [];
      const [a_, b_, c_] = group.lattice;
      for (const c of group.centerings) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
        translations.push([0, 1, 2].map(n => c[n] + i * a_[n] + j * b_[n] + k * c_[n]));
      }
      elementsFound = symmetryElements(operations, translations, group.lattice, group.lattice);
    }
    // (in the cells drawn; in a slab, its own block, in its own frame)
    const block = bounded.slab ? elementsInBlock(elementsFound, bounded.edges.map(e => e.toArray()), bounded.ranges, group.lattice)
      : elementsInBlock(elementsFound, data.lattice, edgeBox(), group.lattice);
    // One direction only, as International Tables' diagrams show the axes along one direction of projection.
    if (wanted.along !== 'all') {
      const d = cartesian(wanted.along.split(',').map(Number)).normalize();
      block.axes = block.axes.filter(axis => Math.abs(new THREE.Vector3(...axis.direction).dot(d)) > 0.999);
    }
    const ink = 0x111111;
    const inkOf = element => (element.primed ? PRIMED_INK : ink);
    if (wanted.axes && block.axes.length) {
      for (const primed of [false, true]) {
        const these = block.axes.filter(axis => axis.primed === primed);
        if (!these.length) continue;
        const ends = these.flatMap(axis => axis.ends.map(p => new THREE.Vector3(...p)));
        const lines = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(ends)),
          own(new THREE.LineBasicMaterial({ color: primed ? PRIMED_INK : ink, transparent: true, opacity: 0.75 })));
        lines.userData.role = 'element';
        lines.userData.elements = these;  // (segment n: axis n, for the hover)
        content.add(lines);
      }
      const size = 0.55;  // Å, a symbol's width
      for (const axis of block.axes) {
        const material = own(new THREE.MeshBasicMaterial({ map: glyph(axis.order, axis.screw, axis.centred, axis.primed), transparent: true,
          side: THREE.DoubleSide, depthWrite: false, depthTest: false, alphaTest: 0.05 }));  // (over the atoms that sit on axes)
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis.direction));
        for (const end of axis.ends) {
          const cap = new THREE.Mesh(glyphGeometry, material);
          cap.position.set(...end);
          cap.quaternion.copy(turn);
          cap.scale.setScalar(size);
          cap.userData.role = 'element';
          cap.userData.element = axis;
          cap.renderOrder = 9;
          content.add(cap);
        }
      }
    }
    if (wanted.planes && block.planes.length) {
      for (const plane of block.planes) {
        const n = new THREE.Vector3(...plane.normal);
        const corners = plane.corners.map(p => new THREE.Vector3(...p));
        const middle = corners.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / corners.length);
        const u = corners[0].clone().sub(middle).normalize(), v = n.clone().cross(u);
        const around = corners.sort((p, q) => Math.atan2(p.clone().sub(middle).dot(v), p.clone().sub(middle).dot(u))
          - Math.atan2(q.clone().sub(middle).dot(v), q.clone().sub(middle).dot(u)));
        const faces = around.slice(1, -1).flatMap((p, k) => [around[0], p, around[k + 2]]);
        const sheet = new THREE.Mesh(own(new THREE.BufferGeometry().setFromPoints(faces)),
          own(new THREE.MeshBasicMaterial({ color: plane.primed ? PRIMED_INK : 0x8c8c8c, transparent: true, opacity: plane.primed ? 0.08 : 0.12, side: THREE.DoubleSide, depthWrite: false })));
        const segments = around.flatMap((p, k) => patterned(p, around[(k + 1) % around.length], plane, n));
        const outline = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(segments)),
          own(new THREE.LineBasicMaterial({ color: inkOf(plane), transparent: true, opacity: 0.8 })));
        sheet.userData.role = outline.userData.role = 'element';
        sheet.userData.element = plane;
        sheet.renderOrder = 4;
        content.add(sheet, outline);
      }
    }
    if (wanted.centres && block.centres.length) {
      const materials = [ink, PRIMED_INK].map(color => own(new THREE.SpriteMaterial({ map: ringTexture, color, transparent: true, depthWrite: false, depthTest: false })));
      for (const centre of block.centres) {
        const ring = new THREE.Sprite(materials[centre.primed ? 1 : 0]);
        ring.position.set(...centre.point);
        ring.scale.setScalar(0.32);
        ring.userData.role = 'element';
        ring.userData.element = centre;
        ring.renderOrder = 9;
        content.add(ring);
      }
    }
    // The lattice: each of the group's translations listed (the cell's edges, its centrings, a magnetic group's
    // antitranslations) an arrow from the group's origin, red where it is coupled with time reversal.
    if (wanted.lattice) {
      const from = new THREE.Vector3(...group.origin), along = new THREE.Vector3(0, 1, 0);
      const materials = [ink, PRIMED_INK].map(color => own(new THREE.MeshBasicMaterial({ color })));
      for (const i of group.translations) {
        const vector = new THREE.Vector3(...group.operations[i][1]), length = vector.length();
        if (length < 1e-6) continue;
        const primed = primedOf(i), direction = vector.clone().normalize();
        const turn = new THREE.Quaternion().setFromUnitVectors(along, direction);
        const head = Math.min(0.3, 0.4 * length), body = length - head;
        const element = { kind: 'translation', primed, operations: [{ W: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], tau: vector.toArray(), primed }] };
        const shaft = new THREE.Mesh(stick, materials[primed ? 1 : 0]);
        shaft.position.copy(from).addScaledVector(direction, body / 2);
        shaft.scale.set(0.035, body, 0.035);
        const cone = new THREE.Mesh(headGeometry, materials[primed ? 1 : 0]);
        cone.position.copy(from).addScaledVector(direction, body + head / 2);
        cone.scale.set(0.5, head, 0.5);
        for (const mesh of [shaft, cone]) {
          mesh.quaternion.copy(turn);
          mesh.userData.role = 'element';
          mesh.userData.element = element;
          mesh.renderOrder = 9;
          content.add(mesh);
        }
      }
    }
  }

  function build() {
    builds++;  // (a Drawing previewed: drawn again)
    if (operation) stopOperation(true);
    retired.push(...owned);  // (let go once the new build is drawn: paint())
    owned.length = 0;
    wideMaterials.clear();
    // (an instanced mesh's own buffers, its places and colours: freed by the mesh's dispose alone, not with its geometry)
    content.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
    content.clear();
    pies = [];
    shapeCache.clear();
    coordinate();
    bounded = boundary();

    // Atoms: every site at each of its places within the boundary (faces included): by default the cell, with copies
    // on the far faces of those on the near faces. A molecule's sites (A9) by molecule instead, always whole: every image
    // of it with an atom within the boundary, its atoms beyond the boundary too (the user's: every atom inside drawn,
    // none cut from what it is bonded to).
    const wholeMolecules = molecules.length > 0;
    atoms = [];
    for (const site of sites) {
      if (wholeMolecules && molecular.has(site.index)) continue;
      for (const [i, j, k] of shiftsWithin(site.frac)) {
        atoms.push({ site, species: site.species, cell: [i, j, k], magnetic: site.magnetic, occupancy: site.occupancy,
                     centre: isCentre(site.species),
                     moment: site.moment, position: cartesian([site.frac[0] + i, site.frac[1] + j, site.frac[2] + k]) });
      }
    }
    if (wholeMolecules) {
      for (const piece of molecules) {
        const images = new Map();  // the lattice shifts that put one of its atoms within the boundary (faces included)
        for (const index of piece.sites) {
          const f = sites[index].frac.map((v, axis) => v + bonded.offsetOf[index][axis]);
          for (const shift of shiftsWithin(f)) images.set(shift.join(), shift);
        }
        for (const [i, j, k] of images.values()) {
          for (const index of piece.sites) {
            const site = sites[index], cell = bonded.offsetOf[index].map((v, axis) => v + [i, j, k][axis]);
            atoms.push({ site, species: site.species, cell, magnetic: site.magnetic, occupancy: site.occupancy,
                         centre: isCentre(site.species), moment: site.moment,
                         position: cartesian(site.frac.map((v, axis) => v + cell[axis])) });
          }
        }
      }
    }
    // Each atom drawn by its site and cell (A9's bonds find their far ends so; the ligands beyond join them below).
    const atomKey = (index, cell) => `${index}:${cell.join()}`;
    const cellAt = (site, point) => point.clone().applyMatrix3(toFractional).toArray().map((v, axis) => Math.round(v - site.frac[axis]));
    const atomsAt = new Map(atoms.map(atom => [atomKey(atom.site.index, atom.cell), atom]));
    // Lone ligands (the user's, #153 CrCl₃: two Cl within the cell whose Cr are all beyond it; #168's O and F, its
    // cell's upper half): a ligand atom whose centres, and ions that stand apart bonded to it, all lie beyond the
    // boundary, bonded to nothing drawn, has those drawn beyond it, outer, the centres with their polyhedra, the ions
    // with their sticks, as what else is drawn beyond the boundary is (the polyhedra's ligands): with the polyhedra,
    // or the bonds beyond the cells.
    const centresOf = new Map();  // a ligand's site: its centres' sites, and the offsets from them to it
    for (const site of sites) for (const { ligand, offset } of site.neighbours ?? []) {
      if (!centresOf.has(ligand.index)) centresOf.set(ligand.index, []);
      centresOf.get(ligand.index).push({ site, offset });
    }
    const outerCentres = [];
    for (const atom of [...atoms]) {
      if (atom.centre || !ligandish[atom.species] || molecular.has(atom.site.index)) continue;
      const centres = (centresOf.get(atom.site.index) ?? []).map(({ site, offset }) => {
        const position = atom.position.clone().sub(offset);
        return { site, position, cell: cellAt(site, position), centre: true };
      });
      const ions = bonded.neighbours[atom.site.index].filter(({ j, distance }) => apart.has(sites[j].species) && stickable(atom.species, sites[j].species) && near(atom.species, sites[j].species, distance))
        .map(({ j, shift }) => { const cell = atom.cell.map((v, k) => v + shift[k]); return { site: sites[j], cell, position: cartesian(sites[j].frac.map((v, k) => v + cell[k])), centre: false }; });
      const holders = [...centres, ...ions];
      if (!holders.length || holders.some(({ site, cell }) => atomsAt.has(atomKey(site.index, cell)))) continue;
      if (bonded.neighbours[atom.site.index].some(({ j, shift }) => atomsAt.has(atomKey(j, atom.cell.map((v, k) => v + shift[k]))))) continue;
      for (const { site, position, cell, centre: isCentre } of holders) {
        const key = atomKey(site.index, cell);
        if (atomsAt.has(key)) continue;
        const centre = { site, species: site.species, cell, magnetic: site.magnetic, occupancy: site.occupancy, centre: isCentre,
                         moment: site.moment, position, outer: true };
        atoms.push(centre);
        outerCentres.push(centre);
        atomsAt.set(key, centre);
      }
    }
    meshes = data.species.map(() => ({ magnetic: [], other: [] }));
    [ball, rod] = atoms.length > MANY ? [coarseSphere, coarseStick] : [sphereFor(atoms.length), stick];
    addSpheres(atoms.filter(atom => !atom.outer && shownAtom(atom)), meshes);
    const outerMeshes = data.species.map(() => ({ magnetic: [], other: [] }));
    addSpheres(outerCentres.filter(shownAtom), outerMeshes);
    outerMeshes.forEach((list, species) => [...list.magnetic, ...list.other].forEach(mesh => {
      mesh.userData.outer = true;
      meshes[species][list.magnetic.includes(mesh) ? 'magnetic' : 'other'].push(mesh);
    }));

    // Moments: arrows centred on their atoms. Each reaches past its atom far enough to show its whole head,
    // however small the moment; beyond that, its length grows linearly with |m| (scaled by the sidebar), and
    // the longest stays shorter than the distance between neighbouring magnetic atoms.
    const tips = [];
    const moments = atoms.filter(atom => atom.magnetic && atom.moment.length() > 1e-6);
    const largest = Math.max(0, ...moments.map(atom => atom.moment.length()));
    const headLength = HEAD * settings.headScale * settings.headLength;  // the arrowheads (Head Size, Head Length) and tails (Tail Width) scaled
    const least = 2 * magneticRadius() * settings.atomScale + 2 * (headLength + 0.1);
    const edges = [a, b, c].map(v => v.length());
    const most = Math.max(least + 0.3, Math.min(0.8 * nearest, least + 1.8, 0.5 * Math.min(...edges) + least));
    // The pictures of Γ_perm's, Γ_mag's and Γ_disp's parts: three fifths of the longest moment's (the user's: they were too long),
    // never shorter than an arrow that shows its whole head past its atom.
    pictureArrow = Math.max(least, 0.6 * (least + (most - least) * settings.arrowScale));
    const axis = data.spin?.axis ? new THREE.Vector3(...data.spin.axis) : null;
    for (const [list, beyondIt] of [[moments.filter(atom => !atom.outer && shownAtom(atom)), false], [moments.filter(atom => atom.outer && shownAtom(atom)), true]]) data.species.forEach((_, species) => {
      const own_ = list.filter(atom => atom.species === species);
      if (!own_.length) return;
      // Each arrow in its own colour (drawnArrowColour: its atom's own, its sublattice's while Show Sublattices colours
      // them, or its spin axes' past six classes, its site's, its species', the Moments group's), one mesh to a species.
      const groups = [[null, own_]];
      const look = arrowOf(data.species[species]), ownHead = HEAD * look.head * look.length;  // (its own head and tail, or the group's)
      for (const [colour, members] of groups) {
        if (!members.length) continue;
        const material = own(finished({ color: colour ?? 0xffffff }, settings.arrowSpecular, settings.arrowShininess, settings.arrowMetal, settings.arrowClearcoat));
        const [shaftShape, headShape] = arrowShapes(moments.length);
        const shaft = new THREE.InstancedMesh(shaftShape, material, members.length);
        const head = new THREE.InstancedMesh(headShape, material, members.length);
        shaft.userData.opaque = head.userData.opaque = true;
        shaft.userData.role = head.userData.role = 'arrow';
        members.forEach((atom, n) => {
          const length = settings.arrowPerMoment ? settings.arrowPerMoment * atom.moment.length()
            : least + (most - least) * settings.arrowScale * atom.moment.length() / largest;
          atom.arrow = length;  // for the Symmetry page's copy
          const direction = atom.moment.clone().normalize();
          // (through its atom, its middle there; or from it, its tail there: Pivot)
          const start = settings.arrowPivot === 'tail' ? atom.position.clone() : atom.position.clone().addScaledVector(direction, -length / 2);
          tips.push(start, start.clone().addScaledVector(direction, length));
          const turn = new THREE.Quaternion().setFromUnitVectors(up, direction);
          const shaftLength = length - ownHead;
          const [w, h] = [look.shaft, look.head];
          shaft.setMatrixAt(n, matrix.compose(start.clone().addScaledVector(direction, shaftLength / 2), turn, new THREE.Vector3(w, shaftLength, w)));
          head.setMatrixAt(n, matrix.compose(start.clone().addScaledVector(direction, shaftLength + ownHead / 2), turn, new THREE.Vector3(h, ownHead, h)));
          if (colour === null) { const tint = drawnArrowColour(atom.site, atom.position, atom.moment); shaft.setColorAt(n, tint); head.setColorAt(n, tint); }
        });
        shaft.userData.atoms = head.userData.atoms = members;  // hovering an arrow names its atom
        shaft.userData.outer = head.userData.outer = beyondIt;  // (an outer centre's: shown as it is)
        addOutline(shaft);  // (the arrows outlined too: the user's, 5 December, "Be nice if the moments had outlines")
        addOutline(head);
        content.add(shaft, head);
        meshes[species].magnetic.push(shaft, head);
      }
      if (data.spin?.geometry === 'coplanar') {  // a faint disk in the plane of the moments at each atom
        // The plane belongs to the whole order, not to one ion: gray and black, like the arrows.
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.clone().normalize());
        const size = new THREE.Vector3(0.46 * most, 0.46 * most, 1);
        const disk = new THREE.InstancedMesh(diskGeometry, own(new THREE.MeshBasicMaterial({ color: 0x8c8c8c, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })), own_.length);
        const rim = new THREE.InstancedMesh(rimGeometry, own(new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })), own_.length);
        disk.userData.role = 'disk';
        rim.userData.role = 'rim';
        own_.forEach((atom, n) => {
          disk.setMatrixAt(n, matrix.compose(atom.position, turn, size));
          rim.setMatrixAt(n, matrix.compose(atom.position, turn, size));
        });
        disk.userData.outer = rim.userData.outer = beyondIt;
        content.add(disk, rim);
        meshes[species].magnetic.push(disk, rim);
      }
    });

    // Each centre's ligands; those outside the cells shown are drawn as atoms with the polyhedra (which are
    // always complete), and with the ions' bonds when those reach beyond the cells (Bonds, Ion–Ligand, Outside).
    const beyond = new Map();  // rounded position -> atom
    // (the sets' polyhedra, polyhedraRules: a centre whose set has Outside off, with a ligand beyond the boundary, has
    // no polyhedron and fetches none; an atom an earlier polyhedron of theirs has for a vertex is no centre)
    const setRules = polyhedraRules(), setCentres = new Set(setRules.map(rule => rule.centre));
    const insideOnly = new Set(setRules.filter(rule => rule.inside).map(rule => rule.centre));
    const vertexOf = new Set(), positionKey = p => [p.x, p.y, p.z].map(v => v.toFixed(3)).join();
    for (const atom of atoms) atom.neighbours = [];
    for (const atom of atoms.filter(atom => atom.centre)) {
      atom.neighbours = atom.site.neighbours.map(({ offset, ligand, distance }) => {
        const point = atom.position.clone().add(offset);
        return { point, ligand, distance, inside: atomsAt.has(atomKey(ligand.index, cellAt(ligand, point))) };  // (drawn already)
      });
      if (insideOnly.has(atom.species) && atom.neighbours.some(({ inside }) => !inside)) { atom.neighbours = []; continue; }
      if (setCentres.has(atom.species)) {
        if (vertexOf.has(positionKey(atom.position))) { atom.neighbours = []; continue; }
        if (atom.neighbours.length >= 3) for (const { point } of atom.neighbours) vertexOf.add(positionKey(point));
      }
      atom.shape = atom.site.shape;
      if (atom.neighbours.length < 2) continue;
      for (const { point, ligand, inside } of atom.neighbours) {
        tips.push(point);  // the view is fitted to include them
        if (inside) continue;
        const key = [point.x, point.y, point.z].map(v => v.toFixed(3)).join(',');
        if (!beyond.has(key)) {
          beyond.set(key, { site: ligand, species: ligand.species, cell: null, position: point, moment: new THREE.Vector3(),
                            magnetic: false, centre: false, neighbours: [], occupancy: ligand.occupancy });
        }
      }
    }

    // An ion that stands apart (its bonds to its ligands sticks): those ligands beyond the boundary drawn too, as a
    // polyhedron's are (the user's: #138 AuI's –I–Au–I– chains in pieces at the cell's faces).
    for (const atom of atoms.filter(atom => apart.has(atom.species))) {
      for (const { j, shift, distance } of bonded.neighbours[atom.site.index]) {
        const other = sites[j];
        if (!ligandish[other.species] || !stickable(atom.species, other.species) || !near(atom.species, other.species, distance)) continue;
        const cell = atom.cell.map((v, k) => v + shift[k]);
        if (atomsAt.has(atomKey(j, cell))) continue;
        const position = cartesian(other.frac.map((v, k) => v + cell[k]));
        const key = [position.x, position.y, position.z].map(v => v.toFixed(3)).join(',');
        tips.push(position);
        if (!beyond.has(key)) {
          beyond.set(key, { site: other, species: other.species, cell: null, position, moment: new THREE.Vector3(),
                            magnetic: false, centre: false, neighbours: [], occupancy: other.occupancy });
        }
      }
    }

    // An atom drawn beyond the boundary brings its covalent group whole, as a molecule is drawn whole (the user's, #164
    // portlandite: each CaO₆ completed beyond the cell, its O there without the H bonded to it; a hydrate's waters so):
    // the atoms joined to it by sticks through no cation (OH, H₂O, NH₄), so never a polyhedron's centre (a carbonate's
    // O beyond stays alone: its C would bring a polyhedron more beyond the cell). A group larger than GROUP atoms (a
    // framework's linker) brings only the H bonded to the atom itself. Their hydrogen bonds reach the atoms drawn alone.
    const GROUP = 5;
    const hydrogen = species => ['H', 'D'].includes(elementsOf(data.species[species])[0]) && elementsOf(data.species[species]).length === 1;
    for (const atom of [...beyond.values()]) {
      const start = { index: atom.site.index, cell: cellAt(atom.site, atom.position) };
      const found = new Map([[atomKey(start.index, start.cell), start]]);
      const joined = ({ index, cell }) => bonded.neighbours[index]
        .filter(({ j, distance }) => !cation[sites[j].species] && stickable(sites[index].species, sites[j].species) && near(sites[index].species, sites[j].species, distance))
        .map(({ j, shift }) => ({ index: j, cell: cell.map((v, axis) => v + shift[axis]) }));
      for (const queue = [start]; queue.length && found.size <= GROUP;) {
        for (const next of joined(queue.shift())) {
          const key = atomKey(next.index, next.cell);
          if (!found.has(key)) { found.set(key, next); queue.push(next); }
        }
      }
      const members = found.size <= GROUP ? [...found.values()].slice(1) : joined(start).filter(({ index }) => hydrogen(sites[index].species));
      for (const { index, cell } of members) {
        if (atomsAt.has(atomKey(index, cell))) continue;
        const position = cartesian(sites[index].frac.map((v, axis) => v + cell[axis]));
        const key = [position.x, position.y, position.z].map(v => v.toFixed(3)).join(',');
        if (beyond.has(key)) continue;
        tips.push(position);
        beyond.set(key, { site: sites[index], species: sites[index].species, cell: null, position, moment: new THREE.Vector3(),
                          magnetic: false, centre: false, neighbours: [], occupancy: sites[index].occupancy, grouped: true });
      }
    }

    // Coordination polyhedra (VESTA's style): the hull of the ligands as a pale, translucent solid in the ion's
    // colour with a slight sheen and soft edges; a flat polygon when the ligands lie in a plane (square planar). A
    // centre outside its ligands' hull (by more than APEX), a lone pair's ion, is the polyhedron's apex (the user's:
    // #161 proustite's AsS₃ a triangle with its As above it, #129 litharge's Pb above a square of O; now pyramids).
    polyhedra = data.species.map(() => []);
    polyhedraCount = 0;
    const inside = new Set(polyhedraRules().filter(rule => rule.inside).map(rule => rule.centre));  // (Outside off: above)
    // (a species' centres by a colour of their own (A38: a site's, an atom's), each such set's polyhedra in it, where the
    // species' polyhedra have no colour of their own)
    const solidsOf = (name, species, centres, ownHex) => {
      const faces = [], lines = [], owners = [];  // owners: each triangle's centre atom, for the hover
      let last = null;
      const claim = () => { while (owners.length < faces.length / 3) owners.push(last); };  // (the last atom's triangles)
      for (const atom of centres) {
        claim();
        last = atom;
        let points = atom.neighbours.map(({ point }) => point);
        if (points.length < 3 || (inside.has(species) && !points.every(withinBounds))) continue;
        polyhedraCount++;
        let [offPlane, normal] = flatness(points);
        if (offPlane === Infinity) continue;
        if (outsideHull(points, atom.position, offPlane < 0.1 || points.length === 3 ? normal : null)) {
          points = [...points, atom.position];
          [offPlane, normal] = flatness(points);
        }
        if (points.length === 3 || offPlane < 0.1) {
          const [f, e] = polygon(points, normal);
          faces.push(...f);
          lines.push(...e);
          continue;
        }
        try {
          const hull = new ConvexGeometry(points);
          const corners = hull.getAttribute('position');
          for (let n = 0; n < corners.count; n++) faces.push(new THREE.Vector3().fromBufferAttribute(corners, n));
          const edgeGeometry = new THREE.EdgesGeometry(hull, 1);  // not the diagonals of flat faces
          const ends = edgeGeometry.getAttribute('position');
          for (let n = 0; n < ends.count; n++) lines.push(new THREE.Vector3().fromBufferAttribute(ends, n));
          hull.dispose();
          edgeGeometry.dispose();
        } catch (error) {
          continue;  // a degenerate set of ligands: no polyhedron
        }
      }
      claim();
      if (!faces.length) return;
      const color = new THREE.Color().setRGB(...(ownHex ? rgbOf(ownHex) : polyhedronColourOf(name)), THREE.SRGBColorSpace);
      const surface = own(new THREE.BufferGeometry().setFromPoints(faces));
      surface.computeVertexNormals();
      // Flat, glossy faces that reflect the studio and the lights; the far faces drawn first, then the near
      // ones over them, so that each polyhedron reads as one translucent solid.
      // (their gloss, Shininess g: as rough as 0.6 (1 − g), coated as g; 0.5 vista's own, 0.3 and 0.5 as before)
      const gloss = polyhedronShininessOf(name), opacity = polyhedronOpacityOf(name);
      const glossy = side_ => own(new THREE.MeshPhysicalMaterial({
        color: color.clone().lerp(new THREE.Color(0xffffff), 0.35), roughness: 0.6 * (1 - gloss), metalness: 0, clearcoat: gloss,
        clearcoatRoughness: 0.36 * (1 - gloss), ...reflecting(), envMapIntensity: glow(), flatShading: true,
        transparent: true, opacity, side: side_, depthWrite: false,
      }));
      // (Glass: one solid, both its sides drawn by three.js (the far ones first), whole whatever their Opacity, which
      // tints it instead (showPolyhedronOpacity); writing no depth, so that the edges behind show through it; the back
      // mesh kept, drawing nothing)
      const glassy = () => own(new THREE.MeshPhysicalMaterial({
        color: glassTint(color, opacity), metalness: 0, roughness: 0.1 * (1 - gloss), ...GLASS, ...reflecting(), envMapIntensity: glow(),
        flatShading: true, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false,
      }));
      const back = new THREE.Mesh(surface, settings.glass ? own(new THREE.MeshBasicMaterial({ visible: false })) : glossy(THREE.BackSide));
      const front = new THREE.Mesh(surface, settings.glass ? glassy() : glossy(THREE.FrontSide));
      if (settings.glass) Object.assign(front.userData, { glass: true, colour: color });
      front.userData.owners = owners;
      back.userData.faces = front.userData.faces = true;
      back.renderOrder = 1;
      front.renderOrder = 2;
      // (their edges: their own width and colour, or the group's; by default a pixel wide, their faces' colour, darker)
      const edge = edgeColourOf(name);
      const edges = lineSegments(lines, { color: edge ? new THREE.Color(edge) : color.clone().multiplyScalar(0.85), width: edgeWidthOf(name), transparent: true, opacity: edgeOpacityOf(name) });
      edges.renderOrder = 3;
      edges.userData.edges = true;
      for (const object of [back, front, edges]) object.userData.full = object.material.opacity;
      content.add(back, front, edges);
      polyhedra[species].push(back, front, edges);
    };
    data.species.forEach((name, species) => {
      const sets = new Map();
      for (const atom of atoms.filter(atom => atom.centre && atom.species === species && shownAtom(atom) && !hidden.has(polyhedronHideKey(atom)))) {
        const key = settings.species[name]?.polyhedron ? '' : ownAtomColour(atom.site, atom.position) ?? '';
        if (!sets.has(key)) sets.set(key, []);
        sets.get(key).push(atom);
      }
      for (const [ownHex, centres] of sets) solidsOf(name, species, centres, ownHex);
    });

    outside = data.species.map(() => ({ magnetic: [], other: [] }));
    extra = [...beyond.values()];
    addSpheres(extra.filter(shownAtom), outside);
    const drawnAt = new Map(atomsAt);  // (and the ligands beyond)
    for (const atom of extra) drawnAt.set(atomKey(atom.site.index, cellAt(atom.site, atom.position)), atom);
    const cellOf = atom => atom.cell ?? cellAt(atom.site, atom.position);

    // Sticks for bonds [from, to] from atoms of species a to atoms of species b, by Colour: Gray; Species, in b's colour
    // (the ligand's, for the ions' bonds), lightened; or Half, in halves, each in its own atom's colour, as VESTA draws
    // them (MnF₂'s, its Mn half 0.77 of Mn's colour and its F half 0.77 of F's, as shaded as the atoms: not lightened).
    // Filed under a, with b noted, so that hiding either species hides them. who: each bond's two
    // atoms (a ligand's: its site and point), for the hover's card. As the pair's bonds are (bondLook: their own, else
    // the Bonds group's): their thickness, colour (a set's own first), style (solid; dashed, dashes as long as two
    // thicknesses and at least DASH, as many gaps; dotted, a ball every two thicknesses), and finish.
    const tint = species => new THREE.Color().setRGB(...colourOf(data.species[species]), THREE.SRGBColorSpace);
    const addSticks = (ends, a, b, extra = {}, who = [], own_ = null, classKey = null) => {  // (own_: a set's own colour, or way: Gray, Species, Half)
      if (hidden.size && who.length) {  // (the bonds hidden alone left out)
        const keep = who.map(pair => !Array.isArray(pair) || !hidden.has(bondHideKey(...pair)));
        [ends, who] = [ends.filter((_, n) => keep[n]), who.filter((_, n) => keep[n])];
        if (!ends.length) return;
      }
      // (where a class of these has its own look (A33), each such class drawn apart, in its own; the rest together)
      if (classKey === null && who.length && Object.keys(settings.bondClasses).length) {
        const keys = who.map(pair => (Array.isArray(pair) ? bondClassOf(bondBetween(...pair)) : null)).map(key => (key && settings.bondClasses[key] ? key : ''));
        if (keys.some(Boolean)) {
          for (const key of new Set(keys)) {
            const members = keys.flatMap((other, n) => (other === key ? [n] : []));
            addSticks(members.map(n => ends[n]), a, b, extra, members.map(n => who[n]), own_, key);
          }
          return;
        }
      }
      const look = bondLook(a, b, classKey || null), colour = look.classColour ?? own_ ?? look.colour;
      const light = species => tint(species).lerp(new THREE.Color(0xffffff), 0.25);
      const way = colour && !isColour(colour) ? colour : settings.bondColour;
      const parts = isColour(colour) ? [[ends, new THREE.Color(colour)]] : way === 'half'
        ? [[ends.map(([from, to]) => [from, from.clone().lerp(to, 0.5)]), tint(a)], [ends.map(([from, to]) => [from.clone().lerp(to, 0.5), to]), tint(b)]]
        : [[ends, way === 'species' ? light(b) : new THREE.Color(0xc6c6c6)]];
      // (Half and Species in each end's own colour where its site or atom has one (A38): each bond's ends, its first
      // the one at `from`, by who; null where none has)
      const owned = !isColour(colour) && ['half', 'species'].includes(way) && who.length === ends.length ? ends.map(([from], n) => {
        const pair = who[n];
        if (!Array.isArray(pair)) return null;
        const [p, q] = pair[0].position.distanceToSquared(from) <= pair[1].position.distanceToSquared(from) ? pair : [pair[1], pair[0]];
        const mine = [ownAtomColour(p.site, p.position), ownAtomColour(q.site, q.position)];
        return mine.some(Boolean) ? mine : null;
      }) : [];
      const tintAt = owned.some(Boolean) ? (k, n) => {  // (the k-th part's colour for the n-th bond: Half's halves, Species' whole)
        const mine = owned[n]?.[way === 'half' ? k : 1];
        return mine ? (way === 'half' ? new THREE.Color(mine) : new THREE.Color(mine).lerp(new THREE.Color(0xffffff), 0.25)) : null;
      } : null;
      const radius = look.thickness / 2, dotted = look.style === 'dotted';
      for (const [k, [pieces, color]] of parts.entries()) {
        // (each piece as drawn: whole, or its dashes or dots, each with its bond's number)
        const drawn = [];
        pieces.forEach(([from, to], n) => {
          if (look.style === 'solid') { drawn.push([from, to, n]); return; }
          const along = to.clone().sub(from), length = along.length();
          const period = dotted ? 4 * radius : Math.max(2 * DASH, 8 * radius), count = Math.max(1, Math.round(length / period)), step = length / count;
          along.normalize();
          for (let m = 0; m < count; m++) {
            const middle = from.clone().addScaledVector(along, step * (m + 0.5)), half = dotted ? 0 : step / 4;
            drawn.push([middle.clone().addScaledVector(along, -half), middle.clone().addScaledVector(along, half), n]);
          }
        });
        const mesh = new THREE.InstancedMesh(dotted ? ball : rod, own(finished({ color: tintAt ? 0xffffff : color }, look.strength, look.sharpness, settings.bondMetal, settings.bondClearcoat)), drawn.length);
        Object.assign(mesh.userData, { opaque: true, ligand: b, who: who.length ? drawn.map(([, , n]) => who[n]) : who }, extra);
        addOutline(mesh);
        drawn.forEach(([from, to, bond], n) => {
          const along = to.clone().sub(from);
          if (tintAt) mesh.setColorAt(n, tintAt(k, bond) ?? color);
          if (dotted) { mesh.setMatrixAt(n, matrix.compose(from, unit, new THREE.Vector3().setScalar(1.25 * radius))); return; }
          const turn = new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize());
          mesh.setMatrixAt(n, matrix.compose(from.clone().addScaledVector(along, 0.5), turn, new THREE.Vector3(radius, along.length(), radius)));  // (the stick's radius is 1)
        });
        content.add(mesh);
        bonds[a].push(mesh);
      }
    };

    // Dashed bonds (A9: hydrogen bonds, mid grey, and short contacts, fainter): short thin sticks along each, about
    // DASH long with gaps between; who: each bond's (repeated for its dashes), for the hover's card.
    const addDashes = (ends, a, b, kind, who) => {
      if (hidden.size) {  // (those hidden alone left out)
        const keep = who.map(item => !hidden.has(bondHideKey(...endsOf(kind, item))));
        [ends, who] = [ends.filter((_, n) => keep[n]), who.filter((_, n) => keep[n])];
        if (!ends.length) return;
      }
      const pieces = [], owners = [];
      ends.forEach(([from, to], n) => {
        const along = to.clone().sub(from), length = along.length(), count = Math.max(1, Math.round(length / DASH_PERIOD));
        const step = length / count, dash = Math.min(DASH, 0.6 * step);
        along.normalize();
        for (let m = 0; m < count; m++) {
          const middle = from.clone().addScaledVector(along, step * (m + 0.5));
          pieces.push([middle.clone().addScaledVector(along, -dash / 2), middle.clone().addScaledVector(along, dash / 2)]);
          owners.push(who[n]);
        }
      });
      const width = (kind === 'hbond' ? 0.22 : 0.2) * settings.bondThickness / 2;  // (the user's: thin and light; thinner again)
      const mesh = new THREE.InstancedMesh(rod, own(new THREE.MeshPhongMaterial({ color: kind === 'hbond' ? 0x8c8c8c : 0xb4b4b4, shininess: 20 })), pieces.length);
      Object.assign(mesh.userData, { opaque: true, ligand: b, who: owners, kind });
      pieces.forEach(([from, to], n) => {
        const along = to.clone().sub(from);
        mesh.setMatrixAt(n, matrix.compose(from.clone().addScaledVector(along, 0.5), new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize()),
          new THREE.Vector3(width, along.length(), width)));
      });
      content.add(mesh);
      bonds[a].push(mesh);
    };

    // Bonds: thin sticks from each magnetic atom to its ligands; shown by the Bonds switch under the view (the sidebar's
    // Ion–Ligand). One mesh per ion species and ligand species (two, in halves), so that hiding either hides them.
    bonds = data.species.map(() => []);
    data.species.forEach((_, species) => {
      const byLigand = new Map();
      for (const atom of atoms.filter(atom => atom.centre && atom.species === species && atom.neighbours.length >= 2 && shownAtom(atom))) {
        for (const { point, ligand, inside } of atom.neighbours) {
          if (!inside && !settings.ligandBondsOutside) continue;  // (Ion–Ligand, Outside off)
          if (hidden.size && hidden.has(hideKey(ligand, point))) continue;  // (its ligand hidden by hand)
          if (!byLigand.has(ligand.species)) byLigand.set(ligand.species, { ends: [], who: [] });
          byLigand.get(ligand.species).ends.push([atom.position, point]);
          byLigand.get(ligand.species).who.push([atom, { site: ligand, species: ligand.species, position: point }]);
        }
      }
      for (const [ligand, { ends, who }] of byLigand) addSticks(ends, species, ligand, {}, who);
    });


    // The sidebar's further bonds: from the atoms shown of the set's first species to those of its second whose
    // distance is in the set's range, and, with the set's Outside, to the second species' atoms beyond the cells
    // drawn, which are then drawn with it. Coloured as every bond is (addSticks); shown by their own switch, not by
    // Bonds under the view, which is the ions' bonds to their ligands.
    const beyondCells = (species, distance) => {  // the atoms of a species outside the cells drawn, within `distance` of them
      const pad = reciprocal.map(r => Math.ceil(distance * r.length()));
      const found = [];
      for (const site of sites.filter(site => site.species === species)) {
        const [[a0, a1], [b0, b1], [c0, c1]] = bounded.box.map(([lo, hi], n) => [Math.floor(lo) - pad[n], Math.ceil(hi) + pad[n]]);
        for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) for (let k = c0; k < c1; k++) {
          const position = cartesian([site.frac[0] + i, site.frac[1] + j, site.frac[2] + k]);
          // (a lone ligand's centre or ion kept beyond the boundary, outer, is beyond it too: reached as any other there)
          const held = atomsAt.get(atomKey(site.index, [i, j, k]));
          if (!held || held.outer) found.push({ site, species, cell: [i, j, k], magnetic: site.magnetic, centre: false, neighbours: [], occupancy: site.occupancy, moment: site.moment, position });
        }
      }
      return found;
    };
    reachedAtoms = [];
    for (const set of settings.bondSets.filter(set => set.on)) {
      const ends = [], who = [], reached = new Set();  // reached: the atoms beyond the cells it reaches
      // (the atoms within the boundary: not those kept beyond it for a lone ligand, outer, which are shown with the
      // polyhedra alone. The user's, FeF₃'s (111) slab: two such Fe, their bond a stick with no atom at either end)
      const within = species => atoms.filter(atom => atom.species === species && !atom.outer && shownAtom(atom));
      const firsts = within(set.a), inside = within(set.b);
      const seconds = set.outside ? inside.concat(beyondCells(set.b, set.max).filter(shownAtom)) : inside;
      const cellOf = point => [point.x, point.y, point.z].map(v => Math.floor(v / set.max));
      const grid = new Map();
      seconds.forEach((atom, n) => {
        const key = cellOf(atom.position).join();
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(n);
      });
      firsts.forEach((atom, m) => {
        const [x, y, z] = cellOf(atom.position);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          for (const n of grid.get([x + i, y + j, z + k].join()) ?? []) {
            if (set.a === set.b && n <= m) continue;  // each pair once
            const d = atom.position.distanceTo(seconds[n].position);
            if (d >= set.min && d <= set.max && d > 1e-3 && (!set.orbit || set.orbit.has(bondKey(atom, seconds[n])))) {
              ends.push([atom.position, seconds[n].position]);
              who.push([atom, seconds[n]]);
              if (n >= inside.length) reached.add(seconds[n]);
            }
          }
        }
      });
      if (!ends.length) continue;
      addSticks(ends, set.a, set.b, { added: true }, who, set.colour);
      if (reached.size) {  // the atoms it reaches beyond the cells, shown and hidden with it
        reachedAtoms.push(...reached);
        const store = data.species.map(() => ({ magnetic: [], other: [] }));
        addSpheres([...reached].filter(shownAtom), store);
        for (const sphere of store.flatMap(({ magnetic, other }) => [...magnetic, ...other])) {
          Object.assign(sphere.userData, { added: true, ligand: set.b });
          bonds[set.a].push(sphere);
        }
      }
    }

    // Covalent bonds (A9; the user's: drawn unasked): between the atoms drawn that are bonded (src/analysis/bonding.js)
    // and stickable (not two cations, nor a cation and a ligand's element). Shown by Covalent; one mesh for each pair of
    // species, as the ions' bonds.
    const byPair = (map, a, b) => {
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (!map.has(key)) map.set(key, { a: Math.min(a, b), b: Math.max(a, b), ends: [], who: [] });
      return map.get(key);
    };
    const covalent = new Map();
    for (const atom of [...atoms, ...extra].filter(shownAtom)) {
      const cell = cellOf(atom), here = atomKey(atom.site.index, cell);
      for (const { j, shift, distance } of bonded.neighbours[atom.site.index]) {
        const there = atomKey(j, cell.map((v, axis) => v + shift[axis]));
        const other = drawnAt.get(there);
        if (!other || here > there || !stickable(atom.species, other.species) || !near(atom.species, other.species, distance) || !shownAtom(other)) continue;  // (each pair once)
        const [p, q] = atom.species <= other.species ? [atom, other] : [other, atom];
        const set = byPair(covalent, p.species, q.species);
        set.ends.push([p.position, q.position]);
        set.who.push([p, q]);
      }
    }
    for (const { a, b, ends, who } of covalent.values()) addSticks(ends, a, b, { kind: 'covalent' }, who);
    // Hydrogen bonds and short contacts (A9), dashed: from the atoms drawn to those drawn, H to its acceptor (its donor
    // noted, for the card), and between two molecules' atoms. Shown by Hydrogen and Contacts.
    const hbonds = new Map(), contacts = new Map(), acceptors = new Map();
    for (const atom of [...atoms, ...extra].filter(shownAtom)) {
      const cell = cellOf(atom), index = atom.site.index;
      for (const hb of hbondsFrom.get(index) ?? []) {
        // (its acceptor beyond the atoms drawn: drawn too, shown and hidden with the hydrogen bonds)
        const at = cell.map((v, axis) => v + hb.a.shift[axis]), key = atomKey(hb.a.site, at);
        let other = drawnAt.get(key) ?? acceptors.get(key);
        if (!other && atom.grouped) continue;  // (a group's H beyond the boundary: its bonds to the atoms drawn alone, no more brought)
        if (!other) {
          const site = sites[hb.a.site];
          other = { site, species: site.species, cell: at, magnetic: site.magnetic, centre: false, neighbours: [], occupancy: site.occupancy,
                    moment: site.moment, position: cartesian(site.frac.map((v, axis) => v + at[axis])) };
          acceptors.set(key, other);
        }
        if (!shownAtom(other)) continue;  // (its acceptor hidden by hand)
        const set = byPair(hbonds, atom.species, other.species);
        set.ends.push([atom.position, other.position]);
        const donor = sites[hb.d.site];
        set.who.push({ h: atom, a: other, d: { site: donor, species: donor.species, position: cartesian(donor.frac.map((v, axis) => v + cell[axis] + hb.d.shift[axis])) }, hb });
      }
      for (const contact of contactsFrom.get(index) ?? []) {
        const other = drawnAt.get(atomKey(contact.j, cell.map((v, axis) => v + contact.shift[axis])));
        if (!other || !shownAtom(other)) continue;
        const set = byPair(contacts, atom.species, other.species);
        set.ends.push([atom.position, other.position]);
        set.who.push({ p: atom, q: other, contact });
      }
    }
    for (const { a, b, ends, who } of hbonds.values()) addDashes(ends, a, b, 'hbond', who);
    if (acceptors.size) {
      reachedAtoms.push(...acceptors.values());  // (chosen, and found, as the sets' far atoms are)
      const store = data.species.map(() => ({ magnetic: [], other: [] }));
      addSpheres([...acceptors.values()].filter(shownAtom), store);
      store.forEach(({ magnetic, other }, species) => [...magnetic, ...other].forEach(sphere => {
        Object.assign(sphere.userData, { kind: 'hbond', ligand: species });
        bonds[species].push(sphere);
      }));
    }
    for (const { a, b, ends, who } of contacts.values()) addDashes(ends, a, b, 'contact', who);

    // Cell edges: the cells drawn, cut off by the boundary (edgeBox), their outline darker than the boundaries between
    // them, and the lines where the boundary cuts a cell (not its faces) dashed. Along each edge, lines where the box
    // starts and ends and at the whole cells' faces between.
    // A slab's (A5): its prism's twelve edges, and on its two faces the net of its plane's cells (the lines at the whole
    // numbers of its two lattice vectors); none through it, and none dashed as a cut (its faces are where they are set).
    const outer = [], inner = [], cuts = [];
    const whole = x => Math.abs(x - Math.round(x)) < 1e-9;
    const slabbed = Boolean(bounded.slab);
    const cut = slabbed ? bounded.ranges : edgeBox();
    const placed = q => bounded.edges[0].clone().multiplyScalar(q[0]).add(bounded.edges[1].clone().multiplyScalar(q[1])).add(bounded.edges[2].clone().multiplyScalar(q[2]));
    const stops = ([lo, hi], between = true) => {  // the box's two ends, and the cells' faces between them
      const found = [lo];
      if (between) for (let n = Math.floor(lo) + 1; n < hi - 1e-9; n++) if (n > lo + 1e-9) found.push(n);
      if (hi > lo + 1e-9) found.push(hi);
      return found;
    };
    // (the box's twelve edges apart, each with the two faces it joins (axis, end), for Back Edges: dashed where both face
    // away from the eye, paint deciding as the view turns)
    const sides = new Map();  // 'i|j:end|k:end' -> { points, faces }
    for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
      const [js, ks] = [stops(cut[j], !(slabbed && j === 2)), stops(cut[k], !(slabbed && k === 2))];
      for (const u of js) for (const v of ks) {
        const from = [0, 0, 0], to = [0, 0, 0];
        [from[i], to[i]] = cut[i];
        from[j] = to[j] = u;
        from[k] = to[k] = v;
        const boundary = (u === js[0] || u === js[js.length - 1]) && (v === ks[0] || v === ks[ks.length - 1]);
        if (slabbed && i === 2 && !boundary) continue;
        const exact = slabbed || (whole(u) && whole(v));
        if (boundary && exact && settings.cellBack === 'dashed') {
          const faces = [[j, u === js[0] ? -1 : 1, u], [k, v === ks[0] ? -1 : 1, v]], key = `${i}|${faces.map(f => f.join()).join('|')}`;
          if (!sides.has(key)) sides.set(key, { points: [], faces });
          sides.get(key).points.push(placed(from), placed(to));
        } else (!exact ? cuts : boundary ? outer : inner).push(placed(from), placed(to));
      }
    }
    // (their colour and width: Unit Cells' own, else vista's greys, a pixel wide; the cells between lighter and thinner)
    const ink = settings.cellColour ? new THREE.Color(settings.cellColour) : new THREE.Color(0x5a5a5a);
    const pale = settings.cellColour ? ink.clone().lerp(new THREE.Color(0xffffff), 0.6) : new THREE.Color(0xc4c4c4);
    const width = settings.cellWidth, thin = Math.max(1, 0.6 * width), dashes = { dashSize: 0.16, gapSize: 0.12 };
    cellLines = outer.length ? [lineSegments(outer, { color: ink, width })] : [];
    if (inner.length) cellLines.push(lineSegments(inner, { color: pale, width: thin }));
    if (cuts.length) cellLines.push(lineSegments(cuts, { color: ink, width, dashed: dashes }));
    cellSides = [...sides.values()].map(({ points, faces }) => {
      const solid = lineSegments(points, { color: ink, width }), dashed = lineSegments(points, { color: ink, width: thin, dashed: dashes });
      cellLines.push(solid, dashed);
      return { solid, dashed, faces: faces.map(([axis, sign, at]) => ({ normal: bounded.reciprocal[axis].clone().multiplyScalar(sign).normalize(),
        point: bounded.edges[axis].clone().multiplyScalar(at) })) };  // (each face's outward normal, and a point of its plane)
    });
    content.add(...cellLines);
    // A slab's two faces, tinted (Faces), and its normal (Normal): an arrow through its middle, from under its lower face
    // to over its upper, named (hkl) at its head. Neither is chosen, nor in the way of what is.
    slabMarks = { faces: [], normal: [] };
    const slabEnds = [];  // (its arrow's two ends: the view takes them in)
    if (slabbed) {
      const [[u0, u1], [v0, v1], [s0, s1]] = bounded.ranges;
      for (const s of [s0, s1]) {
        const [p, q, r, t] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => placed([u, v, s]));
        const sheet = new THREE.Mesh(own(new THREE.BufferGeometry().setFromPoints([p, q, r, p, r, t])),
          own(new THREE.MeshBasicMaterial({ color: 0x8c8c8c, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })));
        sheet.raycast = () => {};
        sheet.renderOrder = 4;
        slabMarks.faces.push(sheet);
      }
      const unit = bounded.edges[2].clone().normalize(), over = Math.max(1.2, 0.18 * Math.min(bounded.edges[0].length() * (u1 - u0), bounded.edges[1].length() * (v1 - v0)));
      const [foot, tip] = [placed([(u0 + u1) / 2, (v0 + v1) / 2, s0]).addScaledVector(unit, -0.4 * over), placed([(u0 + u1) / 2, (v0 + v1) / 2, s1]).addScaledVector(unit, over)];
      const head = 0.3;  // Å: its head small, whatever the slab's size (the user's: "much smaller")
      slabEnds.push(foot, tip);
      const stem = lineSegments([foot, tip.clone().addScaledVector(unit, -head)], { color: 0x1b1b1b, width: Math.max(1.5, settings.cellWidth) });
      const cone = new THREE.Mesh(own(new THREE.ConeGeometry(0.3 * head, head, 20)), own(new THREE.MeshBasicMaterial({ color: 0x1b1b1b })));
      cone.position.copy(tip).addScaledVector(unit, -head / 2);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
      cone.raycast = () => {};
      const element = document.createElement('div');
      element.className = 'atom-label slab-name';
      element.innerHTML = `<span>(${bounded.slab.hkl.map(x => (x < 0 ? `${-x}\u0304` : `${x}`)).join('')})</span>`;
      const name = new CSS2DObject(element);
      name.position.copy(tip).addScaledVector(unit, 0.25 * over);
      slabMarks.normal.push(stem, cone, name);
      content.add(...slabMarks.faces, ...slabMarks.normal);
    }
    drawElements();
    crystalLines = [];
    if (data.crystal) {  // the crystal (G0) cell, where it differs from the file's: faint and dashed
      const [ca, cb, cc] = data.crystal.map(v => new THREE.Vector3(...v));
      const at = (i, j, k) => ca.clone().multiplyScalar(i).add(cb.clone().multiplyScalar(j)).add(cc.clone().multiplyScalar(k));
      const dashes = [];
      for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]]) {
        if (!i) dashes.push(at(i, j, k), at(1, j, k));
        if (!j) dashes.push(at(i, j, k), at(i, 1, k));
        if (!k) dashes.push(at(i, j, k), at(i, j, 1));
      }
      const crystalCell = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(dashes)),
        own(new THREE.LineDashedMaterial({ color: 0x9e9e9e, dashSize: 0.22, gapSize: 0.16 })));
      crystalCell.computeLineDistances();
      content.add(crystalCell);
      crystalLines = [crystalCell];
    }

    // Labels: each atom's element (Mn, or a shared site's (Cr0.5Mn0.5)), and with Numbers its site number too
    // (Mn1, F2, ...), when the sidebar asks: every atom drawn (the ligands beyond the cells too), or, where that is more
    // than LABELS_MAX, none, the box disabled and saying why (the user's: "Show all the labels or disable it"; #89's
    // 1136 atoms, none magnetic, had had none and the box on). Atoms hidden by hand are not counted.
    labels = [];
    const drawnAtoms = [...atoms, ...extra].filter(shownAtom);
    const labelled = drawnAtoms.length <= LABELS_MAX ? drawnAtoms : [];
    if (labelsInput) {
      labelsInput.disabled = drawnAtoms.length > LABELS_MAX;
      labelsInput.closest('label').title = labelsInput.disabled ? `${drawnAtoms.length} atoms: too many to label` : '';
    }
    // (each species' own, or Labels; at their size and in their colour, Label Size and Label Colour)
    const anyLabel = data.species.some(labelledOf);
    if (numbersInput) numbersInput.disabled = !anyLabel || drawnAtoms.length > LABELS_MAX;
    if (anyLabel) {
      for (const atom of labelled) {
        if (!atom.site.info || !labelledOf(data.species[atom.species])) continue;
        const element = document.createElement('div');
        element.className = 'atom-label';
        if (settings.labelSize !== 1) element.style.fontSize = `calc(var(--label) * ${settings.labelSize})`;
        if (settings.labelColour) element.style.color = settings.labelColour;
        element.innerHTML = `<span>${settings.numbers ? siteName(atom.site.index, false) : data.labels[atom.species]}</span>`;  // its name (Co1), or the species
        const label = new CSS2DObject(element);
        label.position.copy(atom.position);
        label.userData.species = atom.species;
        label.userData.atom = atom;
        label.userData.outside = extra.includes(atom) || Boolean(atom.outer);  // shown with the polyhedra or bonds, as its atom
        content.add(label);
        labels.push(label);
      }
    }

    // The view is fitted to the boundary (the edges lie within it) and what reaches past it.
    const corners = frameCorners(bounded);
    center = corners.reduce((sum, corner) => sum.add(corner), new THREE.Vector3()).multiplyScalar(1 / corners.length);
    reach = Math.max(...corners.map(p => p.distanceTo(center))) + 0.8;
    extent = [...corners, ...slabEnds, ...atoms.map(atom => atom.position), ...tips];
    shadowReach = [...extent, ...reachedAtoms.map(atom => atom.position)].reduce((most, point) => Math.max(most, point.distanceTo(center)), reach) + 0.5;
    ortho.far = perspective.far = 100 * reach;
    // The Floor (the user's: "a floor below the structure", its colour picked; "always below the lowest atom"): a matte
    // disc square to the view's up (what turning the view turns about), well under the lowest of all that is drawn
    // (each atom by its radius, the atoms reached beyond the cells, the arrows' tips, the cells' corners), placed again
    // whenever the up changes (placeFloor, as the view is drawn); out to the horizon (the user's: "off to infinity":
    // past all the view can show, Depth Fog fading it into the background as it goes); it takes the shadows and the
    // occlusion, is seen from above alone, and is never chosen.
    floorMesh = null;
    if (settings.floor) {
      floorMesh = new THREE.Mesh(own(new THREE.CircleGeometry(60 * reach, 96)), own(new THREE.MeshPhongMaterial({ color: settings.floorColour,
        specular: 0x000000, shininess: 1 })));
      floorMesh.userData.floor = true;
      floorMesh.raycast = () => {};
      content.add(floorMesh);
      floorUnder = [...atoms.filter(shownAtom), ...reachedAtoms.filter(shownAtom)].map(atom => [atom.position, atom.radius ?? 0])
        .concat(tips.map(tip => [tip, 0]), settings.cell ? corners.map(corner => [corner, 0]) : []);
      floorUp = null;
    }
    hasPolyhedra = polyhedra.some(list => list.length);
    hasBonds = bonds.some(list => list.some(mesh => !mesh.userData.added && !mesh.userData.kind));  // the ions' bonds to their ligands (the Bonds switch)
    switches();
    filter({ instant: true });
    showSelection();
    interactions?.rebuilt();
  }

  // Axis triad a, b, c in the lower-left corner, turning with the view (as in VESTA).
  const triad = new THREE.Scene();
  const triadCamera = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, -10, 10);
  const font = getComputedStyle(document.body).fontFamily;  // the page's: STIX Two Text, under KaTeX's name or its own
  const letters = [], triadArrows = [];  // each letter's drawing, done again once the font has come (or the background turns)
  for (const [label, vector] of [['a', a], ['b', b], ['c', c]]) {
    const direction = vector.clone().normalize();
    const arrow = new THREE.ArrowHelper(direction, new THREE.Vector3(), 1, 0x3a3a3a, 0.28, 0.14);
    triadArrows.push(arrow);
    triad.add(arrow);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    const letter = () => {
      context.clearRect(0, 0, 128, 128);
      context.font = `italic 100px ${font}`;
      context.fillStyle = darkBackground() ? '#eeeeee' : '#111111';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(label, 64, 60);
      texture.needsUpdate = true;
    };
    const texture = new THREE.CanvasTexture(canvas);
    letter();
    letters.push(letter);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
    sprite.scale.set(0.7, 0.7, 1);
    sprite.position.copy(direction).multiplyScalar(1.35);
    triad.add(sprite);
  }
  document.fonts.load(`italic 100px ${font}`, 'abc').then(() => { if (disposed) return; letters.forEach(letter => letter()); if (controls) render(); }, () => {});
  const TRIAD = 92;  // px

  // A small scene drawn in a corner of the stage (and of an image), turning with the view (find-gamma's cornerDrawing):
  // place(width, height) gives its square [x, y, size] from the top left (px).
  function cornerDrawing(view, reach, place) {
    const corner = new THREE.OrthographicCamera(-reach, reach, reach, -reach, -10, 10);
    const light = new THREE.DirectionalLight(0xffffff, 1.6);
    view.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2), light);
    const paintAt = (x, y, s, toward) => {
      corner.position.copy(toward).multiplyScalar(5);
      corner.up.copy(camera.up);
      corner.lookAt(0, 0, 0);
      light.position.copy(toward).add(camera.up.clone().multiplyScalar(0.6));
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.setViewport(x, y, s, s);
      renderer.render(view, corner);
      renderer.autoClear = true;
    };
    return {
      paint(width, height, toward) { const [x, y, s] = place(width, height); paintAt(x, height - y - s, s, toward); },
      covers(event) {  // the pointer over its sphere (a disc of radius 1 in the square)
        const box = stage.getBoundingClientRect(), [x, y, s] = place(stage.clientWidth, stage.clientHeight);
        return Math.hypot(event.clientX - box.left - x - s / 2, event.clientY - box.top - y - s / 2) < s / 2 / reach;
      },
      drawInto(context, width, height) {  // into an image, `width` × `height`, as on the stage, scaled
        const scale = width / shownSize()[0], [x, y, s] = place(...shownSize()).map(v => Math.round(v * scale));
        const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
        renderer.setSize(s, s, false);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        paintAt(0, 0, s, camera.position.clone().sub(controls.target).normalize());
        renderer.setClearColor(clear, alpha);
        context.drawImage(renderer.domElement, 0, 0, s, s, x, y, s, s);
      },
    };
  }
  const CORNER = 8;  // px, from the stage's edges
  const PREVIEWING = 26;  // px, End Preview's height and a little (a Drawing previewed: the common-origin view below it)
  // The key of a part of Γ_perm pictured in colours (find-gamma's colourKey, bc00cf2): a small sphere coloured as an
  // arrow pointing to each of its points would be (its components along the part's axes, G0's idealized x, y, z, in
  // the x̂, ŷ, ẑ pairs), in the top left corner; an arrow along each axis out of it, its name at the tip, set as the
  // texture spheres' labels are: the letter in bold italic, its hat over it and leaning with it, in a white halo.
  function colourKey(axes) {
    const view = new THREE.Scene();
    const geometry = new THREE.SphereGeometry(1, 72, 48);
    const position = geometry.getAttribute('position'), colours = new Float32Array(position.count * 3);
    const u = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      u.fromBufferAttribute(position, i);
      const colour = new THREE.Color().setRGB(...pairColour(axes.map(axis => u.dot(axis))), THREE.SRGBColorSpace);
      colours.set([colour.r, colour.g, colour.b], 3 * i);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    view.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true })));
    const drawn = [];
    axes.forEach((axis, i) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 128 });
      const context = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const symbol = 'xyz'[i];
      const letter = () => {
        const size = 80, baseline = 64 + 0.32 * size;
        context.clearRect(0, 0, 160, 128);
        context.font = `italic bold ${size}px ${font}`;
        const width = context.measureText(symbol).width;
        context.font = `normal bold ${size}px ${font}`;
        const hat = context.measureText('ˆ').width;
        const left = (160 - width) / 2;
        const pieces = [[symbol, `italic bold ${size}px ${font}`, left, baseline],
                        ['ˆ', `normal bold ${size}px ${font}`, left + (width - hat) / 2 + 0.08 * size, baseline - size * 0.02]];
        context.textAlign = 'left';
        context.textBaseline = 'alphabetic';
        context.lineJoin = 'round';
        context.lineWidth = 12;
        context.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        for (const [text, style, x, y] of pieces) { context.font = style; context.strokeText(text, x, y); }
        context.fillStyle = '#111111';
        for (const [text, style, x, y] of pieces) { context.font = style; context.fillText(text, x, y); }
        texture.needsUpdate = true;
      };
      letter();
      drawn.push(letter);
      view.add(new THREE.ArrowHelper(axis.clone().normalize(), new THREE.Vector3(), 1.55, 0x3a3a3a, 0.3, 0.15));
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
      sprite.scale.set(0.9, 0.72, 1);
      sprite.position.copy(axis).normalize().multiplyScalar(1.95);
      view.add(sprite);
    });
    Promise.all([`italic bold 80px ${font}`, `normal bold 80px ${font}`].map(style => document.fonts.load(style, 'xyzˆ')))
      .then(() => { if (disposed) return; drawn.forEach(letter => letter()); if (controls) render(); }, () => {});
    // (a phone's smaller and in the very corner, the user's: it covered part of the structure)
    return cornerDrawing(view, 2.35, () => (window.matchMedia('(max-width: 760px)').matches ? [0, 0, 88] : [CORNER, CORNER, 132]));
  }
  // A part's key, along its axes (the third x × y for a part of two dimensions): one for each part's axes, made once.
  let permKey = null;  // the key shown (showFocus sets it while a part of two or three dimensions is pictured)
  let refreshClasses = null;  // (the sublattices' key shown again, or put away, as the part's comes and goes: showClasses)
  const permKeys = new Map();
  const permKeyFor = part => {
    const key = JSON.stringify(part.axes);
    if (!permKeys.has(key)) {
      const [x, y] = part.axes.map(v => new THREE.Vector3(...v));
      const z = part.axes[2] ? new THREE.Vector3(...part.axes[2]) : new THREE.Vector3().crossVectors(x, y).normalize();
      permKeys.set(key, colourKey([x, y, z]));
    }
    return permKeys.get(key);
  };
  // The common-origin view (find-gamma's, eaddac0; Moments' Common Origin): every different moment of the cell, an
  // arrow for each, its tail at the centre of a sphere as large as the longest, in the stage's top right corner (72 to
  // 120 px), turning with the view. The sphere white, hiding the structure behind it, with its great circles in the
  // xy, yz and zx planes (the crystal's ideal frame, the x̂, ŷ, ẑ of the sublattices' key; the user's: a, b and c's
  // normals were at odd angles in a hexagonal cell) and an outline that stays as it is however the view turns (the
  // user's); the arrows coloured as the structure's are (Show Sublattices), else in ink.
  const origin = (() => {
    const moments = momentClasses.map(({ moment }) => moment);
    if (!moments.length) return null;
    const longest = Math.max(...moments.map(m => m.length()));
    const view = new THREE.Scene();
    view.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide })));
    for (const axis of spinAxes) {  // (each circle normal to one axis)
      const n = new THREE.Vector3(...axis).normalize();
      const u = new THREE.Vector3().crossVectors(n, Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).normalize();
      const v = new THREE.Vector3().crossVectors(n, u);
      const points = Array.from({ length: 97 }, (_, i) => u.clone().multiplyScalar(Math.cos(i * Math.PI / 48)).addScaledVector(v, Math.sin(i * Math.PI / 48)));
      view.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xb4b4b4 })));
    }
    // The outline: a circle of the sphere's radius, turned to face the eye before each drawing, over everything.
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 64), Math.sin(i * Math.PI / 64), 0))),
      new THREE.LineBasicMaterial({ color: 0x9a9a9a, depthTest: false }));
    outline.renderOrder = 1;
    view.add(outline);
    // The arrows, as the structure's (shaft and cone), their heads a sixth of the radius; a short one smaller whole.
    const material = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 30 });
    const shafts = new THREE.InstancedMesh(shaftGeometry, material, moments.length);
    const heads = new THREE.InstancedMesh(headGeometry, material, moments.length);
    const HEAD_LENGTH = 0.17;  // of the radius
    moments.forEach((m, n) => {
      const length = m.length() / longest, d = m.clone().normalize(), k = Math.min(1, length / (2 * HEAD_LENGTH));
      const turn = new THREE.Quaternion().setFromUnitVectors(up, d), head = HEAD_LENGTH * k, shaft = length - head;
      shafts.setMatrixAt(n, matrix.compose(d.clone().multiplyScalar(shaft / 2), turn, new THREE.Vector3(0.45 * k, shaft, 0.45 * k)));
      heads.setMatrixAt(n, matrix.compose(d.clone().multiplyScalar(shaft + head / 2), turn, new THREE.Vector3(0.32 * k, head, 0.32 * k)));
    });
    view.add(shafts, heads);
    const recolour = () => {
      moments.forEach((m, n) => {
        const colour = momentColour(m, n);
        shafts.setColorAt(n, colour);
        heads.setColorAt(n, colour);
      });
      shafts.instanceColor.needsUpdate = heads.instanceColor.needsUpdate = true;
    };
    recolour();
    const size = (width, height) => Math.round(Math.max(72, Math.min(120, 0.15 * Math.min(width, height))));  // px, square
    const drawing = cornerDrawing(view, 1.12, (width, height) => { const s = size(width, height); return [width - s - CORNER, CORNER + (previewing ? PREVIEWING : 0), s]; });  // (below End Preview, a Drawing previewed)
    return {
      ...drawing, recolour, shown: () => settings.origin,
      paint(width, height, toward) { outline.lookAt(toward); drawing.paint(width, height, toward); },
      drawInto(context, width, height) { outline.lookAt(camera.position.clone().sub(controls.target).normalize()); drawing.drawInto(context, width, height); },
    };
  })();

  // Cameras, views and controls; drawn only when something changes. Orthographic by default;
  // a slight fog fades what lies further back, as a depth cue.
  const FOV = 30;  // degrees, for the perspective view
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  const perspective = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  let camera = ortho;
  let previewing = null, builds = 0, filters = 0;  // (a Drawing previewed, below: drawn again as these change)
  let controls;
  let size = [1, 1];  // what is being drawn: the stage, or an image (CSS px)
  const shownSize = () => [stage.clientWidth, stage.clientHeight];
  let spinning = false;  // turning slowly about the vertical (the sidebar's Spin)
  let disposed = false;
  let marked = false;  // an operation's marks are shown (their labels are drawn with the site labels)
  function render() { if (!disposed) paint(); }
  // The view drawn: the whole stage, or (draw) one tile of a larger image, its size given, the triad only in the
  // tile at the image's bottom left and no HTML labels (draw writes them in).
  // A partly occupied site's sectors (segmentedSphere: round the sphere's own axis) turned to face the viewer, the first
  // from twelve o'clock and on clockwise: a pie chart from any side. Ellipsoids keep their own axes.
  const pieTurn = new THREE.Quaternion(), pieBasis = new THREE.Matrix4();
  function facePies() {
    if (!pies.length) return;
    camera.updateMatrixWorld();
    const [right, upward, toward] = [0, 1, 2].map(i => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, i).normalize());
    pieTurn.setFromRotationMatrix(pieBasis.makeBasis(upward, toward, right));
    for (const { mesh, members } of pies) {
      members.forEach((atom, n) => { if (!atom.ellipsoid) mesh.setMatrixAt(n, matrix.compose(atom.position, pieTurn, new THREE.Vector3().setScalar(atom.radius))); });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // An ellipsoid's shaded octant (ORTEP's): of its principal axes' eight, the one whose middle faces the eye in the
  // first view (directions.reset), signs s = sign(T⁻¹ t), T the matrix taking the unit sphere onto it, t toward that
  // viewer; and then the ellipsoid's own, turning with it as the view turns. (The user's: chosen anew for each view, it
  // jumped from octant to octant as the view turned.)
  function octantMatrix(atom) {
    const toward = directions.reset[0].clone().normalize().transformDirection(atom.ellipsoid.clone().invert());  // (its direction is enough)
    const signs = new THREE.Vector3(Math.sign(toward.x) || 1, Math.sign(toward.y) || 1, Math.sign(toward.z) || 1);
    return matrix.copy(atom.ellipsoid).scale(signs).setPosition(atom.position);
  }
  // The one light (Lighting): where it comes from, in the scene, from its direction in the view's frame or the crystal's;
  // and in the view's frame, whichever it is kept in (the Direction sphere shows that).
  const viewBasis = () => {
    camera.updateMatrixWorld();
    return [0, 1, 2].map(i => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, i).normalize());  // right, up, toward the eye
  };
  // The light's frame (x right, y up, z toward the eye; lightAxes, its turn in the scene): the view's while the light
  // turns with it; while it stays with the crystal, the view's as it was when it last turned with it (or as the file
  // first showed it). The light from all round has its sky above in it, as the Direction sphere draws it (the user's,
  // 30 October: "Fix it here"; three.js's sky light shone from the scene's +y before, not the view's up, c being +z:
  // MnF₂'s first view had its sky behind the crystal, a face toward the eye given 0.30 of the sky's white where the
  // sphere drew 0.63); and the studio (Reflections) is made in it.
  const lightAxes = new THREE.Quaternion();
  let lightFramed = false;
  function frameLight() {
    if (renderer.xr.isPresenting && lightFramed) return;  // (in the headset, kept: the light stays with the crystal there)
    if (settings.lightFrame === 'view' || !lightFramed) {
      camera.updateMatrixWorld();
      camera.getWorldQuaternion(lightAxes);
      lightFramed = true;
    }
    sky.position.set(0, 1, 0).applyQuaternion(lightAxes);
  }
  const skyInView = () => {  // (the sky's way in the view's frame: up while the light turns with the view)
    if (settings.lightFrame === 'view') return [0, 1, 0];
    if (!lightFramed) frameLight();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(lightAxes);
    return viewBasis().map(axis => up.dot(axis));
  };
  function lightFrom() {
    const d = settings.lightDirection;
    if (settings.lightFrame === 'crystal') return new THREE.Vector3(...d).normalize();
    const [right, upward, toward] = viewBasis();
    return right.multiplyScalar(d[0]).addScaledVector(upward, d[1]).addScaledVector(toward, d[2]).normalize();
  }
  function lightInView() {
    if (settings.lightFrame === 'view') return [...settings.lightDirection];
    const d = new THREE.Vector3(...settings.lightDirection);
    return viewBasis().map(axis => d.dot(axis));
  }
  // Shadows (Lighting): the light's box across, the sphere of all that is drawn (shadowReach); in depth, from the light
  // to past the structure, or on to the floor, as far as its shadows can land on it (the user's: "The shadows look
  // cutoff": CrI₃'s upper atoms' shadows fell past the box, 1.5 of the sphere's radius past its middle). Cast by what is
  // drawn solid (atoms, bonds, arrows, solid polyhedra), not by faces seen through or by lines, marks and outlines;
  // received by all that is lit.
  function castShadows() {
    const box = sun.shadow.camera, r = shadowReach;
    let far = 3.5 * r;
    if (floorMesh && floorUp) {
      const cos = lightFrom().dot(floorUp);  // (the light above the floor: its shadows land on it)
      if (cos > 0.02) far = Math.max(far, Math.min(60 * r, (sun.position.dot(floorUp) - floorMesh.position.dot(floorUp) + r * Math.sqrt(1 - cos * cos)) / cos + r));
    }
    if (box.right !== r || box.far !== far) {
      Object.assign(box, { left: -r, right: r, top: r, bottom: -r, near: 0.5 * r, far });
      box.updateProjectionMatrix();
    }
    // (Light Size: k, the penumbra's width in the map (its width 2r) for each unit of the map's depth (far − near))
    sun.shadow.radius = (box.far - box.near) * 2 * Math.tan(THREE.MathUtils.degToRad(settings.lightSize) / 2) / (2 * r);
    content.traverse(object => {
      const material = object.material;
      if (object.userData.floor) { object.receiveShadow = true; object.castShadow = false; return; }
      if (!object.isMesh || !material || material.isMeshBasicMaterial || material.isShaderMaterial) return;
      object.receiveShadow = true;
      object.castShadow = !(material.transmission > 0) && (!material.transparent || material.opacity > 0.5);  // (glass none)
    });
  }
  // Ambient occlusion (Lighting): creases and contacts darkened, three.js's GTAO, loaded when first wanted. The view is
  // drawn as ever, and then darkened by it (a quad multiplying the colour, the alpha kept: the picture otherwise as it
  // was; the pass's own way, drawing again through linear light, lightened what is seen through the polyhedra). Its
  // reach OCCLUSION Å; the polyhedra's faces seen through, lines and marks left out of what it measures. A large
  // image's tiles are drawn with a margin as wide as its reach (draw).
  const OCCLUSION = 1.2;  // Å
  let occlusion = null, occlusionLoading = null;
  function loadOcclusion() {
    occlusionLoading ??= Promise.all(['GTAOPass', 'Pass'].map(name => import(`three/addons/postprocessing/${name}.js`)))
      .then(([{ GTAOPass }, { FullScreenQuad }]) => {
        if (disposed) return;
        const gtao = new GTAOPass(scene, camera, 1, 1);
        gtao.output = GTAOPass.OUTPUT.Off;  // (worked out, not drawn: the quad does that)
        gtao.updateGtaoMaterial({ radius: OCCLUSION, thickness: 1, distanceExponent: 1, scale: 1, samples: 16 });
        const overrideVisibility = gtao.overrideVisibility.bind(gtao);
        gtao.overrideVisibility = () => {
          overrideVisibility();
          scene.traverse(object => {
            const material = object.material;
            if (object.isSprite || object.isLineSegments2 || object.isLine2 || (material && (material.isMeshBasicMaterial || material.transmission > 0 || (material.transparent && material.opacity <= 0.5)))) object.visible = false;
          });
        };
        // (the darkening, mix(1, AO, strength), brought to the sRGB the view is drawn in, multiplying its colour)
        const quad = new FullScreenQuad(new THREE.ShaderMaterial({
          uniforms: { tAO: { value: gtao.pdRenderTarget.texture }, strength: { value: 1 } },
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `uniform sampler2D tAO; uniform float strength; varying vec2 vUv;
            void main() { float f = mix(1.0, texture2D(tAO, vUv).r, strength); gl_FragColor = vec4(vec3(pow(f, 1.0 / 2.2)), 1.0); }`,
          blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false,
        }));
        occlusion = { gtao, quad, size: '' };
        render();
      })
      .catch(() => { occlusionLoading = null; });
    return occlusionLoading;
  }
  function occlude(w, h) {
    const { gtao, quad } = occlusion;
    if (gtao.camera !== camera) {
      gtao.camera = camera;
      gtao.gtaoMaterial.defines.PERSPECTIVE_CAMERA = camera.isPerspectiveCamera ? 1 : 0;
      gtao.gtaoMaterial.needsUpdate = true;
    }
    const ratio = renderer.getPixelRatio(), size = `${w} ${h} ${ratio}`;
    if (occlusion.size !== size) {
      gtao.setSize(Math.round(w * ratio), Math.round(h * ratio));
      occlusion.size = size;
    }
    gtao.render(renderer, null, null);
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, w, h);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    quad.material.uniforms.strength.value = settings.occlusion;
    quad.render(renderer);
    renderer.autoClear = autoClear;
  }
  // (the margin of an image's tiles for it: its reach in the image's pixels, and the denoising's, px)
  function occlusionMargin(height) {
    const span = camera.isPerspectiveCamera ? 2 * camera.position.distanceTo(controls.target) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom
      : (camera.top - camera.bottom) / camera.zoom;
    return Math.min(512, Math.ceil(1.5 * OCCLUSION * height / span) + 16);
  }
  function paint(tile = null) {
    if (!tile) previewing?.painted();  // (a Drawing previewed: drawn again once the view is still)
    facePies();
    const distance = camera.position.distanceTo(controls.target);
    fog.near = distance - reach;  // the near side of the cell: no fog
    fog.far = fog.near + (10 / 3) * reach / Math.max(settings.fog, 1e-3);  // the back of the cell three-fifths of the way to white at 1×
    const toward = camera.position.clone().sub(controls.target).normalize();
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(lightFrom(), 2 * shadowReach);
    sky.intensity = LIGHT * settings.brightness * settings.ambient;
    sun.intensity = LIGHT * settings.brightness * (1 - settings.ambient);
    sun.color.set(settings.lightColour);
    sky.color.set(settings.ambientColour);
    sky.groundColor.copy(sky.color).multiply(GROUND);
    frameLight();
    sun.castShadow = settings.shadows && !renderer.xr.isPresenting;
    if (floorMesh) placeFloor();
    if (sun.castShadow) castShadows();
    drawBall();
    if (settings.reflections === 'studio') freshenStudio();
    const [width, height] = size;
    const corner = Math.round(TRIAD * Math.max(1, Math.min(width / shownSize()[0], height / shownSize()[1])));
    const [w, h] = tile ? [tile.width, tile.height] : size;
    const scale = size[0] / Math.max(1, shownSize()[0]);  // (an image's to the stage's: its wide lines as wide, in proportion)
    for (const material of wideMaterials) material.resolution.set(w / scale, h / scale);
    // (Back Edges, Dashed: a box edge whose two faces both face away from the eye, dashed and thinner)
    for (const { solid, dashed, faces } of cellSides) {
      const away = faces.every(({ normal, point }) => {
        const eye = camera.isPerspectiveCamera ? camera.position.clone().sub(point) : camera.position.clone().sub(controls.target);
        return normal.dot(eye) < 0;
      });
      solid.visible = settings.cell && !away;
      dashed.visible = settings.cell && away;
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    // (Glass shows what is behind it, and three.js draws that on white, half clear, where the canvas is clear, as it is
    // over the stage's background: so the background itself is drawn while there is glass, an image's its own)
    const behind = settings.glass && !renderer.xr.isPresenting ? (tile ? tile.background : settings.background) : null;
    if (behind) renderer.setClearColor(behind, 1);
    renderer.render(scene, camera);
    letGo();  // (the build before's materials, now that this one's have their programs)
    if (behind) renderer.setClearColor(0xffffff, 0);
    if (settings.occlusion > 0 && occlusion && !renderer.xr.isPresenting) occlude(w, h);
    if ((!tile || tile.triad) && settings.triad) {
      const inset = tile?.inset ?? 0;  // (a tile drawn with a margin: the triad inside it)
      triadCamera.position.copy(toward).multiplyScalar(5);
      triadCamera.up.copy(camera.up);
      triadCamera.lookAt(0, 0, 0);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.setViewport(4 + inset, 4 + inset, corner, corner);
      renderer.render(triad, triadCamera);
      renderer.autoClear = true;
      renderer.setViewport(0, 0, w, h);
    }
    if (!tile && permKey) {
      permKey.paint(w, h, toward);
      renderer.setViewport(0, 0, w, h);
    }
    if (!tile && origin?.shown()) {
      origin.paint(w, h, toward);
      renderer.setViewport(0, 0, w, h);
    }
    if (!tile && (labels.length || marked || measures.length || slabMarks.normal.length)) {
      orientMeasures();
      labelLayer.render(scene, camera);
    }
  }
  function frame(width, height, canvas = true) {  // size the drawing (the stage by default) and the cameras to it
    // The canvas's own size: the stage within its border (find-gamma took the border box, 2 px wider and taller, so the
    // drawing was squeezed onto the screen and images, drawn at the stage's size, were not quite what it showed).
    if (width === undefined) ({ clientWidth: width, clientHeight: height } = stage);
    if (!width || !height) return;
    size = [width, height];
    if (canvas) {  // (an image drawn in tiles keeps the canvas as it is: draw)
      renderer.setSize(width, height, false);
      labelLayer.setSize(width, height);
    }
    const aspect = width / height;
    const half = 1.06 * reach;
    [ortho.left, ortho.right, ortho.top, ortho.bottom] =
      aspect >= 1 ? [-half * aspect, half * aspect, half, -half] : [-half, half, half / aspect, -half / aspect];
    ortho.updateProjectionMatrix();
    perspective.aspect = aspect;
    perspective.updateProjectionMatrix();
    if (controls && canvas) render();
  }
  function spread() {  // half-widths of everything across the current view, in Å, with a margin for spheres and arrows
    camera.updateMatrixWorld();
    const inverse = camera.matrixWorldInverse;
    const middle = center.clone().applyMatrix4(inverse);
    let x = 0, y = 0;
    for (const p of extent) {
      const q = p.clone().applyMatrix4(inverse).sub(middle);
      x = Math.max(x, Math.abs(q.x)); y = Math.max(y, Math.abs(q.y));
    }
    return [x + 0.5, y + 0.5];  // room for the spheres
  }
  // The animations' clock (A21): the page's own, or, while a film is made, one stepped a frame at a time (record).
  const PAGE_CLOCK = { now: () => performance.now(), frame: callback => requestAnimationFrame(callback), cancel: id => cancelAnimationFrame(id),
                       later: (callback, ms) => setTimeout(callback, ms), clear: id => clearTimeout(id) };
  const clock = { ...PAGE_CLOCK };
  let gliding = null;  // the animation frame of a change of view in progress
  let moved = false;  // the view changed since it was first fitted (by the pointer, the keys or a glide)
  // view(...), reached smoothly from the current view; or, given exact {up, distance, zoom}, that view as it was.
  // The duration is for a typical change, paced (PACE) by this one's size; or, fixed, as given (Follow's turns,
  // which an operation's schedule times).
  function glide(direction, up_, duration = 350, goal = center, exact = null, done = null, fixed = false) {
    moved = true;
    if (gliding) clock.cancel(gliding);
    const start = { direction: camera.position.clone().sub(controls.target).normalize(), up: camera.up.clone(),
                    distance: camera.position.distanceTo(controls.target), zoom: camera.zoom, target: controls.target.clone() };
    view(direction, up_, goal, true);  // the end, computed (not drawn: it would flash), then reached from the start
    const end = exact ? { direction: direction.clone().normalize(), ...exact, up: exact.up.clone() }
      : { direction: camera.position.clone().sub(goal).normalize(), up: camera.up.clone(),
          distance: camera.position.distanceTo(goal), zoom: camera.zoom };
    camera.position.copy(start.target).addScaledVector(start.direction, start.distance);  // back to the start
    camera.up.copy(start.up);
    camera.zoom = start.zoom;
    camera.lookAt(start.target);
    camera.updateProjectionMatrix();
    const turn = new THREE.Quaternion().setFromUnitVectors(start.direction, end.direction);
    const tilt = new THREE.Quaternion().setFromUnitVectors(start.up.clone().applyQuaternion(turn).normalize(), end.up.clone().normalize());
    if (!fixed) {  // its size: the angle turned (a quarter turn typical), the zoom's change (twofold), the centre's move (the drawing's radius)
      const angle = 2 * Math.acos(Math.min(1, Math.abs(tilt.clone().multiply(turn).w)));
      duration = paced(duration, Math.max(angle / (Math.PI / 2), Math.abs(Math.log(end.zoom / start.zoom)) / Math.LN2,
        Math.abs(Math.log(end.distance / start.distance)) / Math.LN2, start.target.distanceTo(goal) / reach));
    }
    controls.enabled = false;
    const began = clock.now();
    const step = now => {
      const t = Math.min(1, (now - began) / duration);
      const ease = t * t * (3 - 2 * t);
      const q = new THREE.Quaternion().slerp(turn, ease);
      const along = start.direction.clone().applyQuaternion(q);
      const target = start.target.clone().lerp(goal, ease);
      camera.position.copy(target).addScaledVector(along, THREE.MathUtils.lerp(start.distance, end.distance, ease));
      camera.up.copy(start.up.clone().applyQuaternion(q).applyQuaternion(new THREE.Quaternion().slerp(tilt, ease)));
      camera.lookAt(target);
      camera.zoom = THREE.MathUtils.lerp(start.zoom, end.zoom, ease);
      camera.updateProjectionMatrix();
      controls.target.copy(target);
      render();
      if (t < 1) {
        gliding = clock.frame(step);
      } else {
        gliding = null;
        control(goal);
        render();
        done?.();
      }
    };
    gliding = clock.frame(step);
  }
  // Look at goal along -direction, `up` as near vertical as possible, fitted to the drawing; quiet: only set
  // the camera (for glide), not drawn or given new controls.
  function view(direction, up_, goal = center, quiet = false) {
    const along = direction.clone().normalize();
    let upward = up_.clone().normalize();
    if (Math.abs(upward.dot(along)) > 0.999) upward = Math.abs(along.dot(c.clone().normalize())) > 0.9 ? b.clone().normalize() : c.clone().normalize();
    camera.up.copy(upward);
    camera.position.copy(goal).addScaledVector(along, 10 * reach);
    camera.lookAt(goal);
    const [x, y] = spread();
    if (camera.isOrthographicCamera) {
      camera.zoom = Math.min(camera.right / x, camera.top / y) * 0.94;
    } else {
      const slope = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const distance = Math.max(y / slope, x / (slope * camera.aspect)) / 0.94 + 0.5 * reach;  // the near side is closer
      camera.position.copy(goal).addScaledVector(along, distance);
    }
    camera.updateProjectionMatrix();
    if (quiet) return;
    control(goal);
    render();
  }
  function control(target) {  // orbit controls for the current camera, about `target`
    controls?.dispose();
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target);
    controls.zoomSpeed = 1.2;
    controls.autoRotate = spinning;
    controls.autoRotateSpeed = 1.5;
    controls.addEventListener('change', render);
    controls.addEventListener('start', () => { moved = true; });
    controls.update();
  }
  function project(kind) {  // switch projection, keeping the direction of view
    const direction = camera.position.clone().sub(controls.target);
    const up_ = camera.up.clone();
    camera = kind === 'perspective' ? perspective : ortho;
    view(direction, up_);
    panel.querySelectorAll('[data-projection]').forEach(button => button.classList.toggle('active', button.dataset.projection === kind));
  }
  const unitOf = v => v.clone().normalize();
  const directions = {
    reset: [unitOf(a).multiplyScalar(0.55).add(unitOf(b).multiplyScalar(-1.4)).add(unitOf(c).multiplyScalar(0.55)), c],
    a: [a, c],
    b: [b, c],
    c: [c, b],
  };
  const views = Object.fromEntries(Object.entries(directions).map(([name, [direction, up_]]) => [name, () => view(direction, up_)]));
  const glides = Object.fromEntries(Object.entries(directions).map(([name, [direction, up_]]) => [name, () => glide(direction, up_)]));

  // Switches and filters: each legend entry fades its species or brings it back, as Magnetic Only fades the
  // species without moments (and shows the others). What they and the switches show or hide fades in or out.
  const shown = data.species.map(() => 'on');  // on, ghost (faded) or off
  let momentsShown = 'on';  // the moments' arrows: on, ghost or off (the legend's Moments)
  const momentsChip = panel.querySelector('.legend-item[data-moments]');
  const legend = [...panel.querySelectorAll('.legend-item[data-index]')];
  const polyhedraSwitch = panel.querySelector('[data-polyhedra]');
  const hidingTools = panel.querySelector('[data-hiding]'), undoHideButton = panel.querySelector('[data-undo-hide]');
  const bondsSwitch = panel.querySelector('[data-bonds]');
  const magneticSwitch = panel.querySelector('[data-magnetic]');
  const disksSwitch = panel.querySelector('[data-disks]');  // the coplanar order's disks
  const sublatticesSwitch = panel.querySelector('[data-sublattices]');  // (the Display page's Show Sublattices, here too: the user's)
  let disksInput = null;  // the same, in the sidebar
  let polyhedraShown = saved.polyhedra ?? true, bondsShown = saved.bonds ?? false;  // (as saved, or vista's)
  let ligandBondsInput = null;  // the sidebar's Ion–Ligand: the Bonds switch, in the sidebar
  let ligandOutsideOption = null;  // and its Outside (a bond's card has it too: A33)
  const setOutsideOptions = new WeakMap();  // a set of the Bonds group -> its Outside (a bond's card has it too)
  // The ligands beyond the cells drawn: with the polyhedra (always complete), or with the ions' bonds when they reach them.
  const beyondShown = () => polyhedraShown || (bondsShown && settings.ligandBondsOutside);
  // Whether a mesh of the bonds is shown by its switch: A9's (covalent, hydrogen bonds, contacts) each by its own; else the
  // ions' and the sets'; and both its species shown.
  const bondOn = (mesh, species) => {
    const kind = mesh.userData.kind;
    const on = kind === 'covalent' ? settings.covalent : kind === 'hbond' ? settings.hbonds : kind === 'contact' ? settings.contacts
      : bondsShown || mesh.userData.added;
    return on && shown[species] !== 'off' && shown[mesh.userData.ligand] !== 'off';
  };
  let operating = false;  // an operation is being shown on the Symmetry page
  let restoring = false;  // it has ended: the atoms are back, the polyhedra and the rest about to come
  let restoreTimer = null;
  const FADED = { atoms: 0.16, arrows: 0.3 };  // the structure behind an operation's copy, or an orbit shown
  // (behind an operation's copy while a film is made, as strong as its Record card's Original asks, the arrows in the
  // same proportion to the atoms; else FADED)
  let filmOriginal = null;
  const beneath = role => (operating && filmOriginal !== null
    ? Math.min(1, role === 'arrows' ? filmOriginal * FADED.arrows / FADED.atoms : filmOriginal) : FADED[role]);
  const magneticOnly = () => shown.every((state, species) => (state === 'on') === hasMoments[species]);
  function switches() {  // which switches apply (polyhedra and bonds depend on the coordination rule)
    polyhedraSwitch.hidden = !hasPolyhedra;
    bondsSwitch.hidden = !hasBonds;
    magneticSwitch.hidden = !hasMoments.some(Boolean) || hasMoments.every(Boolean);  // only when some species has moments and some none
    if (disksSwitch) disksSwitch.hidden = data.spin?.geometry !== 'coplanar';
    sublatticesSwitch.hidden = momentClasses.length < 2;  // (something to colour: two classes of moments, or more)
    // Three groups apart (the user's: the moments' colours; the structure's polyhedra and bonds; the magnetic atoms
    // alone and the plane of their moments), each shown where any of its switches is.
    for (const group of [sublatticesSwitch, polyhedraSwitch, magneticSwitch].map(button => button.closest('.viewer-tools'))) {
      group.hidden = [...group.querySelectorAll('button')].every(button => button.hidden);
    }
    hidingTools.hidden = !hidden.size && !hiddenSteps.length;  // (Undo and Show All, while something is hidden by hand)
    undoHideButton.disabled = !hiddenSteps.length;
    const all = polyhedraSwitch.closest('.viewer-switches');
    all.hidden = [...all.children].every(group => group.hidden);
  }

  // Fading: an object goes to a target opacity (0: hidden) over a quarter of a second, or at once.
  const fades = new Map();  // object -> {from, to, start}
  let fadeFrame = null;
  // The end of a fade: opaque objects drawn as such again. Spheres and arrows keep writing depth even while
  // faded, so that their instances hide one another in order rather than snapping into order at the end. A
  // polyhedron's faces (faces) are solid too at full opacity, and write depth above half: each species' polyhedra are
  // one mesh, sorted as a whole, so that without it a far one could be drawn over a near one (the user's CuSO₄·5H₂O at
  // an opacity of 1: its SO₄ tetrahedra over the Cu octahedra before them); at half or less they blend as they come.
  const writesDepth = (object, opacity) => !object.userData.glass && Boolean(object.userData.opaque || (object.userData.faces && opacity > 0.5)) && !(seeThrough && opacity < 0.999);
  function settleFade(object, opacity) {
    const material = object.material;
    material.opacity = opacity;
    object.visible = opacity > 0.001;
    const solid = !object.userData.glass && Boolean(object.userData.opaque || object.userData.faces) && opacity > 0.999;
    if (material.transparent === solid) {
      material.transparent = !solid;
      material.needsUpdate = true;
    }
    material.depthWrite = writesDepth(object, opacity);
  }
  function fadeTo(object, target, instant, duration = FADE) {
    object.userData.target = target;
    const current = object.visible ? object.material.opacity : 0;
    if (instant || Math.abs(current - target) < 0.002) {
      fades.delete(object);
      settleFade(object, target);
      return;
    }
    fades.set(object, { from: current, to: target, start: clock.now(), duration });
    object.visible = true;
    if (!object.material.transparent) {
      object.material.transparent = true;
      object.material.needsUpdate = true;
    }
    object.material.depthWrite = writesDepth(object, target);
    fadeFrame ??= clock.frame(stepFades);
  }
  function stepFades(now) {
    for (const [object, { from, to, start, duration }] of fades) {
      if (!object.parent) { fades.delete(object); continue; }  // rebuilt meanwhile
      const t = Math.min(1, (now - start) / duration);
      if (t < 1) {
        object.material.opacity = from + (to - from) * t * t * (3 - 2 * t);
      } else {
        fades.delete(object);
        settleFade(object, to);
      }
    }
    render();
    fadeFrame = fades.size ? clock.frame(stepFades) : null;
  }

  function filter({ instant = false, duration = FADE } = {}) {
    filters++;  // (a Drawing previewed: drawn again)
    showLooks();
    // While an operation is shown (the Symmetry page), the structure is faded behind its moving copy, and
    // the polyhedra and coplanar disks are put away, the bonds kept (the user's); as it ends, the atoms come back first
    // (restoring).
    // With an orbit shown (Show Orbit) the structure is faded in the same way behind the orbit's atoms, drawn
    // again over it (showFocus), and only their labels kept.
    const focused = (Boolean(focus) || bondFocus) && !operating && !restoring;
    const dimmed = operating || focused;
    const away = operating || restoring || focused;
    const behind = polyhedraShown && hasPolyhedra && !away;  // stronger disks over the polyhedra
    // Ligand Atoms off: the species that are ligands by the coordination rule (no moments, every element a ligand's).
    const hiddenLigand = species => {
      const elements = elementsOf(data.species[species]);
      return !settings.ligandAtoms && !isCentre(species) && elements.length > 0 && (elements.every(element => settings.ligands.has(element)) || ligandOfSets(species));
    };
    focusGroup.visible = focused;
    meshes.forEach((list, species) => {
      const state = hiddenLigand(species) ? 'off' : shown[species];
      const solid = atomOpacityOf(data.species[species]);  // (its own opacity, the Display page's Selection)
      const sphere = state === 'off' ? 0 : dimmed ? beneath('atoms') : state === 'ghost' ? GHOST : solid;
      list.other.forEach(mesh => fadeTo(mesh, mesh.userData.outer && !beyondShown() ? 0 : sphere, instant, duration));
      list.magnetic.forEach(mesh => {
        if (mesh.userData.outer && !beyondShown()) { fadeTo(mesh, 0, instant, duration); return; }
        const role = mesh.userData.role;
        const full = dimmed ? { disk: 0, rim: 0, arrow: focused && irrepShown ? 0 : beneath('arrows') }[role] ?? beneath('atoms')
          : role === 'disk' ? (away || !settings.disks ? 0 : behind ? 0.55 : 0.22) : role === 'rim' ? (away || !settings.disks ? 0 : behind ? 0.9 : 0.5) : role === 'arrow' ? 1 : solid;
        const faded = !dimmed && (state === 'ghost' || (role === 'arrow' && momentsShown === 'ghost'));  // its atoms and arrows faint, no disks
        const off = state === 'off' || (role === 'arrow' && momentsShown === 'off');
        fadeTo(mesh, off ? 0 : faded ? (role === 'disk' || role === 'rim' ? 0 : GHOST) : full, instant, duration);
      });
    });
    polyhedra.forEach((list, species) => list.forEach(object => {
      const on = polyhedraShown && !away && shown[species] !== 'off' && (settings.edges || !object.userData.edges);
      fadeTo(object, on ? object.userData.full : 0, instant, duration);
    }));
    bonds.forEach((list, species) => list.forEach(mesh => {
      // (through an operation, faded as the atoms are, its moving copy carrying them (the user's: they turned not with
      // the structure); put away for an orbit alone)
      fadeTo(mesh, bondOn(mesh, species) && !focused ? (operating ? beneath('atoms') : 1) : 0, instant, duration);
    }));
    outside.forEach((list, species) => list.other.forEach(mesh => {
      const state = hiddenLigand(species) ? 'off' : shown[species];
      fadeTo(mesh, beyondShown() && !away && state !== 'off' ? (state === 'ghost' ? GHOST : atomOpacityOf(data.species[species])) : 0, instant, duration);
    }));
    labels.forEach(label => {
      label.visible = shown[label.userData.species] === 'on' && !hiddenLigand(label.userData.species) && !operating && !restoring
        && (focused ? Boolean(focus?.includes(label.userData.atom)) : !label.userData.outside || beyondShown());
    });
    cellLines.forEach(object => { object.visible = settings.cell; });
    slabMarks.faces.forEach(object => { object.visible = settings.slabFaces; });
    slabMarks.normal.forEach(object => { object.visible = settings.slabNormal; });
    crystalLines.forEach(object => { object.visible = settings.crystal; });
    scene.fog = settings.fog > 0 ? fog : null;
    if (disksInput) disksInput.checked = settings.disks;
    for (const [button, on] of [[polyhedraSwitch, polyhedraShown], [bondsSwitch, bondsShown], [magneticSwitch, magneticOnly()], [disksSwitch, settings.disks], [sublatticesSwitch, settings.sublattices]].filter(([button]) => button)) {
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', String(on));
    }
    if (ligandBondsInput) ligandBondsInput.checked = bondsShown;  // the same switch, in the sidebar's Bonds
    for (const [item, state] of [...legend.map(item => [item, shown[Number(item.dataset.index)]]), ...(momentsChip ? [[momentsChip, momentsShown]] : [])]) {
      item.classList.toggle('off', state === 'off');
      item.classList.toggle('ghost', state === 'ghost');
      item.setAttribute('aria-pressed', String(state === 'on'));
    }
    if (controls) render();
  }

  // Selection: the view marks the distances along the atoms chosen, in order, and the angle at each one between
  // two others; the sidebar describes them. Default (always on the page): a click adds an atom (or
  // takes a chosen one away), a new one after three clears the set, and a shift-click adds one in place of the
  // first of three. Multi-Select: a click adds or takes away any number. In both a click off the atoms, without
  // dragging, clears the set.
  let selection = [];  // {site: index, cell: 'i,j,k' or null}
  let siteRows = [];  // the Structure page's Crystal Sites rows (each shows its site's orbit)
  let orbitParts = [];  // the Representations page's orbits' parts (each pictures itself on its orbit)
  const orbitMenus = [];  // its rows of alike orbits: { tr, menu, orbits }, each menu the orbit its parts are pictured on
  let toldSelection = '[]';
  let selectMode = 'default';  // or 'multi', or 'box' (A30: one drag draws a box, then Multi-Select)
  let boxed = false;  // a box chose some of them: ringed, no path and distances through them
  let picked = null;  // a bond or a polyhedron chosen by clicking it (A30, stage 2): { kind, item (its ends, or its centre), key }
  let orbitShown = false;
  // A part of the chosen atom's Γ_perm pictured on its orbit (the card's: its index in the orbit's parts,
  // web.viewer3d._permutation_representations, and which of its copies), or null.
  let irrepShown = null;
  // A representation's parts by its kind: Γ_perm's ('perm'), Γ_mag's ('mag'), Γ_disp's ('disp'); the last two of
  // vectors at the sites (each part's functions pictured in turn, as arrows).
  const partsOfKind = kind => ({ perm: data.permutations, mag: data.magnetic_parts, disp: data.displacement_parts })[kind] ?? null;
  const vectorial = kind => kind === 'mag' || kind === 'disp';
  let irrepBox = null;  // the part pictured, named large in the view's corner (showIrrep)
  const halos = [];
  // A selected atom is ringed in black, facing the viewer and drawn over everything; its orbit in gray.
  const RING = [58 / 128, 7 / 128];  // (the ring's radius and width, of its sprite's size: the SVG's too)
  const ringTexture = (() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    context.strokeStyle = '#ffffff';
    context.lineWidth = RING[1] * 128;
    context.beginPath();
    context.arc(64, 64, RING[0] * 128, 0, 2 * Math.PI);
    context.stroke();
    return new THREE.CanvasTexture(canvas);
  })();
  const ring = (atom, color) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture, color, depthTest: false, transparent: true, fog: false }));
    sprite.position.copy(atom.position);
    sprite.scale.setScalar(2.8 * atom.radius);
    sprite.renderOrder = 10;
    return sprite;
  };
  const measureMaterial = new THREE.LineDashedMaterial({ color: markInk(), dashSize: 0.12, gapSize: 0.08, depthTest: false, transparent: true, fog: false });
  const keyOf = atom => ({ site: atom.site.index, cell: atom.cell ? atom.cell.join(',') : `@${atom.position.toArray().map(v => v.toFixed(3)).join(',')}` });
  const sameKey = (p, q) => p.site === q.site && p.cell === q.cell;
  function findAtom(key) {
    return atoms.find(atom => sameKey(keyOf(atom), key)) ?? extra.find(atom => sameKey(keyOf(atom), key))
      ?? reachedAtoms.find(atom => sameKey(keyOf(atom), key)) ?? null;
  }
  // Measurements in the figure: each distance at the middle of its line, just above it and along it; the
  // angle at the middle atom, by an arc between the two lines. Turned with the view (orientMeasures).
  const measures = [];
  function measureLabel(text, position, along = null) {
    const element = document.createElement('div');
    element.className = 'measure-label';
    element.innerHTML = `<span>${text}</span>`;
    const label = new CSS2DObject(element);
    label.position.copy(position);
    label.userData.along = along;  // [from, to]: the line it is written along
    content.add(label);
    measures.push(label);
    return label;
  }
  function orientMeasures() {
    for (const label of measures) {
      const span = label.element.firstChild;
      if (!label.userData.along) continue;
      const [from, to] = label.userData.along.map(point => point.clone().project(camera));
      let angle = Math.atan2(-(to.y - from.y) * size[1], (to.x - from.x) * size[0]) * 180 / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;  // upright
      span.style.transform = `rotate(${angle.toFixed(1)}deg) translateY(-0.8em)`;
    }
  }
  // The orbit shown (Show Orbit): its atoms and moments drawn again at full strength over the faded structure, a
  // little in front so that they win over the faded atoms in the same places.
  let focus = null;
  let bondFocus = false;  // the Interactions page's orbit of bonds shown: the structure faded behind it, as for an orbit
  // A term's shapes shown (the Interactions page's): the faded structure leaves no depth, so that it cuts no shape.
  let seeThrough = false;
  const focusGroup = new THREE.Group();
  const bondGroup = new THREE.Group();  // (that orbit's bonds, the Interactions page's own)
  scene.add(bondGroup);
  // An atom's local axes on the Representations page, while its cards are shown, as its Site Multipoles card lists them
  // (the user's: listed, so drawn), as the Interactions page draws a site's (src/viewer/triad.js); a bond's, each end's.
  const siteAxesGroup = new THREE.Group();
  scene.add(siteAxesGroup);
  let siteAxesShown = null;  // [{ atom, axes (rows, the crystal's ideal frame's) }]
  let triadAt = null;  // (made when first drawn: render is the stage's)
  function drawSiteAxes() {
    for (const child of [...siteAxesGroup.children]) {
      child.removeFromParent();
      child.traverse(object => { object.geometry?.dispose?.(); object.material?.dispose?.(); });
    }
    if (siteAxesShown && representationsPage && !representationsPage.hidden) {
      triadAt ??= triads(THREE, () => render());
      const frame = options.interactions?.frame;  // (its rows the frame's axes in the view's: Fᵀ v)
      const toView = v => (frame ? [0, 1, 2].map(i => frame[0][i] * v[0] + frame[1][i] * v[1] + frame[2][i] * v[2]) : v);
      for (const { atom, axes } of siteAxesShown) siteAxesGroup.add(triadAt(atom.position, axes.map(toView), Math.max(1.4, 3.2 * (atom.radius ?? 0.4))));
    }
    if (controls) render();
  }
  function showFocus() {
    for (const child of [...focusGroup.children]) { child.removeFromParent(); child.material.dispose(); }
    permKey = null;  // (set again below while a part of two or three dimensions is pictured)
    showIrrep(null);
    if (focus) {
      const front = options => new THREE.MeshPhongMaterial({ ...options, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      const bySpecies = new Map();
      for (const atom of focus) {
        const key = `${atom.species}:${atom.radius}`;
        if (!bySpecies.has(key)) bySpecies.set(key, []);
        bySpecies.get(key).push(atom);
      }
      // A part of Γ_perm pictured (irrepShown): each site's row of the part's basis, by its place in the orbit. One
      // dimension: the atoms red (+) and blue (−), in the viewer's red and blue; more: the row on the irrep's standard
      // basis drawn along the part's axes (G0's idealized x, y, z) as an arrow, coloured by its components as the
      // moments are past six sublattices (a pair of colours for each axis, + warm and − cool), with that key, the
      // colour sphere along x̂, ŷ, ẑ, in the top left corner (as find-gamma's, bc00cf2). The moments are not drawn.
      // (a part of Γ_mag, N8: one of its functions, copy c's column f, each site's moment on x, y, z, drawn as a part
      // of three dimensions is, its arrows as long as its moments, the largest full)
      // (and of Γ_disp, the user's: its displacements drawn as Γ_mag's moments are)
      const orbitKey = String(focus[0].site.info?.[2]);
      const magnetic = vectorial(irrepShown?.kind);
      const part = irrepShown ? partsOfKind(irrepShown.kind)?.[orbitKey]?.[irrepShown.part] : null;
      let picture = part?.copies?.[irrepShown.copy] ?? null, pictureAxes = part?.axes;
      if (magnetic && part && data.rep_axes) {
        const basis = part.copies[Math.floor(irrepShown.copy / part.dimension)], f = irrepShown.copy % part.dimension;
        picture = Array.from({ length: basis.length / 3 }, (_, j) => [0, 1, 2].map(a => basis[3 * j + a][f]));
        pictureAxes = data.rep_axes;
      }
      // (and named in the corner: its irrep, its copy over its subscript where it has several, and Γ_mag's function in its
      // subscript after a comma where it has several, as T_{1g,2}^{(1)}; the user's)
      if (part && picture) {
        const copy = magnetic ? Math.floor(irrepShown.copy / part.dimension) : irrepShown.copy;
        const f = magnetic && part.dimension > 1 ? irrepShown.copy % part.dimension + 1 : null;
        const sup = part.copies.length > 1 ? `^{(${copy + 1})}` : '';
        const [, letter, sub, primes] = mullikenTex(part.tex).match(/^([^_']+)(?:_\{([^}]*)\})?('*)$/) ?? [null, mullikenTex(part.tex), '', ''];
        const subscript = f === null ? sub ?? '' : sub ? `${sub},${f}` : `${f}`;
        showIrrep(`${primes ? `{${letter}${primes}}` : letter}${sup}${subscript ? `_{${subscript}}` : ''}`);
      }
      const rowOf = atom => picture?.[atom.site.info?.[6]] ?? null;
      const signed = picture && picture[0].length === 1;
      for (const members of bySpecies.values()) {
        const name = data.species[members[0].species];
        // (unsigned, each in its own colour: its species', or its site's or its own (A38))
        const tones = new Map();
        for (const atom of signed ? members.filter(atom => !rowOf(atom)?.[0]) : members) {
          const key = ownAtomColour(atom.site, atom.position) ?? '';
          if (!tones.has(key)) tones.set(key, []);
          tones.get(key).push(atom);
        }
        const toned = [...tones.values()].map(list => [new THREE.Color().setRGB(...atomColourOf(list[0].site, list[0].position), THREE.SRGBColorSpace), list]);
        const groups = signed ? [[new THREE.Color(SPATIAL), members.filter(atom => (rowOf(atom)?.[0] ?? 0) > 0)],
                                 [new THREE.Color(ACCENT), members.filter(atom => (rowOf(atom)?.[0] ?? 0) < 0)], ...toned] : toned;
        for (const [color, group] of groups) {
          if (!group.length) continue;
          const mesh = new THREE.InstancedMesh(sphere, front({ color, ...finishOf(name) }), group.length);
          group.forEach((atom, n) => mesh.setMatrixAt(n, atomMatrix(atom)));
          focusGroup.add(mesh);
        }
      }
      if (picture && !signed) {
        const axes = pictureAxes.map(v => new THREE.Vector3(...v));
        const placed = focus.map(atom => {
          const row = rowOf(atom) ?? [];
          const direction = axes.reduce((sum, axis, i) => sum.addScaledVector(axis, row[i] ?? 0), new THREE.Vector3());
          return [atom, direction, row];
        }).filter(([, direction]) => direction.lengthSq() > 1e-12);
        permKey = permKeyFor({ axes: pictureAxes });
        const longest = Math.max(...placed.map(([, direction]) => direction.length()));
        if (placed.length) {
          const material = front({ color: 0xffffff, shininess: 30 });
          const [shaftShape, headShape] = arrowShapes(placed.length);
          const shaft = new THREE.InstancedMesh(shaftShape, material, placed.length);
          const head = new THREE.InstancedMesh(headShape, material, placed.length);
          placed.forEach(([atom, direction, row], n) => {
            const factor = magnetic ? Math.max(0.2, direction.length() / longest) : 1;
            copyArrow(shaft, head, n, atom.position, direction.normalize().toArray(), pictureArrow, factor, 1);
            const colour = new THREE.Color().setRGB(...pairColour(row), THREE.SRGBColorSpace);
            shaft.setColorAt(n, colour);
            head.setColorAt(n, colour);
          });
          focusGroup.add(shaft, head);
        }
      }
      const pointing = picture ? [] : focus.filter(atom => atom.arrow && atom.moment.length() > 1e-6);
      if (pointing.length) {
        const material = front({ color: 0xffffff, shininess: 30 });  // each arrow in its own colour (Sublattices)
        const [shaftShape, headShape] = arrowShapes(pointing.length);
        const shaft = new THREE.InstancedMesh(shaftShape, material, pointing.length);
        const head = new THREE.InstancedMesh(headShape, material, pointing.length);
        pointing.forEach((atom, n) => {
          copyArrow(shaft, head, n, atom.position, atom.moment.clone().normalize().toArray(), atom.arrow, 1, 1, atom.species);
          const colour = drawnArrowColour(atom.site, atom.position, atom.moment);
          shaft.setColorAt(n, colour);
          head.setColorAt(n, colour);
        });
        addOutline(shaft);
        addOutline(head);
        focusGroup.add(shaft, head);
      }
      content.add(focusGroup);
    }
    refreshClasses?.();
    filter();
  }
  function showSelection() {
    for (const halo of halos) { halo.removeFromParent(); (halo.isLine ? halo.geometry : halo.material).dispose(); }
    halos.length = 0;
    for (const label of measures) label.removeFromParent();  // (its HTML goes with it)
    measures.length = 0;
    const chosen = selection.map(findAtom).filter(atom => atom && shownAtom(atom));
    selection = chosen.map(keyOf);
    if (!selection.length) boxed = false;
    siteAxesShown = null;
    const said = JSON.stringify(selection);  // (the Interactions page told only when the selection changes)
    if (said !== toldSelection) { toldSelection = said; interactions?.selected(chosen); }
    for (const atom of chosen) halos.push(ring(atom, markInk()));
    if (picked && (chosen.length || hidden.has(picked.key))) picked = null;
    if (picked?.kind === 'polyhedron') {  // (its edges dark, its centre ringed)
      const centre = picked.item, points = (centre.neighbours ?? []).map(({ point }) => point);
      if (points.length >= 4) {
        try { halos.push(new THREE.LineSegments(new THREE.EdgesGeometry(new ConvexGeometry(points), 1), new THREE.LineBasicMaterial({ color: markInk(), depthTest: false, transparent: true }))); } catch { /* (flat: its ring alone) */ }
      }
      halos.push(ring(centre, markInk()));
    } else if (picked) {  // (a dark sheath along the bond)
      const [p, q] = endsOf(picked.kind, picked.item), along = q.position.clone().sub(p.position);
      const sheath = new THREE.Mesh(stick, new THREE.MeshBasicMaterial({ color: markInk(), transparent: true, opacity: 0.75, depthWrite: false }));
      const width = Math.max(0.06, 0.8 * bondLook(p.species, q.species, bondClassOf(bondBetween(p, q))).thickness);  // (its radius 1.6 times the bond's: its class's)
      sheath.position.copy(p.position).addScaledVector(along, 0.5);
      sheath.quaternion.setFromUnitVectors(up, along.clone().normalize());
      sheath.scale.set(width, along.length(), width);
      sheath.renderOrder = 10;
      halos.push(sheath);
    }
    focus = null;
    if (orbitShown && chosen.length === 1 && chosen[0].site.info) {
      const orbit = chosen[0].site.info[2];
      focus = atoms.filter(atom => atom.site.info?.[2] === orbit && shownAtom(atom));
      halos.push(...focus.filter(atom => atom !== chosen[0]).map(atom => ring(atom, 0x8c8c8c)));
    }
    showFocus();
    if (halos.length) content.add(...halos);
    if (chosen.length >= 2 && !boxed) {  // (a box's atoms: rings alone, no path through them)
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(chosen.map(atom => atom.position)), measureMaterial);
      line.computeLineDistances();
      line.renderOrder = 10;
      content.add(line);
      halos.push(line);
      for (let n = 0; n + 1 < chosen.length; n++) {
        const [p, q] = [chosen[n].position, chosen[n + 1].position];
        measureLabel(`${p.distanceTo(q).toFixed(3)} Å`, p.clone().add(q).multiplyScalar(0.5), [p, q]);
      }
    }
    for (let n = 1; n + 1 < chosen.length && !boxed; n++) {  // the angle at each middle atom: an arc between the lines, and its value by it
      const [a, vertex, b] = chosen.slice(n - 1, n + 2).map(atom => atom.position);
      const u = a.clone().sub(vertex).normalize(), v = b.clone().sub(vertex).normalize();
      const angle = u.angleTo(v);
      const radius = Math.min(0.6, 0.35 * Math.min(a.distanceTo(vertex), b.distanceTo(vertex)));
      const normal = u.clone().cross(v);
      if (normal.lengthSq() > 1e-10 && angle > 1e-3) {
        normal.normalize();
        const points = [...Array(25).keys()].map(k => u.clone().applyAxisAngle(normal, angle * k / 24).multiplyScalar(radius).add(vertex));
        const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), measureMaterial);
        arc.computeLineDistances();
        arc.renderOrder = 10;
        content.add(arc);
        halos.push(arc);
      }
      const bisector = u.clone().add(v);
      const at = bisector.lengthSq() > 1e-10 ? bisector.normalize().multiplyScalar(radius + 0.35).add(vertex) : vertex.clone();
      measureLabel(`${THREE.MathUtils.radToDeg(angle).toFixed(2)}°`, at);
    }
    describe(chosen);
    drawSiteAxes();  // (the Representations page's: the atom whose cards it shows)
    siteRows.forEach(tr => tr.classList.toggle('active', orbitShown && chosen.length === 1 && Number(tr.dataset.site) === chosen[0].site.info?.[2]));
    for (const { tr, menu, orbits } of orbitMenus) {  // (an atom chosen: its row's menu set to it)
      const orbit = chosen.length === 1 ? chosen[0].site.info?.[2] : null;
      if (orbits.includes(orbit) && menu.value !== String(orbit)) { menu.value = orbit; tr.dataset.chosen = String(orbit); }
    }
    orbitParts.forEach(button => {  // (the part pictured, on the chosen atom's orbit)
      const on = Boolean(irrepShown) && chosen.length === 1 && button.dataset.orbits.split(' ').map(Number).includes(chosen[0].site.info?.[2])
        && button.dataset.kind === irrepShown.kind && Number(button.dataset.part) === irrepShown.part;
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    if (controls) render();
  }

  // Hover: the atom as its selection card has it, narrower (tipCard, below the selection's cards).
  const tip = document.createElement('div');
  tip.className = 'viewer-tip atom-tip';  // as wide as it is, up to a limit (style.css)
  tip.hidden = true;
  stage.appendChild(tip);
  const speciesLabels = data.labels;
  // A site's name: its species and its number among the cell's sites of it, plain (Co1, Ta3; data.js's names).
  const siteName = (index, bold = true) => {
    const name = data.names?.[index] ?? `${speciesLabels[sites[index].species]}${index + 1}`;
    return bold ? `<b>${name}</b>` : name;
  };
  const number = (x, digits) => (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toFixed(digits).replace('-', '−');
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pending = false, dragging = false;
  function environment(atom) {  // MnF<sub>6</sub> octahedral<br>Mn–F 2.10–2.13 Å
    const bySpecies = new Map();
    for (const { ligand, distance } of atom.neighbours) {
      if (!bySpecies.has(ligand.species)) bySpecies.set(ligand.species, []);
      bySpecies.get(ligand.species).push(distance);
    }
    const formula = [...bySpecies].map(([species, d]) => speciesLabels[species] + (d.length > 1 ? `<sub>${d.length}</sub>` : '')).join('');
    const lengths = [...bySpecies].map(([species, d]) => {
      const low = Math.min(...d), high = Math.max(...d);
      const range = high - low < 0.005 ? low.toFixed(2) : `${low.toFixed(2)}–${high.toFixed(2)}`;
      return `${speciesLabels[atom.species]}–${speciesLabels[species]} ${range} Å`;
    });
    return `${speciesLabels[atom.species]}${formula} ${atom.shape}<br>${lengths.join(', ')}`;
  }
  function pick(event) {  // the atom under the pointer, if any (none under a key in its corner)
    if (permKey?.covers(event) || (origin?.shown() && origin.covers(event))) return null;
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const pickable = [...[...meshes, ...outside].flatMap(list => [...list.magnetic, ...list.other]), ...bonds.flat()]  // (a set's far atoms too)
      .filter(mesh => mesh.visible && mesh.userData.atoms && (mesh.userData.target ?? 1) > 0.99);
    const hit = raycaster.intersectObjects(pickable, false)[0];
    return hit ? hit.object.userData.atoms[hit.instanceId] : null;
  }
  // The card shows after a moment (TIP_DELAY) on an atom, where the pointer then is, so that it does not flash up as
  // the pointer crosses the view; once shown, it follows from atom to atom at once.
  const TIP_DELAY = 180;  // ms, as every card of the page's (kspace.js, fit.js, harmonics.js)
  let tipTimer = 0, tipEvent = null;
  function hideTip() {
    clearTimeout(tipTimer);
    tipTimer = 0;
    tip.hidden = true;
  }
  // What is under the pointer: an atom (its card), or a bond of the Interactions page's orbit, a symmetry element, a
  // bond, a symmetry plane or a polyhedron (U14: their cards' HTML), the nearest of the small ones before the planes and
  // the polyhedra, which lie over much of the view.
  const under = event => { const atom = pick(event); return atom ?? interactions?.cardAt(raycaster) ?? pickOther(); };
  const shownNow = object => object.visible && (object.userData.target ?? 1) > 0.02;
  // A bond or a polyhedron under the pointer, to be chosen alone (the raycaster as pick left it), or null.
  function thingAt() {
    raycaster.params.Line.threshold = 0.12;
    const hit = raycaster.intersectObjects(bonds.flat().filter(mesh => mesh.userData.who?.length && shownNow(mesh)), false)[0];
    if (hit) {
      const own_ = hit.object.userData.kind, kind = own_ === 'hbond' || own_ === 'contact' ? own_ : 'bond', item = hit.object.userData.who[hit.instanceId];
      return item ? { kind, item, key: bondHideKey(...endsOf(kind, item)) } : null;
    }
    const solid = raycaster.intersectObjects(polyhedra.flat().filter(object => object.userData.owners && shownNow(object)), false)[0];
    const centre = solid?.object.userData.owners[solid.faceIndex];
    return centre ? { kind: 'polyhedron', item: centre, key: polyhedronHideKey(centre) } : null;
  }
  function pickOther() {  // (the raycaster as pick left it)
    raycaster.params.Line.threshold = 0.12;  // Å: near enough to an axis
    const elements = content.children.filter(object => object.userData.role === 'element' && object.visible);
    const small = [...elements.filter(object => object.userData.elements || (object.userData.element && !object.userData.element.normal)),
      ...bonds.flat().filter(mesh => mesh.userData.who?.length && shownNow(mesh))];
    const hit = raycaster.intersectObjects(small, false)[0];
    if (hit) {
      const { who, elements: list, element } = hit.object.userData;
      if (who) {
        const kind = hit.object.userData.kind, item = who[hit.instanceId];
        return kind === 'hbond' ? hbondTip(item) : kind === 'contact' ? contactTip(item) : bondTip(item);
      }
      return elementTip(list ? list[Math.floor(hit.index / 2)] : element);
    }
    const plane = raycaster.intersectObjects(elements.filter(object => object.userData.element?.normal), false)[0];
    if (plane) return elementTip(plane.object.userData.element);
    const solid = raycaster.intersectObjects(polyhedra.flat().filter(object => object.userData.owners && shownNow(object)), false)[0];
    if (solid) return polyhedronTip(solid.object.userData.owners[solid.faceIndex]);
    return null;
  }
  // A bond's card: its two atoms, its class's name (𝗝₂, the Interactions page's), its length and its symmetry.
  const analysed = new Map();
  function bondTip([p, q]) {
    const bond = bondBetween(p, q), model = options.interactions;
    const rows = [['Length', `${measured(p.position.distanceTo(q.position), [p, q], 4)} Å`]];
    let name = '';
    if (model) {
      const key = model.canonical(bond.i, bond.j, bond.shift);
      if (!analysed.has(key)) analysed.set(key, model.analyse(bond));
      if (analysed.get(key).group) rows.push(['Symmetry', pointGroupHtml(options.katex, analysed.get(key).group)]);  // (the head names the bond)
      if (interactions && p.magnetic && q.magnetic) name = interactions.nameFor(bond);
    }
    return `<div class="side-card-head"><span>${nameOf(p)}–${nameOf(q)}</span>${name ? `<span class="muted">${math(options.katex, name)}</span>` : ''}</div>${table(rows)}`;
  }
  // A hydrogen bond's card (A9): D–H···A, its H···A and D···A lengths and the angle at H.
  function hbondTip({ h, a, d, hb }) {
    const rows = [['H···A', `${measured(hb.ha, [h, a], 3)} Å`], ['D···A', `${measured(hb.da, [d, a], 3)} Å`], ['D–H···A', `${measured(hb.angle, [d, h, a], 1)}°`]];
    return `<div class="side-card-head"><span>${nameOf(d)}–${nameOf(h)}···${nameOf(a)}</span><span class="muted">Hydrogen Bond</span></div>${table(rows)}`;
  }
  // A short contact's card (A9): its two atoms, its length, and their van der Waals radii summed.
  function contactTip({ p, q, contact }) {
    const rows = [['Distance', `${measured(contact.distance, [p, q], 3)} Å`], ['vdW Sum', `${contact.sum.toFixed(2)} Å`]];
    return `<div class="side-card-head"><span>${nameOf(p)}···${nameOf(q)}</span><span class="muted">Contact</span></div>${table(rows)}`;
  }
  // A polyhedron's card: its centre and ligands, and its measures (A10).
  function polyhedronTip(atom) {
    if (!atom) return null;
    const formula = environment(atom).split(' ')[0];
    const head = NOUNS[atom.shape] ? `<b>${formula}</b> ${NOUNS[atom.shape]}` : `<b>${formula}</b> <span class="muted">(${atom.shape})</span>`;
    return `<div class="side-card-head"><span>${head}</span><span class="muted">${nameOf(atom)}</span></div>${polyhedronTable(atom)}`;
  }
  // A symmetry element's card: its symbol and kind, where it lies (as International Tables write it: 0, ½, z; x, x, ¼),
  // and its operations, each as it is there (its translation not reduced).
  const LETTERS = ['x', 'y', 'z'];
  const linear = (terms, constant) => {  // TeX: Σ c·letter + constant
    let text = '';
    for (const [c, letter] of terms) {
      if (Math.abs(c) < 1e-6) continue;
      const body = Math.abs(Math.abs(c) - 1) < 1e-6 ? letter : `${fraction(Math.abs(c))}${letter}`;
      text += c < 0 ? `-${body}` : text ? `+${body}` : body;
    }
    if (Math.abs(constant) > 1e-6) text += constant < 0 || !text ? fraction(constant) : `+${fraction(constant)}`;
    return text || '0';
  };
  const fractional = v => new THREE.Vector3(...v).applyMatrix3(toFractional).toArray();
  function locationTex(element) {
    if (!element.normal && !element.direction) return fractional(element.point).map(x => linear([], x)).join(',\\,');  // a centre
    if (element.direction) {  // an axis  // f = f₀ + s v, v with its first component positive and its least one 1
      const middle = fractional(element.ends[0].map((x, k) => (x + element.ends[1][k]) / 2));
      let v = fractional(element.direction);
      const i = v.findIndex(x => Math.abs(x) > 1e-6);
      const least = Math.min(...v.filter(x => Math.abs(x) > 1e-6).map(Math.abs));
      v = v.map(x => x / least * Math.sign(v[i]));
      return v.map((vj, j) => (Math.abs(vj) < 1e-6 ? linear([], middle[j]) : linear([[vj, LETTERS[i]]], middle[j] - vj * middle[i] / v[i]))).join(',\\,');
    }
    // A plane h·f = h·f₀ (h = Aᵀ n), solved for its last coordinate in h.
    const n = new THREE.Vector3(...element.normal);
    const h = [a, b, c].map(edge => edge.dot(n));
    const corner = fractional(element.corners[0]);
    const offset = h.reduce((sum, hk, k) => sum + hk * corner[k], 0);
    let i = 2;
    while (i > 0 && Math.abs(h[i]) <= 1e-6) i--;
    return [0, 1, 2].map(j => (j !== i ? LETTERS[j] : linear([0, 1, 2].filter(k => k !== i).map(k => [-h[k] / h[i], LETTERS[k]]), offset / h[i]))).join(',\\,');
  }
  // An operation in the file's cell (A⁻¹ W A, A⁻¹ τ), its translation the least of those that leave its element where it
  // is (τ + L, L a translation of the cell along the element: R L = L): y−½, −x+½, z+½, not z+3/2.
  const SHIFTS = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) SHIFTS.push([i, j, k]);
  function operationTex({ W, tau, primed }) {  // (primed: a magnetic group's element's, written with its θ)
    const A = new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z);
    const M = toFractional.clone().multiply(new THREE.Matrix3().set(...W.flat())).multiply(A).elements;  // (column-major)
    const R = [0, 1, 2].map(i => [0, 1, 2].map(j => Math.round(M[j * 3 + i])));
    const t = fractional(tau);
    const size = L => t.reduce((sum, x, n) => sum + (x + L[n]) ** 2 - 1e-6 * (x + L[n]), 0);  // (ties: the positive)
    const along = SHIFTS.filter(L => R.every((row, n) => row[0] * L[0] + row[1] * L[1] + row[2] * L[2] === L[n]));
    const L = along.reduce((best, each) => (size(each) < size(best) - 1e-9 ? each : best), [0, 0, 0]);
    return triplet(R, t.map((x, n) => x + L[n]), thetaOf(primed), true);
  }
  // θ written where the elements are a magnetic group's (+1, or −1 for an element coupled with time reversal).
  const thetaOf = primed => (primed === undefined || elementsRegime !== 'magnetic' ? null : primed ? -1 : 1);
  function elementTip(element) {
    if (!element) return null;
    const tex = t => math(options.katex, t);
    if (element.kind === 'translation') {  // (a lattice arrow: N22)
      return `<div class="side-card-head"><span>${element.primed ? 'Antitranslation' : 'Translation'}</span></div>`
        + table([['Operation', tex(triplet([[1, 0, 0], [0, 1, 0], [0, 0, 1]], fractional(element.operations[0].tau).map(x => (Math.abs(x - Math.round(x * 24) / 24) < 1e-5 ? Math.round(x * 24) / 24 : x)), thetaOf(element.primed), true))]]);
    }
    let symbol, kind;
    if (element.direction) {
      symbol = element.order < 0 ? `\\bar{${-element.order}}` : element.screw ? `${element.order}_{${element.screw}}` : `${element.order}`;
      kind = element.order < 0 ? 'Rotoinversion Axis' : element.screw ? 'Screw Axis' : 'Rotation Axis';
    } else if (element.normal) {  // (a plane's kind may be its glide's: 'n', 'axial', …)
      symbol = element.glide || 'm';
      kind = element.glide ? 'Glide Plane' : 'Mirror Plane';
    } else [symbol, kind] = ['\\bar{1}', 'Inversion Centre'];
    if (element.primed) symbol += "'";  // (coupled with time reversal)
    const operations = [...new Set((element.operations ?? []).map(operationTex))];
    const rows = [['Location', tex(locationTex(element))]];
    if (operations.length) rows.push([operations.length > 1 ? 'Operations' : 'Operation', operations.map(tex).join('<br>')]);
    return `<div class="side-card-head"><span>${tex(symbol)} ${kind}</span></div>${table(rows)}`;
  }
  function hover(event) {
    const found = under(event);
    if (!found) { hideTip(); return; }
    if (tip.hidden) {
      tipEvent = event;
      if (!tipTimer) tipTimer = setTimeout(() => { tipTimer = 0; const now = under(tipEvent); if (now) showTip(now, tipEvent); }, TIP_DELAY);
      return;
    }
    showTip(found, event);
  }
  function showTip(atom, event) {  // (an atom, or a card's HTML)
    const box = stage.getBoundingClientRect();
    tip.innerHTML = typeof atom === 'string' ? atom : tipCard(atom);
    tip.style.left = tip.style.top = '0px';  // measured where the whole stage is free to its right, not where it was
    tip.hidden = false;
    const x = event.clientX - box.left, y = event.clientY - box.top;
    const flipX = x + 16 + tip.offsetWidth > box.width, flipY = y + 16 + tip.offsetHeight > box.height;
    const clamp = (v, size_, room) => Math.max(4, Math.min(v, room - size_ - 4));  // always inside the stage
    tip.style.left = `${clamp(flipX ? x - 12 - tip.offsetWidth : x + 14, tip.offsetWidth, box.width)}px`;
    tip.style.top = `${clamp(flipY ? y - 12 - tip.offsetHeight : y + 14, tip.offsetHeight, box.height)}px`;
  }
  let pressed = null;  // where a press began, to tell a click from a drag
  renderer.domElement.addEventListener('pointerdown', event => { dragging = true; hideTip(); pressed = [event.clientX, event.clientY]; menuOpened = false; });
  window.addEventListener('pointerup', () => { dragging = false; }, { signal });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!pressed || Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > 4) return;
    if (event.button !== 0 || menuOpened) return;  // (a right-click is the menu's; a long press opened it)
    const atom = pick(event);
    const multi = selectMode !== 'default';  // (Multi-Select, or Box's clicks)
    const before = selection;
    if (!atom) {
      // (a bond or a polyhedron under it: chosen alone, its card shown; clicked again, or nothing under it, let go)
      const thing = event.shiftKey ? picked : thingAt();
      picked = thing && !(picked && !event.shiftKey && picked.key === thing.key) ? thing : null;
      if (!event.shiftKey) selection = [];  // a click off the atoms clears the selection, in either mode
      // (and lets go of a class the Interactions page chose from its list, unless it was on one of that class's bonds)
      if (!event.shiftKey && !interactions?.cardAt(raycaster)) toldSelection = null;
    } else {
      picked = null;
      const key = keyOf(atom);
      if (selection.some(other => sameKey(other, key))) selection = selection.filter(other => !sameKey(other, key));
      else if (multi) selection = [...selection, key];
      else if (event.shiftKey) selection = [...selection, key].slice(-3);
      else selection = selection.length >= 3 ? [] : [...selection, key];
    }
    // The orbit is shown only for the atom it was asked for: any other selection, or none, starts with it hidden.
    if (!(selection.length === 1 && before.length === 1 && sameKey(selection[0], before[0]))) { orbitShown = false; irrepShown = null; }
    showSelection();
    if (event.pointerType !== 'mouse') {  // a tap: no hover to show the card, so the tap shows it, at once
      const found = atom ?? under(event);
      if (found) showTip(found, event); else hideTip();
    }
  });
  renderer.domElement.addEventListener('pointermove', event => {
    if (dragging || pending || event.pointerType !== 'mouse') return;
    pending = true;
    requestAnimationFrame(() => { pending = false; hover(event); });
  });
  renderer.domElement.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hideTip(); });  // (a finger leaves as it lifts)
  renderer.domElement.addEventListener('wheel', hideTip, { passive: true });
  renderer.domElement.addEventListener('dblclick', () => glides.reset());  // (as the zone's view: a double-click resets it)

  // A box (A30, HIDING-PLAN.md): Shift-drag in any mode, or a drag in Box mode, draws one over the view; every atom
  // drawn whose centre falls in it, front and back, is added to those chosen, and the mode is Multi-Select (a click
  // still adds one, or takes a chosen one away). The orbit's turning waits while it is drawn.
  const boxShape = Object.assign(document.createElement('div'), { className: 'viewer-box', hidden: true });
  stage.appendChild(boxShape);
  let boxing = null;  // where the box began (client px), while it is drawn
  const drawnAtoms = () => [...[...meshes, ...outside].flatMap(list => [...list.magnetic, ...list.other]), ...bonds.flat()]
    .filter(mesh => mesh.visible && mesh.userData.atoms && (mesh.userData.target ?? 1) > 0.02).flatMap(mesh => mesh.userData.atoms);
  // (the atoms inside a box: their centres within it on the screen, before the far plane)
  const insideBox = ([x0, x1], [y0, y1]) => {
    const box = renderer.domElement.getBoundingClientRect();
    return [...new Set(drawnAtoms())].filter(atom => {
      const p = atom.position.clone().project(camera);
      const [x, y] = [box.left + (p.x + 1) / 2 * box.width, box.top + (1 - p.y) / 2 * box.height];
      return p.z < 1 && x >= x0 && x <= x1 && y >= y0 && y <= y1;
    });
  };
  // (while it is drawn, the atoms it would take ringed in grey, the user's: "so you know what you're selecting")
  const boxRings = [];
  const clearBoxRings = () => { for (const sprite of boxRings) { sprite.removeFromParent(); sprite.material.dispose(); } boxRings.length = 0; };
  let boxFrame = 0;
  const spanOf = event => [[boxing.x, event.clientX].sort((p, q) => p - q), [boxing.y, event.clientY].sort((p, q) => p - q)];
  renderer.domElement.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || !(event.shiftKey || selectMode === 'box') || !controls) return;
    boxing = { x: event.clientX, y: event.clientY, id: event.pointerId };
    controls.enabled = false;  // (the orbit's own listener, after this one, does nothing)
    renderer.domElement.setPointerCapture?.(event.pointerId);  // (a finger's moves kept coming here)
  }, { capture: true });
  renderer.domElement.addEventListener('pointermove', event => {
    if (!boxing || event.pointerId !== boxing.id) return;
    const stageBox = stage.getBoundingClientRect(), [[x0, x1], [y0, y1]] = spanOf(event);
    Object.assign(boxShape.style, { left: `${x0 - stageBox.left}px`, top: `${y0 - stageBox.top}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    boxShape.hidden = x1 - x0 < 4 && y1 - y0 < 4;
    if (boxFrame) return;  // (the rings once a frame)
    boxFrame = requestAnimationFrame(() => {
      boxFrame = 0;
      if (!boxing) return;
      clearBoxRings();
      if (!boxShape.hidden) for (const atom of insideBox([x0, x1], [y0, y1])) boxRings.push(ring(atom, 0x8c8c8c));
      if (boxRings.length) content.add(...boxRings);
      render();
    });
  });
  const endBox = (event, cancelled = false) => {
    if (!boxing || event.pointerId !== boxing.id) return;
    const [xs, ys] = spanOf(event);
    boxing = null;
    boxShape.hidden = true;
    controls.enabled = true;
    clearBoxRings();
    render();
    if (cancelled || (xs[1] - xs[0] < 4 && ys[1] - ys[0] < 4)) return;  // (a click: chosen as clicks are)
    const added = insideBox(xs, ys).map(keyOf).filter(key => !selection.some(other => sameKey(other, key)));
    if (added.length) { selection = [...selection, ...added]; boxed = true; picked = null; }
    selectMode = 'multi';  // (Box draws one box: Box again for another)
    showMode();
    showSelection();
  };
  window.addEventListener('pointerup', event => endBox(event), { signal });
  window.addEventListener('pointercancel', event => endBox(event, true), { signal });

  // Hiding by hand (A30): Hide, the atoms chosen; Hide Others, every atom drawn but those (and the ligands of their
  // polyhedra, kept whole); each a step that Undo takes back; Show All, every one. Delete or Backspace, Shift with them,
  // and Ctrl+Z or ⌘Z, while the pointer's page is the view's (not a box being typed in).
  function hideAtoms(keys) {
    const fresh = [...new Set(keys)].filter(key => !hidden.has(key));
    if (!fresh.length) return;
    fresh.forEach(key => hidden.add(key));
    hiddenSteps.push(fresh);
    hidingChanged();
  }
  function hideChosen() {
    const chosen = selection.map(findAtom).filter(Boolean);
    selection = [];
    hideAtoms(chosen.map(atom => hideKey(atom.site, atom.position)));
  }
  function hidePicked() {  // (a bond or a polyhedron alone, its atoms kept)
    if (!picked) return;
    const key = picked.key;
    picked = null;
    hideAtoms([key]);
  }
  function hideOthers() {
    let chosen = selection.map(findAtom).filter(Boolean);
    if (!chosen.length && picked) chosen = picked.kind === 'polyhedron' ? [picked.item] : endsOf(picked.kind, picked.item);  // (a bond's ends, a polyhedron's centre)
    if (!chosen.length) return;
    const kept = new Set(chosen.map(atom => hideKey(atom.site, atom.position)));
    for (const atom of chosen) for (const { ligand, point } of atom.neighbours ?? []) kept.add(hideKey(ligand, point));
    hideAtoms([...atoms, ...extra, ...reachedAtoms].map(atom => hideKey(atom.site, atom.position)).filter(key => !kept.has(key)));
  }
  function undoHiding() {
    const last = hiddenSteps.pop();
    if (!last) return;
    last.forEach(key => hidden.delete(key));
    hidingChanged();
  }
  function showAllHidden() {
    if (!hidden.size && !hiddenSteps.length) return;
    hidden.clear();
    hiddenSteps.length = 0;
    hidingChanged();
  }
  function hidingChanged() {
    options.keepHidden?.([...hidden]);  // (one's own file's, with the recent files)
    switches();
    rebuild();
  }
  undoHideButton.addEventListener('click', undoHiding);
  panel.querySelector('[data-show-hidden]').addEventListener('click', showAllHidden);
  window.addEventListener('keydown', event => {
    if (!panel.offsetParent || event.altKey || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z' && hiddenSteps.length) {
      event.preventDefault();
      undoHiding();
    } else if (!event.ctrlKey && !event.metaKey && (event.key === 'Delete' || event.key === 'Backspace') && (selection.length || picked)) {
      event.preventDefault();
      if (event.shiftKey) hideOthers(); else if (selection.length) hideChosen(); else hidePicked();
    } else if (event.key === 'Escape' && !event.defaultPrevented && (selection.length || picked)) {  // (let go of what is chosen, unless a card or menu took it)
      selection = [];
      picked = null;
      showSelection();
    }
  }, { signal });

  // The right-click menu (A32, the user's: "right clicking a selected object or set of objects should give a menu with
  // some of the common actions"): a right-click without a drag (a right-drag pans, as ever), or a long press on a touch
  // screen, opens it at the pointer. What is right-clicked outside the selection is chosen first, as a click chooses it;
  // inside it, the menu is the whole selection's (a box's atoms). Its items, each something vista does already:
  //   - an atom or atoms: Centre View Here; Hide, Hide Others; Label (its species', on or off) and, two, Add Bonds;
  //     Show Orbit, Site Symmetry, Site Interactions (a spin's site: its anisotropy) and Site Representations (one);
  //     Bond Symmetry and Bond Interactions (two spins: their exchange) (two); Edit Style… (the Display page's card) (the
  //     user's, 29 October: links to the Interactions and Representations pages, each named and with its icon);
  //   - a bond: Centre View Here (its middle); Hide, Hide Others; Add Bonds (every bond of its class, a set of the Bonds
  //     group); Bond Symmetry, Bond Interactions (two spins'); Edit Style… (its pair's card); a hydrogen bond or a
  //     contact: Centre View Here, Hide, Hide
  //     Others; a polyhedron: Centre View Here, Hide, Hide Others, Edit Style… (no labels for these: the user's);
  //   - nothing: Reset View; Show All (with anything hidden); Save Image….
  // Closed by Escape, a click elsewhere, a turn of the wheel; the arrow keys and Enter within it.
  let menuOpened = false;  // (during a press: a long press opened the menu, so its lifting is no tap)
  const contextMenu = control_('div', { className: 'side-menu-list viewer-menu', hidden: true });
  contextMenu.setAttribute('role', 'menu');
  panel.append(contextMenu);
  const closeMenu = () => { contextMenu.hidden = true; };
  const turnTo = name => {  // (a page of the sidebar, as its tab: the Display page's Selection opened)
    panel.querySelector(`.side-pages [data-page="${name}"]`)?.click();
    if (name === 'display') { displaySelecting.open = true; displaySelecting.scrollIntoView({ block: 'nearest' }); }
  };
  const hasPage = name => Boolean(panel.querySelector(`.side-pages [data-page="${name}"]`));
  const spinAt = atom => spinSites.includes(atom.site.index);  // (a spin's site: the Interactions page has its card)
  // (its items in groups (the user's: the view centred first, the hiding together, the symmetry together, the style
  // last), each with its icon; a toggle's tick at the right)
  const centreItem = point => ({ icon: 'centre', text: 'Centre View Here',
    act: () => glide(camera.position.clone().sub(controls.target), camera.up.clone(), 350, point.clone()) });
  const styleItem = () => ({ icon: 'style', text: 'Edit Style\u2026', act: () => turnTo('display') });
  const bondsItem = bond => (bondDrawn(bond) ? { icon: 'unbonds', text: 'Remove Bonds', act: () => removeBondsLike(bond) }
    : { icon: 'bonds', text: 'Add Bonds', act: () => addBondsLike(bond) });
  function atomItems(atom) {
    const chosen = selection.map(findAtom).filter(Boolean);
    const names = [...new Set(chosen.map(one => data.species[one.species]))], name = data.species[atom.species];
    const one = chosen.length === 1, pair = chosen.length === 2 ? chosen : null;
    return [
      [centreItem(atom.position)],
      [{ icon: 'hide', text: 'Hide', key: 'Delete', act: hideChosen }, { icon: 'others', text: 'Hide Others', key: 'Shift+Delete', act: hideOthers }],
      [{ icon: 'label', text: 'Label', checked: labelledOf(name), off: Boolean(labelsInput?.disabled), act: () => {
        const on = !labelledOf(name);
        settings.species = { ...settings.species };
        for (const each of names) settings.species[each] = { ...settings.species[each], label: on };
        rebuild();
        showDisplaySelection(true);
      } },
      pair && bondsItem(bondBetween(...pair))],
      [one && chosen[0].site.info && { icon: 'orbit', text: 'Show Orbit', checked: orbitShown, act: () => {
        orbitShown = !orbitShown;
        if (!orbitShown) irrepShown = null;
        showSelection();
      } },
      one && hasPage('symmetry') && { icon: 'symmetry', text: 'Site Symmetry', act: () => turnTo('symmetry') },
      one && spinAt(chosen[0]) && hasPage('interactions') && { icon: 'interactions', text: 'Site Interactions', act: () => turnTo('interactions') },
      one && chosen[0].site.info && hasPage('representations') && { icon: 'representations', text: 'Site Representations', act: () => turnTo('representations') },
      pair && hasPage('symmetry') && { icon: 'symmetry', text: 'Bond Symmetry', act: () => turnTo('symmetry') },
      pair && pair.every(spinAt) && hasPage('interactions') && { icon: 'interactions', text: 'Bond Interactions', act: () => turnTo('interactions') }],
      [styleItem()],
    ];
  }
  function thingItems(thing) {
    const ends = thing.kind === 'polyhedron' ? [thing.item] : endsOf(thing.kind, thing.item);
    const drawn = ends.map(drawnAt), bond = thing.kind === 'bond';
    const chooseEnds = page => {  // (its two atoms chosen, and the page turned to: their bond's)
      picked = null;
      selection = drawn.map(keyOf);
      showSelection();
      turnTo(page);
    };
    const middle = ends.reduce((sum, end) => sum.add(end.position), new THREE.Vector3()).multiplyScalar(1 / ends.length);
    return [
      [centreItem(middle)],
      [{ icon: 'hide', text: 'Hide', key: 'Delete', act: hidePicked }, { icon: 'others', text: 'Hide Others', key: 'Shift+Delete', act: hideOthers }],
      [bond && bondsItem(bondBetween(...ends))],
      [bond && hasPage('symmetry') && { icon: 'symmetry', text: 'Bond Symmetry', off: !drawn.every(Boolean), act: () => chooseEnds('symmetry') },
      bond && ends.every(spinAt) && hasPage('interactions') && { icon: 'interactions', text: 'Bond Interactions', off: !drawn.every(Boolean),
        act: () => chooseEnds('interactions') }],
      [(bond || thing.kind === 'polyhedron') && styleItem()],
    ];
  }
  const emptyItems = () => [
    [{ icon: 'reset', text: 'Reset View', act: () => glides.reset() }],
    [hidden.size > 0 && { icon: 'show', text: 'Show All', act: showAllHidden }],
    [{ icon: 'save', text: 'Save Image\u2026', act: () => panel.querySelector('[data-save]')?.click() }],
  ];
  function openMenu(event) {
    hideTip();
    const atom = pick(event), thing = atom ? null : thingAt();  // (thingAt: the raycaster as pick left it)
    let items;
    if (atom) {
      const key = keyOf(atom);
      if (!selection.some(other => sameKey(other, key))) {  // (outside the selection: chosen first)
        picked = null;
        selection = [key];
        orbitShown = false;
        irrepShown = null;
        showSelection();
      }
      items = atomItems(atom);
    } else if (thing) {
      if (picked?.key !== thing.key) {
        picked = thing;
        selection = [];
        showSelection();
      }
      items = thingItems(thing);
    } else items = emptyItems();
    const groups = items.map(group => group.filter(Boolean)).filter(group => group.length);
    contextMenu.replaceChildren(...groups.flatMap((group, n) => [
      ...(n ? [Object.assign(control_('div', { className: 'viewer-menu-rule' }), { role: 'separator' })] : []),
      ...group.map(({ icon, text, key, checked, off, act }) => {
        const item = control_('div', { className: 'side-menu-item', tabIndex: -1 }, [
          control_('span', { className: 'viewer-menu-icon', innerHTML: MENU_ICONS[icon] ?? '' }),
          control_('span', { className: 'viewer-menu-text', textContent: text }),
          control_('span', { className: `viewer-menu-key${checked ? ' on' : ''}`, textContent: checked ? '\u2713' : key ?? '' })]);
        item.setAttribute('role', checked === undefined ? 'menuitem' : 'menuitemcheckbox');
        if (checked !== undefined) item.setAttribute('aria-checked', String(checked));
        if (off) item.setAttribute('aria-disabled', 'true');
        item.addEventListener('click', () => { if (off) return; closeMenu(); act(); });
        return item;
      })]));
    contextMenu.hidden = false;
    const { width, height } = contextMenu.getBoundingClientRect();
    contextMenu.style.left = `${Math.max(4, Math.min(event.clientX, innerWidth - width - 4))}px`;
    contextMenu.style.top = `${Math.max(4, Math.min(event.clientY, innerHeight - height - 4))}px`;
    contextMenu.querySelector('.side-menu-item:not([aria-disabled])')?.focus({ preventScroll: true });
  }
  let rightAt = null;  // where a right press began, to tell a click from a drag (a pan)
  renderer.domElement.addEventListener('pointerdown', event => { rightAt = event.button === 2 ? [event.clientX, event.clientY] : null; });
  renderer.domElement.addEventListener('pointerup', event => {
    if (event.button === 2 && rightAt && Math.hypot(event.clientX - rightAt[0], event.clientY - rightAt[1]) <= 4) openMenu(event);
    rightAt = null;
  });
  renderer.domElement.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents) { menuOpened = true; openMenu(event); }  // (a long press)
  });
  window.addEventListener('pointerdown', event => { if (!contextMenu.hidden && !contextMenu.contains(event.target)) closeMenu(); }, { capture: true, signal });
  window.addEventListener('wheel', () => { if (!contextMenu.hidden) closeMenu(); }, { capture: true, passive: true, signal });
  window.addEventListener('keydown', event => {
    if (contextMenu.hidden) return;
    const items = [...contextMenu.querySelectorAll('.side-menu-item:not([aria-disabled])')], at = items.indexOf(document.activeElement);
    if (event.key === 'Escape') { event.preventDefault(); closeMenu(); }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    } else if (event.key === 'Enter' && at >= 0) { event.preventDefault(); items[at].click(); }
  }, { capture: true, signal });

  // Images: the view drawn at a given size into a 2D canvas (white behind it, or nothing). Saving takes the
  // current view; printing takes the default view (orthographic, reset, all atoms), drawn just before the page
  // is laid out for paper, and the stage returns to its view afterwards. The image is what the view is settling to
  // (a rebuild waiting for its frame done now, fades at their ends), drawn in tiles no larger than the canvas
  // already is (at least 512 px), so a 4× image asks no more of the graphics card than the stage does.
  function draw(canvas, width, height, setup, background = '#ffffff', { settled = true } = {}) {
    if (settled) settle();  // (a film's frame is drawn as it is, mid-way)
    const ratio = renderer.getPixelRatio();
    // (tiles no larger than the stage's canvas, or 512, and all alike: a 1080 × 1920 film from a 539 × 959 stage in
    // 3 × 3 tiles of 360 × 640, not 959 + 959 + 2 down, whose last, 2 px, was the one the axes in the corner were drawn in)
    const [across, down] = [Math.ceil(width / Math.max(512, renderer.domElement.width)), Math.ceil(height / Math.max(512, renderer.domElement.height))];
    const tileWidth = Math.ceil(width / across), tileHeight = Math.ceil(height / down);
    renderer.setPixelRatio(1);
    frame(width, height, false);
    setup?.();  // (its view, fitted to the image's shape)
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    }
    // (with Ambient Occlusion each tile drawn with a margin as wide as its reach, and its middle kept: no seams)
    const margin = settings.occlusion > 0 && occlusion ? occlusionMargin(height) : 0;
    for (let y = 0; y < height; y += tileHeight) {
      for (let x = 0; x < width; x += tileWidth) {
        const w = Math.min(tileWidth, width - x), h = Math.min(tileHeight, height - y);
        camera.setViewOffset(width, height, x - margin, y - margin, w + 2 * margin, h + 2 * margin);
        renderer.setSize(w + 2 * margin, h + 2 * margin, false);
        paint({ width: w + 2 * margin, height: h + 2 * margin, inset: margin, triad: x === 0 && y + h === height, background });
        context.drawImage(renderer.domElement, margin, margin, w, h, x, y, w, h);
      }
    }
    camera.clearViewOffset();
    permKey?.drawInto(context, width, height);  // (the key of a part of Γ_perm pictured, in its corner as on the stage)
    if (origin?.shown()) origin.drawInto(context, width, height);  // (and the common-origin view in its)
    // The HTML over the drawing (labels, measurements, the sublattice key), as it is on the screen, scaled.
    orientMeasures();
    labelLayer.render(scene, camera);
    drawOverlay(context, [labelLayer.domElement, classKey, symbolBox, irrepBox, filmCard], renderer.domElement, width / shownSize()[0]);
    renderer.setPixelRatio(ratio);
  }
  function image(scale = 2, background = settings.background) {  // the view as a picture, `scale` times the stage's size
    const canvas = document.createElement('canvas');
    draw(canvas, Math.round(scale * stage.clientWidth), Math.round(scale * stage.clientHeight), undefined, background);
    frame();
    return canvas;
  }
  function download(blob, name) {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  // The view as a vector image (A24; ./vector.js: an SVG of shapes, cut where they pass through each other and painted
  // back to front; the user's, 4 December: "a different mode", no lighting, not the screen's picture). What the view
  // draws is read from the scene itself, so whatever is shown is in it, as faded as it is: every sphere an atom (an
  // ellipsoid by its matrix), every cylinder a stick or an arrow's shaft, every cone a head, every other mesh's
  // triangles flat faces (the polyhedra's, a slab's, a mirror plane's sheet), every line a line (the cells', the
  // polyhedra's edges, an ellipsoid's rings), every label text; then the axes in the corner. Left out: what is drawn
  // over the view rather than in it (marks, glyphs, sprites), the floor, the octants' shading. (The outlines are not
  // read as meshes: each outlined mesh is marked, userData.outlined, and the image draws its own.)
  // Orthographic or in perspective, as the view is: in perspective from the camera, its field of view and zoom, the
  // picture's middle the stage's (the user's, 5 December: "The SVG should follow the view. That's the whole point."). The look, the
  // Save card's: shading (Gradient or Flat), highlight (a glint on each atom); and the view's Outlines, as
  // wide on the picture as on the screen, round what has them there (the atoms, the bonds, the moments' arrows).
  // (drawing: the Save card's Drawing (src/viewer/drawing.js), each piece with what it is: an atom its species, a stick
  // or a head its role, a line whether it is the cells' or a polyhedron's, a face a polyhedron's or a plane's)
  function vector(background = settings.background, { shading = 'gradient', highlight = false, drawing = false, fill = 'hatching', size = 'screen' } = {}) {
    settle();
    scene.updateMatrixWorld(true);
    const width = stage.clientWidth, height = stage.clientHeight;
    const e = camera.matrixWorld.elements, target = controls.target, spot = target.clone().project(camera);
    const [right, up, eye] = [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]];
    const view = camera.isPerspectiveCamera
      ? perspectiveView({ camera: [e[12], e[13], e[14]], origin: [width / 2, height / 2], right, up, eye, centre: target.toArray(),
        focal: height / 2 * camera.zoom / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), near: camera.near })
      : orthographic({ centre: target.toArray(), origin: [(spot.x + 1) / 2 * width, (1 - spot.y) / 2 * height], right, up, eye,
        scale: height * camera.zoom / (camera.top - camera.bottom) });
    const scale = view.scale;  // (px to the Å; in perspective, where the view's centre is)
    const pieces = [], texts = [];
    const whole = new THREE.Matrix4(), own_ = new THREE.Matrix4(), tint = new THREE.Color(), each = new THREE.Color(), point = new THREE.Vector3();
    const hex = (color, by = null) => `#${(by ? tint.copy(color).multiply(by) : color).getHexString()}`;
    const strength = material => (material.transparent ? material.opacity : 1);
    const full = geometry => geometry.type === 'SphereGeometry' && geometry.parameters.phiLength > 6.28 && geometry.parameters.thetaLength > 3.14;
    const css = value => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value); return m ? `#${m.slice(1, 4).map(v => Number(v).toString(16).padStart(2, '0')).join('')}` : '#111111'; };
    // (a shape of an instance, or of a mesh alone: `matrix` takes the geometry to the scene)
    const shaped = (object, matrix, colour, opacity, atom = null) => {
      const g = object.geometry, m = matrix.elements, look = object.userData.outlined ? { opacity, outlined: true } : { opacity };
      if (drawing) Object.assign(look, { ...(atom ? { species: atom.species } : {}), ...(object.userData.role === 'arrow' ? { role: 'arrow' } : object.userData.who ? { role: object.userData.kind === 'hbond' ? 'hbond' : 'bond' } : {}) });
      if (g.type === 'CylinderGeometry' || g.type === 'ConeGeometry') {  // (an arrow's shaft and head carry their atoms too: by their shape)
        const h = g.parameters.height / 2, wide = Math.hypot(m[0], m[1], m[2]) * (g.type === 'ConeGeometry' ? g.parameters.radius : g.parameters.radiusTop);
        const [from, to] = [-h, h].map(y => point.set(0, y, 0).applyMatrix4(matrix).toArray());
        if (Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) > 1e-6 && wide > 1e-6) pieces.push({ kind: g.type === 'ConeGeometry' ? 'cone' : 'rod', a: from, b: to, radius: wide, colour, ...look });
      } else if (atom || full(g)) {
        const r = full(g) ? g.parameters.radius : 1;
        pieces.push({ kind: 'ball', centre: [m[12], m[13], m[14]], matrix: [[m[0] * r, m[4] * r, m[8] * r], [m[1] * r, m[5] * r, m[9] * r], [m[2] * r, m[6] * r, m[10] * r]], colour, ...look });
      }
    };
    // (the selection's marks, over the view as on the screen (the user's, 5 December: "if I select some atoms and I get a
    // distance between them or an angle, it draws the text for the angle and the text for the distance, but it doesn't
    // draw the dotted line or the circles"): a chosen atom's ring; the dashed path through the chosen atoms, each
    // angle's arc, a polyhedron's edges; on the picture itself, its dashes as long as the screen's where each piece is)
    const marked = (object, material) => {
      const colour = hex(material.color), opacity = strength(material);
      if (object.isSprite) {
        const centre = object.getWorldPosition(point).toArray(), wide = object.getWorldScale(new THREE.Vector3()).x * view.scaleAt(centre);
        pieces.push({ kind: 'ring', flat: [view.at(centre)], radius: RING[0] * wide, width: RING[1] * wide, colour, opacity, mark: true });
        return;
      }
      const at_ = object.geometry.attributes.position, step = object.isLineSegments ? 2 : 1, dashed = material.isLineDashedMaterial;
      let gone = 0;  // (along the path so far, Å: where its dashes are)
      for (let n = 0; n + 1 < at_.count; n += step) {
        const [p, q] = [n, n + 1].map(i => point.fromBufferAttribute(at_, i).applyMatrix4(object.matrixWorld).toArray());
        const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), [P, Q] = [view.at(p), view.at(q)], ratio = long > 1e-9 ? Math.hypot(Q[0] - P[0], Q[1] - P[1]) / long : 0;
        const period = material.dashSize + material.gapSize;
        pieces.push({ kind: 'line', flat: [P, Q], colour, width: 1, opacity, mark: true,
          ...(dashed ? { dash: [material.dashSize * ratio, material.gapSize * ratio], offset: (gone % period) * ratio } : {}) });
        gone += long;
      }
    };
    content.traverseVisible(object => {
      const material = object.material;
      if (material && !Array.isArray(material) && material.depthTest === false && halos.includes(object) && (object.isSprite ? material.map === ringTexture : object.isLine)) {
        marked(object, material);
        return;
      }
      if (object.isCSS2DObject) {
        const element = object.element, text = element.textContent.trim();
        if (!text || element.style.display === 'none') return;
        const style = getComputedStyle(element), size = parseFloat(style.fontSize) || 14;
        let [x, y] = view.at(object.getWorldPosition(point).toArray());
        if (Number(style.opacity) < 0.05) return;
        // (a distance's, turned along its line and lifted off it, as orientMeasures() turns it: rotate(θ) translateY(-0.8em))
        const turn = element.firstElementChild?.style.transform ?? '', angle = Number(/rotate\((-?[\d.]+)deg\)/.exec(turn)?.[1] ?? 0);
        const lift = -Number(/translateY\((-?[\d.]+)em\)/.exec(turn)?.[1] ?? 0) * size, radians = angle * Math.PI / 180;
        x += lift * Math.sin(radians);
        y -= lift * Math.cos(radians);
        texts.push({ x, y: y + size * 0.34, text, size, colour: css(style.color), italic: style.fontStyle === 'italic', bold: Number(style.fontWeight) >= 600,
          halo: getComputedStyle(element.firstElementChild ?? element).textShadow !== 'none', ...(angle ? { angle } : {}) });
        return;
      }
      if (!material || Array.isArray(material) || material.visible === false || ['hull', 'disk', 'rim'].includes(object.userData.role) || object.userData.floor || object.isSprite) return;
      if (material.map || material.depthTest === false) return;  // (a glyph; a mark drawn over the view)
      const opacity = strength(material);
      if (opacity < 0.02) return;
      if (object.isInstancedMesh) {
        const atoms_ = object.userData.atoms ?? null;
        if (!atoms_ && !full(object.geometry) && object.geometry.type !== 'CylinderGeometry' && object.geometry.type !== 'ConeGeometry') return;
        for (let n = 0; n < object.count; n++) {
          object.getMatrixAt(n, own_);
          whole.multiplyMatrices(object.matrixWorld, own_);
          const colour = material.vertexColors && atoms_ ? `#${tint.setRGB(...colourOf(data.species[atoms_[n].species]), THREE.SRGBColorSpace).getHexString()}`
            : object.instanceColor ? (object.getColorAt(n, each), hex(material.color, each)) : hex(material.color);
          shaped(object, whole, colour, opacity, atoms_?.[n] ?? null);
        }
      } else if (object.isLineSegments2 || object.isLine) {  // (before the meshes: a wide line is a mesh too, its geometry the one quad each
        // segment is drawn with; read as a mesh it was that quad, a black patch by the origin, and no line: the slab's arrow's stem)
        const colour = hex(material.color), wide = object.isLineSegments2 ? material.linewidth : 1;
        const dash = (object.isLineSegments2 ? material.dashed : material.isLineDashedMaterial) ? [material.dashSize * scale, material.gapSize * scale] : null;
        const role = drawing ? (cellLines.includes(object) ? 'cell' : object.userData.edges ? 'edge' : null) : null;
        const line = (from, to) => pieces.push({ kind: 'line', a: from, b: to, colour, width: wide, opacity, dash, ...(role ? { role } : {}) });
        if (object.isLineSegments2) {
          const [starts, ends] = [object.geometry.attributes.instanceStart, object.geometry.attributes.instanceEnd];
          for (let n = 0; n < starts.count; n++) line(point.fromBufferAttribute(starts, n).applyMatrix4(object.matrixWorld).toArray(), point.fromBufferAttribute(ends, n).applyMatrix4(object.matrixWorld).toArray());
        } else {
          const at_ = object.geometry.attributes.position, step = object.isLineSegments ? 2 : 1;
          for (let n = 0; n + 1 < at_.count; n += step) line(point.fromBufferAttribute(at_, n).applyMatrix4(object.matrixWorld).toArray(), point.fromBufferAttribute(at_, n + 1).applyMatrix4(object.matrixWorld).toArray());
        }
      } else if (object.isMesh) {
        const g = object.geometry;
        if (full(g) || g.type === 'CylinderGeometry' || g.type === 'ConeGeometry') { shaped(object, object.matrixWorld, hex(material.color), opacity); return; }
        if (material.side === THREE.BackSide || g.type === 'SphereGeometry') return;  // (a surface's back, drawn again from its front; an octant)
        const at_ = g.attributes.position, count = g.index ? g.index.count : at_.count;
        if (!at_ || count > 15000) return;
        const colour = hex(material.color), corner = n => point.fromBufferAttribute(at_, g.index ? g.index.getX(n) : n).applyMatrix4(object.matrixWorld).toArray();
        for (let n = 0; n + 2 < count; n += 3) {
          const points = [corner(n), corner(n + 1), corner(n + 2)];
          const [u, v] = [1, 2].map(k => points[k].map((x, i) => x - points[0][i]));
          // (a face a little clearer than on the screen, where the light brightens it: flat colour laid over flat colour
          // darkens faster; lit where the screen lights it, a polyhedron's, not a plane's)
          if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-8) pieces.push({ kind: 'face', points, colour, opacity: opacity < 0.999 ? 0.6 * opacity : 1, lit: !material.isMeshBasicMaterial,
            ...(drawing ? { role: object.userData.faces ? 'polyhedron' : 'plane' } : {}) });
        }
      }
    });
    // (the axes in the corner, as the view has them: their letters text)
    if (settings.triad) {
      const corner = [52, height - 52];
      [[a, 'a'], [b, 'b'], [c, 'c']].forEach(([axis, name]) => {
        const d = axis.clone().normalize().toArray(), end = [d[0] * view.right[0] + d[1] * view.right[1] + d[2] * view.right[2], -(d[0] * view.up[0] + d[1] * view.up[1] + d[2] * view.up[2])];
        pieces.push({ kind: 'line', flat: [corner, [corner[0] + 30 * end[0], corner[1] + 30 * end[1]]], colour: '#111111', width: 1, head: { long: 0.28, wide: 2.1 } });
        texts.push({ x: corner[0] + 42 * end[0], y: corner[1] + 42 * end[1] + 5, text: name, size: 16, italic: true, corner: true });
      });
    }
    if (drawing) return drawingImage({ width, height, view, pieces, texts, title: panel.dataset.name || '', names: data.species.map(name => String(name)), shading, fill, size });
    return vectorImage({ width, height, view, pieces, texts, background: background === 'none' ? null : background, title: panel.dataset.name || '',
      shading, highlight, outline: settings.outlines > 0 ? settings.outlines * scale : 0, size, light: lightInView() });  // (the view's light: the user's, 5 December)
  }
  // (the Save card's: a Raster as a PNG or a TIFF, a Vector or a Drawing as a PDF or an SVG; a Raster's background As
  // Shown, the view's, or none; a Vector's the view's where Background is checked (backdrop), else none)
  async function save({ format, scale, background, backdrop = false, shading, highlight, fill, size, file }) {
    const shown_ = background === 'shown' ? settings.background : background, name = panel.dataset.name || 'cell';
    if (format === 'raster') {
      const canvas = image(scale, shown_);
      if (file === 'tiff') download(await tiffOf(canvas, 96 * scale), `${name}.tiff`);
      else canvas.toBlob(blob => download(blob, `${name}.png`), 'image/png');
      return;
    }
    const { svg } = format === 'drawing' ? vector('#ffffff', { drawing: true, shading, fill, size }) : vector(backdrop ? settings.background : null, { shading, highlight, size });
    const stem = format === 'drawing' ? `${name}-drawing` : name;
    if (file === 'pdf') download(new Blob([await pdfOf(svg)], { type: 'application/pdf' }), `${stem}.pdf`);
    else download(new Blob([svg], { type: 'image/svg+xml' }), `${stem}.svg`);
  }
  // A Drawing previewed, a mode (the user's, 5 December: "Do number 1", a Preview button on the Save card; then "if I
  // rotate when we're in preview mode, it re-renders. It rotates in the original renderer, but then when I finish
  // rotating, it shows me the line drawing... some sort of indicator or button, maybe in the upper right-hand corner,
  // that indicates that we're doing this preview and lets me end the preview mode"): the file Save would write, over
  // the view at its size (a Page's or a Column's marks as heavy as they print, against the screen's), the pointer
  // through it to the view. The view changed (its camera, size, settings, build, what is shown or hidden), the screen's
  // picture until it has been still QUIET ms (a fade's or an operation's paints putting it off), then drawn again. End
  // Preview, at the stage's upper right, or Escape, ends it; Preview again, drawn with the card's choices then. Its
  // Shading, Fill or Size changed on the card meanwhile, drawn again with them at once (the user's, 5 December: "if I
  // switch from stipple to hatching, the preview should update"; choose(), told by the card).
  const QUIET = 250;
  function preview({ shading, fill, size: print }) {
    let look = { shading, fill, print };
    previewing?.end();
    const cover = Object.assign(document.createElement('div'), { className: 'viewer-preview', hidden: true });
    const picture = Object.assign(document.createElement('img'), { alt: `${panel.dataset.name || 'cell'} drawing` });
    const end = Object.assign(document.createElement('button'), { type: 'button', className: 'side-button viewer-preview-end', textContent: 'End Preview' });
    cover.append(picture);
    stage.append(cover, end);
    const ends = new AbortController();
    let url = null, timer = null, drawn = '', drawing = false;
    const state = () => [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, ...size, builds, filters, hidden.size].join(' ') + JSON.stringify(settings);
    const draw = () => {
      timer = null;
      if (disposed || previewing !== mode) return;
      drawing = true;
      let svg;
      try { svg = vector('#ffffff', { drawing: true, shading: look.shading, fill: look.fill, size: look.print }).svg; } finally { drawing = false; }
      const at = state();
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      picture.onload = () => { if (previewing === mode && state() === at) { drawn = at; cover.hidden = false; } };
      picture.src = url;
      drawn = at;
    };
    const mode = {
      painted: () => {  // (and while it waits, any paint, a fade's or an operation's, puts it off)
        if (drawing || (timer === null && state() === drawn)) return;
        cover.hidden = true;
        drawn = '';
        clearTimeout(timer);
        timer = setTimeout(draw, QUIET);
      },
      choose: ({ format, shading: s, fill: f, size: p }) => {  // (the card's choices changed: a Drawing's, drawn again; the picture before kept till then)
        if (format !== 'drawing' || (s === look.shading && f === look.fill && p === look.print)) return;
        look = { shading: s, fill: f, print: p };
        clearTimeout(timer);
        timer = setTimeout(draw, 0);  // (after the card's button shows itself chosen)
      },
      end: () => { clearTimeout(timer); cover.remove(); end.remove(); if (url) URL.revokeObjectURL(url); ends.abort(); if (previewing === mode) { previewing = null; render(); } },
    };
    end.addEventListener('click', mode.end);
    window.addEventListener('keydown', event => { if (event.key === 'Escape' && !event.defaultPrevented && previewing === mode) { event.preventDefault(); mode.end(); } }, { signal: AbortSignal.any([signal, ends.signal]) });
    previewing = mode;
    render();  // (drawn QUIET ms on, the card gone)
  }
  const saving = savePopover(panel.querySelector('[data-save]'), save, { signal, preview, changed: choices => previewing?.choose(choices) });  // (the one way: U3)

  // The sidebar's pages (U1), each one kind of thing: Structure, what it is (the selection, then the page's own
  // sections, options.sections: its facts and sites); Symmetry, where there is symmetry to show (the selection, the
  // operations, or the chosen atom's or bond's own, and the elements last, folded); Interactions, what the symmetry
  // allows between spins (./interactions.js); Display, how it is drawn (and the view), last. Then, a second row of
  // tabs for group theory: Representations (the chosen atom's Γ_perm and Γ_mag, options.representationSections: the
  // multipoles). Tabs at the sidebar's top, pinned there.
  const page = (name, hidden = true) => {
    const element = Object.assign(document.createElement('div'), { className: 'side-page', hidden });
    element.dataset.page = name;
    side.append(element);
    return element;
  };
  const structurePage = page('structure', false), displayPage = page('display');
  let symmetryPage = null, representationsPage = null, interactionsPage = null;
  let playerBox = null;  // the Symmetry page's player, over the view's lower right
  let filmCard = null;  // the operation a film is made of, named in the view's corner while it is made (record)
  let filming = null;  // the film being made: { cancelled }
  let armed = null;  // Record turned on, the next operation played to be filmed: its choices, { format, aspect, height, … }
  let films = null;  // the player's Record card (filmPopover), its choices kept by Save as Default
  let regimeSwitch = null;  // the group the Symmetry page works in, crystal or magnetic: in the bar (index.html's #regime)
  let onPage = null;  // (the Symmetry page, when it is shown or left)
  let interactions = null;  // the Interactions page's own (createInteractionsPage)
  if (options.symmetric) {
    symmetryPage = page('symmetry');
    representationsPage = page('representations');
    for (const make of options.representationSections ?? []) representationsPage.append(make());
    if (options.interactions && spinSites.length) interactionsPage = page('interactions');  // (magnetic elements to join)
  }
  const pages = [structurePage, symmetryPage, interactionsPage, displayPage, representationsPage].filter(Boolean);
  const PAGE_NAMES = { structure: 'Structure', symmetry: 'Symmetry', interactions: 'Interactions', display: 'Display', representations: 'Representations' };
  // The tabs, all peers (the user's): in their order, spread evenly over two rows where there are more than three (five
  // three over two, four two over two), else one.
  const ORDER = ['structure', 'symmetry', 'interactions', 'representations', 'display'];  // (Display last: the user's)
  const present = ORDER.filter(name => pages.some(each => each.dataset.page === name));
  const split = present.length > 3 ? Math.ceil(present.length / 2) : present.length;
  const TAB_ROWS = [present.slice(0, split), present.slice(split)];
  const tabs = Object.assign(document.createElement('div'), { className: 'side-pages', role: 'tablist' });
  tabs.innerHTML = TAB_ROWS.filter(row => row.length)
    .map(row => `<div class="viewer-tools side-pages-row">${row.map(name => `<button type="button" role="tab" data-page="${name}"${name === 'structure' ? ' class="active"' : ''} aria-selected="${name === 'structure'}">${PAGE_NAMES[name]}</button>`).join('')}</div>`).join('');
  side.prepend(Object.assign(document.createElement('div'), { className: 'side-tabs' }));
  side.firstChild.append(tabs);
  tabs.querySelectorAll('button').forEach(tab => tab.addEventListener('click', () => {
    tabs.querySelectorAll('button').forEach(other => {
      other.classList.toggle('active', other === tab);
      other.setAttribute('aria-selected', String(other === tab));
    });
    for (const each of pages) each.hidden = each.dataset.page !== tab.dataset.page;
    interactions?.shown(tab.dataset.page === 'interactions');
    drawSiteAxes();
    onPage?.(tab.dataset.page);
  }));
  const resets = [];  // each control's way back to its default (Reset All)
  const shows = [];  // some controls' way to show the settings as they are (a VESTA file's look, turned on or off)
  function control_(tag, attributes = {}, children = []) {
    const element = Object.assign(document.createElement(tag), attributes);
    element.append(...children);
    return element;
  }
  function section(title, open = true, on = displayPage) {  // (on the Display page, unless another is given)
    const details = control_('details', { className: 'side-section', open });
    details.append(control_('summary', { textContent: title }));
    on.append(details);
    return details;
  }
  function groupBox(parent, title) {  // a group of a section: a thin box, its title in its edge at the top left
    return parent.appendChild(control_('fieldset', { className: 'side-group' }, [control_('legend', { textContent: title })]));
  }
  function row(parent, label, ...controls_) {
    const element = control_('div', { className: 'side-row' }, [control_('span', { className: 'side-label', innerHTML: label }), ...controls_]);
    parent.append(element);
    return element;
  }
  const RESET_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>';
  // Each control starts at its setting (a saved default, U11, where there is one) and goes back to the page's own.
  function slider(min, max, step, value, format, onInput, initial = value) {  // with its own reset, at the far right
    const input = control_('input', { type: 'range', min, max, step, value: initial });
    const output = control_('output', { textContent: format(initial) });
    const show = v => { input.value = v; output.textContent = format(v); };
    input.addEventListener('input', () => { show(Number(input.value)); onInput(Number(input.value)); });
    const back = control_('button', { type: 'button', className: 'side-slider-reset', innerHTML: RESET_ICON, title: 'Back to the default' });
    back.setAttribute('aria-label', 'Back to the default');
    back.addEventListener('click', () => { show(value); onInput(value); });
    resets.push(() => show(value));
    return Object.assign(control_('span', { className: 'side-slider' }, [input, output, back]), { show, setDefault: v => { value = v; } });  // (show: a style's)
  }
  // Two heads, the least and the most, as arrows: the least ◀ reaching left from its value, the most ▶ right, so that
  // they sit back to back when close and each is pulled away by its own side. Dragged by pointer, or with the keys
  // (arrows a step, Page Up and Down ten, Home and End); a head pushed past the other takes it along. .set(lo, hi).
  const RANGE_HEAD = 9;  // px: each arrow's width, the track's inset at either end
  const ARROWS = ['<svg viewBox="0 0 9 14" aria-hidden="true"><polygon points="9,0 9,14 0,7"/></svg>',
                  '<svg viewBox="0 0 9 14" aria-hidden="true"><polygon points="0,0 0,14 9,7"/></svg>'];
  function rangeSlider(min, max, step, [lo, hi], format, onInput) {
    const track = control_('span', { className: 'side-range' });
    const fill = control_('span', { className: 'side-range-fill' });  // the range chosen, between the heads
    const heads = ['Least', 'Most'].map((name, n) => {
      const head = control_('span', { className: 'side-range-head', tabIndex: 0, innerHTML: ARROWS[n] });
      head.setAttribute('role', 'slider');
      head.setAttribute('aria-label', name);
      head.setAttribute('aria-valuemin', String(min));
      head.setAttribute('aria-valuemax', String(max));
      return head;
    });
    const output = control_('output');
    let values = [lo, hi];
    const at = v => (v - min) / (max - min);
    const place = (head, x) => { head.style.left = `calc(${RANGE_HEAD}px + (100% - ${2 * RANGE_HEAD}px) * ${x})`; };
    const set = (l, h) => {
      values = [l, h];
      output.textContent = format(l, h);
      place(heads[0], at(l));
      heads[0].style.marginLeft = `-${RANGE_HEAD}px`;  // its point to the left of its value
      place(heads[1], at(h));
      place(fill, at(l));
      fill.style.width = `calc((100% - ${2 * RANGE_HEAD}px) * ${at(h) - at(l)})`;
      heads.forEach((head, n) => head.setAttribute('aria-valuenow', String(values[n])));
    };
    const snap = v => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
    const move = (n, v) => {
      v = Number(snap(v).toFixed(10));
      let [l, h] = values;
      if (n === 0) { l = v; if (l > h) h = l; } else { h = v; if (h < l) l = h; }
      if (l === values[0] && h === values[1]) return;
      set(l, h);
      onInput(l, h);
    };
    heads.forEach((head, n) => {
      head.addEventListener('pointerdown', event => {
        event.preventDefault();
        head.focus({ preventScroll: true });
        try { head.setPointerCapture(event.pointerId); } catch { /* (a pointer the page cannot capture) */ }
        const box = track.getBoundingClientRect();
        const grab = event.clientX - head.getBoundingClientRect()[n === 0 ? 'right' : 'left'];  // where on the arrow it was taken
        const follow = e => move(n, min + (e.clientX - grab - box.left - RANGE_HEAD) / (box.width - 2 * RANGE_HEAD) * (max - min));
        head.addEventListener('pointermove', follow);
        head.addEventListener('pointerup', () => head.removeEventListener('pointermove', follow), { once: true });
      });
      head.addEventListener('keydown', event => {
        const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[event.key];
        if (by) move(n, values[n] + by * step);
        else if (event.key === 'Home') move(n, min);
        else if (event.key === 'End') move(n, max);
        else return;
        event.preventDefault();
      });
    });
    track.append(fill, ...heads);
    set(lo, hi);
    return Object.assign(control_('span', { className: 'side-slider' }, [track, output]), { set });
  }
  // A menu of our own, as a native <select> looks different in each browser: a button with the choice and a chevron,
  // its list under it (above, where there is no room), chosen by click or keys. Its value is a string, and it fires
  // 'change' as a <select> does. [[value, text], ...], or [value, text, html] for a choice set as HTML (math).
  const CHEVRON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  function dropdown(options, value, name) {
    // Its label as wide as its widest choice, whichever is shown (the user's: a menu's width changed with its choice):
    // every choice in one cell of a grid, all but the one chosen hidden.
    const choices = options.map(([v, plainText, html = null]) => {
      const label = control_('span', { className: 'side-menu-choice' });
      if (html) label.innerHTML = html; else label.textContent = plainText;
      label.dataset.value = String(v);
      return label;
    });
    const text = control_('span', { className: 'side-menu-label' }, choices);
    const button = control_('button', { type: 'button', className: 'side-menu' }, [text]);
    button.insertAdjacentHTML('beforeend', CHEVRON);
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', name);
    let current = String(value), list = null;
    const show = () => choices.forEach(label => label.classList.toggle('shown', label.dataset.value === current));
    Object.defineProperty(button, 'value', { get: () => current, set: v => { current = String(v); show(); } });
    show();
    const away = event => { if (!list?.contains(event.target) && !button.contains(event.target)) close(); };
    // (the page scrolled from under it: closed; its own list scrolled, by wheel, finger or scroll bar, kept: the user's,
    // a long list closed as it was scrolled)
    const scrolled = event => { if (!list?.contains(event.target)) close(); };
    function close() {
      if (!list) return;
      list.remove();
      list = null;
      button.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', away, true);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
    }
    const choose = v => {
      close();
      button.focus();
      if (String(v) === current) return;
      current = String(v);
      show();
      button.dispatchEvent(new Event('change'));
    };
    button.addEventListener('click', () => {
      if (list) { close(); return; }
      const items = options.map(([v, label, html = null]) => {
        const item = control_('div', { className: 'side-menu-item', role: 'option', textContent: label, tabIndex: -1 });
        if (html) { item.innerHTML = html; item.setAttribute('aria-label', label); }
        item.setAttribute('aria-selected', String(String(v) === current));
        item.addEventListener('click', () => choose(v));
        return item;
      });
      list = control_('div', { className: 'side-menu-list', role: 'listbox' }, items);
      list.setAttribute('aria-label', name);
      list.addEventListener('keydown', event => {
        const at = items.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          items[Math.max(0, Math.min(items.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))].focus();
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (at >= 0) choose(options[at][0]);
        } else if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault();
          close();
          button.focus();
        }
      });
      list.style.fontSize = getComputedStyle(button).fontSize;  // the sidebar's type, though the list is the page's
      document.body.append(list);
      const r = button.getBoundingClientRect(), height = list.offsetHeight;
      const below = r.bottom + 3 + height <= innerHeight || r.top - 3 - height < 0;
      Object.assign(list.style, { left: `${Math.min(r.left, innerWidth - list.offsetWidth - 4)}px`, top: `${below ? r.bottom + 3 : r.top - 3 - height}px`, minWidth: `${r.width}px` });
      button.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', away, { capture: true, signal });
      window.addEventListener('scroll', scrolled, { capture: true, signal });
      window.addEventListener('resize', close, { signal });
      (items.find(item => item.getAttribute('aria-selected') === 'true') ?? items[0])?.focus();
    });
    button.addEventListener('keydown', event => {
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !list) { event.preventDefault(); button.click(); }
    });
    return button;
  }
  function checkbox(checked, onChange, initial = checked) {
    const input = control_('input', { type: 'checkbox', checked: initial });
    input.addEventListener('change', () => onChange(input.checked));
    resets.push(() => { input.checked = checked; });
    return control_('label', { className: 'check side-check' }, [input]);
  }
  function option(label, checked, onChange, initial = checked) {  // a labelled checkbox, for the two columns of switches
    const input = control_('input', { type: 'checkbox', checked: initial });
    input.addEventListener('change', () => onChange(input.checked));
    resets.push(() => { input.checked = checked; });
    return Object.assign(control_('label', { className: 'check side-option' }, [input, control_('span', { innerHTML: label })]), { show: on => { input.checked = on; },
      setDefault: on => { checked = on; } });
  }
  function choice(options, value, onChange, initial = value) {  // a segmented switch: [[value, label], ...]
    const group = control_('span', { className: 'viewer-tools' });
    for (const [option, text] of options) {
      const button = control_('button', { type: 'button', innerHTML: text });
      button.classList.toggle('active', option === initial);
      button.addEventListener('click', () => {
        group.querySelectorAll('button').forEach(other => other.classList.toggle('active', other === button));
        onChange(option);
      });
      group.append(button);
    }
    const show = v => group.querySelectorAll('button').forEach((button, n) => button.classList.toggle('active', options[n][0] === v));
    resets.push(() => show(value));
    return Object.assign(group, { show });
  }
  function action(text, onClick, title = '') {
    const button = control_('button', { type: 'button', className: 'side-button', innerHTML: text, title });
    button.addEventListener('click', onClick);
    return button;
  }
  function numbers(count, value = 0) {  // small boxes for [uvw] or (hkl), which take fractions too (1/3: U15)
    const inputs = Array.from({ length: count }, (_, n) => numberBox({ value: n === count - 1 ? 1 : value }));
    resets.push(() => inputs.forEach((input, n) => { input.value = n === count - 1 ? 1 : value; }));
    return inputs;
  }
  let rebuilding = null;  // the rebuild waiting for its frame (settle may do it sooner)
  function rebuild(refit = false) {  // build again on the next frame (sliders fire often)
    showLooks();
    if (rebuilding) return;
    rebuilding = () => {
      rebuilding = null;
      const direction = camera.position.clone().sub(controls.target), upward = camera.up.clone();
      build();
      if (refit) glide(direction, upward);
      else render();
    };
    requestAnimationFrame(() => { if (!disposed) rebuilding?.(); });
  }
  function settle() {  // what the view is on its way to, now: a rebuild waiting for its frame, then the fades' ends
    rebuilding?.();
    for (const [object, { to }] of fades) settleFade(object, to);
    fades.clear();
  }

  // Display, in groups: the cells, the atoms, the moments, (below) the polyhedra, bonds and ligands; then the fog.
  const display = section('Display');
  const group = title => groupBox(display, title);
  const switchGroup = box => box.appendChild(control_('div', { className: 'side-options' }));  // in two columns

  // The boundary: the cells, a range along each edge in fractions of it; or a slab between two planes (A5: the user's,
  // 2 December), a range along its plane's normal in the planes' spacing d and one along each of its plane's two lattice
  // vectors. Each range typed, or stepped by one with − and + at each box's sides: from the least to the most, each
  // within BOUND (−0.1 to 1.1 takes in the atoms just past the faces; 0 to 2 is two cells). A box left empty or
  // unreadable goes back.
  const BOUND = [-10, 10];
  const cells = group('Unit Cells');
  const boundaryControl = choice([['cells', 'Cells'], ['slab', 'Slab']], 'cells', kind => chooseBoundary(kind), settings.slab ? 'slab' : 'cells');
  row(cells, 'Boundary', boundaryControl).classList.add('side-right', 'side-nowrap');
  const stepped = (box, [less, more]) => {  // − and + at its sides, one at a time
    const step = (text, by) => {
      const button = control_('button', { type: 'button', className: 'side-step', textContent: text, title: by < 0 ? less : more });
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', () => {
        const value = readNumber(box.value);
        box.value = showNumber(Number(((Number.isFinite(value) ? value : 0) + by).toFixed(6)));
        box.dispatchEvent(new Event('change'));
      });
      return button;
    };
    return control_('span', { className: 'side-stepper' }, [step('−', -1), box, step('+', 1)]);
  };
  function rangeRow(label, name, read, write, steps = ['One cell less', 'One cell more']) {
    const boxes = [0, 1].map(end => numberBox({ value: read()[end], step: 0.1, className: 'side-number side-bound' }));
    boxes[0].setAttribute('aria-label', `Least ${name}`);
    boxes[1].setAttribute('aria-label', `Most ${name}`);
    const show = () => boxes.forEach((box, end) => {  // (a box that reads as its value kept as typed: 1/2, not 0.5)
      if (!(Math.abs(readNumber(box.value) - read()[end]) < 1e-9)) box.value = showNumber(read()[end]);
    });
    boxes.forEach(box => box.addEventListener('change', () => {
      const values = boxes.map(other => readNumber(other.value));
      if (values.every(Number.isFinite)) {
        const [lo, hi] = values.map(v => Math.min(BOUND[1], Math.max(BOUND[0], v))).sort((x, y) => x - y);
        if (lo !== read()[0] || hi !== read()[1]) write([lo, hi]);
      }
      show();
    }));
    resets.push(show);
    shows.push(show);
    const element = row(cells, label, control_('span', { className: 'side-inputs' }, [stepped(boxes[0], steps), control_('span', { textContent: 'to' }), stepped(boxes[1], steps)]));
    element.classList.add('side-bounds', 'slab-part');  // (a narrower label: the two boxes and their steps on its line)
    return { element, show, label: element.querySelector('.side-label') };
  }
  const cellRows = [[0, 'a'], [1, 'b'], [2, 'c']].map(([axis, name]) => rangeRow(`Along <i>${name}</i>`, `along ${name}`,
    () => settings.bounds[axis], range => { settings.bounds[axis] = range; rebuild(true); }));

  // The slab's own: its plane (hkl), typed, or picked by its normal from the crystal's symmetry directions (View's); a
  // strip of the planes of atoms along its normal, the slab between two handles; then
  // its three ranges. A plane newly chosen starts one period of the crystal thick, its faces in the middle of the
  // widest gap between planes of atoms (none cut through), and about 12 Å across each way.
  const indexName = x => (x < 0 ? `${-x}̄` : `${x}`);
  const planeName = hkl => `(${hkl.map(indexName).join('')})`;
  const planeBoxes = numbers(3);
  const planeRow = row(cells, 'Plane (<i>hkl</i>)', control_('span', { className: 'side-inputs' }, planeBoxes));
  planeRow.classList.add('side-right', 'slab-part');
  planeBoxes.forEach((box, n) => {
    box.setAttribute('aria-label', `The plane’s ${'hkl'[n]}`);
    box.addEventListener('change', () => {
      const hkl = millerIndices(planeBoxes.map(input => readNumber(input.value)));
      if (hkl && settings.slab && hkl.join() !== settings.slab.hkl.join()) startSlab(hkl);
      showSlab();
    });
  });
  // (the planes to pick: those normal to the crystal's symmetry directions, View's own, named as there ([uvw], the
  // slab's normal) and in its order: the user's, "they don't match the high symmetry view directions". Each with its
  // plane (hkl), its normal the way the direction points. Two planes are one where their indices are in proportion.)
  const planeKey = hkl => {
    const common = hkl.reduce((m, n) => { [m, n] = [Math.abs(m), Math.abs(n)]; while (n) [m, n] = [n, m % n]; return m; }, 0);
    const least = hkl.map(x => x / common);
    return (least.find(x => x !== 0) < 0 ? least.map(x => -x || 0) : least.map(x => x || 0)).join();
  };
  const normals = symmetryAxes().flatMap(uvw => {
    const direction = cartesian(uvw).toArray(), hkl = planeNormalTo(data.lattice, direction);
    if (!hkl) return [];
    const along = la_.dot(la_.apply(la_.inverse(data.lattice), hkl), direction) > 0;  // (h a* + k b* + l c* along [uvw])
    return [{ uvw, hkl: along ? hkl : hkl.map(x => -x || 0) }];
  });
  const planePicks = control_('div', { className: 'side-axes slab-part' }, normals.map(({ uvw, hkl }) => {
    const name = `[${uvw.map(indexName).join('')}]`;
    return Object.assign(action(name, () => {
      if (settings.slab && planeKey(hkl) !== planeKey(settings.slab.hkl)) startSlab(hkl);
      showSlab();
    }, `Normal along ${name}: the plane ${planeName(hkl)}`), { hkl });
  }));
  cells.append(planePicks);
  let slabKept = null;  // the slab last shown, for when Slab is chosen again
  const layering = hkl => {  // the plane's frame, the planes of atoms along its normal and the gaps between them, the widest first found
    const made = slabFrame(data.lattice, hkl);
    const found = planeGaps(atomPlanes(sites, made), made.period);
    return { made, found, widest: found.reduce((best, gap) => (gap.width > best.width + 1e-9 ? gap : best), found[0] ?? { middle: 0, width: 0 }) };
  };
  function startSlab(hkl) {
    const { made, widest } = layering(hkl);
    const wide = edge => Math.max(1, Math.min(4, Math.round(12 / la_.norm(edge))));
    let across = [made.edges[0], made.edges[1]].map(edge => [0, wide(edge)]);
    if (sites.length * across[0][1] * across[1][1] * made.period > 4000) across = [[0, 1], [0, 1]];  // (a large cell: one of the plane's)
    const start = Number(widest.middle.toFixed(3));
    settings.slab = { hkl: [...hkl], normal: [start, Number((start + made.period).toFixed(3))], across };
    rebuild(true);
  }
  function chooseBoundary(kind) {
    if (kind === 'slab' && !settings.slab) {
      if (slabKept) settings.slab = slabKept;
      else {  // (the plane the crystal is most layered along, of the cell's faces and those to pick: the widest gap between planes of atoms, in Å; (001) before the others as wide)
        const first = [[0, 0, 1], [0, 1, 0], [1, 0, 0]];
        const candidates = [...first, ...normals.map(normal => normal.hkl).filter(hkl => !first.some(face => planeKey(face) === planeKey(hkl)))];
        const gapOf = hkl => { const { made, widest } = layering(hkl); return widest.width * made.d; };
        startSlab(candidates.reduce((best, hkl) => (gapOf(hkl) > gapOf(best) + 1e-6 ? hkl : best)));
      }
    } else if (kind === 'cells' && settings.slab) {
      slabKept = settings.slab;
      settings.slab = null;
    }
    showSlab();
    rebuild(true);
  }

  // The strip: along the normal, a tick at each plane of atoms (as long as its atoms in a cell of the plane are many,
  // each species its colour), the slab a band between two handles, its thickness in Å over it. A handle dragged goes
  // where the pointer does (the user's: "it could be continuous"), caught by the middle of a gap between planes of atoms
  // only within CATCH of it (with Shift, not at all); the band dragged moves both; the arrow keys move a handle a gap at
  // a time. It shows the whole spacings about the slab, a quarter and more each side.
  const STRIP = { left: 12, right: 288, base: 42, top: 15 };
  const strip = control_('div', { className: 'slab-strip slab-part' });
  strip.innerHTML = `<svg viewBox="0 0 300 56" role="group" aria-label="The planes of atoms along the normal"><rect class="slab-band" y="${STRIP.top}" height="${STRIP.base - STRIP.top}"/>`
    + `<line class="slab-base" x1="${STRIP.left}" x2="${STRIP.right}" y1="${STRIP.base}" y2="${STRIP.base}"/><g class="slab-ticks"></g>`
    + ['Lower face', 'Upper face'].map(name => `<g class="slab-handle" tabindex="0" role="slider" aria-label="${name}"><rect x="-7" y="${STRIP.top - 8}" width="14" height="${STRIP.base - STRIP.top + 10}"/>`
      + `<line y1="${STRIP.base + 1}" y2="${STRIP.top}"/><circle cy="${STRIP.top}" r="4.2"/></g>`).join('')
    + `<text class="slab-thick" y="8" text-anchor="middle"></text><text class="slab-end" x="${STRIP.left}" y="54" text-anchor="middle"></text><text class="slab-end" x="${STRIP.right}" y="54" text-anchor="middle"></text></svg>`;
  cells.append(strip);
  const stripSvg = strip.querySelector('svg'), stripHandles = [...strip.querySelectorAll('.slab-handle')];
  let stripWindow = [0, 1], stripDrag = null, stripGaps = [];
  const stripX = s => STRIP.left + (STRIP.right - STRIP.left) * (s - stripWindow[0]) / (stripWindow[1] - stripWindow[0]);
  function drawStrip() {
    if (!settings.slab) return;
    const { made, found } = layering(settings.slab.hkl), [lo, hi] = settings.slab.normal;
    if (!stripDrag) stripWindow = [Math.floor(lo - 0.25), Math.ceil(hi + 0.25)];
    stripGaps = [];
    for (let m = Math.floor(stripWindow[0] / made.period) - 1; m * made.period <= stripWindow[1]; m++) for (const gap of found) stripGaps.push(gap.middle + m * made.period);
    const planes_ = atomPlanes(sites, made);
    const most = Math.max(1, ...planes_.map(plane => [...plane.counts.values()].reduce((sum, n) => sum + n, 0)));
    const each = Math.min(7, 24 / most), images = Math.ceil((stripWindow[1] - stripWindow[0]) / made.period) + 2;
    const wide = Math.max(0.8, Math.min(3, (STRIP.right - STRIP.left) / (2 * planes_.length * images)));
    let ticks = '';
    for (let m = Math.floor(stripWindow[0] / made.period) - 1; m * made.period <= stripWindow[1]; m++) {
      for (const plane of planes_) {
        const s = plane.s + m * made.period;
        if (s < stripWindow[0] - 1e-9 || s > stripWindow[1] + 1e-9) continue;
        let y = STRIP.base;
        for (const [species, count] of [...plane.counts].sort((p, q) => p[0] - q[0])) {
          const rgb = colourOf(data.species[species]).map(v => Math.round(255 * v));
          ticks += `<rect x="${(stripX(s) - wide / 2).toFixed(2)}" y="${(y - each * count).toFixed(2)}" width="${wide.toFixed(2)}" height="${(each * count).toFixed(2)}" fill="rgb(${rgb})"/>`;
          y -= each * count;
        }
      }
    }
    stripSvg.querySelector('.slab-ticks').innerHTML = ticks;
    const band = stripSvg.querySelector('.slab-band');
    band.setAttribute('x', stripX(lo).toFixed(2));
    band.setAttribute('width', Math.max(0, stripX(hi) - stripX(lo)).toFixed(2));
    stripHandles.forEach((handle, end) => {
      handle.setAttribute('transform', `translate(${stripX(end ? hi : lo).toFixed(2)} 0)`);
      handle.setAttribute('aria-valuenow', showNumber(end ? hi : lo));
    });
    const thick = stripSvg.querySelector('.slab-thick');
    thick.setAttribute('x', ((stripX(lo) + stripX(hi)) / 2).toFixed(2));
    thick.textContent = `${((hi - lo) * made.d).toFixed(2)} Å`;
    stripSvg.querySelectorAll('.slab-end').forEach((text, end) => { text.textContent = stripWindow[end]; });
  }
  const stripAt = event => {
    const box = stripSvg.getBoundingClientRect();
    const s = stripWindow[0] + ((event.clientX - box.left) / box.width * 300 - STRIP.left) / (STRIP.right - STRIP.left) * (stripWindow[1] - stripWindow[0]);
    return Math.min(stripWindow[1], Math.max(stripWindow[0], s));
  };
  const CATCH = 5;  // (of the strip's 300 across: about as many px)
  const stripSnap = (s, free) => {
    const near = free || !stripGaps.length ? s : stripGaps.reduce((best, gap) => (Math.abs(gap - s) < Math.abs(best - s) ? gap : best));
    return Number((Math.abs(stripX(near) - stripX(s)) <= CATCH ? near : s).toFixed(3));
  };
  function moveSlab(lo, hi, refit = false) {  // the slab's two faces put where the strip says
    if (!(hi - lo > 1e-6) || lo < BOUND[0] || hi > BOUND[1]) return;
    if (lo !== settings.slab.normal[0] || hi !== settings.slab.normal[1]) {
      settings.slab.normal = [lo, hi];
      slabRows[0].show();
      rebuild(refit);
    }
    drawStrip();
  }
  stripSvg.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.slab-handle');
    if (!settings.slab || event.button || !(handle || event.target.closest('.slab-band'))) return;
    event.preventDefault();
    handle?.focus();
    try { stripSvg.setPointerCapture(event.pointerId); } catch { /* (a pointer the page cannot capture) */ }
    stripDrag = { end: handle ? stripHandles.indexOf(handle) : -1, from: stripAt(event), normal: [...settings.slab.normal] };
    strip.classList.add('dragging');
  });
  stripSvg.addEventListener('pointermove', event => {
    if (!stripDrag || !settings.slab) return;
    const s = stripAt(event), [lo, hi] = stripDrag.normal;
    if (stripDrag.end === 0) moveSlab(stripSnap(s, event.shiftKey), settings.slab.normal[1]);
    else if (stripDrag.end === 1) moveSlab(settings.slab.normal[0], stripSnap(s, event.shiftKey));
    else {
      const by = stripSnap(lo + s - stripDrag.from, event.shiftKey) - lo;
      if (lo + by >= stripWindow[0] - 1e-9 && hi + by <= stripWindow[1] + 1e-9) moveSlab(Number((lo + by).toFixed(3)), Number((hi + by).toFixed(3)));
    }
  });
  for (const type of ['pointerup', 'pointercancel']) stripSvg.addEventListener(type, () => {
    if (!stripDrag) return;
    stripDrag = null;
    strip.classList.remove('dragging');
    drawStrip();
    if (settings.slab) rebuild(true);  // (the view fitted to the slab as it now is)
  });
  stripHandles.forEach((handle, end) => handle.addEventListener('keydown', event => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!by || !settings.slab) return;
    event.preventDefault();
    event.stopPropagation();  // (the arrow keys turn the view elsewhere)
    const at = settings.slab.normal[end], period = layering(settings.slab.hkl).made.period;
    const all = [-1, 0, 1].flatMap(m => stripGaps.map(gap => gap + m * period)).filter(gap => by * (gap - at) > 1e-4).sort((p, q) => by * (p - q));
    if (!all.length) return;
    const next = Number(all[0].toFixed(3));
    moveSlab(end ? settings.slab.normal[0] : next, end ? next : settings.slab.normal[1], true);
  }));

  const slabRows = [
    rangeRow('Normal', 'along the normal', () => settings.slab?.normal ?? [0, 1], range => { settings.slab.normal = range; rebuild(true); drawStrip(); }, ['One spacing less', 'One spacing more']),
    ...[0, 1].map(n => rangeRow('Along', `along the plane’s ${n ? 'second' : 'first'} vector`, () => settings.slab?.across[n] ?? [0, 1],
      range => { settings.slab.across[n] = range; rebuild(true); })),
  ];
  slabRows[0].element.classList.add('slab-heights');
  // (their lines: a pixel wide or wider; vista's greys or a colour of their own; the box's back edges solid or dashed)
  const cellWidthControl = slider(1, 6, 0.5, DEFAULTS.cellWidth, v => `${v.toFixed(1)} px`, v => { settings.cellWidth = v; rebuild(); }, settings.cellWidth);
  row(cells, 'Line Width', cellWidthControl);
  const cellColourControl = colourPicker({ value: settings.cellColour ?? 'default', autos: [['default', 'Default']], preview: () => '#5a5a5a',
    onChange: v => { settings.cellColour = isColour(v) ? v : null; rebuild(); }, label: 'The cells’ colour' });
  row(cells, 'Colour', cellColourControl).classList.add('side-right');
  const cellBackControl = choice([['solid', 'Solid'], ['dashed', 'Dashed']], DEFAULTS.cellBack, v => { settings.cellBack = v; rebuild(); }, settings.cellBack);
  row(cells, 'Back Edges', cellBackControl).classList.add('side-right', 'side-nowrap');
  resets.push(() => cellColourControl.set('default'));
  shows.push(() => { cellWidthControl.show(settings.cellWidth); cellColourControl.set(settings.cellColour ?? 'default'); cellBackControl.show(settings.cellBack); });
  const cellSwitches = switchGroup(cells);
  const cellEdges = option('Edges', DEFAULTS.cell, on => { settings.cell = on; filter(); }, settings.cell);
  shows.push(() => cellEdges.show(settings.cell));  // (a VESTA file's look sets it)
  cellSwitches.append(cellEdges);
  // (the axes a, b, c in the corner, on or off: the user's, beside Common Origin's sphere)
  const triadBox = option('Axes', DEFAULTS.triad, on => { settings.triad = on; render(); }, settings.triad);
  shows.push(() => triadBox.show(settings.triad));
  cellSwitches.append(triadBox);
  if (data.crystal) cellSwitches.append(option('Crystal Cell', DEFAULTS.crystal, on => { settings.crystal = on; filter(); }, settings.crystal));
  // (a slab's two faces tinted, and its normal's arrow: each on or off, the user's: "checkboxes so we don't have to see
  // some of these visual things if we don't want to")
  const slabFacesBox = option('Faces', DEFAULTS.slabFaces, on => { settings.slabFaces = on; filter(); }, settings.slabFaces);
  const slabNormalBox = option('Arrow', DEFAULTS.slabNormal, on => { settings.slabNormal = on; filter(); }, settings.slabNormal);
  slabNormalBox.title = 'The plane’s normal';
  shows.push(() => { slabFacesBox.show(settings.slabFaces); slabNormalBox.show(settings.slabNormal); });
  for (const box of [slabFacesBox, slabNormalBox]) box.classList.add('slab-part');
  cellSwitches.append(slabFacesBox, slabNormalBox);
  function showSlab() {  // the box as the boundary now is: the cells' rows, or the slab's
    const on = Boolean(settings.slab);
    boundaryControl.show(on ? 'slab' : 'cells');
    cellRows.forEach(({ element }) => { element.hidden = on; });
    for (const element of [planeRow, planePicks, strip, ...slabRows.map(each => each.element), slabFacesBox, slabNormalBox]) element.hidden = !on;
    if (!on) return;
    const made = slabNow();
    planeBoxes.forEach((box, n) => { box.value = settings.slab.hkl[n]; });
    planePicks.querySelectorAll('button').forEach(button => button.classList.toggle('active', planeKey(button.hkl) === planeKey(settings.slab.hkl)));
    slabRows.slice(1).forEach(({ label }, n) => { label.textContent = `Along [${(n ? made.v : made.u).map(indexName).join('')}]`; });
    slabRows.forEach(({ show }) => show());
    drawStrip();
  }
  resets.push(() => { slabKept = null; showSlab(); });
  shows.push(showSlab);
  showSlab();

  // (a finish's slider, Phong's (as VESTA's): its highlight's strength (Specular) or sharpness (Shininess), a kind's own
  // (Atoms, Bonds), the Selection's card showing it where its species or pair has none)
  const finishControl = key => {
    const made = slider(0, 1, 0.01, DEFAULTS[key], v => v.toFixed(2), v => { settings[key] = v; rebuild(); showDisplaySelection(true); }, settings[key]);
    shows.push(() => made.show(settings[key]));
    return made;
  };
  const atomsBox = group('Atoms');
  const scaleControl = slider(0.2, 2.5, 0.05, DEFAULTS.atomScale, v => `${v.toFixed(2)}×`, v => { settings.atomScale = v; rebuild(); }, settings.atomScale);
  row(atomsBox, 'Scale', scaleControl);
  const radiiControl = choice([['fixed', 'Fixed'], ['ionic', 'Ionic'], ['covalent', 'Covalent'], ['atomic', 'Atomic']], DEFAULTS.radii, v => { settings.radii = v; rebuild(); }, settings.radii);
  row(atomsBox, 'Radii', radiiControl).classList.add('side-right', 'side-nowrap');
  row(atomsBox, 'Specular', finishControl('specular')).title = 'Their highlight\u2019s strength';
  row(atomsBox, 'Shininess', finishControl('shininess')).title = 'Their highlight\u2019s sharpness';
  // Ellipsoids, from the file's ADPs, at a probability (its row shown while they are); greyed out, saying why, when the
  // file gives none.
  const probabilityControl = slider(0.1, 0.99, 0.01, DEFAULTS.probability, v => `${Math.round(100 * v)} %`, v => { settings.probability = v; rebuild(); }, settings.probability);
  const probabilityRow = row(atomsBox, 'Probability', probabilityControl);
  // (their style: Plain; Ellipses, their principal ellipses; Octant, and a shaded octant, ORTEP's and vista's own)
  const ellipsoidStyleControl = choice([['plain', 'Plain'], ['ellipses', 'Ellipses'], ['octant', 'Octant']], DEFAULTS.ellipsoidStyle, v => { settings.ellipsoidStyle = v; rebuild(); }, settings.ellipsoidStyle);
  const ellipsoidStyleRow = row(atomsBox, 'Ellipsoid Style', ellipsoidStyleControl);
  ellipsoidStyleRow.classList.add('side-right', 'side-nowrap');
  const showEllipsoidRows = on => { probabilityRow.hidden = ellipsoidStyleRow.hidden = !on; };
  showEllipsoidRows(settings.ellipsoids);
  resets.push(() => showEllipsoidRows(DEFAULTS.ellipsoids));
  const ellipsoidsBox = option('Ellipsoids', DEFAULTS.ellipsoids, on => { settings.ellipsoids = on; showEllipsoidRows(on); rebuild(); }, settings.ellipsoids);
  if (!sites.some(site => site.adp)) {
    Object.assign(ellipsoidsBox.querySelector('input'), { disabled: true, checked: false });
    showEllipsoidRows(false);
    ellipsoidsBox.title = 'The file gives no displacement parameters';
  }
  shows.push(() => { ellipsoidsBox.show(settings.ellipsoids); showEllipsoidRows(settings.ellipsoids); probabilityControl.show(settings.probability); ellipsoidStyleControl.show(settings.ellipsoidStyle); });
  const atomSwitches = switchGroup(atomsBox);
  atomSwitches.append(ellipsoidsBox);
  // (Metal and Clearcoat, the user's experiments: off at first; Specular and Shininess their reflections' strength and
  // sharpness)
  const metalBox = option('Metal', DEFAULTS.metal, on => { settings.metal = on; rebuild(); }, settings.metal);
  const clearcoatBox = option('Clearcoat', DEFAULTS.clearcoat, on => { settings.clearcoat = on; rebuild(); }, settings.clearcoat);
  coatBoxes.push(clearcoatBox);
  shows.push(() => { metalBox.show(settings.metal); clearcoatBox.show(settings.clearcoat); });
  atomSwitches.append(metalBox, clearcoatBox);
  if (!data.site_info) settings.labels = settings.numbers = false;
  if (data.site_info) {
    const box = option('Labels', DEFAULTS.labels, on => { settings.labels = on; numbersInput.disabled = !on; showLabelRows(); rebuild(); }, settings.labels);
    labelsInput = box.querySelector('input');
    const numbers = option('Numbers', DEFAULTS.numbers, on => { settings.numbers = on; rebuild(); }, settings.numbers);
    numbersInput = numbers.querySelector('input');
    numbersInput.disabled = !settings.labels;  // until there are labels
    shows.push(() => { box.show(settings.labels); numbers.show(settings.numbers); });  // (a VESTA file's look sets them)
    atomSwitches.append(box, numbers);
    // (their size and colour, while there are any: Labels, or a species' own)
    const labelSizeControl = slider(0.5, 3, 0.05, DEFAULTS.labelSize, v => `${v.toFixed(2)}×`, v => { settings.labelSize = v; rebuild(); }, settings.labelSize);
    const labelColourControl = colourPicker({ value: settings.labelColour ?? 'default', autos: [['default', 'Default']], preview: () => '#1b1b1b',
      onChange: v => { settings.labelColour = isColour(v) ? v : null; rebuild(); }, label: 'The labels\u2019 colour' });
    const labelRows = [row(atomsBox, 'Label Size', labelSizeControl), row(atomsBox, 'Label Colour', labelColourControl)];
    labelRows[1].classList.add('side-right');
    showLabelRows = () => labelRows.forEach(made => { made.hidden = !data.species.some(labelledOf); });
    showLabelRows();
    resets.push(() => { labelColourControl.set('default'); showLabelRows(); });
    shows.push(() => { labelSizeControl.show(settings.labelSize); labelColourControl.set(settings.labelColour ?? 'default'); showLabelRows(); });
  }

  const momentsBox = group('Moments');
  if (sites.some(site => site.magnetic && site.moment.length() > 1e-6)) {
    // Their length (the user's): Fitted, vista's (the longest a little short of the nearest magnetic neighbours, the
    // others in proportion, each with its head past its atom), times Scale; or Per μB, so many Å to each μB, alike in
    // every structure (VESTA's way: its look sets it).
    let perMoment = settings.arrowPerMoment ?? PER_MOMENT;
    const perControl = slider(0.05, 2.5, 0.01, PER_MOMENT, v => `${v.toFixed(2)} Å`, v => { perMoment = v; settings.arrowPerMoment = v; rebuild(); }, perMoment);
    const scaleControl_ = slider(0.2, 2, 0.05, DEFAULTS.arrowScale, v => `${v.toFixed(2)}×`, v => { settings.arrowScale = v; rebuild(); }, settings.arrowScale);
    let scaleRow = null, perRow = null;
    const showLength = () => { scaleRow.hidden = Boolean(settings.arrowPerMoment); perRow.hidden = !settings.arrowPerMoment; };
    const lengthMode = choice([['fitted', 'Fitted'], ['moment', 'Per \u03bcB']], 'fitted', v => {
      settings.arrowPerMoment = v === 'moment' ? perMoment : null;
      showLength();
      rebuild();
    }, settings.arrowPerMoment ? 'moment' : 'fitted');
    row(momentsBox, 'Length', lengthMode).classList.add('side-right', 'side-nowrap');
    scaleRow = row(momentsBox, 'Scale', scaleControl_);
    perRow = row(momentsBox, 'Per \u03bcB', perControl);
    showLength();
    resets.push(() => { perMoment = PER_MOMENT; scaleRow.hidden = false; perRow.hidden = true; });
    shows.push(() => {
      if (settings.arrowPerMoment) { perMoment = settings.arrowPerMoment; perControl.show(perMoment); }
      lengthMode.show(settings.arrowPerMoment ? 'moment' : 'fitted');
      scaleControl_.show(settings.arrowScale);
      showLength();
    });
    for (const [label, key, range] of [['Head Size', 'headScale', [0.3, 4]], ['Head Length', 'headLength', [0.3, 2]], ['Tail Width', 'shaftScale', [0.3, 5]]]) {
      const control = slider(range[0], range[1], 0.05, DEFAULTS[key], v => `${v.toFixed(2)}×`, v => { settings[key] = v; rebuild(); showDisplaySelection(true); }, settings[key]);
      row(momentsBox, label, control);
      shows.push(() => control.show(settings[key]));
    }
    // (their colour, the user's: one for all, vista's picker, Default its black; a VESTA file's look sets its own)
    const arrowSwatch = colourPicker({ value: settings.arrowColour, autos: [['default', 'Default']], preview: () => DEFAULTS.arrowColour,
      onChange: v => { settings.arrowColour = isColour(v) ? v : DEFAULTS.arrowColour; rebuild(); }, label: 'The arrows\u2019 colour' });
    resets.push(() => arrowSwatch.set(DEFAULTS.arrowColour));
    shows.push(() => arrowSwatch.set(settings.arrowColour));
    row(momentsBox, 'Colour', arrowSwatch).classList.add('side-right');
    const pivotControl = choice([['centre', 'Centre'], ['tail', 'Tail']], DEFAULTS.arrowPivot, v => { settings.arrowPivot = v; rebuild(); }, settings.arrowPivot);
    row(momentsBox, 'Pivot', pivotControl).classList.add('side-right', 'side-nowrap');  // (through the atom, or from it)
    shows.push(() => pivotControl.show(settings.arrowPivot));
    row(momentsBox, 'Specular', finishControl('arrowSpecular')).title = 'Their highlight\u2019s strength';
    row(momentsBox, 'Shininess', finishControl('arrowShininess')).title = 'Their highlight\u2019s sharpness';
  }
  const momentSwitches = switchGroup(momentsBox);
  // Sublattices is always offered; greyed out, saying why, when there is but one class (or none) to colour.
  if (momentClasses.length < 2) settings.sublattices = false;  // (a saved default, where there is nothing to colour)
  const sublatticesBox = option('Show Sublattices', DEFAULTS.sublattices, on => { settings.sublattices = on; rebuild(); showClasses(); filter(); showDisplaySelection(true); }, settings.sublattices);
  if (momentClasses.length < 2) {
    sublatticesBox.querySelector('input').disabled = true;
    sublatticesBox.title = momentClasses.length === 1 ? 'Every moment is the same: one sublattice' : 'No magnetic moments';
  } else if (byAxes) sublatticesBox.title = `${momentClasses.length} different moments: each coloured by the spin axes it lies along`;
  // (and its key, in the view's corner: the colours without it, the user's; greyed out while they are not shown)
  const sublatticeKeyBox = option('Legend', DEFAULTS.sublatticeKey, on => { settings.sublatticeKey = on; showClasses(); }, settings.sublatticeKey);
  sublatticeKeyBox.title = 'The sublattices\u2019 colours, in the view\u2019s corner';
  momentSwitches.append(sublatticesBox, sublatticeKeyBox);
  shows.push(() => { sublatticesBox.show(settings.sublattices); sublatticeKeyBox.show(settings.sublatticeKey); showClasses(); });  // (a look sets them)
  if (sites.some(site => site.magnetic && site.moment.length() > 1e-6)) {  // (the arrows as metal, coated: as the atoms, the user's experiments)
    const arrowMetalBox = option('Metal', DEFAULTS.arrowMetal, on => { settings.arrowMetal = on; rebuild(); }, settings.arrowMetal);
    const arrowClearcoatBox = option('Clearcoat', DEFAULTS.arrowClearcoat, on => { settings.arrowClearcoat = on; rebuild(); }, settings.arrowClearcoat);
    coatBoxes.push(arrowClearcoatBox);
    shows.push(() => { arrowMetalBox.show(settings.arrowMetal); arrowClearcoatBox.show(settings.arrowClearcoat); });
    momentSwitches.append(arrowMetalBox, arrowClearcoatBox);
  }
  // Common Origin (find-gamma's): on where the window is wide enough for the structure and the corner both (1200 px),
  // following it until set here.
  if (momentClasses.length) {
    const wide = window.matchMedia('(min-width: 1200px)');
    if (originAuto) settings.origin = wide.matches;
    const originBox = option('Common Origin', false, on => { originAuto = false; settings.origin = on; render(); }, settings.origin);
    const follow = () => {
      if (!originAuto) return;
      settings.origin = wide.matches;
      originBox.show(wide.matches);
      if (controls) render();
    };
    wide.addEventListener('change', follow, { signal: disposal.signal });
    resets.push(() => { originAuto = true; follow(); });  // (after the box's own reset)
    momentSwitches.append(originBox);
  }
  if (data.spin?.geometry === 'coplanar') {
    const box = option('Plane', DEFAULTS.disks, on => { settings.disks = on; filter(); }, settings.disks);
    disksInput = box.querySelector('input');
    momentSwitches.append(box);
  }
  if (!data.magneticFile) momentsBox.remove();  // a plain CIF: no moments, no box for them
  // The classes' key, in the view's top left corner: each colour with its moment and how many
  // sites of the cell have it.
  const classKey = Object.assign(document.createElement('div'), { className: 'viewer-classes', hidden: true });
  stage.appendChild(classKey);
  // The axes' key, past six classes: each axis's pair, + above the block's diagonal and − below (the first marked so),
  // each sign drawn in the swatch at its triangle's incentre, the middle of the largest circle the triangle holds:
  // (r, r) and (10 − r, 10 − r), r = 10 − 5√2.
  const rgb = colour => `rgb(${colour.join(', ')})`;
  const INCENTRE = 10 - 5 * Math.SQRT2, ARM = 1.5;
  const stroke = (x1, y1, x2, y2) => `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round"/>`;
  const [p, m] = [INCENTRE, 10 - INCENTRE];
  const SIGNS = stroke(p - ARM, p, p + ARM, p) + stroke(p, p - ARM, p, p + ARM) + stroke(m - ARM, m, m + ARM, m);
  const axesKey = () => ['x', 'y', 'z'].map((axis, i) => `<span class="axes-pair"><svg viewBox="0 0 10 10" aria-hidden="true" data-paint><rect width="10" height="10" fill="${rgb(PAIRS[i][1])}"/>`
    + `<polygon points="0,10 0,0 10,0" fill="${rgb(PAIRS[i][0])}"/>${i === 0 ? SIGNS : ''}</svg>`
    + `${math(options.katex, `\\hat{\\boldsymbol{${axis}}}`)}</span>`).join('');
  function showClasses() {
    if (origin) { origin.recolour(); if (controls) render(); }  // (the common-origin view's arrows as the structure's)
    classKey.hidden = !settings.sublattices || !settings.sublatticeKey || Boolean(permKey);  // (out of the way of a part of Γ_perm's key)
    sublatticeKeyBox.querySelector('input').disabled = !settings.sublattices;
    if (byAxes) { classKey.innerHTML = `<div class="axes-key">${axesKey()}</div>`; return; }
    // (each swatch its sublattice's colour, and a picker for it: A38, the user's; made once, then only shown)
    if (!classSwatches.length) {
      classKey.replaceChildren(...momentClasses.map(({ moment, count }, n) => {
        const swatch = colourPicker({ value: classColour(n), label: 'This sublattice\u2019s colour',
          onChange: v => { settings.classColours[n] = v; keepOwnColours(); rebuild(); showDisplaySelection(true); } });
        swatch.classList.add('class-swatch');
        classSwatches.push(swatch);
        const line = document.createElement('div');
        line.append(swatch);
        line.insertAdjacentHTML('beforeend', `(${[moment.x, moment.y, moment.z].map(v => number(v, 2)).join(', ')}) μ<sub>B</sub> <span class="muted">× ${count}</span>`);
        return line;
      }));
    }
    classSwatches.forEach((swatch, n) => swatch.set(classColour(n)));
  }
  const classSwatches = [];
  refreshClasses = showClasses;
  showClasses();


  let bondsBox = null;
  let addBondClass = null;  // (bondSets' addSet, for Add Bonds on a bond's card)
  // Add Bonds on a bond's card: its whole symmetry class drawn, as a set of the sidebar's Bonds (its species, its length,
  // and, with the Interactions model, its orbit alone).
  function addBondsLike(bond, name = interactions?.nameFor(bond) ?? '') {  // bond: { i, j, shift } (sites, cells)
    if (!addBondClass) return;
    const d = cartesian([0, 1, 2].map(k => rawFractions[bond.j][k] + bond.shift[k] - rawFractions[bond.i][k])).length();
    const model = options.interactions;
    const orbit = model ? new Set(model.analyse(bond).orbit.map(b => model.canonical(b.i, b.j, b.shift))) : null;
    addBondClass({ a: sites[bond.i].species, b: sites[bond.j].species, min: d - 0.005, max: d + 0.005, orbit, name });
  }
  // Remove Bonds, where a bond is drawn already (the user's: "If there is already a bond between two atoms the add bonds
  // -> remove bonds. In all places"): the Bonds group's sets that draw its class taken away; or, where the view's own
  // rules draw it (an ion's bonds to its ligands, a molecule's), its class's bonds hidden (Undo and Show All bring them
  // back). A bond's class: its orbit (bondClassOf), else the same pair of species at the same length.
  const setRemovers = new Map();  // a set of the Bonds group -> its taking away
  const classOf = bond => options.interactions?.canonical(bond.i, bond.j, bond.shift) ?? null;
  const lengthOf = bond => cartesian([0, 1, 2].map(k => rawFractions[bond.j][k] + bond.shift[k] - rawFractions[bond.i][k])).length();
  // (the whole orbit, bondClassOf's: the model's own key, classOf, named the bond and its translates alone)
  const sameClass = (bond, other) => bondClassOf(bond) === bondClassOf(other);
  function setsDrawing(bond) {
    const d = lengthOf(bond), [a, b] = [sites[bond.i].species, sites[bond.j].species], own_ = classOf(bond);
    return settings.bondSets.filter(set => set.on && ((set.a === a && set.b === b) || (set.a === b && set.b === a))
      && d >= set.min - 1e-6 && d <= set.max + 1e-6 && (!set.orbit || set.orbit.has(own_)));
  }
  // What draws a bond, for its card's Outside (A33): the sets that do (each its own Outside), else the ions' bonds to
  // their ligands (one Outside for them all), else nothing to set (a molecule's, a covalent bond's): { on(), set(on) }.
  function outsideOf(bond) {
    const sets = setsDrawing(bond);
    if (sets.length) {
      return { on: () => sets.every(set => set.outside), set: on => { sets.forEach(set => { set.outside = on; setOutsideOptions.get(set)?.show(on); }); rebuild(); } };
    }
    const [a, b] = [sites[bond.i].species, sites[bond.j].species];
    const ionLigand = (x, y) => (bonds[x] ?? []).some(mesh => mesh.userData.ligand === y && !mesh.userData.added && !mesh.userData.kind);
    if (!ionLigand(a, b) && !ionLigand(b, a)) return null;
    return { on: () => settings.ligandBondsOutside, set: on => { settings.ligandBondsOutside = on; ligandOutsideOption?.show(on); rebuild(); } };
  }
  const drawnOfClass = bond => bonds.flat().filter(mesh => shownNow(mesh) && mesh.userData.who)
    .flatMap(mesh => mesh.userData.who.filter(pair => Array.isArray(pair) && sameClass(bondBetween(...pair), bond)));
  const bondDrawn = bond => setsDrawing(bond).length > 0 || drawnOfClass(bond).length > 0;
  function removeBondsLike(bond) {
    const sets = setsDrawing(bond);
    if (sets.length) {
      sets.forEach(set => setRemovers.get(set)?.());
      rebuild();
      return;
    }
    hideAtoms(drawnOfClass(bond).map(pair => bondHideKey(...pair)));
  }
  // (a pair's button: Add Bonds, or Remove Bonds where its class is drawn)
  const bondsAction = bond => (bondDrawn(bond) ? action('\u2212 Remove Bonds', () => removeBondsLike(bond), 'Stop drawing every bond of this one\u2019s class')
    : action('+ Add Bonds', () => addBondsLike(bond), 'Draw every bond of this one\u2019s class'));
  let thicknessControl = null;
  const thickness = () => (thicknessControl = slider(0.02, 0.24, 0.01, DEFAULTS.bondThickness, v => `${v.toFixed(2)} Å`, v => { settings.bondThickness = v; rebuild(); showDisplaySelection(true); }, settings.bondThickness));
  // Further bonds, each between two species with a range of distances (two heads), its shells as chips: a chip sets the
  // range from just below that shell to just above it. Drawn as soon as they change, with the Bonds switch on.
  // The Bonds group's list: first, when there is a coordination rule, the ions' bonds to their ligands (the Bonds switch
  // under the view, here too), then the sets added; each with its own Outside.
  // (a set's colour as its swatch shows it: its own, or its way's, the gray, its second species', or both halves)
  const tintOf = species => new THREE.Color().setRGB(...colourOf(data.species[species]), THREE.SRGBColorSpace);
  const hexOf = species => `#${tintOf(species).getHexString()}`, lightHex = species => `#${tintOf(species).lerp(new THREE.Color(0xffffff), 0.25).getHexString()}`;
  function bondPreview(value, set) {
    if (isColour(value)) return value;
    const way = value ?? settings.bondColour;
    return way === 'half' ? `linear-gradient(90deg, ${hexOf(set.a)} 50%, ${hexOf(set.b)} 50%)` : way === 'species' ? lightHex(set.b) : '#c6c6c6';
  }
  function bondSets(box, ligandBonds) {
    // A9's, those the structure has: Covalent (drawn unasked), Hydrogen and Contacts (dashed): bonds all, the group says.
    const kinds = [['covalent', 'Covalent', hasCovalent], ['hbonds', 'Hydrogen', bonded.hbonds.length > 0], ['contacts', 'Contacts', bonded.contacts.length > 0]]
      .filter(([, , has]) => has);
    if (kinds.length) {
      const switches_ = kinds.map(([key, label]) => {
        const made = option(label, DEFAULTS[key], on => { settings[key] = on; filter(); }, settings[key]);
        shows.push(() => made.show(settings[key]));
        return made;
      });
      box.append(control_('div', { className: 'bond-set' }, [control_('div', { className: 'bond-kinds' }, switches_)]));
    }
    if (ligandBonds) {  // its two switches on one line, Outside at the right, over the added sets' Outside
      ligandBondsInput = control_('input', { type: 'checkbox', checked: bondsShown });
      ligandBondsInput.addEventListener('change', () => { bondsShown = ligandBondsInput.checked; filter(); });
      const block = control_('div', { className: 'bond-set' });
      block.append(control_('div', { className: 'bond-switches' }, [
        control_('label', { className: 'check side-option' }, [ligandBondsInput, control_('span', { textContent: 'Ion–Ligand' })]),
        ligandOutsideOption = option('Outside', DEFAULTS.ligandBondsOutside, on => { settings.ligandBondsOutside = on; rebuild(); }, settings.ligandBondsOutside),
      ]));
      box.append(block);
    }
    const list = control_('div', { className: 'bond-sets' });
    const names = data.species;
    const start = Math.max(0, names.findIndex((_, s) => hasMoments[s]));  // a magnetic species first
    // A set of bonds: from the sidebar (its species and range to choose), or from a bond's card (preset: its species, a
    // range about its length, and its symmetry class, the orbit's keys, so that only those bonds are drawn).
    function addSet(preset = null) {
      const set = { a: preset?.a ?? start, b: preset?.b ?? start, min: 0.5, max: 0.5, on: preset?.on ?? true, outside: preset?.outside ?? false, orbit: preset?.orbit ?? null,
        colour: preset?.colour ?? null, polyhedra: preset?.polyhedra ?? false };
      settings.bondSets.push(set);
      const species_ = names.map((name, s) => [s, name]);
      const on = control_('input', { type: 'checkbox', checked: set.on });
      // Their colour (vista's picker): the Bonds group's Colour until one is chosen, an automatic one (Gray, Species,
      // Half) or a colour of their own.
      const swatch = colourPicker({ value: set.colour ?? settings.bondColour, autos: [['gray', 'Gray'], ['species', 'Species'], ['half', 'Half']],
        preview: v => bondPreview(v, set), onChange: v => { set.colour = v; rebuild(); }, label: 'These bonds\u2019 colour' });
      Object.defineProperty(set, 'swatch', { value: swatch, enumerable: false });  // (not a setting: structuredClone passes it by)
      const first = dropdown(species_, set.a, 'First species'), second = dropdown(species_, set.b, 'Second species');
      on.setAttribute('aria-label', 'Show these bonds');
      const count = control_('span', { className: 'bond-count' });
      const chips = control_('div', { className: 'bond-shells' });
      let shells = [];
      const changed = () => {  // the count and the chips for the range, and the bonds drawn again
        const inside = shell => shell.distance >= set.min && shell.distance <= set.max;
        count.textContent = `${+shells.filter(inside).reduce((sum, shell) => sum + shell.count, 0).toFixed(1)} per ${names[set.a]}`;
        chips.querySelectorAll('button').forEach((chip, n) => chip.classList.toggle('active', inside(shells[n])));
        rebuild();
      };
      // The slider's end: 6 Å, or past a class further out (a far shell of the Interactions page's), so that the range
      // is always on it; the chips, the pair's shells to there (six at least, and the class's among them).
      const top = Math.max(6, Math.ceil(2 * ((preset?.max ?? 0) + 0.5)) / 2);
      const shellsOf = () => {
        const all = pairShells(set.a, set.b, top, Infinity);
        const past = preset ? all.findIndex(shell => shell.distance > preset.max + 0.01) : 0;
        return all.slice(0, Math.max(6, past < 0 ? all.length : past));
      };
      const range = rangeSlider(0.5, top, 0.01, [set.min, set.max], (l, h) => `${l.toFixed(2)}–${h.toFixed(2)} Å`, (l, h) => { set.min = l; set.max = h; changed(); });
      const around = n => {  // from just below the shell to just above it, short of the next shells
        const d = shells[n].distance;
        const below = n > 0 ? (d - shells[n - 1].distance) / 2 : 0.05, above = n < shells.length - 1 ? (shells[n + 1].distance - d) / 2 : 0.05;
        return [d - Math.min(0.05, below), d + Math.min(0.05, above)].map(v => Math.round(v * 100) / 100);
      };
      const name = control_('span', { className: 'bond-class' });  // a class's name (𝗝₂), while the set is that class
      const species = (keep = false) => {  // the species chosen: their shells, and the range about the nearest
        set.a = Number(first.value);
        set.b = Number(second.value);
        shells = shellsOf();
        chips.replaceChildren(...shells.map((shell, n) => {
          const chip = action(`${shell.distance.toFixed(2)} Å × ${+shell.count.toFixed(1)}`, () => { set.orbit = null; name.replaceChildren(); [set.min, set.max] = around(n); range.set(set.min, set.max); changed(); });
          chip.classList.add('bond-shell');
          return chip;
        }));
        if (!keep && shells.length) [set.min, set.max] = around(0);
        range.set(set.min, set.max);
        changed();
      };
      const chosen = () => { set.orbit = null; name.replaceChildren(); species(); };  // (another pair: no longer the class)
      first.addEventListener('change', chosen);
      second.addEventListener('change', chosen);
      on.addEventListener('change', () => { set.on = on.checked; changed(); });
      const block = control_('div', { className: 'bond-set' });
      const remove = action('×', () => { settings.bondSets.splice(settings.bondSets.indexOf(set), 1); block.remove(); rebuild(); }, 'Remove these bonds');
      remove.setAttribute('aria-label', 'Remove these bonds');
      block.append(control_('div', { className: 'bond-pair' }, [control_('label', { className: 'check side-check' }, [on]), swatch, name, first, control_('span', { textContent: '–' }), second, remove]),
                   control_('div', { className: 'side-row' }, [range, count]),  // (the count by the range: the pair's line within the box, the user's)
                   control_('div', { className: 'bond-shell-row' }, [chips, control_('div', { className: 'bond-set-options' }, [  // (as the set has them)
                     setOutsideOptions.set(set, option('Outside', false, beyond => { set.outside = beyond; changed(); }, set.outside)).get(set),
                     option('Polyhedra', false, made => { set.polyhedra = made; changed(); }, set.polyhedra)])]));
      list.append(block);
      if (preset) {
        if (preset.name) name.innerHTML = math(options.katex, preset.name);
        [set.min, set.max] = [preset.min, preset.max];
        species(true);
      } else species();
      const takeAway = () => { if (settings.bondSets.includes(set)) settings.bondSets.splice(settings.bondSets.indexOf(set), 1); block.remove(); setRemovers.delete(set); };
      setRemovers.set(set, takeAway);
      return takeAway;  // (taken away)
    }
    addBondClass = addSet;
    const more = action('+ Add Bonds', () => addSet());
    more.classList.add('bond-add');
    box.append(list, control_('div', { className: 'side-row side-right' }, [more]));  // (at the lower right, the user's)
    resets.push(() => { settings.bondSets.length = 0; list.replaceChildren(); });
  }
  let polyhedraBox = null;
  if (ligandElements.length && centreChoices.length) {
    // The polyhedra, with the coordination rule that makes them: their centres, their ligands' elements, within this
    // many times the nearest one's distance and no further than Cutoff; then how they are drawn.
    const coordination = display;
    polyhedraBox = groupBox(coordination, 'Polyhedra');
    const ligandsBox = polyhedraBox;
    const boxes = control_('span', { className: 'side-checks' });
    for (const element of ligandElements) {
      const input = control_('input', { type: 'checkbox', checked: settings.ligands.has(element) });
      input.addEventListener('change', () => {
        if (input.checked) settings.ligands.add(element); else settings.ligands.delete(element);
        rebuild();
      });
      resets.push(() => { input.checked = DEFAULTS.ligands.has(element); });
      boxes.append(control_('label', { className: 'check' }, [input, control_('span', { textContent: element })]));
    }
    const ligandsRow = row(ligandsBox, 'Ligands', boxes);
    row(ligandsBox, 'Valence', slider(0.01, 0.15, 0.005, DEFAULTS.share, v => `${(100 * v).toFixed(1)} %`, v => { settings.share = v; rebuild(); }, settings.share))
      .title = 'Ligands whose bond carries at least this share of the centre\u2019s valence';
    row(ligandsBox, 'Within', slider(1, 1.6, 0.01, DEFAULTS.neighbours, v => `${v.toFixed(2)}×`, v => { settings.neighbours = v; rebuild(); }, settings.neighbours))
      .title = 'Where no bond valence decides: ligands within this many times the nearest one\u2019s distance';
    row(ligandsBox, 'Cutoff', slider(2, 5, 0.05, DEFAULTS.reach, v => `${v.toFixed(2)} Å`, v => { settings.reach = v; rebuild(); }, settings.reach))
      .title = 'No ligand further than this';
    const opacityControl = slider(0, 1, 0.05, DEFAULTS.opacity, v => v.toFixed(2), v => {
      settings.opacity = v;
      showPolyhedronOpacity();
      showEdgeOpacity();
      showDisplaySelection(true);
    }, settings.opacity);
    row(polyhedraBox, 'Opacity', opacityControl);
    const glossControl = slider(0, 1, 0.01, DEFAULTS.polyhedraShininess, v => v.toFixed(2), v => { settings.polyhedraShininess = v; rebuild(); showDisplaySelection(true); }, settings.polyhedraShininess);
    row(polyhedraBox, 'Shininess', glossControl).title = 'Their gloss';
    // (their edges: a pixel wide or wider, their faces' colour (darker) or one of their own)
    const edgeWidthControl = slider(1, 6, 0.5, DEFAULTS.edgeWidth, v => `${v.toFixed(1)} px`, v => { settings.edgeWidth = v; rebuild(); showDisplaySelection(true); }, settings.edgeWidth);
    row(polyhedraBox, 'Edge Width', edgeWidthControl);
    const edgeColourControl = colourPicker({ value: settings.edgeColour ?? 'faces', autos: [['faces', 'Faces']], preview: () => '#8c8c8c',
      onChange: v => { settings.edgeColour = isColour(v) ? v : null; rebuild(); showDisplaySelection(true); }, label: 'The edges\u2019 colour' });
    row(polyhedraBox, 'Edge Colour', edgeColourControl).classList.add('side-right');
    // (their opacity, the user's, apart from the faces': Auto, the faces' as vista always had it, until it is set; its ↺
    // Auto again)
    const edgeOpacityInput = control_('input', { type: 'range', min: 0, max: 1, step: 0.05 });
    edgeOpacityInput.setAttribute('aria-label', 'The edges’ opacity');
    const edgeOpacityText = control_('output');
    showEdgeOpacity = () => {
      edgeOpacityInput.value = settings.edgeOpacity ?? edgeOpacity(settings.opacity);
      edgeOpacityText.textContent = settings.edgeOpacity === null ? 'Auto' : settings.edgeOpacity.toFixed(2);
    };
    const edgeOpacityChanged = value => { settings.edgeOpacity = value; showEdgeOpacity(); showPolyhedronOpacity(); showDisplaySelection(true); };
    edgeOpacityInput.addEventListener('input', () => edgeOpacityChanged(Number(edgeOpacityInput.value)));
    const edgeOpacityBack = control_('button', { type: 'button', className: 'side-slider-reset', innerHTML: RESET_ICON, title: 'Back to the default' });
    edgeOpacityBack.setAttribute('aria-label', 'Back to the default');
    edgeOpacityBack.addEventListener('click', () => edgeOpacityChanged(null));
    row(polyhedraBox, 'Edge Opacity', control_('span', { className: 'side-slider' }, [edgeOpacityInput, edgeOpacityText, edgeOpacityBack]));
    showEdgeOpacity();
    resets.push(() => showEdgeOpacity());
    resets.push(() => edgeColourControl.set('faces'));
    shows.push(() => { opacityControl.show(settings.opacity); glossControl.show(settings.polyhedraShininess); edgeWidthControl.show(settings.edgeWidth); edgeColourControl.set(settings.edgeColour ?? 'faces'); showEdgeOpacity(); });
    if (centreChoices.length > 1) {  // the species at the polyhedra's centres, when there is a choice
      const centreBoxes = control_('span', { className: 'side-checks' });
      for (const species of centreChoices) {
        const input = control_('input', { type: 'checkbox', checked: settings.centres.has(species) });
        input.addEventListener('change', () => {
          if (input.checked) settings.centres.add(species); else settings.centres.delete(species);
          rebuild();
        });
        resets.push(() => { input.checked = DEFAULTS.centres.has(species); });
        shows.push(() => { input.checked = settings.centres.has(species); });
        centreBoxes.append(control_('label', { className: 'check' }, [input, control_('span', { innerHTML: speciesLabels[species] })]));
      }
      ligandsRow.before(row(polyhedraBox, 'Centres', centreBoxes));  // (first: the rule starts from them)
    }
    const ligandAtomsOption = option('Ligand Atoms', DEFAULTS.ligandAtoms, on => { settings.ligandAtoms = on; filter(); }, settings.ligandAtoms);
    const edgesOption = option('Edges', DEFAULTS.edges, on => { settings.edges = on; filter(); }, settings.edges);
    // (Glass, the user's experiment: off at first; Opacity its tint, Shininess its smoothness)
    const glassOption = option('Glass', DEFAULTS.glass, on => { settings.glass = on; rebuild(); }, settings.glass);
    shows.push(() => { ligandAtomsOption.show(settings.ligandAtoms); edgesOption.show(settings.edges); glassOption.show(settings.glass); });
    polyhedraBox.append(control_('div', { className: 'side-options' }, [edgesOption, ligandAtomsOption, glassOption]));  // (side by side, as the Atoms' switches)
    bondsBox = groupBox(coordination, 'Bonds');
    row(bondsBox, 'Thickness', thickness());
  }
  const ligandBonds = Boolean(bondsBox);  // the coordination rule's bonds head the list
  if (!bondsBox) {  // no coordination rule (no ligands, or no magnetic ions): the further bonds alone
    bondsBox = groupBox(display, 'Bonds');
    row(bondsBox, 'Thickness', thickness());
  }
  const bondColourControl = choice([['gray', 'Gray'], ['species', 'Species'], ['half', 'Half']], DEFAULTS.bondColour, v => {
    settings.bondColour = v;
    for (const set of settings.bondSets) set.swatch?.set(set.colour ?? v);  // (the sets that follow it, shown so)
    rebuild();
    showDisplaySelection(true);
  }, settings.bondColour);
  row(bondsBox, 'Colour', bondColourControl)
    .classList.add('side-right', 'side-nowrap');  // one line
  // Their style (VESTA's: its cylinders and its dotted and dashed lines) and finish; a pair's own on the Selection's card.
  const bondStyleControl = choice(BOND_STYLES, DEFAULTS.bondStyle, v => { settings.bondStyle = v; rebuild(); showDisplaySelection(true); }, settings.bondStyle);
  row(bondsBox, 'Style', bondStyleControl).classList.add('side-right', 'side-nowrap');
  shows.push(() => bondStyleControl.show(settings.bondStyle));
  row(bondsBox, 'Specular', finishControl('bondSpecular')).title = 'Their highlight\u2019s strength';
  row(bondsBox, 'Shininess', finishControl('bondShininess')).title = 'Their highlight\u2019s sharpness';
  {  // (the bonds as metal, coated: as the atoms, the user's experiments)
    const bondMetalBox = option('Metal', DEFAULTS.bondMetal, on => { settings.bondMetal = on; rebuild(); }, settings.bondMetal);
    const bondClearcoatBox = option('Clearcoat', DEFAULTS.bondClearcoat, on => { settings.bondClearcoat = on; rebuild(); }, settings.bondClearcoat);
    coatBoxes.push(bondClearcoatBox);
    shows.push(() => { bondMetalBox.show(settings.bondMetal); bondClearcoatBox.show(settings.bondClearcoat); });
    bondsBox.append(control_('div', { className: 'side-options' }, [bondMetalBox, bondClearcoatBox]));
  }
  bondSets(bondsBox, ligandBonds);

  // The crystal's symmetry elements, drawn with International Tables' symbols (drawElements): a section of the
  // Symmetry page, after its operations (placed there below); on the Display section where there is no such page.
  let elementsSection = null;
  if (data.symmetries?.crystal) {
    let box;
    if (symmetryPage) {
      // (folded at first, last on the page: the user's; named for its symbols, International Tables')
      elementsSection = control_('details', { className: 'side-section', open: false }, [control_('summary', { textContent: 'Symmetry Elements (ITA Symbols)' })]);
      box = elementsSection.appendChild(control_('div', { className: 'side-group-plain' }));
    } else box = groupBox(display, 'Symmetry Elements');
    const switches_ = box.appendChild(control_('div', { className: 'side-options' }));
    for (const [key, name] of [['axes', 'Axes'], ['planes', 'Planes'], ['centres', 'Centres'], ['lattice', 'Lattice']]) {
      switches_.append(option(name, false, on => { settings.elements[key] = on; rebuild(); }));
    }
    // The axes' directions, as [uvw] in the file's cell (the Crystal Symmetry Directions'): all, or one.
    const directions = symmetryAxes();
    if (directions.length > 1) {
      const name = indices => `[${indices.map(x => (x < 0 ? `${-x}\u0304` : `${x}`)).join('')}]`;
      const along = dropdown([['all', 'All'], ...directions.map(indices => [indices.join(), name(indices)])], 'all', 'Axes along');
      along.addEventListener('change', () => { settings.elements.along = along.value; rebuild(); });
      resets.push(() => { along.value = 'all'; });
      row(box, 'Axes Along', along).classList.add('side-right');
    }
  }
  // Lighting (A31, the user's: "options for lighting… somewhere in display"; a sphere for its direction, "much cooler"):
  //   - Light, a preset: Studio (vista's), Front (head-on, VESTA's), Side; Flat, all of it from all round (Ambient 1).
  //   - Direction: a small sphere lit as the atoms are, the light's spot on it dragged where the light should come from
  //     (on the side toward the viewer, or round its rim; the spot hollow while the light is behind).
  //   - Turns With: the View (as it always had: over the viewer's shoulder however the crystal turns) or the Crystal (a
  //     lamp in the room: turning the crystal shows its shape).
  //   - Brightness, the whole light; Ambient (the user's: "do we have tunable shininess"), its share from all round, the
  //     rest from the one light, so that a face turned from it is darker, the polyhedra's reflections with it; and the
  //     colour of each (the user's), the one light's and the light from all round's.
  //   - Occlusion, ambient occlusion: creases and contacts darkened; Shadows, from the one light, as soft as its Light
  //     Size (its angular size: a lamp's) makes them.
  //   - Depth Fog and Outlines (a dark line round the atoms and bonds, so wide; none at 0), moved here.
  // (Each kind's finish in its own group: Atoms, Moments, Bonds, Polyhedra.)
  const lightingBox = group('Lighting');
  const relight = () => {  // the light changed: the polyhedra's reflections with it, the view drawn again
    polyhedra.flat().forEach(object => { if (object.material.envMap) object.material.envMapIntensity = glow(); });
    content.traverse(object => { if (object.material?.userData.reflect) object.material.envMapIntensity = glow() * object.material.userData.reflect; });  // (Metal's)
    if (settings.occlusion > 0 && !occlusion) loadOcclusion();
    render();
    showLooks();
  };
  const lightPreset = () => (settings.ambient === 1 ? 'flat' : settings.lightFrame !== 'view' ? ''
    : Object.keys(LIGHTS).find(key => LIGHTS[key].every((x, n) => Math.abs(x - settings.lightDirection[n]) < 1e-6)) ?? '');
  const lightMenu = dropdown([['', '—'], ['studio', 'Studio'], ['front', 'Front'], ['side', 'Side'], ['flat', 'Flat']], lightPreset(), 'Light');
  lightMenu.addEventListener('change', () => {
    const key = lightMenu.value;
    if (key === 'flat') settings.ambient = 1;
    else if (LIGHTS[key]) {
      Object.assign(settings, { lightDirection: [...LIGHTS[key]], lightFrame: 'view' });
      if (settings.ambient === 1) settings.ambient = DEFAULTS.ambient === 1 ? AMBIENT : DEFAULTS.ambient;
    }
    shows.forEach(show => show());
    relight();
  });
  row(lightingBox, 'Light', lightMenu).classList.add('side-right');
  // (the sphere: its spot dragged, or moved with the arrow keys; its ↺ the light vista's, over the shoulder)
  const BALL = 96;  // px across
  const lightBall = control_('canvas', { className: 'light-ball', tabIndex: 0, title: 'Where the light comes from' });
  lightBall.setAttribute('role', 'img');
  lightBall.setAttribute('aria-label', 'Where the light comes from: drag its spot');
  const aimLight = inView => {  // the light, from where the sphere shows it (the view's frame), kept in its own frame
    const [x, y, z] = normalised(inView);
    if (settings.lightFrame === 'crystal') {
      const [right, upward, toward] = viewBasis();
      settings.lightDirection = right.multiplyScalar(x).addScaledVector(upward, y).addScaledVector(toward, z).normalize().toArray();
    } else settings.lightDirection = [x, y, z];
    relight();
  };
  const aimAt = event => {
    const box = lightBall.getBoundingClientRect(), radius = box.width / 2 - 3;
    let x = (event.clientX - box.left - box.width / 2) / radius, y = -(event.clientY - box.top - box.height / 2) / radius;
    const r = Math.hypot(x, y);
    if (r > 1) { x /= r; y /= r; }
    aimLight([x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))]);
  };
  lightBall.addEventListener('pointerdown', event => { lightBall.setPointerCapture(event.pointerId); aimAt(event); event.preventDefault(); });
  lightBall.addEventListener('pointermove', event => { if (lightBall.hasPointerCapture(event.pointerId)) aimAt(event); });
  lightBall.addEventListener('keydown', event => {
    const turns = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[event.key];
    if (!turns) return;
    event.preventDefault();
    const step = THREE.MathUtils.degToRad(5), d = new THREE.Vector3(...lightInView());
    if (turns[1]) d.applyAxisAngle(new THREE.Vector3(0, 1, 0), turns[1] * step);
    else d.applyAxisAngle(new THREE.Vector3(1, 0, 0), -turns[0] * step);
    aimLight(d.toArray());
  });
  const ballBack = control_('button', { type: 'button', className: 'side-slider-reset', innerHTML: RESET_ICON, title: 'Back to the default' });
  ballBack.setAttribute('aria-label', 'Back to the default');
  ballBack.addEventListener('click', () => {
    Object.assign(settings, { lightDirection: [...DEFAULTS.lightDirection], lightFrame: DEFAULTS.lightFrame });
    shows.forEach(show => show());
    relight();
  });
  row(lightingBox, 'Direction', control_('span', { className: 'light-aim' }, [lightBall, ballBack])).classList.add('side-right');
  // (its colour, the user's: vista's picker, Default white; the light from all round white still)
  const lightColourControl = colourPicker({ value: settings.lightColour, autos: [['default', 'Default']], preview: () => DEFAULTS.lightColour,
    onChange: v => { settings.lightColour = isColour(v) ? v : DEFAULTS.lightColour; relight(); }, label: 'The light\u2019s colour' });
  row(lightingBox, 'Colour', lightColourControl).classList.add('side-right');
  // Drawn as three.js lights a Phong material (src/viewer: the atoms' finish), a light grey ball: the sky over the grey
  // ground, Lambert's diffuse and Blinn–Phong's highlight from the one light (in its colour), in linear light, shown in
  // sRGB.
  let ballDrawn = '';
  drawBall = () => {
    const l = new THREE.Vector3(...lightInView()).normalize(), up = skyInView();
    const key = [l.x, l.y, l.z, ...up, settings.ambient, settings.brightness, settings.specular, settings.shininess].map(x => x.toFixed(4)).join() + settings.lightColour + settings.ambientColour;
    const ratio = Math.min(window.devicePixelRatio || 1, 2), n = Math.round(BALL * ratio);
    if (key === ballDrawn && lightBall.width === n) return;
    ballDrawn = key;
    lightBall.width = lightBall.height = n;
    const context = lightBall.getContext('2d'), picture = context.createImageData(n, n), pixels = picture.data;
    const linear = x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), srgb = x => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
    const base = linear(0xc8 / 255), ground = linear(0x8a / 255), { specular, shininess } = phong(settings.specular, settings.shininess);
    const strength = LIGHT * settings.brightness, a = settings.ambient, half = new THREE.Vector3(l.x, l.y, l.z + 1).normalize();
    const tint = new THREE.Color(settings.lightColour).toArray(), round = new THREE.Color(settings.ambientColour).toArray();  // (the colours, linear)
    const middle = n / 2, radius = middle - 3 * ratio;
    for (let py = 0; py < n; py++) {
      for (let px = 0; px < n; px++) {
        const x = (px + 0.5 - middle) / radius, y = (middle - py - 0.5) / radius, r = Math.hypot(x, y);
        const k = 4 * (py * n + px), cover = Math.min(1, Math.max(0, (1 - r) * radius + 0.5));
        if (cover <= 0) { pixels[k + 3] = 0; continue; }
        const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), lit = Math.max(0, x * l.x + y * l.y + z * l.z);
        const sky_ = ground + (1 - ground) * (0.5 * (x * up[0] + y * up[1] + z * up[2]) + 0.5);
        const shine = specular.r * 0.25 * (shininess / 2 + 1) / Math.PI * Math.max(0, x * half.x + y * half.y + z * half.z) ** shininess;
        for (let channel = 0; channel < 3; channel++) {
          const value = strength * (base / Math.PI * (a * sky_ * round[channel] + (1 - a) * lit * tint[channel]) + (1 - a) * lit * shine * tint[channel]);
          pixels[k + channel] = Math.round(255 * Math.min(1, srgb(Math.max(0, value))));
        }
        pixels[k + 3] = Math.round(255 * cover);
      }
    }
    context.putImageData(picture, 0, 0);
    // (the light's spot: white, ringed; hollow and grey while the light is behind the ball)
    context.beginPath();
    context.arc(middle + l.x * radius, middle - l.y * radius, 4.5 * ratio, 0, 2 * Math.PI);
    context.lineWidth = 1.5 * ratio;
    if (l.z >= 0) {
      context.fillStyle = '#ffffff';
      context.fill();
      context.strokeStyle = '#1b1b1b';
    } else {
      context.setLineDash([2 * ratio, 2 * ratio]);
      context.strokeStyle = '#8c8c8c';
    }
    context.stroke();
  };
  const frameControl = choice([['view', 'View'], ['crystal', 'Crystal']], DEFAULTS.lightFrame, v => {
    const inView = lightInView(), inCrystal = lightFrom().toArray();  // (the light where it is: kept in its new frame)
    settings.lightFrame = v;
    settings.lightDirection = v === 'view' ? normalised(inView) : inCrystal;
    relight();
  }, settings.lightFrame);
  row(lightingBox, 'Turns With', frameControl).classList.add('side-right', 'side-nowrap');
  const brightnessControl = slider(0.5, 1.5, 0.05, DEFAULTS.brightness, v => `${v.toFixed(2)}×`, v => { settings.brightness = v; relight(); }, settings.brightness);
  row(lightingBox, 'Brightness', brightnessControl);
  const ambientControl = slider(0, 1, 0.01, DEFAULTS.ambient, v => v.toFixed(2), v => { settings.ambient = v; relight(); }, settings.ambient);
  row(lightingBox, 'Ambient', ambientControl).title = 'The light’s share from all round';
  const ambientColourControl = colourPicker({ value: settings.ambientColour, autos: [['default', 'Default']], preview: () => DEFAULTS.ambientColour,
    onChange: v => { settings.ambientColour = isColour(v) ? v : DEFAULTS.ambientColour; relight(); }, label: 'The colour of the light from all round' });
  row(lightingBox, 'Ambient Colour', ambientColourControl).classList.add('side-right');
  // (what the coats, metal and glossy faces reflect: a studio from the light, or the room)
  const reflectionsControl = choice([['studio', 'Studio'], ['room', 'Room']], DEFAULTS.reflections, v => { settings.reflections = v; rebuild(); }, settings.reflections);
  const reflectionsRow = row(lightingBox, 'Reflections', reflectionsControl);
  reflectionsRow.classList.add('side-right', 'side-nowrap');
  reflectionsRow.title = 'What the coats, metal and glossy faces reflect';
  const occlusionControl = slider(0, 1, 0.05, DEFAULTS.occlusion, v => (v ? v.toFixed(2) : 'Off'), v => { settings.occlusion = v; relight(); }, settings.occlusion);
  row(lightingBox, 'Occlusion', occlusionControl).title = 'Ambient occlusion: creases and contacts darkened';
  const fogControl = slider(0, 3, 0.05, DEFAULTS.fog, v => (v ? `${v.toFixed(2)}×` : 'Off'), v => { settings.fog = v; filter(); }, settings.fog);
  row(lightingBox, 'Depth Fog', fogControl);
  const outlinesControl = slider(0, 0.1, 0.005, DEFAULTS.outlines, v => (v ? `${v.toFixed(3)} Å` : 'Off'), v => { settings.outlines = v; rebuild(); }, settings.outlines);
  row(lightingBox, 'Outlines', outlinesControl);
  const shadowsBox = option('Shadows', DEFAULTS.shadows, on => { settings.shadows = on; showLightSize(); relight(); }, settings.shadows);
  switchGroup(lightingBox).append(shadowsBox);
  // (Light Size, while there are shadows: the lamp's angular size, its shadows the softer, 0° sharp; the Sun's is 0.5°)
  const lightSizeControl = slider(0, 15, 0.5, DEFAULTS.lightSize, v => `${v.toFixed(1)}°`, v => { settings.lightSize = v; render(); showLooks(); }, settings.lightSize);
  const lightSizeRow = row(lightingBox, 'Light Size', lightSizeControl);
  lightSizeRow.title = 'How large the light is: its shadows the softer';
  const showLightSize = () => { lightSizeRow.hidden = !settings.shadows; };
  showLightSize();
  resets.push(() => { lightSizeRow.hidden = !DEFAULTS.shadows; });
  resets.push(() => { lightColourControl.set(DEFAULTS.lightColour); ambientColourControl.set(DEFAULTS.ambientColour); });
  shows.push(() => {
    lightMenu.value = lightPreset();
    lightColourControl.set(settings.lightColour);
    ambientColourControl.set(settings.ambientColour);
    reflectionsControl.show(settings.reflections);
    frameControl.show(settings.lightFrame);
    brightnessControl.show(settings.brightness);
    ambientControl.show(settings.ambient);
    occlusionControl.show(settings.occlusion);
    fogControl.show(settings.fog);
    outlinesControl.show(settings.outlines);
    shadowsBox.show(settings.shadows);
    lightSizeControl.show(settings.lightSize);
    showLightSize();
    if (settings.occlusion > 0 && !occlusion) loadOcclusion();
  });
  if (settings.occlusion > 0) loadOcclusion();  // (a saved default's)

  // Scene (the user's): the Background, a colour with white, grey and black at hand (the stage's, Depth Fog's, a saved
  // image's and a film's; on a dark one the labels, measurements, marks and the corner's axes light); and the Floor
  // under the structure, on or off, its colour picked (build).
  const sceneBox = group('Scene');
  function showBackground(drawn = true) {  // (drawn: the marks made again and the view drawn; not while it is being set up)
    stage.style.background = settings.background;
    fog.color.set(settings.background);
    const dark = darkBackground(), layer = labelLayer.domElement.style;
    layer.setProperty('--ink', dark ? '#f2f2f2' : '');
    layer.setProperty('--halo', [2, 2, 3, 4].map(r => `0 0 ${r}px ${settings.background}`).join(', '));
    measureMaterial.color.set(markInk());
    letters.forEach(letter => letter());
    triadArrows.forEach(arrow => arrow.setColor(dark ? 0xc8c8c8 : 0x3a3a3a));
    if (!drawn) return;
    showSelection();
    render();
    showLooks();
  }
  const backgroundSwatch = colourPicker({ value: settings.background, preview: () => DEFAULTS.background,
    onChange: v => { if (isColour(v)) { settings.background = v; backgroundQuick.show(v); showBackground(); } }, label: 'The background' });
  const backgroundQuick = choice([['#ffffff', 'White'], ['#808080', 'Grey'], ['#000000', 'Black']], DEFAULTS.background, v => {
    settings.background = v;
    backgroundSwatch.set(v);
    showBackground();
  }, settings.background);
  row(sceneBox, 'Background', backgroundQuick, backgroundSwatch).classList.add('side-right', 'side-nowrap');
  const floorCheck = checkbox(DEFAULTS.floor, on => { settings.floor = on; rebuild(); showLooks(); }, settings.floor);
  const floorSwatch = colourPicker({ value: settings.floorColour, autos: [['default', 'Default']], preview: () => DEFAULTS.floorColour,
    onChange: v => { settings.floorColour = isColour(v) ? v : DEFAULTS.floorColour; if (settings.floor) rebuild(); showLooks(); }, label: 'The floor\u2019s colour' });
  row(sceneBox, 'Floor', floorCheck, floorSwatch).classList.add('side-right');
  resets.push(() => { backgroundSwatch.set(DEFAULTS.background); floorSwatch.set(DEFAULTS.floorColour); showBackground(); });
  shows.push(() => {
    backgroundQuick.show(settings.background);
    backgroundSwatch.set(settings.background);
    floorCheck.querySelector('input').checked = settings.floor;
    floorSwatch.set(settings.floorColour);
    showBackground();
  });
  showBackground(false);

  // Style (A3), Display's first group: a model, several settings at once as VESTA's four buttons set them; the element
  // colours; and, in its own menu, another program's look (its colours, radii and model, roughly as it draws them).
  const MODELS = [
    ['polyhedral', 'Polyhedral', { set: { atomScale: 1, radii: 'fixed' }, polyhedra: true, bonds: false }],  // vista's own
    ['ball', 'Ball-and-Stick', { set: { atomScale: 1, radii: 'fixed', bondThickness: 0.12 }, polyhedra: false, bonds: true }],
    ['space', 'Space-Filling', { set: { atomScale: Math.min(2.5, Math.round(20 / IONIC_SCALE) / 20), radii: 'ionic' }, polyhedra: false, bonds: false }],
    ['wire', 'Wireframe', { set: { atomScale: 0.2, radii: 'fixed', bondThickness: 0.04 }, polyhedra: false, bonds: true }],
  ];
  // A look is whole (the user's: "when you switch to VESTA, you should switch to VESTA"): each sets every one of
  // LOOK_SET, vista's own where it has none of its own. VESTA's: its colours and atomic radii, balls and sticks (its
  // cylinders' radius drawn at 40 %, two-coloured), its ellipsoids plain, no shadows or occlusion (it has neither), and
  // the rest as it starts every file (VESTA_LOOK); its polyhedra's gloss vista's.
  const LOOK_SET = ['colours', 'radii', 'atomScale', 'specular', 'shininess', 'ellipsoids', 'probability', 'ellipsoidStyle', 'labels', 'numbers', 'labelSize',
    'labelColour', 'ambient', 'fog', 'outlines', 'arrowColour', 'arrowPerMoment', 'arrowScale', 'headScale', 'headLength', 'shaftScale', 'arrowPivot', 'arrowSpecular',
    'arrowShininess', 'sublattices', 'sublatticeKey', 'bondThickness', 'bondColour', 'bondStyle', 'bondSpecular', 'bondShininess', 'opacity', 'polyhedraShininess', 'edges',
    'metal', 'clearcoat', 'bondMetal', 'bondClearcoat', 'arrowMetal', 'arrowClearcoat', 'glass', 'edgeWidth', 'edgeColour', 'edgeOpacity', 'ligandAtoms', 'cell', 'cellWidth', 'cellColour', 'cellBack', 'lightDirection', 'lightFrame', 'brightness', 'shadows',
    'occlusion', 'lightColour', 'ambientColour', 'reflections', 'lightSize', 'background', 'floor', 'floorColour', 'triad'];
  const whole = set => ({ ...Object.fromEntries(LOOK_SET.map(key => [key, DEFAULTS[key]])), ...set });
  const largestMoment = Math.max(0, ...sites.filter(site => site.magnetic).map(site => site.moment.length()));
  const vestaArrows = { ...VESTA_LOOK.arrows, scale: largestMoment > 1e-6 ? VESTA_LOOK.arrows.largest / largestMoment : 1 };
  const LOOKS = [
    ['vista', 'vista', { set: whole({}), polyhedra: true, bonds: false }],
    ['vesta', 'VESTA', { set: whole({ colours: 'vesta', radii: 'atomic', atomScale: 1, bondColour: 'half', bondThickness: 2 * VESTA_BALLS * VESTA_LOOK.bondRadius,
      ellipsoidStyle: 'plain', opacity: VESTA_LOOK.opacity, shadows: false, occlusion: 0, ...COATS_OFF, ...fromVesta({ ...VESTA_LOOK, arrows: vestaArrows }) }), polyhedra: false, bonds: true }],
    ['jmol', 'Jmol', { set: whole({ colours: 'jmol', radii: 'covalent', atomScale: 0.9, bondColour: 'half', bondThickness: 0.24 }), polyhedra: false, bonds: true }],
    ['xcrysden', 'XCrySDen', { set: whole({ colours: 'xcrysden', radii: 'covalent', atomScale: 1.1, bondColour: 'half', bondThickness: 0.16 }), polyhedra: false, bonds: true }],
  ];
  const styleBox = group('Style');
  const same = (x, y) => (Array.isArray(x) ? Array.isArray(y) && x.length === y.length && x.every((v, n) => Math.abs(v - y[n]) < 1e-6) : x === y);
  const matching = list => list.find(([, , style]) => Object.entries(style.set).every(([key, value]) => same(settings[key], value))
    && polyhedraShown === style.polyhedra && bondsShown === style.bonds)?.[0] ?? '';
  const modelMenu = dropdown([['', '—'], ...MODELS.map(([key, label]) => [key, label])], matching(MODELS), 'Model');
  const looksMenu = dropdown([['', '—'], ...LOOKS.map(([key, label]) => [key, label])], matching(LOOKS), 'Looks like');
  const coloursControl = choice([['jmol', 'Jmol'], ['vesta', 'VESTA'], ['xcrysden', 'XCrySDen']], DEFAULTS.colours,
    v => { settings.colours = v; paintLegend(); looksMenu.value = matching(LOOKS); rebuild(); }, settings.colours);
  // (Looks Like first, the user's: the broadest, a whole look; then the model and the colours it sets)
  row(styleBox, 'Looks Like', looksMenu).classList.add('side-right');
  row(styleBox, 'Model', modelMenu).classList.add('side-right');
  row(styleBox, 'Colours', coloursControl).classList.add('side-right', 'side-nowrap');
  // A VESTA file's own look (src/io/vesta.js), its row only for such a file, off unless chosen (the user's: "that won't
  // necessarily be wanted"): its species' colours and radii (each at 40 % of the file's, as VESTA draws atoms, but in
  // its space-filling model at the whole), its model, its polyhedra as its Bonds dialog finds them (every ligand within
  // the rule's lengths), its other bond rules as sets of bonds (in the Bonds group, to change), its boundary and its
  // polyhedra's opacity, and the view it was saved with. Turned off, what it changed is as it was (the view too); the
  // sets it added are taken away.
  let lookWas = null;
  if (data.look) row(styleBox, 'File\u2019s Look', checkbox(false, on => fileLook(on))).classList.add('side-right');
  const LOOK_KEYS = ['colours', 'species', 'siteColours', 'bounds', 'opacity', 'centres', 'covalent', 'hbonds', 'contacts', 'bondColour', 'bondThickness', 'atomScale',
    'ligandAtoms', 'arrowColour', 'arrowPerMoment', 'arrowScale', 'headScale', 'headLength', 'shaftScale', 'ellipsoids', 'probability', 'ambient', 'specular', 'shininess',
    'arrowSpecular', 'arrowShininess', 'bondStyle', 'bondSpecular', 'bondShininess', 'edges', 'edgeWidth', 'edgeColour', 'cell', 'cellWidth', 'cellColour', 'labels', 'numbers', 'labelSize',
    'labelColour', 'arrowPivot', 'ellipsoidStyle', 'fog', 'lightDirection', 'lightFrame', 'background', 'brightness', 'lightColour', 'ambientColour'];
  function fileLook(on) {
    if (on === Boolean(lookWas)) return;
    if (on) {
      const look = data.look;
      const index = names => names.map(name => data.species.indexOf(name)).filter(n => n >= 0);
      const pairs = rule => index(rule.a).flatMap(a => index(rule.b).map(b => [a, b]));
      lookWas = { settings: Object.fromEntries(LOOK_KEYS.map(key => [key, structuredClone(settings[key])])), polyhedraShown, bondsShown, added: [],
        view: { direction: camera.position.clone().sub(controls.target), up: camera.up.clone() }, shown: [...shown] };
      // (the species whose every atom it was told to leave out, hidden: the user's Ba₃Yb₂Zn₅O₁₁ figures, their Yb alone)
      for (const name of look.hidden ?? []) if (data.species.includes(name)) shown[data.species.indexOf(name)] = 'off';
      const filling = look.style === 1;  // (space-filling: the radii themselves; else VESTA's 40 %)
      settings.colours = 'vesta';
      settings.atomScale = 1;
      settings.species = { ...settings.species };
      for (const [name, { colour, radius, polyhedron }] of Object.entries(look.species)) {
        const species = data.species.indexOf(name);
        if (species < 0) continue;
        const usual = major[species] ? RADIUS.magnetic : /^[HD](\d|$)/.test(name) ? RADIUS.hydrogen : RADIUS.other;
        const radii = RADII[settings.radii], own_ = radii ? radii.scale * radii.of(name) : usual;
        settings.species[name] = { colour, size: Math.min(5, Math.max(0.1, (filling ? 1 : 0.4) * radius / own_)),
          ...(polyhedron && polyhedron !== colour ? { polyhedron } : {}) };  // (its polyhedra's own colour, where VESTA gives one)
      }
      // (a site of its own colour, where VESTA gives a species' sites more than one: each its site's, A38)
      settings.siteColours = structuredClone(settings.siteColours);
      for (const { label, colour } of look.sites ?? []) {
        for (const site of sites.filter(each => each.info?.[0] === label)) {
          if (!isColour(colour) || colour === look.species[data.species[site.species]]?.colour) continue;
          settings.siteColours[orbitOf(site)] = { ...settings.siteColours[orbitOf(site)], colour };
        }
      }
      if (look.bounds) settings.bounds = look.bounds.map(range => [...range].sort((x, y) => x - y));
      // (its atoms as displacement ellipsoids, where the file gives displacements, at its probability)
      settings.ellipsoids = Boolean(look.ellipsoids) && sites.some(site => site.adp);
      if (look.ellipsoids) settings.ellipsoidStyle = 'plain';  // (VESTA's: plain, K₂IrCl₆'s spheres without lines)
      if (look.probability) settings.probability = look.probability;
      // (its finish, light, depth-cueing, arrows, edges, cells' lines and labels, as VESTA's own look has them)
      Object.assign(settings, fromVesta(look));
      // Its rules, each a set of bonds in the Bonds group (to change there), as its Bonds dialog has them: its pair, its
      // lengths, Outside (its boundary mode beyond 0), Polyhedra (its Show Polyhedra; its first species the centre), its
      // own colour where its bond style is a single colour (unicolor: the user's Ba₃Yb₂Zn₅O₁₁, cyan and grey); its bonds
      // drawn in every model but space-filling, but a polyhedra rule's in the polyhedral styles without bonds (§12.1.4:
      // 2, atoms and polyhedra, the user's BaMnO₃; 3; 4). vista's own polyhedra off: VESTA's are its rules'.
      const style = look.polyhedraStyle ?? 1, polyhedral = look.style === 2;
      const bondStyle = look.bondStyle ?? 1, unicolor = [0, 2, 4, 5].includes(bondStyle), line = bondStyle === 2 || bondStyle === 3;
      settings.centres = new Set();
      settings.covalent = settings.hbonds = settings.contacts = false;
      bondsShown = false;
      settings.bondColour = 'half';
      const made = [];
      for (const rule of look.rules) {
        const polyhedra = rule.polyhedra && rule.search !== 2;
        const on = !filling && !(polyhedral && polyhedra && [2, 3, 4].includes(style));
        for (const [a, b] of pairs(rule)) {
          if (a > b && rule.search !== 0) continue;  // (each pair once, where the rule is any atom's or molecules')
          made.push({ a, b, min: rule.min, max: rule.max, outside: rule.boundary >= 1, colour: unicolor ? rule.colour : null, on, polyhedra, radius: rule.radius });
        }
      }
      for (const set of made) lookWas.added.push(addBondClass(set));
      // Its model (§5.1) and polyhedral style: polyhedra in its polyhedral model alone, and not in the styles without
      // them (0, atoms and bonds; 5, bonds alone); the ligands' atoms not where central atoms, or polyhedra, are alone
      // (3, 4). The polyhedra's opacity their centres' (one for all here: their mean).
      polyhedraShown = polyhedral && made.some(set => set.polyhedra) && style !== 0 && style !== 5;
      settings.ligandAtoms = !(polyhedral && (style === 3 || style === 4));
      const opacities = made.filter(set => set.polyhedra).map(set => look.species[data.species[set.a]]?.opacity).filter(Number.isFinite);
      if (opacities.length) settings.opacity = opacities.reduce((sum, x) => sum + x, 0) / opacities.length;
      for (const set of made.filter(set => set.polyhedra)) {  // (a centre's own, where it is not theirs)
        const name = data.species[set.a], opacity = look.species[name]?.opacity;
        if (Number.isFinite(opacity) && Math.abs(opacity - settings.opacity) > 0.01) settings.species[name] = { ...settings.species[name], polyhedronOpacity: opacity };
      }
      // (its bond style's dotted and dashed lines, §12.1.3's 4 and 5: as vista's own)
      settings.bondStyle = bondStyle === 4 ? 'dotted' : bondStyle === 5 ? 'dashed' : 'solid';
      // (its cylinders 40 % of their rules' radius across, as VESTA draws them: 0.2 Å for its usual 0.25; lines thin)
      const drawn = made.filter(set => set.on);
      const radius = drawn.length ? drawn.reduce((sum, set) => sum + (set.radius || 0.25), 0) / drawn.length : 0.25;
      settings.bondThickness = line ? 0.04 : Math.min(0.24, Math.max(0.02, 2 * VESTA_BALLS * radius));
      // Its arrows' own for a species, where its vectors' are not the most usual: their colour, and tail and head by
      // their radius.
      for (const [name, own_] of Object.entries(look.arrows?.species ?? {})) {
        if (!data.species.includes(name)) continue;
        const mine = {};
        if (own_.colour !== look.arrows.colour) mine.arrowColour = own_.colour;
        if (Math.abs(own_.radius - look.arrows.radius) > 1e-6) Object.assign(mine, { shaftScale: shaftOf(own_.radius), headScale: headOf(own_.radius) });
        if (Object.keys(mine).length) settings.species[name] = { ...settings.species[name], ...mine };
      }
      if (data.site_info) settings.labels = Boolean(look.labelled);  // (any atom labelled: labels on)
    }
    const was = on ? null : lookWas;
    if (was) {
      Object.assign(settings, was.settings);
      ({ polyhedraShown, bondsShown } = was);
      was.added.forEach(remove => remove());
      was.shown.forEach((state, n) => { shown[n] = state; });
      lookWas = null;
    }
    shows.forEach(show => show());
    showStyle();
    rebuild(true);
    settle();  // (built now, about its new middle: then turned to the view)
    // (its polyhedra all deleted by hand, as many as are drawn: none shown)
    if (on && data.look.deletedPolyhedra && data.look.deletedPolyhedra >= polyhedraCount) polyhedraShown = false;
    const along = f => a.clone().multiplyScalar(f[0]).add(b.clone().multiplyScalar(f[1])).add(c.clone().multiplyScalar(f[2]));
    if (on && data.look.view) glide(along(data.look.view.out), along(data.look.view.up));
    else if (was) glide(was.view.direction, was.view.up);
    filter();
  }
  function applyStyle({ set, polyhedra, bonds }) {  // a model's or a look's settings, and every control showing them
    Object.assign(settings, structuredClone(set));
    polyhedraShown = polyhedra;
    bondsShown = bonds;
    shows.forEach(show => show());
    showStyle();
    rebuild();
    filter();
  }
  function showStyle() {  // the controls a style sets, as the settings are (after a style, or Reset All)
    scaleControl.show(settings.atomScale);
    radiiControl.show(settings.radii);
    coloursControl.show(settings.colours);
    thicknessControl?.show(settings.bondThickness);
    bondColourControl.show(settings.bondColour);
    showLooks();
    paintLegend();
  }
  showLooks = () => { modelMenu.value = matching(MODELS); looksMenu.value = matching(LOOKS); lightMenu.value = lightPreset(); };
  modelMenu.addEventListener('change', () => { const found = MODELS.find(([key]) => key === modelMenu.value); if (found) applyStyle(found[2]); });
  looksMenu.addEventListener('change', () => { const found = LOOKS.find(([key]) => key === looksMenu.value); if (found) applyStyle(found[2]); });
  // The legend's swatches in the colours drawn (the scheme's, or a species' own).
  function paintLegend() {
    legend.forEach(item => {
      const name = data.species[Number(item.dataset.index)];
      item.querySelector('.swatch').style.background = swatchBackground(name, SCHEMES[settings.colours] ?? COLORS, ownColour(name));
    });
  }
  paintLegend();

  // The Display page's Selection (the user's): what is chosen as it is drawn, each as a card (its head an atom card's).
  //   - An atom: its species, every atom of it (the head: the species, and its Wyckoff positions): its size, colour
  //     (vista's picker: Scheme, the colour scheme's, or its own) and finish (Specular, Shininess); and where it is a
  //     centre, a card of its polyhedra's own (the head a polyhedron's: MnF₆ Octahedron): their colour (Atom, the
  //     species', or another: VESTA keeps one, Na₂IrO₃'s Ir blue atoms and yellow-green polyhedra), opacity, gloss and
  //     edges; and where it has moments, a card of its arrows' own (their colour, head and tail). Its atoms' opacity
  //     and whether they are labelled too.
  //   - Two atoms a stick joins (the last two chosen: an ion's bond to its ligand, a covalent one, a set's): their pair
  //     of species' bonds, every one, as the atoms are per species (the user's; the head: the pair, and this bond's
  //     length): thickness, colour (Gray, Species, Half, or its own; a set's own colour still first), style and finish.
  //   Each the Atoms, Bonds or Polyhedra group's until it has its own; each with its own ↺, back to that group's as it is
  //   now (not to vista's own: that is the group's ↺); Reset, all of a card's. Chosen by clicking atoms, or by a right
  //   click (or a long press) on a chip in the legend, which turns to it. Kept for later files only by Save as Default.
  const hex = rgb => `#${rgb.map(v => Math.round(255 * v).toString(16).padStart(2, '0')).join('')}`;
  const displaySelecting = section('Selection', true, displayPage);
  displaySelecting.classList.add('side-selecting');
  displayPage.prepend(displaySelecting);
  const displayDetails = displaySelecting.appendChild(control_('div', { className: 'side-selection' }));
  // (the sites', atoms' and sublattices' own colours kept with one's own file, as its bond classes' looks are: A38)
  const keepOwnColours = () => options.keepColours?.({ sites: settings.siteColours, atoms: settings.atomColours, classes: settings.classColours });
  let displayChosen = null, displayShown;  // what is chosen ({ species, atom } or { pair: two atoms }), and what is shown (made again only as it changes)
  // Whether a stick is drawn, and shown, between two atoms.
  function joined(p, q) {
    const at = (x, y) => x.position.distanceTo(y.position) < 1e-3;
    return bonds.flat().some(mesh => shownNow(mesh) && mesh.userData.who?.some(pair => Array.isArray(pair) && ((at(pair[0], p) && at(pair[1], q)) || (at(pair[0], q) && at(pair[1], p)))));
  }
  function showDisplaySelection(again = false) {
    if (!again && displayShown === displayChosen) return;
    displayShown = displayChosen;
    displayDetails.replaceChildren();
    if (displayChosen === null) { displayDetails.innerHTML = '<p class="side-hint">Click an atom.</p>'; return; }
    // A card's controls: each the holder's own value (holder(): made as it is first set; has(): whether there is one),
    // else the group's (group()); its ↺ the group's again.
    const back = (onClick) => {
      const button = control_('button', { type: 'button', className: 'side-slider-reset', innerHTML: RESET_ICON, title: 'As the group has it' });
      button.setAttribute('aria-label', 'As the group has it');
      button.addEventListener('click', onClick);
      return button;
    };
    const ownSlider = ({ holder, has, key, group, min, max, step, format, label, then = rebuild }) => {
      const value = () => has()?.[key] ?? group();
      const input = control_('input', { type: 'range', min, max, step, value: value() });
      input.setAttribute('aria-label', label);
      const text = control_('output', { textContent: format(value()) });
      input.addEventListener('input', () => { holder()[key] = Number(input.value); text.textContent = format(Number(input.value)); then(); });
      const undo = back(() => { if (has()) delete has()[key]; input.value = value(); text.textContent = format(value()); then(); });
      return control_('span', { className: 'side-slider' }, [input, text, undo]);
    };
    const withBack = (control, onClick) => control_('span', { className: 'side-own' }, [control, back(onClick)]);
    const segmented = (choices, value, onChange) => {
      const made = control_('span', { className: 'viewer-tools' });
      const show = v => made.querySelectorAll('button').forEach((button, n) => button.classList.toggle('active', choices[n][0] === v));
      for (const [key, text] of choices) {
        const button = control_('button', { type: 'button', textContent: text });
        button.addEventListener('click', () => { show(key); onChange(key); });
        made.append(button);
      }
      show(value);
      return Object.assign(made, { show });
    };
    const cardOf = (title, aside) => {
      const card = control_('div', { className: 'side-card' });
      card.append(control_('div', { className: 'side-card-head' }, [control_('span', { innerHTML: title }),
        ...(aside ? [control_('span', { className: 'muted', innerHTML: aside })] : [])]));
      return card;
    };
    const resetAll = (title, onClick) => control_('div', { className: 'side-actions' }, [action('Reset', () => { onClick(); rebuild(); showDisplaySelection(true); }, title)]);

    if (displayChosen.pair) {
      // A bond's card (A33, the user's, 29 October: "default to the class… a button that says apply to all"): its symmetry
      // class's own look, over its pair's (every Mn–F bond's), over the Bonds group's; each ↺ back to the pair's (or the
      // group's), Reset the class back to it; Apply to All Mn–F Bonds, where the pair has bonds of more than one class
      // drawn, this look made the pair's and the classes' own let go (as they all were); Outside (the user's: "not
      // exactly styling, but… convenient"), as the Bonds group has it for what draws these bonds: the ions' bonds to
      // their ligands, or the sets drawing them (none for a molecule's).
      const [p, q] = displayChosen.pair, key = pairName(p.species, q.species), bond = bondBetween(p, q), classKey = bondClassOf(bond);
      const pairOwn = () => settings.pairs[key] ?? {};
      const has = () => settings.bondClasses[classKey], holder = () => (settings.bondClasses[classKey] ??= { pair: key });
      const changed = () => { options.keepClasses?.(classLooks()); rebuild(); };
      const pairLabel = `${data.labels[p.species]}–${data.labels[q.species]}`;
      const card = cardOf(`<b>${pairLabel}</b>`, `${measured(p.position.distanceTo(q.position), [p, q], 4)} Å`);
      row(card, 'Thickness', ownSlider({ holder, has, key: 'thickness', group: () => pairOwn().thickness ?? settings.bondThickness, min: 0.02, max: 0.24, step: 0.01, format: v => `${v.toFixed(2)} Å`,
        label: 'Their thickness', then: changed }));
      const pairColour = () => pairOwn().colour ?? settings.bondColour;
      const colour = colourPicker({ value: has()?.colour ?? pairColour(), autos: [['gray', 'Gray'], ['species', 'Species'], ['half', 'Half']],
        preview: v => bondPreview(v, { a: p.species, b: q.species }), onChange: v => { holder().colour = v; changed(); }, label: 'Their colour' });
      row(card, 'Colour', withBack(colour, () => { if (has()) delete has().colour; colour.set(pairColour()); changed(); })).classList.add('side-right');
      const pairStyle = () => pairOwn().style ?? settings.bondStyle;
      const style = segmented(BOND_STYLES, has()?.style ?? pairStyle(), v => { holder().style = v; changed(); });
      row(card, 'Style', withBack(style, () => { if (has()) delete has().style; style.show(pairStyle()); changed(); })).classList.add('side-right', 'side-nowrap');
      row(card, 'Specular', ownSlider({ holder, has, key: 'specular', group: () => pairOwn().specular ?? settings.bondSpecular, min: 0, max: 1, step: 0.01, format: v => v.toFixed(2),
        label: 'Their highlight’s strength', then: changed }));
      row(card, 'Shininess', ownSlider({ holder, has, key: 'shininess', group: () => pairOwn().shininess ?? settings.bondShininess, min: 0, max: 1, step: 0.01, format: v => v.toFixed(2),
        label: 'Their highlight’s sharpness', then: changed }));
      const outside = outsideOf(bond);
      if (outside) {
        const input = control_('input', { type: 'checkbox', checked: outside.on() });
        input.addEventListener('change', () => outside.set(input.checked));
        row(card, 'Outside', control_('label', { className: 'check side-check' }, [input])).title = 'Bonds to atoms beyond the cells drawn';
      }
      const reset = action('Reset', () => { delete settings.bondClasses[classKey]; changed(); showDisplaySelection(true); }, `This class as every ${pairLabel.replace(/<[^>]+>/g, '')} bond is drawn`);
      const pairClasses = new Set(bonds.flat().flatMap(mesh => (mesh.userData.who ?? [])
        .filter(ends => Array.isArray(ends) && pairName(ends[0].site.species, ends[1].site.species) === key).map(ends => bondClassOf(bondBetween(...ends)))));
      const apply = pairClasses.size > 1 && action(`Apply to All ${pairLabel} Bonds`, () => {
        const mine = { ...has() };
        delete mine.pair;
        settings.pairs[key] = { ...pairOwn(), ...mine };
        for (const [other, look] of Object.entries(settings.bondClasses)) if (look.pair === key) delete settings.bondClasses[other];
        changed();
        showDisplaySelection(true);
      }, `Every ${pairLabel.replace(/<[^>]+>/g, '')} bond drawn as this one`);
      displayDetails.append(card, control_('div', { className: 'side-actions' }, [reset, ...(apply ? [apply] : [])]));
      return;
    }
    const index = displayChosen.species, name = data.species[index];
    const has = () => settings.species[name], holder = () => (settings.species[name] ??= {});
    const schemeHex = () => hex(speciesColor(name, SCHEMES[settings.colours] ?? COLORS));
    const colour = colourPicker({ value: ownColour(name) ?? 'scheme', autos: [['scheme', 'Scheme']], preview: schemeHex, label: 'Its colour',
      onChange: v => {
        if (isColour(v)) holder().colour = v; else delete holder().colour;
        if (!has()?.polyhedron) polyhedron?.set('atom');  // (its polyhedra the species' colour still)
        paintLegend();
        rebuild();
      } });
    const wyckoff = [...new Set(sites.filter(site => site.species === index).map(site => site.info?.[1]).filter(Boolean))].join(', ');
    const card = cardOf(`<b>${data.labels[index]}</b>`, wyckoff);
    row(card, 'Size', ownSlider({ holder, has, key: 'size', group: () => 1, min: 0.3, max: 3, step: 0.05, format: v => `${v.toFixed(2)}×`, label: 'Its size' }));
    row(card, 'Colour', withBack(colour, () => { if (has()) delete has().colour; colour.set('scheme'); if (!has()?.polyhedron) polyhedron?.set('atom'); paintLegend(); rebuild(); })).classList.add('side-right');
    row(card, 'Opacity', ownSlider({ holder, has, key: 'opacity', group: () => 1, min: 0.05, max: 1, step: 0.05, format: v => v.toFixed(2), label: 'Its opacity', then: () => filter({ instant: true }) }));
    row(card, 'Specular', ownSlider({ holder, has, key: 'specular', group: () => settings.specular, min: 0, max: 1, step: 0.01, format: v => v.toFixed(2), label: 'Its highlight’s strength' }));
    row(card, 'Shininess', ownSlider({ holder, has, key: 'shininess', group: () => settings.shininess, min: 0, max: 1, step: 0.01, format: v => v.toFixed(2), label: 'Its highlight’s sharpness' }));
    if (data.site_info) {  // (its atoms labelled or not: its own, else Labels)
      const label = control_('input', { type: 'checkbox', checked: labelledOf(name) });
      label.setAttribute('aria-label', 'Its labels');
      label.addEventListener('change', () => { holder().label = label.checked; showLabelRows(); rebuild(); });
      row(card, 'Label', withBack(control_('label', { className: 'check side-check' }, [label]), () => { if (has()) delete has().label; label.checked = labelledOf(name); showLabelRows(); rebuild(); })).classList.add('side-right');
    }
    const ATOM_KEYS = ['size', 'colour', 'opacity', 'specular', 'shininess', 'label'], ARROW_KEYS = ['arrowColour', 'headScale', 'headLength', 'shaftScale'];
    const POLYHEDRON_KEYS = ['polyhedron', 'polyhedronOpacity', 'polyhedronShininess', 'edgeWidth', 'edgeColour', 'edgeOpacity'];
    const clear = keys => { for (const key of keys) delete has()?.[key]; paintLegend(); showLabelRows(); };
    displayDetails.append(card, resetAll('This species as the scheme and the Atoms group draw it', () => clear(ATOM_KEYS)));
    // Its moments, where it has them: a card of their own (their colour, head and tail), else the Moments group's.
    if (sites.some(site => site.species === index && site.magnetic && site.moment.length() > 1e-6)) {
      const arrows = cardOf(`<b>${data.labels[index]}</b> Moments`, '');
      const arrowColour = colourPicker({ value: has()?.arrowColour ?? settings.arrowColour,
        onChange: v => { holder().arrowColour = v; rebuild(); }, label: 'Its arrows’ colour' });
      row(arrows, 'Colour', withBack(arrowColour, () => { if (has()) delete has().arrowColour; arrowColour.set(settings.arrowColour); rebuild(); })).classList.add('side-right');
      row(arrows, 'Head Size', ownSlider({ holder, has, key: 'headScale', group: () => settings.headScale, min: 0.3, max: 4, step: 0.05, format: v => `${v.toFixed(2)}×`, label: 'Its arrows’ heads' }));
      row(arrows, 'Head Length', ownSlider({ holder, has, key: 'headLength', group: () => settings.headLength, min: 0.3, max: 2, step: 0.05, format: v => `${v.toFixed(2)}×`, label: 'Its arrows’ heads’ length' }));
      row(arrows, 'Tail Width', ownSlider({ holder, has, key: 'shaftScale', group: () => settings.shaftScale, min: 0.3, max: 5, step: 0.05, format: v => `${v.toFixed(2)}×`, label: 'Its arrows’ tails' }));
      displayDetails.append(arrows, resetAll('These arrows as the Moments group draws them', () => clear(ARROW_KEYS)));
    }
    // The chosen atom's colours (A38, the user's, 9 November: "per atom or per element… per moment… or maybe even per
    // sublattice"): its site's (where its species has more than one: Fe 8a and 16d), its own; its sublattice's (while
    // Show Sublattices colours them), its site's moments', its moment's own; each over the one above it, its ↺ back to
    // that. Apply to All Fe makes its site's the species' (every site's own let go), as a bond's card does its class's.
    const chosenAtom = displayChosen.atom;
    if (chosenAtom?.site) {
      const site = chosenAtom.site, orbit = orbitOf(site), atomKey_ = hideKey(site, chosenAtom.position);
      const orbits = new Set(sites.filter(other => other.species === index).map(orbitOf)), several = orbits.size > 1;
      const changed = () => { keepOwnColours(); rebuild(); };
      // (a colour of one's own: its store and key, the part (the sphere's or the arrow's), and what it is without it)
      const ownRow = (title, store, id, part, below, label) => {
        const picker = colourPicker({ value: store[id]?.[part] ?? below(), label, onChange: v => { (store[id] ??= {})[part] = v; changed(); } });
        row(card, title, withBack(picker, () => {
          if (store[id]) { delete store[id][part]; if (!Object.keys(store[id]).length) delete store[id]; }
          picker.set(below());
          changed();
        })).classList.add('side-right');
      };
      const speciesHex = () => hex(colourOf(name)), siteHex = () => settings.siteColours[orbit]?.colour ?? speciesHex();
      const card = cardOf(siteName(site.index), site.info?.[1] ?? '');
      if (several) ownRow('Site Colour', settings.siteColours, orbit, 'colour', speciesHex, 'Its site\u2019s colour');
      ownRow('Colour', settings.atomColours, atomKey_, 'colour', siteHex, 'Its colour');
      if (site.magnetic && chosenAtom.moment?.length() > 1e-6) {
        const n = site.momentClass;
        if (settings.sublattices && hasClasses && n >= 0) {
          const palette = () => `#${CLASS_COLOURS[n].toString(16).padStart(6, '0')}`;
          const picker = colourPicker({ value: classColour(n), label: 'Its sublattice\u2019s colour',
            onChange: v => { settings.classColours[n] = v; keepOwnColours(); rebuild(); showClasses(); } });
          row(card, 'Sublattice', withBack(picker, () => { delete settings.classColours[n]; picker.set(palette()); keepOwnColours(); rebuild(); showClasses(); })).classList.add('side-right');
        }
        const speciesArrow = () => arrowOf(name).colour;
        if (several) ownRow('Site Moments', settings.siteColours, orbit, 'arrow', speciesArrow, 'Its site\u2019s moments\u2019 colour');
        const drawnBelow = () => {  // (its arrow as drawn without a colour of its own)
          const mine = settings.atomColours[atomKey_]?.arrow;
          if (mine) delete settings.atomColours[atomKey_].arrow;
          const drawn = `#${drawnArrowColour(site, chosenAtom.position, chosenAtom.moment).getHexString()}`;
          if (mine) settings.atomColours[atomKey_].arrow = mine;
          return drawn;
        };
        ownRow('Moment', settings.atomColours, atomKey_, 'arrow', drawnBelow, 'Its moment\u2019s colour');
      }
      const plainSpecies = data.labels[index].replace(/<[^>]+>/g, '');
      const reset = action('Reset', () => {
        delete settings.atomColours[atomKey_];
        delete settings.siteColours[orbit];
        changed();
        showDisplaySelection(true);
      }, several ? 'This atom and its site as its species draws them' : 'This atom as its species draws it');
      const apply = several && action(`Apply to All ${plainSpecies}`, () => {  // (as a bond's card has it, where its pair has more than one class)
        const mine = { ...settings.siteColours[orbit] };
        settings.species = { ...settings.species, [name]: { ...settings.species[name], ...(mine.colour ? { colour: mine.colour } : {}), ...(mine.arrow ? { arrowColour: mine.arrow } : {}) } };
        for (const other of orbits) {
          const look = settings.siteColours[other];
          if (!look) continue;
          if (mine.colour) delete look.colour;
          if (mine.arrow) delete look.arrow;
          if (!Object.keys(look).length) delete settings.siteColours[other];
        }
        paintLegend();
        changed();
        showDisplaySelection(true);
      }, `Every ${plainSpecies} atom coloured as this site`);
      displayDetails.append(card, control_('div', { className: 'side-actions' }, [reset, ...(apply ? [apply] : [])]));
    }
    // Its polyhedra, where it is a centre: a card of their own, its head the chosen atom's polyhedron's (or the first's).
    let polyhedron = null;
    if (isCentre(index) || polyhedra[index]?.length) {
      const shaped = [displayChosen.atom, ...atoms.filter(atom => atom.species === index)].find(atom => atom?.centre && atom.shape);
      const formula = shaped ? environment(shaped).split(' ')[0] : null;
      const title = shaped ? `<b>${formula}</b> ${NOUNS[shaped.shape] ?? shaped.shape}` : `<b>${data.labels[index]}</b> Polyhedra`;
      const solids = cardOf(title, '');
      polyhedron = colourPicker({ value: has()?.polyhedron ?? 'atom', autos: [['atom', 'Atom']], preview: () => hex(colourOf(name)),
        onChange: v => { if (isColour(v)) holder().polyhedron = v; else delete holder().polyhedron; rebuild(); }, label: 'Their colour' });
      row(solids, 'Colour', withBack(polyhedron, () => { if (has()) delete has().polyhedron; polyhedron.set('atom'); rebuild(); })).classList.add('side-right');
      row(solids, 'Opacity', ownSlider({ holder, has, key: 'polyhedronOpacity', group: () => settings.opacity, min: 0, max: 1, step: 0.05, format: v => v.toFixed(2), label: 'Their opacity', then: showPolyhedronOpacity }));
      row(solids, 'Shininess', ownSlider({ holder, has, key: 'polyhedronShininess', group: () => settings.polyhedraShininess, min: 0, max: 1, step: 0.01, format: v => v.toFixed(2), label: 'Their gloss' }));
      row(solids, 'Edge Width', ownSlider({ holder, has, key: 'edgeWidth', group: () => settings.edgeWidth, min: 1, max: 6, step: 0.5, format: v => `${v.toFixed(1)} px`, label: 'Their edges’ width' }));
      const edgeColour = colourPicker({ value: has()?.edgeColour ?? settings.edgeColour ?? 'faces', autos: [['faces', 'Faces']], preview: () => '#8c8c8c',
        onChange: v => { if (isColour(v)) holder().edgeColour = v; else delete holder().edgeColour; rebuild(); }, label: 'Their edges’ colour' });
      row(solids, 'Edge Colour', withBack(edgeColour, () => { if (has()) delete has().edgeColour; edgeColour.set(settings.edgeColour ?? 'faces'); rebuild(); })).classList.add('side-right');
      row(solids, 'Edge Opacity', ownSlider({ holder, has, key: 'edgeOpacity', group: () => settings.edgeOpacity ?? edgeOpacity(polyhedronOpacityOf(name)), min: 0, max: 1, step: 0.05,
        format: v => v.toFixed(2), label: 'Their edges’ opacity', then: showPolyhedronOpacity }));
      displayDetails.append(solids, resetAll('These polyhedra as the Polyhedra group draws them', () => clear(POLYHEDRON_KEYS)));
    }
  }
  showDisplaySelection();
  shows.push(() => showDisplaySelection(true));  // (a look turned on or off: as the settings now are)
  // (its chip in the legend: right-clicked, or held on a touch screen, turns to the Display page and to it)
  function chooseSpecies(item) {
    displayChosen = { species: Number(item.dataset.index), atom: null };
    showDisplaySelection();
    panel.querySelector('.side-pages [data-page="display"]')?.click();
    displaySelecting.open = true;
    displaySelecting.scrollIntoView({ block: 'nearest' });
  }
  let longPress = 0, pressedLong = false;
  legend.forEach(item => {
    item.addEventListener('contextmenu', event => { event.preventDefault(); chooseSpecies(item); });
    item.addEventListener('pointerdown', event => {
      pressedLong = false;
      if (event.pointerType === 'mouse') return;
      clearTimeout(longPress);
      longPress = setTimeout(() => { pressedLong = true; chooseSpecies(item); }, 500);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) item.addEventListener(type, () => clearTimeout(longPress));
    item.addEventListener('click', event => { if (pressedLong) { event.stopImmediatePropagation(); pressedLong = false; } }, true);  // (no click after it)
  });
  // Display's groups in order (U1): the atoms and their moments, what joins them (bonds, polyhedra), the cells, the
  // symmetry elements (where there is no Symmetry page), the light and fog.
  const elementsGroup = [...display.querySelectorAll(':scope > .side-group')].find(group_ => group_.querySelector('legend')?.textContent === 'Symmetry Elements');
  for (const box of [styleBox, atomsBox, momentsBox, bondsBox, polyhedraBox, cells, elementsGroup, lightingBox, sceneBox]) if (box?.parentNode === display) display.append(box);

  const viewing = section('View');
  // The symmetry axes: the directions of the crystal's (G0's) rotation and rotoinversion axes and mirror normals,
  // u and −u one, as [uvw] in the file's cell; each a button that looks down it and puts it in the Along boxes.
  function symmetryDirections() {  // each operation's axis (a rotation's, a rotoinversion's; a mirror's normal): unit vectors, Cartesian
    const found = [];
    for (const r of data.crystal_rotations ?? []) {
      const det = r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0])
        + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
      const p = r.map(row => row.map(x => Math.sign(det) * x));  // the rotation part
      const cos = (p[0][0] + p[1][1] + p[2][2] - 1) / 2;
      if (cos > 0.999) continue;  // 1 and 1̄
      // P + Pᵀ − 2 cos θ 1 = 2 (1 − cos θ) n nᵀ: its largest column is along the axis n.
      const columns = [0, 1, 2].map(j => new THREE.Vector3(...[0, 1, 2].map(i => p[i][j] + p[j][i] - (i === j ? 2 * cos : 0))));
      found.push(columns.reduce((best, column) => (column.lengthSq() > best.lengthSq() ? column : best)).normalize());
    }
    return found;
  }
  // Simplest first ([100], [010], [001], then [110], [11̄0], ...).
  function simplest(p, q) {
    const key = indices => [indices.reduce((sum, x) => sum + Math.abs(x), 0), ...indices.map(x => -Math.abs(x)), ...indices.map(x => -x)];
    const [kp, kq] = [key(p), key(q)];
    const n = kp.findIndex((x, i) => x !== kq[i]);
    return n === -1 ? 0 : kp[n] - kq[n];
  }
  function symmetryAxes() {
    const found = new Map();
    for (const axis of symmetryDirections()) {
      const f = axis.clone().applyMatrix3(toFractional);
      const largest = Math.max(Math.abs(f.x), Math.abs(f.y), Math.abs(f.z));
      let indices = null;
      for (let k = 1; k <= 12 && !indices; k++) {
        const scaled = [f.x, f.y, f.z].map(x => (k * x) / largest);
        if (scaled.every(x => Math.abs(x - Math.round(x)) < 2e-3)) indices = scaled.map(Math.round);
      }
      if (!indices) continue;
      const divisor = indices.reduce((g, x) => { let [m, n] = [Math.abs(g), Math.abs(x)]; while (n) [m, n] = [n, m % n]; return m; }, 0);
      indices = indices.map(x => x / divisor);
      if (indices.find(x => x !== 0) < 0) indices = indices.map(x => -x);  // u and −u: one direction
      found.set(indices.join(','), indices);
    }
    return [...found.values()].sort(simplest);
  }
  const uvw = numbers(3);
  row(viewing, 'Along [<i>uvw</i>]', control_('span', { className: 'side-inputs' }, [...uvw, action('Go', () => {
    const [u, v, w] = uvw.map(input => readNumber(input.value) || 0);
    if (u || v || w) glide(cartesian([u, v, w]), c);
  })])).classList.add('side-right');
  const hkl = numbers(3);
  row(viewing, 'Normal to (<i>hkl</i>)', control_('span', { className: 'side-inputs' }, [...hkl, action('Go', () => {
    const [h, k, l] = hkl.map(input => readNumber(input.value) || 0);
    if (h || k || l) glide(reciprocal[0].clone().multiplyScalar(h).add(reciprocal[1].clone().multiplyScalar(k)).add(reciprocal[2].clone().multiplyScalar(l)), c);
  })])).classList.add('side-right');
  function rotate(kind, angle) {  // about the screen's vertical, horizontal or viewing axis
    const toward = camera.position.clone().sub(controls.target);
    const upward = camera.up.clone();
    const right = upward.clone().cross(toward).normalize();
    const axis_ = kind === 'roll' ? toward.clone().normalize() : kind === 'yaw' ? upward.clone().normalize() : right;
    const q = new THREE.Quaternion().setFromAxisAngle(axis_, angle);
    const [direction, up_] = [toward.clone().applyQuaternion(q), upward.clone().applyQuaternion(q)];
    glide(direction, up_, 350, controls.target.clone(), { up: up_, distance: toward.length(), zoom: camera.zoom });  // its zoom and centre kept
  }
  const step_ = THREE.MathUtils.degToRad(15);
  // The arrow keys turn the view as the buttons do, and + (=) and − (_) zoom in and out by a fifth; never while typing,
  // nor when a control has taken the key (the light's sphere, a menu, a divider: they had turned the view as well).
  function zoom(factor) {
    moved = true;
    if (camera.isOrthographicCamera) {
      camera.zoom *= factor;
      camera.updateProjectionMatrix();
    } else {
      camera.position.sub(controls.target).divideScalar(factor).add(controls.target);  // nearer, or further
    }
    controls.update();
    render();
  }
  window.addEventListener('keydown', event => {
    const turn = { ArrowLeft: ['yaw', -1], ArrowRight: ['yaw', 1], ArrowUp: ['pitch', -1], ArrowDown: ['pitch', 1] }[event.key];
    const factor = { '+': 1.2, '=': 1.2, '-': 1 / 1.2, '_': 1 / 1.2 }[event.key];
    if ((!turn && !factor) || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable], .side-range-head')) return;
    event.preventDefault();
    if (turn) rotate(turn[0], turn[1] * step_);
    else zoom(factor);
  }, { signal });
  // The turns' icons, drawn as the tools' (the back arrow's arrows; the reset's arc, and its mirror image).
  const TURN = body => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const TURNS = {
    left: TURN('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
    right: TURN('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
    up: TURN('<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>'),
    down: TURN('<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>'),
    anticlockwise: TURN('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'),
    clockwise: TURN('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'),
  };
  // Auto, before the turns: a slow turn about the vertical, on or off.
  const autoButton = action('Auto', () => {
    spin(!spinning);
    autoButton.classList.toggle('active', spinning);
    autoButton.setAttribute('aria-pressed', String(spinning));
  }, 'Turn slowly about the vertical');
  autoButton.setAttribute('aria-pressed', 'false');
  resets.push(() => { autoButton.classList.remove('active'); autoButton.setAttribute('aria-pressed', 'false'); });
  row(viewing, 'Rotate', control_('span', { className: 'side-inputs' }, [control_('span', { className: 'viewer-tools' }, [autoButton]), control_('span', { className: 'viewer-tools turns' }, [
    action(TURNS.left, () => rotate('yaw', -step_), 'Left 15°'), action(TURNS.right, () => rotate('yaw', step_), 'Right 15°'),
    action(TURNS.up, () => rotate('pitch', -step_), 'Up 15°'), action(TURNS.down, () => rotate('pitch', step_), 'Down 15°'),
    action(TURNS.anticlockwise, () => rotate('roll', step_), 'Anticlockwise 15°'), action(TURNS.clockwise, () => rotate('roll', -step_), 'Clockwise 15°'),
  ])])).classList.add('side-right', 'side-nowrap');  // one line, the label giving way
  let spinFrame = null;
  function spin(on) {
    spinning = on;
    controls.autoRotate = on;
    const loop = () => {
      spinFrame = spinning ? requestAnimationFrame(loop) : null;
      if (spinning && !gliding) controls.update();
    };
    if (on && !spinFrame) spinFrame = requestAnimationFrame(loop);
  }
  const axes = symmetryAxes();
  if (axes.length) {  // (in a box of their own, under the controls: the user's)
    const upFor = direction => (Math.abs(direction.clone().normalize().dot(c.clone().normalize())) > 0.99 ? b : c);
    groupBox(viewing, 'Crystal Symmetry Directions').append(control_('div', { className: 'side-axes' }, axes.map(indices => {
      const name = `[${indices.map(x => (x < 0 ? `${-x}\u0304` : `${x}`)).join('')}]`;
      return action(name, () => {
        uvw.forEach((input, n) => { input.value = indices[n]; });
        const direction = cartesian(indices);
        glide(direction, upFor(direction));
      }, `View along ${name}`);
    })));
  }

  const selecting = section('Selection', true, structurePage);
  selecting.classList.add('side-selecting');  // (in a pane of its own: src/ui/panes.js)
  // The mode, in the section's heading at its right: viewer-tools buttons, as Orthographic and Perspective are.
  // (Box, the user's: one drag draws a box, its atoms added to those chosen, then Multi-Select; Shift-drag does the same
  // in any mode)
  const modeButtons = [['default', 'Default'], ['multi', 'Multi-Select'], ['box', 'Box']].map(([mode, name]) => {
    const button = action(name, event => {
      event.preventDefault();  // (which would otherwise fold the section)
      if (selectMode === mode) return;
      selectMode = mode;
      showMode();
      if (mode === 'default' && selection.length > 3) { selection = selection.slice(-3); boxed = false; }  // Default holds three at most
      showSelection();  // the hint for the new mode, or the set as it now is
    });
    button.dataset.mode = mode;
    return button;
  });
  function showMode() {
    for (const button of modeButtons) {
      button.classList.toggle('active', button.dataset.mode === selectMode);
      button.setAttribute('aria-pressed', String(button.dataset.mode === selectMode));
    }
  }
  showMode();
  selecting.querySelector('summary').append(control_('span', { className: 'viewer-tools side-head-tools' }, modeButtons));
  const details = control_('div', { className: 'side-selection' });
  selecting.append(details);
  // The Symmetry page's selection: the chosen atom's symmetry (its site symmetry, Γ_perm with its pictures, its orbit),
  // after the page's facts (placed below, once the operations are in).
  const symmetrySelecting = symmetryPage ? section('Selection', true, symmetryPage) : null;
  symmetrySelecting?.classList.add('side-selecting');
  const symmetryDetails = symmetrySelecting?.appendChild(control_('div', { className: 'side-selection' })) ?? null;
  // The Representations page's: the chosen atom's Γ_perm, Γ_mag and Γ_disp (each part pictured on its orbit), before the
  // multipoles.
  const representationsSelecting = representationsPage ? section('Selection', true, representationsPage) : null;
  representationsSelecting?.classList.add('side-selecting');
  representationsSelecting && representationsPage.prepend(representationsSelecting);
  const representationDetails = representationsSelecting?.appendChild(control_('div', { className: 'side-selection' })) ?? null;
  // A part of Γ_perm, Γ_mag or Γ_disp as the multipoles' are set (2E_{g}).
  const partTex = term => math(options.katex, `${term.copies.length > 1 ? term.copies.length : ''}${mullikenTex(term.tex)}`);
  // A site's own representations (N25, the user's): its multipoles and its levels, each split in its site group, in its
  // local axes (options.siteRepresentations: src/groups/site.js); each part's functions on a card while the pointer is
  // on it (functionTips, as the Multipoles section's). The levels in two cards (the user's): the single group's (the
  // orbitals s, p, d, f, then the integer j after a gap) and the double group's (the half-integer j).
  let siteShown = null;  // (the result the cards show)
  // (a site's axes as the Interactions page writes them: a table, its row the site's)
  const siteAxesHtml = (name, F) => axesTable([{ name, F }], { tex: t => math(options.katex, t), uvw: v => options.interactions?.uvw(v) });
  const siteParts = (parts, hover) => parts.map(({ label, count, symmetric }) => {
    const tex = `${count > 1 ? count : ''}${label}`;
    return `<span class="${hover ? 'part' : 'part-plain'}" data-irrep="${label}">${math(options.katex, symmetric ? `\\boldsymbol{${tex}}` : tex)}</span>`;
  }).join(`<wbr>${math(options.katex, '{}\\oplus{}')}`);
  // Each a table (the user's): its header naming each column, k, j or Term, and the irreps; its cells values alone (1,
  // not k = 1). The cards without repeats (the user's): the harmonics of rank k = 0 to 6, Γ_k^+ and Γ_k^− (even and
  // odd under the inversion, as the Multipoles section names them): Γ_k^+ the multipoles a J multiplet carries (an
  // integer j's level splits as Γ_j^+ does, so the integer j are theirs) and the orbitals s and d, Γ_k^− the orbitals p
  // and f (the orbitals' card was these again); the half-integer j (the double group's); the ion's ground term, where
  // known.
  function siteCards(own, name, key) {  // (key: the site's group's on the tables' face, site-<its orbit>)
    const tex = t => math(options.katex, t);
    const aside = `<span class="muted">${pointGroupHtml(options.katex, own.group)}</span>`;
    const row = (attributes, first, parts, hover) => `<tr ${attributes}><th>${first}</th><td>${siteParts(parts, hover)}</td></tr>`;
    const irreps = (first, body) => `<table class="side-table site-rows"><thead><tr><th>${first}</th><th>Irreps</th></tr></thead><tbody>${body}</tbody></table>`;
    const levels = list => list.map(level => row(`data-level="${level.key}"`,
      level.key.startsWith('j') ? tex(level.tex.replace(/^j = /, '')) : tex(level.tex), level.parts, Boolean(level.functions))).join('');
    const ranks = own.ranks.map(({ k, plus, minus }) => `<tr data-k="${k}"><th>${tex(`${k}`)}</th>`
      + `<td data-parity="+">${siteParts(plus.parts, Boolean(plus.functions))}</td><td data-parity="-">${siteParts(minus.parts, Boolean(minus.functions))}</td></tr>`).join('');
    const halves = own.levels.filter(l => l.key.startsWith('j') && l.double);
    const term = own.levels.filter(l => l.key === 'term');
    // The site group's character table, and the crystal's irreps as its (src/ui/charactertables.js); their buttons the
    // tables' face's, at this site's group.
    const tables = [];
    try {
      if (!siteTables.has(own)) siteTables.set(own, tableFor(own.pointGroup));
      const H = siteTables.get(own), G = options.crystalTable?.() ?? null;
      if (H) tables.push(card('Character Table', characterTableHtml(H, { katex: options.katex, group: own.group, key }), aside));
      const rows = H && G ? restriction(G, H, own.axes) : null;
      if (rows) tables.push(card('Correlation Table', correlationHtml(rows, { katex: options.katex, key }), correlationGroups(options.pointGroup, own.group, { katex: options.katex })));
    } catch (error) {
      console.error(error);
    }
    return [
      card('Site Multipoles', siteAxesHtml(name, own.axes)
        + `<table class="side-table site-rows site-ranks"><thead><tr><th>${tex('k')}</th><th>${tex('\\Gamma_k^+')}</th><th>${tex('\\Gamma_k^-')}</th></tr></thead><tbody>${ranks}</tbody></table>`, aside),
      card('Half-Integer <i>j</i>', irreps(tex('j'), levels(halves)), aside),
      ...(term.length ? [card('Ground Term', irreps('Term', levels(term)), aside)] : []),
      ...tables,
    ];
  }
  const siteTables = new WeakMap();  // (each site result's table)
  if (representationDetails) characterTableEvents(representationDetails, { katex: options.katex });
  if (representationDetails) functionTips(representationDetails, {
    selector: '.site-rows .part',
    katex: options.katex,
    content: part => {
      const row = part.closest('tr');
      if (!siteShown || !row) return null;
      if (row.dataset.k) {
        const k = Number(row.dataset.k), parity = part.closest('td')?.dataset.parity;
        const copies = siteShown.ranks[k]?.[parity === '+' ? 'plus' : 'minus'].functions?.[part.dataset.irrep];
        const name = k ? MULTIPOLE_NAMES[k - 1] : 'Scalar';
        return copies ? { irrep: part.dataset.irrep, about: [name, `\\Gamma_${k}^${parity}`], copies: functionLines(copies, k) } : null;
      }
      const level = siteShown.levels.find(l => l.key === row.dataset.level), copies = level?.functions?.[part.dataset.irrep];
      return copies ? { irrep: part.dataset.irrep, about: [`${level.key} Orbitals`], copies: functionLines(copies, { s: 0, p: 1, d: 2, f: 3 }[level.key]) } : null;
    },
  });
  // A change made keeping an element where it is on the screen (the user's: a part or a row clicked in a table, the cards
  // it brings into the Selection above not to move it): its scrolling ancestor scrolled by as much as the change moved
  // it, with room made at its foot (a spacer, as tall as it must be) where its content ends too soon for that.
  function keepingPlace(element, change) {
    const before = element.getBoundingClientRect().top;
    let box = element.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const spacer = box ? box.querySelector(':scope > .side-spacer') ?? box.appendChild(control_('div', { className: 'side-spacer' })) : null;
    if (spacer) spacer.style.height = '0px';
    change();
    const moved = element.getBoundingClientRect().top - before;
    if (!box) { window.scrollBy(0, moved); return; }
    const target = box.scrollTop + moved, most = box.scrollHeight - box.clientHeight;
    if (target > most) spacer.style.height = `${Math.ceil(target - most)}px`;
    box.scrollTop = target;
  }
  // Γ_perm, Γ_mag and Γ_disp for each Wyckoff orbit (the user's: the same for every atom of one), in one section, each
  // in a box of its own (the user's: one table was too wide, two sections too many): each orbit's element, its Wyckoff
  // position and its parts; each head its definition (Γ_mag = Γ_1^+ ⊗ Γ_perm). A part clicked pictures itself on its
  // orbit as the atom card's do, an atom of the orbit chosen (the one chosen, if it is of it); clicked again, its next
  // copy, then none. The table stays where it is on the screen (keepingPlace). Orbits of one species on one Wyckoff
  // position with the same parts are one row, "C × 30" (the user's: an organic's hundred rows alike, caffeine–gallic
  // acid's), its site a menu of them (C1, C2, …: the user's), the one chosen there the one its parts are pictured on,
  // and chosen with it; an atom chosen in the view, its row's menu set to it.
  if (representationsPage && data.site_info) {
    const firsts = [...new Set(data.site_info.map(info => info[2]))];
    const listOf = (orbit, kind) => partsOfKind(kind)?.[String(orbit)] ?? null;
    const orbitsSection = section('Wyckoff Orbits', true, representationsPage);
    if (options.pointGroup) orbitsSection.querySelector('summary').insertAdjacentHTML('beforeend', ` <span class="sym-whose">${pointGroupHtml(options.katex, options.pointGroup)}</span>`);
    representationsSelecting.after(orbitsSection);
    // (each head its definition, the user's: Γ_mag = Γ_1^+ ⊗ Γ_perm, Γ_disp = Γ_1^− ⊗ Γ_perm)
    for (const [kind, title, head] of [['perm', 'Permutation Representations', math(options.katex, '\\Gamma_{\\rm perm}')],
      ['mag', 'Magnetic Representations', math(options.katex, '\\Gamma_{\\rm mag} = \\Gamma_1^+ \\otimes \\Gamma_{\\rm perm}')],
      ['disp', 'Displacement Representations', math(options.katex, '\\Gamma_{\\rm disp} = \\Gamma_1^- \\otimes \\Gamma_{\\rm perm}')]]) {
      const alike = new Map();  // species, Wyckoff letter and parts -> its orbits
      for (const orbit of firsts.filter(orbit => listOf(orbit, kind)?.length)) {
        const key = `${data.sites[orbit][0]}|${data.site_info[orbit][1]}|${listOf(orbit, kind).map(partTex).join('+')}`;
        if (!alike.has(key)) alike.set(key, []);
        alike.get(key).push(orbit);
      }
      const rows = [...alike.values()].map(orbits => {
        const orbit = orbits[0], info = data.site_info[orbit], species = data.sites[orbit][0];
        const parts = listOf(orbit, kind).map((term, t) => `<button type="button" class="perm-part" data-kind="${kind}" data-part="${t}" data-orbits="${orbits.join(' ')}"`
          + ` aria-pressed="false">${partTex(term)}</button>`).join(`<wbr>${math(options.katex, '{}\\oplus{}')}`);
        // (a shared site's name cut short, its main element then …, the whole in its card: the Structure page's tables')
        const site = orbits.length > 1 ? `<td><span class="orbit-pick"></span> × ${orbits.length}</td>` : siteNameCell(data.species[species], data.labels[species]);
        return `<tr data-orbits="${orbits.join(' ')}" data-chosen="${orbit}">${site}<td>${info[1]}</td><td>${parts}</td></tr>`;
      });
      if (!rows.length) continue;
      const box = groupBox(orbitsSection, title);
      box.append(control_('div', { innerHTML: `<table class="side-table orbit-table fits"><thead><tr><th>Site</th><th>Wyckoff</th><th>${head}</th></tr></thead>`
        + `<tbody>${rows.join('')}</tbody></table>` }));
      for (const pick of box.querySelectorAll('.orbit-pick')) {
        const tr = pick.closest('tr'), orbits = tr.dataset.orbits.split(' ').map(Number);
        const plain = html => Object.assign(document.createElement('span'), { innerHTML: html }).textContent;
        const menu = dropdown(orbits.map(orbit => [orbit, plain(siteName(orbit, false))]), orbits[0], 'Site');
        menu.classList.add('orbit-menu');
        pick.replaceWith(menu);
        orbitMenus.push({ tr, menu, orbits });
        menu.addEventListener('change', () => {
          const orbit = Number(menu.value), atom = atoms.find(each => each.site.info?.[2] === orbit);
          tr.dataset.chosen = String(orbit);
          if (!atom) return;
          // (a part of this row pictured: on the copy chosen now; another row's: put away)
          if (irrepShown && !tr.querySelector('.perm-part.active')) irrepShown = null;
          if (irrepShown) irrepShown = { ...irrepShown, copy: 0 };
          keepingPlace(menu, () => {
            selection = [keyOf(atom)];
            orbitShown = true;
            showSelection();
          });
        });
      }
      box.addEventListener('click', event => {
        const button = event.target instanceof Element ? event.target.closest('.perm-part[data-orbits]') : null;
        if (!button) return;
        const orbits = button.dataset.orbits.split(' ').map(Number), part = Number(button.dataset.part), kind = button.dataset.kind;
        const current = selection.length === 1 ? findAtom(selection[0]) : null;
        const chosen = Number(button.closest('tr').dataset.chosen ?? orbits[0]);
        const atom = orbits.includes(current?.site.info?.[2]) ? current : atoms.find(each => each.site.info?.[2] === chosen);
        if (!atom) return;
        const orbit = atom.site.info[2];
        const term = listOf(orbit, kind)?.[part];
        const count = term ? (vectorial(kind) ? term.copies.length * term.dimension : term.copies.length) : 1;
        const same = atom === current && irrepShown?.kind === kind && irrepShown?.part === part;
        irrepShown = !same ? { kind, part, copy: 0 } : irrepShown.copy + 1 < count ? { kind, part, copy: irrepShown.copy + 1 } : null;
        keepingPlace(button, () => {
          selection = [keyOf(atom)];
          orbitShown = true;
          showSelection();
        });
      });
    }
    if (!orbitsSection.querySelector('.side-group')) orbitsSection.remove();  // (no orbit with either)
    orbitParts = [...representationsPage.querySelectorAll('.orbit-table .perm-part')];
  }
  const fmt = (values, digits) => `(${values.map(v => number(v, digits)).join(', ')})`;
  // A site's Wyckoff label as its orbit's switch (the cards' heads): grey, bold while the orbit is shown.
  // (whose it is, in its title: the crystal's space group's, in the crystal's setting, whichever group the Symmetry
  // page works in; a magnetic group's operations beside it are in the file's BNS setting, the spin group's in its
  // symbol's: SETTINGS.md)
  const ofCrystal = `in the crystal\u2019s space group${data.symmetries?.crystal?.title ? `, ${escapeHtml(data.symmetries.crystal.title.replace(/_/g, ''))}` : ''}`;
  const wyckoffToggle = (label, shown = orbitShown) => `<button type="button" class="wyckoff-toggle${shown ? ' active' : ''}" aria-pressed="${shown}" title="The Wyckoff position ${ofCrystal}: its orbit">${label}</button>`;
  // A site's label as the cards write it, in bold, its number after its name (Mn1, F2_3), or without the number
  // (the hover's card on the page).
  // The permutation representation of the site's orbit in G0, Γ_perm (web.viewer3d._permutation_representations):
  // a section of its own at the end of the hover's card; a card of its own after the selection's others.
  const permutationSection = atom => {  // (its parts set as the multipoles' are, where they are known)
    if (!atom.site.info?.[5]) return '';
    const parts = data.permutations?.[String(atom.site.info[2])];
    const written_ = parts?.length ? parts.map(partTex).join(`<wbr>${math(options.katex, '{}\\oplus{}')}`) : atom.site.info[5];
    return `<table class="side-kv tip-permutation"><tr><th>Γ<sub>perm</sub></th><td>${written_}</td></tr></table>`;
  };
  function nameOf(atom, numbered = true) {  // Co1 (siteName), or the species alone
    return numbered ? siteName(atom.site.index) : `<b>${speciesLabels[atom.species]}</b>`;
  }
  // Each atom chosen as a card: its site, coordinates and moment, and its coordination as a table; two or
  // three atoms as one card with their distances and the angle at the middle one.
  const NOUNS = {
    octahedral: 'Octahedron', tetrahedral: 'Tetrahedron', 'trigonal prismatic': 'Trigonal Prism', 'square planar': 'Square',
    'trigonal planar': 'Triangle', 'trigonal pyramidal': 'Trigonal Pyramid', 'square pyramidal': 'Square Pyramid',
    'trigonal bipyramidal': 'Trigonal Bipyramid',
  };
  // A site's symmetry by both names, the notation switch's first (the oriented symbol m.mm, the Schoenflies D2h).
  const orientedHtml = symbol => symbol.replace(/-(\d)/g, '$1\u0304').replace(/[a-z]+/g, letters => `<i>${letters}</i>`);
  const schoenfliesHtml = name => `<i>${name[0]}</i>${name.length > 1 ? `<sub>${name.slice(1)}</sub>` : ''}`;
  function siteSymmetry([, , , oriented, schoenflies]) {
    if (!oriented) return '';
    const i = orientedHtml(oriented);
    if (!schoenflies) return i;
    const s = schoenfliesHtml(schoenflies);
    return `<span class="nt-s">${s} (${i})</span><span class="nt-i">${i} (${s})</span>`;
  }
  const card = (head, body, aside = '') => `<div class="side-card"><div class="side-card-head"><span>${head}</span>${aside}</div>${body}</div>`;
  const table = rows => `<table class="side-kv">${rows.map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`).join('')}</table>`;
  // Standard uncertainties (A12), where the file writes any: a distance's or an angle's from its atoms' rows and the
  // cell's (src/analysis/uncertainty.js), written as CIFs write them, 2.037(5); else the value to `decimals`.
  // members: [{ site, position }] (Cartesian), two for a distance, three for an angle.
  function sigmaOf(members) {
    const known = data.uncertainties;
    if (!known) return 0;
    return uncertaintyOf(known, members.map(({ site, position }) => {
      const [row, R] = known.sites[site.index];
      return { row, R, f: position.clone().applyMatrix3(toFractional).toArray() };
    }));
  }
  const measured = (value, members, decimals) => written(value, sigmaOf(members)) ?? value.toFixed(decimals);
  // A centre's polyhedron measured (src/analysis/polyhedra.js), and its bond-valence sum over the ligands within Cutoff,
  // with the valence it takes: the file's, or the one whose sum comes nearest it (marked so).
  const superscript = v => `<sup>${Math.abs(v) === 1 ? '' : Math.abs(v)}${v > 0 ? '+' : '−'}</sup>`;
  // A polyhedron's shape (A11): the ideal shapes nearest it by continuous shape measure, once for each site (shapeCache).
  // The nearest named, and after "or", faded, any other about as near (the user's); each one's S in its tooltip (the
  // user's: no scores on the card). Near alike: √S is a distance in shape
  // space (S its square, × 100; arcsin(√S/10) the arc on the shape sphere), and the two are near alike when their √S
  // differ by at most CLOSE_SHAPE, about 3° of arc. Baddeleyite's ZrO₇: the capped octahedron 3.04 and the capped
  // trigonal prism 3.54 (√S 1.74, 1.88), not the pentagonal bipyramid 5.74 (2.40); MnF₂'s MnF₆: the octahedron 0.69
  // alone (the trigonal prism 15.94).
  const CLOSE_SHAPE = 0.5;
  function shapesOf(atom) {
    if (!shapeCache.has(atom.site.index)) shapeCache.set(atom.site.index, shapeMeasures(atom.neighbours.map(({ point }) => point.clone().sub(atom.position).toArray())));
    return shapeCache.get(atom.site.index);
  }
  function polyhedronTable(atom) {
    const measures = polyhedronMeasures(atom.neighbours.map(({ point }) => point.clone().sub(atom.position).toArray()));
    if (!measures) return '';
    const rows = [];
    const shapes = shapesOf(atom);
    if (shapes) {  // the nearest; after it, "or" any other as near (CLOSE_SHAPE), faded; each one's S on hover
      const S = shape => (shape.S < 0.005 ? '0' : shape.S.toFixed(2));
      const named = shape => `<span class="shape-name" title="Continuous shape measure S = ${S(shape)} (0 for the ideal shape)">${shape.name}</span>`;
      const near = shapes.slice(1).filter(shape => Math.sqrt(shape.S) - Math.sqrt(shapes[0].S) <= CLOSE_SHAPE);
      rows.push(['Shape', named(shapes[0]) + (near.length ? ` <span class="muted">${near.map(shape => `or ${named(shape)}`).join(' ')}</span>` : '')]);
    }
    if (measures.volume) rows.push(['Volume', `${measures.volume.toFixed(3)} Å<sup>3</sup>`]);
    rows.push(['Distortion Index', measures.distortion.toFixed(5)]);
    if (measures.elongation) rows.push(['Quadratic Elongation', measures.elongation.toFixed(4)], ['Angle Variance', `${measures.variance.toFixed(2)}°<sup>2</sup>`]);
    rows.push(['ECoN', measures.econ.toFixed(3)]);
    const [element] = elementsOf(data.species[atom.species]);
    const single = species => elementsOf(data.species[species]).length === 1;
    if (single(atom.species) && atom.site.reached.every(({ ligand }) => single(ligand.species))) {
      const bonds = atom.site.reached.map(({ distance, ligand }) => ({ element: elementsOf(data.species[ligand.species])[0], valence: ligand.oxidation, distance }));
      const found = bondValenceSum(element, atom.site.oxidation, bonds);
      const title = found?.inferred ? ' title="The file gives no valence: the one whose sum is nearest it"' : '';
      if (found) rows.push(['Bond Valence Sum', `${found.sum.toFixed(3)} <span class="muted"${title}>(${element}${superscript(found.valence)})</span>`]);
    }
    return table(rows);
  }
  // The operations of the group shown (the Symmetry page's Group switch) that keep a chosen atom (N18: its site's) or
  // a chosen pair (the bond's own symmetry, the user's, in place of N1's operations taking the one onto the other):
  // each point operation with each of the group's listed translations, x -> W x + τ, and a lattice vector L that
  // takes the first atom onto one of the chosen, the rest then each onto one; each with how it permutes them ([0, 1]
  // fixing a bond's ends, [1, 0] swapping them). Listed in the Symmetry Operations section in place of the group's
  // (showLocal). MnF₂'s corner Mn and its centre one: the identity and the diagonal mirror, primed in the magnetic group.
  let localOperations = [], localAtoms = [];
  let showLocal = () => {}, chooseLocal = () => {};  // (set with the Symmetry Operations section)
  let localChosen = null;  // the local operation chosen (an index into localOperations), or null
  // A group's translations, every one modulo the file's lattice, each { tau (Cartesian), primed, u (its U) }: its listed
  // ones (the conventional cell's edges and its centrings, an anti-centring primed, U = −1; a spin group's each with its
  // own U) added up until none is new. (In a supercell, a
  // magnetic one (MnO's), an operation keeping an atom or a bond may need a sum of them: one at a time, MnO's nearest bond
  // kept 4 of its 8 operations, and its Mn 1 of its magnetic group's 2.) Kept for each group.
  const translationSets = new Map();
  function translationsOf(symmetry) {
    if (translationSets.has(symmetry)) return translationSets.get(symmetry);
    const ops = symmetry.operations;
    const generators = (symmetry.translations ?? []).map(i => ({ tau: ops[i][1], primed: Boolean(symmetry.names[i]?.primed), u: ops[i][2] }));
    const keyOf = tau => new THREE.Vector3(...tau).applyMatrix3(toFractional).toArray()
      .map(v => { const w = v - Math.floor(v + 1e-5); return (Math.abs(w) < 1e-5 ? 0 : w).toFixed(4); }).join();
    const all = [{ tau: [0, 0, 0], primed: false, u: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }], seen = new Set([keyOf([0, 0, 0])]);
    for (let n = 0; n < all.length && all.length < 5000; n++) {
      for (const g of generators) {
        const sum = { tau: add3(all[n].tau, g.tau), primed: all[n].primed !== g.primed, u: la_.mul(g.u, all[n].u) };
        if (!seen.has(keyOf(sum.tau))) { seen.add(keyOf(sum.tau)); all.push(sum); }
      }
    }
    translationSets.set(symmetry, all);
    return all;
  }
  function keeping(members, symmetry = data.symmetries?.[regime]) {
    const found = [];
    if (!symmetry) return found;
    const ops = symmetry.operations, shifts = translationsOf(symmetry);
    const points = members.map(atom => atom.position.toArray());
    const near = (p, q) => p.every((x, k) => Math.abs(x - q[k]) < 1e-3);
    const lattice = v => new THREE.Vector3(...v).applyMatrix3(toFractional).toArray().every(x => Math.abs(x - Math.round(x)) < 1e-3);
    for (const p of symmetry.points ?? ops.map((_, i) => i)) for (const s of shifts) {
      const [W, tau, U, t] = ops[p];
      const plus = s.tau;
      const shift = add3(tau, plus);
      for (const onto of points) {
        const L = sub3(onto, add3(apply3(W, points[0]), shift));
        if (!lattice(L)) continue;
        const permutation = points.map(x => { const image = add3(apply3(W, x), add3(shift, L)); return points.findIndex(y => near(image, y)); });
        if (permutation.some(i => i < 0) || new Set(permutation).size !== points.length) continue;
        // (after its translation's U: an anti-translation's −1, its moments' turn reversed and the operation primed; a
        // spin translation's own, the operation's U named again)
        const exact = [W, add3(shift, L), la_.mul(s.u, U), add3(add3(t, plus), L)];
        const same = op => op[0].every((row, r) => row.every((x, c) => Math.abs(x - W[r][c]) < 1e-4)) && near(op[1], exact[1]);
        if (found.some(({ exact: op }) => same(op))) continue;
        const spun = symmetry.names[p].u ? spinPartNames(exact[2], la_.transpose(symmetry.lattice), { orthogonal: symmetry.orthogonal }) : null;
        const name = spun ? { ...symmetry.names[p], u: { s: spun.schoenflies, i: spun.international },
          spun: !exact[2].every((row, r) => row.every((x, c) => Math.abs(x - (r === c ? 1 : 0)) < 1e-6)) }
          : s.primed ? { ...symmetry.names[p], primed: !symmetry.names[p].primed } : symmetry.names[p];
        found.push({ exact, name, t: exact[3], permutation });
      }
    }
    return found;
  }
  // A pair on the Structure page (the user's), each thing in a card of its own, titled: under its distance, the vector
  // from the first to the second (as fractions of the cell, in Å, and as a direction [uvw] where it is one of the
  // lattice's: small whole numbers); then its Neighbour Shell (the n-th distance at which the first has the second's
  // species, how many there, and the next); where both centre polyhedra, the Shared Polyhedra (a corner, an edge or a
  // face: their ligands in common) with the angle at each shared ligand and its two lengths (the superexchange path's);
  // where one is the other's ligand, its Bond Valence (as the centre's polyhedron card's sum has it); and, both
  // magnetic and not collinear, their Vector Chirality, in the order chosen. Three magnetic atoms not coplanar: their
  // Scalar Chirality.
  const ordinal = n => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
  const moment_ = atom => (atom.magnetic && atom.moment.lengthSq() > 1e-12 ? atom.moment : null);
  function pairVector(A, B) {
    const rows = [];
    const [fA, fB] = [A, B].map(atom => atom.position.clone().applyMatrix3(toFractional));
    const df = fB.clone().sub(fA), dc = B.position.clone().sub(A.position);
    const largest = Math.max(...df.toArray().map(Math.abs));
    for (let k = 1; k <= 12 && largest > 1e-6; k++) {
      const scaled = df.toArray().map(x => (k * x) / largest);
      if (!scaled.every(x => Math.abs(x - Math.round(x)) < 2e-3)) continue;
      let uvw = scaled.map(Math.round);
      const divisor = uvw.reduce((g, x) => { let [m, n] = [Math.abs(g), Math.abs(x)]; while (n) [m, n] = [n, m % n]; return m; }, 0);
      uvw = uvw.map(x => x / divisor);
      rows.push(['Direction', `[${uvw.map(x => (x < 0 ? `${-x}̄` : `${x}`)).join('')}]`]);
      break;
    }
    rows.push(['Fractional', fmt(df.toArray(), 4)], ['Cartesian', `${fmt(dc.toArray(), 3)} Å`]);
    return rows;
  }
  function pairCards(A, B) {
    const cards = [], tex = t => math(options.katex, t);
    const pair = `<span class="muted">${speciesLabels[A.species]}–${speciesLabels[B.species]}</span>`;
    const distance = A.position.distanceTo(B.position);
    const shells = shellsOf(neighboursOf(A, Math.max(distance + 3, 1.8 * distance)).filter(item => item.species === B.species));  // (far enough for the next)
    const n = shells.findIndex(shell => Math.abs(shell.distance - distance) < 0.002);
    if (n >= 0) {
      const rows = [['Order', ordinal(n + 1)], ['Count', `${shells[n].count} <span class="muted">about ${nameOf(A)}</span>`]];
      if (shells[n + 1]) rows.push(['Next', `${number(shells[n + 1].distance, 3)} Å`]);
      cards.push(card('Neighbour Shell', table(rows), pair));
    }
    const shared = A.centre && B.centre && A.neighbours.length >= 2 && B.neighbours.length >= 2
      ? A.neighbours.filter(nA => B.neighbours.some(nB => nB.point.distanceTo(nA.point) < 1e-3)) : [];
    if (shared.length) {  // (none shared, no card: the user's)
      const kind = ['None', 'Corner', 'Edge'][shared.length] ?? 'Face';
      const rows = shared.map(({ ligand, point }) => {
        const angle = THREE.MathUtils.radToDeg(A.position.clone().sub(point).angleTo(B.position.clone().sub(point)));
        return `<tr><td>${speciesLabels[ligand.species]}</td><td class="r">${number(angle, 2)}°</td><td class="r">${number(A.position.distanceTo(point), 3)}, ${number(B.position.distanceTo(point), 3)} Å</td></tr>`;
      });
      const X = shared.length ? speciesLabels[shared[0].ligand.species] : 'X';
      const body = `<table class="side-table rows-table"><thead><tr><th>Ligand</th><th class="r">${speciesLabels[A.species]}–${X}–${speciesLabels[B.species]}</th><th class="r">Lengths</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
      cards.push(card('Shared Polyhedra', body, `<span class="muted">${kind}</span>`));
    }
    const [centre, ligand] = A.centre && A.neighbours.some(nA => nA.point.distanceTo(B.position) < 1e-3) ? [A, B]
      : B.centre && B.neighbours.some(nB => nB.point.distanceTo(A.position) < 1e-3) ? [B, A] : [null, null];
    if (centre) {
      const element = elementsOf(data.species[centre.species])[0];
      const bonds = centre.site.reached.map(({ distance: d_, ligand: l }) => ({ element: elementsOf(data.species[l.species])[0], valence: l.oxidation, distance: d_ }));
      const found = bondValenceSum(element, centre.site.oxidation, bonds);
      const anion = elementsOf(data.species[ligand.species])[0];
      const p_ = found && (bondParameters(element, found.valence, anion, ligand.site.oxidation ?? undefined) ?? bondParameters(element, found.valence, anion));
      if (p_) {
        cards.push(card('Bond Valence', table([
          [tex('s = e^{(R_0 - R)/b}'), number(Math.exp((p_.R0 - distance) / p_.B), 3)],
          [`${tex('R_0')}, ${tex('b')}`, `${number(p_.R0, 3)}, ${number(p_.B, 3)} Å`],
          ['Sum', `${found.sum.toFixed(3)} <span class="muted">(${element}${superscript(found.valence)})</span>`],
        ]), pair));
      }
    }
    const [mA, mB] = [A, B].map(moment_);
    const chi = mA && mB ? mA.clone().cross(mB) : null;
    if (chi && chi.length() > 1e-6 * mA.length() * mB.length()) {  // (collinear, none: the user's)
      cards.push(card('Vector Chirality', table([
        [tex('\\boldsymbol{\\chi} = \\boldsymbol{m}_1 \\times \\boldsymbol{m}_2'), `${fmt(chi.toArray(), 2)} μ<sub>B</sub><sup>2</sup>`],
        [tex('|\\boldsymbol{\\chi}|'), `${number(chi.length(), 2)} μ<sub>B</sub><sup>2</sup>`],
        ['Angle', `${number(THREE.MathUtils.radToDeg(mA.angleTo(mB)), 2)}°`],
      ]), `<span class="muted">1 ${nameOf(A)}, 2 ${nameOf(B)}</span>`));
    }
    return cards;
  }
  // Three magnetic atoms (the user's), in the order chosen: χ = m₁ · (m₂ × m₃), how far the three moments are from
  // lying in one plane (0 when they do), its sign their handedness; the same of their directions, between −1 and 1;
  // the solid angle Ω they span on the unit sphere (Oosterom and Strackee: tan(Ω/2) = n̂₁ · (n̂₂ × n̂₃) / (1 + n̂₁ · n̂₂
  // + n̂₂ · n̂₃ + n̂₃ · n̂₁)), the Berry phase a spin carried round them gathers; and the angles between them.
  function scalarChirality(chosen) {
    const moments = chosen.map(moment_);
    if (moments.some(m => !m)) return [];
    const tex = t => math(options.katex, t);
    const [m1, m2, m3] = moments, [n1, n2, n3] = moments.map(m => m.clone().normalize());
    const triple = n1.dot(n2.clone().cross(n3));
    if (Math.abs(triple) < 1e-6) return [];  // (coplanar, none: the user's)
    const omega = 2 * Math.atan2(triple, 1 + n1.dot(n2) + n2.dot(n3) + n3.dot(n1));
    const angle = (p, q) => number(THREE.MathUtils.radToDeg(p.angleTo(q)), 2);
    return [card('Scalar Chirality', table([
      [tex('\\chi = \\boldsymbol{m}_1 \\cdot (\\boldsymbol{m}_2 \\times \\boldsymbol{m}_3)'), `${number(m1.dot(m2.clone().cross(m3)), 3)} μ<sub>B</sub><sup>3</sup>`],
      [tex('\\hat{\\boldsymbol{m}}_1 \\cdot (\\hat{\\boldsymbol{m}}_2 \\times \\hat{\\boldsymbol{m}}_3)'), number(triple, 4)],
      [`Solid Angle ${tex('\\Omega')}`, `${number(omega, 4)} sr`],
      ['Angles', `${angle(m1, m2)}°, ${angle(m2, m3)}°, ${angle(m3, m1)}° <span class="muted">(1–2, 2–3, 3–1)</span>`],
    ]), `<span class="muted">${chosen.map((atom, n) => `${n + 1} ${nameOf(atom)}`).join(', ')}</span>`)];
  }
  // An atom's site on the Symmetry page (the user's): its Wyckoff position's coordinates about it and their free
  // parameters, its site symmetry (and an MCIF's magnetic site group, G(H), H its operations without time reversal);
  // then its local axes (the Representations page's, drawn there) and a table of what its symmetry allows in them, by
  // Neumann's principle (src/symmetry/neumann.js), its rows named as the Multipoles section names them: the axial
  // vector first, the magnetization (an MCIF's under its magnetic site group, time reversal and all; else the crystal's
  // site group's), then the polar vector and the quadrupole (traceless); each in its own components, m_x, p_x, Q_xy,
  // named by where each free one first appears. (Local axes: in the crystal's Cartesian frame a trigonal two-fold's
  // quadrupole took √3s.)
  function siteSymmetryCard(atom, symmetry) {
    const tex = t => math(options.katex, t);
    const crystal = data.symmetries?.crystal ?? data.symmetries?.[regime];
    const rows_ = [];
    const M = la_.transpose(data.lattice), inverse = la_.inverse(M);
    const fractional = W => la_.mul(la_.mul(inverse, W), M).map(row => row.map(x => (Math.abs(x - Math.round(x)) < 1e-6 ? Math.round(x) : x)));
    const own = crystal ? keeping([atom], crystal).map(({ exact: [W, w] }) => ({ W: fractional(W), R: W, w: la_.apply(inverse, w) })) : [];
    if (own.length) {
      const { coordinates, free } = coordinateForm(own, atom.position.clone().applyMatrix3(toFractional).toArray());
      const written = ({ terms, constant }) => (terms.length ? linearTex(terms) + (Math.abs(constant) > 1e-9 ? ` + ${fraction(constant)}` : '') : fraction(constant));
      rows_.push(['Coordinates', tex(`(${coordinates.map(written).join(',\\,')})`)]);
      if (free.length) rows_.push(['Parameters', tex(free.map(({ name, value }) => `${name} = ${number(value, 4)}`).join(',\\; '))]);
    }
    if (symmetry) rows_.push(['Site Symmetry', `<span title="Its site symmetry ${ofCrystal}">${symmetry}</span>`]);
    const magnetic = magneticSiteGroup(atom);
    if (magnetic) rows_.push(['Magnetic', magnetic]);
    const allowed = [];
    // (what is allowed none: its zeros, (0, 0, 0) and the zero matrix (the user's), not None)
    const vector = (basis, letter) => {  // (each free component by where it first appears: m_x, p_z)
      const names = basis.map(row => `${letter}_${'xyz'[row.findIndex(x => Math.abs(x) > 1e-9)]}`);
      return tex(basis.length ? `(${[0, 1, 2].map(i => linearTex(basis.map((row, n) => [row[i], names[n]]))).join(',\\,')})` : '(0,\\,0,\\,0)');
    };
    // (each rotation in the local axes: L R Lᵀ, L their rows in the view's frame)
    const site_ = options.siteRepresentations?.(atom.site.index) ?? null;
    const frame = options.interactions?.frame;
    const toView = v => (frame ? [0, 1, 2].map(i => frame[0][i] * v[0] + frame[1][i] * v[1] + frame[2][i] * v[2]) : v);
    const L = site_?.axes ? site_.axes.map(v => { const u = toView(v), n = Math.hypot(...u); return u.map(x => x / n); }) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const local = R => la_.mul(la_.mul(L, R), la_.transpose(L));
    const forms = own.length ? allowedForms(own.map(op => ({ R: local(op.R) }))) : null;
    const magneticOps = data.symmetries?.magnetic ? keeping([atom], data.symmetries.magnetic).map(op => ({ R: local(op.exact[0]), theta: op.name.primed ? -1 : 1 })) : null;
    const axial = magneticOps?.length ? allowedForms(magneticOps).axial : forms?.axial;
    if (axial) allowed.push(['Axial Vector', vector(axial, 'm')]);
    if (forms) {
      allowed.push(['Polar Vector', vector(forms.polar, 'p')]);
      const names = forms.quadrupole.map(row => { const [i, j] = QUADRUPOLE_PAIRS[row.findIndex(x => Math.abs(x) > 1e-9)]; return `Q_{${'xyz'[i]}${'xyz'[j]}}`; });
      allowed.push(['Quadrupole', tex(`\\begin{pmatrix}${[0, 1, 2].map(i => [0, 1, 2].map(j => (forms.quadrupole.length ? linearTex(forms.quadrupoleMatrices.map((m, n) => [m[i][j], names[n]])) : '0')).join(' & ')).join(' \\\\ ')}\\end{pmatrix}`)]);
    }
    const allowedTable = allowed.length ? `<table class="side-table rows-table site-allowed"><thead><tr><th>Multipole</th><th>Allowed</th></tr></thead><tbody>${
      allowed.map(([name, value]) => `<tr><th>${name}</th><td>${value}</td></tr>`).join('')}</tbody></table>` : '';
    const axesHtml = site_?.axes ? siteAxesHtml('', site_.axes) : '';
    return table(rows_) + axesHtml + allowedTable;
  }
  // Two atoms chosen, on the Symmetry page: the pair and its length (its own operations in Symmetry Operations).
  // (and its bond's symmetry, the crystal's point group keeping it, as the Interactions page's bond card gives it; the
  // user's)
  const bondGroupOf = (A, B) => {
    const model = options.interactions;
    if (!model) return null;
    const bond = bondBetween(A, B), key = model.canonical(bond.i, bond.j, bond.shift);
    if (!analysed.has(key)) analysed.set(key, model.analyse(bond));
    return analysed.get(key).group ?? null;
  };
  const pairCard = (A, B) => {
    const rows = [['Distance', `${measured(A.position.distanceTo(B.position), [A, B], 3)} Å`]];
    const group_ = bondGroupOf(A, B);
    if (group_) rows.push(['Symmetry', pointGroupHtml(options.katex, group_)]);  // (the head names the bond)
    return card(`${nameOf(A)} – ${nameOf(B)}`, table(rows));
  };
  // A group's operations, every one modulo the file's lattice: its listed point operations and translations multiplied
  // out until none is new, each { W, tau (Cartesian), primed }. (Its listed translations are generators, the
  // conventional cell's edges and centrings: in a supercell, a magnetic one (MnO's), an operation may need a sum of
  // them, which one at a time misses.) Kept for each group.
  const closures = new Map();
  function closureOf(symmetry) {
    if (closures.has(symmetry)) return closures.get(symmetry);
    const generators = symmetry.operations.map(([W, tau], i) => ({ W, tau, primed: Boolean(symmetry.names[i]?.primed) }));
    const keyOf = ({ W, tau }) => `${W.flat().map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join()}|${new THREE.Vector3(...tau).applyMatrix3(toFractional).toArray()
      .map(v => { const w = v - Math.floor(v + 1e-5); return (Math.abs(w) < 1e-5 ? 0 : w).toFixed(4); }).join()}`;
    const one = { W: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], tau: [0, 0, 0], primed: false };
    const all = [one], seen = new Set([keyOf(one)]);
    for (let n = 0; n < all.length && all.length < 50000; n++) {
      for (const g of generators) {
        const product = { W: la_.mul(g.W, all[n].W), tau: add3(apply3(g.W, all[n].tau), g.tau), primed: g.primed !== all[n].primed };
        const key = keyOf(product);
        if (!seen.has(key)) { seen.add(key); all.push(product); }
      }
    }
    closures.set(symmetry, all);
    return all;
  }
  // The operations of a group that keep a point (Cartesian), each { W, primed }.
  const fixing = (symmetry, point) => closureOf(symmetry).filter(({ W, tau }) => new THREE.Vector3(...sub3(add3(apply3(W, point), tau), point))
    .applyMatrix3(toFractional).toArray().every(v => Math.abs(v - Math.round(v)) < 1e-3));
  // A point's magnetic site group as G(H) (H its operations without time reversal; one name where they are one), or
  // null: an atom's, or a bond's midpoint's ({ position }).
  function magneticSiteGroup(member) {
    if (!data.symmetries?.magnetic) return null;
    const magnetic = fixing(data.symmetries.magnetic, member.position.toArray());
    const G = identifyGroup(magnetic.map(op => op.W)), H = identifyGroup(magnetic.filter(op => !op.primed).map(op => op.W));
    return G && H ? (G.schoenflies === H.schoenflies ? schoenfliesHtml(G.schoenflies) : `${schoenfliesHtml(G.schoenflies)}(${schoenfliesHtml(H.schoenflies)})`) : null;
  }
  // A bond's midpoint on the Symmetry page (the user's): its coordinates (the file's), its Wyckoff position and site
  // symmetry in the crystal's group (Moriya's rules read off them), and, with a magnetic group, its magnetic site group.
  function midpointCard(A, B) {
    const middle = A.position.clone().add(B.position).multiplyScalar(0.5);
    const x = middle.clone().applyMatrix3(toFractional).toArray().map(v => v - Math.floor(v + 1e-6) + 0);
    const found = options.wyckoffAt?.(x) ?? null;
    if (!found) return '';
    const rows = [['Coordinates', math(options.katex, `(${x.map(fraction).join(',\\,')})`)],
      ['Wyckoff', `<span title="Its Wyckoff position ${ofCrystal}">${found.wyckoff}</span>`],
      ['Site Symmetry', `<span title="Its site symmetry ${ofCrystal}">${siteSymmetry([, , , found.oriented, found.group?.schoenflies ?? ''])}</span>`]];
    const magnetic = magneticSiteGroup({ position: middle });
    if (magnetic) rows.push(['Magnetic', magnetic]);
    return card('Midpoint', table(rows));
  }
  // A bond's orbit on the Symmetry page (the user's): the bonds the crystal's group makes of it in the file's cell, and
  // those at each end's atom (as the Interactions page counts them); its name there between spins (J₁, J₃ₐ: by shell,
  // as Sunny names them); and, with a magnetic group, the orbits it splits into, J₁, J₁′, …, each with its count.
  const bondNames = new Map();
  function bondOrbitOf(ends, symmetry) {  // ends: Cartesian; each image once (by its ends' fractions, the lower first)
    const out = new Map();
    if (!symmetry) return out;
    const clean = v => (Math.abs(v) < 5e-4 ? 0 : v);
    const keyOf = (fu, fv) => `${fu.map(v => clean(v - Math.floor(v + 5e-4)).toFixed(3)).join()}|${fv.map((v, k) => clean(v - fu[k]).toFixed(3)).join()}`;
    for (const { W, tau } of closureOf(symmetry)) {
      const [fu, fv] = ends.map(r => new THREE.Vector3(...add3(apply3(W, r), tau)).applyMatrix3(toFractional).toArray());
      const [a, b] = [keyOf(fu, fv), keyOf(fv, fu)];
      if (!out.has(a < b ? a : b)) out.set(a < b ? a : b, a < b ? [fu, fv] : [fv, fu]);
    }
    return out;
  }
  function bondOrbitCard(A, B) {
    const ends = [A.position.toArray(), B.position.toArray()];
    const orbit = bondOrbitOf(ends, data.symmetries?.crystal);
    if (!orbit.size) return '';
    const around = atom => {
      const f = atom.position.clone().applyMatrix3(toFractional).toArray();
      const here = g => g.every((v, k) => Math.abs(v - f[k] - Math.round(v - f[k])) < 1e-3);
      return [...orbit.values()].reduce((sum, [fu, fv]) => sum + here(fu) + here(fv), 0);
    };
    // (its name: the Interactions page's, from the shells of bonds between the spins' sites)
    const model = options.interactions, bond = bondBetween(A, B);
    const key = model?.canonical(bond.i, bond.j, bond.shift);
    if (model && !bondNames.has(key) && spinSites.includes(A.site.index) && spinSites.includes(B.site.index)) {
      let name = null;
      const distance = A.position.distanceTo(B.position);
      for (let count = 6; count <= 48 && name === null; count *= 2) {
        let shells = [];
        try { shells = model.shells(spinSites, count); } catch { break; }
        shells.forEach((shell, s) => shell.orbits.forEach((each, n) => {
          if (each.analysis.orbit.some(m => model.canonical(m.i, m.j, m.shift) === key)) name = `${MATRIX}_{${s + 1}${shell.orbits.length > 1 ? `\\mathrm{${'abcdefghij'[n] ?? n}}` : ''}}`;
        }));
        if (!shells.length || shells.at(-1).distance > distance + 1e-3) break;
      }
      bondNames.set(key, name);
    }
    const name = bondNames.get(key) ?? null;
    const [zA, zB] = [around(A), around(B)];
    const rows = [];
    if (name) rows.push(['Bond', math(options.katex, name)]);
    rows.push(['In the Cell', String(orbit.size)], ['Per Site', zA === zB ? String(zA) : `${zA}, ${zB}`]);
    if (data.symmetries?.magnetic) {  // (the chosen bond's orbit first, unprimed)
      const left = new Map(orbit), pieces = [];
      let start = ends;
      while (left.size) {
        const piece = bondOrbitOf(start, data.symmetries.magnetic);
        let taken = 0;
        for (const k of piece.keys()) taken += left.delete(k);
        if (!taken) break;  // (not to happen: the magnetic group's operations are the crystal's)
        pieces.push(taken);
        const next = left.values().next().value;
        if (next) start = next.map(f => cartesian(f).toArray());
      }
      const primes = n => "'".repeat(n);
      rows.push(['Magnetic', pieces.map((size, n) => (name ? `${math(options.katex, `${name}${primes(n)}`)} (${size})` : String(size))).join(name ? ', ' : ' + ')]);
    }
    return card('Bond Orbit', table(rows));
  }
  // Atoms by distance (A12): those of one species within 0.002 Å of one another one row, nearest first.
  const NEAR = 4;  // Å, the neighbours' reach
  let neighbourRows = [];
  function shellsOf(list) {
    const rows = [];
    for (const item of [...list].sort((p, q) => p.distance - q.distance)) {
      const row = rows.find(r => r.species === item.species && Math.abs(r.distance - item.distance) < 0.002);
      if (row) { row.count += 1; row.members.push(item); } else rows.push({ species: item.species, distance: item.distance, count: 1, members: [item] });
    }
    return rows.sort((p, q) => p.distance - q.distance);
  }
  function neighboursOf(atom, reach) {  // every atom within `reach` of this one: { site, species, position, distance }
    const span = reciprocal.map(r => Math.ceil(reach * r.length()) + 1);
    const found = [];
    for (const site of sites) for (let i = -span[0]; i <= span[0]; i++) for (let j = -span[1]; j <= span[1]; j++) for (let k = -span[2]; k <= span[2]; k++) {
      const position = cartesian([site.frac[0] + i, site.frac[1] + j, site.frac[2] + k]);
      const distance = position.distanceTo(atom.position);
      if (distance > 1e-3 && distance <= reach) found.push({ site, species: site.species, position, distance });
    }
    return found;
  }
  const drawnAt = member => [...atoms, ...extra, ...reachedAtoms].find(other => other.site === member.site && other.position.distanceTo(member.position) < 1e-3) ?? null;
  let lastDescribed = null;  // the last atom chosen, as last described (its site and place)
  function describe(chosen) {
    showLocal(chosen);  // (one atom's or a bond's own operations in Symmetry Operations)
    // (the Display page's Selection, as the choice changes (a rebuild leaves a chip's species): the last two atoms' bond,
    // where a stick joins them; else the last atom's species. Whether they are joined is part of the choice: two atoms
    // given a bond by Add Bonds have their bond's card at once, and their atoms' again once Remove Bonds takes it: the
    // user's, 29 October)
    const placed = atom => `${atom.site.index}:${atom.position.toArray().map(x => x.toFixed(3))}`;
    const [p, q] = chosen.length > 1 ? chosen.slice(-2) : [null, chosen.at(-1)];
    const bondShown = Boolean(p && joined(p, q));
    const last = chosen.length ? `${chosen.slice(-2).map(placed).join('|')}${bondShown ? '|joined' : ''}` : picked?.key ?? null;
    if (last !== lastDescribed) {
      lastDescribed = last;
      displayChosen = picked?.kind === 'bond' ? { pair: picked.item } : picked?.kind === 'polyhedron' ? { species: picked.item.species, atom: picked.item }
        : !q ? null : bondShown ? { pair: [p, q] } : { species: q.species, atom: q };  // (a bond chosen alone: its pair's card; a polyhedron, its centre's)
      showDisplaySelection();
    }
    if (symmetryDetails) symmetryDetails.innerHTML = '<p class="side-hint">Click an atom.</p>';
    if (representationDetails) representationDetails.innerHTML = '<p class="side-hint">Click an atom.</p>';
    if (!chosen.length && picked) {  // (a bond or a polyhedron chosen alone: its card, as the hover's, and Hide)
      const html = picked.kind === 'polyhedron' ? polyhedronTip(picked.item) : picked.kind === 'hbond' ? hbondTip(picked.item)
        : picked.kind === 'contact' ? contactTip(picked.item) : bondTip(picked.item);
      details.innerHTML = `<div class="side-card">${html ?? ''}</div>`;
      const what = picked.kind === 'polyhedron' ? 'polyhedron' : 'bond';
      details.append(control_('div', { className: 'side-actions' }, [action('Hide', hidePicked, `Hide this ${what} alone (Delete)`),
        action('Hide Others', hideOthers, `Hide every atom but this ${what}’s (Shift+Delete)`)]));
      return;
    }
    if (!chosen.length) {
      details.innerHTML = `<p class="side-hint">${selectMode === 'multi' ? 'Click any number of atoms.' : 'Click up to three atoms.'}</p>`;
      return;
    }
    const parts = [], symmetryParts = [], representationParts = [];
    const holder = symmetryDetails ?? details;  // where the atom's symmetry goes: the Symmetry page, where there is one
    const partsHolder = representationDetails ?? holder;  // and its Γ: the Representations page
    if (chosen.length === 1) {
      const atom = chosen[0];
      const f = atom.position.clone().applyMatrix3(toFractional);
      const rows = [['Fractional', fmt([f.x, f.y, f.z], 4)], ['Cartesian', `${fmt(atom.position.toArray(), 3)} Å`]];
      if (atom.magnetic) {
        const m = atom.moment;
        rows.push(['<b><i>m</i></b>', `${fmt([m.x, m.y, m.z], 2)} μ<sub>B</sub>`], ['|<b><i>m</i></b>|', `${number(m.length(), 2)} μ<sub>B</sub>`]);
      }
      const symmetry = atom.site.info ? siteSymmetry(atom.site.info) : '';
      // Its Wyckoff label the switch of its orbit (the user's, in place of Show Orbit: the orbit is the Wyckoff
      // position's), grey, and bold while the orbit is shown.
      const position = atom.site.info?.[1] ? wyckoffToggle(atom.site.info[1]) : '';
      const wyckoff = position ? `<span class="muted">${position}</span>` : '';
      const site = position ? `<span class="muted">${position}${symmetry ? `, ${symmetry}` : ''}</span>` : '';  // Wyckoff position, site symmetry
      parts.push(card(nameOf(atom), table(rows), symmetryDetails ? wyckoff : site));
      if (atom.centre && atom.shape) {
        const formula = environment(atom).split(' ')[0];
        const head = NOUNS[atom.shape] ? `<b>${formula}</b> ${NOUNS[atom.shape]}` : `<b>${formula}</b> <span class="muted">(${atom.shape})</span>`;
        const bonds = shellsOf(atom.neighbours.map(({ ligand, distance, point }) => ({ species: ligand.species, distance, site: ligand, position: point })))
          .map(({ species, distance, count, members }) => `<tr><td>${speciesLabels[species]}${count > 1 ? ` <span class="muted">× ${count}</span>` : ''}</td><td class="r">${measured(distance, [atom, members[0]], 3)} Å</td></tr>`);
        parts.push(card(head, `<table class="side-table"><thead><tr><th>Ligand</th><th class="r">Distance</th></tr></thead><tbody>${bonds.join('')}</tbody></table>${polyhedronTable(atom)}`));
      }
      // Its neighbours within NEAR (A12), each species at each distance one row (F × 4), nearest first; a row clicked
      // chooses the pair (the atom and one of that row's drawn), as two atoms clicked would.
      neighbourRows = shellsOf(neighboursOf(atom, NEAR)).slice(0, 12);
      if (neighbourRows.length) {
        const rows_ = neighbourRows.map(({ species, distance, count, members }, n) => {
          const drawn = members.some(member => drawnAt(member));
          return `<tr data-neighbour="${n}"${drawn ? ' class="pickable"' : ''}><td>${speciesLabels[species]}${count > 1 ? ` <span class="muted">× ${count}</span>` : ''}</td><td class="r">${measured(distance, [atom, members[0]], 3)} Å</td></tr>`;
        });
        parts.push(card('Neighbours', `<table class="side-table neighbour-table"><thead><tr><th>Atom</th><th class="r">Distance</th></tr></thead><tbody>${rows_.join('')}</tbody></table>`,
          `<span class="muted">≤ ${NEAR} Å</span>`));
      }
      // Γ_perm: each part a button that pictures it on the orbit (irrepShown).
      // (and Γ_mag's, N8: each part's functions pictured in turn)
      // (each part set as the multipoles' are: 2E_{g}, in TeX, joined by ⊕)
      const partButtons = (list, kind, html) => (!html ? '' : list ? list.map((term, t) => {
        const active = irrepShown?.kind === kind && irrepShown?.part === t;
        const count = vectorial(kind) ? term.copies.length * term.dimension : term.copies.length;
        const which = active && count > 1 ? ` <span class="muted">${irrepShown.copy + 1}/${count}</span>` : '';
        return `<button type="button" class="perm-part${active ? ' active' : ''}" data-kind="${kind}" data-part="${t}" aria-pressed="${active}">${partTex(term)}${which}</button>`;
      }).join(`<wbr>${math(options.katex, '{}\\oplus{}')}`) : html);
      const perm = partButtons(data.permutations?.[String(atom.site.info?.[2])], 'perm', atom.site.info?.[5]);
      const mag = partButtons(data.magnetic_parts?.[String(atom.site.info?.[2])], 'mag', atom.site.info?.[7]);
      const disp = partButtons(data.displacement_parts?.[String(atom.site.info?.[2])], 'disp', atom.site.info?.[8]);
      if (symmetryDetails && atom.site.info) {  // the Symmetry page's card: its place and site symmetry, what they allow
        symmetryParts.push(card(nameOf(atom), siteSymmetryCard(atom, symmetry), wyckoff));
      }
      if (representationDetails && atom.site.info && (perm || mag || disp)) {  // the Representations page's: Γ_perm, Γ_mag, Γ_disp
        const rows_ = [];
        if (perm) rows_.push(['Γ<sub>perm</sub> (<i>G</i><sub>0</sub>)', `<div class="perm-parts">${perm}</div>`]);
        if (mag) rows_.push(['Γ<sub>mag</sub> (<i>G</i><sub>0</sub>)', `<div class="perm-parts">${mag}</div>`]);
        if (disp) rows_.push(['Γ<sub>disp</sub> (<i>G</i><sub>0</sub>)', `<div class="perm-parts">${disp}</div>`]);
        representationParts.push(card(nameOf(atom), table(rows_), wyckoff));
      } else if (!representationDetails && perm) parts.push(card('Γ<sub>perm</sub> (<i>G</i><sub>0</sub>)', `<div class="perm-parts">${perm}</div>`, `<span class="muted">${atom.site.info[1]}</span>`));
      // (and its own representations, N25)
      const own = representationDetails && atom.site.info ? options.siteRepresentations?.(atom.site.index) ?? null : null;
      if (own) {
        siteShown = own;
        siteAxesShown = [{ atom, axes: own.axes }];
        representationParts.push(...siteCards(own, siteName(atom.site.index, false), `site-${atom.site.info?.[2] ?? atom.site.index}`));
      }
    } else if (boxed) {  // (a box's atoms: how many, of each species; no path through them)
      const counts = data.species.map((_, species) => chosen.filter(atom => atom.species === species).length);
      parts.push(card(`${chosen.length} Atoms`, table(counts.flatMap((count, species) => (count ? [[speciesLabels[species], String(count)]] : [])))));
    } else {
      // The distances along them in order, then the angle at each between two others; numbered from three on.
      const p = chosen.map(atom => atom.position), numbered = chosen.length >= 3;
      const rows = p.slice(1).map((q, n) => [numbered ? `Distance ${n + 1}–${n + 2}` : 'Distance', `${measured(p[n].distanceTo(q), chosen.slice(n, n + 2), 3)} Å`]);
      for (let n = 1; n + 1 < p.length; n++) {
        const angle = THREE.MathUtils.radToDeg(p[n - 1].clone().sub(p[n]).angleTo(p[n + 1].clone().sub(p[n])));
        rows.push([`Angle ${n}–${n + 1}–${n + 2}`, `${measured(angle, chosen.slice(n - 1, n + 2), 2)}°`]);
      }
      if (chosen.length === 2) rows.push(...pairVector(chosen[0], chosen[1]));
      parts.push(card(chosen.map((atom, n) => `${numbered ? `<span class="muted">${n + 1}</span> ` : ''}${nameOf(atom)}`).join(' – '), table(rows)));
      if (chosen.length === 2) parts.push(...pairCards(chosen[0], chosen[1]));
      if (chosen.length === 3) parts.push(...scalarChirality(chosen));
      if (chosen.length === 2 && symmetryDetails) symmetryParts.push(pairCard(chosen[0], chosen[1]), midpointCard(chosen[0], chosen[1]), bondOrbitCard(chosen[0], chosen[1]));
      // A bond on the Representations page (the user's): its symmetry and each end's local axes, a row for each end by
      // its name (which is which), each drawn at its atom.
      if (chosen.length === 2 && representationDetails) {
        const ends = chosen.map(atom => ({ atom, own: atom.site.info ? options.siteRepresentations?.(atom.site.index) ?? null : null }));
        if (ends.every(end => end.own)) {
          const group_ = bondGroupOf(chosen[0], chosen[1]);
          const axes_ = axesTable(ends.map(({ atom, own }) => ({ name: nameOf(atom), F: own.axes })), { tex: t => math(options.katex, t), uvw: v => options.interactions?.uvw(v) });
          representationParts.push(card(chosen.map(atom => nameOf(atom)).join(' – '), (group_ ? table([['Symmetry', pointGroupHtml(options.katex, group_)]]) : '') + axes_));
          siteAxesShown = ends.map(({ atom, own }) => ({ atom, axes: own.axes }));
        }
      }
    }
    details.innerHTML = parts.join('');
    if (symmetryParts.length) symmetryDetails.innerHTML = symmetryParts.join('');
    if (chosen.length === 2 && symmetryDetails) {  // + Add Bonds under the pair's card, as on the Structure page
      symmetryDetails.querySelector('.side-card')?.after(control_('div', { className: 'side-actions' }, [bondsAction(bondBetween(chosen[0], chosen[1]))]));
    }
    if (representationParts.length) representationDetails.innerHTML = representationParts.join('');
    details.querySelectorAll('.neighbour-table tr.pickable').forEach(tr => tr.addEventListener('click', () => {
      const other = neighbourRows[Number(tr.dataset.neighbour)].members.map(drawnAt).find(Boolean);
      if (!other) return;
      selection = [keyOf(chosen[0]), keyOf(other)];
      showSelection();
    }));
    // A part clicked: its picture on the orbit (shown with it); clicked again, its next copy, if it has several, or none.
    partsHolder.querySelectorAll('.perm-part').forEach(button => button.addEventListener('click', () => {
      const part = Number(button.dataset.part), kind = button.dataset.kind ?? 'perm';
      const term = partsOfKind(kind)?.[String(chosen[0].site.info[2])]?.[part];
      const count = term ? (vectorial(kind) ? term.copies.length * term.dimension : term.copies.length) : 1;
      irrepShown = irrepShown?.kind !== kind || irrepShown?.part !== part ? { kind, part, copy: 0 }
        : irrepShown.copy + 1 < count ? { kind, part, copy: irrepShown.copy + 1 } : null;
      if (irrepShown) orbitShown = true;
      showSelection();
    }));
    if (chosen.length === 1 && chosen[0].site.info) {  // the Wyckoff labels of its cards, on every page: its orbit shown or not
      [details, symmetryDetails, representationDetails].forEach(box => box?.querySelectorAll('.wyckoff-toggle').forEach(button => button.addEventListener('click', () => {
        orbitShown = !orbitShown;
        if (!orbitShown) irrepShown = null;
        showSelection();
      })));
    }
    if (chosen.length === 2 && !boxed) {  // the bond's whole class, drawn as a set of the Bonds group: under the pair's card (the user's)
      details.append(control_('div', { className: 'side-actions' }, [bondsAction(bondBetween(chosen[0], chosen[1]))]));  // (after the pair's cards)
    }
    if (chosen.length) {  // (A30: hidden from the view, and the images; Delete, Shift+Delete)
      details.append(control_('div', { className: 'side-actions' }, [action('Hide', hideChosen, 'Hide these atoms (Delete)'), action('Hide Others', hideOthers, 'Hide every other atom (Shift+Delete)')]));
    }
  }
  // The hover's card: one atom's selection card, narrower, and on the page without the site's number. Its site
  // (Wyckoff position and site symmetry), its position r (Cartesian, Å) and moment m (Cartesian, μB) in one frame,
  // |m|, then its coordination in a line.
  function tipCard(atom) {
    const whole = text => `<span class="whole">${text}</span>`;  // (a vector on one line, the card's other values free to wrap)
    const rows = [['<b><i>r</i></b>', whole(`${fmt(atom.position.toArray(), 3)} Å`)]];  // Cartesian, the frame of m
    if (atom.occupancy < 0.995) rows.push(['Occupancy', number(atom.occupancy, 3)]);
    if (atom.magnetic) {
      const m = atom.moment;
      rows.push(['<b><i>m</i></b>', whole(`${fmt([m.x, m.y, m.z], 2)} μ<sub>B</sub>`)], ['|<b><i>m</i></b>|', `${number(m.length(), 2)} μ<sub>B</sub>`]);
    }
    const symmetry = atom.site.info ? siteSymmetry(atom.site.info) : '';
    const site = atom.site.info?.[1] ? `<span class="muted">${atom.site.info[1]}${symmetry ? `, ${symmetry}` : ''}</span>` : '';
    const coordination = atom.centre && atom.shape ? `<div class="tip-environment">${environment(atom)}</div>` : '';
    const numbered = true;
    return `<div class="side-card-head"><span>${nameOf(atom, numbered)}</span>${site}</div>${table(rows)}${coordination}${permutationSection(atom)}`;
  }
  {  // the Structure page's facts and sites, after the selection
    let at = selecting;
    for (const make of options.sections ?? []) { const element = make(); at.after(element); at = element; }
  }
  // A row of the Crystal Sites table clicked (the user's): an atom of that site chosen, its whole orbit shown (as Show
  // Orbit shows it); the same row again, nothing chosen. The row of the orbit shown is marked (siteRows).
  siteRows = [...structurePage.querySelectorAll('.site-table tbody tr[data-site]')];
  siteRows.forEach(tr => tr.addEventListener('click', () => keepingPlace(tr, () => {  // (the table staying where it is)
    const index = Number(tr.dataset.site);
    if (tr.classList.contains('active')) {
      selection = [];
      orbitShown = false;
    } else {
      const atom = atoms.find(each => each.site.index === index) ?? atoms.find(each => each.site.info?.[2] === index);
      if (!atom) return;
      selection = [keyOf(atom)];
      orbitShown = true;
    }
    irrepShown = null;
    showSelection();
  })));


  // Reset All, below the last section: every setting of this page and the switches under the view as they were,
  // nothing selected, and the default view.
  function resetAll() {
    Object.assign(settings, { ...DEFAULTS, bounds: DEFAULTS.bounds.map(r => [...r]), ligands: new Set(DEFAULTS.ligands), centres: new Set(DEFAULTS.centres),
      elements: { ...DEFAULTS.elements }, species: {}, pairs: {}, bondClasses: {}, siteColours: {}, atomColours: {}, classColours: {},
      lightDirection: [...DEFAULTS.lightDirection] });  // (anew: the cards change them in place)
    options.keepClasses?.({});  // (the classes' own looks gone from one's own file too)
    options.keepColours?.({});  // (and its sites', atoms' and sublattices' colours)
    resets.forEach(reset => reset());
    shown.fill('on');
    momentsShown = 'on';
    polyhedraShown = true;
    bondsShown = false;
    showStyle();  // (the style's controls and the legend, as vista's)
    spin(false);
    selection = [];
    orbitShown = false;
    irrepShown = null;
    selectMode = 'default';
    showMode();
    if (numbersInput) numbersInput.disabled = !DEFAULTS.labels;
    showClasses();
    camera = ortho;
    panel.querySelectorAll('[data-projection]').forEach(button => button.classList.toggle('active', button.dataset.projection === 'orthographic'));
    build();
    filter({ instant: true });
    showSelection();
    interactions?.reset();
    glides.reset();
  }
  // Save as Default and Reset All at the sidebar's foot (U4, U11, A3): the display choices (and the image's, and the
  // notation) kept for every later file and visit, by this button alone; and every setting as vista's own, what was
  // saved left as it is (kept again only by Save as Default).
  const keep = action('Save as Default', () => {
    saveDefaults();
    remember('save', saving.choices());
    if (films) remember('film', films.choices());
    remember('turn', turnFilms.choices());
    keepNotation();
    keep.textContent = 'Saved';
    setTimeout(() => { keep.textContent = 'Save as Default'; }, 1200);
  }, 'Start every file with these display choices');
  displayPage.append(control_('div', { className: 'side-foot' }, [keep, action('Reset All', () => { saving.reset(); films?.reset(); turnFilms.reset(); setNotation('international'); resetAll(); }, 'Every setting as it was at first')]));
  bottomSheet(side, { signal });  // (on a phone)

  function copyArrow(shaft, head, n, centre, direction, length, factor, thickness = 1.15, species = null) {  // thicker, to cover the original
    const d = new THREE.Vector3(...direction).multiplyScalar(factor < 0 ? -1 : 1);
    const k = Math.max(Math.abs(factor), 1e-3);
    const turn = new THREE.Quaternion().setFromUnitVectors(up, d);
    const look = species === null ? { head: settings.headScale, length: settings.headLength, shaft: settings.shaftScale } : arrowOf(data.species[species]);  // as the structure's (build)
    const headLength = HEAD * look.head * look.length;
    const [w, h] = [thickness * k * look.shaft, thickness * k * look.head];
    const shaftLength = length - headLength;
    const start = settings.arrowPivot === 'tail' ? centre.clone() : centre.clone().addScaledVector(d, -k * length / 2);
    shaft.setMatrixAt(n, matrix.compose(start.clone().addScaledVector(d, k * shaftLength / 2), turn, new THREE.Vector3(w, k * shaftLength, w)));
    head.setMatrixAt(n, matrix.compose(start.clone().addScaledVector(d, k * (shaftLength + headLength / 2)), turn, new THREE.Vector3(h, k * headLength, h)));
  }
  // The Symmetry page's operations (the markup of find-gamma's report.html, made here): the group switch, the chosen
  // operation's card (its Seitz symbol, R and t apart for the player to tint, and its coordinate triplet), the player,
  // the filters, and each group's operations as buttons (data-regime), after the page's first section.
  if (symmetryPage && Object.values(data.symmetries ?? {}).some(Boolean)) {
    const katex = options.katex ?? null;
    const tex = t => math(katex, t);
    const groups = Object.entries(data.symmetries).filter(([, g]) => g);
    const first = data.symmetries.magnetic ? 'magnetic' : 'crystal';
    // (a spin group's [U‖R|t] and {U‖R|t}, as Find Γ writes them: U before R)
    const seitz = (name, parts = false) => {
      const form = (open, close, r, t, u) => (parts
        ? `${tex(open)}${u ? `<span class="sym-u sym-un">${tex(u)}</span>${tex('\\,\\Vert\\,')}` : ''}<span class="sym-r">${tex(r)}</span>${tex('\\,|\\,')}<span class="sym-t">${tex(t)}</span>${tex(close)}`
        : tex(`${open}${u ? `${u}\\,\\Vert\\,` : ''}${r}\\,|\\,${t}${close}`));
      return `<span class="nt-s">${form('[', ']', name.r.s, name.t.s, name.u?.s)}</span><span class="nt-i">${form('\\{', '\\}', name.r.i, name.t.i, name.u?.i)}</span>`;
    };
    const flags = name => ` data-proper="${name.proper ? 1 : 0}" data-spin="${name.primed || name.spun ? 1 : 0}" data-shift="${name.shift ? 1 : 0}"`;
    // (U as a matrix, its entries as they are: 0, ±1, ±½, ±√3/2, ±1/√2, ±⅓, ±⅔, else to three places)
    const SNAPS = [[0, '0'], [1, '1'], [0.5, '\\tfrac{1}{2}'], [Math.sqrt(3) / 2, '\\tfrac{\\sqrt{3}}{2}'], [Math.SQRT1_2, '\\tfrac{1}{\\sqrt{2}}'],
      [1 / 3, '\\tfrac{1}{3}'], [2 / 3, '\\tfrac{2}{3}']];
    const entryTex = x => {
      const snap = SNAPS.find(([v]) => Math.abs(Math.abs(x) - v) < 2e-4);
      return snap ? (x < 0 && snap[0] ? `-${snap[1]}` : snap[1]) : x.toFixed(3).replace('-', '-');
    };
    const matrixTex = M => `\\begin{pmatrix}${M.map(row => row.map(entryTex).join(' & ')).join(' \\\\ ')}\\end{pmatrix}`;
    // (the filter of U: the magnetic group's primed or not; the spin group's U = 1 or not)
    const spinFilterLabels = key => (key === 'spin' ? [tex('\\mathbf{U} = 1'), tex('\\mathbf{U} \\neq 1')] : ['Unprimed', 'Primed']);
    const opButton = (g, i) => `<button type="button" class="sym-op" data-op="${i}"${flags(g.names[i])}>${seitz(g.names[i])}</button>`;
    const PLAY = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 19 12 6 20 6 4"/></svg>';
    const PAUSE = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';
    const STOP = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/></svg>';
    const RECORD = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/></svg>';
    let html = '';
    // The group the Symmetry page works in (the user's: in the bar, beside the notation, as a setting of the whole page):
    // the crystal's space group or the magnetic group, each named, the word and the symbol one size; gone with the viewer.
    if (groups.length > 1 && document.getElementById('regime')) {
      regimeSwitch = document.getElementById('regime');
      // (the symbols alone on a phone; on the narrowest, Find Γ's MAGNDATA magnet for the magnetic group and the same
      // struck through for the crystal's, the user's: the words and the symbol in its title)
      const MAGNET = '<path d="M2 1.5h4v7a2 2 0 0 0 4 0v-7h4v7a6 6 0 0 1-12 0z"/><path d="M2 1.5h4v3H2zm8 0h4v3h-4z" fill="currentColor"/>';
      const icon = key => `<span class="rg-icon"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true">${MAGNET}${key === 'magnetic' ? '' : '<path d="M1 15 15 1"/>'}</svg></span>`;
      // (the spin group's (SPIN-PLAN.md: "Spin" alone, the user's), its parent group G in its title; its word in the
      // symbol's place, and on the narrowest a moment turning about an axis)
      const SPIN = '<path d="M8 13V3"/><path d="M5.5 5.5 8 3l2.5 2.5"/><path d="M3 9.5a5 2.2 0 0 0 10 0"/><path d="m11.4 10.9 1.6-1.4.3 2"/>';
      regimeSwitch.innerHTML = groups.map(([key, g]) => {
        if (key === 'spin') return `<button type="button" class="top-button${key === first ? ' active' : ''}" data-regime-choice="spin" aria-pressed="${key === first}" title="Spin${g.title ? `, parent group ${escapeHtml(g.title.replace(/_/g, ''))}` : ''}">`
          + `<span class="rg-symbol">Spin</span><span class="rg-icon"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true">${SPIN}</svg></span></button>`;
        const word = key === 'magnetic' ? 'Magnetic' : 'Crystal';
        return `<button type="button" class="top-button${key === first ? ' active' : ''}" data-regime-choice="${key}" aria-pressed="${key === first}" title="${word} ${escapeHtml(g.title.replace(/_/g, ''))}">`
          + `<span class="label-long">${word} </span><span class="rg-symbol">${tex(spaceGroupTex(g.title))}</span>${icon(key)}</button>`;
      }).join('');
      regimeSwitch.hidden = false;
      signal.addEventListener('abort', () => { regimeSwitch.hidden = true; regimeSwitch.replaceChildren(); });
    }
    for (const [key, g] of groups) {
      html += `<div class="sym-chosen" data-regime="${key}" hidden>${g.names.map((name, i) => `<div class="sym-card side-card" data-op="${i}" hidden>`
        + `<div class="side-card-head"><span class="sym-seitz">${seitz(name, true)}</span></div><div class="sym-triplet">${tex(name.triplet)}</div>`
        + `${name.u ? `<div class="sym-matrix">${tex(`\\mathbf{U} = ${matrixTex(g.operations[i][2])}`)}</div>` : ''}</div>`).join('')}</div>`;
    }
    html += '<div class="sym-chosen sym-chosen-local" hidden></div>';  // (showLocal's card, where the list's are)
    // The player (the user's): over the view's lower right while the Symmetry page is shown, with no titles: the
    // speeds, then Play, Pause, Stop, Record (A21: a film of it) and Follow (a switch).
    playerBox = control_('div', { className: 'viewer-player', hidden: true });
    playerBox.innerHTML = '<span class="viewer-tools speeds" role="group" aria-label="Speed"><button type="button" class="side-button" data-speed="0.25">¼×</button>'
      + '<button type="button" class="side-button" data-speed="0.5">½×</button><button type="button" class="side-button active" data-speed="1">1×</button></span>'
      + `<span class="viewer-tools player" role="group" aria-label="Playback"><button type="button" class="side-button" data-play title="Play" aria-label="Play">${PLAY}</button>`
      + `<button type="button" class="side-button" data-pause title="Pause" aria-label="Pause" disabled>${PAUSE}</button><button type="button" class="side-button" data-stop title="Stop" aria-label="Stop" disabled>${STOP}</button>`
      + `<button type="button" class="side-button" data-record title="Record" aria-label="Record">${RECORD}</button>`
      + '<button type="button" class="side-button active" data-follow aria-pressed="true" title="The camera follows the operation">Follow</button></span>';
    stage.append(playerBox);
    filmCard = control_('div', { className: 'viewer-film side-card', hidden: true });
    stage.append(filmCard);
    html += '<div class="sym-filters"><span class="viewer-tools sym-filter" data-key="proper"><button type="button" class="side-button" data-value="1">Proper</button><button type="button" class="side-button" data-value="0">Improper</button></span>'
      + (data.symmetries.magnetic || data.symmetries.spin ? `<span class="viewer-tools sym-filter" data-key="spin"><button type="button" class="side-button" data-value="0">${spinFilterLabels(first)[0]}</button><button type="button" class="side-button" data-value="1">${spinFilterLabels(first)[1]}</button></span>` : '')
      + `<span class="viewer-tools sym-filter" data-key="shift"><button type="button" class="side-button" data-value="0">${tex('\\vec{t} = \\vec{0}')}</button><button type="button" class="side-button" data-value="1">${tex('\\vec{t} \\neq \\vec{0}')}</button></span></div>`;
    for (const [key, g] of groups) {
      html += `<div class="sym-lists" data-regime="${key}"${key === first ? '' : ' hidden'}>`
        + (g.symbols?.tex ? `<div class="sym-name spin-symbol">${tex(g.symbols.tex)}</div>` : '')  // (the spin group's international symbol, over its lists)
        + `<fieldset class="side-group sym-group"><legend>Translations</legend><div class="sym-list">${g.translations.map(i => opButton(g, i)).join('')}</div></fieldset>`
        + `<fieldset class="side-group sym-group"><legend>Point Operations</legend>${g.order.map(part => `<div class="sym-part">${
          part.map(members => `<div class="sym-list">${members.map(i => opButton(g, i)).join('')}</div>`).join('')}</div>`).join('')}</fieldset>`
        + (g.spinOnly?.index != null ? `<fieldset class="side-group sym-group"><legend>Spin-Only Operations</legend><div class="sym-list">${opButton(g, g.spinOnly.index)}</div></fieldset>` : '')
        + '</div>';
    }
    html += '<div class="sym-local" hidden></div>';  // (showLocal's list)
    const operationsSection = Object.assign(document.createElement('details'), { className: 'side-section', open: true });
    operationsSection.innerHTML = `<summary>Symmetry Operations</summary>${html}`;
    symmetryPage.prepend(operationsSection);  // (the selection goes before it, below)

    // One atom or two chosen (the user's): the section lists their own operations in place of the group's, its title
    // saying whose: an atom's site's (N18), or a bond's, those fixing its ends and those swapping them. Each is chosen
    // and played as the list's are, about its element through the atoms (applyOperation's local), its card above;
    // nothing chosen, the group's lists again.
    const summary = operationsSection.querySelector('summary');
    const box = operationsSection.querySelector('.sym-local'), cardBox = operationsSection.querySelector('.sym-chosen-local');
    const setting = () => la_.inverse(la_.transpose(SYMMETRIES[regime].lattice));
    const shown_ = (op, international) => {  // its translation in the group's setting
      const f = apply3(setting(), op.t).map(x => (Math.abs(x) < 1e-9 ? 0 : x));
      return f.every(x => x === 0) ? (international ? '0' : '\\vec{0}') : f.map(fraction).join(',\\,');
    };
    const named = op => ({ ...op.name, t: { s: shown_(op, false), i: shown_(op, true) } });
    const localButton = (op, n) => {
      const shift = !apply3(setting(), op.t).every(x => Math.abs(x) < 1e-9);
      return `<button type="button" class="sym-op" data-local="${n}" data-proper="${op.name.proper ? 1 : 0}" data-spin="${op.name.primed || op.name.spun ? 1 : 0}" data-shift="${shift ? 1 : 0}">${seitz(named(op))}</button>`;
    };
    const localCard = op => {  // as the list's: its Seitz symbol (R and t apart, for the player) and its triplet
      const S = setting(), back = la_.transpose(SYMMETRIES[regime].lattice);
      const R = la_.mul(la_.mul(S, op.exact[0]), back).map(row => row.map(x => Math.round(x)));
      const theta = op.name.primed ? -1 : regime === 'magnetic' ? 1 : null;
      return `<div class="sym-card side-card"><div class="side-card-head"><span class="sym-seitz">${seitz(named(op), true)}</span></div>`
        + `<div class="sym-triplet">${tex(triplet(R, apply3(S, op.t).map(x => (Math.abs(x) < 1e-9 ? 0 : x)), theta, true))}</div>`
        + `${op.name.u ? `<div class="sym-matrix">${tex(`\\mathbf{U} = ${matrixTex(op.exact[2])}`)}</div>` : ''}</div>`;  // (a spin group's U)
    };
    chooseLocal = (n, play = false) => {
      if (!play) stopOperation();
      localChosen = n;
      box.querySelectorAll('[data-local]').forEach(button => {
        button.classList.toggle('active', Number(button.dataset.local) === n);
        if (Number(button.dataset.local) === n) button.scrollIntoView({ block: 'nearest' });
      });
      cardBox.innerHTML = localCard(localOperations[n]);
      cardBox.hidden = false;
      updatePlayer();
      if (play) applyOperation(localOperations[n].exact, { atoms: localAtoms });
    };
    let shownFor = '';  // (the atoms and group listed: the same again, left as it is)
    showLocal = atoms_ => {
      const local = (atoms_.length === 1 || atoms_.length === 2) && SYMMETRIES[regime] ? atoms_ : null;
      if (!local && !localAtoms.length) return;
      const key = local ? `${regime}:${JSON.stringify(local.map(keyOf))}` : '';
      if (local && key === shownFor) return;
      shownFor = key;
      stopOperation(true);
      localOperations = [];
      localChosen = null;
      localAtoms = local ?? [];
      if (!local) {  // the group's lists again
        summary.textContent = 'Symmetry Operations';
        box.hidden = cardBox.hidden = true;
        box.innerHTML = cardBox.innerHTML = '';
        symmetryPage.querySelectorAll('.sym-lists').forEach(lists => { lists.hidden = lists.dataset.regime !== regime; });
        chosen = null;
        filterOperations();
        if (!symmetryPage.hidden) chooseIdentity(); else updatePlayer();
        return;
      }
      chosen = null;
      symmetryPage.querySelectorAll('.sym-lists').forEach(lists => { lists.hidden = true; });
      symmetryPage.querySelectorAll('.sym-chosen:not(.sym-chosen-local)').forEach(cards => { cards.hidden = true; });
      const found = keeping(local);
      localOperations = found;
      const whose = local.length === 1 ? nameOf(local[0]) : `${nameOf(local[0])} – ${nameOf(local[1])}`;
      summary.innerHTML = `${local.length === 1 ? 'Site' : 'Bond'} Symmetry <span class="sym-whose">${whose}</span>`;
      const group = (legend, ops) => `<fieldset class="side-group sym-group${ops.length ? '' : ' sym-empty'}"><legend>${legend}</legend>`
        + (ops.length ? `<div class="sym-list">${ops.map(op => localButton(op, found.indexOf(op))).join('')}</div>` : '<span class="muted">None</span>') + '</fieldset>';
      box.innerHTML = local.length === 1 ? group('Operations', found)
        : group('Ends Fixed', found.filter(op => op.permutation[0] === 0)) + group('Ends Swapped', found.filter(op => op.permutation[0] === 1));
      box.querySelectorAll('[data-local]').forEach(button => button.addEventListener('click', () => chooseLocal(Number(button.dataset.local), true)));
      box.hidden = false;
      filterOperations();
      if (!symmetryPage.hidden && found.length) chooseLocal(0);
      else { cardBox.hidden = true; updatePlayer(); }
    };
  }
  if (elementsSection) symmetryPage.append(elementsSection);  // (last)
  if (symmetrySelecting) symmetryPage.prepend(symmetrySelecting);  // (first)

  const TIMES = { fade: 250, space: 1700, pause: 900, spin: 1400 };  // ms; R (space) and U (spin) for a half turn, paced
  // The groups the page plays (src/symmetry/operations.js; regimes, as find-gamma's page had Γ's two): the crystal's
  // space group, each moment turned as an axial vector (U = det(W) W), and an MCIF's magnetic space group (U = θ det(W) W),
  // shown first where there is one. The page shows the group's own cards and lists (data-regime), and works on its
  // operations; a switch of group starts it again.
  const SYMMETRIES = data.symmetries ?? {};
  let regime = SYMMETRIES.magnetic ? 'magnetic' : 'crystal';
  let sym = SYMMETRIES[regime] ?? null;
  let chosen = null;  // the chosen operation (index into sym.operations)
  const operationsOf = symmetry => symmetry?.operations ?? [];
  let operations = operationsOf(sym);
  const ofRegime = selector => [...(symmetryPage?.querySelectorAll(selector) ?? [])]  // the shown regime's
    .filter(element => (element.closest('[data-regime]')?.dataset.regime ?? regime) === regime);
  let operation = null;  // the copy being shown: {group, spheres, arrows, frame}
  let endPreview_ = null;  // (an operation's element drawn under the pointer, N2: put away)
  onPage = name => {  // (the sidebar's tabs: leaving the Symmetry page stops what plays; coming to it, the identity)
    if (playerBox) playerBox.hidden = name !== 'symmetry';  // (the player only with the Symmetry page)
    if (name !== 'symmetry') { stopOperation(); if (armed) { armed = null; shapeStage(null); } updatePlayer(); }
    else if (localAtoms.length && localOperations.length) { if (localChosen === null) chooseLocal(0); }  // (an atom's own)
    else if (chosen === null && symmetryPage) chooseIdentity();  // the identity to start with, so that the controls show
  };
  function chooseIdentity() {
    if (!operations.length) return;
    const identity = operations.findIndex(op => op && op[0].every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-6))
      && Math.hypot(...op[1]) < 1e-6);
    chooseOperation(identity >= 0 ? identity : 0);
  }

  // Small linear algebra on 3-vectors and 3×3 matrices (arrays of rows).
  const apply3 = (w, v) => [0, 1, 2].map(i => w[i][0] * v[0] + w[i][1] * v[1] + w[i][2] * v[2]);
  const dot3 = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const add3 = (u, v) => u.map((x, i) => x + v[i]);
  const sub3 = (u, v) => u.map((x, i) => x - v[i]);
  const scale3 = (u, k) => u.map(x => k * x);
  const cross3 = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const det3 = w => dot3(w[0], cross3(w[1], w[2]));
  const unit3 = u => scale3(u, 1 / (Math.hypot(...u) || 1));
  function solve3(w, b) {  // Cramer's rule
    const d = det3(w);
    return [0, 1, 2].map(k => det3(w.map((row, i) => row.map((x, j) => (j === k ? b[i] : x)))) / d);
  }
  function rotate3(v, n, angle) {  // Rodrigues: v turned by angle about the unit vector n
    const c = Math.cos(angle), s = Math.sin(angle);
    return add3(add3(scale3(v, c), scale3(cross3(n, v), s)), scale3(n, dot3(n, v) * (1 - c)));
  }
  function axisAngle(r) {  // a proper rotation's axis and angle (in [0, π])
    const angle = Math.acos(Math.max(-1, Math.min(1, (r[0][0] + r[1][1] + r[2][2] - 1) / 2)));
    if (angle < 1e-6) return [[0, 0, 1], 0];
    const axial = [r[2][1] - r[1][2], r[0][2] - r[2][0], r[1][0] - r[0][1]];
    if (Math.hypot(...axial) > 1e-6) return [unit3(axial), angle];
    const columns = [0, 1, 2].map(j => [0, 1, 2].map(i => r[i][j] + (i === j ? 1 : 0)));  // a half turn: R + 1
    return [unit3(columns.reduce((p, q) => (Math.hypot(...q) > Math.hypot(...p) ? q : p))), angle];
  }
  const smooth = t => t * t * (3 - 2 * t);

  // A rotoinversion −R(α) (R a turn by α about n) played in two parts (the user's: played as one movement and seen down its
  // axis, its reflection could not be seen): the rotation by α − π, and then the reflection through the plane across the
  // axis (σ_h C₂ = 1̄), Schoenflies's S_n, in either notation (the user's: rotation and reflection the clearer, after
  // International's n̄ was tried as the rotation n and then the inversion through the centre). The turn takes its share of
  // the time by its angle (the second part counts as a half turn); part(s, a, b): a part's own eased progress.
  const part = (s, from, to) => smooth(Math.min(1, Math.max(0, (s - from) / (to - from))));
  function twoParts(axis, alpha) {
    const plane = true, angle = alpha - Math.PI;
    const share = Math.abs(angle) / (Math.abs(angle) + Math.PI);
    return { angle, plane, share, turned: s => part(s, 0, share) };
  }
  // The path of a point under x -> W x + τ, from s = 0 to 1, and what the operation is: a rotation (or
  // screw) turns about its axis; a mirror, a glide and the inversion go straight; a rotoinversion turns about its axis,
  // then goes through its centre or its plane (twoParts). {path, kind, axis, angle, centre, slide}, slide being the
  // screw, glide or translation vector.
  function motion(w, tau) {
    const linear = (x, s) => add3(x, scale3(sub3(add3(apply3(w, x), tau), x), s));
    let found = { path: linear, kind: 'translation', slide: tau };
    if (det3(w) > 0) {
      const [n, angle] = axisAngle(w);
      if (angle > 1e-3) {
        const screw = scale3(n, dot3(tau, n));
        const m = w.map((row, i) => row.map((x, j) => (i === j ? 1 : 0) - x + n[i] * n[j]));
        const centre = solve3(m, sub3(tau, screw));  // on the axis
        found = { kind: 'rotation', axis: n, angle, centre, slide: screw,
                  path: (x, s) => add3(add3(centre, rotate3(sub3(x, centre), n, s * angle)), scale3(screw, s)) };
      }
    } else if (w[0][0] + w[1][1] + w[2][2] < -2.999) {
      found = { path: linear, kind: 'inversion', centre: scale3(tau, 0.5) };
    } else {
      const [n, alpha] = axisAngle(w.map(row => row.map(x => -x)));  // -W turns by alpha about the axis
      const phi = alpha - Math.PI;
      if (Math.abs(phi) > 0.05) {  // a rotoinversion, with one fixed point (else a mirror, its W rounded)
        const centre = solve3(w.map((row, i) => row.map((x, j) => (i === j ? 1 : 0) - x)), tau);
        found = { kind: 'rotoinversion', axis: n, centre, ...twoParts(n, alpha) };
        const { angle, plane, share } = found;
        found.path = (x, s) => {
          const y = rotate3(sub3(x, centre), n, part(s, 0, share) * angle), q = part(s, share, 1);
          return add3(centre, plane ? sub3(y, scale3(n, 2 * q * dot3(y, n))) : scale3(y, 1 - 2 * q));
        };
      } else {  // a mirror: the plane x·n = τ·n / 2, and the glide along it
        found = { path: linear, kind: 'mirror', axis: n, centre: scale3(n, dot3(tau, n) / 2), slide: sub3(tau, scale3(n, dot3(tau, n))) };
      }
    }
    const probe = [0.3, -0.7, 1.1];  // the path must end where the operation does
    return Math.hypot(...sub3(found.path(probe, 1), add3(apply3(w, probe), tau))) < 1e-4 ? found : { path: linear, kind: 'none' };
  }
  // The turn of a moment by U over t = 0 to 1, as for g: a rotation turns it about its axis; a mirror (of
  // spin space) and −1 take it straight across, through the plane or through zero; a rotoinversion turns it
  // about its axis, then through zero or across the plane (twoParts). turn(m, t) gives its direction and a length factor;
  // progress(t) how far U has gone. {kind, axis, angle, turn, progress, plane, turned}. across: the spin-only
  // operation's axis (the spin group's: src/symmetry/operations.js's spinOnly), U = −R(π) about it played as what it is,
  // R(π) and then T, each half (Find Γ's): the half turn about it, then −1, through zero (a 'reversal'); played as U
  // alone, a mirror, nothing would move.
  function spinTurn(u, across = null) {
    let kind = 'identity', axis = [0, 0, 1], angle = 0, plane = false, share = 1, turned = null;
    if (across) {
      [kind, axis, angle, share] = ['reversal', unit3(across), Math.PI, 0.5];
      turned = s => part(s, 0, share);
    } else if (det3(u) > 0) {
      [axis, angle] = axisAngle(u);
      kind = angle > 0.02 ? 'rotation' : 'identity';
    } else if (u[0][0] + u[1][1] + u[2][2] < -2.98) {
      kind = 'inversion';
    } else {
      const [n, alpha] = axisAngle(u.map(row => row.map(x => -x)));  // -U turns by alpha about the axis
      axis = n;
      angle = alpha - Math.PI;
      kind = Math.abs(angle) > 0.05 ? 'rotoinversion' : 'mirror';
      if (kind === 'rotoinversion') ({ angle, plane, share, turned } = twoParts(n, alpha));  // (as g's: a turn, then through)
    }
    const progress = t => smooth(Math.min(1, Math.max(0, t)));
    const vector = (m, t) => {
      const s = kind === 'rotoinversion' || kind === 'reversal' ? Math.min(1, Math.max(0, t)) : progress(t);  // (their parts eased each: part)
      if (kind === 'identity') return m;
      if (kind === 'reversal') return scale3(rotate3(m, axis, part(s, 0, share) * angle), 1 - 2 * part(s, share, 1));
      if (kind === 'rotation') return rotate3(m, axis, s * angle);
      if (kind === 'inversion') return scale3(m, 1 - 2 * s);
      if (kind === 'rotoinversion') {
        const y = rotate3(m, axis, part(s, 0, share) * angle), q = part(s, share, 1);
        return plane ? sub3(y, scale3(axis, 2 * q * dot3(y, axis))) : scale3(y, 1 - 2 * q);
      }
      const along = dot3(m, axis);
      return add3(sub3(m, scale3(axis, along)), scale3(axis, (1 - 2 * s) * along));
    };
    return {
      kind, axis, angle, progress, plane, share, turned,
      turn: (m, t) => {
        const v = vector(m, t), size = Math.hypot(...v);
        return [size > 1e-9 ? unit3(v) : unit3(m), size / (Math.hypot(...m) || 1)];
      },
    };
  }

  // Marks: the operation's elements drawn in the figure while it plays, in red (the axis and the
  // angle of a rotation, swept with the atoms; the plane of a mirror; the centre of the inversion; the
  // translation t), and U's axis and angle, plane or −1 in blue, through the copy's middle where U plays
  // (spin space has no place in the crystal). update(s) draws them as far as the operation has gone;
  // fade(k) shows them.
  const degrees = angle => `${Math.round(Math.abs(angle) * 180 / Math.PI)}°`;
  function marks(colour, spin = false) {
    const group = new THREE.Group();
    const materials = [];
    const labelled = [];
    const paint = (full = 1, extra = {}) => {  // over: drawn over the atoms
      const made = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false, ...extra });
      made.userData.full = full;
      materials.push(made);
      return made;
    };
    const over = mesh => { mesh.renderOrder = 20; return mesh; };
    const updates = [];
    const geometries = [];
    const api = {
      group, materials, labelled, updates, geometries, k: 0,
      line(from, to, full = 0.85) {  // a thin rod
        const along = new THREE.Vector3().subVectors(to, from);
        const rod = new THREE.Mesh(stick, paint(full));
        rod.position.copy(from).addScaledVector(along, 0.5);
        rod.quaternion.setFromUnitVectors(up, along.clone().normalize());
        rod.scale.set(0.022, along.length(), 0.022);
        group.add(rod);
      },
      arrow(from, vector) {  // a straight arrow, drawn out with the operation
        const shaft = over(new THREE.Mesh(stick, paint(1, { depthTest: false })));
        const head = over(new THREE.Mesh(markHead, paint(1, { depthTest: false })));
        group.add(shaft, head);
        const length = vector.length(), direction = vector.clone().normalize();
        const turn = new THREE.Quaternion().setFromUnitVectors(up, direction);
        shaft.quaternion.copy(turn);
        head.quaternion.copy(turn);
        updates.push(s => {
          const shown = Math.max(1e-3, s * length), body = Math.max(1e-3, shown - 0.22);
          shaft.visible = head.visible = s > 0.01;
          shaft.position.copy(from).addScaledVector(direction, body / 2);
          shaft.scale.set(0.03, body, 0.03);
          head.position.copy(from).addScaledVector(direction, body + 0.11);
        });
      },
      arc(centre, axis, angle, radius, name = '') {  // an arc about the axis, swept with the operation, and its angle (and name)
        const n = axis.clone().normalize();
        const e1 = new THREE.Vector3(1, 0, 0).cross(n).lengthSq() > 0.1 ? new THREE.Vector3(1, 0, 0).cross(n).normalize() : new THREE.Vector3(0, 1, 0).cross(n).normalize();
        const e2 = n.clone().cross(e1);
        const at = a => centre.clone().addScaledVector(e1, radius * Math.cos(a)).addScaledVector(e2, radius * Math.sin(a));
        const curve = new THREE.Curve();
        curve.getPoint = (t, target = new THREE.Vector3()) => target.copy(at(t * angle));
        const tube = new THREE.TubeGeometry(curve, 64, 0.035, 8, false);
        const fan = new THREE.BufferGeometry().setFromPoints(
          [...Array(64).keys()].flatMap(k => [centre, at(k / 64 * angle), at((k + 1) / 64 * angle)]));  // the sector swept
        geometries.push(tube, fan);
        const mesh = over(new THREE.Mesh(tube, paint(1, { depthTest: false })));
        const sector = over(new THREE.Mesh(fan, paint(0.14, { depthTest: false, side: THREE.DoubleSide })));
        const head = over(new THREE.Mesh(markHead, paint(1, { depthTest: false })));
        group.add(sector, mesh, head);
        const label = api.label(name ? `${name}&ensp;${degrees(angle)}` : degrees(angle), at(angle / 2).sub(centre).multiplyScalar(1.4).add(centre), Boolean(name));
        updates.push(s => {
          const reached = Math.max(0, Math.min(64, Math.round(64 * s)));
          tube.setDrawRange(0, reached * 8 * 6);
          fan.setDrawRange(0, reached * 3);
          const a = s * angle, sense = Math.sign(angle) || 1;
          const tangent = e1.clone().multiplyScalar(-Math.sin(a)).addScaledVector(e2, Math.cos(a)).multiplyScalar(sense);
          head.visible = s > 0.02;
          head.position.copy(at(a)).addScaledVector(tangent, 0.06);
          head.quaternion.setFromUnitVectors(up, tangent);
          label.userData.shown = s > 0.02;
        });
      },
      plane(centre, normal, size, full = 0.13) {  // a faint square, edged with rods (a clear line seen edge on)
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
        const sheet = new THREE.Mesh(markSheet, paint(full, { side: THREE.DoubleSide }));
        sheet.position.copy(centre);
        sheet.quaternion.copy(turn);
        sheet.scale.set(size, size, 1);
        group.add(sheet);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x * size / 2, y * size / 2, 0).applyQuaternion(turn).add(centre));
        corners.forEach((corner, n) => api.line(corner, corners[(n + 1) % 4], Math.min(0.75, 6 * full)));
      },
      dot(centre) {
        const ball = over(new THREE.Mesh(sphere, paint(1, { depthTest: false })));
        ball.position.copy(centre);
        ball.scale.setScalar(0.11);
        group.add(ball);
      },
      label(text, position, html = false) {
        const element = document.createElement('div');
        element.className = `mark-label${spin ? ' spin' : ''}`;
        element[html ? 'innerHTML' : 'textContent'] = text;
        const label = new CSS2DObject(element);
        label.position.copy(position);
        label.userData.shown = true;
        group.add(label);
        labelled.push(label);
        return label;
      },
      update(s) { updates.forEach(update => update(s)); },
      fade(k) {
        api.k = k;
        materials.forEach(material => { material.opacity = k * material.userData.full; });
        labelled.forEach(label => { label.element.style.opacity = label.userData.shown ? String(k) : '0'; });
        group.visible = k > 0.001;
      },
    };
    return api;
  }
  const markHead = new THREE.ConeGeometry(0.1, 0.26, 14);
  const arcRadius = () => Math.max(0.7, Math.min(1.8, 0.2 * reach));
  const markSheet = new THREE.PlaneGeometry(1, 1);
  function spaceMarks(found) {  // the operation's axis, plane, centre or vector, from motion()
    const set = marks(SPATIAL);
    const middle = center.clone();
    const size = reach;  // half the length of an axis, half the side of a plane
    const v = x => new THREE.Vector3(...x);
    if (found.kind === 'rotation' || found.kind === 'rotoinversion') {
      const n = v(found.axis), p = v(found.centre);
      const foot = p.clone().addScaledVector(n, middle.clone().sub(p).dot(n));  // the axis' point nearest the middle
      set.line(foot.clone().addScaledVector(n, -size), foot.clone().addScaledVector(n, size));
      const hub = foot.clone().addScaledVector(n, 0.8 * size);  // U's arc is at the other end
      set.arc(hub, n, found.angle, arcRadius());
      if (found.kind === 'rotoinversion') {
        set.dot(p);  // (its plane a set of its own, come with the reflection: the schedule's)
      } else if (Math.hypot(...found.slide) > 1e-3) {
        set.arrow(hub, v(found.slide));
      }
    } else if (found.kind === 'mirror') {
      const n = v(found.axis), p = v(found.centre);
      const foot = middle.clone().addScaledVector(n, p.clone().sub(middle).dot(n));  // the plane's point nearest the middle
      set.plane(foot, n, 1.7 * size);
      if (Math.hypot(...found.slide) > 1e-3) set.arrow(foot, v(found.slide));
    } else if (found.kind === 'inversion') {
      set.dot(v(found.centre));
    } else if (found.kind === 'translation' && Math.hypot(...found.slide) > 1e-3) {
      set.arrow(middle, v(found.slide));
    }
    return set;
  }
  function spinMarks(spin, middle, name = '') {  // U's axis and angle, its plane, or its 1̄, with its name, through the copy's middle when U plays
    const set = marks(ACCENT, true);
    const n = new THREE.Vector3(...spin.axis);
    if (spin.kind === 'rotation' || spin.kind === 'rotoinversion' || spin.kind === 'reversal') {
      set.line(middle.clone().addScaledVector(n, -0.9 * reach), middle.clone().addScaledVector(n, 0.9 * reach), 0.7);
      set.arc(middle.clone().addScaledVector(n, -0.7 * reach), n, spin.angle, 1.4 * arcRadius(), name);  // outside g's, should the axes agree
      if (spin.kind === 'rotoinversion') {
        set.dot(middle);
        // (its plane a set of its own, come with its reflection: the schedule's)
      }
    } else if (spin.kind === 'mirror') {
      set.plane(middle, n, 1.7 * reach);
      if (name) {  // at an edge of the plane, kept so as the view turns
        const label = set.label(name, middle.clone(), true);
        set.updates.push(() => {
          const along = camera.up.clone().addScaledVector(n, -camera.up.dot(n));
          label.position.copy(middle).addScaledVector(along.lengthSq() > 1e-6 ? along.normalize() : n, 0.6 * reach);
        });
      }
    } else if (spin.kind === 'inversion') {  // above the copy's middle (an atom may sit there), kept so as the view turns
      const label = set.label(name || '1\u0304', middle.clone(), true);
      set.updates.push(() => label.position.copy(middle).addScaledVector(camera.up.clone().normalize(), 0.55 * reach));
    }
    return set;
  }



  function siteAt(point) {  // the site (of the cell) at a Cartesian point, modulo the lattice
    const f = point.clone().applyMatrix3(toFractional).toArray();
    return sites.find(site => site.frac.every((x, k) => {
      const d = f[k] - x;
      return Math.abs(d - Math.round(d)) < 2e-3;
    })) ?? null;
  }
  function makeCopy(endOf, ends = null) {  // endOf: where an atom of the copy ends up; ends: a bond's, joined by a stick
    // The copy, and the structure (faded like the rest) at the sites where the copy lands outside the cells
    // shown, so that it always lands on something. A bond's own operation's copy has a stick between the bond's ends.
    const pool = atoms.filter(atom => shown[atom.species] === 'on' && shownAtom(atom));  // (not those hidden by hand)
    const group = new THREE.Group();
    const materials = [];
    const material = (options, full, finish = null) => {
      // The copy is drawn a little in front of what it lies on (the structure, faded, and the sites it lands
      // on), and those a little behind, so that coincident surfaces (the ends of arrows) do not flicker. Its atoms and
      // arrows finished as theirs are (finish: as finished() takes it; Metal, Clearcoat), its bonds as each carried one.
      const front = full === 1;
      const copy = { transparent: true, opacity: 0, depthWrite: front, polygonOffset: true, polygonOffsetFactor: front ? -1 : 1, polygonOffsetUnits: front ? -4 : 4 };
      const made = finish ? finished({ ...options, ...copy }, ...finish) : new THREE.MeshPhongMaterial({ ...options, ...copy });
      made.userData.full = full;
      materials.push(made);
      return made;
    };
    const inside = withinBounds;
    const targets = [];
    for (const atom of pool) {
      const end = new THREE.Vector3(...endOf(atom.position.toArray()));
      if (inside(end)) continue;
      const site = siteAt(end);
      const ellipsoid = site && ellipsoidOf(site);
      if (site) targets.push({ site, species: site.species, position: end, radius: ellipsoid?.radius ?? atom.radius, ellipsoid: ellipsoid?.matrix ?? null, moment: site.moment, arrow: atom.arrow });
    }
    const colours = new Map();
    for (const target of targets) {  // (by a colour of their own too: A38)
      const key = `${target.species}:${target.radius}:${ownAtomColour(target.site, target.position) ?? ''}`;
      if (!colours.has(key)) colours.set(key, []);
      colours.get(key).push(target);
    }
    for (const members of colours.values()) {
      const name = data.species[members[0].species], color = new THREE.Color().setRGB(...atomColourOf(members[0].site, members[0].position), THREE.SRGBColorSpace);
      const mesh = new THREE.InstancedMesh(ball, material({ color }, beneath('atoms'), atomFinish(name)), members.length);  // (as the atoms' spheres)
      members.forEach((target, n) => mesh.setMatrixAt(n, atomMatrix(target, target.position)));
      mesh.renderOrder = 1;
      group.add(mesh);
    }
    const pointing = targets.filter(target => target.arrow && target.moment.length() > 1e-6 && momentsShown === 'on');
    if (pointing.length) {
      const faded = material({ color: 0xffffff }, beneath('arrows'), [settings.arrowSpecular, settings.arrowShininess, settings.arrowMetal, settings.arrowClearcoat]);  // (each its own colour)
      const [shaftShape, headShape] = arrowShapes(pointing.length);
      const shaft = new THREE.InstancedMesh(shaftShape, faded, pointing.length);
      const head = new THREE.InstancedMesh(headShape, faded, pointing.length);
      pointing.forEach((target, n) => {
        copyArrow(shaft, head, n, target.position, target.moment.clone().normalize().toArray(), target.arrow, 1, 1, target.species);
        const colour = drawnArrowColour(target.site, target.position, target.moment);
        shaft.setColorAt(n, colour);
        head.setColorAt(n, colour);
      });
      shaft.renderOrder = head.renderOrder = 1;
      group.add(shaft, head);
    }
    const groups = new Map();
    for (const atom of pool) {
      const key = `${atom.species}:${atom.radius}:${ownAtomColour(atom.site, atom.position) ?? ''}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(atom);
    }
    const spheres = [...groups.values()].map(members => {
      const name = data.species[members[0].species], color = new THREE.Color().setRGB(...atomColourOf(members[0].site, members[0].position), THREE.SRGBColorSpace);
      const mesh = new THREE.InstancedMesh(ball, material({ color }, 1, atomFinish(name)), members.length);
      mesh.renderOrder = 2;
      group.add(mesh);
      return { mesh, members };
    });
    const moving = pool.filter(atom => atom.arrow && momentsShown === 'on');  // (moments hidden: none)
    let arrows = null;
    if (moving.length) {
      const tinted = material({ color: 0xffffff }, 1, [settings.arrowSpecular, settings.arrowShininess, settings.arrowMetal, settings.arrowClearcoat]);  // each arrow's colour its own: as drawn, or a flash
      arrows = { shaft: new THREE.InstancedMesh(shaftGeometry, tinted, moving.length),
                 head: new THREE.InstancedMesh(headGeometry, tinted, moving.length), members: moving, tint: null,
                 colours: moving.map(atom => drawnArrowColour(atom.site, atom.position, atom.moment)) };
      moving.forEach((atom, n) => { arrows.shaft.setColorAt(n, arrows.colours[n]); arrows.head.setColorAt(n, arrows.colours[n]); });
      arrows.shaft.renderOrder = arrows.head.renderOrder = 3;
      group.add(arrows.shaft, arrows.head);
    }
    // Drawn in a fixed order, whatever the view: after the structure (order 0) the sites it lands on outside the
    // cells (1), then its atoms (2), then its arrows (3). At the end the copy fades out over the structure fading
    // in, both see-through, and see-through things are otherwise drawn by depth: as the camera went back, the
    // two would change places, and where they coincide they flickered.
    // three.js culls an instanced mesh by a bounding sphere it computes once, where the copy starts: the
    // moving copy would vanish once it had gone far enough.
    // The bonds shown, and the atoms beyond the cells shown with them, carried with the copy (the user's: they turned not
    // with the atoms): each instance as drawn, moved by the motion so far (placeCopy).
    const carried = [];
    const carriedAs = source => {  // (a carried bond's or atom's own material, as metal or coated, copied for the copy)
      const made = source.clone();
      Object.assign(made, { transparent: true, opacity: 0, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
        onBeforeCompile: source.onBeforeCompile, customProgramCacheKey: source.customProgramCacheKey, envMapRotation: source.envMapRotation });
      made.userData.full = 1;
      materials.push(made);
      return made;
    };
    const carry = (mesh, atoms = false) => {
      const moved = new THREE.InstancedMesh(mesh.geometry, mesh.material.isMeshStandardMaterial ? carriedAs(mesh.material)
        : material({ color: mesh.material.color.clone(), shininess: mesh.material.shininess ?? 30, vertexColors: mesh.material.vertexColors }, 1), mesh.count);
      const base = Array.from({ length: mesh.count }, (_, n) => { const each = new THREE.Matrix4(); mesh.getMatrixAt(n, each); moved.setMatrixAt(n, each); return each; });
      if (mesh.instanceColor) moved.instanceColor = mesh.instanceColor.clone();  // (each its own colour: A38's ends, Sublattices' arrows)
      moved.renderOrder = 2;
      group.add(moved);
      // (atoms: each where it is and its size, to be drawn round as the copy's own are where it is a sphere; and, for
      // a motion that reflects, the shape turned inside out about its own middle, x -> 2c - x, so that its faces stay
      // the right way out: three.js turns an instanced mesh's faces for the mesh, not for each instance, and a
      // reflected instance was drawn from inside, dark)
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const c = mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
      const inverted = new THREE.Matrix4().makeTranslation(2 * c.x, 2 * c.y, 2 * c.z).multiply(new THREE.Matrix4().makeScale(-1, -1, -1));
      const parts = atoms ? base.map(each => {
        const position = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
        each.decompose(position, turn, size);
        const round = Math.abs(size.x - size.y) < 1e-6 * size.x && Math.abs(size.y - size.z) < 1e-6 * size.x;
        return { position, size, round, linear: each.clone().setPosition(0, 0, 0) };
      }) : null;
      carried.push({ mesh: moved, base, inverted, parts });
    };
    bonds.forEach((list, species) => list.forEach(mesh => { if (mesh.isInstancedMesh && bondOn(mesh, species)) carry(mesh); }));
    if (beyondShown()) outside.forEach((list, species) => { if (shown[species] === 'on') list.other.forEach(mesh => carry(mesh, true)); });
    let stick_ = null;
    if (ends?.length === 2) {
      stick_ = new THREE.Mesh(stick, material({ color: 0x6f6f6f, shininess: 30 }, 1));
      stick_.renderOrder = 2;
      stick_.frustumCulled = false;
      group.add(stick_);
    }
    group.traverse(object => { if (object.isInstancedMesh) object.frustumCulled = false; });
    scene.add(group);
    return { group, materials, spheres, arrows, carried, stick: stick_ && { mesh: stick_, ends }, frame: null };
  }
  function tintArrows(copy, colourOf) {  // each of the copy's arrows its colour (n -> THREE.Color)
    const { shaft, head, members } = copy.arrows;
    members.forEach((atom, n) => {
      const colour = colourOf(n);
      shaft.setColorAt(n, colour);
      head.setColorAt(n, colour);
    });
    shaft.instanceColor.needsUpdate = head.instanceColor.needsUpdate = true;
  }
  function placeCopy(copy, place, turn, t) {  // place: where an atom of the copy is now; t: how far U has gone
    const at = atom => new THREE.Vector3(...place(atom.position.toArray()));
    // The motion's linear part so far, which turns (or reflects) the ellipsoids with their atoms.
    const origin = new THREE.Vector3(...place([0, 0, 0]));
    const motion = new THREE.Matrix4().makeBasis(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => new THREE.Vector3(...place(e)).sub(origin)));
    // (past a mirror's middle the motion reflects: an ellipsoid, the same shape inverted through its centre, is turned by
    // its proper part, −motion, so that its faces stay the right way out; see carry)
    const reflects = motion.determinant() < 0;
    const proper = reflects ? motion.clone().multiply(new THREE.Matrix4().makeScale(-1, -1, -1)) : motion;
    for (const { mesh, members } of copy.spheres) {
      members.forEach((atom, n) => mesh.setMatrixAt(n, atom.ellipsoid
        ? matrix.multiplyMatrices(proper, atom.ellipsoid).scale(new THREE.Vector3().setScalar(1.03)).setPosition(at(atom))
        : matrix.compose(at(atom), unit, new THREE.Vector3().setScalar(1.03 * atom.radius))));
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (copy.arrows) {
      const { shaft, head, members } = copy.arrows;
      members.forEach((atom, n) => {
        const [direction, factor] = turn(atom.moment.toArray(), t);
        copyArrow(shaft, head, n, at(atom), direction, atom.arrow, factor, 1.15, atom.species);
      });
      shaft.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
    }
    if (copy.carried?.length) {  // (the bonds and the atoms beyond: the motion so far, its linear part and where 0 goes)
      const affine = motion.clone().setPosition(origin), place_ = new THREE.Vector3();
      for (const { mesh, base, inverted, parts } of copy.carried) {
        base.forEach((each, n) => {
          const atom = parts?.[n];
          if (atom?.round) matrix.compose(place_.copy(atom.position).applyMatrix4(affine), unit, atom.size);  // (round, as the copy's own)
          else if (atom) matrix.multiplyMatrices(proper, atom.linear).setPosition(place_.copy(atom.position).applyMatrix4(affine));  // (an ellipsoid)
          else {
            matrix.multiplyMatrices(affine, each);  // (a bond: carried whole, its ends with the atoms)
            if (reflects) matrix.multiply(inverted);
          }
          mesh.setMatrixAt(n, matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (copy.stick) {  // (a bond's: between its ends where they are now)
      const [p, q] = copy.stick.ends.map(at);
      const along = q.clone().sub(p), middle = p.clone().add(q).multiplyScalar(0.5);
      copy.stick.mesh.matrix.compose(middle, new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize()), new THREE.Vector3(0.09, along.length(), 0.09));
      copy.stick.mesh.matrixAutoUpdate = false;
    }
    for (const label of copy.labels ?? []) if (label.userData.atom) label.position.copy(at(label.userData.atom));
  }

  function highlight(stage) {  // the part of the chosen element's card being shown: 'r', 't' or 'u' (of [U‖R|t]); the film's card's too
    [...ofRegime('.sym-card .sym-r, .sym-card .sym-t, .sym-card .sym-u, .sym-card .sym-un'),
     ...(filmCard?.querySelectorAll('.sym-r, .sym-t, .sym-u, .sym-un') ?? [])].forEach(element => {
      const part = element.classList.contains('sym-r') ? 'r' : element.classList.contains('sym-t') ? 't' : 'u';
      element.classList.toggle('playing', part === stage);
    });
    showSymbol(stage);
  }
  // The part being shown, written large in the corner of the view (red for R and t, blue for U), about as
  // big as an atom.
  const symbolBox = Object.assign(document.createElement('div'), { className: 'viewer-symbol' });
  stage.appendChild(symbolBox);
  let symbolStage = null;
  function showSymbol(part) {
    if (part === symbolStage) return;
    symbolStage = part;
    const card = ofRegime('.sym-card').find(each => !each.hidden);
    const shown = document.documentElement.dataset.notation === 'international' ? '.nt-i' : '.nt-s';  // the notation's form
    const piece = part && card?.querySelector(`${shown} ${{ r: '.sym-r', t: '.sym-t', u: '.sym-un' }[part]}`);
    if (!piece || !piece.textContent.trim()) {
      symbolBox.classList.remove('shown');
      return;
    }
    symbolBox.innerHTML = piece.innerHTML;
    symbolBox.classList.toggle('spin', part === 'u');
    symbolBox.style.fontSize = `${atomPixels()}px`;
    symbolBox.classList.add('shown');
  }
  // The part of Γ_perm, Γ_mag or Γ_disp pictured on its orbit, named as large in the corner (the user's: which copy, and which
  // function, while clicking through them): its irrep, its copy as a superscript in brackets, a function after a comma.
  // In ink; above the player where the player shows (the Symmetry page).
  irrepBox = Object.assign(document.createElement('div'), { className: 'viewer-symbol viewer-irrep' });
  stage.appendChild(irrepBox);
  function showIrrep(tex) {
    if (!irrepBox) return;
    if (!tex) { irrepBox.classList.remove('shown'); return; }
    irrepBox.innerHTML = math(options.katex, tex);
    irrepBox.style.fontSize = `${atomPixels()}px`;
    irrepBox.classList.add('shown');
  }
  document.addEventListener('notationchange', () => {  // the corner symbol in the notation now chosen
    const part = symbolStage;
    symbolStage = null;
    showSymbol(part);
  });
  function atomPixels() {  // an atom's diameter on screen, at the middle of the view
    const diameter = 2 * RADIUS.magnetic * settings.atomScale;
    const right = new THREE.Vector3().crossVectors(camera.up, camera.position.clone().sub(controls.target)).normalize();
    const a = controls.target.clone().project(camera), b = controls.target.clone().addScaledVector(right, diameter).project(camera);
    return Math.max(22, Math.min(72, Math.hypot((b.x - a.x) * size[0] / 2, (b.y - a.y) * size[1] / 2)));
  }


  // Where Follow looks from: straight down a rotation's axis (U's too), from whichever end is nearer the
  // view, so that the turn is the least (the arc, drawn about the axis, shows the rotation's sense as seen
  // from there); along a mirror's plane, seen edge on (a rotoinversion's two parts each so); across a translation; for U = −1, across the moments
  // (perpendicular to a collinear order's axis, down a coplanar order's normal), so that they are seen to
  // reverse. None for the inversion, the identity, and −1 in a non-coplanar order.
  function aimFor(kind, axis, slide, toward = camera.position.clone().sub(controls.target).normalize()) {  // (from where the camera looks)
    const across = n => {  // the direction of view, turned to lie across n
      const q = toward.clone().addScaledVector(n, -toward.dot(n));
      if (q.lengthSq() < 1e-6) q.crossVectors(n, Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0));
      return q.normalize();
    };
    if (kind === 'flip') {
      const spin = data.spin;
      if (!spin?.axis || !['collinear', 'coplanar'].includes(spin.geometry)) return null;
      const n = new THREE.Vector3(...spin.axis).normalize();
      if (spin.geometry === 'collinear') return [across(n), camera.up.clone()];
      return [n.multiplyScalar(n.dot(toward) < 0 ? -1 : 1), camera.up.clone()];  // the nearer side of the plane
    }
    if (kind === 'rotation' || kind === 'spin') {
      const n = new THREE.Vector3(...axis);
      return [n.dot(toward) < 0 ? n.negate() : n, camera.up.clone()];
    }
    if (kind === 'mirror') return [across(new THREE.Vector3(...axis)), camera.up.clone()];
    if (kind === 'translation' && Math.hypot(...slide) > 1e-3) return [across(new THREE.Vector3(...slide).normalize()), camera.up.clone()];
    return null;
  }
  // ms; AIM for a quarter turn and SHIFT for a translation as long as the drawing's radius, paced
  const AIM = 800, SETTLE = 300, SHIFT = 1200, FADE_MARKS = 500, RETURN_DELAY = 1000, GENTLE = 700, FLASH = 300;
  const FLASH_BLUE = new THREE.Color(0x2f7cf6);  // a spin inversion's flash
  const CHECK_GREEN = new THREE.Color(0x2e9d4b), CHECK_RED = new THREE.Color(0xd64541), CHECK = 900;  // the checks, ms
  let homeView = null;  // where the camera was before a run of operations (one after another), to go back to
  let speed = 1;  // of the animations: 1, ½ or ¼
  let following = true;  // Follow
  const followed = copy => following && !copy?.local;  // (a local play leaves the camera be)
  // How [R|t] is shown. Without a fractional translation (t a lattice vector of G): as R alone, about the
  // axis, plane or centre nearest the middle of the cells shown of the operation taken with whole cells of
  // the file (which leave the moments as they are). With one: R about a point P, then a translation s = t
  // + a lattice vector of G. Any P with (1 − R)(P − origin) a lattice vector λ keeps s to t's fractional
  // part (s = t − λ + whole cells of the file), so P can be on an axis through the middle of the cells even
  // where no copy of G's origin is; λ and the cells are those that move the cells least (the middle's swing
  // under R and the translation's length), ties going to t as written. A translation alone is shown as it
  // is. {origin (P), shift (s)}, Cartesian.
  function decompose(w, tau, t) {
    const { lattice, centerings, origin } = sym;
    const middle = center.toArray();
    const toLattice = new THREE.Matrix3().set(...[0, 1, 2].flatMap(i => lattice.map(row => row[i]))).invert();
    const pureR = w.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-6));
    if (pureR) return { origin, shift: tau };
    const solve = fixedSolver(w);
    const near = (point, toBasis) => new THREE.Vector3(...point).applyMatrix3(toBasis).toArray().map(Math.round);
    const around = base => [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => [-1, 0, 1].map(k => [base[0] + i, base[1] + j, base[2] + k])));
    const cellsNear = point => around(near(point, toFractional)).map(cell => cartesian(cell).toArray());  // whole cells of the file
    const whole = centerings.some(centring => new THREE.Vector3(...sub3(t, centring)).applyMatrix3(toLattice).toArray()
      .every(x => Math.abs(x - Math.round(x)) < 1e-4));
    if (whole) {  // R alone, about the fixed axis, plane or centre nearest the middle
      let best = null, nearest = Infinity;
      for (const cell of cellsNear(sub3(middle, add3(apply3(w, middle), tau)))) {
        const point = solve(add3(tau, cell), middle);
        if (!point) continue;  // a screw or a glide
        const distance = Math.hypot(...sub3(point, middle)) + 1e-6 * Math.hypot(...cell);  // ties: fewer cells
        if (distance < nearest) { best = point; nearest = distance; }
      }
      if (best) return { origin: best, shift: [0, 0, 0] };
    }
    const minus = w.map((row, i) => row.map((x, j) => (i === j ? 1 : 0) - x));  // 1 − W
    const toward = sub3(middle, origin);
    let best = null, least = Infinity;
    for (const centring of centerings) {
      for (const n of around(near(sub3(apply3(minus, toward), centring), toLattice))) {
        const lambda = add3(centring, add3(add3(scale3(lattice[0], n[0]), scale3(lattice[1], n[1])), scale3(lattice[2], n[2])));
        const q = solve(lambda, toward);  // (1 − W) q = λ, q nearest the middle
        if (!q) continue;
        const point = add3(origin, q);
        const swing = Math.hypot(...sub3(add3(apply3(w, sub3(middle, point)), point), middle));
        for (const cell of cellsNear(sub3(lambda, t))) {
          const shift = add3(sub3(t, lambda), cell);
          const cost = swing + Math.hypot(...shift) + 1e-6 * Math.hypot(...sub3(shift, t));
          if (cost < least) { least = cost; best = { origin: point, shift }; }
        }
      }
    }
    return best ?? { origin, shift: sub3(add3(tau, apply3(w, origin)), origin) };
  }
  // b, target -> the point nearest target of {x : (1 − W) x = b} (W's fixed axis, plane or centre moved), or
  // null if there is none (b along a rotation's axis: a screw; in a mirror's plane: a glide).
  function fixedSolver(w) {
    const minus = w.map((row, i) => row.map((x, j) => (i === j ? 1 : 0) - x));
    if (det3(w) > 0) {
      const [n] = axisAngle(w);
      const m = minus.map((row, i) => row.map((x, j) => x + n[i] * n[j]));
      return (b, target) => {
        if (Math.abs(dot3(b, n)) > 1e-4) return null;
        const p = solve3(m, b);
        return add3(p, scale3(n, dot3(sub3(target, p), n)));
      };
    }
    const [n, alpha] = axisAngle(w.map(row => row.map(x => -x)));
    const mirror = w[0][0] + w[1][1] + w[2][2] > -2.999 && Math.abs(alpha - Math.PI) <= 0.05;
    if (mirror) {
      return (b, target) => (Math.hypot(...sub3(b, scale3(n, dot3(b, n)))) > 1e-4 ? null
        : sub3(target, scale3(n, dot3(target, n) - dot3(b, n) / 2)));
    }
    return b => solve3(minus, b);  // the inversion or a rotoinversion: one fixed point
  }
  // given: an operation of a bond's or a site's own symmetry, not the page's; local: { atoms } it keeps. The whole
  // crystal moves (it is a symmetry of the crystal), about the element through those atoms, so that they stay where
  // they are, a bond's ends numbered and joined by a stick (the user's: what each end does is then plain), the camera
  // left where it is.
  function applyOperation(given = null, local = null) {
    if (armed && !filming) {  // Record on: this play is filmed (record plays it)
      const choices = armed;
      armed = null;
      record({ ...choices, play: () => applyOperation(given, local) });
      return;
    }
    const previous = operation;
    if (previous) removeCopy(previous);  // again, or another: the structure stays faded, the camera turns on from where it is
    operation = null;
    clock.clear(restoreTimer);
    restoring = false;
    const action = given ?? (chosen === null ? null : operations[chosen]);
    if (!action) return;
    // As the Seitz symbol [R|t] reads: R about an origin of G's conventional setting, then the translation;
    // then U.
    const [w, tau, u, t] = action;
    // A crystal's or a magnetic group's operation (the user's, 11 November): its moments carried with space as the axial
    // vectors they are, part by part as R plays (carriedBy, below: det(W) W in all); then, where a magnetic group's is
    // primed, time reversal alone (U = θ det(W) W, θ = −1), the blue step; a crystal's has none (U = det(W) W). The
    // spin group's as before, its U apart from R: space first, the moments after, by U.
    const axial = regime === 'magnetic' || regime === 'crystal' ? w.map(row => row.map(x => det3(w) * x)) : null;
    const reversed = axial !== null && u.every((row, i) => row.every((x, j) => Math.abs(x + axial[i][j]) < 1e-6));
    const [carriedAxis, carriedAngle] = axial ? axisAngle(axial) : [[0, 0, 1], 0];
    const MINUS_ONE = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]], ONE_ = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    // A local play's operation keeps its atoms' middle (the site, or the bond's midpoint, whether its ends stay or swap):
    // R about it, nothing after; any other, about the element nearest the cells' middle (decompose).
    const middleOf = atoms_ => scale3(atoms_.reduce((sum, atom) => add3(sum, atom.position.toArray()), [0, 0, 0]), 1 / atoms_.length);
    const { origin, shift } = local ? { origin: middleOf(local.atoms), shift: [0, 0, 0] } : decompose(w, tau, t);
    const only = !given && !local && chosen !== null && sym?.spinOnly?.index === chosen ? sym.spinOnly : null;  // (R(π), then T)
    const found = motion(w, sub3(origin, apply3(w, origin)));
    const rotation = spinTurn(axial ? (reversed ? MINUS_ONE : ONE_) : u, only?.axis);
    // A moment carried by R as an axial vector, after s of R, each of R's parts as the atoms play it (the user's: an
    // improper rotation is a turn and then a mirror, and the moments follow both): a turn turns it with the atoms; a
    // mirror does not reflect it but turns it by a half turn about the mirror's normal (−σ, a two-fold), keeping its
    // part along the normal and reversing the rest; the inversion and a translation leave it as it is. So a
    // rotoinversion's turn, by the angle the atoms turn, then its mirror's half turn: det(W) W in all.
    const carriedBy = (m, s) => {
      if (found.kind === 'rotation') return rotate3(m, found.axis, s * found.angle);
      if (found.kind === 'mirror') return rotate3(m, found.axis, s * Math.PI);
      if (found.kind === 'rotoinversion') {
        const y = rotate3(m, found.axis, part(s, 0, found.share) * found.angle);
        return found.plane ? rotate3(y, found.axis, part(s, found.share, 1) * Math.PI) : y;
      }
      if (found.kind === 'none' && carriedAngle > 1e-9) return rotate3(m, carriedAxis, s * carriedAngle);  // (no path found)
      return m;
    };
    // (the moments as they are after s of R, in a magnetic group's play; then after r of U)
    let carried = 0;
    const turn = axial ? (m, r) => rotation.turn(carriedBy(m, carried), r) : rotation.turn;
    const place = (x, s, q) => add3(found.path(x, s), scale3(shift, q));  // after s of R and q of t
    operating = true;
    filter();
    const copy = operation = makeCopy(x => place(x, 1, 1), local?.atoms.length === 2 ? local.atoms : null);
    copy.local = Boolean(local);
    const following = followed(copy);  // (Follow, but never in a local play)
    // A local play's ends numbered as chosen: the copy's in red, moving with it; the atoms' own in grey, where they are.
    if (local?.atoms.length > 1) {  // (one atom: nothing to tell apart)
      copy.labels = local.atoms.flatMap((atom, n) => ['still', 'moving'].map(kind => {
        const element = Object.assign(document.createElement('div'), { className: `end-label ${kind}`, innerHTML: `<span>${n + 1}</span>` });
        const label = new CSS2DObject(element);
        label.position.copy(atom.position);
        if (kind === 'moving') label.userData.atom = atom;
        content.add(label);
        return label;
      }));
    }
    copy.offset = new THREE.Vector3();  // how far the camera has gone with the copy (Follow)
    copy.home = homeView ?? viewNow();  // where the camera was before, to go back to at the end (Follow)
    homeView = copy.home;
    copy.playing = true;
    copy.elapsed = 0;  // the operation's clock (ms), stopped while paused
    copy.last = null;
    const shiftSet = marks(SPATIAL);
    if (Math.hypot(...shift) > 1e-6) shiftSet.arrow(new THREE.Vector3(...found.path(center.toArray(), 1)), new THREE.Vector3(...shift));
    const middleAfter = new THREE.Vector3(...place(center.toArray(), 1, 1));
    const name = reversed ? '<i>T</i>' : '';  // (U is the moment's transformation, det(W) W or θ det(W) W: not named on its arc; time reversal, T)
    // (a rotoinversion's plane apart, come only with its reflection: face on, during the turn, it covered the view)
    const planeSet = marks(SPATIAL);
    if (found.kind === 'rotoinversion') {
      planeSet.plane(new THREE.Vector3(...found.centre), new THREE.Vector3(...found.axis), 1.7 * reach);
    }
    const uPlaneSet = marks(ACCENT, true);  // (U's, a rotoinversion's, likewise)
    if (rotation.kind === 'rotoinversion') uPlaneSet.plane(middleAfter, new THREE.Vector3(...rotation.axis), 1.7 * reach);
    if (rotation.kind === 'reversal') {  // T, come with it, above the copy's middle (as −1's 1̄), kept so as the view turns
      const label = uPlaneSet.label('<i>T</i>', middleAfter.clone(), true);
      uPlaneSet.updates.push(() => label.position.copy(middleAfter).addScaledVector(camera.up.clone().normalize(), 0.55 * reach));
    }
    copy.marks = [spaceMarks(found), spinMarks(rotation, middleAfter, name), shiftSet, planeSet, uPlaneSet];
    copy.marks.forEach(set => { set.fade(0); copy.group.add(set.group); });
    marked = true;
    placeCopy(copy, x => place(x, 0, 0), turn, 0);
    // The schedule: R, t and U, each after turning to it (in Follow) and with a pause between them. A part
    // that does nothing is left out. Each part's time is paced by its size: a rotation's angle (a mirror, the
    // inversion and a rotoinversion count as a half turn), the translation's length. A rotoinversion's R in its two
    // parts, each seen as its kind is best (the user's: at one slant its reflection was hard to see): its rotation down
    // the axis, then, after a turn of the camera and a pause, its reflection with the plane seen edge on.
    const { fade, space, pause, spin } = TIMES;
    const halfTurns = ({ kind, angle }) => (kind === 'rotation' ? angle / Math.PI : kind === 'rotoinversion' ? (Math.abs(angle) + Math.PI) / Math.PI : 1);
    const roto = found.kind === 'rotoinversion';
    const r1Time = roto ? paced(space, Math.abs(found.angle) / Math.PI) : 0, r2Time = roto ? paced(space, 1) : 0;  // (the turn; the reflection, a half turn)
    const rTime = found.kind === 'translation' ? 0 : roto ? r1Time + r2Time : paced(space, halfTurns(found));  // R is the identity
    const tTime = Math.hypot(...shift) > 1e-6 ? paced(SHIFT, Math.hypot(...shift) / reach) : 0;
    // (U, a rotoinversion, in its two parts as g's: the user's, its arrows turned seen down the axis, then reflected
    // seen from the side)
    const uRoto = rotation.kind === 'rotoinversion';
    const uTwo = uRoto || rotation.kind === 'reversal';  // (U in two parts: a turn, then a reflection or −1)
    const u1Time = uTwo ? paced(spin, Math.abs(rotation.angle) / Math.PI) : 0, u2Time = uTwo ? paced(spin, 1) : 0;
    const uTime = rotation.kind === 'identity' ? 0 : uTwo ? u1Time + u2Time : paced(spin, halfTurns(rotation));
    // Follow's turns, paced by their angles from where the camera will look then: R's from here (or from the view
    // it goes back to), t's from where R's leaves it (between them the camera only goes along with the copy), U's
    // from where t's does.
    let looking = camera.position.clone().sub(controls.target).normalize();
    const turnTo = aim => {  // [the aim, its time with the settling after it]
      if (!aim) return [null, 0];
      const time = paced(AIM, looking.angleTo(aim[0]) / (Math.PI / 2));
      looking = aim[0].clone().normalize();
      return [aim, time + SETTLE];
    };
    const [aimR, rTurn] = turnTo(following && rTime ? aimFor(roto ? 'rotation' : found.kind, found.axis, found.slide, looking) : null);
    if (!aimR && following && previous) looking = copy.home.direction.clone().normalize();  // back there instead
    const [aimR2, r2Turn] = turnTo(following && roto ? aimFor('mirror', found.axis, null, looking) : null);  // (the plane edge on)
    const [aimT, tTurn] = turnTo(following && tTime ? aimFor('translation', null, shift, looking) : null);
    const uView = { rotation: 'spin', rotoinversion: 'spin', reversal: 'spin', mirror: 'mirror', inversion: 'flip' }[rotation.kind];
    const [aimU, uTurn] = turnTo(following && uView ? aimFor(uView, rotation.axis, null, looking) : null);
    const [aimU2, u2Turn] = turnTo(following && uRoto ? aimFor('mirror', rotation.axis, null, looking) : null);  // (its plane edge on)
    const rStart = aimR ? rTurn : fade;
    const r2Start = roto ? rStart + r1Time + pause / 2 + r2Turn : rStart, rEnd = roto ? r2Start + r2Time : rStart + rTime;
    const tStart = rEnd + (rTime && tTime ? pause / 2 : 0) + tTurn, tEnd = tStart + tTime;
    const uStart = tEnd + ((rTime || tTime) && uTime ? pause : 0) + uTurn;
    const u2Start = uTwo ? uStart + u1Time + pause / 2 + u2Turn : uStart, uEnd = uTwo ? u2Start + u2Time : uStart + uTime;
    // At the end the marks fade out, and a moment later the operation ends (as Stop).
    const homeward = copy.homeward = uEnd + FADE_MARKS + RETURN_DELAY;
    // Checks: when g is done (if U follows) and at the end, each of the copy's arrows flashes green if it lies
    // on the structure's moment where it has landed, red if not.
    const spaceDone = Math.max(rEnd, tEnd), spaceTimed = rTime || tTime;
    const matches = (atom, moment) => {
      const site = siteAt(new THREE.Vector3(...place(atom.position.toArray(), 1, 1)));
      return Boolean(site) && new THREE.Vector3(...moment).distanceTo(site.moment) < 0.05 * Math.max(1, site.moment.length());
    };
    const okAfterG = copy.arrows ? copy.arrows.members.map(atom => matches(atom, axial ? apply3(axial, atom.moment.toArray()) : atom.moment.toArray())) : [];
    const okAtEnd = copy.arrows ? copy.arrows.members.map(atom => matches(atom, apply3(u, atom.moment.toArray()))) : [];
    const checks = [...(spaceTimed && uTime ? [[spaceDone, okAfterG]] : []), [uTime ? uEnd : spaceDone, okAtEnd]];
    const tCue = tStart - tTurn, uCue = uStart - uTurn;  // when each part's turn comes
    if (aimR) aimTo(copy, aimR, (rTurn - SETTLE) / speed, center);
    else if (following && previous) glide(copy.home.direction, copy.home.exact.up, AIM / speed, copy.home.target, copy.home.exact);
    const aimed = new Set();
    const step = now => {
      copy.frame = clock.frame(step);
      if (copy.playing && copy.last !== null) copy.elapsed += (now - copy.last) * speed;  // the clock at the chosen speed
      copy.last = now;
      if (!copy.playing) return;  // paused: the camera is the visitor's
      const t = copy.elapsed;
      if (t >= homeward) {
        finishOperation();
        return;
      }
      // (the copy at full strength from the first frame: it starts where the structure is, so nothing moves; faded in
      // over the structure fading out, both were half there at once, a flash of the whole picture going pale, the
      // user's)
      const opacity = 1;
      copy.materials.forEach(material => { material.opacity = opacity * material.userData.full; });
      if (opacity >= 1 && !copy.settled) {  // the copy itself drawn as solid
        copy.settled = true;
        copy.materials.filter(material => material.userData.full === 1).forEach(material => { material.transparent = false; material.needsUpdate = true; });
      }
      // In Follow, turn to t (with the camera as R left it) and to U when their turns come.
      if (followed(copy) && aimR2 && !aimed.has('r2') && t >= rStart + r1Time + pause / 2) {  // (a rotoinversion's plane, edge on)
        aimed.add('r2');
        const view = aimFor('mirror', found.axis);
        if (view) aimTo(copy, view, (r2Turn - SETTLE) / speed, center.clone().add(copy.offset));
      }
      if (followed(copy) && !aimed.has('t') && t >= tCue && tTime) {
        aimed.add('t');
        const view = aimFor('translation', null, shift);
        if (view) aimTo(copy, view, (tTurn - SETTLE) / speed, center.clone().add(copy.offset));
      }
      if (followed(copy) && uView && !aimed.has('u') && t >= uCue) {
        aimed.add('u');
        const view = aimFor(uView, rotation.axis);
        if (view) aimTo(copy, view, (uTurn - SETTLE) / speed, center.clone().add(copy.offset));
      }
      if (followed(copy) && aimU2 && !aimed.has('u2') && t >= uStart + u1Time + pause / 2) {  // (U's plane, edge on)
        aimed.add('u2');
        const view = aimFor('mirror', rotation.axis);
        if (view) aimTo(copy, view, (u2Turn - SETTLE) / speed, center.clone().add(copy.offset));
      }
      const progress = (start, time) => (time ? Math.min(1, Math.max(0, (t - start) / time)) : 1);
      // (a rotoinversion's two parts by their own clocks: its path eases each, twoParts)
      const sR = roto ? found.share * progress(rStart, r1Time) + (1 - found.share) * progress(r2Start, r2Time) : smooth(progress(rStart, rTime));
      const sT = smooth(progress(tStart, tTime));
      let r = uTwo ? rotation.share * progress(uStart, u1Time) + (1 - rotation.share) * progress(u2Start, u2Time) : progress(uStart, uTime);
      if (copy.arrows) {
        // The arrows' colours: green or red at each check; bright blue while U = −1 alone reverses them (or T, after
        // the spin-only operation's half turn); else their own (as drawn: copy.arrows.colours), each flash from and
        // back to it.
        const own_ = copy.arrows.colours, mixed = new THREE.Color();
        let colourOf = null, key = 'own';
        const [from, time] = rotation.kind === 'inversion' ? [uStart, uTime] : rotation.kind === 'reversal' ? [u2Start, u2Time] : [0, 0];
        if (time) {
          const ut = t - from, q = Math.min(1, Math.max(0, (ut - FLASH) / (time - 2 * FLASH)));
          if (rotation.kind === 'inversion') r = q;
          else if (ut > 0) r = rotation.share + (1 - rotation.share) * q;
          const k = ut <= 0 || ut >= time ? 0 : smooth(Math.min(1, ut / FLASH, (time - ut) / FLASH));
          if (k > 0) {
            colourOf = n => mixed.copy(own_[n]).lerp(FLASH_BLUE, k);
            key = `blue${k.toFixed(3)}`;
          }
        }
        for (const [at, ok] of checks) {
          const x = t - at;
          if (x < 0 || x > CHECK) continue;
          const k = x < 250 ? smooth(x / 250) : x < 550 ? 1 : 1 - smooth((x - 550) / (CHECK - 550));
          colourOf = n => mixed.copy(own_[n]).lerp(ok[n] ? CHECK_GREEN : CHECK_RED, k);
          key = `check${at}:${k.toFixed(3)}`;
        }
        if (key !== copy.arrows.tint) {
          copy.arrows.tint = key;
          tintArrows(copy, colourOf ?? (n => own_[n]));
        }
      }
      if (followed(copy) && !gliding) {  // the camera goes with the copy, without turning, so that it stays in view
        const offset = new THREE.Vector3(...place(center.toArray(), sR, sT)).sub(center);
        if (copy.rebase) {  // Follow switched back on: from here on, without a jump
          copy.rebase = false;
          copy.offset.copy(offset);
        }
        const move = offset.clone().sub(copy.offset);
        if (move.lengthSq() > 1e-12) {
          camera.position.add(move);
          controls.target.add(move);
          copy.offset.copy(offset);
        }
      }
      carried = rTime ? sR : 1;  // (a magnetic group's moments turned with R, as far as it has gone)
      placeCopy(copy, x => place(x, sR, sT), turn, r);
      // Each part's marks come in when its turn comes and go back a little when U's comes; U's come in then.
      const [rSet, uSet, tSet, planeSet_, uPlaneSet_] = copy.marks;
      const back = (t > uCue && uTime ? 1 - 0.7 * Math.min(1, (t - uCue) / 300) : 1) * (1 - Math.min(1, Math.max(0, (t - uEnd) / FADE_MARKS)));
      rSet.update(found.turned ? found.turned(sR) : sR);  // (a rotoinversion's arc swept with its turn alone)
      rSet.fade(Math.min(1, t / fade) * back);
      tSet.update(sT);
      tSet.fade((t > tCue ? Math.min(1, (t - tCue) / 300) : 0) * back);
      const planeCue = rStart + r1Time + pause / 2;  // (with the camera's turn to it)
      planeSet_.fade((roto && t > planeCue ? Math.min(1, (t - planeCue) / 300) : 0) * back);
      const uPlaneCue = uStart + u1Time + pause / 2;
      uPlaneSet_.fade((uRoto && t > uPlaneCue ? Math.min(1, (t - uPlaneCue) / 300) : 0) * (1 - Math.min(1, Math.max(0, (t - uEnd) / FADE_MARKS))));
      uSet.update(rotation.turned ? rotation.turned(r) : rotation.progress(r));
      uSet.fade((t > uCue && uTime ? Math.min(1, (t - uCue) / 300) : 0) * (1 - Math.min(1, Math.max(0, (t - uEnd) / FADE_MARKS))));
      highlight(t >= rStart && t < rEnd ? 'r' : t >= tStart && t < tEnd ? 't' : t >= uStart && t < uEnd ? 'u' : null);
      render();
    };
    copy.frame = clock.frame(step);
    updatePlayer();
  }
  function viewNow() {  // the camera as it is, for glide(direction, up, duration, target, exact)
    return { direction: camera.position.clone().sub(controls.target), target: controls.target.clone(),
             exact: { up: camera.up.clone(), distance: camera.position.distanceTo(controls.target), zoom: camera.zoom } };
  }
  function aimTo(copy, [direction, up_], duration, goal) {  // a turn of the camera that a pause can interrupt
    const turn = { direction, up: up_, goal, duration, started: copy.elapsed, speed };
    copy.aiming = turn;
    glide(direction, up_, duration, goal, null, () => { if (copy.aiming === turn) copy.aiming = null; }, true);
  }
  function pauseOperation() {
    const copy = operation;
    if (!copy?.playing) return;
    copy.playing = false;
    if (gliding) {  // a turn of the camera, interrupted: finished after the pause
      clock.cancel(gliding);
      gliding = null;
    }
    if (copy.aiming) {
      const turn = copy.aiming;
      copy.pending = { ...turn, duration: Math.max(300, turn.duration - (copy.elapsed - turn.started) / turn.speed) };
      copy.aiming = null;
    }
    control(controls.target.clone());  // the camera free to turn
    copy.paused = viewNow();
    updatePlayer();
  }
  function resumeOperation() {  // the camera back to where it was at the pause (in Follow), then the clock on
    const copy = operation;
    if (!copy || copy.playing || copy.resuming) return;
    if (!followed(copy)) {
      copy.playing = true;
      updatePlayer();
      return;
    }
    copy.resuming = true;
    const { direction, target, exact } = copy.paused;
    glide(direction, exact.up, 600 / speed, target, exact, () => {
      copy.resuming = false;
      copy.playing = true;
      if (copy.pending) {
        const turn = copy.pending;
        copy.pending = null;
        aimTo(copy, [turn.direction, turn.up], turn.duration, turn.goal);
      }
      updatePlayer();
    });
    updatePlayer();
  }
  function letCameraGo(copy) {  // Follow switched off during an operation: the camera is left as it is, the visitor's
    if (gliding && (copy.aiming || copy.resuming)) {
      clock.cancel(gliding);
      gliding = null;
      control(controls.target.clone());
    }
    copy.aiming = copy.pending = null;
    copy.offset.set(0, 0, 0);  // nothing to come back from
    if (copy.resuming) {
      copy.resuming = false;
      copy.playing = true;
      updatePlayer();
    }
  }
  function finishOperation() {  // the end (or Stop): gently back, the camera too in Follow
    const copy = operation;
    if (!copy) return;
    copy.offset.set(0, 0, 0);  // the camera's way back is the glide home, not Reset's
    if (followed(copy)) glide(copy.home.direction, copy.home.exact.up, 2 * GENTLE / speed, copy.home.target, copy.home.exact, () => { homeView = null; });
    else homeView = null;
    stopOperation(false, true);
  }
  function removeCopy(copy) {
    if (copy.frame) clock.cancel(copy.frame);
    for (const label of copy.labels ?? []) { label.removeFromParent(); label.element.remove(); }
    copy.group.removeFromParent();
    copy.group.traverse(object => object.isInstancedMesh && object.dispose());
    copy.materials.forEach(material => material.dispose());
    for (const set of copy.marks ?? []) {
      set.materials.forEach(material => material.dispose());
      set.geometries.forEach(geometry => geometry.dispose());
      set.labelled.forEach(label => label.element.remove());  // HTML, not removed with the group
    }
    marked = false;
  }
  function unpan(copy, instant) {  // the camera back from where it went with the copy (Follow) to the cells shown
    if (!copy?.offset || copy.offset.lengthSq() < 1e-12) return;
    const back = copy.offset.clone().negate();
    copy.offset.set(0, 0, 0);
    if (instant) {
      camera.position.add(back);
      controls.target.add(back);
    } else {
      glide(camera.position.clone().sub(controls.target), camera.up.clone(), 600);
    }
  }
  // The copy fades away and the structure comes back: at once, quickly (Reset), or gently at the end of an
  // operation (the atoms first, then the polyhedra and the rest).
  function stopOperation(instant = false, gentle = false) {
    const copy = operation;
    operation = null;
    if (!gentle) homeView = null;
    highlight(null);
    unpan(copy, instant);
    clock.clear(restoreTimer);
    const time = gentle ? GENTLE / speed : FADE;
    if (copy && instant) {
      removeCopy(copy);
    } else if (copy) {
      if (copy.frame) clock.cancel(copy.frame);
      copy.frame = null;
      copy.materials.forEach(material => { material.transparent = true; material.needsUpdate = true; });
      const began = clock.now();
      const step = now => {
        const t = Math.min(1, (now - began) / time);
        copy.materials.forEach(material => { material.opacity = (1 - t) * material.userData.full; });
        if (t < 1) copy.marks?.forEach(set => { const k = set.k; set.fade(k * (1 - t)); set.k = k; });
        if (t >= 1) removeCopy(copy);
        render();
        if (t < 1) clock.frame(step);
      };
      clock.frame(step);
    }
    if (operating && gentle) {
      operating = false;
      restoring = true;
      filter({ duration: GENTLE / speed });
      restoreTimer = clock.later(() => { restoring = false; filter({ duration: GENTLE / speed }); }, GENTLE / speed);
    } else if (operating || restoring) {
      operating = restoring = false;
      filter({ instant });
    }
    if (instant && controls) render();
    updatePlayer();
  }
  function chooseOperation(index, play = false) {  // show its card; a click also plays it
    if (!play) stopOperation();
    chosen = index;
    localChosen = null;
    ofRegime('.sym-op').forEach(button => {
      button.classList.toggle('active', Number(button.dataset.op) === index);
      if (Number(button.dataset.op) === index) button.scrollIntoView({ block: 'nearest' });
    });
    ofRegime('.sym-card').forEach(card => { card.hidden = Number(card.dataset.op) !== index; });
    ofRegime('.sym-chosen:not(.sym-chosen-local)').forEach(cards => { cards.hidden = false; });
    updatePlayer();
    if (play) applyOperation();
  }

  function updatePlayer() {  // which of Play, Pause and Stop apply (none while a film is made); Record's state
    if (!playerBox) return;
    const copy = operation;
    const ready = localChosen !== null ? Boolean(localOperations[localChosen]) : chosen !== null && Boolean(operations[chosen]);
    playerBox.querySelector('[data-play]').disabled = Boolean(filming) || !ready || Boolean(copy && (copy.playing || copy.resuming));
    playerBox.querySelector('[data-pause]').disabled = Boolean(filming) || !copy?.playing;
    playerBox.querySelector('[data-stop]').disabled = Boolean(filming) || !copy;
    const record_ = playerBox.querySelector('[data-record]'), name = filming ? 'Stop Recording' : armed ? 'Cancel Recording' : 'Record';
    record_.classList.toggle('active', Boolean(filming || armed));  // (red: on, or recording)
    record_.title = name;
    record_.setAttribute('aria-label', name);
    playerBox.querySelectorAll('[data-speed], [data-follow]').forEach(button => { button.disabled = Boolean(filming); });
  }

  // A film of what the player plays (A21). Record turned on (armed), the next operation played, however it is played
  // (Play, or an operation clicked), is filmed, and the file given when it ends (Record All, every operation listed in
  // one film, taken away: the user's, 12 November). It is named for a second (its card in the view's corner, drawn into
  // the frames as the labels are) and then played to its end, the camera home again; a still second after, so that the
  // film loops cleanly. Meanwhile the animations run on a clock stepped a frame at a time (film.js), each frame
  // drawn as Save PNG draws the view, and the page is still but for Record, which (or Escape) stops the film, nothing
  // kept.
  const STILL = 1000;  // ms
  const STOPPED = Symbol('stopped');
  // At rest before a film, on the page's clock: what plays stopped, the camera where it was before it (at once), the
  // view's turn and the fades ended.
  function filmRest() {
    const home = operation?.home ?? homeView;
    stopOperation(true);
    if (gliding) { clock.cancel(gliding); gliding = null; control(controls.target.clone()); }
    if (home) {
      camera.position.copy(home.target).add(home.direction);
      camera.up.copy(home.exact.up);
      camera.zoom = home.exact.zoom;
      camera.lookAt(home.target);
      camera.updateProjectionMatrix();
      control(home.target.clone());
      homeView = null;
    }
    settle();
    if (fadeFrame) { clock.cancel(fadeFrame); fadeFrame = null; }
  }
  async function record({ format = 'gif', aspect = 16 / 9, height: shorter = 720, rate = 30, play, card = true, symbol = true, original = null }) {
    if (filming || disposed || !symmetryPage) return;
    armed = null;
    const fps = rateOf(format, rate), step = 1000 / fps;
    const [width, height] = filmSize(aspect, shorter);  // (whatever the window's: the stage has its shape since Record was turned on)
    const film = filming = { cancelled: false };
    const rest = filmRest;
    rest();
    const turning = spinning;
    if (turning) spin(false);
    const quiet = [panel.querySelector('.viewer-head'), side, panel.querySelector('.viewer-foot'), document.querySelector('.topbar')].filter(Boolean);
    quiet.forEach(element => { element.inert = true; });
    panel.classList.add('filming');
    // (the annotations asked for, the others left out of the film and off the stage while it is made)
    panel.classList.toggle('film-no-card', !card);
    panel.classList.toggle('film-no-symbol', !symbol);
    filmOriginal = original;
    updatePlayer();
    const progress = control_('div', { className: 'viewer-progress' });
    stage.append(progress);
    const stepped = steppedClock();
    let output = null;
    try {
      output = await filmWriter(format, width, height, fps);
      Object.assign(clock, { now: stepped.now, frame: stepped.frame, cancel: stepped.cancel, later: stepped.later, clear: stepped.clear });
      const canvas = document.createElement('canvas');
      if (format === 'gif') canvas.getContext('2d', { willReadFrequently: true });  // (each frame read back for its colours)
      const shoot = async done => {
        if (film.cancelled || disposed) throw STOPPED;
        stepped.advance(step);
        draw(canvas, width, height, undefined, settings.background, { settled: false });
        frame();
        progress.style.width = `${100 * done}%`;
        await output.add(canvas);
      };
      showFilmCard();
      for (let t = 0; t < STILL - 1; t += step) await shoot(0);
      play();
      for (let frames = 0; (operation || !stepped.idle()) && frames < 600 * fps; frames++) {  // (to the end, the camera home)
        await shoot(operation ? Math.min(1, operation.elapsed / operation.homeward) : 1);
      }
      for (let t = 0; t < STILL - 1; t += step) await shoot(1);
      const blob = await output.finish();
      if (!film.cancelled && !disposed) download(blob, `${panel.dataset.name || 'cell'}.${format}`);
    } catch (error) {
      output?.cancel();
      if (error !== STOPPED) console.error(error);
      if (!disposed) rest();
    } finally {
      stepped.stop();
      Object.assign(clock, PAGE_CLOCK);
      quiet.forEach(element => { element.inert = false; });
      filming = null;
      filmOriginal = null;
      if (!disposed) {
        panel.classList.remove('filming', 'film-no-card', 'film-no-symbol');
        progress.remove();
        filmCard.hidden = true;
        shapeStage(null);
        if (turning) spin(true);
        render();
        updatePlayer();
      }
    }
  }
  // A film of one turn of the view (the user's, 4 November: "record the crystal doing a rotation like it does during
  // the 'Auto' setting in one 360 deg turn so it can loop"): the head's Record, its card's choices, then at once one
  // whole turn about the view's vertical, the way Auto turns it, in as many frames as its length takes, the last one
  // step short of the first, so that the film loops without a seam. Made as a film of an operation is (record): the
  // stage in the film's shape, the animations on a stepped clock, the page still but for Record, which (or Escape)
  // stops it, nothing kept; the view as it was after, Auto as it was.
  async function recordTurn({ format = 'mp4', aspect = 1, height: shorter = 720, rate = 30, length = 20 } = {}) {
    if (filming || disposed) return;
    const fps = rateOf(format, rate), step = 1000 / fps, frames = Math.round(length * fps);
    const [width, height] = filmSize(aspect, shorter);
    const film = filming = { cancelled: false };
    filmRest();
    const turning = spinning;
    if (turning) spin(false);
    shapeStage(aspect);
    await new Promise(go => requestAnimationFrame(() => requestAnimationFrame(go)));
    settle();  // (what the new shape asks for, a rebuild, done before the first frame: or it is unlike the last)
    const target = controls.target.clone(), offset = camera.position.clone().sub(target), up_ = camera.up.clone(), axis_ = up_.clone().normalize();
    const turnButton = panel.querySelector('[data-film-turn]');
    const quiet = [...panel.querySelectorAll('.viewer-head button'), side, panel.querySelector('.viewer-foot'), document.querySelector('.topbar')]
      .filter(element => element && element !== turnButton);
    quiet.forEach(element => { element.inert = true; });
    panel.classList.add('filming');
    showTurnButton();
    const progress = control_('div', { className: 'viewer-progress' });
    stage.append(progress);
    const stepped = steppedClock();
    let output = null;
    try {
      output = await filmWriter(format, width, height, fps);
      Object.assign(clock, { now: stepped.now, frame: stepped.frame, cancel: stepped.cancel, later: stepped.later, clear: stepped.clear });
      const canvas = document.createElement('canvas');
      if (format === 'gif') canvas.getContext('2d', { willReadFrequently: true });  // (each frame read back for its colours)
      for (let k = 0; k < frames; k++) {
        if (film.cancelled || disposed) throw STOPPED;
        // (as OrbitControls turns it: its azimuth less and less, the camera carried the other way about the vertical)
        camera.position.copy(target).add(offset.clone().applyAxisAngle(axis_, -2 * Math.PI * k / frames));
        camera.up.copy(up_);
        camera.lookAt(target);
        stepped.advance(step);
        draw(canvas, width, height, undefined, settings.background, { settled: false });
        frame();
        progress.style.width = `${100 * (k + 1) / frames}%`;
        await output.add(canvas);
      }
      const blob = await output.finish();
      if (!film.cancelled && !disposed) download(blob, `${panel.dataset.name || 'cell'}-turn.${format}`);
    } catch (error) {
      output?.cancel();
      if (error !== STOPPED) console.error(error);
    } finally {
      stepped.stop();
      Object.assign(clock, PAGE_CLOCK);
      quiet.forEach(element => { element.inert = false; });
      filming = null;
      if (!disposed) {
        camera.position.copy(target).add(offset);
        camera.up.copy(up_);
        camera.lookAt(target);
        panel.classList.remove('filming');
        progress.remove();
        shapeStage(null);
        if (turning) spin(true);
        render();
        showTurnButton();
      }
    }
  }
  // (the head's Record: its card; while a turn is filmed, red, and a click stops it)
  const turnFilms = turnPopover(panel.querySelector('[data-film-turn]'), choices => recordTurn(choices), { formats: FORMATS, signal });
  panel.querySelector('[data-film-turn]').addEventListener('click', () => { if (filming) filming.cancelled = true; else turnFilms.toggle(); });
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && filming) filming.cancelled = true; }, { signal });
  function showTurnButton() {
    const button = panel.querySelector('[data-film-turn]'), name = filming ? 'Stop Recording' : 'Record one turn of the view';
    button.classList.toggle('active', Boolean(filming));
    button.title = name;
    button.setAttribute('aria-label', name);
  }
  // The stage in a film's shape (aspect, width over height) while Record is on or a film is made: its shorter side
  // FILM_SIDE px whatever the window (a tall film's its width), so that a film's labels and cards are the same size in
  // its frames from any window (the user's: a film was the window's shape and size), and the same in a 1080p film of
  // any shape; in the middle of its place, zoomed out where it does not fit. What is seen is what is filmed. The view
  // keeps its zoom against its fit (fitFor), and so does the view an operation goes back to: a view not zoomed by hand
  // fills a film's frame alike from any window. null: its own again. Again as the window changes.
  const FILM_SIDE = 540;  // CSS px (720p: each a third larger in the film)
  let shapedFor = null;
  function fitFor() {  // the view's fit to the stage as it is, as it looks now: orthographic, its zoom; perspective, its distance
    const [x, y] = spread();
    if (camera.isOrthographicCamera) return Math.min(camera.right / x, camera.top / y) * 0.94;
    const slope = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return Math.max(y / slope, x / (slope * camera.aspect)) / 0.94;  // (view's, less its 0.5 reach)
  }
  function fitAlong(view_) {  // fitFor, the camera looking as view_ does ({ direction, target, exact }: viewNow's); then back
    const was = viewNow();
    const look = ({ direction, target, exact }) => {
      camera.position.copy(target).add(direction);
      camera.up.copy(exact.up);
      camera.lookAt(target);
    };
    look(view_);
    const fit = fitFor();
    look(was);
    return fit;
  }
  function shapeStage(aspect) {
    if (!controls) { shapeStage_(aspect); return; }
    // The camera's view, and those an operation goes back to, each as far from its own fit after as before.
    const views_ = [viewNow(), ...new Set([homeView, operation?.home].filter(Boolean))];
    const before = views_.map(fitAlong);
    shapeStage_(aspect);
    views_.forEach((view_, n) => {
      const k = fitAlong(view_) / before[n];
      if (camera.isOrthographicCamera) { view_.exact.zoom *= k; return; }
      view_.exact.distance = (view_.exact.distance - 0.5 * reach) * k + 0.5 * reach;
      view_.direction.setLength(view_.exact.distance);
    });
    const [now] = views_;
    camera.zoom = now.exact.zoom;
    camera.position.copy(now.target).add(now.direction);
    camera.updateProjectionMatrix();
    fitted = [...size];  // (not fitted again by the stage's observer)
    controls.update();
    render();
  }
  function shapeStage_(aspect) {
    shapedFor = aspect;
    stage.style.width = stage.style.height = stage.style.zoom = '';
    panel.classList.remove('film-shaped');
    if (aspect === null) { frame(); return; }
    const [w, h] = [stage.clientWidth, stage.clientHeight], border = stage.offsetWidth - stage.clientWidth;  // (its own place)
    const [fw, fh] = aspect >= 1 ? [Math.round(FILM_SIDE * aspect), FILM_SIDE] : [FILM_SIDE, Math.round(FILM_SIDE / aspect)];
    panel.classList.add('film-shaped');
    stage.style.width = `${fw + border}px`;
    stage.style.height = `${fh + border}px`;
    const zoom = Math.min(1, (w + border) / (fw + border), (h + border) / (fh + border));
    if (zoom < 1) stage.style.zoom = String(zoom);
    frame();
  }
  window.addEventListener('resize', () => { if (shapedFor !== null && !filming) shapeStage(shapedFor); }, { signal });
  function showFilmCard() {  // the operation chosen, as the sidebar's card has it; below the key of sublattices where it shows
    const card = localChosen !== null ? symmetryPage.querySelector('.sym-chosen-local .sym-card')
      : ofRegime('.sym-chosen:not(.sym-chosen-local) .sym-card').find(each => !each.hidden);
    filmCard.innerHTML = card?.innerHTML ?? '';
    filmCard.style.top = classKey.offsetHeight ? `${classKey.offsetTop + classKey.offsetHeight + 6}px` : '';
    filmCard.hidden = false;
  }
  // The filters under Symmetry Operations: in each pair (proper or improper, U = 1 or not, t = 0 or not) one
  // pill or none; an element is listed when it has every property asked for, and a list or a heading with
  // nothing left in it goes too.
  const asked = {};
  function filterOperations() {
    ofRegime('.sym-op').forEach(button => {
      button.hidden = Object.entries(asked).some(([key, value]) => value !== null && button.dataset[key] !== value);
    });
    for (const container of ofRegime('.sym-list, .sym-part, .sym-group')) {
      container.hidden = !container.classList.contains('sym-empty') && ![...container.querySelectorAll('.sym-op')].some(button => !button.hidden);
    }
  }
  symmetryPage?.querySelectorAll('.sym-filter').forEach(pair => pair.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => {
      const key = pair.dataset.key;
      asked[key] = asked[key] === button.dataset.value ? null : button.dataset.value;
      pair.querySelectorAll('button').forEach(other => other.classList.toggle('active', other.dataset.value === asked[key]));
      filterOperations();
    });
  }));
  if (symmetryPage && playerBox) {
    symmetryPage.querySelectorAll('.sym-lists .sym-op').forEach(button => {  // each regime's against its own operations
      const own_ = operationsOf(SYMMETRIES[button.closest('[data-regime]')?.dataset.regime ?? 'crystal']);
      if (!own_[Number(button.dataset.op)]) button.classList.add('unplaced');
      button.addEventListener('click', () => chooseOperation(Number(button.dataset.op), true));
    });
    // N2: an operation's element under the pointer (the group's lists' or an atom's or bond's own), drawn in red as it is
    // while it plays, nothing played (the user's): its axis and angle, its plane, its centre, a screw's or glide's
    // translation, a translation's arrow from the cells' middle (the user's: translations too); nothing for the
    // identity, nor while an operation is shown. After 180 ms, then at once from button to button, as the cards.
    // The element itself (x → Wx + τ as it is, not the player's R then t): of its copies by the lattice, the one with
    // the least screw or glide translation (its own), then nearest the cells' middle.
    const elementOf = (w, tau) => {
      const plain = motion(w, tau);
      if (plain.kind === 'translation' || plain.kind === 'none') return plain;  // (a translation: itself, as listed)
      const { lattice, centerings } = sym, middle = center.toArray();
      let best = null, least = Infinity;
      for (const centring of centerings) {
        for (const i of [-2, -1, 0, 1, 2]) for (const j of [-2, -1, 0, 1, 2]) for (const k of [-2, -1, 0, 1, 2]) {
          const L = add3(centring, add3(add3(scale3(lattice[0], i), scale3(lattice[1], j)), scale3(lattice[2], k)));
          const found = motion(w, add3(tau, L));
          const off = sub3(middle, found.centre);
          const n = found.axis;
          const distance = found.kind === 'inversion' ? Math.hypot(...off)
            : found.kind === 'mirror' ? Math.abs(dot3(off, n))
            : Math.hypot(...sub3(off, scale3(n, dot3(off, n))));  // (an axis: the middle's distance from it)
          const cost = 1e3 * Math.hypot(...(found.slide ?? [0, 0, 0])) + distance;
          if (cost < least) { least = cost; best = found; }
        }
      }
      return best;
    };
    // An operation's element drawn while it is hovered (preview); and pinned by a right-click (the user's: "put it in
    // the hover state so I can see the axis"; "with more than one symmetry too"): each kept drawn, whatever the pointer
    // does after, the view turned too, others hovered over them; one let go by a right-click on it again, all of them
    // by a click anywhere (on an operation, which plays it, too) or Escape.
    let preview = null, previewed = null, previewTimer = 0;
    const pins = new Map();  // button -> its marks
    const marksOf = button => {  // (its element drawn, or null: the identity)
      const local = button.dataset.local !== undefined;
      const action = local ? localOperations[Number(button.dataset.local)]?.exact : operations[Number(button.dataset.op)];
      if (!action) return null;
      const [w, tau] = action;
      const found = local ? (() => {  // (an atom's or bond's own: about their middle)
        const middle = scale3(localAtoms.reduce((sum, atom) => add3(sum, atom.position.toArray()), [0, 0, 0]), 1 / localAtoms.length);
        return motion(w, sub3(middle, apply3(w, middle)));
      })() : elementOf(w, tau);
      if (!found || found.kind === 'none' || (found.kind === 'translation' && Math.hypot(...found.slide) < 1e-6)) return null;  // (the identity)
      const set = spaceMarks(found);
      if (found.kind === 'rotoinversion') set.plane(new THREE.Vector3(...found.centre), new THREE.Vector3(...found.axis), 1.7 * reach);
      set.update(1);
      set.fade(1);
      scene.add(set.group);
      marked = true;
      return set;
    };
    const putAway = set => {
      set.group.removeFromParent();
      set.materials.forEach(material => material.dispose());
      set.geometries.forEach(geometry => geometry.dispose());
      set.labelled.forEach(label => label.element.remove());
    };
    const unmarked = () => { if (!operation && !preview && !pins.size) marked = false; };
    const endPreview = () => {
      clearTimeout(previewTimer);
      previewed = null;
      if (!preview) return;
      putAway(preview);
      preview = null;
      unmarked();
      render();
    };
    const startPreview = button => {
      endPreview();
      previewed = button;
      if (operation || operating || restoring || filming || pins.has(button)) return;
      preview = marksOf(button);
      if (preview) render();
    };
    const unpin = button => {
      putAway(pins.get(button));
      pins.delete(button);
      button.classList.remove('pinned');
      unmarked();
      render();
    };
    const unpinAll = () => { [...pins.keys()].forEach(unpin); };
    symmetryPage.addEventListener('pointerover', event => {
      if (event.pointerType !== 'mouse') return;
      const button = event.target instanceof Element ? event.target.closest('.sym-op') : null;
      if (!button || button === previewed) return;
      clearTimeout(previewTimer);
      if (preview) startPreview(button);
      else previewTimer = setTimeout(() => startPreview(button), 180);
    });
    symmetryPage.addEventListener('pointerout', event => {
      const to = event.relatedTarget instanceof Element ? event.relatedTarget.closest('.sym-op') : null;
      if (to && to === event.target.closest?.('.sym-op')) return;  // (within the button)
      if (!to) endPreview();
    });
    symmetryPage.addEventListener('pointerdown', event => { if (event.button !== 2) { endPreview(); unpinAll(); } }, true);  // (a click plays it: its own marks)
    symmetryPage.addEventListener('contextmenu', event => {
      const button = event.target instanceof Element ? event.target.closest('.sym-op') : null;
      if (!button) return;
      event.preventDefault();
      if (pins.has(button)) { unpin(button); return; }
      if (operation || operating || restoring || filming) return;
      if (previewed === button) endPreview();  // (its hover's marks become the pin's)
      const set = marksOf(button);
      if (!set) return;  // (the identity: nothing to keep)
      pins.set(button, set);
      button.classList.add('pinned');
      previewed = button;  // (hovered still: not drawn twice)
      render();
    });
    // (a click anywhere else lets them all go; a drag, turning the view, does not)
    let downAt = null;
    window.addEventListener('pointerdown', event => { downAt = event.button === 0 ? [event.clientX, event.clientY] : null; }, { capture: true, signal });
    window.addEventListener('pointerup', event => {
      if (pins.size && downAt && Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]) < 5) unpinAll();
      downAt = null;
    }, { capture: true, signal });
    window.addEventListener('keydown', event => { if (pins.size && event.key === 'Escape' && !event.defaultPrevented) unpinAll(); }, { signal });
    endPreview_ = () => { endPreview(); unpinAll(); };
    // A switch of group: what is playing stops, and the page starts again with the new group's elements (its
    // identity chosen where the page is shown), the filters as they were.
    regimeSwitch?.querySelectorAll('[data-regime-choice]').forEach(button => button.addEventListener('click', () => {
      const next = button.dataset.regimeChoice;
      if (next === regime) return;
      stopOperation(true);
      ofRegime('.sym-chosen').forEach(cards => { cards.hidden = true; });
      regime = next;
      // (the symmetry elements the new group's: N22)
      elementsRegime = next;
      elementsFound = null;
      if (['axes', 'planes', 'centres', 'lattice'].some(key => settings.elements[key])) { hideTip(); rebuild(); }
      sym = SYMMETRIES[regime] ?? null;
      operations = operationsOf(sym);
      chosen = null;
      symmetryPage.querySelectorAll('.sym-lists').forEach(lists => { lists.hidden = lists.dataset.regime !== regime; });
      regimeSwitch.querySelectorAll('[data-regime-choice]').forEach(other => {
        other.classList.toggle('active', other === button);
        other.setAttribute('aria-pressed', String(other === button));
      });
      // (the filter of U, the new group's: primed or not; U = 1 or not)
      const labels = regime === 'spin' ? [math(options.katex, '\\mathbf{U} = 1'), math(options.katex, '\\mathbf{U} \\neq 1')] : ['Unprimed', 'Primed'];
      symmetryPage.querySelectorAll('.sym-filter[data-key="spin"] button').forEach((other, n) => { other.innerHTML = labels[n]; });
      filterOperations();
      if (!symmetryPage.hidden) chooseIdentity();
      else updatePlayer();
      showSelection();  // (N1's list, the new group's)
    }));
    playerBox.querySelector('[data-play]').addEventListener('click', () => {
      if (operation && !armed) resumeOperation();  // (Record on: played again from its start, and filmed)
      else if (localChosen !== null) applyOperation(localOperations[localChosen].exact, { atoms: localAtoms });
      else applyOperation();
    });
    playerBox.querySelector('[data-pause]').addEventListener('click', pauseOperation);
    // Record: its card (Record turns it on); on, or filming, a click turns it off or stops the film.
    films = filmPopover(playerBox.querySelector('[data-record]'), choices => { armed = choices; shapeStage(choices.aspect); updatePlayer(); }, { formats: FORMATS, signal });
    const recordOff = () => { if (filming) filming.cancelled = true; else if (armed) { armed = null; shapeStage(null); updatePlayer(); } else return false; return true; };
    playerBox.querySelector('[data-record]').addEventListener('click', () => { if (!recordOff()) films.toggle(); });
    window.addEventListener('keydown', event => { if (event.key === 'Escape') recordOff(); }, { signal });
    playerBox.querySelector('[data-stop]').addEventListener('click', finishOperation);
    const speeds = [...playerBox.querySelectorAll('[data-speed]')];
    speeds.forEach(button => button.addEventListener('click', () => {
      speed = Number(button.dataset.speed);
      speeds.forEach(other => other.classList.toggle('active', other === button));
    }));
    const followButton = playerBox.querySelector('[data-follow]');
    followButton.addEventListener('click', () => {
      following = !following;
      followButton.classList.toggle('active', following);
      followButton.setAttribute('aria-pressed', String(following));
      if (!following && operation) letCameraGo(operation);
      if (following && operation) operation.rebase = true;
    });
  }

  // The Interactions page: its spins' sites (spinSites: the magnetic ones), the bonds between them
  // (src/analysis/interactions.js, options.interactions).
  if (interactionsPage) {
    const raw = data.sites.map(([, x, y, z]) => [x, y, z]);  // (the file's fractions, as the model has them)
    interactions = createInteractionsPage(interactionsPage, {
      THREE, model: options.interactions, katex: options.katex, group: bondGroup, spinSites, pseudo: options.pseudo ?? null, dropdown,
      siteName,
      siteSymmetry: index => (data.site_info?.[index] ? siteSymmetry(data.site_info[index]) : ''),
      wyckoff: (index, shown) => (data.site_info?.[index]?.[1] ? wyckoffToggle(data.site_info[index][1], shown) : ''),
      atoms: () => atoms,
      vector: ({ i, j, shift }) => cartesian([0, 1, 2].map(k => raw[j][k] + shift[k] - raw[i][k])).toArray(),
      bondOf: (p, q) => {
        const [fp, fq] = [p, q].map(atom => atom.position.clone().applyMatrix3(toFractional).toArray());
        const [i, j] = [p.site.index, q.site.index];
        return { i, j, shift: [0, 1, 2].map(k => Math.round(fq[k] - fp[k] - (raw[j][k] - raw[i][k]))) };
      },
      dim: (on, through = false) => {
        if (bondFocus === on && seeThrough === (on && through)) return;
        bondFocus = on;
        seeThrough = on && through;
        filter();
      },
      render: () => { if (controls) render(); },  // (not before the view is set up)
      clearSelection: () => { selection = []; showSelection(); },
      addBonds: bond => addBondsLike(bond),
      removeBonds: bond => removeBondsLike(bond),
      bondDrawn: bond => bondDrawn(bond),
      // A site's atoms' look (their colour and size as drawn), for the ends of an orbit's bonds.
      look: index => {
        const site = sites[index], drawn = atoms.find(atom => atom.site === site) ?? extra.find(atom => atom.site === site);
        const color = new THREE.Color().setRGB(...(settings.siteColours[orbitOf(site)]?.colour ? rgbOf(settings.siteColours[orbitOf(site)].colour) : colourOf(data.species[site.species])), THREE.SRGBColorSpace);
        return { color, radius: drawn?.radius ?? (major[site.species] ? RADIUS.magnetic : RADIUS.other) * settings.atomScale };
      },
    });
    interactions.describe();
  }

  // Start: build, fit the default view, and wire the switches. The stage may not have its final shape yet (narrower, at
  // first): until the view is moved, it is fitted again as the stage settles, else a tall cell would be cut off.
  build();
  let fitted = null;
  const resizing = new ResizeObserver(() => {  // (not frame itself: it would take the observer's arguments for a size)
    frame();
    if (!moved && fitted && (size[0] !== fitted[0] || size[1] !== fitted[1])) { views.reset(); fitted = [...size]; }
  });
  resizing.observe(stage);
  frame();
  views.reset();
  fitted = [...size];
  moved = false;

  panel.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => glides[button.dataset.view]()));
  panel.querySelectorAll('[data-projection]').forEach(button => button.addEventListener('click', () => project(button.dataset.projection)));
  momentsChip?.addEventListener('click', () => {
    momentsShown = { on: 'ghost', ghost: 'off', off: 'on' }[momentsShown];
    filter();
  });
  legend.forEach(item => item.addEventListener('click', () => {
    const species = Number(item.dataset.index);
    shown[species] = { on: 'ghost', ghost: 'off', off: 'on' }[shown[species]];  // shown, faded (as Magnetic Only fades), hidden
    filter();
  }));
  magneticSwitch.addEventListener('click', () => {
    const only = !magneticOnly();
    shown.forEach((_, species) => { shown[species] = !only || hasMoments[species] ? 'on' : 'ghost'; });
    filter();
  });
  polyhedraSwitch.addEventListener('click', () => {
    polyhedraShown = !polyhedraShown;
    filter();
  });
  disksSwitch?.addEventListener('click', () => {
    settings.disks = !settings.disks;
    filter();
  });
  sublatticesSwitch.addEventListener('click', () => {  // (the Display page's checkbox follows)
    settings.sublattices = !settings.sublattices;
    sublatticesBox.show(settings.sublattices);
    rebuild();
    showClasses();
    filter();
  });
  bondsSwitch.addEventListener('click', () => {
    bondsShown = !bondsShown;
    filter();
  });

  // Keys while the pointer is over the view: a, b, c (views), r (reset), p (polyhedra).
  let over = false;
  stage.addEventListener('pointerenter', () => { over = true; });
  stage.addEventListener('pointerleave', () => { over = false; });
  window.addEventListener('keydown', event => {
    if (!over || event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    const key = event.key.toLowerCase();
    if (key === 'a' || key === 'b' || key === 'c') glides[key]();
    else if (key === 'r') glides.reset();
    else if (key === 'p' && hasPolyhedra) { polyhedraShown = !polyhedraShown; filter(); }
    else return;
    event.preventDefault();
  }, { signal });

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (filming) filming.cancelled = true;
    disposal.abort();
    resizing.disconnect();
    if (operation) removeCopy(operation);
    endPreview_?.();
    clock.clear(restoreTimer);
    for (const frame_ of [gliding, fadeFrame]) if (frame_) clock.cancel(frame_);
    if (spinFrame) cancelAnimationFrame(spinFrame);
    spinning = false;
    clearTimeout(tipTimer);
    controls?.dispose();
    letGo();
    content.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
    for (const thing of owned) thing.dispose();
    for (const thing of [...spheres.values(), coarseSphere, coarseStick, shaftGeometry, headGeometry, coarseShaft, coarseHead, diskGeometry, rimGeometry, stick, studioCube, studioSky, studioLamp.material, ...studioScene.children.map(o => o.geometry), ...[studioMap, roomMap].filter(Boolean), pmrem, ringTexture, measureMaterial, glyphGeometry, ...glyphs.values()]) thing.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    document.querySelectorAll('.side-menu-list').forEach(list => list.remove());
    panel.remove();
  }
  // Where each atom of the cells shown is on the stage (CSS px), for whoever drives the view (the tests).
  function positions() {
    const box = renderer.domElement.getBoundingClientRect();
    return atoms.map(atom => {
      const p = atom.position.clone().project(camera);
      return { site: atom.site.index, label: atom.site.info?.[0] ?? '', species: data.species[atom.species], at: atom.position.toArray(), outer: Boolean(atom.outer),
               x: box.left + (p.x + 1) / 2 * box.width, y: box.top + (1 - p.y) / 2 * box.height, depth: p.z };
    });
  }
  // The hover's card at a point of the page (client px), as HTML, or '' (for the tests).
  const cardAt = (x, y) => { const found = under({ clientX: x, clientY: y }); return !found ? '' : typeof found === 'string' ? found : tipCard(found); };
  pages.forEach(splitPage);  // (each page with a Selection: the selection in a pane of its own)
  sideHandle(panel);
  panel.classList.add('ready');
  // (for the tests: how many bonds and atoms beyond the cells an operation's moving copy carries)
  const carriedCount = () => operation?.carried?.reduce((sum, { mesh }) => sum + mesh.count, 0) ?? 0;
  const hiddenKeys = () => [...hidden];  // (what is hidden by hand: kept with one's own files, the recent files)
  const classLooks = () => structuredClone(settings.bondClasses);  // (and the bonds' classes' own looks: A33)
  const ownColoursKept = () => structuredClone({ sites: settings.siteColours, atoms: settings.atomColours, classes: settings.classColours });  // (and its own colours: A38)
  // This GPU timed (./gpu.js): a frame as it is drawn now, at the stage's size: empty (cleared alone: the wait for the
  // GPU by itself), plain, with Shadows, and with Occlusion too. Two frames first, not counted (its shaders made); then
  // batches of `frames` drawn back to back and waited for once (a pixel read back), the middle of three (one, where it is
  // far over the budget); ms a frame. Occlusion not timed where Shadows is already over (null).
  async function timeGpu(frames = 4) {
    await loadOcclusion();
    if (disposed || !occlusion) return null;
    const gl = renderer.getContext(), pixel = new Uint8Array(4), was = { shadows: settings.shadows, occlusion: settings.occlusion };
    const finished = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const time = draw => {
      draw();
      draw();
      finished();
      const batches = [];
      for (let b = 0; b < 3; b++) {
        const start = performance.now();
        for (let n = 0; n < frames; n++) draw();
        finished();
        batches.push((performance.now() - start) / frames);
        if (batches[b] > 3 * BUDGET) break;
      }
      return batches.sort((x, y) => x - y)[Math.floor((batches.length - 1) / 2)];
    };
    const drawn = state => () => { Object.assign(settings, state); paint(); };
    const times = { empty: time(() => renderer.clear()), plain: time(drawn({ shadows: false, occlusion: 0 })) };
    times.shadows = time(drawn({ shadows: true, occlusion: 0 }));
    times.both = times.shadows - times.empty > BUDGET ? null : time(drawn({ shadows: true, occlusion: 1 }));
    // (Clearcoat: with what the device affords of Shadows and Occlusion, its atoms, bonds and arrows coated)
    const afford = verdict(times), coats = Object.fromEntries(COATS.map(key => [key, settings[key]]));
    Object.assign(settings, Object.fromEntries(COATS.map(key => [key, true])));
    build();
    times.coat = time(drawn({ shadows: afford.shadows, occlusion: afford.occlusion ? 1 : 0 }));
    Object.assign(settings, coats, was);
    build();
    render();
    return times;
  }
  // (the first time on this GPU, under no automation, once the view has settled and is seen at a size worth timing (a
  // hidden page's, or one not laid out, timed nothing: 0.6 ms in a pane 0 px wide), else again every 2 s: the verdict
  // kept, and made the defaults now, the settings too where no default of one's own sets them; every look but VESTA's
  // with them)
  if (!gpu && !navigator.webdriver) {
    const worthTiming = () => document.visibilityState === 'visible' && stage.clientWidth >= 200 && stage.clientHeight >= 200;
    setTimeout(async function timeWhenSeen() {
      if (disposed) return;
      if (!worthTiming()) { setTimeout(timeWhenSeen, 2000); return; }
      const times = await timeGpu();
      if (!times || disposed) return;
      const found = keepVerdict(gpuName(renderer.getContext()), times);
      Object.assign(DEFAULTS, { shadows: found.shadows, occlusion: found.occlusion ? 1 : 0 }, Object.fromEntries(COATS.map(key => [key, found.clearcoat])));
      shadowsBox.setDefault(DEFAULTS.shadows);
      occlusionControl.setDefault(DEFAULTS.occlusion);
      coatBoxes.forEach(box => box.setDefault(found.clearcoat));
      for (const [key, , style] of LOOKS) if (key !== 'vesta') Object.assign(style.set, { shadows: DEFAULTS.shadows, occlusion: DEFAULTS.occlusion }, Object.fromEntries(COATS.map(coat => [coat, found.clearcoat])));
      const coated = COATS.some(key => !(key in saved) && settings[key] !== DEFAULTS[key]);
      for (const key of ['shadows', 'occlusion', ...COATS]) if (!(key in saved)) settings[key] = DEFAULTS[key];
      shows.forEach(show => show());
      relight();
      if (coated) rebuild();
    }, 1500);
  }
  // (for the tests: the floor's up and its height along it, or null)
  const floorPlace = () => (floorMesh && floorUp ? { up: floorUp.toArray(), height: floorMesh.position.dot(floorUp), shown: floorMesh.visible } : null);
  return { dispose, panel, image, vector, positions, cardAt, carriedCount, hiddenKeys, classLooks, ownColours: ownColoursKept, timeGpu, floorPlace };
}

const escapeHtml = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The HTML laid over the drawing (labels, measurements, the sublattice key) drawn into an image of the stage, scaled
// by `scale`: each box's background and borders, and each piece of text in its own font and colour, with its white
// halo (text-shadow), turned as it is on the screen, and as faded as it is there (its own opacity and its boxes').
// So the image is what the screen shows. Under a CSS zoom (a film's stage where the window is small) the boxes'
// places are the screen's, zoomed (at `scale` / zoom), and their sizes in their own CSS px (at `scale`).
function drawOverlay(context, roots, canvas, scale) {
  const origin = canvas.getBoundingClientRect();
  const place = scale / ((origin.width / canvas.clientWidth) || 1);
  const visible = element => {
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && !element.hidden && Number(style.opacity) > 0;
  };
  const alphas = new Map();
  const alpha = element => {  // its opacity on the screen: its own times its boxes'
    if (!element || element === document.body) return 1;
    if (!alphas.has(element)) alphas.set(element, Number(getComputedStyle(element).opacity) * alpha(element.parentElement));
    return alphas.get(element);
  };
  for (const root of roots) {
    if (!root || !visible(root)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => (node.nodeType === Node.ELEMENT_NODE && (!visible(node) || node.parentElement?.closest('svg')
        || node.classList.contains('katex-mathml'))  // (KaTeX's copy for screen readers, not on the screen)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === Node.ELEMENT_NODE && node.matches('svg[data-paint]')) paint(context, node, origin, place);
      else if (node.nodeType === Node.ELEMENT_NODE && node.matches('svg')) outline(context, node, origin, place, alpha(node));
      else if (node.nodeType === Node.ELEMENT_NODE) box(context, node, origin, scale, alpha(node), place);
      else if (node.textContent.trim()) text(context, node, origin, scale, alpha(node.parentElement), place);
    }
  }
}

// A small drawing (an SVG marked data-paint: the axes' key's swatches) as it is on the screen, by its viewBox: its
// rectangles, polygons and lines, its rounded corners too.
function paint(context, svg, origin, scale) {
  const r = svg.getBoundingClientRect(), view = svg.viewBox.baseVal;
  if (!r.width || !r.height || !view?.width) return;
  const k = r.width * scale / view.width;
  context.save();
  context.translate((r.left - origin.left) * scale, (r.top - origin.top) * scale);
  context.scale(k, r.height * scale / view.height);
  context.translate(-view.x, -view.y);
  const radius = parseFloat(getComputedStyle(svg).borderTopLeftRadius) || 0;
  if (radius) {
    context.beginPath();
    context.roundRect(view.x, view.y, view.width, view.height, radius * scale / k);
    context.clip();
  }
  for (const shape of svg.querySelectorAll('rect, polygon, line')) {
    const at = name => Number(shape.getAttribute(name) ?? 0);
    context.beginPath();
    if (shape.tagName === 'rect') context.rect(at('x'), at('y'), at('width'), at('height'));
    else if (shape.tagName === 'polygon') {
      shape.getAttribute('points').trim().split(/\s+/).forEach((pair, n) => { const [x, y] = pair.split(',').map(Number); if (n) context.lineTo(x, y); else context.moveTo(x, y); });
      context.closePath();
    } else { context.moveTo(at('x1'), at('y1')); context.lineTo(at('x2'), at('y2')); }
    const fill = shape.getAttribute('fill'), line = shape.getAttribute('stroke');
    if (fill && fill !== 'none') { context.fillStyle = fill; context.fill(); }
    if (line && line !== 'none') {
      context.strokeStyle = line;
      context.lineWidth = Number(shape.getAttribute('stroke-width') ?? 1);
      context.lineCap = shape.getAttribute('stroke-linecap') ?? 'butt';
      context.stroke();
    }
  }
  context.restore();
}

// An SVG's paths as it is on the screen (KaTeX's: a root's sign and its bar, a tall bracket or brace, which it draws as
// paths, not as letters; they were left out of films and images, the user's): placed by its viewBox and
// preserveAspectRatio, filled with its colour, and cut to its box and to the box of the nearest one round it that hides
// what overflows (a root's bar is an SVG far longer than the root, cut to it so).
function outline(context, svg, origin, scale, opacity = 1) {
  const r = svg.getBoundingClientRect();
  const paths = [...svg.querySelectorAll('path')];
  if (!r.width || !r.height || !paths.length) return;
  let clip = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  for (let element = svg.parentElement; element && element !== document.body; element = element.parentElement) {
    const style = getComputedStyle(element);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const b = element.getBoundingClientRect();
    clip = { left: Math.max(clip.left, b.left), top: Math.max(clip.top, b.top), right: Math.min(clip.right, b.right), bottom: Math.min(clip.bottom, b.bottom) };
    break;
  }
  if (clip.right <= clip.left || clip.bottom <= clip.top) return;
  const view = svg.viewBox?.baseVal?.width ? svg.viewBox.baseVal : { x: 0, y: 0, width: r.width, height: r.height };
  const [align, mode] = (svg.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet').split(/\s+/);
  let kx = r.width / view.width, ky = r.height / view.height, dx = 0, dy = 0;
  if (align !== 'none') {
    const k = mode === 'slice' ? Math.max(kx, ky) : Math.min(kx, ky);
    const at = (part, size) => (align.includes(`${part}Mid`) ? 0.5 : align.includes(`${part}Max`) ? 1 : 0) * size;
    dx = at('x', r.width - view.width * k);
    dy = at('Y', r.height - view.height * k);
    kx = ky = k;
  }
  context.save();
  context.globalAlpha = opacity;
  context.beginPath();
  context.rect((clip.left - origin.left) * scale, (clip.top - origin.top) * scale, (clip.right - clip.left) * scale, (clip.bottom - clip.top) * scale);
  context.clip();
  context.translate((r.left - origin.left + dx) * scale, (r.top - origin.top + dy) * scale);
  context.scale(kx * scale, ky * scale);
  context.translate(-view.x, -view.y);
  context.fillStyle = getComputedStyle(svg).fill || getComputedStyle(svg).color;
  for (const path of paths) context.fill(new Path2D(path.getAttribute('d')));
  context.restore();
}

// A box's background and its borders: all four round it, as one line; or some of its sides alone (a card's head's rule
// under it, a fraction's bar).
function box(context, element, origin, scale, opacity = 1, place = scale) {
  const style = getComputedStyle(element);
  const fill = /rgba\(.*,\s*0\)$/.test(style.backgroundColor) || style.backgroundColor === 'transparent' ? null : style.backgroundColor;
  const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
  const sides = SIDES.map(side => (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none'
    ? { width: parseFloat(style[`border${side}Width`]) * scale, colour: style[`border${side}Color`] } : null));
  if (!fill && !sides.some(Boolean)) return;
  const r = element.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const [x, y, w, h] = [(r.left - origin.left) * place, (r.top - origin.top) * place, r.width * place, r.height * place];
  const radius = parseFloat(style.borderTopLeftRadius) * scale || 0;
  const round = sides.every(side => side && side.width === sides[0].width && side.colour === sides[0].colour);
  context.save();
  context.globalAlpha = opacity;
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  if (fill) { context.fillStyle = fill; context.fill(); }
  if (round) {
    context.strokeStyle = sides[0].colour;
    context.lineWidth = sides[0].width;
    context.stroke();
  } else {
    const [top, right, bottom, left] = sides;
    const strips = [top && [x, y, w, top.width, top.colour], right && [x + w - right.width, y, right.width, h, right.colour],
      bottom && [x, y + h - bottom.width, w, bottom.width, bottom.colour], left && [x, y, left.width, h, left.colour]];
    for (const strip of strips.filter(Boolean)) {
      context.fillStyle = strip[4];
      context.fillRect(...strip.slice(0, 4));
    }
  }
  context.restore();
}

function text(context, node, origin, scale, opacity = 1, place = scale) {
  const parent = node.parentElement;
  const style = getComputedStyle(parent);
  const range = document.createRange();
  range.selectNodeContents(node);
  const r = range.getBoundingClientRect();
  if (!r.width) return;
  // Turned as its nearest turned ancestor is (a distance written along its line).
  let angle = 0;
  for (let element = parent; element && element !== document.body; element = element.parentElement) {
    const transform = getComputedStyle(element).transform;
    if (transform && transform !== 'none') {
      const m = transform.match(/matrix\(([^,]+),\s*([^,]+)/);
      if (m) angle = Math.atan2(Number(m[2]), Number(m[1]));
      break;
    }
  }
  const content = node.textContent.trim();
  context.save();
  context.globalAlpha = opacity;
  context.font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  // Centred where the screen has it, on its own baseline: the box is the font's ascent over its descent.
  const metrics = context.measureText(content);
  const lift = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  const [cx, cy] = [(r.left + r.width / 2 - origin.left) * place, (r.top + r.height / 2 - origin.top) * place];
  context.translate(cx, cy);
  context.rotate(angle);
  // The halo, as the page's text-shadow has it: each shadow's colour and blur, under the text.
  for (const [, colour, dx, dy, blur] of (style.textShadow ?? '').matchAll(/(rgba?\([^)]*\)|#[0-9a-fA-F]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/g)) {
    context.shadowColor = colour;
    context.shadowOffsetX = Number(dx) * scale;
    context.shadowOffsetY = Number(dy) * scale;
    context.shadowBlur = Number(blur) * scale;
    context.fillStyle = colour;
    context.fillText(content, 0, lift);
  }
  context.shadowColor = 'transparent';
  context.fillStyle = style.color;
  context.fillText(content, 0, lift);
  context.restore();
}

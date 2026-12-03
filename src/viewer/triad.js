// A site's local axes drawn at a point (the Interactions page's, and the Representations page's for an atom chosen):
// x̂, ŷ, ẑ in red, green and blue, each a shaft and a head with its letter, drawn over everything, as the selection's
// ring is (a moment along an axis would hide it). Each letter a unit vector, as the cards write it: bold italic
// (KaTeX's math font) under a hat; drawn again once that font has come (it comes when a card first uses it), and
// render() called then.
export const AXES = [0xd62728, 0x2ca02c, 0x1f77b4];  // local x, y, z: red, green, blue
export const AXIS_CSS = AXES.map(c => `#${c.toString(16).padStart(6, '0')}`);
const LETTER_FONT = 'italic bold 92px KaTeX_Math, "STIX Two Text", serif';

// triad(point, directions, length): a group of the three, directions (in the view's frame) x, y, z.
export function triads(THREE, render) {
  const letters = new Map();
  function letter(text, colour) {
    if (letters.has(text)) return letters.get(text);
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const paint = () => {
      const context = canvas.getContext('2d');
      context.clearRect(0, 0, 128, 128);
      context.font = LETTER_FONT;
      context.fillStyle = context.strokeStyle = colour;
      context.textAlign = 'center';
      context.textBaseline = 'alphabetic';
      context.fillText(text, 62, 100);
      context.lineWidth = 7;  // the hat: a circumflex over the letter, a little right of its middle for the slant
      context.lineCap = context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(50, 46);
      context.lineTo(68, 30);
      context.lineTo(86, 46);
      context.stroke();
      texture.needsUpdate = true;
    };
    paint();
    document.fonts?.load(LETTER_FONT).then(() => { paint(); render(); }, () => {});
    letters.set(text, texture);
    return texture;
  }
  return (point, directions, length) => {
    const group = new THREE.Group(), up = new THREE.Vector3(0, 1, 0);
    directions.forEach((vector, n) => {
      const direction = new THREE.Vector3(...vector).normalize();
      const material = new THREE.MeshBasicMaterial({ color: AXES[n], depthTest: false, transparent: true });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, length, 10), material);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 14), material);
      shaft.renderOrder = head.renderOrder = 7;
      const turn = new THREE.Quaternion().setFromUnitVectors(up, direction);
      shaft.quaternion.copy(turn);
      head.quaternion.copy(turn);
      shaft.position.copy(point).addScaledVector(direction, length / 2);
      head.position.copy(point).addScaledVector(direction, length + 0.14);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: letter('xyz'[n], AXIS_CSS[n]), depthTest: false, transparent: true }));
      label.scale.setScalar(0.42);
      label.position.copy(point).addScaledVector(direction, length + 0.48);
      label.renderOrder = 6;
      group.add(shaft, head, label);
    });
    return group;
  };
}

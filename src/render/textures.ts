import * as THREE from 'three';

function make() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, q = g.createRadialGradient(64, 64, 0, 64, 64, 64); c.width = c.height = 128;
  for (let i = 0; i <= 16; i++) q.addColorStop(i / 16, `rgba(255,255,255,${((1 - i / 16) ** 2.6).toFixed(4)})`);
  g.fillStyle = q; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { /** Soft round spot for lights, smoke and spray. */ glow: t };
}
let made: ReturnType<typeof make> | null = null;
/** Small shared pictures. Each part of the scene draws its own surfaces. */
export const textures = () => (made ??= make());

export interface Quality {
  level: 0 | 1 | 2; /** Drawn pixels per screen point at most, and millions of pixels in all: a very large screen shows no more detail beyond that. */ pixelRatio: number; megapixels: number; /** Share of the picture's width that is really drawn; the rest is filled in from earlier frames (see Temporal). Samples per pixel on top of that. */ scale: number; samples: number; clearcoat: boolean; particles: number;
  /** Sun shadows: on, texels per range (there are three), and how far they reach. */ shadows: boolean; shadowSize: number; shadowFar: number;
  /** Camera effects (glow, contact shade, tone). Off on low: the scene is drawn straight to the screen. */ post: boolean;
  /** Samples for contact shade and for wet-road mirrors, blur of fast motion, light shafts. */ ao: number; mirror: number; blur: boolean; shafts: boolean;
  /** Texels per side of the live picture of the surroundings that car paint reflects (0 = only the sky), and of the sky. */ around: number; sky: number;
}
export const QUALITY: Record<'low' | 'medium' | 'high', Quality> = {
  low: { level: 0, pixelRatio: 1, megapixels: 2.4, scale: 1, samples: 0, clearcoat: false, particles: 90, shadows: false, shadowSize: 512, shadowFar: 60, post: false, ao: 0, mirror: 0, blur: false, shafts: false, around: 0, sky: 512 },
  medium: { level: 1, pixelRatio: 1.25, megapixels: 3.7, scale: 0.67, samples: 0, clearcoat: true, particles: 220, shadows: true, shadowSize: 1024, shadowFar: 190, post: true, ao: 7, mirror: 13, blur: false, shafts: false, around: 128, sky: 768 },
  high: { level: 2, pixelRatio: 1.6, megapixels: 5.2, scale: 0.75, samples: 0, clearcoat: true, particles: 420, shadows: true, shadowSize: 2048, shadowFar: 300, post: true, ao: 14, mirror: 24, blur: true, shafts: true, around: 192, sky: 1024 },
};
export type QualityName = keyof typeof QUALITY;
/** Pixels drawn per screen point for a window of this size. */
export const density = (q: Quality, w = innerWidth, h = innerHeight) => Math.min(devicePixelRatio, q.pixelRatio, Math.sqrt((q.megapixels * 1e6) / Math.max(w * h, 1)));

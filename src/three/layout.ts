// Screen layouts. Kept free of three.js so the page script, the scene and the
// tests share one definition of how each window shape is framed.
//
//  - wide:  desktop / landscape. Card in the centre, graph around it.
//  - tall:  portrait (phones, tablets held upright). Graph in the upper part
//           of the screen, card anchored to the bottom.
//  - short: landscape phones and very low windows. Card on the right, graph
//           shifted to the left.

export type LayoutKind = 'wide' | 'tall' | 'short';

export interface Frame {
  kind: LayoutKind;
  aspect: number;
  /** camera distance multiplier, so a formation keeps fitting the width */
  fit: number;
  /** where the look-at target sits on screen, in NDC (−1..1); the graph is centred there */
  liftY: number;
  shiftX: number;
}

export const TALL_BELOW = 0.9; // aspect under which the portrait layout applies
export const SHORT_HEIGHT = 520; // px; landscape windows this low get the side card
export const COMPACT_WIDTH = 700; // px; star menu folds into one row at or below this

export function layoutKind(width: number, height: number): LayoutKind {
  const aspect = width / height;
  if (aspect < TALL_BELOW) return 'tall';
  if (height <= SHORT_HEIGHT) return 'short';
  return 'wide';
}

export function frameFor(width: number, height: number): Frame {
  const aspect = width / height;
  const kind = layoutKind(width, height);
  const fit = aspect < 1.2 ? Math.pow(1.2 / aspect, 0.7) : 1;
  return {
    kind,
    aspect,
    fit,
    liftY: kind === 'tall' ? 0.24 : 0,
    shiftX: kind === 'short' ? -0.42 : 0,
  };
}

/** The star menu folds into a single row on narrow or low screens. */
export const compactStars = (width: number, height: number) =>
  width <= COMPACT_WIDTH || (height <= SHORT_HEIGHT && width / height >= TALL_BELOW);

/** Screen position (in % of the viewport) of big star `i` of `n`.
 *  Desktop keeps the hand-placed constellation; compact screens get a zig-zag row. */
export function starScreenPos(i: number, n: number, pos: [number, number], compact: boolean): [number, number] {
  if (!compact) return pos;
  const x = 9 + (i * 82) / Math.max(1, n - 1);
  return [x, i % 2 ? 4.6 : 8.2];
}

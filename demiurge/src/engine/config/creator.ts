/** World Creator and the way into a new world (section 7.1). */
export const CREATOR = {
  /** Wait after the last change before the preview is rebuilt. */
  debounceMs: 150,
  /** Preview work per frame. */
  sliceMs: 7,
  fadeMs: 260,
  /** Longest world name. */
  nameLength: 24,
  /** Glints on the preview: how many at once, and their life in seconds. */
  glints: 26,
  glintLife: 1.8,
  /** Width of the canvas whose enlargement gives the soft background. */
  blurWidth: 40,
  veil: 0.62,
} as const;

/** Chunks around the first view that are baked while the progress bar still shows. */
export const PREBAKE_MARGIN = 2;

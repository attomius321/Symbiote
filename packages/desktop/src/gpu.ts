/**
 * Whether Chromium never finds hardware GL here, so the app does not ask for it (V39 fix; kept by
 * decision 1158). On WSL it finds none (`gl=none` on Microsoft's virtual GPU): asked for it, its
 * GPU process fails during initialization or its raster's shared images fail (16–17 error lines in
 * 3 of 6 starts on an Xvfb), and anything on the GPU when it falls back is lost (the intro's WebGL
 * context, 70–110 ms after it was made). Without hardware acceleration it starts in software at
 * once: the same features as after the fallback, and none of those errors (0 of 6).
 */
export function hardwareGlFails(
  platform: string,
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return platform === 'linux' && !!env.WSL_DISTRO_NAME;
}

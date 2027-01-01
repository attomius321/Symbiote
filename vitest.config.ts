import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Tests run against workspace sources, so no build is needed first.
    alias: {
      // Before the package itself: an alias matches its subpaths too (decision 1147).
      '@symbiote/core/hive-words': fileURLToPath(
        new URL('./packages/core/src/hive-words.ts', import.meta.url),
      ),
      '@symbiote/core': fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url)),
      '@symbiote/forge': fileURLToPath(new URL('./packages/forge/src/index.ts', import.meta.url)),
      '@symbiote/monitor': fileURLToPath(
        new URL('./packages/monitor/src/index.ts', import.meta.url),
      ),
      '@symbiote/log': fileURLToPath(new URL('./packages/log/src/index.ts', import.meta.url)),
      '@symbiote/nexus/appearance': fileURLToPath(
        new URL('./packages/nexus/src/appearance.ts', import.meta.url),
      ),
      '@symbiote/nexus/init': fileURLToPath(
        new URL('./packages/nexus/src/init.ts', import.meta.url),
      ),
      '@symbiote/nexus/registry': fileURLToPath(
        new URL('./packages/nexus/src/registry.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    // These tests spawn git by the hundred, so how long one takes is the machine's speed: on GitHub
    // the same test took 2.8 s in one Ubuntu job and over 5 s, Vitest's own limit, in the other.
    // macOS is slower still. The limit is there for a test that hangs.
    testTimeout: 20_000,
    // Fixtures are code under analysis, test files included.
    exclude: [...configDefaults.exclude, 'packages/*/test/fixtures/**'],
    env: {
      // Tests never write into the person's log folder (LG1): one that logs gives its own.
      SYMBIOTE_LOG: 'off',
      // No test reads the developer's git config (fix-ci-green): a CI runner has none, so a test
      // that leaned on the developer's user.email passed here and failed there.
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
    },
  },
});

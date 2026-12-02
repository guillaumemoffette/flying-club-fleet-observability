import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import esbuild from 'rollup-plugin-esbuild';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

// Provided by Grafana at runtime (same list as @grafana/create-plugin's webpack externals).
const external = [
  /^react(\/.*)?$/,
  /^react-dom(\/.*)?$/,
  /^@grafana\/(data|ui|runtime)$/,
  '@emotion/css',
  '@emotion/react',
  'lodash',
  'rxjs',
];

/** Copies plugin.json (with version/date) and images next to module.js. */
const grafanaAssets = () => ({
  name: 'grafana-assets',
  writeBundle() {
    mkdirSync('dist', { recursive: true });
    const manifest = readFileSync('src/plugin.json', 'utf8')
      .replace('%VERSION%', pkg.version)
      .replace('%TODAY%', new Date().toISOString().slice(0, 10));
    writeFileSync('dist/plugin.json', manifest);
    cpSync('src/img', 'dist/img', { recursive: true });
    cpSync('README.md', 'dist/README.md');
  },
});

export default {
  input: 'src/module.ts',
  output: {
    file: 'dist/module.js',
    format: 'amd',
    sourcemap: true,
  },
  external,
  plugins: [
    nodeResolve({ extensions: ['.ts', '.tsx', '.js'] }),
    esbuild({ jsx: 'automatic', target: 'es2022', minify: true }),
    grafanaAssets(),
  ],
};

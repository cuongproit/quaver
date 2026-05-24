import { build } from 'esbuild';
import { mkdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';

const HANDLERS = ['create-link', 'redirect', 'get-stats'];
const OUT_DIR = 'dist';

// Clean previous build
rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

// Bundle each handler into a self-contained file
await Promise.all(
  HANDLERS.map(name =>
    build({
      entryPoints: [`src/handlers/${name}.ts`],
      bundle: true,
      platform: 'node',
      target: 'node22',
      format: 'esm',
      outfile: `${OUT_DIR}/${name}/index.js`,
      external: ['@aws-sdk/*'], // provided by Lambda runtime as layer or kept small
      minify: true,
      sourcemap: false,
      banner: {
        // Required for AWS Lambda ESM compatibility: shim __dirname / require
        js: `import { createRequire } from 'module'; const require = createRequire(import.meta.url);`,
      },
    })
  )
);

// Zip each handler for terraform aws_lambda_function.filename
for (const name of HANDLERS) {
  execSync(`cd ${OUT_DIR}/${name} && zip -q -r ../${name}.zip index.js`, { stdio: 'inherit' });
}

console.log(`✓ built ${HANDLERS.length} Lambda bundles in ${OUT_DIR}/`);

// cloud.js を作る： node cloud-src/build.mjs        （公開用）
//                    node cloud-src/build.mjs <出力先> <エミュレーターの Firestore ポート> （テスト用。公開物には入れない）
// firebase と esbuild は corp-bank-demo の node_modules を読むだけで使う
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), modules = process.env.FIREBASE_MODULES || path.resolve(here, '../../../../corp-bank-demo/node_modules');
const esbuild = createRequire(modules + '/')('esbuild');
await esbuild.build({
  entryPoints: [path.join(here, 'engine.js')], outfile: process.argv[2] || path.join(here, '..', 'cloud.js'),
  bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'utf8', legalComments: 'none', nodePaths: [modules],
  define: { __EMULATOR__: String(Number(process.argv[3]) || 0) },
});

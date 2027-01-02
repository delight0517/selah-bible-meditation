// 웹 변경을 마칠 때: iOS 묶음 재생성 + CI 와 같은 점검. --bump 면 버전·빌드 번호를 먼저 올린다.
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (process.argv.includes('--bump')) {
  const release = JSON.parse(readFileSync('SHARED_APP_BUILD.json', 'utf8'));
  release.version = release.version.replace(/\d+$/, n => Number(n) + 1);
  release.build += 1;
  writeFileSync('SHARED_APP_BUILD.json', JSON.stringify(release, null, 2) + '\n');
  const project = 'mobile/ios/App/App.xcodeproj/project.pbxproj';
  writeFileSync(project, readFileSync(project, 'utf8')
    .replace(/CURRENT_PROJECT_VERSION = \d+;/g, `CURRENT_PROJECT_VERSION = ${release.build};`)
    .replace(/MARKETING_VERSION = [\d.]+;/g, `MARKETING_VERSION = ${release.version};`));
  console.log(`버전 ${release.version} / 빌드 ${release.build}`);
}
execFileSync(process.execPath, ['mobile/scripts/copy-web.mjs'], {stdio:'inherit'});
let base = '';
try { base = execFileSync('git', ['merge-base', 'origin/main', 'HEAD'], {encoding:'utf8'}).trim(); } catch {}
const steps = [['--test','scripts/test-unified-data.mjs'], ['scripts/test-service-endpoints.mjs'], ['scripts/test-cloud-network-failure.mjs'], ['--test','scripts/test-legacy-migration.mjs'],
  ['scripts/check-platform-source.mjs'], ['scripts/test-shared-bundle.mjs'], ['scripts/test-reader-startup.cjs'], ['scripts/test-immersive-reader.cjs'],
  ['scripts/check-feature-parity.mjs'], ['scripts/test-feature-parity.mjs']];
const failed = steps.filter(args => {
  const run = spawnSync(process.execPath, args, {encoding:'utf8', env:{...process.env, SELAH_PARITY_BASE:base}});
  if (run.status) console.error(`✗ ${args.at(-1)}\n${(run.stdout + run.stderr).slice(-1500)}`);
  return run.status;
});
console.log(failed.length ? `실패 ${failed.length}개` : '✓ 전부 통과');
process.exit(failed.length ? 1 : 0);

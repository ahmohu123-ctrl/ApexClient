const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { analyze, mcMatches } = require('./electron/conflicts.js');

(async () => {
  // 1. the version matcher, on the shapes that appear in real jars
  const cases = [
    ['1.21.11', '>=1.21 <1.22', true], ['1.21.11', '1.20.x', false], ['1.21.11', '1.21.x', true],
    ['1.21.11', '*', true], ['1.21.11', '>=1.21.1', true], ['26.4.1', '1.21.11', false],
    ['1.21.11', '[1.21.1,1.22)', true], ['1.21.1', '[1.21.1,1.22)', true], ['1.20.1', '[1.21.1,1.22)', false]
  ];
  let bad = 0;
  for (const [v, r, want] of cases) {
    const got = mcMatches(v, r);
    if (got !== want) { console.log('matcher WRONG: ' + v + ' vs ' + r + ' -> ' + got + ', wanted ' + want); bad += 1; }
  }
  console.log('matcher: ' + (cases.length - bad) + '/' + cases.length + ' cases as expected');

  // 2. the real profile
  const real = path.join(process.env.HOME, '.config/Apex Client/ApexClient/game/profiles/handoff');
  const one = await analyze(real, { mcVersion: '1.21.11', loader: 'fabric' });
  console.log('real profile: ' + one.mods.length + ' mods read, ' + one.findings.length + ' findings');
  for (const m of one.mods) console.log('  ' + m.file + ' -> id=' + m.id + ' mc=' + m.minecraft + ' loader=' + m.loader);
  for (const f of one.findings) console.log('  finding: ' + JSON.stringify(f));

  // 3. a broken profile: a jar for another version and the same mod twice
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-conflict-'));
  const mods = path.join(tmp, 'mods');
  fs.mkdirSync(mods, { recursive: true });
  const mk = (dir, json) => {
    fs.writeFileSync(path.join(dir, 'fabric.mod.json'), JSON.stringify(json));
    execFileSync('zip', ['-q', '-r', path.join(mods, json.__file), '.'], { cwd: dir });
    fs.rmSync(path.join(dir, 'fabric.mod.json'));
  };
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'jar-'));
  mk(w, { __file: 'oldmod.jar', schemaVersion: 1, id: 'oldmod', name: 'Old Mod', version: '1.0.0', depends: { minecraft: '1.20.x' } });
  mk(w, { __file: 'sodium-copy.jar', schemaVersion: 1, id: 'sodium', name: 'Sodium', version: '0.8.15', depends: { minecraft: '>=1.21 <1.22' } });
  mk(w, { __file: 'sodium-older.jar', schemaVersion: 1, id: 'sodium', name: 'Sodium', version: '0.7.0', depends: { minecraft: '>=1.21 <1.22' } });
  mk(w, { __file: 'needs-api.jar', schemaVersion: 1, id: 'needsapi', name: 'Needs API', version: '1.0.0', depends: { minecraft: '1.21.x', 'fabric-api': '>=0.100.0' } });
  const broken = await analyze(tmp, { mcVersion: '1.21.11', loader: 'fabric' });
  console.log('broken profile findings: ' + broken.findings.length);
  for (const f of broken.findings) console.log('  ' + f.code + ': ' + JSON.stringify(f));
  const codes = broken.findings.map((f) => f.code).sort();
  const want = ['duplicate', 'needs_fabric_api', 'wrong_minecraft'];
  console.log('codes: ' + JSON.stringify(codes));
  console.log(JSON.stringify(codes) === JSON.stringify(want) && bad === 0 ? 'PASS conflict check named every clash' : 'FAIL the conflict check missed one');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(w, { recursive: true, force: true });
})();

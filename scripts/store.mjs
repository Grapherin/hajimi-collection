// Offline preparation. Run from the project root. No sign-in, native build or upload.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, constants, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ignore from 'ignore';
import configure from '../app.config.js';
import { publisher, privacySections, supportSections } from '../src/notice.js';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const config = configure({ config: json('app.json').expo });
const { ios, android } = config;
const pkg = json('package.json');
assert.equal(config.version, pkg.version);
assert.deepEqual(pkg.dependencies, json('package-lock.json').packages[''].dependencies);
assert.match(ios.buildNumber, /^[1-9]\d*$/);
assert.ok(Number.isInteger(android.versionCode) && android.versionCode > 0);
assert.equal(config.icon, './assets/wallet-icon.png');
const png = readFileSync(config.icon);
assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
assert.equal(png.toString('ascii', 12, 16), 'IHDR');
assert.equal(png[24], 8);
assert.equal(png.readUInt32BE(16), 1024);
assert.equal(png.readUInt32BE(20), 1024);
assert.equal(png[25], 2, 'Use a 1024px RGB icon without transparency');
assert(!png.includes(Buffer.from('tRNS')));
const digest = buffer => createHash('sha256').update(buffer).digest('hex');
const issues = [];
if (!ios.bundleIdentifier || ios.bundleIdentifier.startsWith('invalid.')) issues.push('缺少已确认的 iOS Bundle ID');
if (digest(png) === '119462bb78eb240a65c869fc067ee599639b3cb5a41953f25c07b17d2a8c7e0f') {
  issues.push('仍使用初始模板图标');
}
if (!publisher.name || !publisher.contact || !publisher.effectiveDate) issues.push('未填运营主体、公开联系方式或生效日期');
for (const key of ['privacyUrl', 'supportUrl']) {
  if (!URL.canParse(publisher[key]) || new URL(publisher[key]).protocol !== 'https:') issues.push('缺少公开 HTTPS 页面 ' + key);
}
console.log(config.name, config.version, 'iOS build', ios.buildNumber, 'Android versionCode', android.versionCode);
for (const issue of issues) console.log('[iOS 待处理]', issue);
if (!android.package) console.log('[Android 待处理] 未设置正式包名，不影响 iOS 预检');
console.log('仍需人工确认商店资料、签名、权限实测、素材授权、地区合规及公开页面有效性。');
if (process.argv.includes('--check-ios') && issues.length) process.exitCode = 1;

const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
if (process.argv.includes('--pages')) {
  mkdirSync('release', { recursive: true });
  for (const [file, title, sections] of [
    ['privacy', '隐私政策', privacySections], ['support', '使用帮助', supportSections],
  ]) {
    const missing = !publisher.name || !publisher.contact || !publisher.effectiveDate;
    const content = sections.map(([label, body]) => '<h2>' + escape(label) + '</h2><p>' + escape(body) + '</p>').join('\n');
    const heading = escape(config.name) + ' · ' + title;
    const html = [
      '<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>' + heading + '</title><style>body{margin:2rem auto;padding:0 1.2rem;max-width:42rem;color:#3d2539;background:#faf5ea;font:17px/1.75 system-ui}h1{font-size:1.55rem}h2{font-size:1.1rem;margin:1.6rem 0 0}p{margin:.45rem 0}footer{border-top:1px solid #d8c8bf;margin-top:2rem;padding-top:1rem}</style>',
      '<main><h1>' + heading + '</h1>',
      missing ? '<strong>本地审阅稿 · 待补运营主体、联系方式和生效日期，暂不可公开。</strong>' : '',
      content, '</main><footer>' + [publisher.name, publisher.contact, publisher.effectiveDate].filter(Boolean).map(escape).join(' · ') + '</footer></html>',
    ].join('\n');
    writeFileSync('release/' + file + '.html', html);
  }
}

const eas = process.argv.includes('--stage-eas');
function verifyRules(files) {
  // Use the installed gitignore matcher for a local check only. An actual
  // EAS build:inspect archive still needs a second check before transmission.
  const rules = ignore({ ignorecase: false }).add(readFileSync('.easignore', 'utf8'));
  const found = [];
  function visit(dir) {
    for (const entry of readdirSync(dir || '.', { withFileTypes: true })) {
      const relativeName = dir + entry.name;
      if (rules.ignores(relativeName + (entry.isDirectory() ? '/' : ''))) continue;
      assert(!entry.isSymbolicLink(), 'Link in build scope');
      if (entry.isDirectory()) visit(relativeName + '/');
      else found.push(relativeName);
    }
  }
  visit('');
  assert.deepEqual(found.sort(), [...files].sort(), 'Review .easignore and build file list');
  const forbidden = [
    'docs/wallet/concepts/studio-fixture.png',
    'docs/wallet/private.png', 'docs/wallet/', 'assets/demo-cat.png', 'assets/reference.avif',
    'assets/icon.png', 'assets/atelier/cat-test-street.jpg', 'assets/meow/cat-cutout-snow-transparent.png',
    'src/sample.js', 'assets/new.png', 'src/pins.json', 'locations.geojson', 'wallet.sqlite',
    '.expo/account/state.json', '.claude/settings.json', '.git/config', '.env', 'credentials.json',
    'modules/cat-cutout/ios/cert.p12', 'AuthKey_temp.p8', 'release/privacy.html', 'tests/mapPins.test.mjs',
  ];
  for (const path of forbidden) assert(rules.ignores(path), path);
  const { simulator, production } = json('eas.json').build;
  assert.equal(simulator.ios.simulator, true);
  assert.equal(simulator.ios.buildConfiguration, 'Release');
  assert.equal(simulator.env.MEOW_IOS_BUNDLE_ID, 'invalid.simulator.catwallet');
  assert(!simulator.extends && !simulator.credentialsSource && !simulator.developmentClient);
  assert.equal(production.ios.simulator, false);
  assert.equal(production.distribution, 'store');
  assert(!production.env?.MEOW_IOS_BUNDLE_ID);
  console.log('Local .easignore matches input list;', forbidden.length, 'negative checks; iOS profiles separate');
}
if (eas || process.argv.includes('--stage')) {
  // Deliberately list each input. Never copy the whole workspace or .expo.
  const files = [
    ...(eas ? ['eas.json', '.easignore'] : []),
    'LICENSE', 'index.js', 'App.js', 'app.json', 'app.config.js', 'package.json', 'package-lock.json',
    'src/native/GoMapNativeComponent.js', 'src/native/GoPinNativeComponent.js',
    ...'BadgePin Badges CardInspection cardPose collection CatMarks CollectionViews Controls CoverArt CoverPins EncounterMap framing haptics mapPins Materials LivePhotoBack moments motion notice slotOrder photos places pngBounds Ticket wallet WalletBook walletLayout WalletPockets'.split(' ').map(n => 'src/' + n + '.js'),
    'modules/cat-cutout/expo-module.config.json', 'modules/cat-cutout/ios/CatCutout.podspec',
    'modules/cat-cutout/ios/CatCutoutModule.swift',
    'modules/cat-cutout/ios/EncounterMapModule.swift',
    'modules/cat-cutout/ios/EncounterLivePhotoModule.swift',
    ...['paper.jpg', 'velvet.jpg'].map(n => 'assets/atelier/' + n),
    ...'ink-title ink-moon ink-window ink-cats4 ink-rings ink-letter ink-walk ink-laurel ink-cats10 ink-cats20 ink-cats50 ink-gear ink-award album camera check chevron folder lock ticket zoom'.split(' ').map(n => 'assets/meow/' + n + '.png'),
    ...'wallet-icon android-icon-foreground android-icon-background android-icon-monochrome favicon'.split(' ').map(n => 'assets/' + n + '.png'),
  ];
  assert.equal(new Set(files).size, files.length);
  if (eas) verifyRules(files);
  const hashes = {};
  for (const file of files) {
    assert(lstatSync(file).isFile() && relative(resolve(file), realpathSync(file)) === '', file);
    const bytes = readFileSync(file);
    if (/\.(png|jpg)$/.test(file)) {
      assert(!/Exif\x00\x00|eXIf|GPSLatitude|GPSLongitude|http:\/\/ns.adobe.com\/xap/.test(bytes.toString('latin1')), file);
    } else {
      const text = bytes.toString();
      assert(!/[A-Z]:[\\/]Skydive|BEGIN .*PRIVATE KEY|_authToken/i.test(text), file);
      assert(!/data:image\/\w+;base64|(?:https?|git\+https):\/\/[^/\s]*@|(?:file|content):\/\/\/|"(?:pins|sessionSecret|accessToken|privateKey)"\s*:/i.test(text), file);
      // Only the exclusion rules should name the forbidden reference images.
      if (file !== '.easignore') assert(!/demo-cat|reference\.avif|cat-(test|cutout)-(snow|street)|atelier-check/i.test(text), file);
    }
    hashes[file] = digest(bytes);
  }
  mkdirSync('.expo', { recursive: true });
  const stage = mkdtempSync(eas ? '.expo/store-eas-' : '.expo/store-source-');
  for (const [file, hash] of Object.entries(hashes)) {
    const dest = join(stage, file);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(file, dest, constants.COPYFILE_EXCL);
    assert.equal(digest(readFileSync(dest)), hash);
  }
  writeFileSync(stage + '.json', JSON.stringify(hashes, null, 2) + '\n', { flag: 'wx' });
  console.log('SHA-256 verified', files.length, 'files');
  console.log(stage);
}

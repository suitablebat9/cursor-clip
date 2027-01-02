import { beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const dist = join(import.meta.dir, 'site/dist');
const canonical = 'https://software.pcb-studios.com/cursor-clip/';
const legacy = 'https://clipboard.pcb-studios.com/';
let html: string;

beforeAll(async () => {
  const build = Bun.spawnSync(['bun', 'site/build.ts'], { cwd: import.meta.dir });
  if (build.exitCode !== 0) throw new Error(build.stderr.toString());
  html = await Bun.file(join(dist, 'index.html')).text();
});

test('download assets resolve at new path and original Pages root', async () => {
  const assetPaths = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(([, path]) => path);
  for (const path of ['./icon.png', './style.css', './app-preview.png']) {
    expect(assetPaths).toContain(path);
    expect(await Bun.file(join(dist, path)).exists()).toBe(true);
    expect(new URL(path, canonical).pathname).toBe('/cursor-clip/' + path.slice(2));
    expect(new URL(path, legacy).pathname).toBe('/' + path.slice(2));
  }
  expect(html).not.toMatch(/(?:src|href)="\/[^"]/);
  expect(html).toContain('href="#install"');
  expect(html).not.toMatch(/<script\b/i);
});

test('canonical, social and sitemap point to the new software path and release', async () => {
  const release = await Bun.file(join(import.meta.dir, 'site/release.json')).json();
  const metadata = await Bun.file(join(import.meta.dir, 'package.json')).json();
  expect(metadata.homepage).toBe(canonical);
  expect(metadata.productName).toBe('Cursor Clip');
  // Website releases remain independent from the new native app source version.
  expect(html).toContain('v' + release.version);
  expect(release.file).toBe('Cursor-Clip-'+release.version+'-arm64-notarized.dmg');
  expect(html).toContain('https://software.pcb-studios.com/cursor-keep/');
  expect(html).toContain('rel="canonical" href="' + canonical + '"');
  expect(html).toContain('property="og:url" content="' + canonical + '"');
  expect(html).toContain('property="og:image" content="' + canonical + 'social.png"');
  expect(html).toContain('https://github.com/cmuehlstedt/cursor-clip/releases/download/v' + release.version + '/' + release.file);
  expect(await Bun.file(join(dist, 'social.png')).exists()).toBe(true);
  expect(await Bun.file(join(dist, 'robots.txt')).text()).toContain(canonical + 'sitemap.xml');
  expect(await Bun.file(join(dist, 'sitemap.xml')).text()).toContain('<loc>' + canonical + '</loc>');
});

test('404 stays usable at nested paths without permitting scripts or arbitrary inline styles', async () => {
  const notFound = await Bun.file(join(dist, '404.html')).text();
  const headers = await Bun.file(join(dist, '_headers')).text();
  expect(notFound).toContain('href="' + canonical + '"');
  expect(notFound).toContain('name="robots" content="noindex"');
  const style = notFound.match(/<style>([\s\S]*?)<\/style>/);
  expect(style).not.toBeNull();
  const hash = createHash('sha256').update(style![1]).digest('base64');
  expect(headers).toContain("style-src 'self' 'sha256-" + hash + "'");
  expect(headers).toContain("script-src 'none'");
  expect(headers).not.toContain("unsafe-inline");
});

 test('Swift release metadata and optional migration are explicit',async()=>{const release=await Bun.file(join(import.meta.dir,'site/release.json')).json();expect(release.version).toBe('2.0.0');expect(release.bytes).toBe(785827);expect(release.sha256).toBe('95b86f1a20ebaaf937c23893cb89b5da7f82c8b43822c27b9101aba2b0eb8499');expect(html).toContain('https://github.com/cmuehlstedt/cursor-clip/releases/download/v2.0.0/'+release.migration.file);expect(html).toContain('Import is not automatic.');expect(html).toContain('Keychain records');expect(html).toContain('Apple Silicon');expect(html).toContain('macOS 13+');expect(html).toContain('Developer ID-signed and Apple-notarized');});

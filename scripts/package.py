"""Build a repeatable extension archive from reviewed runtime assets."""
import hashlib
import json
import os
from pathlib import Path
import re
import zipfile

root = Path(__file__).resolve().parents[1]
src = root / 'src'
dist = root / 'dist'
manifest = json.loads((src / 'manifest.json').read_text())
version = manifest.get('version_name', manifest['version'])
if not re.fullmatch(re.escape(manifest['version']) + r'(-[0-9A-Za-z.-]+)?', version):
    raise SystemExit('Invalid display version')
if os.getenv('GITHUB_REF_TYPE') == 'tag' and os.getenv('GITHUB_REF_NAME') != 'v' + version:
    raise SystemExit('Tag does not match manifest version')
if manifest['permissions'] != ['storage'] or manifest['host_permissions'] != ['https://claude.ai/*']:
    raise SystemExit('Review permissions and privacy disclosures before packaging')

assets = set('''manifest.json background.js content.js shared.js insights.js limits.js
options.html options.css options.js popup.html popup.css popup.js
icons/icon16.png icons/icon48.png icons/icon128.png'''.split())
for name in assets:
    path = src / name
    if not path.is_file() or path.resolve() != path or not path.stat().st_size:
        raise SystemExit('Invalid asset ' + name)
for entry in manifest['content_scripts']:
    if entry['matches'] != manifest['host_permissions'] or not set(entry['js']) <= assets:
        raise SystemExit('Review content scripts')
dist.mkdir(exist_ok=True)
out = dist / ('claude-usage-tracker-v' + version + '.zip')
with zipfile.ZipFile(out, 'w') as archive:
    for name in sorted(assets):
        info = zipfile.ZipInfo(name)
        info.external_attr = 0o100644 << 16
        archive.writestr(info, (src / name).read_bytes(), zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(out) as archive:
    if archive.testzip() or set(archive.namelist()) != assets:
        raise SystemExit('Archive verification failed')
digest = hashlib.sha256(out.read_bytes()).hexdigest()
out.with_suffix('.zip.sha256').write_text(f'{digest}  {out.name}\n')
print(out.name, digest)

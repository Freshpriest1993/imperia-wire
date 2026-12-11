#!/usr/bin/env python3
"""IW-024A: add the fictional NATO INTELLIGENCE COMMAND agency to Imperia Wire."""
import argparse
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
import re
import os
import tempfile
import shutil

AGENCY = 'NATO INTELLIGENCE COMMAND'
SELECT = re.compile(r'(<select\b(?=[^>]*\bid\s*=\s*[\"\']agency[\"\'])[^>]*>)(.*?)(</select\s*>)', re.I | re.S)

class Options(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.options = []
        self.current = None
    def handle_starttag(self, tag, attrs):
        if tag == 'option':
            self.current = [dict(attrs).get('value'), '']
            self.options.append(self.current)
    def handle_data(self, data):
        if self.current is not None:
            self.current[1] += data
    def handle_endtag(self, tag):
        if tag == 'option':
            self.current = None

def patch(html):
    matches = list(SELECT.finditer(html))
    if len(matches) != 1:
        raise ValueError('Expected exactly one static agency dropdown in index.html; no changes made.')
    m = matches[0]
    parser = Options(); parser.feed(m.group(2)); parser.close()
    norm = lambda s: ' '.join((s or '').split()).upper()
    if any(AGENCY in (norm(value), norm(label)) for value,label in parser.options):
        return html
    if not parser.options:
        raise ValueError('Agency dropdown is empty; no changes made.')
    body = m.group(2)
    newline = '\r\n' if '\r\n' in html else '\n'
    indent_match = re.search(r'(?:^|\n)([ \t]+)<option\b', body, re.I)
    indent = indent_match.group(1) if indent_match else '            '
    # Place immediately before the custom option, if one is present.
    custom = re.search(r'(?m)^[ \t]*<option\b[^>]*\bvalue\s*=\s*[\"\']custom[\"\'][^>]*>', body, re.I)
    option = f'{indent}<option>{AGENCY}</option>{newline}'
    if custom:
        updated = body[:custom.start()] + option + body[custom.start():]
    else:
        tail = re.search(r'(?:\r?\n)[ \t]*\Z', body)
        if tail:
            updated = body[:tail.start()] + newline + option.rstrip('\r\n') + body[tail.start():]
        else:
            updated = body + newline + option
    return html[:m.start(2)] + updated + html[m.end(2):]

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--check', action='store_true', help='Check without modifying files')
    args = ap.parse_args()
    root = Path.cwd(); path = root / 'index.html'
    if not path.is_file() or not (root/'js'/'video.js').is_file():
        ap.exit(1, 'ERROR: Run from your Imperia Wire repository root. No changes made.\n')
    try:
        raw = path.read_bytes()
        original = raw.decode('utf-8')
        updated = patch(original)
        if updated == original:
            print('IW-024A: NATO INTELLIGENCE COMMAND already present; nothing changed.')
            return
        if args.check:
            print('IW-024A: Compatible; one agency option will be added.')
            return
        # Store backups outside the project tree to avoid accidental commits.
        backup_dir = Path(tempfile.gettempdir()) / 'imperia-wire-backups' / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        backup_dir.mkdir(parents=True, exist_ok=False)
        shutil.copy2(path, backup_dir/'index.html')
        tmp = None
        try:
            with tempfile.NamedTemporaryFile(dir=root, prefix='.iw024a-', delete=False) as f:
                tmp = Path(f.name); f.write(updated.encode('utf-8'))
            shutil.copymode(path, tmp)
            os.replace(tmp, path)
        finally:
            if tmp and tmp.exists(): tmp.unlink()
        print('IW-024A installed: NATO INTELLIGENCE COMMAND added to NEWS AGENCY.')
        print(f'Backup: {backup_dir / "index.html"}')
        print('Refresh localhost with Ctrl+F5. No renderer or audio changes.')
    except (OSError, UnicodeError, ValueError) as e:
        ap.exit(1, f'ERROR: {e}\n')

if __name__ == '__main__': main()

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {resolveResource} = require('./routes.cjs');

const root = path.join(__dirname, '..');
const folder = path.join(root, 'assets/audio/eam');
const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));

test('ECAP-001 manifest covers every installed WAV', () => {
    assert.equal(manifest.pack, 'ECAP-001');
    assert.equal(Object.keys(manifest.assets).length, 12);
    assert.deepEqual(Object.keys(manifest.assets).sort(),
        fs.readdirSync(folder).filter(name => name.endsWith('.wav')).sort());
});

for (const [name, entry] of Object.entries(manifest.assets)) {
    test(name + ' matches its PCM format, duration and peak', () => {
        const file = resolveResource('imperia://app/assets/audio/eam/' + name, root);
        const wav = fs.readFileSync(file);
        assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
        assert.equal(wav.readUInt32LE(4) + 8, wav.length);
        assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
        const chunks = new Map();
        for (let offset = 12; offset < wav.length;) {
            const id = wav.toString('ascii', offset, offset + 4);
            const length = wav.readUInt32LE(offset + 4);
            const start = offset + 8;
            assert.ok(start + length <= wav.length);
            chunks.set(id, wav.subarray(start, start + length));
            offset = start + length + length % 2;
        }
        const format = chunks.get('fmt ');
        assert.equal(format.readUInt16LE(0), 1); // Uncompressed PCM
        assert.equal(format.readUInt16LE(2), 1);
        assert.equal(format.readUInt32LE(4), 48000);
        assert.equal(format.readUInt16LE(14), 16);
        assert.equal(entry.channels, 1);
        assert.equal(entry.sample_rate, 48000);
        assert.equal(entry.format, 'PCM signed 16-bit WAV');
        const samples = chunks.get('data');
        assert.equal(samples.length, Math.round(entry.duration_seconds * 48000) * 2);
        let peak = 0;
        for (let i = 0; i < samples.length; i += 2) {
            peak = Math.max(peak, Math.abs(samples.readInt16LE(i)));
        }
        assert.ok(peak > 0 && peak < 32767);
        assert.ok(Math.abs(20 * Math.log10(peak / 32768) - entry.peak_dbfs) < 0.06);
    });
}

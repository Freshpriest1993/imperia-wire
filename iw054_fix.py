#!/usr/bin/env python3
"""IW-054: run from the IMPERIA WIRE repository root: python iw054_fix.py"""
from pathlib import Path
import shutil, subprocess, sys, tempfile

path = Path('js/video.js')
if not path.is_file():
    sys.exit('ERROR: Run this script from the IMPERIA WIRE repository root (js/video.js must exist).')
original = path.read_text(encoding='utf-8')
if 'IW-054: export integrity' in original:
    sys.exit('IW-054 is already applied.')
s = original

def replace(old, new):
    global s
    if s.count(old) != 1:
        sys.exit('ERROR: Source differs from the inspected development/blueprints version. No changes made. Anchor: ' + repr(old[:120]))
    s = s.replace(old, new, 1)

replace('    const MAX_SECONDS = 240;', '''    const MAX_SECONDS = 240;
    // IW-054: export integrity
    const FINAL_HOLD_SECONDS = 5;
    const MAX_FRAME_GAP_MS = 2000;''')
replace('        cancelAnimationFrame(session.frame);\n\n        silenceAudio(session);', '''        cancelAnimationFrame(session.frame);
        if (session.visibilityHandler) {
            document.removeEventListener("visibilitychange", session.visibilityHandler);
        }
        if (session.soundtrackSource) {
            try { session.soundtrackSource.stop(); } catch (_) {}
            session.soundtrackSource.disconnect();
            session.soundtrackGain?.disconnect();
        }

        silenceAudio(session);''')
replace('    function finishRecording() {', '''    function abortRecording(reason) {
        if (!active || active.finishing) return;
        active.failed = true;
        active.failureReason = reason;
        finishRecording();
    }

    function finishRecording() {''')
replace('        active.finishing = true;\n\n        cancelAnimationFrame(active.frame);', '''        active.finishing = true;
        active.durationMs = Math.max(1, performance.now() - active.startedAt);
        cancelAnimationFrame(active.frame);''')
replace('    function saveVideo(session) {', '''    // Repair the streaming WebM Info header. This supports ordinary MediaRecorder
    // streams (unknown-size Segment, no indexed SeekHead before the first Cluster).
    // Never guess offsets for a different container layout.
    async function addWebMDuration(blob, durationMs) {
        const head = new Uint8Array(await blob.slice(0, 1024 * 1024).arrayBuffer());
        function vint(pos, id = false) {
            if (pos >= head.length || !head[pos]) throw new Error("Invalid WebM header.");
            let width = 1, mask = 128;
            while (!(head[pos] & mask)) { width++; mask >>= 1; }
            if (width > 8 || pos + width > head.length) throw new Error("Invalid WebM header.");
            let value = BigInt(id ? head[pos] : (head[pos] & (mask - 1)));
            for (let i = 1; i < width; i++) value = (value << 8n) | BigInt(head[pos+i]);
            const unknown = !id && value === (1n << BigInt(7*width)) - 1n;
            return { width, value, unknown };
        }
        function element(pos) {
            const id = vint(pos, true), size = vint(pos + id.width);
            const data = pos + id.width + size.width;
            return { id: Number(id.value), pos, idWidth: id.width, size, data,
                end: size.unknown ? Infinity : data + Number(size.value) };
        }
        function sizeBytes(n, minimum = 1) {
            let width = minimum;
            while (BigInt(n) >= (1n << BigInt(7*width)) - 1n) width++;
            if (width > 8) throw new Error("WebM size exceeds EBML capacity.");
            let v = BigInt(n) | (1n << BigInt(7*width));
            const out = new Uint8Array(width);
            for (let i = width-1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
            return out;
        }
        const header = element(0);
        if (header.id !== 0x1a45dfa3 || !Number.isFinite(header.end)) throw new Error("Invalid WebM file.");
        const segment = element(header.end);
        if (segment.id !== 0x18538067) throw new Error("WebM Segment not found.");
        let info, seekHead = false;
        for (let pos = segment.data; pos < head.length;) {
            const item = element(pos);
            if (item.id === 0x1f43b675) break;
            if (item.id === 0x114d9b74) seekHead = true;
            if (item.id === 0x1549a966) info = item;
            if (!Number.isFinite(item.end) || item.end <= pos) break;
            pos = item.end;
        }
        if (!info || info.end > head.length) throw new Error("WebM Info not found.");
        let scale = 1000000, existing;
        for (let pos = info.data; pos < info.end;) {
            const item = element(pos);
            if (item.end > info.end || item.end <= pos) throw new Error("Invalid WebM Info.");
            if (item.id === 0x2ad7b1) {
                scale = 0;
                for (let i = item.data; i < item.end; i++) scale = scale * 256 + head[i];
            }
            if (item.id === 0x4489) existing = item;
            pos = item.end;
        }
        if (!Number.isFinite(scale) || scale <= 0) throw new Error("Invalid WebM timescale.");
        const value = durationMs * 1000000 / scale;
        if (existing) {
            const width = existing.end - existing.data;
            const out = new Uint8Array(width), view = new DataView(out.buffer);
            if (width === 8) view.setFloat64(0, value);
            else if (width === 4) view.setFloat32(0, value);
            else throw new Error("Unsupported WebM Duration size.");
            return new Blob([blob.slice(0, existing.data), out, blob.slice(existing.end)], {type: blob.type});
        }
        if (seekHead || !segment.size.unknown) {
            throw new Error("Browser produced an indexed WebM without duration; cannot safely finalize it. Try another browser.");
        }
        const duration = new Uint8Array(11);
        duration.set([0x44, 0x89, 0x88]);
        new DataView(duration.buffer).setFloat64(3, value);
        const infoSize = sizeBytes(info.end - info.data + duration.length, info.size.width);
        return new Blob([blob.slice(0, info.pos + info.idWidth), infoSize,
            blob.slice(info.data, info.end), duration, blob.slice(info.end)], {type: blob.type});
    }

    async function saveVideo(session) {''')
replace('        const blob = new Blob(session.chunks, {\n            type: type\n        });', '''        let blob = new Blob(session.chunks, { type: type });''')
replace('        const extension =\n            type.includes("mp4") ? "mp4" : "webm";', '''        if (type.includes("webm")) {
            blob = await addWebMDuration(blob, session.durationMs);
        }
        const extension = type.includes("mp4") ? "mp4" : "webm";''')
replace('            const totalTime =\n                bellTime + printingTime + 1.5;', '''            const totalTime = bellTime + printingTime + FINAL_HOLD_SECONDS;''')
replace('            drawFrame(ctx, "", false);\n\n            const videoStream = canvas.captureStream(FPS);', '''            if (document.hidden) throw new Error("Keep IMPERIA WIRE visible while exporting video.");
            drawFrame(ctx, "", false);

            let videoStream = canvas.captureStream(0);
            let videoTrack = videoStream.getVideoTracks()[0];
            if (typeof videoTrack.requestFrame !== "function") {
                videoTrack.stop();
                videoStream = canvas.captureStream(FPS);
                videoTrack = videoStream.getVideoTracks()[0];
            }
            const captureFrame = () => videoTrack.requestFrame?.();''')
replace('            recorder.onerror = () => {\n                session.failed = true;\n                finishRecording();\n            };', '''            recorder.onerror = () => abortRecording("Video encoder failed. No incomplete file saved.");
            videoTrack.addEventListener("ended", () => abortRecording("Video capture stopped unexpectedly."));''')
replace('            recorder.onstop = () => {', '            recorder.onstop = async () => {')
replace('                    if (session.failed) {\n                        throw new Error("Video recording failed.");\n                    }\n\n                    saveVideo(session);', '''                    if (session.failed || !session.completed) {
                        throw new Error(session.failureReason || "Recording interrupted. No incomplete video saved.");
                    }

                    await saveVideo(session);''')
replace('            recorder.start(1000);', '''            session.startedAt = performance.now();
            session.visibilityHandler = () => {
                if (document.hidden) abortRecording("Recording cancelled: keep this tab visible until export completes.");
            };
            document.addEventListener("visibilitychange", session.visibilityHandler);
            recorder.start(1000);
            captureFrame();''')
replace('            button.textContent = "STOP & SAVE VIDEO";', '''            button.textContent = "CANCEL RECORDING";
            let lastFrame = performance.now();
            let lastCapture = -Infinity;
            let completeSince = null;''')
replace('                if (session.finishing) return;\n\n                const elapsed =', '''                if (session.finishing) return;
                if (document.hidden || now - lastFrame > MAX_FRAME_GAP_MS) {
                    abortRecording("Video rendering was interrupted. Keep this tab visible and retry.");
                    return;
                }
                if (session.audioContext && session.audioContext.state !== "running") {
                    abortRecording("Audio clock was interrupted. Retry the export.");
                    return;
                }
                lastFrame = now;
                if (now - lastCapture < 1000 / FPS - 1) {
                    session.frame = requestAnimationFrame(animate);
                    return;
                }
                lastCapture = now;

                const elapsed =''')
replace('    function scheduleAudio(session, chars, delay, bellTime) {\n        if (!session.audioContext) return;\n\n        const start =\n            session.audioContext.currentTime + 0.05;', '''    function scheduleAudio(session, chars, delay, bellTime, start) {
        if (!session.audioContext) return;''')
replace('            captureFrame();\n// IW-053: Start soundtrack', '''            captureFrame();
            const startTime = performance.now() + 50;
            const audioStartTime = session.audioContext
                ? session.audioContext.currentTime + 0.05 : null;
// IW-053: Start soundtrack''')
replace('        session.audioContext.currentTime + 0.05\n    );', '        audioStartTime\n    );')
replace('                    session, chars, delay, bellTime\n                );', '                    session, chars, delay, bellTime, audioStartTime\n                );')
replace('            const startTime = performance.now() + 50;\n\n            let previousCount', '            let previousCount')
replace('                    Math.max(0, (now - startTime) / 1000);', '''                    Math.max(0, session.audioContext
                        ? session.audioContext.currentTime - audioStartTime
                        : (now - startTime) / 1000);''')
replace('                drawFrame(ctx, visible, complete);', '''                drawFrame(ctx, visible, complete);
                captureFrame();
                if (complete && completeSince === null) completeSince = elapsed;''')
replace('                if (elapsed >= totalTime) {\n                    finishRecording();', '''                if (completeSince !== null && elapsed - completeSince >= FINAL_HOLD_SECONDS) {
                    session.completed = true;
                    finishRecording();''')
replace('        if (active) {\n            finishRecording();', '''        if (active) {
            abortRecording("Recording cancelled. No incomplete video saved.");''')
# Check syntax before changing the repository, when Node is available.
node = shutil.which('node')
if node:
    with tempfile.TemporaryDirectory() as d:
        test = Path(d) / 'video.js'
        test.write_text(s, encoding='utf-8')
        subprocess.run([node, '--check', str(test)], check=True)
else:
    print('WARNING: Node.js not found; JavaScript syntax check skipped.')
# Preserve the original outside the repository; git retains history as well.
backup = Path(tempfile.gettempdir()) / 'imperia-wire-video-before-iw054.js'
backup.write_text(original, encoding='utf-8')
path.write_text(s, encoding='utf-8')
print('IW-054 applied to js/video.js. Original backup:', backup)
print('Review with git diff -- js/video.js; test in a foreground browser before committing.')

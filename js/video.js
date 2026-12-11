
// ROTWORKS Software
// IMPERIA WIRE — IW-008 Video Export Engine

(() => {
    "use strict";

    const button = document.getElementById("record-video");
    const status = document.getElementById("video-status");
    const preview = document.getElementById("output");

    // IW-023B.1: crisis rendering integration
    let WIDTH = 1920;
    let crisis = {enabled:false};
    const HEIGHT = 1080;
    const FPS = 30;
    const MAX_SECONDS = 240;
    // IW-054: export integrity
    const FINAL_HOLD_SECONDS = 5;
    const MAX_FRAME_GAP_MS = 2000;

    const audioFiles = {
        printing: "assets/audio/Teletype Loop.mp3",
        bell: "assets/audio/Bell.mp3",
        carriage: "assets/audio/Carriage Return.mp3",
        paper: "assets/audio/Paper Feed.mp3"
    };

    let active = null;
    let preparing = false;


    // IW-053G: Cinematic title cards

    function drawCinematicCard(ctx, outro) {
        if (crisis.enabled) {
            ctx.save(); ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, WIDTH, HEIGHT); ctx.restore();
            return;
        }

        ctx.save();

        ctx.fillStyle = "#080e0a";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        ctx.strokeStyle = "#35513b";
        ctx.lineWidth = 3;

        ctx.strokeRect(
            100, 100,
            WIDTH - 200,
            HEIGHT - 200
        );

        ctx.textAlign = "center";
        ctx.fillStyle = "#91c79a";

        ctx.font = "26px Courier New, monospace";

        ctx.fillText(
            outro
                ? "CONNECTION TERMINATED"
                : "ESTABLISHING CONNECTION",
            WIDTH / 2,
            350
        );

        ctx.font = "bold 72px Courier New, monospace";

        ctx.fillText(
            outro
                ? "END OF TRANSMISSION"
                : "IMPERIA WIRE",
            WIDTH / 2,
            500
        );

        ctx.font = "32px Courier New, monospace";

        ctx.fillText(
            outro ? "NNNN" : "INCOMING TRANSMISSION",
            WIDTH / 2,
            590
        );

        ctx.beginPath();
        ctx.moveTo(400, 665);
        ctx.lineTo(WIDTH - 400, 665);
        ctx.stroke();

        ctx.font = "24px Courier New, monospace";

        ctx.fillText(
            "THE PAST, TRANSMITTED ANEW.",
            WIDTH / 2,
            740
        );

        ctx.font = "18px Courier New, monospace";

        ctx.fillText(
            "FICTIONAL ROLEPLAY TRANSMISSION",
            WIDTH / 2,
            910
        );

        ctx.restore();
    }

    function drawFrame(ctx, text, complete) {
        if (crisis.enabled) {
            window.wireCrisis.draw(ctx, text, WIDTH, HEIGHT, crisis);
            return;
        }

        window.wireAppearance.resetCharacterSpacing(ctx);
        // Dark terminal background.
        ctx.fillStyle = "#0b100d";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        // IW-005A / IW-015: Custom paper appearance
const appearance = window.wireAppearance.drawPaper(
    ctx,
    120,
    40,
    1680,
    1000
);

        ctx.strokeStyle = "#b3a68a";
        ctx.lineWidth = 3;
        ctx.strokeRect(140, 60, 1640, 960);

        const pageLayout =
            window.wireAppearance.getPageLayout("video");

        // Newswire header.
        ctx.fillStyle = appearance.ink;
        ctx.textAlign = "center";
        ctx.font = "28px Courier New, monospace";

        window.wireAppearance.drawLetterhead(
            ctx,
            WIDTH / 2,
            115,
            window.wireStamp?.getAll().length === 1
                ? 720
                : 1440,
            appearance.ink
        );

        ctx.strokeStyle = "#9a907a";
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(pageLayout.left, 150);
        ctx.lineTo(pageLayout.right, 150);
        ctx.stroke();
// IW-005C: Historical classification stamp
window.wireStamp?.drawGroup(
    ctx,
    WIDTH / 2,
    1510,
    105,
    200
);
// IW-018: Institutional emblem
window.wireEmblem?.draw(
    ctx,
    120,
    1680,
    240 + (window.wireStamp?.getLayoutOffset() || 0)
);

const emblemActive =
    Boolean(window.wireEmblem?.active());

const textStartY = (
    emblemActive ? 385 : 205
) + pageLayout.topOffset +
    (window.wireStamp?.getLayoutOffset() || 0);

const lineHeight =
    window.wireAppearance.getBodyLineHeight(44);

const visibleLines = Math.max(
    1,
    Math.floor(
        (
        900 -
        pageLayout.bottomOffset -
        textStartY
    ) / lineHeight
    ) + 1
);
        // Rolling teleprinter output.
        ctx.textAlign = "left";
        window.wireAppearance.applyBodyTypography(ctx, 30);

        const lines = text
    .split("\n")
    .slice(-visibleLines);

        lines.forEach((line, index) => {
            ctx.fillText(
                line,
                pageLayout.left,
                textStartY + index * lineHeight
            );
        });

        window.wireAppearance.resetCharacterSpacing(ctx);

        // Footer divider.
        ctx.beginPath();
        ctx.moveTo(pageLayout.left, 925);
        ctx.lineTo(pageLayout.right, 925);
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillStyle = appearance.ink;
        ctx.font = "22px Courier New, monospace";

        ctx.fillText(
            "IMPERIA WIRE — FICTIONAL ROLEPLAY TRANSMISSION",
            WIDTH / 2,
            970
        );

        // Transmission status.
        ctx.font = "16px Courier New, monospace";

        ctx.fillText(
            complete
                ? "TRANSMISSION COMPLETE"
                : "RECEIVING TRANSMISSION...",
            WIDTH / 2,
            1000
        );
    }

    function chooseFormat(withAudio) {
        const formats = withAudio
            ? [
                "video/webm;codecs=vp8,opus",
                "video/webm",
                "video/mp4"
            ]
            : [
                "video/webm;codecs=vp8",
                "video/webm",
                "video/mp4"
            ];

        return formats.find(format =>
            MediaRecorder.isTypeSupported(format)
        );
    }

    function leadSeconds(mechanical, priority, eam) {
        if (!mechanical) return 0;
        if (eam) return window.wireEam.leadTime;
        return ["FLASH", "URGENT", "PRIORITY"].includes(priority) ? 3 : 0;
    }

    async function prepareAudio(session) {
        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) {
            throw new Error("Web Audio is unavailable.");
        }

        const context = new AudioContextClass();

        session.audioContext = context;

        await context.resume();

        session.audioDestination =
            context.createMediaStreamDestination();
// IW-053: Load MP3 soundtrack
const soundtrackFile = session.soundtrackFile;

if (soundtrackFile) {
    const soundtrackData =
        await soundtrackFile.arrayBuffer();

    const soundtrackBuffer =
        await context.decodeAudioData(soundtrackData);

    const soundtrackSource =
        context.createBufferSource();

    const soundtrackGain =
        context.createGain();

    soundtrackSource.buffer = soundtrackBuffer;

    soundtrackSource.loop =
        document.getElementById("soundtrack-loop").checked;

    soundtrackGain.gain.value =
        Number(document.getElementById("soundtrack-volume").value) / 100;

    soundtrackSource.connect(soundtrackGain);

    soundtrackGain.connect(session.audioDestination);
    soundtrackGain.connect(context.destination);

    session.soundtrackSource = soundtrackSource;
    session.soundtrackGain = soundtrackGain;
}
        if (session.eamPlan) {
            await window.wireEam.prepare(session);
            return;
        }
        session.buffers = {};
        if (session.mechanicalAudio) window.wireCrisisAudio?.makeBus(session);
// IW-053C: Skip mechanical effects when disabled.
if (!session.mechanicalAudio) {
    return;
}
        await Promise.all(
            Object.entries(audioFiles).map(
                async ([name, path]) => {
                    const response = await fetch(path);

                    if (!response.ok) {
                        throw new Error(
                            "Cannot load audio: " + path
                        );
                    }

                    const data = await response.arrayBuffer();

                    session.buffers[name] =
                        await context.decodeAudioData(data);
                }
            )
        );
    }

    function scheduleSound(
        session,
        name,
        when,
        duration,
        volume,
        loop = false
    ) {
        if (!session.audioContext || duration <= 0) return;

        const context = session.audioContext;
        const source = context.createBufferSource();
        const gain = context.createGain();

        source.buffer = session.buffers[name];
        source.loop = loop;

        gain.gain.value = volume;

        source.connect(gain);

        // Send audio to both speakers and video recording.
        if (!window.wireCrisisAudio?.route(session, gain)) {
            gain.connect(context.destination);
            gain.connect(session.audioDestination);
        }

        session.sources.push(source);

        source.start(when);

        source.stop(
            when + (
                loop
                    ? duration
                    : Math.min(duration, source.buffer.duration)
            )
        );
    }

    function scheduleAudio(session, chars, delay, bellTime, start) {
        if (!session.audioContext) return;

        const printingTime = chars.length * delay / 1000;

        const volume =
            Number(document.getElementById("audio-volume").value)
            / 100;

        if (bellTime > 0) {
            scheduleSound(
                session, "bell",
                start, bellTime,
                volume * 1.00
            );
        }

        scheduleSound(
            session, "printing",
            start + bellTime,
            printingTime,
            volume * 0.65,
            true
        );

        // Carriage return effects.
        let previousReturn = -1;

        chars.forEach((char, index) => {
            const offset = (index + 1) * delay / 1000;

            if (
                char === "\n" &&
                index > 0 &&
                chars[index - 1] !== "\n" &&
                offset - previousReturn >= 0.5
            ) {
                scheduleSound(
                    session, "carriage",
                    start + bellTime + offset,
                    0.5,
                    volume * 0.35
                );

                previousReturn = offset;
            }
        });

        // Final paper-feed effect.
        scheduleSound(
            session, "paper",
            start + bellTime + printingTime,
            1.5,
            volume * 0.50
        );
    }

    function silenceAudio(session) {
        for (const source of session.sources) {
            try {
                source.stop();
            } catch (_) {}
        }
    }

    function cleanup(session) {
        cancelAnimationFrame(session.frame);
        if (session.visibilityHandler) {
            document.removeEventListener("visibilitychange", session.visibilityHandler);
        }
        if (session.soundtrackSource) {
            try { session.soundtrackSource.stop(); } catch (_) {}
            session.soundtrackSource.disconnect();
            session.soundtrackGain?.disconnect();
        }

        silenceAudio(session);

        if (session.stream) {
            session.stream.getTracks().forEach(
                track => track.stop()
            );
        }

        if (session.audioDestination) {
            session.audioDestination.stream.getTracks()
                .forEach(track => track.stop());
        }

        if (
            session.audioContext &&
            session.audioContext.state !== "closed"
        ) {
            session.audioContext.close().catch(() => {});
        }

        session.controls.forEach(({ element, disabled }) => {
            element.disabled = disabled;
        });

        active = null;
        preparing = false;

        button.disabled = false;
        button.textContent = "RECORD & EXPORT VIDEO";

        if (session.terminalCanvas) window.wireCrisis.setTerminalRecording(false);
        updatePreview();
    }

    function abortRecording(reason) {
        if (!active || active.finishing) return;
        active.failed = true;
        active.failureReason = reason;
        finishRecording();
    }

    function finishRecording() {
        if (!active || active.finishing) return;

        active.finishing = true;
        active.durationMs = Math.max(1, performance.now() - active.startedAt);
        cancelAnimationFrame(active.frame);

        silenceAudio(active);

        button.disabled = true;

        status.textContent = "FINALIZING VIDEO...";

        if (active.recorder.state !== "inactive") {
            active.recorder.stop();
        }
    }

    // Repair the streaming WebM Info header. This supports ordinary MediaRecorder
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

    async function saveVideo(session) {
        const type =
            session.recorder.mimeType ||
            session.format;

        let blob = new Blob(session.chunks, { type: type });

        if (!blob.size) {
            throw new Error("Recording contains no video data.");
        }

        if (type.includes("webm")) {
            blob = await addWebMDuration(blob, session.durationMs);
        }
        const extension = type.includes("mp4") ? "mp4" : "webm";

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;

        link.download =
            "imperia-wire-transmission." + extension;

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(
            () => URL.revokeObjectURL(url),
            30000
        );

        status.textContent =
            "VIDEO EXPORTED — " +
            (blob.size / 1024 / 1024).toFixed(2) +
            " MB";
    }

    async function startRecording() {
        if (active || preparing) return;
        crisis = window.wireCrisis?.settings() || {enabled:false};
        WIDTH = crisis.enabled ? 1440 : 1920;
        // IW-024: advanced video export integration

        preparing = true;
        button.disabled = true;

        const session = {
            chunks: [],
            sources: [],
            controls: [],
            frame: null,
            stream: null,
            recorder: null,
            finishing: false,
            failed: false
        };

        try {
            if (
                typeof MediaRecorder === "undefined" ||
                !HTMLCanvasElement.prototype.captureStream
            ) {
                throw new Error(
                    "Video recording is unsupported in this browser."
                );
            }

            const speed = document.getElementById("print-speed");

            let delay = speed
                ? Number(speed.value)
                : 25;

            if (!Number.isFinite(delay) || delay < 0) {
                delay = 25;
            }

            if (window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches) {
                delay = 0;
            }

            
// IW-053C: Independent audio sources

// IW-023B.3: crisis audio profiles
    session.crisisAudio = window.wireCrisisAudio?.settings(crisis) || {enabled:false,profile:'standard'};
    session.mechanicalAudio = audioEnabled() && delay > 0 && session.crisisAudio.profile !== 'silent';

session.soundtrackFile = (crisis.enabled && !crisis.music) ? null : (
    document.getElementById("soundtrack-file")?.files[0] || null
);

const withAudio =
    session.mechanicalAudio ||
    Boolean(session.soundtrackFile);


            if (withAudio && location.protocol === "file:") {
                throw new Error(
                    "Open IMPERIA WIRE through a local web server " +
                    "or GitHub Pages to record audio."
                );
            }

            const exportConfig = window.wireVideoExport.settings(crisis.enabled);
            const format = chooseFormat(withAudio);

            if (!format) {
                throw new Error(
                    "No supported video format was found."
                );
            }

            session.format = format;

            // Create the recording surface.
            if (crisis.eam) session.terminalCanvas = window.wireCrisis.setTerminalRecording(true);
            const canvas = session.terminalCanvas || document.createElement("canvas");

            canvas.width = WIDTH;
            canvas.height = HEIGHT;

            const ctx = canvas.getContext("2d");

            if (!ctx) {
                throw new Error("Canvas rendering unavailable.");
            }

            if (crisis.enabled) window.wireCrisis.font(ctx);
            else window.wireAppearance.applyBodyTypography(ctx, 30);
            // IW-024C: explicit sequence composition
            const primaryText = window.wireCrisisSequence.screenText(createTransmission(),crisis);
            const lines = wrapCanvasLines(ctx, primaryText,
                crisis.enabled ? WIDTH - 200 : window.wireAppearance.getPageLayout("video").width);

            const chars = Array.from(lines.join("\n"));

            const priority = getValue("priority");

            const bellTime = leadSeconds(session.mechanicalAudio, priority, crisis.eam);

            // IW-023B.4: sequential crisis dispatches
            const sequence = crisis.enabled ? window.wireCrisisSequence.build(
                text => wrapCanvasLines(ctx, text, WIDTH - 200), delay, bellTime
            ) : null;
            const printingTime = chars.length * delay / 1000;
            if (crisis.eam && session.mechanicalAudio) {
                session.eamPlan = window.wireEam.cuePlan(printingTime, crisis);
            }

            const introTime = crisis.enabled ? 0 : Number(
                document.getElementById("cinematic-intro")?.value ?? 0
            );

            const outroTime = crisis.enabled ? 1 : Number(
                document.getElementById("cinematic-outro")?.value ?? 0
            );

            const totalTime = sequence ? sequence.end + outroTime :
                introTime +
                bellTime +
                printingTime +
                FINAL_HOLD_SECONDS +
                outroTime;

            if (totalTime > MAX_SECONDS) {
                throw new Error(
                    "Recording exceeds 240 seconds. " +
                    "Choose a faster speed or shorten the bulletin."
                );
            }

            const exportRates = window.wireVideoExport.report(exportConfig,totalTime,withAudio);
            const exportSurface = window.wireVideoExport.surface(canvas,exportConfig);

            // Stop normal transmission playback.
            stopPrinting();

            // Lock existing controls during recording.
            session.controls = Array.from(
                document.querySelectorAll(
                    "main input, main select, main textarea, main button"
                )
            )
                .filter(element => element !== button)
                .map(element => ({
                    element,
                    disabled: element.disabled
                }));

            session.controls.forEach(({ element }) => {
                element.disabled = true;
            });

            status.textContent = "PREPARING VIDEO SYSTEM...";

            if (withAudio) {
                await prepareAudio(session);
            }

            if (document.hidden) throw new Error("Keep IMPERIA WIRE visible while exporting video.");
            if (sequence || introTime > 0) {
                drawCinematicCard(ctx, false);
            } else {
                drawFrame(ctx, "", false);
            }

            exportSurface.copy();
            // IW-024B: single-write capture. Use one capture path, never mix auto capture and manual requests.
            const videoStream = exportSurface.canvas.captureStream(exportConfig.fps);
            const videoTrack = videoStream.getVideoTracks()[0];
            const captureFrame = () => exportSurface.copy();

            session.stream = videoStream;

            if (withAudio) {
                session.audioDestination.stream
                    .getAudioTracks()
                    .forEach(track => videoStream.addTrack(track));
            }

            const recorder = new MediaRecorder(videoStream, {
                mimeType: format,
                videoBitsPerSecond: exportRates.videoRate,
                ...(withAudio ? {audioBitsPerSecond:exportRates.audioRate} : {})
            });

            session.recorder = recorder;

            recorder.ondataavailable = event => {
                if (event.data.size > 0) {
                    session.chunks.push(event.data);
                }
            };

            recorder.onerror = () => abortRecording("Video encoder failed. No incomplete file saved.");
            videoTrack.addEventListener("ended", () => abortRecording("Video capture stopped unexpectedly."));

            recorder.onstop = async () => {
                try {
                    if (session.failed || !session.completed) {
                        throw new Error(session.failureReason || "Recording interrupted. No incomplete video saved.");
                    }

                    await saveVideo(session);

                } catch (error) {
                    status.textContent = error.message;
                } finally {
                    cleanup(session);
                }
            };

            active = session;

            session.startedAt = performance.now();
            session.visibilityHandler = () => {
                if (document.hidden) abortRecording("Recording cancelled: keep this tab visible until export completes.");
            };
            document.addEventListener("visibilitychange", session.visibilityHandler);
            recorder.start(1000);
            captureFrame();
            const startTime = performance.now() + 50;
            const audioStartTime = session.audioContext
                ? session.audioContext.currentTime + 0.05 : null;

// IW-053D: Cinematic soundtrack envelope

if (session.soundtrackSource) {

    const source = session.soundtrackSource;
    const gain = session.soundtrackGain.gain;

    const targetVolume = Math.max(
        0,
        Math.min(
            1,
            Number(document.getElementById(
                "soundtrack-volume"
            ).value) / 100
        )
    );

    let fadeIn = Number(
        document.getElementById(
            "soundtrack-fade-in"
        )?.value ?? 3
    );

    let fadeOut = Number(
        document.getElementById(
            "soundtrack-fade-out"
        )?.value ?? 5
    );

    fadeIn = Math.max(0, Math.min(15, fadeIn));
    fadeOut = Math.max(0, Math.min(15, fadeOut));

    // IW-053F: Soundtrack offset.
    const requestedOffset = Number(
        document.getElementById("soundtrack-start")?.value ?? 0
    );

    const soundtrackOffset = Math.max(
        0,
        Math.min(
            Number.isFinite(requestedOffset) ? requestedOffset : 0,
            Math.max(0, source.buffer.duration - 0.001)
        )
    );

    const musicLimit = crisis.enabled ? totalTime - outroTime : totalTime;
    const musicDuration = source.loop ? musicLimit : Math.min(
        musicLimit, source.buffer.duration - soundtrackOffset
    );

    // Prevent overlapping fades in short videos.
    const combinedFade = fadeIn + fadeOut;

    if (
        combinedFade > musicDuration &&
        combinedFade > 0
    ) {

        const scale =
            musicDuration / combinedFade;

        fadeIn *= scale;
        fadeOut *= scale;
    }

    const start = audioStartTime;
    const end = start + musicDuration;

    const fadeInEnd = start + fadeIn;

    const fadeOutStart = Math.max(
        fadeInEnd,
        end - fadeOut
    );

    gain.cancelScheduledValues(start);

    // Fade in.
    gain.setValueAtTime(
        fadeIn > 0 ? 0 : targetVolume,
        start
    );

    if (fadeIn > 0) {

        gain.linearRampToValueAtTime(
            targetVolume,
            fadeInEnd
        );
    }

    // Maintain selected soundtrack volume.
    if (fadeOut > 0) {

        gain.setValueAtTime(
            targetVolume,
            fadeOutStart
        );

        // Fade out smoothly.
        gain.linearRampToValueAtTime(
            0,
            end
        );
    }

    source.start(start, soundtrackOffset);
    source.stop(end);
}


            if (session.eamPlan) {
                window.wireEam.schedule(session, audioStartTime);
            } else if (session.mechanicalAudio) {
                if (sequence) {
                    sequence.pages.forEach((page, index) => {
                        const initialBell = index === 0 ? bellTime : 0;
                        scheduleAudio(session, page.chars, delay, initialBell,
                            audioStartTime + page.start - initialBell);
                    });
                    // One ambient bed and one signal-fade envelope for the whole sequence.
                    window.wireCrisisAudio?.schedule(session, audioStartTime, sequence.end,
                        Number(document.getElementById("audio-volume").value) / 100, sequence);
                } else {
                    scheduleAudio(session, chars, delay, bellTime, audioStartTime + introTime);
                    window.wireCrisisAudio?.schedule(session, audioStartTime + introTime,
                        bellTime + printingTime + FINAL_HOLD_SECONDS,
                        Number(document.getElementById("audio-volume").value) / 100);
                }
            }

            let previousCount = -1;
            let previousSecond = -1;

            button.disabled = false;
            button.textContent = "CANCEL RECORDING";
            let lastFrame = performance.now();
            const frameClock = window.wireVideoExport.frameClock(exportConfig.fps);
            let completeSince = null;

            function animate(now) {
                if (session.finishing) return;
                if (document.hidden || now - lastFrame > MAX_FRAME_GAP_MS) {
                    abortRecording("Video rendering was interrupted. Keep this tab visible and retry.");
                    return;
                }
                if (session.audioContext && session.audioContext.state !== "running") {
                    abortRecording("Audio clock was interrupted. Retry the export.");
                    return;
                }
                lastFrame = now;
                if (!frameClock.ready(now)) {
                    session.frame = requestAnimationFrame(animate);
                    return;
                }

                const elapsed =
                    Math.max(0, session.audioContext
                        ? session.audioContext.currentTime - audioStartTime
                        : (now - startTime) / 1000);

                // IW-023B.5: synchronized crisis timeline
                if (crisis.enabled) crisis.elapsed = elapsed;
                if (sequence) {
                    const page = window.wireCrisisSequence.frame(sequence, elapsed);
                    if (page.black) drawCinematicCard(ctx, true);
                    else drawFrame(ctx, page.text, page.complete);
                    captureFrame();
                    if (preview.textContent !== page.text) preview.textContent = page.text;
                    const seconds = Math.floor(elapsed);
                    if (seconds !== previousSecond) {
                        status.textContent = "REC — SCREEN " + Math.min(page.index + 1, sequence.pages.length) +
                            " / " + sequence.pages.length + " — " + seconds + " / " + Math.ceil(totalTime) + " SEC";
                        previousSecond = seconds;
                    }
                    if (elapsed >= totalTime) {
                        session.completed = true;
                        finishRecording();
                        return;
                    }
                    session.frame = requestAnimationFrame(animate);
                    return;
                }

                const printElapsed =
                    Math.max(0, elapsed - introTime - bellTime);

                const count = elapsed < introTime
                    ? 0
                    : delay === 0
                    ? chars.length
                    : Math.min(
                        chars.length,
                        Math.floor(printElapsed * 1000 / delay)
                    );

                const visible =
                    chars.slice(0, count).join("");

                const complete = count >= chars.length;

                if (complete && completeSince === null) {
                    completeSince = elapsed;
                }

                const showingOutro =
                    outroTime > 0 &&
                    completeSince !== null &&
                    elapsed >= completeSince + FINAL_HOLD_SECONDS;

                if (elapsed < introTime) {
                    drawCinematicCard(ctx, false);
                } else if (showingOutro) {
                    drawCinematicCard(ctx, true);
                } else {
                    drawFrame(ctx, visible, complete);
                }

                captureFrame();

                if (count !== previousCount) {
                    preview.textContent = visible;
                    previousCount = count;
                }

                const seconds = Math.floor(elapsed);

                if (seconds !== previousSecond) {
                    status.textContent =
                        "REC — " + seconds +
                        " / " + Math.ceil(totalTime) + " SEC";

                    previousSecond = seconds;
                }

                if (completeSince !== null && elapsed - completeSince >= FINAL_HOLD_SECONDS + outroTime) {
                    session.completed = true;
                    finishRecording();
                    return;
                }

                session.frame =
                    requestAnimationFrame(animate);
            }

            session.frame =
                requestAnimationFrame(animate);

        } catch (error) {
            if (
                session.recorder &&
                session.recorder.state !== "inactive"
            ) {
                session.failed = true;
                finishRecording();
            } else {
                // IW-053: Stop and release soundtrack
if (session.soundtrackSource) {
    try {
        session.soundtrackSource.stop();
    } catch (error) {
        // Source already stopped or not started.
    }

    session.soundtrackSource.disconnect();
    session.soundtrackGain?.disconnect();

    session.soundtrackSource = null;
    session.soundtrackGain = null;
}
                cleanup(session);
            }

            status.textContent = error.message;

            console.error("IMPERIA WIRE video:", error);
        }
    }

    // IW-024: preflight without starting audio or recording.
    document.getElementById("iw-export-estimate")?.addEventListener("click", () => {
        if (active || preparing) return;
        try {
            const c = window.wireCrisis?.settings() || {enabled:false};
            const config = window.wireVideoExport.settings(c.enabled);
            const speed = document.getElementById("print-speed");
            let delay = speed ? Number(speed.value) : 25;
            if (!Number.isFinite(delay) || delay < 0) delay = 25;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) delay = 0;
            const ca = window.wireCrisisAudio?.settings(c) || {profile:'standard'};
            const mechanical = audioEnabled() && delay > 0 && ca.profile !== 'silent';
            const music = !(c.enabled && !c.music) && Boolean(document.getElementById("soundtrack-file")?.files[0]);
            const ctx = document.createElement("canvas").getContext("2d");
            if (c.enabled) window.wireCrisis.font(ctx);
            else window.wireAppearance.applyBodyTypography(ctx,30);
            const width = c.enabled ? 1240 : window.wireAppearance.getPageLayout("video").width;
            const primaryText = window.wireCrisisSequence.screenText(createTransmission(),c);
            const chars = Array.from(wrapCanvasLines(ctx,primaryText,width).join("\n"));
            const bell = leadSeconds(mechanical, getValue("priority"), c.eam);
            const sequence = c.enabled ? window.wireCrisisSequence.build(t=>wrapCanvasLines(ctx,t,width),delay,bell) : null;
            const intro = c.enabled ? 0 : Number(document.getElementById("cinematic-intro")?.value ?? 0);
            const outro = c.enabled ? 1 : Number(document.getElementById("cinematic-outro")?.value ?? 0);
            const total = sequence ? sequence.end+outro : intro+bell+chars.length*delay/1000+FINAL_HOLD_SECONDS+outro;
            if (!Number.isFinite(total) || total>MAX_SECONDS) throw new Error("Recording exceeds 240 seconds. Choose a faster speed or shorten the bulletin.");
            window.wireVideoExport.report(config,total,mechanical||music);
        } catch(e) {document.getElementById("iw-export-status").textContent=e.message;}
    });

    button.addEventListener("click", () => {
        if (active) {
            abortRecording("Recording cancelled. No incomplete video saved.");
        } else {
            startRecording();
        }
    });

})();

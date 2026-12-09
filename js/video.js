
// ROTWORKS Software
// IMPERIA WIRE — IW-008 Video Export Engine

(() => {
    "use strict";

    const button = document.getElementById("record-video");
    const status = document.getElementById("video-status");
    const preview = document.getElementById("output");

    const WIDTH = 1920;
    const HEIGHT = 1080;
    const FPS = 30;
    const MAX_SECONDS = 240;

    const audioFiles = {
        printing: "assets/audio/Teletype Loop.mp3",
        bell: "assets/audio/Bell.mp3",
        carriage: "assets/audio/Carriage Return.mp3",
        paper: "assets/audio/Paper Feed.mp3"
    };

    let active = null;
    let preparing = false;

    function drawFrame(ctx, text, complete) {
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

        // Newswire header.
        ctx.fillStyle = appearance.ink;
        ctx.textAlign = "center";
        ctx.font = "28px Courier New, monospace";

        ctx.fillText(
            "INTERNATIONAL WIRE SERVICE",
            WIDTH / 2,
            115
        );

        ctx.strokeStyle = "#9a907a";
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(200, 150);
        ctx.lineTo(1720, 150);
        ctx.stroke();
// IW-005C: Historical classification stamp
window.wireStamp?.draw(
    ctx,
    1510,
    105,
    300
);
// IW-018: Institutional emblem
window.wireEmblem?.draw(
    ctx,
    120,
    1680,
    240
);

const emblemActive =
    Boolean(window.wireEmblem?.active());

const textStartY =
    emblemActive ? 385 : 205;

const visibleLines =
    emblemActive ? 12 : 16;
        // Rolling teleprinter output.
        ctx.textAlign = "left";
        ctx.font = "30px Courier New, monospace";

        const lines = text
    .split("\n")
    .slice(-visibleLines);

        lines.forEach((line, index) => {
            ctx.fillText(
                line,
                200,
                textStartY + index * 44
            );
        });

        // Footer divider.
        ctx.beginPath();
        ctx.moveTo(200, 925);
        ctx.lineTo(1720, 925);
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
const soundtrackFile =
    document.getElementById("soundtrack-file")?.files[0];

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
        session.buffers = {};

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
        gain.connect(context.destination);
        gain.connect(session.audioDestination);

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

    function scheduleAudio(session, chars, delay, bellTime) {
        if (!session.audioContext) return;

        const start =
            session.audioContext.currentTime + 0.05;

        const printingTime = chars.length * delay / 1000;

        const volume =
            Number(document.getElementById("audio-volume").value)
            / 100;

        if (bellTime > 0) {
            scheduleSound(
                session, "bell",
                start, bellTime,
                volume * 0.50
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

        updatePreview();
    }

    function finishRecording() {
        if (!active || active.finishing) return;

        active.finishing = true;

        cancelAnimationFrame(active.frame);

        silenceAudio(active);

        button.disabled = true;

        status.textContent = "FINALIZING VIDEO...";

        if (active.recorder.state !== "inactive") {
            active.recorder.stop();
        }
    }

    function saveVideo(session) {
        const type =
            session.recorder.mimeType ||
            session.format;

        const blob = new Blob(session.chunks, {
            type: type
        });

        if (!blob.size) {
            throw new Error("Recording contains no video data.");
        }

        const extension =
            type.includes("mp4") ? "mp4" : "webm";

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

            const withAudio = audioEnabled() && delay > 0;

            if (withAudio && location.protocol === "file:") {
                throw new Error(
                    "Open IMPERIA WIRE through a local web server " +
                    "or GitHub Pages to record audio."
                );
            }

            const format = chooseFormat(withAudio);

            if (!format) {
                throw new Error(
                    "No supported video format was found."
                );
            }

            session.format = format;

            // Create the recording surface.
            const canvas = document.createElement("canvas");

            canvas.width = WIDTH;
            canvas.height = HEIGHT;

            const ctx = canvas.getContext("2d");

            if (!ctx) {
                throw new Error("Canvas rendering unavailable.");
            }

            ctx.font = "30px Courier New, monospace";

            const lines = wrapCanvasLines(
                ctx,
                createTransmission(),
                1520
            );

            const chars = Array.from(lines.join("\n"));

            const priority = getValue("priority");

            const bellTime =
                withAudio &&
                (priority === "FLASH" || priority === "URGENT")
                    ? 0.7
                    : 0;

            const printingTime = chars.length * delay / 1000;

            const totalTime =
                bellTime + printingTime + 1.5;

            if (totalTime > MAX_SECONDS) {
                throw new Error(
                    "Recording exceeds 240 seconds. " +
                    "Choose a faster speed or shorten the bulletin."
                );
            }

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

            drawFrame(ctx, "", false);

            const videoStream = canvas.captureStream(FPS);

            session.stream = videoStream;

            if (withAudio) {
                session.audioDestination.stream
                    .getAudioTracks()
                    .forEach(track => videoStream.addTrack(track));
            }

            const recorder = new MediaRecorder(videoStream, {
                mimeType: format,
                videoBitsPerSecond: 1800000
            });

            session.recorder = recorder;

            recorder.ondataavailable = event => {
                if (event.data.size > 0) {
                    session.chunks.push(event.data);
                }
            };

            recorder.onerror = () => {
                session.failed = true;
                finishRecording();
            };

            recorder.onstop = () => {
                try {
                    if (session.failed) {
                        throw new Error("Video recording failed.");
                    }

                    saveVideo(session);

                } catch (error) {
                    status.textContent = error.message;
                } finally {
                    cleanup(session);
                }
            };

            active = session;

            recorder.start(1000);
// IW-053: Start soundtrack
if (session.soundtrackSource) {
    session.soundtrackSource.start(
        session.audioContext.currentTime + 0.05
    );
}
            if (withAudio) {
                scheduleAudio(
                    session, chars, delay, bellTime
                );
            }

            const startTime = performance.now() + 50;

            let previousCount = -1;
            let previousSecond = -1;

            button.disabled = false;
            button.textContent = "STOP & SAVE VIDEO";

            function animate(now) {
                if (session.finishing) return;

                const elapsed =
                    Math.max(0, (now - startTime) / 1000);

                const printElapsed =
                    Math.max(0, elapsed - bellTime);

                const count = delay === 0
                    ? chars.length
                    : Math.min(
                        chars.length,
                        Math.floor(printElapsed * 1000 / delay)
                    );

                const visible =
                    chars.slice(0, count).join("");

                const complete = count >= chars.length;

                drawFrame(ctx, visible, complete);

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

                if (elapsed >= totalTime) {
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

    button.addEventListener("click", () => {
        if (active) {
            finishRecording();
        } else {
            startRecording();
        }
    });

})();

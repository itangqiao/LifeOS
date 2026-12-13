# Built-in transcription process

Build into a new private directory with
`node plugins/knowledge-reading/runtime/release.mjs pack NEW_PRIVATE_DIRECTORY`.
The canonical manifest SHA-256 is reviewed and pinned independently in
`src/supervisor/builtin-pipe.mjs`. Regenerate the release and review its pin
when worker, transcriber or subtitle bytes change. The payload needs Node
22.18+ with built-in TypeScript stripping, not a checkout or node_modules.
Never use this path for user-provided uploads.

The host installer stages fixed files only, registers the installation UUID
and issues an opaque snapshot after checking activation and current revision.
Run jobs outside the catalog lock under the existing task reservation. Recheck
the revision before saving. A dedicated POSIX group runs the one-shot worker
and its non-detached FFmpeg and whisper.cpp processes. No port, shell, arbitrary
executable argument or inherited environment is exposed. The only operator
settings passed through are LIFEOS_FFMPEG_BIN, LIFEOS_WHISPER_CLI and
LIFEOS_WHISPER_MODEL. They must point to trusted non-daemonizing tools/model.
This is not a sandbox against compromised tools or a hostile same-user process.

A private active.json reservation precedes spawn. Abort requests target only a
live owned worker group. A missing leader alone is not proof of group exit.
On READING_EXIT_UNCONFIRMED, keep the task, lock, working files and installation.
Do not return a normal terminal receipt. Recovery must be explicitly authorized
under the catalog lock for the same revision; it checks both PID and group
absence without sending termination signals. Incomplete or inconsistent
ownership requires manual inspection. The archive and purge remain host-owned.

Run `node --test plugins/knowledge-reading/runtime/*.test.mjs`. These focused
checks do not replace the integrated lifecycle and data-retention acceptance.

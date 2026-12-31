# SPDX-License-Identifier: MIT
"""Real Clasp integration tests for all micro-apps in pocket-apps."""
from __future__ import annotations

import http.client
import json
import math
import struct
import subprocess
import sys
import threading
import wave
from pathlib import Path

import pytest
from pocket_music.clasp import (
    ClaspConfig,
    ClaspWorkspace,
    discover_apps_dir,
    make_clasp_server,
)

REPO_ROOT = Path(__file__).resolve().parents[1]


def _write_groove_wav(path: Path, *, sample_rate: int = 44100, duration_s: float = 2.0) -> Path:
    n_frames = int(sample_rate * duration_s)
    samples = []
    for i in range(n_frames):
        t = i / sample_rate
        beat_env = math.exp(-((t % 0.5) * 14.0))
        val = 0.38 * beat_env * math.sin(2.0 * math.pi * 65.0 * t) + 0.16 * math.sin(2.0 * math.pi * 220.0 * t)
        samples.append(int(max(-0.95, min(0.95, val)) * 32767))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack(f"<{n_frames}h", *samples))
    return path


def _call(server, path: str, *, data=None, headers=None, method=None):
    conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=30)
    req_headers: dict[str, str] = {}
    if data is not None:
        req_headers["Content-Type"] = "application/json"
        req_headers["Origin"] = server.origin
        req_headers["X-Pocket-CSRF"] = server.gateway.config.csrf_token
    if headers:
        req_headers.update(headers)
    body = json.dumps(data).encode("utf-8") if data is not None else None
    conn.request(method or ("POST" if body is not None else "GET"), path, body=body, headers=req_headers)
    resp = conn.getresponse()
    raw = resp.read()
    ctype = resp.headers.get("Content-Type", "")
    parsed = json.loads(raw) if raw and "application/json" in ctype else raw
    status, resp_headers = resp.status, dict(resp.headers)
    conn.close()
    return status, parsed, resp_headers


@pytest.fixture
def clasp_with_apps(tmp_path: Path):
    ws = tmp_path / "studio"
    ws.mkdir()
    _write_groove_wav(ws / "sketch.wav")
    mounts = discover_apps_dir(REPO_ROOT / "apps")
    config = ClaspConfig(
        workspaces=(ClaspWorkspace("default", ws.resolve()),),
        app_mounts=mounts,
        include_builtin_apps=False,
    )
    server = make_clasp_server(config, port=0)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield server, ws
    server.shutdown()
    server.server_close()
    thread.join(timeout=2)


def test_shared_css_in_sync():
    res = subprocess.run([sys.executable, str(REPO_ROOT / "scripts" / "sync_shared.py"), "--check"], check=False)
    assert res.returncode == 0


def test_all_external_apps_discovered_and_served_standalone(clasp_with_apps):
    server, _ = clasp_with_apps
    st, info, _ = _call(server, "/clasp/v1/info")
    assert st == 200
    app_ids = {a["app_id"] for a in info["apps"]}
    assert app_ids == {"audio-check", "aural-lens", "explorer", "harmony-bench", "jazz-ear", "pad-kit", "set-audit", "stem-bench"}

    for app_id in sorted(app_ids):
        st, html, hdrs = _call(server, f"/apps/{app_id}/")
        assert st == 200, app_id
        assert f'content="{server.gateway.config.csrf_token}"'.encode() in html
        assert "default-src 'self'" in hdrs["Content-Security-Policy"]
        # Strict CSP guard: zero inline style attributes across all micro-apps
        assert b" style=" not in html, f"Inline style found in {app_id}/index.html"
        st_css, css, _ = _call(server, f"/apps/{app_id}/pocket-ui.css")
        assert st_css == 200 and len(css) > 100


def test_aural_lens_workflow(clasp_with_apps):
    server, ws = clasp_with_apps
    st, built, _ = _call(
        server,
        "/clasp/v1/providers/aural_build",
        data={
            "arguments": {
                "path": "sketch.wav",
                "output_path": "sketch-signal-v2.aural",
                "profile": "signal",
                "signal_version": "v2",
                "beats_per_bar": 4,
            }
        },
    )
    assert st == 200, built
    assert (ws / "sketch-signal-v2.aural").is_file()

    st, inspected, _ = _call(server, "/clasp/v1/providers/aural_inspect", data={"arguments": {"path": "sketch-signal-v2.aural"}})
    assert st == 200 and inspected["result"]["source"]["sample_rate"] == 44100
    frames = inspected["result"]["source"]["frames"]

    st, queried, _ = _call(
        server,
        "/clasp/v1/providers/aural_query",
        data={"arguments": {"path": "sketch-signal-v2.aural", "layer": "signal.window", "start_frame": 0, "end_frame": frames, "limit": 20}},
    )
    assert st == 200 and len(queried["result"]["rows"]) > 0

    # Layer Record Inspector detail drill-down
    first_id = queried["result"]["rows"][0]["id"]
    st, detail, _ = _call(
        server,
        "/clasp/v1/providers/aural_detail",
        data={"arguments": {"path": "sketch-signal-v2.aural", "record_id": first_id}},
    )
    assert st == 200 and detail["result"]["record_id"] == first_id

    # A/B Split Contrast Probe
    st, contrast, _ = _call(
        server,
        "/clasp/v1/providers/aural_contrast",
        data={"arguments": {"path": "sketch-signal-v2.aural", "split_frame": frames // 2, "window_frames": frames // 4}},
    )
    assert st == 200 and "change_db" in contrast["result"]

    # Groove feel & brightness measurement (with explicit native_bpm on signal-only edition)
    st, groove, _ = _call(
        server,
        "/clasp/v1/providers/aural_groove_feel",
        data={"arguments": {"audio_path": "sketch.wav", "aural_path": "sketch-signal-v2.aural", "native_bpm": 120.0}},
    )
    assert st == 200 and "four_on_floor_score" in groove["result"], groove


def test_harmony_bench_voicing_preview_stream_and_feedback(clasp_with_apps):
    server, _ = clasp_with_apps
    store = "harmony-store"
    attr = {"actor": "Musician", "actor_kind": "human", "statement": "Cadence", "uncertainty": []}

    st, prog, _ = _call(
        server,
        "/clasp/v1/providers/harmony_progression_create",
        data={
            "actor_kind": "human",
            "arguments": {
                "store_root": store,
                "request_id": "hb-prog-1",
                "definition": {
                    "label": "Eb Cadence",
                    "clock": {"space": "arrangement_qn", "length_qn": {"n": 8, "d": 1}, "pickup_qn": {"n": 0, "d": 1}},
                    "key_regions": [
                        {
                            "id": "kr-1",
                            "span_qn": [{"n": 0, "d": 1}, {"n": 8, "d": 1}],
                            "key": {"tonic": {"step": "E", "alter": -1}, "mode": "major"},
                            "basis": "authored",
                            "attribution": attr,
                        }
                    ],
                    "spans": [
                        {
                            "span_id": "s1",
                            "start_qn": {"n": 0, "d": 1},
                            "end_qn": {"n": 4, "d": 1},
                            "chord": {"kind": "chord", "root": {"step": "F", "alter": 0}, "quality": "m7b5"},
                            "basis": "authored",
                            "attribution": attr,
                        },
                        {
                            "span_id": "s2",
                            "start_qn": {"n": 4, "d": 1},
                            "end_qn": {"n": 8, "d": 1},
                            "chord": {"kind": "chord", "root": {"step": "B", "alter": -1}, "quality": "7alt"},
                            "basis": "authored",
                            "attribution": attr,
                        },
                    ],
                },
            },
        },
    )
    assert st == 200, prog
    prog_h = prog["result"]["artifacts"]["progression"]

    st, prop, _ = _call(
        server,
        "/clasp/v1/providers/harmony_voicing_propose",
        data={
            "arguments": {
                "store_root": store,
                "request_id": "hb-prop-1",
                "definition": {
                    "label": "Two voicings",
                    "progression": prog_h,
                    "voicing_profiles": ["shell_3_7_plus_bass/v1", "drop2_closed/v1"],
                    "alt_voicing_rule": "b9_b13",
                    "register_bounds": {"bass_midi": [36, 55], "comp_midi": [48, 74]},
                },
            }
        },
    )
    assert st == 200, prop
    cands = prop["result"]["candidates"]
    assert len(cands) == 2

    st, tm, _ = _call(
        server,
        "/clasp/v1/providers/musical_time",
        data={
            "arguments": {
                "operation": "create",
                "store_root": store,
                "request_id": "hb-tm-1",
                "definition": {
                    "source_context": {
                        "schema": "pocket.time-context/v1",
                        "context_id": "hb-120",
                        "attribution": "Harmony Bench test",
                    },
                    "domain_qn": {"start": {"n": 0, "d": 1}, "end": {"n": 8, "d": 1}},
                    "tempo": [{"at_qn": {"n": 0, "d": 1}, "bpm": {"n": 120, "d": 1}, "interpolation": "step"}],
                    "host_origin": {"arrangement_qn": {"n": 0, "d": 1}, "host_seconds": {"n": 0, "d": 1}},
                },
            }
        },
    )
    assert st == 200, tm
    tm_h = tm["result"]["artifacts"]["time_map"]

    renders, previews = [], []
    for idx, cand in enumerate(cands):
        st, ren, _ = _call(
            server,
            "/clasp/v1/providers/midi_reference_render",
            data={
                "arguments": {
                    "store_root": store,
                    "request_id": f"hb-ren-{idx}",
                    "material": cand["material"],
                    "time_map": tm_h,
                    "sample_rate": 44100,
                    "channels": 2,
                }
            },
        )
        assert st == 200, ren
        renders.append(ren["result"]["artifacts"]["render"])
        st, prev, _ = _call(
            server,
            "/clasp/v1/providers/practice_preview",
            data={
                "arguments": {
                    "store_root": store,
                    "request_id": f"hb-prev-{idx}",
                    "render": renders[-1],
                    "profile": "browser-pcm16-original-rate/v1",
                }
            },
        )
        assert st == 200, prev
        previews.append(prev["result"])

    audio_rel = f"{store}/{previews[0]['artifacts']['audio']['artifact_uri']}"
    st, wav_chunk, hdrs = _call(server, f"/clasp/v1/workspace/media/{audio_rel}", headers={"Range": "bytes=0-43"})
    assert st == 206 and len(wav_chunk) == 44 and hdrs["Content-Type"] == "audio/wav"

    st, comp, _ = _call(
        server,
        "/clasp/v1/providers/midi_reference_compare",
        data={
            "actor_kind": "human",
            "arguments": {
                "store_root": store,
                "request_id": "hb-comp-1",
                "question": "Shell vs Drop-2",
                "baseline_render": renders[0],
                "candidate_renders": [renders[1]],
                "attribution": attr,
            },
        },
    )
    assert st == 200, comp

    frames = previews[0]["change_summary"]["frames"]
    st, fb, _ = _call(
        server,
        "/clasp/v1/providers/practice_feedback",
        data={
            "actor_kind": "human",
            "arguments": {
                "store_root": store,
                "request_id": "hb-fb-1",
                "comparison": comp["result"]["artifacts"]["comparison"],
                "render": renders[0],
                "interval_frames": [0, frames],
                "actor": "Musician",
                "actor_kind": "human",
                "note": "Synthetic fixture check; no listening performed.",
                "decision": "keep",
                "preview": previews[0]["artifacts"]["preview"],
            },
        },
    )
    assert st == 200, fb
    assert fb["result"]["artifacts"]["feedback"]["artifact_schema"] == "pocket.practice-feedback/v2"


def test_stem_bench_eq_carve_and_catmull_rom_resample(clasp_with_apps):
    server, ws = clasp_with_apps
    st, caps, _ = _call(server, "/clasp/v1/providers/inspect_dsp_capabilities", data={"arguments": {}})
    assert st == 200, caps
    assert caps["result"]["profiles"]["catmull_rom_cubic/v1"]["available"] is True

    # Bounded zero-phase EQ & Mid/Side stem carve into a fresh subdirectory
    st, ident, _ = _call(server, "/clasp/v1/providers/identify_audio", data={"arguments": {"path": "sketch.wav"}})
    assert st == 200
    frames = ident["result"]["frames"]
    st, carved, _ = _call(
        server,
        "/clasp/v1/providers/stem_extract_eq",
        data={
            "arguments": {
                "source_path": "sketch.wav",
                "output_path": "stems/sketch-vocal.wav",
                "start_frame": 0,
                "end_frame": frames // 2,
                "hpf_hz": 250.0,
                "hpf_order": 6,
                "lpf_hz": 6500.0,
                "lpf_order": 4,
                "presence_hz": 1800.0,
                "presence_gain_db": 2.0,
                "presence_q": 1.4,
                "side_attenuation_db": -18.0,
                "zero_phase": True,
            }
        },
    )
    assert st == 200, carved
    assert (ws / "stems" / "sketch-vocal.wav").is_file()

    # Physical layer audit against untouched source
    st, audit, _ = _call(
        server,
        "/clasp/v1/providers/aural_layer_audit",
        data={"arguments": {"host_path": "sketch.wav", "layer_path": "stems/sketch-vocal.wav", "bpm": 120.0}},
    )
    assert st == 200, audit
    assert audit["result"]["automatic_edit_authorized"] is False

    # Quantized pre-roll beat calculation
    st, pr, _ = _call(
        server,
        "/clasp/v1/providers/quantized_pre_roll_beats",
        data={"arguments": {"start_sec": 0.5, "src_bpm": 120.0, "preferred_pre_beats": 4, "beats_per_bar": 4}},
    )
    assert st == 200, pr

    # Stream carved WAV back via Clasp byte-range endpoint
    st, chunk, hdrs = _call(
        server,
        "/clasp/v1/workspace/media/stems/sketch-vocal.wav",
        headers={"Range": "bytes=0-43"},
    )
    assert st == 206 and len(chunk) == 44 and hdrs["Content-Type"] == "audio/wav"

    # Dependency-free Catmull-Rom cubic resample to 48 kHz
    st, res, _ = _call(
        server,
        "/clasp/v1/providers/resample_audio",
        data={
            "arguments": {
                "input_path": "sketch.wav",
                "output_path": "dsp/sketch-48k.wav",
                "target_sr": 48000,
                "profile": "catmull_rom_cubic/v1",
            }
        },
    )
    assert st == 200, res
    assert res["result"]["sample_rate_out"] == 48000
    assert (ws / "dsp" / "sketch-48k.wav").is_file()


def test_pad_kit_create_transform_and_playable_export(clasp_with_apps):
    server, ws = clasp_with_apps
    st, ident, _ = _call(server, "/clasp/v1/providers/identify_audio", data={"arguments": {"path": "sketch.wav"}})
    assert st == 200, ident
    meta = ident["result"]
    slice_len = meta["frames"] // 4
    zones = [
        {"id": f"zone-{i}", "source_id": "source", "start_frame": i * slice_len, "end_frame": (i + 1) * slice_len}
        for i in range(4)
    ]
    bindings = [
        {
            "zone_id": f"zone-{i}",
            "key": 36 + i,
            "channel": 10,
            "playback": "one_shot",
            "choke_group": 1 if i in (0, 1) else None,
            "retrigger": "restart",
            "velocity": "fixed",
        }
        for i in range(4)
    ]
    pattern = {
        "length_qn": 4,
        "tempo_bpm": 120,
        "triggers": [
            {"id": f"t-{i}", "zone_id": f"zone-{i}", "onset_qn": {"n": i, "d": 1}, "duration_qn": {"n": 1, "d": 8}, "velocity": 120 if i == 0 else 96}
            for i in range(4)
        ],
    }

    # Opt-in onset hypothesis detection (separate from authored zones)
    st, hyps, _ = _call(
        server,
        "/clasp/v1/providers/audio_hypotheses",
        data={
            "arguments": {
                "store_root": "pad-store",
                "request_id": "pk-hyp-1",
                "source": {
                    "path": "sketch.wav",
                    "expected_sha256": meta["sha256"],
                    "start_frame": 0,
                    "frames": meta["frames"],
                    "source_origin": "user_recording",
                },
                "settings": {"bpm_hint": 120, "beats_per_bar": 4},
                "attribution": {"actor": "Producer", "actor_kind": "human", "statement": "Onset probe", "uncertainty": ["unverified"]},
            }
        },
    )
    assert st == 200, hyps
    st, hq, _ = _call(
        server,
        "/clasp/v1/providers/audio_hypothesis_query",
        data={"arguments": {"store_root": "pad-store", "hypotheses": hyps["result"]["artifacts"]["hypotheses"], "view": "annotations", "limit": 16}},
    )
    assert st == 200, hq

    st, created, _ = _call(
        server,
        "/clasp/v1/providers/sample_material_create",
        data={
            "arguments": {
                "store_root": "pad-store",
                "request_id": "pk-create-1",
                "sources": [{"id": "source", "path": "sketch.wav", "sha256": meta["sha256"]}],
                "zones": zones,
                "bindings": bindings,
                "pattern": pattern,
                "attribution": {"actor": "Producer"},
            }
        },
    )
    assert st == 200, created
    mat_h = created["result"]["artifacts"]["material"]

    # Replace pattern revision (zones & choke bindings preserved)
    st, replaced, _ = _call(
        server,
        "/clasp/v1/providers/sample_material_replace_pattern",
        data={
            "arguments": {
                "material": mat_h,
                "store_root": "pad-store",
                "request_id": "pk-replace-1",
                "pattern": {
                    "length_qn": 4,
                    "tempo_bpm": 124,
                    "triggers": [
                        {"id": "t-0", "zone_id": "zone-0", "onset_qn": {"n": 0, "d": 1}, "duration_qn": {"n": 1, "d": 8}, "velocity": 120},
                        {"id": "t-1", "zone_id": "zone-1", "onset_qn": {"n": 7, "d": 24}, "duration_qn": {"n": 1, "d": 8}, "velocity": 60},
                    ],
                },
                "attribution": {"actor": "Producer"},
            }
        },
    )
    assert st == 200, replaced
    mat_h = replaced["result"]["artifacts"]["material"]

    st, queried, _ = _call(
        server,
        "/clasp/v1/providers/sample_material_query",
        data={"arguments": {"material": mat_h, "store_root": "pad-store"}},
    )
    assert st == 200, queried
    rev = queried["result"]["sample_material"]["revision_sha256"]

    # Transform creates immutable child revision
    st, shifted, _ = _call(
        server,
        "/clasp/v1/providers/sample_material_transform",
        data={
            "arguments": {
                "material": mat_h,
                "store_root": "pad-store",
                "request_id": "pk-shift-1",
                "expected_revision": rev,
                "operations": [{"kind": "duplicate", "trigger_ids": ["t-0"], "amount_qn": {"n": 1, "d": 2}}],
                "attribution": {"actor": "Producer"},
            }
        },
    )
    assert st == 200, shifted
    child_h = shifted["result"]["artifacts"]["material"]

    # Export self-contained Drum Rack package
    st, exp, _ = _call(
        server,
        "/clasp/v1/providers/playable_export",
        data={
            "arguments": {
                "material": child_h,
                "store_root": "pad-store",
                "request_id": "pk-export-1",
                "output_dir": "exports/kit-1",
                "receiver_profile": {"kind": "ableton_drum_rack_manual", "host_version": "12.4.7"},
            }
        },
    )
    assert st == 200, exp
    assert exp["result"]["coverage"]["native_playability"] == "unverified"
    assert (ws / "exports" / "kit-1" / "media" / "zone-1.wav").is_file()

    # Stream exported zone WAV via Clasp
    st, zbytes, zhdrs = _call(server, "/clasp/v1/workspace/media/exports/kit-1/media/zone-1.wav")
    assert st == 200 and len(zbytes) > 44 and zhdrs["Content-Type"] == "audio/wav"


def test_jazz_ear_assets_and_clasp_reference_bridge(clasp_with_apps):
    server, _ = clasp_with_apps
    for asset in ("app.js", "theory.mjs", "curriculum.mjs", "notation.mjs", "audio.mjs", "jazz-ear.css"):
        st_a, body_a, _ = _call(server, f"/apps/jazz-ear/{asset}")
        assert st_a == 200 and len(body_a) > 100, asset
        assert b" style=" not in body_a, f"Inline style found in jazz-ear/{asset}"

    store = "jazz-ear-store"
    attr = {"actor": "Musician", "actor_kind": "human", "statement": "C Minor iiø7-V7(b9)-im6", "uncertainty": []}
    st, prog, _ = _call(
        server,
        "/clasp/v1/providers/harmony_progression_create",
        data={
            "actor_kind": "human",
            "arguments": {
                "store_root": store,
                "request_id": "je-prog-1",
                "definition": {
                    "label": "C Minor iiø7-V7(b9)-im6",
                    "clock": {"space": "arrangement_qn", "length_qn": {"n": 8, "d": 1}, "pickup_qn": {"n": 0, "d": 1}},
                    "key_regions": [
                        {
                            "id": "kr-1",
                            "span_qn": [{"n": 0, "d": 1}, {"n": 8, "d": 1}],
                            "key": {"tonic": {"step": "C", "alter": 0}, "mode": "minor"},
                            "basis": "authored",
                            "attribution": attr,
                        }
                    ],
                    "spans": [
                        {
                            "span_id": "je-sp-1",
                            "start_qn": {"n": 0, "d": 1},
                            "end_qn": {"n": 2, "d": 1},
                            "chord": {"kind": "chord", "root": {"step": "D", "alter": 0}, "quality": "m7b5"},
                            "function_label": "iiø7",
                            "basis": "authored",
                            "attribution": attr,
                        },
                        {
                            "span_id": "je-sp-2",
                            "start_qn": {"n": 2, "d": 1},
                            "end_qn": {"n": 4, "d": 1},
                            "chord": {"kind": "chord", "root": {"step": "G", "alter": 0}, "quality": "7", "alterations": ["b9"]},
                            "function_label": "V7(♭9)",
                            "basis": "authored",
                            "attribution": attr,
                        },
                        {
                            "span_id": "je-sp-3",
                            "start_qn": {"n": 4, "d": 1},
                            "end_qn": {"n": 8, "d": 1},
                            "chord": {"kind": "chord", "root": {"step": "C", "alter": 0}, "quality": "m6"},
                            "function_label": "im6",
                            "basis": "authored",
                            "attribution": attr,
                        },
                    ],
                },
            },
        },
    )
    assert st == 200, prog
    prog_h = prog["result"]["artifacts"]["progression"]

    st, prop, _ = _call(
        server,
        "/clasp/v1/providers/harmony_voicing_propose",
        data={
            "arguments": {
                "store_root": store,
                "request_id": "je-voicing-1",
                "definition": {
                    "label": "C Minor Cadence reference",
                    "progression": prog_h,
                    "voicing_profiles": ["shell_3_7_plus_bass/v1", "rootless_type_a_b/v1"],
                    "alt_voicing_rule": "b9_b13",
                    "register_bounds": {"bass_midi": [36, 55], "comp_midi": [48, 76]},
                },
            }
        },
    )
    assert st == 200, prop
    assert len(prop["result"]["candidates"]) == 2

    # Verify canonical bebop passing-tone placement (cs-33) and stale-question Clasp guard in app.js
    import shutil

    app_js_src = (REPO_ROOT / "apps" / "jazz-ear" / "app.js").read_text(encoding="utf-8")
    assert "activeQuestionToken()" in app_js_src
    assert "claspRenderSeq" in app_js_src
    assert "state.claspState.questionToken !== expectedToken" in app_js_src

    node_bin = shutil.which("node") or "/opt/homebrew/bin/node"
    if Path(node_bin).is_file():
        curr_uri = (REPO_ROOT / "apps" / "jazz-ear" / "curriculum.mjs").as_uri()
        theory_uri = (REPO_ROOT / "apps" / "jazz-ear" / "theory.mjs").as_uri()
        script = f"""
        import {{ generateQuestionForSkill }} from {json.dumps(curr_uri)};
        import {{ formatPitch }} from {json.dumps(theory_uri)};

        // Reviewer repro: seed 8 in C Major starts on E4 (degree 3) -> must insert A–Ab–G (NOT E–Eb–D!)
        const q8 = generateQuestionForSkill("cs-33", 8, {{ keyId: "C" }});
        const names8 = q8.staffBars[0].melodyNotes.map(formatPitch);
        if (names8.join(",") !== "E4,D4,C4,B3,A3,A♭3,G3,F3") {{
          throw new Error("Unexpected seed-8 line: " + names8.join(","));
        }}

        // Across 64 seeds, 1-chromatic lines must always insert Ab (Major 6->b6->5) or B natural (Dominant 1->7->b7) in C,
        // and all 4 choice previews must produce distinct pitch sequences.
        for (let seed = 1; seed <= 64; seed++) {{
          const q = generateQuestionForSkill("cs-33", seed, {{ keyId: "C" }});
          const sigs = new Set(q.choices.map((c) => JSON.stringify(c.previewEvents.slice(1).map((e) => e.pitches[0].midi))));
          if (sigs.size !== 4) throw new Error("Choice collision at seed " + seed);
          const ans = q.choices.find((c) => c.id === q.correctChoiceId);
          if (ans.id === "1") {{
            const pcs = new Set(q.staffBars[0].melodyNotes.map((p) => p.pc));
            const isDom = q.promptTitle.includes("Mixolydian");
            if (isDom && (!pcs.has(11) || !pcs.has(10))) throw new Error("Missing 1-7-b7 passing tone at seed " + seed);
            if (!isDom && !pcs.has(8)) throw new Error("Missing 6-b6-5 passing tone at seed " + seed);
          }}
        }}
        """
        proc = subprocess.run([node_bin, "--input-type=module", "-e", script], capture_output=True, text=True, check=False)
        assert proc.returncode == 0, proc.stderr


def test_set_audit_workbench_security_schemas_and_clasp_audit(clasp_with_apps):
    import shutil

    server, ws = clasp_with_apps

    manifest = json.loads((REPO_ROOT / "apps" / "set-audit" / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["version"] == "0.3.0"

    for asset in ("index.html", "app.js", "audition.mjs", "audition-lab.mjs", "style.css"):
        st_a, body_a, _ = _call(server, f"/apps/set-audit/{asset}")
        assert st_a == 200 and len(body_a) > 100, asset
        assert b" style=" not in body_a, f"Inline style attribute found in set-audit/{asset}"
        assert b"http://" not in body_a, f"External URL in set-audit/{asset}"
        assert b"https://" not in body_a, f"External URL in set-audit/{asset}"

    html_src = (REPO_ROOT / "apps" / "set-audit" / "index.html").read_text(encoding="utf-8")
    app_src = (REPO_ROOT / "apps" / "set-audit" / "app.js").read_text(encoding="utf-8")
    for profile in ("auto", "four_on_floor", "dnb_twostep", "broken_beat", "halftime_beat3", "ambient_coda"):
        assert f'value="{profile}"' in html_src
        assert f'"{profile}"' in app_src

    # Strict DOM XSS & CSP guard: zero innerHTML/outerHTML/insertAdjacentHTML or element.style mutations
    for forbidden in ("innerHTML", "outerHTML", "insertAdjacentHTML", ".style."):
        for asset in ("app.js", "audition.mjs", "audition-lab.mjs"):
            src = (REPO_ROOT / "apps" / "set-audit" / asset).read_text(encoding="utf-8")
            assert forbidden not in src, f"Forbidden DOM pattern {forbidden!r} in set-audit/{asset}"

    # Headless Node ESM verification of DOM XSS safety, schema normalization, seam timestamps & stale-Clasp guard
    node_bin = shutil.which("node") or "/opt/homebrew/bin/node"
    if Path(node_bin).is_file():
        stub_client = "data:text/javascript," + (
            "export%20class%20ClaspClient%20%7B%20static%20fromDocument()%20%7B%20return%20new%20ClaspClient()%3B%20%7D%20%7D"
        )
        patched_js = app_src.replace('"/clasp/v1/client.mjs"', json.dumps(stub_client))
        for sibling in ("audition.mjs", "audition-lab.mjs"):
            patched_js = patched_js.replace(
                f'"./{sibling}"', json.dumps((REPO_ROOT / "apps" / "set-audit" / sibling).as_uri())
            )
        mod_url = "data:text/javascript;base64," + __import__("base64").b64encode(patched_js.encode("utf-8")).decode("ascii")
        script = f"""
        const mod = await import({json.dumps(mod_url)});
        const {{ RHYTHM_PROFILES, makeBeatToSec, normalizeReport, classifyTrackSeverity, initSetAuditApp }} = mod;

        // 1. Rhythm profiles include auto & halftime_beat3
        const profVals = RHYTHM_PROFILES.map((p) => p.value);
        for (const expected of ["auto", "four_on_floor", "dnb_twostep", "broken_beat", "halftime_beat3", "ambient_coda"]) {{
          if (!profVals.includes(expected)) throw new Error("Missing profile: " + expected);
        }}

        // 2. Both 0-based outgoing_index and 1-based outgoing_slot_index + swap_sec and beat-to-sec timestamps
        const norm0 = normalizeReport({{
          tempo_bpm: 120,
          tracks: [
            {{ index: 0, label: "Deck A", arr_start_beat: 0, arr_end_beat: 64, rhythm_profile: "auto", grid: {{ twostep_bar1_locked: true }}, flags: ["PUNCH_BIN=4"] }},
            {{ index: 1, label: "Deck B", arr_start_beat: 48, arr_end_beat: 112, rhythm_profile: "halftime_beat3", grid: {{ halftime_beat3_backbeat: true }}, flags: ["CLAP_FLIP(aligned=0.45,grid=0.45)"] }},
          ],
          transitions: [
            {{ transition_id: "T01", outgoing_index: 0, incoming_index: 1, transition_mode: "sculpt", swap_sec: 28.0 }},
          ],
        }});
        if (norm0.transitions[0].outgoing_slot_index !== 1 || norm0.transitions[0].incoming_slot_index !== 2) {{
          throw new Error("0-based outgoing_index failed to normalize to 1..2");
        }}
        // Beat 48 at 120 BPM => overlap_start_sec = 24.0s, explicit swap_sec = 28.0s
        if (Math.abs(norm0.transitions[0].overlap_start_sec - 24.0) > 1e-6 || Math.abs(norm0.transitions[0].swap_sec - 28.0) > 1e-6) {{
          throw new Error("Unexpected seam/swap timestamps: " + JSON.stringify(norm0.transitions[0]));
        }}
        // Syncopated auto 2-step PUNCH_BIN and halftime_beat3 CLAP_FLIP must grade as advisory (sa-warn), not hard (sa-hard)
        if (classifyTrackSeverity(norm0.tracks[0]) !== "sa-warn") throw new Error("Expected sa-warn for auto 2-step PUNCH_BIN");
        if (classifyTrackSeverity(norm0.tracks[1]) !== "sa-warn") throw new Error("Expected sa-warn for halftime_beat3 CLAP_FLIP");

        // 3. Missing audition_plan.json: standalone build_manifest.json synthesizes playable transition seams via tempo_curve
        const manifestOnly = normalizeReport({{
          schema: "pocket.set-build/v1",
          tempo_curve: [[0, 120], [64, 128]],
          slots: [
            {{ index: 1, label: "Opener", arr_start_beat: 0, arr_end_beat: 64 }},
            {{ index: 2, label: "Peak", arr_start_beat: 48, arr_end_beat: 128, transition_mode: "blend" }},
          ],
        }});
        if (!manifestOnly.synthesized_transitions || manifestOnly.transitions.length !== 1) {{
          throw new Error("Expected synthesized transition when audition_plan.json is missing");
        }}
        const b2s = makeBeatToSec({{ tempo_curve: [[0, 120], [64, 128]] }});
        if (Math.abs(manifestOnly.transitions[0].seam_sec - b2s(48)) > 1e-6) {{
          throw new Error("Expected piecewise glide beat-to-sec seam timestamp");
        }}

        // 4. Full mock DOM + XSS trap (throws if innerHTML is ever touched) + stale async Clasp response guard
        class FakeNode {{
          constructor(tag) {{
            this.tagName = tag.toUpperCase();
            this.className = "";
            this.hidden = false;
            this.disabled = false;
            this.value = "";
            this.type = "";
            this.step = "";
            this.src = "";
            this.readyState = 1;
            this.currentTime = 0;
            this.files = [];
            this._text = "";
            this.children = [];
            this.attrs = new Map();
            this.listeners = new Map();
          }}
          set innerHTML(_v) {{ throw new Error("XSS VIOLATION: innerHTML setter invoked"); }}
          get textContent() {{
            if (this.children.length === 0) return this._text;
            return this._text + this.children.map((c) => c.textContent).join("");
          }}
          set textContent(v) {{
            this._text = String(v ?? "");
            this.children = [];
          }}
          setAttribute(k, v) {{ this.attrs.set(k, String(v)); }}
          append(...nodes) {{
            for (const n of nodes) {{
              if (typeof n === "string") {{
                const t = new FakeNode("#text");
                t._text = n;
                this.children.push(t);
              }} else if (n) {{
                this.children.push(n);
              }}
            }}
          }}
          replaceChildren(...nodes) {{
            this.children = [];
            this._text = "";
            this.append(...nodes);
          }}
          addEventListener(ev, fn) {{
            const arr = this.listeners.get(ev) || [];
            arr.push(fn);
            this.listeners.set(ev, arr);
          }}
          removeEventListener(ev, fn) {{
            const arr = this.listeners.get(ev) || [];
            this.listeners.set(ev, arr.filter((f) => f !== fn));
          }}
          async dispatch(ev) {{
            for (const fn of [...(this.listeners.get(ev) || [])]) {{
              await fn();
            }}
          }}
          play() {{ return Promise.resolve(); }}
        }}

        const byId = new Map();
        for (const id of [
          "error", "build-dir", "audition-dir", "rhythm-profile", "run-audit-btn",
          "json-file", "wav-select", "report-meta", "summary-section", "player-section",
          "tracks-section", "transitions-section", "aux-section", "trims-section",
          "player", "now-playing", "tracks-tbody", "transitions-tbody", "aux-tbody",
          "trims-output", "copy-trims-btn", "kpi-opener", "kpi-hard", "kpi-adv", "kpi-rms"
        ]) {{
          byId.set(id, new FakeNode("div"));
        }}
        const fakeDoc = {{
          createElement: (tag) => new FakeNode(tag),
          getElementById: (id) => byId.get(id) || null,
        }};

        let resolveInFlight;
        let claspCallCount = 0;
        const fakeClasp = {{
          listFiles: async () => ({{ entries: [{{ path: "renders/full_set_render.wav" }}] }}),
          providerSchema: async () => ({{ input_schema: {{ required: ["build_dir"] }} }}),
          mediaUrl: (p) => "/clasp/v1/workspace/media/" + encodeURIComponent(p),
          call: (_name, _args) => {{
            claspCallCount += 1;
            return new Promise((res) => {{ resolveInFlight = res; }});
          }},
        }};

        initSetAuditApp(fakeDoc, fakeClasp);
        await new Promise((r) => setTimeout(r, 10));

        byId.get("build-dir").value = "set_build";
        byId.get("rhythm-profile").value = "auto";

        // Start Clasp request #1 and simulate double-click while in flight
        const click1 = byId.get("run-audit-btn").dispatch("click");
        const click2 = byId.get("run-audit-btn").dispatch("click");
        await new Promise((r) => setTimeout(r, 10));
        if (claspCallCount !== 1) throw new Error("Double-click guard failed: count=" + claspCallCount);

        // Load untrusted XSS JSON file while Clasp request #1 is still in flight
        const xssPayload = "<img src=x onerror=alert(1)>";
        byId.get("json-file").files = [{{
          text: async () => JSON.stringify({{
            schema: "pocket.set-render-audit/v1",
            rhythm_profile: "auto",
            wav_path: "/tmp/renders/full_set_render.wav",
            opener_ok: true,
            tracks: [{{ index: 1, label: xssPayload, flags: [xssPayload] }}],
            transitions: [{{ id: xssPayload, outgoing_index: 0, incoming_index: 1, swap_sec: 12.5, flags: [xssPayload] }}],
            proposed_trims: [{{ slot_index: 1, label: xssPayload, phase_trim_ms: 6.5, beat_shift: 0, reasons: [xssPayload] }}],
          }}),
        }}];
        await byId.get("json-file").dispatch("change");

        // Resolve stale Clasp request #1 late — must NOT overwrite loaded JSON report!
        resolveInFlight({{
          schema: "pocket.set-render-audit/v1",
          rhythm_profile: "four_on_floor",
          opener_ok: false,
          tracks: [{{ index: 1, label: "STALE_CLASP_RESPONSE", flags: [] }}],
          transitions: [],
        }});
        await click1;
        await click2;

        const renderedTrackRow = byId.get("tracks-tbody").children[0].textContent;
        if (renderedTrackRow.includes("STALE_CLASP_RESPONSE") || !renderedTrackRow.includes(xssPayload)) {{
          throw new Error("Stale Clasp response overwrote newer JSON load: " + renderedTrackRow);
        }}

        // Verify Play Seam auto-matches full_set_render.wav in workspace and seeks to swap_sec - 2.0s
        const seamBtn = byId.get("transitions-tbody").children[0].children[7].children[0].children[0];
        await seamBtn.dispatch("click");
        if (Math.abs(byId.get("player").currentTime - 10.5) > 1e-6) {{
          throw new Error("Expected seek to 10.5s, got " + byId.get("player").currentTime);
        }}
        """
        proc = subprocess.run([node_bin, "--input-type=module", "-e", script], capture_output=True, text=True, check=False)
        assert proc.returncode == 0, proc.stderr

    # Live Clasp end-to-end provider call when set_render_audit is available in installed Pocket
    st_p, provs, _ = _call(server, "/clasp/v1/providers?domain=set")
    assert st_p == 200
    prov_names = {p["name"] for p in provs.get("providers", [])}
    if "set_render_audit" in prov_names:
        build_dir = ws / "set_build"
        aud_dir = ws / "set_audition"
        (build_dir / "Samples" / "Imported").mkdir(parents=True)
        aud_dir.mkdir(parents=True)
        clip_a = _write_groove_wav(build_dir / "Samples" / "Imported" / "slot1.wav", sample_rate=44100, duration_s=12.0)
        clip_b = _write_groove_wav(build_dir / "Samples" / "Imported" / "slot2.wav", sample_rate=44100, duration_s=12.0)
        master_wav = _write_groove_wav(aud_dir / "full_set_render.wav", sample_rate=44100, duration_s=20.0)
        (build_dir / "build_manifest.json").write_text(
            json.dumps(
                {
                    "schema": "pocket.set-build/v1",
                    "tempo_bpm": 120.0,
                    "tempo_curve": [[0.0, 120.0], [40.0, 120.0]],
                    "slots": [
                        {
                            "index": 1,
                            "label": "Opener 4x4",
                            "collected_file": f"Samples/Imported/{clip_a.name}",
                            "native_bpm": 120.0,
                            "source_start_sec": 0.0,
                            "loop_start_beat": 0.0,
                            "arr_start_beat": 0.0,
                            "arr_end_beat": 24.0,
                            "overlap_from_prev": 0.0,
                        },
                        {
                            "index": 2,
                            "label": "Halftime Groove",
                            "collected_file": f"Samples/Imported/{clip_b.name}",
                            "native_bpm": 120.0,
                            "source_start_sec": 0.0,
                            "loop_start_beat": 0.0,
                            "arr_start_beat": 16.0,
                            "arr_end_beat": 40.0,
                            "overlap_from_prev": 8.0,
                        },
                    ],
                }
            ),
            encoding="utf-8",
        )
        (aud_dir / "audition_plan.json").write_text(
            json.dumps(
                {
                    "full_set_render_path": str(master_wav),
                    "transitions": [
                        {
                            "transition_id": "T01",
                            "outgoing_slot_index": 1,
                            "incoming_slot_index": 2,
                            "transition_mode": "sculpt",
                            "overlap_beats": [16.0, 24.0],
                            "swap_beat": 20.0,
                        }
                    ],
                }
            ),
            encoding="utf-8",
        )
        for prof in ("auto", "halftime_beat3"):
            st_audit, audit_res, _ = _call(
                server,
                "/clasp/v1/providers/set_render_audit",
                data={
                    "arguments": {
                        "build_dir": "set_build",
                        "audition_dir": "set_audition",
                        "rhythm_profile": prof,
                    }
                },
            )
            assert st_audit == 200, audit_res
            assert audit_res["result"]["schema"] == "pocket.set-render-audit/v1"
            assert audit_res["result"]["rhythm_profile"] == prof
        st_m, chunk_m, hdrs_m = _call(
            server,
            "/clasp/v1/workspace/media/set_audition/full_set_render.wav",
            headers={"Range": "bytes=0-43"},
        )
        assert st_m == 206 and len(chunk_m) == 44 and hdrs_m["Content-Type"] == "audio/wav"



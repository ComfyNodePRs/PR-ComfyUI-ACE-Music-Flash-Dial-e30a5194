"""CPU stereo finishing and content-addressed A/B sources for ACE Music Finish."""
from concurrent.futures import ThreadPoolExecutor
import copy
import hashlib
import json
import math
import os
import re
import tempfile
from pathlib import Path

import folder_paths
import numpy as np
import torch
from comfy_api.latest import io

# Low, low-mid, presence, high bell gains (dB at 100%), target LUFS, dynamics.
PROFILES = {
    "Natural": (0, 0, 0, 0, -16, 0),
    "J-Pop": (.4, -.8, 1.3, .5, -14, .45),
    "Kawaii": (.9, -.7, .6, 1.1, -14, .35),
    "City Pop": (.7, .4, -.4, .6, -15, .25),
    "Vintage": (.2, .8, .3, -.8, -16, .15),
    "Rock": (.6, -.5, 1.1, .2, -14, .45),
    "Alternative": (.3, .3, -.35, -.2, -15, .05),
    "Heavy": (.7, -1.2, 1, .35, -14, .3),
    "Pop": (.5, -.5, .8, .65, -14, .4),
    "EDM": (1.25, -.85, .25, .7, -14, .25),
    "Hip-Hop": (1.1, -.65, 1, .15, -14, .35),
    "Soul & Groove": (.95, .25, .4, .35, -15, .25),
    "Jazz & Chill": (.5, .4, -.3, -.6, -16, .08),
    "Acoustic": (-.2, -.35, .65, .65, -16, .1),
    "Ambient": (0, -.25, 0, .35, -18, 0),
    "Podcast": (-1.6, -.9, 1.6, -.2, -16, .8),
}

FAMILIES = {
    "blues": "Jazz & Chill", "asia": "Pop", "world": "Acoustic", "africa": "Acoustic", "guitar": "Rock",
    "film": "Ambient", "game": "Ambient",
    "children": "Acoustic", "acoustic": "Acoustic", "ambient": "Ambient", "dance": "EDM", "electronic": "EDM",
    "heavy": "Heavy", "hiphop": "Hip-Hop", "japan": "J-Pop", "jazz": "Jazz & Chill",
    "jrock": "Rock", "latin": "Soul & Groove", "net": "J-Pop", "podcast": "Podcast",
    "pop": "Pop", "reggae": "Soul & Groove", "rock": "Rock", "score": "Ambient", "soul": "Soul & Groove",
}
EXCEPTIONS = {
    "Kawaii": "kawaii_future_bass chiptune glitch_pop hyperpop denpa_dance character_talk_pop",
    "City Pop": "city_pop city_pop_harmony city_pop_twilight city_ballad city_funk new_music shibuya_kei west_coast_aor future_funk",
    "Vintage": "showa_jazz_kayo showa_tv_score vintage_soul showa_idol_pop kayokyoku mood_kayo enka seventies_idol eighties_idol group_sounds",
    "Alternative": "alternative_trip_hop_rock post_grunge dark_rock desert_rock japanese_shoegaze alternative_rock melodic_noise_rock grunge quiet_loud_indie art_noise fuzz_power_pop shoegaze college_rock slacker_rock noise_pop post_rock slowcore",
    "Jazz & Chill": "trip_hop guitar_fusion japanese_jazz_fusion japanese_bossa_nova jazz_hip_hop lo_fi_beats downtempo bossa_nova vaporwave",
    "Acoustic": "gagaku honkyoku sanshin gamelan kulintang guqin gayageum morin_khuur indian_classical fingerstyle_guitar flamenco_guitar classical_guitar folk_new_music japanese_folk_rock acoustic_rock koto_chamber_pop minyo",
    "Rock": "shamisen_rock dark_vocal_rock live_band_anthem vocal_synth_rock soft_rock pop_rock",
    "Heavy": "japanese_loud_rock jrpg_boss_battle japanese_mixture visual_kei",
    "Hip-Hop": "rap_to_pop reggaeton",
    "Soul & Groove": "showa_detective_drama jazz_funk_rock acid_jazz",
    "Natural": "show_opener conversation_bed segment_sting closing_credits",
    "Ambient": "documentary ambient_guitar",
    "Pop": "synthwave indietronica",
}
OVERRIDE = {name: profile for profile, names in EXCEPTIONS.items() for name in names.split()}


def profile_for(style):
    family, _, name = style.partition(".")
    if family not in FAMILIES:
        return "Natural"
    return OVERRIDE.get(name, FAMILIES[family])


def settings(config):
    data = json.loads(config)
    enabled = data.get("enabled", True)
    if type(enabled) is not bool:
        raise ValueError("ACE Music Finish: enabled must be true or false.")
    profile = data.get("profile", "Auto")
    mode = data.get("mode", "Standard")
    amount = data.get("strength", 55)
    if profile not in ("Auto", *PROFILES) or mode not in ("Light", "Standard"):
        raise ValueError("ACE Music Finish: unsupported preset or mode.")
    if type(amount) is not int or not 0 <= amount <= 100:
        raise ValueError("ACE Music Finish: strength must be an integer from 0 to 100.")
    return profile, mode, amount, enabled, data.get("replay")


def measure(x, rate, meter, signal):
    # Independent reads of the same waveform. Keep a single oversampled window in memory.
    def true_peak():
        peak = max(float(x.max()), -float(x.min()))
        for start in range(0, len(x), rate * 4):
            end = min(start + rate * 4, len(x))
            left = max(0, start - 32)
            hi = signal.resample_poly(x[left:end+32], 4, 1, axis=0)
            window = hi[(start-left)*4:(end-left)*4]
            peak = max(peak, float(window.max()), -float(window.min()))
            del hi, window
        return peak

    if len(x) >= rate * 4:
        with ThreadPoolExecutor(max_workers=1) as worker:
            task = worker.submit(true_peak)
            loud = meter.integrated_loudness(x)
            peak = task.result()
    else:
        peak = true_peak()
        loud = meter.integrated_loudness(x) if len(x) >= rate * .4 else None
    return {"lufs": float(loud) if loud is not None and math.isfinite(loud) else None,
            "peak": 20 * math.log10(peak) if peak else None}


def rhythm_features(x, rate):
    """Share a single spectral analysis between tempo and meter."""
    if len(x) < rate * 4:
        return [], None, None
    from scipy import signal

    # Process in chunks so the STFT does not grow with song length.
    sr, hop, frame = 16000, 64, 1024
    divisor = math.gcd(sr, rate)
    chunks = []
    for start in range(0, len(x), rate * 8):
        part = x[start:start + rate * 8]
        mono = part.mean(axis=1)
        if part.shape[1] == 2 and np.max(np.abs(mono)) < .01 * np.max(np.abs(part)):
            mono = part[:, 0]
        chunks.append(signal.resample_poly(mono, sr // divisor, rate // divisor))
    wave = np.concatenate(chunks)
    peak = np.max(np.abs(wave))
    if not np.isfinite(peak) or peak < 1e-6:
        return [], None, None
    wave /= peak
    attacks, bands = [], []
    edges = (2, 9, 23, 70, 205, 510)
    block = 8 * sr
    for start in range(0, len(wave) - frame, block):
        # One shared frame per boundary retains the onset across blocks.
        piece = wave[start:start + block + frame]
        _, _, spectrum = signal.stft(piece, sr, nperseg=frame, noverlap=frame-hop,
                                     boundary=None, padded=False)
        energy = np.log1p(1500 * np.abs(spectrum))
        flux = np.maximum(np.diff(energy, axis=1), 0)
        attacks.append(flux.mean(axis=0))
        bands.append(np.stack([data[lo:hi].mean(axis=0)
                               for data in (flux, energy[:, 1:])
                               for lo, hi in zip(edges, edges[1:])]))
    onset = np.concatenate(attacks)
    return pulse_candidates(onset), onset, bands


def pulse_candidates(onset):
    from scipy import signal
    if np.std(onset) < 1e-5:
        return []
    onset = onset - onset.mean()
    corr = signal.correlate(onset, onset, mode="full", method="fft")[len(onset)-1:]
    corr /= corr[0]
    scale = 15000
    peaks = signal.find_peaks(corr, height=.15)[0]
    peaks = peaks[(peaks >= round(scale / 190)) & (peaks <= round(scale / 55))]
    if not len(peaks):
        return []
    # Keep the dominant pulse plus alternatives for the BPM-assisted check.
    candidates = []
    for lag in peaks[np.argsort(corr[peaks])[::-1]]:
        if any(abs(lag - prev) < 5 for prev, _, _ in candidates):
            continue
        left, mid, right = map(float, corr[lag-1:lag+2])
        offset = .5 * (left - right) / (left - 2 * mid + right) if mid > left or mid > right else 0
        candidates.append((lag, float(scale / (lag + offset)), mid))
        if len(candidates) == 3:
            break
    return [(bpm, strength) for _, bpm, strength in candidates]


def meter_features(bands):
    from scipy.ndimage import gaussian_filter1d
    features = gaussian_filter1d(np.concatenate(bands, axis=1), 4, axis=1)
    features -= gaussian_filter1d(features, 90, axis=1)
    return features


def estimate_bpm(x, rate):
    peaks, _, _ = rhythm_features(x, rate)
    return peaks[0][0] if peaks else None


def meter_vote(features, bpm):
    # 250 frames/s. Compare one- and two-bar recurrences at the chosen pulse.
    interval = 15000 / bpm
    if features.shape[1] < 12 * interval:
        return 0
    x = features / (features.std(axis=1, keepdims=True) + 1e-6)

    def similarity(beats):
        lag = round(interval * beats)
        a, b = x[:, :-lag], x[:, lag:]
        return float((a*b).sum() / np.sqrt((a*a).sum() * (b*b).sum() + 1e-8))

    six = similarity(6)
    triple = (2 * similarity(3) + six) / 3
    quadruple = (2 * similarity(4) + similarity(8)) / 3
    duple = (2 * similarity(2) + six) / 3
    if max(triple, quadruple) < .15 or abs(triple - quadruple) < .05:
        return 0
    if triple > quadruple:
        return 3
    # Two-beat repetition alone cannot distinguish 2/4 and 4/4.
    return 4 if quadruple - duple >= .05 else 2


def meter_windows(features, bpm):
    n = features.shape[1]
    windows = ((0, n), (0, round(n/2)), (round(n/2), n),
               (0, round(2*n/3)), (round(n/3), n))
    votes = [meter_vote(features[:, start:end], bpm) for start, end in windows]
    main = votes[0]
    if votes.count(main) < 3 or (3 in votes and (2 in votes or 4 in votes)):
        main = 0
    return main, votes


def accent_vote(features, bpm):
    """Pool spectral accents by beat and compare bar patterns across beats."""
    if features is None:
        return 0
    period = 15000 / bpm
    count = int(features.shape[1] / period)
    if count < 16:
        return 0
    # Keep four subdivisions per beat. Center each separately so a steady pulse
    # alone is not mistaken for a repeated bar.
    edges = np.rint(np.arange(4*count+1) * (period/4)).astype(int)
    parts = np.add.reduceat(features[:, :edges[-1]], edges[:-1], axis=1)
    x = (parts / np.diff(edges)).reshape(len(features), count, 4).transpose(1,0,2).reshape(count,-1)
    x = (x - x.mean(0)) / (x.std(0) + 1e-5)
    x = np.clip(x, -3, 3)
    def scores(v):
        def lag(n):
            a, b = v[n:], v[:-n]
            return float((a*b).sum() / np.sqrt((a*a).sum() * (b*b).sum() + 1e-8))
        return [lag(n) for n in (2,3,4)]
    s = scores(x)
    best = int(np.argmax(s))
    if best == 0 or s[best] < .14 or s[best] - sorted(s)[-2] < .06:
        return 0
    for part in np.array_split(x, 2):
        local = scores(part)
        if local[best] <= 0 or local[best] < max(local) - .02:
            return 0
    return best + 2



def meter_report(peaks, features, tempo, target):
    # The requested meter is used for comparison only, never for voting.
    if target not in ("3/4", "4/4"):
        target = None
    result = dict(estimate=None, target=target, confidence="hold", mismatch=False,
                  reason="insufficient", blind=[], assisted=[])
    if not peaks:
        return result
    raw, strength = peaks[0]
    guided = raw
    if tempo["target"]:
        guided = next((b for b, h in peaks if abs(b / tempo["target"] - 1) <= .08
                       and h >= strength * .5), raw * tempo["factor"])
    a, votes = meter_windows(features, raw)
    b, other = meter_windows(features, guided) if guided != raw else (a, votes)
    accent = accent_vote(features, guided)
    # Jitter can move a short-lag BPM peak enough to miss the entire bar.
    # Only rescue a hold when both tests agree near the measured tempo.
    refined = guided
    if features is not None and not a and not b and not (3 in other and (2 in other or 4 in other)):
        candidates = {}
        for factor in (.985, 1.015, .97, 1.03):
            rate = guided * factor
            alt = accent_vote(features, rate)
            if alt and alt == meter_vote(features, rate):
                candidates.setdefault(alt, []).append(rate)
        if len(candidates) == 1:
            n, rates = next(iter(candidates.items()))
            if (not accent or accent == n) and not (
                    set(votes+other) - ({0,2,4} if n == 4 else {0,3})):
                for rate in rates:
                    if meter_windows(features, rate)[0] == n:
                        refined, accent = rate, n
                        break
    result.update(blind=votes, assisted=other, accent=accent, accentBpm=round(refined, 1))
    # Require corroboration for a high-confidence mismatch (and its retry).
    # Never turn duple repetition into 4/4 just because the user selected it.
    if a and b and a != b:
        result["reason"] = "conflict"
        # A two-beat and a three-beat interpretation can span the same bar.
        # Preserve the hold and raw BPM, surface both only on stable evidence.
        if ({a,b} == {2,3} and votes.count(a) >= 4 and other.count(b) >= 4
                and abs((raw / a) / (guided / b) - 1) <= .03):
            result["alternatives"] = [
                dict(beats=n,bpm=round(rate,1)) for n,rate in ((a,raw),(b,guided))
            ]
    elif b in (3, 4) and accent and accent != b:
        result["reason"] = "disagreement"
    elif b == 2 and accent == 4 and 3 not in other and 3 not in votes:
        result.update(estimate="4/4", confidence="medium", reason="accent",
                      mismatch=target is not None and target != "4/4")
    elif b == 2:
        result["reason"] = "duple"
    elif not b and accent and (refined != guided or other.count(accent) >= 2) and not (
            set(votes+other) - ({0,2,4} if accent == 4 else {0,3})):
        estimate = f"{accent}/4"
        result.update(estimate=estimate, confidence="medium", reason="accent",
                      mismatch=target is not None and target != estimate)
    elif b in (3, 4):
        estimate = f"{b}/4"
        high = accent == b and votes.count(b) == other.count(b) == 5
        result.update(estimate=estimate, confidence="high" if high else "medium",
                      reason="stable" if high else "partial",
                      mismatch=target is not None and target != estimate)
    elif any(votes) or any(other):
        result["reason"] = "unstable"
    return result


def tempo_report(raw, target):
    if type(target) not in (int, float) or not 0 < target <= 2**53 - 1:
        target = None
    if raw is None:
        return dict(raw=None, bpm=None, factor=1, target=target, delta=None)
    # Only resolve octave ambiguity close to a declared target. Do not
    # replace unrelated estimates with a convenient secondary peak.
    factor = 1
    if target:
        for candidate in (.5, 2):
            if abs(raw * candidate - target) <= .05 * target:
                factor = candidate
                break
    bpm = round(raw * factor, 1)
    return dict(raw=round(raw, 1), bpm=bpm, factor=factor, target=target,
                delta=round(bpm - target, 1) if target else None)


def rhythm_check(tempo, meter, pulses, onset):
    """Advisory only. Never schedule a prompt from an output node."""
    target = tempo["target"]
    pct = None
    level = "unknown"
    halves = []
    if target and tempo["delta"] is not None:
        pct = 100 * tempo["delta"] / target
        error = abs(pct)
        level = "ok" if error <= 3 else "minor" if error <= 6 else "review"
        if error > 10:
            # A strong alternative pulse or an unstable detection warrants listening.
            def plausible(group):
                return any(strength >= group[0][1] * .5 and
                           any(abs(bpm * factor / target - 1) <= .05 for factor in (.5, 1, 2))
                           for bpm, strength in group)
            parts = [pulse_candidates(part) for part in np.array_split(onset, 2)] if len(onset) >= 2000 else []
            halves = [round(part[0][0], 1) if part else None for part in parts]
            if plausible(pulses) or any(plausible(part) for part in parts):
                level = "alternative"
            elif len(parts) == 2 and all(part and abs(part[0][0] / pulses[0][0] - 1) <= .05 for part in parts):
                level = "retry"
            else:
                level = "unstable"
    meter_retry = meter["mismatch"] and meter["confidence"] == "high"
    return dict(percent=round(pct, 2) if pct is not None else None, level=level,
                candidates=[round(v, 1) for v, _ in pulses], halves=halves,
                suggested=level == "retry" or meter_retry, meterRetry=meter_retry)


def equalize(x, rate, gains, strength, adaptive, signal):
    # Broad constant-Q peaking filters. Back off boosts in already prominent bands.
    centers = (93, 340, 2750, 9850)
    if adaptive:
        stride = max(1, len(x) // (rate * 16))
        windows = x[:len(x)//rate*rate].reshape(-1, rate, x.shape[1])
        sample = windows[::stride].reshape(-1, x.shape[1]) if windows.size else x
        f, power = signal.welch(sample, rate, axis=0, nperseg=min(4096, len(sample)))
        power = power.mean(axis=1)
        total = max(float(power.sum()), 1e-20)
    filters = []
    for center, gain, limit in zip(centers, gains, (.34, .40, .22, .10)):
        if not gain or center >= .46 * rate:
            continue
        if adaptive and gain > 0:
            share = power[(f >= center / 2) & (f < center * 2)].sum() / total
            gain *= min(1, limit / max(share, 1e-12))
        a = 10 ** (gain * strength / 40)
        w = 2 * math.pi * center / rate
        alpha, b = math.sin(w) / 1.5, -2 * math.cos(w)
        filters.append(np.array([1+alpha*a, b, 1-alpha*a, 1+alpha/a, b, 1-alpha/a]) / (1+alpha/a))
    if not filters:
        return x
    return signal.sosfilt(np.asarray(filters, dtype=np.float32), x, axis=0)


def soften(x, rate, amount):
    # Shared RMS envelope preserves the stereo image. Never push up quiet passages.
    step = max(1, rate // 50)
    n = len(x) // step
    if n < 4 or not amount:
        return x
    blocks = x[:n*step].reshape(n, -1)
    levels = 10 * np.log10(np.maximum(np.einsum("ij,ij->i", blocks, blocks)/blocks.shape[1], 1e-12))
    reduction = np.clip((levels + 14) * .38, 0, 3) * amount
    smooth = np.convolve(np.pad(reduction, (3, 3), mode="edge"), np.ones(7)/7, "valid")
    y = x.copy()
    times = np.arange(n) * step + step / 2
    for start in range(0, len(x), rate * 10):
        part = y[start:start+rate*10]
        curve = np.interp(np.arange(start, start+len(part)), times, smooth)
        part *= (10 ** (-curve / 20))[:, None]
    return y


def process(samples, rate, profile, mode, amount, *, measured=None):
    try:
        import pyloudnorm
        from scipy import signal
    except ImportError as exc:
        raise RuntimeError("ACE Music Finish requires scipy and pyloudnorm in ComfyUI's Python.") from exc
    x = np.ascontiguousarray(samples, dtype=np.float32)
    if x.ndim != 2 or x.shape[1] not in (1, 2) or not len(x) or rate < 8000 or not np.isfinite(x).all():
        raise ValueError("ACE Music Finish: expected finite, nonempty mono/stereo audio at 8 kHz or above.")
    meter = pyloudnorm.Meter(rate)
    before = measured if measured is not None else measure(x, rate, meter, signal)
    if not amount or before["peak"] is None:
        return x, before, before.copy()
    *gains, target, dynamics = PROFILES[profile]
    strength = amount / 100
    adaptive = mode == "Standard"
    y = equalize(x, rate, gains, strength, adaptive, signal)
    if adaptive:
        y = soften(y, rate, dynamics * strength)
    after = measure(y, rate, meter, signal)
    trim = 0
    if after["lufs"] is not None:
        trim = min(3, max(-4, target - after["lufs"])) * strength
    # Peak safety takes priority over hitting a loudness target.
    if after["peak"] is not None:
        trim = min(trim, -1.2 - after["peak"])
    y = np.ascontiguousarray(y * (10 ** (trim / 20)), dtype=np.float32)
    if not np.isfinite(y).all():
        raise ValueError("Non-finite result in ACE Music Finish.")
    for key in after:
        if after[key] is not None:
            after[key] += trim
    return y, before, after


def temp_root():
    return Path(folder_paths.get_temp_directory()) / "ace-finish"


def file_id(x, rate):
    digest = hashlib.sha256(f"{rate}/{x.shape}".encode())
    digest.update(memoryview(x.reshape(-1)).cast("B"))
    return digest.hexdigest() + ".wav"


def keep(x, rate):
    return _store(x, rate, file_id(x, rate))


def _store(x, rate, name):
    from scipy.io import wavfile
    root = temp_root()
    root.mkdir(parents=True, exist_ok=True)
    path = root / name
    if not path.is_file():
        with tempfile.NamedTemporaryFile(dir=root, delete=False) as f:
            tmp = Path(f.name)
        try:
            wavfile.write(tmp, rate, x)
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)
    return {"filename": name, "type": "temp", "subfolder": "ace-finish"}


def recall(name):
    from scipy.io import wavfile
    if not isinstance(name, str) or not re.fullmatch(r"[0-9a-f]{64}\.wav", name):
        raise ValueError("ACE Music Finish: invalid take.")
    path = temp_root() / name
    if not path.is_file() or path.is_symlink() or path.resolve().parent != temp_root().resolve():
        raise ValueError("ACE Music Finish: original expired. Run normally or load the original file.")
    rate, x = wavfile.read(path)
    x = x.reshape(len(x), -1)
    if file_id(x, rate) != name:
        raise ValueError("ACE Music Finish: original has changed. Run the workflow again.")
    return rate, x


# One immutable-by-convention snapshot, keyed by the verified WAV digest and targets.
# Store only small CPU reports, never waveforms, spectral arrays or GPU tensors.
_last_analysis = None


class MusicFinish(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="Ukr8AceMusicFinish", display_name="ACE Music Finish", category="audio/ACE Music",
            search_aliases=["mastering", "仕上げ", "音質補正"], is_output_node=True,
            inputs=[io.Audio.Input("audio", optional=True),
                    io.String.Input("config", default='{"profile":"Auto","strength":55,"mode":"Standard","enabled":true}',
                                    socketless=True, dynamic_prompts=False)],
            outputs=[io.Audio.Output(display_name="AUDIO")],
        )

    @classmethod
    def execute(cls, config, audio=None):
        global _last_analysis
        choice, mode, strength, enabled, replay = settings(config)
        if audio is not None:
            if replay is not None:
                raise ValueError("Choose live or previous audio, not both.")
            wave = audio["waveform"]
            if wave.ndim != 3 or wave.shape[0] != 1:
                raise ValueError("ACE Music Finish: supply a single track per run.")
            rate = int(audio["sample_rate"])
            x = wave[0].detach().to(device="cpu", dtype=torch.float32).T.contiguous().numpy()
            style = audio.get("flash_style", "")
            seed = audio.get("flash_seed", "")
            target = audio.get("flash_bpm")
            meter_target = audio.get("flash_meter")
        elif isinstance(replay, dict):
            rate, x = recall(replay.get("file"))
            target = replay.get("targetBpm")
            meter_target = replay.get("targetMeter")
            style, seed = replay.get("style", ""), replay.get("seed", "")
        else:
            raise ValueError("ACE Music Finish: connect AUDIO or choose Finish only.")
        if not isinstance(style, str) or not isinstance(seed, str):
            raise ValueError("Invalid take metadata")
        profile = profile_for(style) if choice == "Auto" else choice
        name = file_id(x, rate) if replay is None else replay["file"]
        key = (name, target, meter_target)
        cached = _last_analysis
        hit = cached is not None and cached[0] == key
        measured = cached[1] if hit else None
        if enabled:
            y, before, after = process(x, rate, profile, mode, strength, measured=measured)
            measured = before
        else:
            y = x
            before = after = {"lufs": None, "peak": None}
        if hit:
            tempo, meter, rhythm = cached[2]
        else:
            pulses, onset, bands = rhythm_features(x, rate)
            features = meter_features(bands) if pulses else None
            tempo = tempo_report(pulses[0][0] if pulses else None, target)
            meter = meter_report(pulses, features, tempo, meter_target)
            rhythm = rhythm_check(tempo, meter, pulses, onset)
        _last_analysis = (key, measured, (tempo, meter, rhythm))
        original = _store(x, rate, name)
        finished = keep(y, rate) if enabled and strength else original
        info = dict(rhythm=rhythm, meter=meter, tempo=tempo, original=original, finished=finished, enabled=enabled, profile=profile, choice=choice, strength=strength,
                    mode=mode, style=style, seed=seed, before=before, after=after, rerun=replay is not None)
        if not enabled and audio is not None:
            result = audio
        else:
            result = {"waveform": torch.from_numpy(y.T.copy()).unsqueeze(0), "sample_rate": rate}
        return io.NodeOutput(result, ui={"flashFinish": [copy.deepcopy(info)]})

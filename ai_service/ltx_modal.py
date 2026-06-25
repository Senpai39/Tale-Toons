"""
LTX-2.3 Video Generation on Modal — Web Endpoint Version

Based on the working ltx_modal.py pipeline.
Deploy: modal deploy ai_service/ltx_modal.py
"""
import os
import base64
import pathlib
import time
import modal

# Load .env so HF_TOKEN is available at deploy time
from dotenv import load_dotenv
_env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
load_dotenv(_env_path)

# 1. Define the GPU environment
# CUDA 11.8 base + cu118 torch = works on ALL Modal GPU nodes (driver 12080 is backward compatible)
ltx_image = (
    modal.Image.from_registry("nvidia/cuda:11.8.0-devel-ubuntu22.04", add_python="3.11")
    .apt_install("git", "ffmpeg", "libgl1-mesa-glx", "libglib2.0-0")
    # Install torch cu118 FIRST from PyTorch index
    .run_commands(
        "pip install torch==2.4.0 torchvision==0.19.0 torchaudio==2.4.0 --index-url https://download.pytorch.org/whl/cu118"
    )
    # Install other deps (flashpack may try to pull newer torch, but our pinned version satisfies it)
    .pip_install(
        "transformers==4.57.6", "accelerate", "einops", "scipy", "av",
        "scikit-image>=0.25.2", "flashpack==0.1.2", "huggingface_hub", "pillow",
        "fastapi[standard]"
    )
    # xformers for cu118
    .run_commands("pip install xformers==0.0.27.post2 --index-url https://download.pytorch.org/whl/cu118")
    # Clone and install LTX-2 without it overwriting our torch
    .run_commands(
        "git clone --depth 1 https://github.com/Lightricks/LTX-2.git /root/LTX-2",
        # Create stub for OpenImageIO (C++ lib not available for Python 3.11, but not used in our pipeline)
        "python -c \"import pathlib; p = pathlib.Path('/usr/local/lib/python3.11/site-packages/OpenImageIO'); p.mkdir(exist_ok=True); (p / '__init__.py').write_text('# stub\\n')\"",
        "pip install -e /root/LTX-2/packages/ltx-core --no-deps",
        "pip install -e /root/LTX-2/packages/ltx-pipelines --no-deps"
    )
    # Verify torch is still cu118
    .run_commands("python -c \"import torch; print(f'torch={torch.__version__}, CUDA={torch.version.cuda}')\"")
    .env({
        "TORCH_COMPILE_DISABLE": "1",
        "TORCHDYNAMO_DISABLE": "1",
        "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True"
    })
)

# Lightweight image for FFmpeg stitching
ffmpeg_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("fastapi[standard]")
)

# New image for TTS generation
tts_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("edge-tts", "fastapi[standard]")
)

app = modal.App("tale-toons-video", image=ltx_image)
volume = modal.Volume.from_name("ltx-2-3-weights", create_if_missing=True)

MAX_PARALLEL_GPUS = 10


# Use Modal's named secret (set via: modal secret create huggingface-token HF_TOKEN=hf_xxx)
# Falls back to local .env value if the named secret doesn't exist yet
try:
    _hf_secret = modal.Secret.from_name("huggingface-token")
except:
    _hf_secret = modal.Secret.from_dict({"HF_TOKEN": os.environ.get("HF_TOKEN", "")})

@app.cls(
    gpu="A100-80GB",
    timeout=1800,
    max_containers=MAX_PARALLEL_GPUS,
    volumes={"/weights": volume},
    secrets=[_hf_secret]
)
class LTX23Model:
    @modal.enter()
    def setup(self):
        import torch
        torch._dynamo.config.suppress_errors = True
        torch._dynamo.config.disable = True
        
        from huggingface_hub import snapshot_download, hf_hub_download
        
        # 1. Download Gemma 3 model
        import glob
        self.gemma_root = "/weights/gemma"
        # Check if the model files exist (safetensors) because a previous failed run could have downloaded tokenizer.model but not the gated weights
        safetensors_files = glob.glob(f"{self.gemma_root}/*.safetensors")
        if not safetensors_files or not os.path.exists(f"{self.gemma_root}/tokenizer.model"):
            print("Downloading Gemma 3 12B model (this may take a while)...")
            hf_token = os.environ.get("HF_TOKEN", "")
            print(f"   HF_TOKEN present: {'YES (' + hf_token[:8] + '...)' if hf_token else 'NO — this will fail for gated models!'}")
            try:
                snapshot_download(
                    "google/gemma-3-12b-it-qat-q4_0-unquantized", 
                    local_dir=self.gemma_root,
                    ignore_patterns=["*.msgpack", "*.h5"],
                    token=hf_token or None
                )
            except Exception as e:
                if "401" in str(e) or "GatedRepoError" in str(e):
                    print("❌ ERROR: Gemma 3 is a gated model.")
                raise e
            
        # 2. Download LTX distill checkpoints
        self.checkpoints_dir = "/weights/ltx-checkpoints"
        os.makedirs(self.checkpoints_dir, exist_ok=True)
        
        self.checkpoint_path = f"{self.checkpoints_dir}/ltx-2.3-22b-distilled.safetensors"
        self.spatial_upsampler_path = f"{self.checkpoints_dir}/ltx-2.3-spatial-upscaler-x2-1.1.safetensors"
        
        if not os.path.exists(self.checkpoint_path) or \
           not os.path.exists(self.spatial_upsampler_path):
            print("Downloading LTX-2.3 weights...")
            hf_hub_download(repo_id="Lightricks/LTX-2.3", filename="ltx-2.3-22b-distilled.safetensors", local_dir=self.checkpoints_dir)
            hf_hub_download(repo_id="Lightricks/LTX-2.3", filename="ltx-2.3-spatial-upscaler-x2-1.1.safetensors", local_dir=self.checkpoints_dir)
            
        # Patch xformers
        from ltx_core.model.transformer import attention as _attn_mod
        try:
            from xformers.ops import memory_efficient_attention as _mea
            _attn_mod.memory_efficient_attention = _mea
            print("Patched xformers successfully.")
        except Exception as e:
            print(f"Failed to patch xformers: {e}")

        # Disable cuDNN entirely - some Modal A100 nodes have broken cuDNN with cu118
        # This forces PyTorch to use its own conv3d implementation (slightly slower but 100% reliable)
        torch.backends.cudnn.enabled = False

        # Initialize the pipeline
        from ltx_pipelines.distilled import DistilledPipeline
        from ltx_core.quantization import QuantizationPolicy
        
        print("Initializing Distilled Pipeline...")
        self.pipeline = DistilledPipeline(
            distilled_checkpoint_path=self.checkpoint_path,
            spatial_upsampler_path=self.spatial_upsampler_path,
            gemma_root=self.gemma_root,
            loras=[],
            quantization=QuantizationPolicy.fp8_cast(),
        )

        # Preload Models to VRAM
        print("Preloading models into VRAM...")
        ledger = getattr(self.pipeline, 'model_ledger', None) \
              or getattr(self.pipeline, 'ledger', None) \
              or getattr(self.pipeline, '_model_ledger', None)
        
        if ledger is not None:
            self.ledger = ledger
            self._transformer = self.ledger.transformer()
            self._video_encoder = self.ledger.video_encoder()
            self._video_decoder = self.ledger.video_decoder()
            self._audio_decoder = self.ledger.audio_decoder()
            self._vocoder = self.ledger.vocoder()
            self._spatial_upsampler = self.ledger.spatial_upsampler()
            self._text_encoder = self.ledger.text_encoder()
            self._embeddings_processor = self.ledger.gemma_embeddings_processor()
            
            self.ledger.transformer = lambda: self._transformer
            self.ledger.video_encoder = lambda: self._video_encoder
            self.ledger.video_decoder = lambda: self._video_decoder
            self.ledger.audio_decoder = lambda: self._audio_decoder
            self.ledger.vocoder = lambda: self._vocoder
            self.ledger.spatial_upsampler = lambda: self._spatial_upsampler
            self.ledger.text_encoder = lambda: self._text_encoder
            self.ledger.gemma_embeddings_processor = lambda: self._embeddings_processor
            print("All models preloaded!")
        else:
            attrs = [a for a in dir(self.pipeline) if not a.startswith('__')]
            print(f"⚠️ No model_ledger found. Pipeline attrs: {attrs}")
            print("   Pipeline will load models on-demand.")

    @modal.method()
    def generate(self, prompt: str, image_bytes: bytes = None, duration: float = 3.0, seed: int = 54321, high_res: bool = True):
        import torch
        from tempfile import mktemp
        import PIL.Image
        import io
        from ltx_core.model.video_vae import TilingConfig, get_video_chunks_number
        from ltx_pipelines.utils.args import ImageConditioningInput
        from ltx_pipelines.utils.media_io import encode_video
        
        frame_rate = 24.0
        num_frames = int(duration * frame_rate) + 1
        num_frames = ((num_frames - 1 + 7) // 8) * 8 + 1
        
        width, height = 1536, 1024
        images = []
        
        if image_bytes is not None:
            img = PIL.Image.open(io.BytesIO(image_bytes)).convert("RGB")
            w, h = img.size
            ratio = w / h
            print(f"🖼️ Received conditioning image: {w}x{h} ({len(image_bytes) / 1024:.0f} KB)")
            candidates = {"16:9": 16/9, "9:16": 9/16, "1:1": 1.0}
            aspect = min(candidates, key=lambda k: abs(ratio - candidates[k]))
            resolutions = {
                "high": {"16:9": (1536, 1024), "9:16": (1024, 1536), "1:1": (1024, 1024)},
                "low": {"16:9": (768, 512), "9:16": (512, 768), "1:1": (768, 768)},
            }
            tier = "high" if high_res else "low"
            width, height = resolutions[tier][aspect]
            img = img.resize((width, height), PIL.Image.LANCZOS)
            temp_img_path = mktemp(suffix=".jpg")
            img.save(temp_img_path, format="JPEG", quality=95)
            images = [ImageConditioningInput(path=str(temp_img_path), frame_idx=0, strength=1.0)]
            print(f"✅ Image conditioning ACTIVE: {aspect} → {width}x{height}")
        else:
            print(f"⚠️ No conditioning image — pure text-to-video mode")
            
        print(f"🎬 LTX generation: {width}x{height}, {num_frames} frames ({duration}s), seed={seed}")
            
        tiling_config = TilingConfig.default()
        video_chunks_number = get_video_chunks_number(num_frames, tiling_config)
        
        # Retry up to 2 times for transient cuDNN/GPU errors
        last_error = None
        for attempt in range(3):
            try:
                with torch.inference_mode():
                    video, audio = self.pipeline(
                        prompt=prompt, seed=int(seed), height=int(height), width=int(width),
                        num_frames=num_frames, frame_rate=frame_rate, images=images,
                        tiling_config=tiling_config, enhance_prompt=False,
                    )
                    output_path = mktemp(suffix=".mp4")
                    encode_video(video=video, fps=frame_rate, audio=audio, output_path=output_path, video_chunks_number=video_chunks_number)
                break  # Success
            except RuntimeError as e:
                last_error = e
                if "CUDNN" in str(e) or "cuDNN" in str(e):
                    print(f"⚠️ cuDNN error on attempt {attempt+1}/3, retrying...")
                    torch.cuda.empty_cache()
                    continue
                raise  # Non-cuDNN errors fail immediately
        else:
            raise last_error  # All retries exhausted
        
        if os.path.exists(output_path):
            file_size = os.path.getsize(output_path) / 1024 / 1024
            print(f"✅ Generated: {file_size:.1f} MB")
            with open(output_path, "rb") as f:
                return f.read()
        return None


# ==================== FFMPEG & TTS FUNCTIONS ====================

VOICE_MAP = {
    "narrator": "en-US-JennyNeural",
    "boy_hero": "en-US-AndrewNeural",
    "girl":     "en-US-AnaNeural",
    "old_man":  "en-US-BrianNeural",
}

@app.function(image=tts_image, cpu=1, timeout=600, volumes={"/weights": volume})
def generate_scene_audio(story_id: str, scene_num: int, audio_prompts: list):
    """Generate audio for a single scene using edge-tts and save to Modal volume."""
    import asyncio
    import edge_tts
    import subprocess
    import tempfile
    import os
    
    if not audio_prompts:
        print(f"⚠️ No audio prompts for scene {scene_num}, skipping audio generation.")
        return False
        
    os.makedirs("/weights/audio", exist_ok=True)
    final_audio_path = f"/weights/audio/{story_id}_scene_{scene_num}.mp3"
    
    work_dir = tempfile.mkdtemp()
    clip_paths = []
    
    async def _generate_line(text, voice, out_path):
        communicate = edge_tts.Communicate(text, voice)
        await communicate.save(out_path)
    
    for i, cue in enumerate(audio_prompts):
        role = cue.get("character", "narrator")
        text = cue.get("text", "")
        if not text:
            continue
            
        voice = VOICE_MAP.get(role, VOICE_MAP["narrator"])
        out_path = os.path.join(work_dir, f"line_{i}.mp3")
        
        print(f"🎙️ Generating audio (scene {scene_num}, line {i}) with voice {voice}")
        asyncio.run(_generate_line(text, voice, out_path))
        
        if os.path.exists(out_path):
            clip_paths.append(out_path)
        
    if not clip_paths:
        return False
        
    print(f"🎧 Merging {len(clip_paths)} lines for scene {scene_num}...")
    if len(clip_paths) == 1:
        import shutil
        shutil.copy(clip_paths[0], final_audio_path)
    else:
        cmd = ["ffmpeg", "-y"]
        for p in clip_paths:
            cmd.extend(["-i", p])
        filter_complex = f"concat=n={len(clip_paths)}:v=0:a=1[aout]"
        cmd.extend(["-filter_complex", filter_complex, "-map", "[aout]", final_audio_path])
        
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode != 0:
            print(f"❌ FFmpeg audio concat failed: {result.stderr}")
            return False
            
    print(f"✅ Saved scene {scene_num} audio: {final_audio_path}")
    volume.commit()
    return True

@app.function(image=ffmpeg_image, cpu=8, memory=16384, timeout=1800)
def interpolate_clip(clip_bytes: bytes, target_fps: int = 60) -> bytes:
    """Interpolate a single video clip to target FPS."""
    import subprocess, tempfile
    work_dir = tempfile.mkdtemp()
    input_path = os.path.join(work_dir, "input.mp4")
    output_path = os.path.join(work_dir, "interpolated.mp4")
    with open(input_path, "wb") as f:
        f.write(clip_bytes)
    print(f"📁 Interpolating clip ({len(clip_bytes) / 1024 / 1024:.1f} MB) → {target_fps}FPS")
    
    probe_cmd = ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", input_path]
    probe_result = subprocess.run(probe_cmd, capture_output=True, text=True)
    has_audio = "audio" in probe_result.stdout
    
    filter_complex = (
        f"[0:v]minterpolate=fps={target_fps}:mi_mode=blend[outv]"
    )
    cmd = ["ffmpeg", "-y", "-i", input_path, "-filter_complex", filter_complex, "-map", "[outv]"]
    if has_audio:
        cmd.extend(["-map", "0:a", "-c:a", "aac", "-b:a", "192k"])
    cmd.extend(["-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-threads", "0", output_path])
    
    print(f"🔧 Running minterpolate → {target_fps}FPS (audio: {has_audio})")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"❌ FFmpeg stderr:\n{result.stderr[-2000:]}")
        raise RuntimeError(f"FFmpeg interpolation failed with code {result.returncode}")
    
    output_size = os.path.getsize(output_path) / 1024 / 1024
    print(f"✅ Interpolated clip: {output_size:.1f} MB")
    with open(output_path, "rb") as f:
        return f.read()


@app.function(image=ffmpeg_image, cpu=4, memory=8192, timeout=600, volumes={"/weights": volume})
def concat_clips(clip_bytes_list: list[bytes], story_id: str) -> bytes:
    """Concatenate interpolated clips and merge with narration audio."""
    import subprocess, tempfile
    import shutil
    volume.reload()
    
    work_dir = tempfile.mkdtemp()
    clip_paths = []
    
    for i, clip_bytes in enumerate(clip_bytes_list):
        scene_num = i + 1
        raw_clip_path = os.path.join(work_dir, f"raw_clip_{scene_num}.mp4")
        with open(raw_clip_path, "wb") as f:
            f.write(clip_bytes)
            
        final_clip_path = os.path.join(work_dir, f"clip_{scene_num}.mp4")
        audio_path = f"/weights/audio/{story_id}_scene_{scene_num}.mp3"
        
        # Check if TTS audio exists for this scene
        if os.path.exists(audio_path):
            print(f"🎵 Merging narration for scene {scene_num}...")
            # LTX ambient audio + edge-tts narration
            # [0:a] is LTX video background audio (if any), [1:a] is TTS audio
            
            probe_cmd = ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", raw_clip_path]
            probe_result = subprocess.run(probe_cmd, capture_output=True, text=True)
            has_ambient = "audio" in probe_result.stdout
            
            if has_ambient:
                merge_cmd = [
                    "ffmpeg", "-y", "-i", raw_clip_path, "-i", audio_path,
                    "-filter_complex", "[0:a]volume=0.3[bg]; [1:a]apad,volume=1.0[narration]; [bg][narration]amix=inputs=2:duration=first[aout]",
                    "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", final_clip_path
                ]
            else:
                # No ambient audio in LTX clip, pad TTS audio and cut to video length
                merge_cmd = [
                    "ffmpeg", "-y", "-i", raw_clip_path, "-i", audio_path,
                    "-filter_complex", "[1:a]apad[aout]",
                    "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-shortest", final_clip_path
                ]
                
            merge_res = subprocess.run(merge_cmd, capture_output=True, text=True)
            if merge_res.returncode != 0:
                print(f"⚠️ Merge failed for scene {scene_num}, using raw clip. Err: {merge_res.stderr[-500:]}")
                shutil.copy(raw_clip_path, final_clip_path)
        else:
            print(f"⚠️ No narration found for scene {scene_num}, using original clip.")
            shutil.copy(raw_clip_path, final_clip_path)
            
        clip_paths.append(final_clip_path)
        print(f"📁 Processed clip {scene_num} ({len(clip_bytes) / 1024 / 1024:.1f} MB)")
    
    n = len(clip_paths)
    output_path = os.path.join(work_dir, "final_output.mp4")
    
    if n == 1:
        with open(clip_paths[0], "rb") as f:
            return f.read()
    
    probe_cmd = ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", clip_paths[0]]
    probe_result = subprocess.run(probe_cmd, capture_output=True, text=True)
    has_audio = "audio" in probe_result.stdout
    
    cmd = ["ffmpeg", "-y"]
    for p in clip_paths:
        cmd.extend(["-i", p])
    
    filter_complex = ""
    for i in range(n):
        filter_complex += f"[{i}:v]setsar=1[v{i}];"
    video_inputs = "".join([f"[v{i}]" for i in range(n)])
    
    if has_audio:
        audio_inputs = "".join([f"[{i}:a]" for i in range(n)])
        filter_complex += f"{video_inputs}concat=n={n}:v=1:a=0[outv];"
        filter_complex += f"{audio_inputs}concat=n={n}:v=0:a=1[outa]"
        cmd.extend(["-filter_complex", filter_complex, "-map", "[outv]", "-map", "[outa]", "-c:a", "aac", "-b:a", "192k"])
    else:
        filter_complex += f"{video_inputs}concat=n={n}:v=1:a=0[outv]"
        cmd.extend(["-filter_complex", filter_complex, "-map", "[outv]"])
    
    # Add faststart for web streaming and lower CRF slightly for optimized file size
    cmd.extend(["-c:v", "libx264", "-crf", "22", "-preset", "medium", "-movflags", "+faststart", "-pix_fmt", "yuv420p", "-threads", "0", output_path])
    
    print(f"🔧 Concatenating {n} clips...")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"❌ FFmpeg stderr:\n{result.stderr[-2000:]}")
        raise RuntimeError(f"FFmpeg concat failed with code {result.returncode}")
    
    output_size = os.path.getsize(output_path) / 1024 / 1024
    print(f"✅ Final video: {output_size:.1f} MB (audio {'included' if has_audio else 'none'})")
    with open(output_path, "rb") as f:
        return f.read()


# ==================== WEB ENDPOINT (called by Flask service) ====================

@app.function(
    gpu="A100-80GB",
    timeout=1800,
    max_containers=MAX_PARALLEL_GPUS,
    volumes={"/weights": volume},
    secrets=[_hf_secret],
    image=ltx_image,
)
@modal.fastapi_endpoint(method="POST", docs=True)
def generate_video_endpoint(request: dict):
    """Web endpoint: receives scenes with images and video prompts, saves final video to volume."""
    import random
    
    scenes = request.get("scenes", [])
    fps = int(request.get("fps", 60))
    story_id = request.get("story_id", "unknown")
    
    if not scenes:
        return {"success": False, "error": "No scenes provided"}
    
    print(f"\n🎬 Video generation webhook called")
    print(f"   Story ID: {story_id}")
    print(f"   Scenes: {len(scenes)}")
    print(f"   FPS: {fps}")
    
    model = LTX23Model()
    video_tasks = []
    audio_tasks = []
    
    for i, scene in enumerate(scenes):
        scene_num = i + 1
        video_prompt = scene.get("video_prompt", "Cinematic slow-motion shot")
        image_b64 = scene.get("image_b64")
        duration = float(scene.get("duration", 5.0))
        audio_prompts = scene.get("audio_prompts", [])
        seed = random.randint(0, 1_000_000)
        
        img_bytes = base64.b64decode(image_b64) if image_b64 else None
        video_tasks.append((video_prompt, img_bytes, duration, seed, True))
        audio_tasks.append((story_id, scene_num, audio_prompts))
    
    print(f"⏳ Dispatching {len(video_tasks)} scenes to GPUs and edge-tts in parallel...")
    t0 = time.time()
    
    import concurrent.futures
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        video_future = executor.submit(lambda: list(model.generate.starmap(video_tasks, return_exceptions=True)))
        audio_future = executor.submit(lambda: list(generate_scene_audio.starmap(audio_tasks, return_exceptions=True)))
        
        results = video_future.result()
        audio_results = audio_future.result()
        
    gen_time = time.time() - t0
    print(f"✅ Generation (video + audio) done in {gen_time:.1f}s")
    
    clip_bytes_list = []
    for i, video in enumerate(results):
        if isinstance(video, Exception):
            print(f"  ❌ Scene {i+1} failed: {video}")
        elif video:
            clip_bytes_list.append(video)
            print(f"  ✅ Scene {i+1}: {len(video) / 1024 / 1024:.1f} MB")
        else:
            print(f"  ❌ Scene {i+1}: empty result")
    
    if not clip_bytes_list:
        return {"success": False, "error": "All scene generations failed"}
    
    # Interpolate
    print(f"\n📤 Interpolating {len(clip_bytes_list)} clips to {fps}FPS...")
    t1 = time.time()
    interp_tasks = [(clip, fps) for clip in clip_bytes_list]
    interpolated = list(interpolate_clip.starmap(interp_tasks))
    successful_clips = [c for c in interpolated if c]
    print(f"✅ Interpolation done in {time.time() - t1:.1f}s")
    
    if not successful_clips:
        return {"success": False, "error": "All interpolation jobs failed"}
    
    # Concat and Merge Audio
    print(f"\n📤 Merging audio and concatenating {len(successful_clips)} clips...")
    t2 = time.time()
    final_video = concat_clips.remote(successful_clips, story_id)
    print(f"✅ Concat done in {time.time() - t2:.1f}s")
    
    if not final_video:
        return {"success": False, "error": "Concatenation failed"}
    
    # Save to volume instead of returning base64 (Modal has ~10MB response limit)
    total_time = time.time() - t0
    video_filename = f"{story_id}.mp4"
    video_path = f"/weights/videos/{video_filename}"
    os.makedirs("/weights/videos", exist_ok=True)
    with open(video_path, "wb") as f:
        f.write(final_video)
        
    # Cleanup intermediate audio files
    for i in range(len(clip_bytes_list)):
        audio_path = f"/weights/audio/{story_id}_scene_{i+1}.mp3"
        if os.path.exists(audio_path):
            try:
                os.remove(audio_path)
            except Exception as e:
                print(f"⚠️ Could not delete intermediate audio {audio_path}: {e}")
                
    volume.commit()
    
    print(f"\n🎉 Pipeline complete! {len(final_video) / 1024 / 1024:.1f} MB saved to volume in {total_time:.1f}s")
    
    return {
        "success": True,
        "video_filename": video_filename,
        "scenes_count": len(clip_bytes_list),
        "size_mb": round(len(final_video) / 1024 / 1024, 1),
        "total_time": round(total_time, 1)
    }

@app.function(image=ffmpeg_image, timeout=300, volumes={"/weights": volume})
def cleanup_audio(story_id: str, num_scenes: int):
    """Cleanup audio files for a story after generation is complete."""
    import os
    volume.reload()
    for i in range(num_scenes):
        audio_path = f"/weights/audio/{story_id}_scene_{i+1}.mp3"
        if os.path.exists(audio_path):
            try:
                os.remove(audio_path)
            except Exception as e:
                pass
    volume.commit()


# Download endpoint - Flask calls this to get the video file
@app.function(
    volumes={"/weights": volume},
    image=ffmpeg_image,
    timeout=600,
)
@modal.fastapi_endpoint(method="GET", docs=True)
def download_video(filename: str):
    """Download a generated video from the volume."""
    from fastapi.responses import Response
    
    volume.reload()
    video_path = f"/weights/videos/{filename}"
    
    if not os.path.exists(video_path):
        return {"success": False, "error": f"Video not found: {filename}"}
    
    with open(video_path, "rb") as f:
        video_bytes = f.read()
    
    print(f"📥 Serving video: {filename} ({len(video_bytes) / 1024 / 1024:.1f} MB)")
    
    return Response(
        content=video_bytes,
        media_type="video/mp4",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )


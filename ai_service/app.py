import os
import sys

# Fix Windows console encoding for emoji/unicode output
os.environ["PYTHONUTF8"] = "1"
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import uuid
import json
import base64
import threading
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from dotenv import load_dotenv

# Load environment variables
dotenv_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
load_dotenv(dotenv_path)

from generate import generate_story, generate_story_continuation, parse_scenes, generate_scene_image

app = Flask(__name__)
CORS(app)

# Directories
ASSETS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'assets')
SCENES_DIR = os.path.join(ASSETS_DIR, 'scenes')
VIDEOS_DIR = os.path.join(ASSETS_DIR, 'videos')
os.makedirs(SCENES_DIR, exist_ok=True)
os.makedirs(VIDEOS_DIR, exist_ok=True)

# In-memory job tracking for video generation
video_jobs = {}

# Modal webhook URL (set after `modal deploy`)
MODAL_WEBHOOK_URL = os.environ.get("MODAL_WEBHOOK_URL", "")


# ==================== STORY GENERATION ====================

@app.route('/api/story/generate', methods=['POST'])
def api_generate_story():
    """Generate a multi-scene story with images.
    
    Input: { prompt, tone, ageGroup }
    Output: { success, story: { id, title, scenes: [{scene_num, story_text, image_url, video_prompt}] } }
    """
    try:
        # Step 1: Get previous story text and optional character_seed
        data = request.json
        prompt = data.get('prompt', '')
        tone = data.get('tone', 'fun')
        age_group = data.get('ageGroup', '6-8')
        previous_story_text = data.get('previousStoryText', '')
        episode_number = int(data.get('episodeNumber', 2))
        previous_story_id = data.get('previousStoryId', '')
        character_seed = data.get('characterSeed', None)

        if not prompt:
            return jsonify({'success': False, 'message': 'Prompt is required'}), 400

        print(f"\n📖 Story Generation Request:")
        print(f"   Prompt: {prompt}")
        print(f"   Tone: {tone}")
        print(f"   Age Group: {age_group}")

        # Step 1: Generate story text via Gemini
        story_text = generate_story(prompt, tone=tone, age_group=age_group)
        if not story_text:
            return jsonify({'success': False, 'message': 'Story generation failed. Please try again.'}), 500

        # Step 2: Parse scenes
        scenes = parse_scenes(story_text)
        if not scenes:
            return jsonify({'success': False, 'message': 'Failed to parse story into scenes.'}), 500

        # Step 3: Generate a story ID
        story_id = uuid.uuid4().hex[:16]
        story_scenes_dir = os.path.join(SCENES_DIR, story_id)
        os.makedirs(story_scenes_dir, exist_ok=True)

        from generate import extract_character_bible, generate_scene_images_bulk
        import random

        character_bible = extract_character_bible(story_text)
        character_seed = random.randint(0, 1_000_000)

        # Step 4: Generate images for each scene in parallel
        scene_results = []
        
        # Dispatch to bulk generator (uses starmap for FLUX, ThreadPool for Imagen)
        bulk_results = generate_scene_images_bulk(
            scenes=scenes,
            save_dir=story_scenes_dir,
            character_bible=character_bible,
            character_seed=character_seed
        )

        for scene, img_bytes in zip(scenes, bulk_results):
            num = scene["scene_num"]
            scene_results.append({
                "scene_num": num,
                "story_text": scene["story_text"],
                "image_prompt": scene["image_prompt"],
                "video_prompt": scene["video_prompt"],
                "audio_prompt": scene.get("audio_prompt_text", ""),
                "audio_prompts": scene.get("audio_prompts", []),
                "image_url": f"/api/scenes/{story_id}/{num}/image" if img_bytes else None,
                "has_image": img_bytes is not None
            })

        # Build title from first scene text
        title = scenes[0]["story_text"][:60].strip() + "..." if scenes else "Untitled Story"

        # Embed story_id into raw_text so history loading can extract it
        tagged_raw_text = f"STORY_ID: {story_id}\n{story_text}"

        print(f"\n✅ Story generated: {len(scene_results)} scenes, ID: {story_id}")

        return jsonify({
            'success': True,
            'story': {
                'id': story_id,
                'title': title,
                'raw_text': tagged_raw_text,
                'prompt': prompt,
                'tone': tone,
                'ageGroup': age_group,
                'characterSeed': character_seed,
                'scenes': scene_results
            }
        })

    except Exception as e:
        print(f"❌ Error generating story: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'success': False, 'message': f'Failed to generate story: {str(e)}'}), 500

@app.route('/api/stories/summary', methods=['POST'])
def api_generate_summary():
    try:
        data = request.json
        story_text = data.get('story_text', '')
        if not story_text:
            return jsonify({'success': False, 'message': 'Story text required'}), 400
            
        from generate import generate_educational_summary
        summary = generate_educational_summary(story_text)
        if summary:
            return jsonify({'success': True, 'summary': summary})
        return jsonify({'success': False, 'message': 'Failed to generate summary'}), 500
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


# ==================== SCENE IMAGE SERVING ====================

@app.route('/api/scenes/<story_id>/<int:scene_num>/image', methods=['GET'])
def serve_scene_image(story_id, scene_num):
    """Serve a generated scene image."""
    image_path = os.path.join(SCENES_DIR, story_id, f"scene_{scene_num}.png")
    if os.path.exists(image_path):
        return send_file(image_path, mimetype='image/png')
    return jsonify({'success': False, 'message': 'Image not found'}), 404


# ==================== STORY CONTINUATION ====================

@app.route('/api/story/continue', methods=['POST'])
def api_continue_story():
    """Generate a continuation (next episode) of an existing story.
    
    Input: { previousStoryId, previousRawText, continuationPrompt, tone, ageGroup, episodeNumber }
    Output: { success, story: { id, title, scenes, raw_text, ... } }
    """
    try:
        data = request.json
        previous_story_id = data.get('previousStoryId', '')
        previous_raw_text = data.get('previousRawText', '')
        continuation_prompt = data.get('continuationPrompt', '')
        tone = data.get('tone', '')
        age_group = data.get('ageGroup', '')
        episode_number = int(data.get('episodeNumber', 2))
        character_seed = data.get('characterSeed', None)

        if not continuation_prompt:
            return jsonify({'success': False, 'message': 'Continuation prompt is required'}), 400

        if not previous_raw_text:
            return jsonify({'success': False, 'message': 'Previous story text is required'}), 400

        print(f"\n📖 Story Continuation Request:")
        print(f"   Previous Story ID: {previous_story_id}")
        print(f"   Episode Number: {episode_number}")
        print(f"   Continuation Prompt: {continuation_prompt}")
        print(f"   Tone: {tone}")
        print(f"   Age Group: {age_group}")

        # Step 1: Generate continuation story text via Gemini
        story_text = generate_story_continuation(
            previous_raw_text=previous_raw_text,
            continuation_prompt=continuation_prompt,
            episode_number=episode_number,
            tone=tone,
            age_group=age_group
        )
        if not story_text:
            return jsonify({'success': False, 'message': 'Story continuation failed. Please try again.'}), 500

        # Step 2: Parse scenes
        scenes = parse_scenes(story_text)
        if not scenes:
            return jsonify({'success': False, 'message': 'Failed to parse continuation into scenes.'}), 500

        # Step 3: Generate a story ID
        story_id = uuid.uuid4().hex[:16]
        story_scenes_dir = os.path.join(SCENES_DIR, story_id)
        os.makedirs(story_scenes_dir, exist_ok=True)

        from generate import extract_character_bible, generate_scene_images_bulk
        import random

        character_bible = extract_character_bible(story_text)
        if character_seed is None:
            character_seed = random.randint(0, 1_000_000)
        else:
            character_seed = int(character_seed)

        # Step 4: Generate images for each scene in parallel
        scene_results = []
        
        # Dispatch to bulk generator (uses starmap for FLUX, ThreadPool for Imagen)
        bulk_results = generate_scene_images_bulk(
            scenes=scenes,
            save_dir=story_scenes_dir,
            character_bible=character_bible,
            character_seed=character_seed
        )

        for scene, img_bytes in zip(scenes, bulk_results):
            num = scene["scene_num"]
            scene_results.append({
                "scene_num": num,
                "story_text": scene["story_text"],
                "image_prompt": scene["image_prompt"],
                "video_prompt": scene["video_prompt"],
                "audio_prompt": scene.get("audio_prompt", ""),
                "image_url": f"/api/scenes/{story_id}/{num}/image" if img_bytes else None,
                "has_image": img_bytes is not None
            })

        # Build title from the user's prompt, not raw scene text
        prompt_title = continuation_prompt.strip()[:60]
        if len(continuation_prompt.strip()) > 60:
            prompt_title += "..."
        title = f"Episode {episode_number}: {prompt_title}"

        print(f"\n✅ Continuation generated: {len(scene_results)} scenes, ID: {story_id}")

        # Embed story_id into raw_text so history loading can extract it
        tagged_raw_text = f"STORY_ID: {story_id}\n{story_text}"

        return jsonify({
            'success': True,
            'story': {
                'id': story_id,
                'title': title,
                'raw_text': tagged_raw_text,
                'prompt': continuation_prompt,
                'tone': tone,
                'ageGroup': age_group,
                'characterSeed': character_seed,
                'scenes': scene_results,
                'episodeNumber': episode_number,
                'previousStoryId': previous_story_id
            }
        })

    except Exception as e:
        print(f"❌ Error generating continuation: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'success': False, 'message': f'Failed to generate continuation: {str(e)}'}), 500


# ==================== VIDEO GENERATION ====================

@app.route('/api/video/generate', methods=['POST'])
def api_generate_video():
    """Trigger video generation via Modal webhook.
    
    Input: { storyId, scenes: [{image_url, video_prompt}...], duration, fps }
    Output: { success, jobId, status: "processing" }
    """
    try:
        data = request.json
        story_id = data.get('storyId', '')
        scenes_data = data.get('scenes', [])
        duration = float(data.get('duration', 5.0))
        fps = int(data.get('fps', 60))

        if not story_id or not scenes_data:
            return jsonify({'success': False, 'message': 'storyId and scenes are required'}), 400

        job_id = uuid.uuid4().hex[:12]
        
        print(f"\n🎬 Video Generation Request:")
        print(f"   Story ID: {story_id}")
        print(f"   Scenes: {len(scenes_data)}")
        print(f"   Duration/scene: {duration}s")
        print(f"   FPS: {fps}")
        print(f"   Job ID: {job_id}")

        # Initialize job status
        video_jobs[job_id] = {
            "status": "processing",
            "story_id": story_id,
            "total_scenes": len(scenes_data),
            "completed_scenes": 0,
            "progress": 0,
            "video_path": None,
            "error": None
        }

        # Run video generation in background thread
        thread = threading.Thread(
            target=_run_video_generation,
            args=(job_id, story_id, scenes_data, duration, fps),
            daemon=True
        )
        thread.start()

        return jsonify({
            'success': True,
            'jobId': job_id,
            'status': 'processing'
        })

    except Exception as e:
        print(f"❌ Error triggering video generation: {e}")
        return jsonify({'success': False, 'message': str(e)}), 500


def _run_video_generation(job_id, story_id, scenes_data, duration, fps):
    """Background thread: use Modal SDK directly (same as working CLI script).
    Reads scene images from local laptop storage and sends to Modal."""
    import modal
    import random
    import time as _time
    
    try:
        # Build tasks — load images from local laptop storage
        video_tasks = []
        audio_tasks = []
        print(f"\n📂 Loading scene images from: {os.path.join(SCENES_DIR, story_id)}")
        
        for scene in scenes_data:
            scene_num = scene.get('scene_num', 0)
            video_prompt = scene.get('video_prompt', '')
            audio_prompts = scene.get('audio_prompts', [])
            audio_prompt_text = scene.get('audio_prompt', '')
            
            # Enhance video prompt for better LTX results
            if not video_prompt.lower().startswith('animated'):
                video_prompt = f"Animated scene of {video_prompt}"
            # Add cinematic quality suffix
            if 'camera' not in video_prompt.lower():
                video_prompt += " Smooth cinematic camera movement, soft lighting, 3D Pixar animation style."
            
            # Use fallback parsing if JSON structure wasn't extracted
            if not audio_prompts and audio_prompt_text:
                import re as _re
                audio_cues = []
                ambient_match = _re.search(r'AMBIENT:\s*(.*?)(?=MUSIC:|SFX:|NARRATION:|DIALOGUE:|$)', audio_prompt_text, _re.DOTALL)
                music_match = _re.search(r'MUSIC:\s*(.*?)(?=AMBIENT:|SFX:|NARRATION:|DIALOGUE:|$)', audio_prompt_text, _re.DOTALL)
                sfx_match = _re.search(r'SFX:\s*(.*?)(?=AMBIENT:|MUSIC:|NARRATION:|DIALOGUE:|$)', audio_prompt_text, _re.DOTALL)
                if ambient_match: audio_cues.append(ambient_match.group(1).strip())
                if music_match: audio_cues.append(music_match.group(1).strip())
                if sfx_match: audio_cues.append(sfx_match.group(1).strip())
                if audio_cues:
                    video_prompt = f"{video_prompt} Sound: {', '.join(audio_cues)}"
            
            # Read image from LOCAL laptop storage
            image_path = os.path.join(SCENES_DIR, story_id, f"scene_{scene_num}.png")
            img_bytes = None
            if os.path.exists(image_path):
                with open(image_path, 'rb') as f:
                    img_bytes = f.read()
                print(f"  ✅ Scene {scene_num}: loaded image ({len(img_bytes) / 1024:.0f} KB) from {image_path}")
            else:
                print(f"  ❌ Scene {scene_num}: image NOT FOUND at {image_path}")
            
            seed = random.randint(0, 1_000_000)
            video_tasks.append((video_prompt, img_bytes, duration, seed, True))
            audio_tasks.append((story_id, scene_num, audio_prompts))
            print(f"     → Video prompt ({len(video_prompt)}ch): {video_prompt[:120]}...")
            print(f"     → Image: {'YES' if img_bytes else 'NO'} | Duration: {duration}s | Seed: {seed}")

        # Call Modal directly via SDK (same as your working script)
        print(f"\n⏳ Dispatching {len(video_tasks)} scenes to Modal GPUs via SDK...")
        cls = modal.Cls.from_name("tale-toons-video", "LTX23Model")
        model = cls()
        generate_audio_fn = modal.Function.from_name("tale-toons-video", "generate_scene_audio")
        
        t0 = _time.time()
        
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            video_future = executor.submit(lambda: list(model.generate.starmap(video_tasks, return_exceptions=True)))
            audio_future = executor.submit(lambda: list(generate_audio_fn.starmap(audio_tasks, return_exceptions=True)))
            
            results = video_future.result()
            audio_results = audio_future.result()
            
        gen_time = _time.time() - t0
        print(f"✅ Generation (video + audio) done in {gen_time:.1f}s")
        
        # Collect successful clips
        clip_bytes_list = []
        for i, video in enumerate(results):
            if isinstance(video, Exception):
                print(f"  ❌ Scene {i+1} failed: {type(video).__name__}: {str(video)[:120]}")
            elif video:
                clip_bytes_list.append(video)
                print(f"  ✅ Scene {i+1}: {len(video) / 1024 / 1024:.1f} MB")
            else:
                print(f"  ❌ Scene {i+1}: empty result")
        
        if not clip_bytes_list:
            video_jobs[job_id]["status"] = "failed"
            video_jobs[job_id]["error"] = "All scene generations failed"
            return
        
        video_jobs[job_id]["completed_scenes"] = len(clip_bytes_list)
        video_jobs[job_id]["progress"] = 50
        
        # Interpolate clips in parallel (each on its own CPU container)
        print(f"\n📤 Interpolating {len(clip_bytes_list)} clips to {fps}FPS...")
        interpolate_fn = modal.Function.from_name("tale-toons-video", "interpolate_clip")
        t1 = _time.time()
        interp_tasks = [(clip, fps) for clip in clip_bytes_list]
        interpolated = list(interpolate_fn.starmap(interp_tasks, return_exceptions=True))
        successful_clips = []
        for i, clip in enumerate(interpolated):
            if isinstance(clip, Exception):
                print(f"  ⚠️ Interpolation {i+1} failed: {clip}, using raw clip")
                successful_clips.append(clip_bytes_list[i])  # Fallback to non-interpolated
            elif clip:
                successful_clips.append(clip)
            else:
                successful_clips.append(clip_bytes_list[i])  # Fallback
        print(f"✅ Interpolation done in {_time.time() - t1:.1f}s")
        
        if not successful_clips:
            video_jobs[job_id]["status"] = "failed"
            video_jobs[job_id]["error"] = "All interpolation jobs failed"
            return
        
        video_jobs[job_id]["progress"] = 80
        
        # Concat clips into final video
        print(f"\n📤 Merging audio and concatenating {len(successful_clips)} clips...")
        concat_fn = modal.Function.from_name("tale-toons-video", "concat_clips")
        t2 = _time.time()
        final_video = concat_fn.remote(successful_clips, story_id)
        print(f"✅ Concat done in {_time.time() - t2:.1f}s")
        
        if not final_video:
            video_jobs[job_id]["status"] = "failed"
            video_jobs[job_id]["error"] = "Concatenation failed"
            return
        
        # Save directly to local disk (bytes come straight from Modal SDK!)
        video_path = os.path.join(VIDEOS_DIR, f"{story_id}.mp4")
        with open(video_path, 'wb') as f:
            f.write(final_video)
            
        # Cleanup audio files from Modal volume
        try:
            cleanup_fn = modal.Function.from_name("tale-toons-video", "cleanup_audio")
            cleanup_fn.remote(story_id, len(scenes_data))
        except Exception as e:
            print(f"⚠️ Could not trigger cleanup for audio files: {e}")
        
        file_size = os.path.getsize(video_path) / 1024 / 1024
        total_time = _time.time() - t0
        
        video_jobs[job_id]["status"] = "complete"
        video_jobs[job_id]["progress"] = 100
        video_jobs[job_id]["completed_scenes"] = len(scenes_data)
        video_jobs[job_id]["video_path"] = video_path
        print(f"\n🎉 Video saved: {video_path} ({file_size:.1f} MB) in {total_time:.1f}s")

    except Exception as e:
        print(f"❌ Video generation error: {e}")
        import traceback
        traceback.print_exc()
        video_jobs[job_id]["status"] = "failed"
        video_jobs[job_id]["error"] = str(e)


@app.route('/api/video/status/<job_id>', methods=['GET'])
def api_video_status(job_id):
    """Check video generation progress."""
    job = video_jobs.get(job_id)
    if not job:
        return jsonify({'success': False, 'message': 'Job not found'}), 404
    
    response = {
        'success': True,
        'jobId': job_id,
        'status': job['status'],
        'progress': job['progress'],
        'totalScenes': job['total_scenes'],
        'completedScenes': job['completed_scenes'],
    }
    
    if job['status'] == 'complete' and job['video_path']:
        response['videoUrl'] = f"/api/video/{job_id}/download"
    
    if job['status'] == 'failed':
        response['error'] = job.get('error', 'Unknown error')
    
    return jsonify(response)


@app.route('/api/video/story/<story_id>', methods=['GET', 'HEAD'])
def api_serve_story_video(story_id):
    """Serve a generated video directly by its story ID."""
    video_path = os.path.join(VIDEOS_DIR, f"{story_id}.mp4")
    if os.path.exists(video_path):
        return send_file(video_path, mimetype='video/mp4', conditional=True)
    return jsonify({'success': False, 'message': 'Video not found'}), 404


@app.route('/api/video/<job_id>/download', methods=['GET'])
def api_download_video(job_id):
    """Download/stream the generated video."""
    job = video_jobs.get(job_id)
    if not job or not job.get('video_path'):
        return jsonify({'success': False, 'message': 'Video not found'}), 404
    
    if os.path.exists(job['video_path']):
        return send_file(job['video_path'], mimetype='video/mp4', as_attachment=False, conditional=True)
    
    return jsonify({'success': False, 'message': 'Video file not found on disk'}), 404


# ==================== HEALTH CHECK ====================

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'success': True,
        'service': 'Tale Toons AI Service',
        'status': 'running',
        'modal_mode': 'SDK (direct calls)'
    })


# ==================== START ====================

if __name__ == '__main__':
    print("\n🚀 Tale Toons AI Service")
    print(f"   GEMINI_API_KEY: {'✅ Set' if os.environ.get('GEMINI_API_KEY') else '❌ Missing'}")
    print(f"   MODAL_WEBHOOK_URL: {'✅ Set' if MODAL_WEBHOOK_URL else '⚠️ Not set (mock mode)'}")
    print(f"   Scenes dir: {SCENES_DIR}")
    print(f"   Videos dir: {VIDEOS_DIR}")
    app.run(host='0.0.0.0', port=8000, debug=True, use_reloader=False)

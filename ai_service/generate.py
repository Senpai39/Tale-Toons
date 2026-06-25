import os
import sys
import re
import pathlib

# Fix Windows console encoding for emoji/unicode output
if sys.platform == "win32":
    os.environ["PYTHONUTF8"] = "1"
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass
import traceback
from google import genai
from google.genai import types
from PIL import Image
import io
import time
from google.genai import errors
from dotenv import load_dotenv
import base64
import uuid

# Image Backend Router
IMAGE_BACKEND = os.environ.get("IMAGE_BACKEND", "flux")  # "flux" or "imagen"

# Load environment variables
dotenv_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
load_dotenv(dotenv_path)

# --- CONFIGURATION ---
API_KEY = os.environ.get("GEMINI_API_KEY", "")
if not API_KEY:
    print("⚠️ WARNING: GEMINI_API_KEY not found in environment")
client = genai.Client(api_key=API_KEY, http_options={'api_version': 'v1beta'})


def generate_story(story_concept: str, tone: str = "", age_group: str = "") -> str | None:
    """Generate a multi-scene story with image and video prompts via Gemini.
    
    Uses a CHARACTER BIBLE approach: Gemini defines characters first,
    then references them consistently in every scene's image/video prompts.
    Returns raw text in structured CHARACTER_BIBLE/SCENE/PROMPT/VIDEO_PROMPT format.
    """
    print("📖 Generating story text...")
    
    tone_instruction = f"\nThe story tone should be: {tone}." if tone else ""
    age_instruction = f"\nTarget age group: {age_group}." if age_group else ""
    
    prompt = f"""Write a compelling multi-scene children's story about: {story_concept}
{tone_instruction}{age_instruction}

CRITICAL INSTRUCTION: The story MUST be moral-based. 
It MUST include a clear, positive moral lesson (such as honesty, kindness, courage, sharing, 
perseverance, respect, empathy, or teamwork) naturally woven into the narrative. 
The FINAL scene MUST conclude by reinforcing this moral lesson in a heartwarming way that 
children can understand and remember. The moral should emerge organically from the characters' 
actions and choices, not be stated as a lecture.

You MUST follow this EXACT format:

=== STEP 1: CHARACTER BIBLE ===
First, define ALL characters that appear in the story. For EACH character, provide:

CHARACTER: [Name]
APPEARANCE: [Detailed visual description as a STYLIZED ANIMATED CARTOON CHARACTER — NOT a realistic human. Describe them as an animated character with exaggerated cartoon features: large expressive eyes, smooth stylized skin, rounded features. Include: hair color and style, eye color, body build, height, distinguishing features. Use terms like 'animated character', 'cartoon figure' — NEVER say 'child', 'boy', 'girl', 'kid', 'baby', 'toddler'. For young characters, say 'small animated character', 'young cartoon hero', 'little animated figure'.]
CLOTHING: [Exact outfit: colors, patterns, accessories, shoes]
VOICE: [Voice description: gender, age quality, pitch, accent, emotional tone. Example: "warm gentle female voice, young adult, soft and melodic"]

IMPORTANT: ALL characters MUST be described as stylized 3D animated cartoon characters (like Pixar/Disney). 
NEVER use the words 'child', 'children', 'boy', 'girl', 'kid', 'kids', 'baby', 'toddler', 'infant' in ANY prompt.
Instead use: 'young animated character', 'small cartoon figure', 'little animated hero', 'tiny cartoon character'.
Alternatively, you can use anthropomorphic animal characters (bear cubs, fox kits, bunny characters) which work excellently.

=== STEP 2: SCENES ===
Create 4-6 scenes. For EACH scene, format EXACTLY like this:

SCENE 1: [Short 2-sentence story text for narration]
PROMPT 1: [Detailed image prompt. You MUST repeat the FULL character appearance and clothing description from the Character Bible for EVERY character in this scene. Include: 3D Pixar animation style, specific background environment, lighting, colors, character poses, camera angle. Do NOT use character names alone — always include their full visual description.]
VIDEO_PROMPT 1: [Cinematic motion prompt for a 10-second video. Start with "Animated scene of" and describe: the exact same characters with their full appearance descriptions, what they are doing (specific movements), camera motion (slow zoom in, gentle pan left, tracking shot), environmental animation (wind blowing hair, leaves falling, water rippling), lighting changes. Must describe MOTION not a static image.]
AUDIO_PROMPT 1: [Complete audio description for this scene. You MUST include ALL of the following:
- NARRATION/DIALOGUE: For every spoken line, format exactly as:
  character: [role], text: [exact spoken line]
  (Where [role] MUST be one of: 'narrator', 'boy_hero', 'girl', or 'old_man'. The 'narrator' role should speak the scene text.)
  CRITICAL: The TOTAL spoken text in a scene MUST be under 15 words so it fits into the 10-second video!
- AMBIENT: Environmental/background sounds (e.g. birds chirping, gentle stream flowing, leaves rustling in wind)
- MUSIC: Background music mood and instruments (e.g. soft whimsical piano melody, gentle orchestral strings)
- SFX: Specific sound effects synced to actions (e.g. door creaking open, magical sparkle whoosh)]

SCENE 2: ...
PROMPT 2: ...
VIDEO_PROMPT 2: ...
AUDIO_PROMPT 2: ...

...continue for all scenes...

CRITICAL RULES:
- EVERY image prompt MUST include the FULL character appearance+clothing description (copy from Character Bible). Never just say a character name — always include their full visual description.
- ALL scenes must use "3D Pixar animation style" for visual consistency.
- Each VIDEO_PROMPT must describe specific MOTION: character actions, camera movements, and environmental animation.
- Each AUDIO_PROMPT MUST include narration voiceover of the scene text, character dialogue lines with voice descriptions, ambient sounds, background music mood, and sound effects. This is critical for generating audio in the video.
- Each SCENE text should be 2 sentences suitable for voiceover.
- Number scenes sequentially starting from 1.
- The story MUST teach a positive moral lesson. The final scene MUST reinforce the moral in a warm, memorable conclusion.
- The moral lesson must feel natural and earned through the story events, NOT preachy or forced.
- NEVER use words like 'child', 'children', 'boy', 'girl', 'kid', 'baby', 'toddler' in image or video prompts. Always use 'animated character', 'cartoon figure', 'young animated hero' etc.
"""
    
    models_to_try = [
        "gemini-2.5-flash-lite",
        "gemini-2.5-flash",
        "gemini-flash-latest",
        "gemini-2.5-pro",
    ]
    
    for model_name in models_to_try:
        print(f"  Trying model: {model_name}...")
        for attempt in range(2):
            try:
                response = client.models.generate_content(
                    model=model_name, 
                    contents=prompt
                )
                
                # Check if prompt was blocked before looking at candidates
                prompt_feedback = getattr(response, 'prompt_feedback', None)
                if prompt_feedback:
                    block_reason = getattr(prompt_feedback, 'block_reason', None)
                    if block_reason:
                        print(f"  ⚠️ {model_name}: prompt BLOCKED! reason={block_reason}")
                        break  # skip retries, try next model
                
                # Extract text from response — handle thinking models where
                # response.text raises ValueError due to thinking parts
                text = None
                try:
                    text = response.text
                except ValueError as ve:
                    # Thinking models raise ValueError: "response.text only works for
                    # text parts" when response contains thought parts
                    print(f"  ℹ️ response.text raised ValueError (thinking model?): {ve}")
                    # Fall through to manual extraction below
                except Exception as text_err:
                    print(f"  ⚠️ response.text raised {type(text_err).__name__}: {text_err}")
                
                if text is None:
                    # Extract text manually from candidates, skipping thought parts
                    try:
                        candidates = response.candidates
                        if candidates and len(candidates) > 0:
                            content = candidates[0].content
                            if content and content.parts:
                                text_parts = []
                                for p in content.parts:
                                    # Skip thinking/thought parts
                                    is_thought = getattr(p, 'thought', False)
                                    if is_thought:
                                        continue
                                    part_text = getattr(p, 'text', None)
                                    if part_text:
                                        text_parts.append(part_text)
                                text = "\n".join(text_parts) if text_parts else None
                                if text:
                                    print(f"  ℹ️ Extracted text from response parts ({len(text)} chars)")
                                else:
                                    # Debug: show what parts we got
                                    print(f"  ⚠️ {model_name}: {len(content.parts)} parts found but no text parts")
                                    for idx, p in enumerate(content.parts):
                                        pt = getattr(p, 'text', None)
                                        th = getattr(p, 'thought', None)
                                        print(f"       part[{idx}]: thought={th}, text_len={len(pt) if pt else 0}")
                            else:
                                fr = getattr(candidates[0], 'finish_reason', 'unknown')
                                print(f"  ⚠️ {model_name}: candidate has no content (finish_reason={fr})")
                        else:
                            print(f"  ⚠️ {model_name}: response has no candidates")
                    except Exception as parse_err:
                        print(f"  ⚠️ Could not parse response parts: {type(parse_err).__name__}: {parse_err}")
                        traceback.print_exc()
                        text = None
                
                if text:
                    print(f"  ✅ Success with {model_name} ({len(text)} chars)")
                    return text
                else:
                    print(f"  ⚠️ {model_name} returned empty/None text. Trying next model.")
                    break  # skip retries, try next model
            except errors.ServerError:
                print(f"  ⚠️ {model_name} busy (503). Retrying in 5s... (Attempt {attempt+1}/2)")
                time.sleep(5)
            except errors.ClientError as e:
                print(f"  ❌ {model_name} unavailable: {e}")
                break
    
    print("❌ All models failed. Please try again in a few minutes.")
    return None


def parse_character_bible(story_text: str) -> str:
    """Extract the character bible section from Gemini's output.
    Returns a string with all character descriptions for injection into prompts."""
    bible = ""
    # Find all CHARACTER/APPEARANCE/CLOTHING blocks
    char_blocks = re.findall(
        r'CHARACTER:\s*(.*?)\nAPPEARANCE:\s*(.*?)\nCLOTHING:\s*(.*?)(?=\nCHARACTER:|\n===|\nSCENE)',
        story_text, re.DOTALL
    )
    if char_blocks:
        parts = []
        for name, appearance, clothing in char_blocks:
            desc = f"{name.strip()}: {appearance.strip()}, {clothing.strip()}"
            parts.append(desc)
        bible = " | ".join(parts)
        print(f"  📋 Character Bible: {len(char_blocks)} characters extracted")
    else:
        print("  ⚠️ No CHARACTER BIBLE found in output")
    return bible


def parse_scenes(story_text: str) -> list[dict]:
    """Dynamically parse all scenes from Gemini's structured output.
    Also extracts character bible and injects it into prompts if not already present."""
    scenes = []
    
    # Extract character bible for consistency injection
    character_bible = parse_character_bible(story_text)
    
    scene_numbers = sorted(set(int(m) for m in re.findall(r'SCENE\s+(\d+):', story_text)))
    
    if not scene_numbers:
        print("⚠️ Could not find any SCENE markers in Gemini output.")
        return scenes
    
    print(f"  📋 Found {len(scene_numbers)} scenes in Gemini output")
    
    for num in scene_numbers:
        scene = {"scene_num": num, "story_text": "", "image_prompt": "", "video_prompt": "", "audio_prompt": ""}
        
        scene_match = re.search(
            rf'SCENE\s+{num}:\s*(.*?)(?=PROMPT\s+{num}:)',
            story_text, re.DOTALL
        )
        if scene_match:
            scene["story_text"] = scene_match.group(1).strip()
        
        prompt_match = re.search(
            rf'PROMPT\s+{num}:\s*(.*?)(?=VIDEO_PROMPT\s+{num}:)',
            story_text, re.DOTALL
        )
        if prompt_match:
            scene["image_prompt"] = prompt_match.group(1).strip()
        
        # VIDEO_PROMPT ends at AUDIO_PROMPT (if present) or next SCENE
        video_match = re.search(
            rf'VIDEO_PROMPT\s+{num}:\s*(.*?)(?=AUDIO_PROMPT\s+{num}:|SCENE\s+\d+:|$)',
            story_text, re.DOTALL
        )
        if video_match:
            scene["video_prompt"] = video_match.group(1).strip()
        
        # AUDIO_PROMPT ends at next SCENE or end of text
        audio_match = re.search(
            rf'AUDIO_PROMPT\s+{num}:\s*(.*?)(?=SCENE\s+\d+:|$)',
            story_text, re.DOTALL
        )
        audio_cues = []
        if audio_match:
            scene["audio_prompt_text"] = audio_match.group(1).strip()
            # Extract character: role, text: line
            for line_match in re.finditer(r'character:\s*([^,]+),\s*text:\s*(.+)', scene["audio_prompt_text"], re.IGNORECASE):
                role = line_match.group(1).strip()
                text = line_match.group(2).strip()
                # Clean up quotes if present
                text = re.sub(r'^["\']|["\']$', '', text)
                audio_cues.append({"character": role, "text": text})
                
        scene["audio_prompts"] = audio_cues
        
        scenes.append(scene)
        print(f"    Scene {num}: ✓ text({len(scene['story_text'])}ch) | "
              f"img_prompt({len(scene['image_prompt'])}ch) | "
              f"vid_prompt({len(scene['video_prompt'])}ch) | "
              f"audio_cues({len(scene['audio_prompts'])})")
              
    # Failsafe: if audio_prompts are empty for all scenes, use fallback
    all_audio_empty = all(len(s.get("audio_prompts", [])) == 0 for s in scenes)
    if all_audio_empty and scenes:
        print("⚠️ No structured audio prompts found. Running fallback extraction...")
        fallback_audio = fallback_extract_audio(story_text)
        if fallback_audio:
            for s in scenes:
                s["audio_prompts"] = fallback_audio.get(str(s["scene_num"]), [])
                print(f"    Fallback Scene {s['scene_num']}: added {len(s['audio_prompts'])} audio cues")
    
    return scenes

def fallback_extract_audio(story_text: str) -> dict:
    """Fallback method to extract narration and dialogue if primary extraction fails."""
    try:
        prompt = f"""Extract narration and dialogue for each scene from this story text.
Format your response exactly as JSON where keys are scene numbers (as strings) and values are arrays of objects with 'character' and 'text'.
The 'character' MUST be one of: 'narrator', 'boy_hero', 'girl', or 'old_man'.
CRITICAL: The dialogue/narration for EACH scene MUST be very short (under 15 words total) to fit into a 10-second video clip!

Story:
{story_text}

Example output:
{{
  "1": [
    {{"character": "narrator", "text": "Once upon a time..."}},
    {{"character": "boy_hero", "text": "Let's go!"}}
  ],
  "2": [
    {{"character": "narrator", "text": "They walked far..."}}
  ]
}}
"""
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json"
            )
        )
        import json
        return json.loads(response.text)
    except Exception as e:
        print(f"❌ Fallback audio extraction failed: {e}")
        return {}


def generate_scene_image(
    scene_num: int, 
    image_prompt: str, 
    save_dir: str = None,
    character_bible: str = "",
    character_seed: int = 42
) -> bytes | None:
    """Router for image generation backend."""
    if IMAGE_BACKEND == "flux":
        import modal
        try:
            print(f"🎨 Routing scene {scene_num} to FLUX.1-dev Modal backend...")
            flux_func = modal.Function.from_name("tale-toons-flux", "generate_scene_image_flux")
            image_bytes = flux_func.remote(
                visual_description=image_prompt,
                character_bible=character_bible,
                scene_number=scene_num,
                character_seed=character_seed
            )
            
            if image_bytes and save_dir:
                scene_path = os.path.join(save_dir, f"scene_{scene_num}.png")
                with open(scene_path, "wb") as f:
                    f.write(image_bytes)
                print(f"✅ FLUX Image saved: {scene_path}")
            return image_bytes
        except Exception as e:
            print(f"❌ FLUX generation failed for scene {scene_num}: {e}")
            return None
    else:
        return generate_scene_image_imagen(scene_num, image_prompt, save_dir)

def generate_scene_images_bulk(
    scenes: list[dict], 
    save_dir: str = None,
    character_bible: str = "",
    character_seed: int = 42
) -> list[bytes | None]:
    """Router for bulk parallel image generation backend."""
    if IMAGE_BACKEND == "flux":
        import modal
        try:
            print(f"🎨 Routing {len(scenes)} scenes to FLUX.1-dev Modal backend using starmap...")
            flux_func = modal.Function.from_name("tale-toons-flux", "generate_scene_image_flux")
            
            tasks = [
                (
                    s["image_prompt"],
                    character_bible,
                    s["scene_num"],
                    character_seed
                ) for s in scenes
            ]
            
            results = list(flux_func.starmap(tasks, return_exceptions=True))
            
            final_results = []
            for scene, image_bytes in zip(scenes, results):
                if isinstance(image_bytes, Exception) or not image_bytes:
                    print(f"❌ FLUX generation failed for scene {scene['scene_num']}: {image_bytes}")
                    final_results.append(None)
                else:
                    if save_dir:
                        scene_path = os.path.join(save_dir, f"scene_{scene['scene_num']}.png")
                        with open(scene_path, "wb") as f:
                            f.write(image_bytes)
                        print(f"✅ FLUX Image saved: {scene_path}")
                    final_results.append(image_bytes)
            
            return final_results
        except Exception as e:
            print(f"❌ FLUX bulk generation failed: {e}")
            return [None] * len(scenes)
    else:
        import concurrent.futures
        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            def process(s):
                return generate_scene_image_imagen(s["scene_num"], s["image_prompt"], save_dir)
            results = list(executor.map(process, scenes))
        return results

def extract_character_bible(story_text: str) -> str:
    """Extract the character bible section from the raw story text."""
    import re
    match = re.search(r'CHARACTER BIBLE:(.*?)(?=SCENE 1:|$)', story_text, re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    # Fallback: try to find any character descriptions
    match2 = re.search(r'(Character \d+:.*?)(?=SCENE 1:|$)', story_text, re.DOTALL | re.IGNORECASE)
    if match2:
        return match2.group(1).strip()
    return ""

def generate_scene_image_imagen(scene_num: int, image_prompt: str, save_dir: str = None) -> bytes | None:
    """Generate an image for a scene using Imagen 4.0.
    
    Returns image bytes. Optionally saves to disk if save_dir is provided.
    The prompt should already contain full character descriptions from the Character Bible.
    """
    print(f"🎨 Generating Image for Scene {scene_num}...")
    
    # The Gemini prompt already includes character descriptions in the image prompt,
    # but we still add the style prefix for consistency
    full_prompt = f"Digital 3D animated cartoon illustration, non-photorealistic, stylized Pixar animation style, children's storybook illustration, vibrant colors, soft lighting, {image_prompt}"
    
    # Sanitize: replace child-triggering words with animation-safe alternatives
    # Google Imagen blocks prompts referencing realistic children
    full_prompt = re.sub(r'\b(children|child)\b', 'young animated characters', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(little girl|young girl)\b', 'small animated female character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(little boy|young boy)\b', 'small animated male character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(kid|kids)\b', 'young animated characters', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(baby|toddler|infant)\b', 'tiny animated character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(boy)\b', 'animated male character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(girl)\b', 'animated female character', full_prompt, flags=re.IGNORECASE)
    
    print(f"  📝 Prompt ({len(full_prompt)}ch): {full_prompt[:150]}...")
    
    # Imagen models confirmed available via API test
    imagen_models = [
        "imagen-4.0-generate-001",
        "imagen-4.0-fast-generate-001",
    ]

    for model_name in imagen_models:
        print(f"  🖼️ Trying image model: {model_name}...")
        for attempt in range(3):
            try:
                response = client.models.generate_images(
                    model=model_name,
                    prompt=full_prompt,
                    config=types.GenerateImagesConfig(
                        number_of_images=1,
                        aspect_ratio="16:9",
                        output_mime_type="image/png"
                    )
                )

                if not response.generated_images:
                    print(f"  ⚠️ {model_name} returned no images (possibly content filtered). Trying next model.")
                    break

                image_bytes = response.generated_images[0].image.image_bytes

                if save_dir:
                    os.makedirs(save_dir, exist_ok=True)
                    save_path = os.path.join(save_dir, f"scene_{scene_num}.png")
                    img = Image.open(io.BytesIO(image_bytes))
                    img.save(save_path)
                    print(f"  ✅ Saved scene_{scene_num}.png ({len(image_bytes) / 1024:.0f} KB) via {model_name}")
                else:
                    print(f"  ✅ Generated scene_{scene_num} image ({len(image_bytes) / 1024:.0f} KB) via {model_name}")

                return image_bytes

            except errors.ServerError:
                print(f"  ⚠️ {model_name} busy (503). Retrying in 5s... (Attempt {attempt+1}/3)")
                time.sleep(5)
            except errors.ClientError as e:
                print(f"  ❌ {model_name} client error: {e}")
                traceback.print_exc()
                break  # Try next model
            except Exception as e:
                print(f"  ❌ Image generation failed for Scene {scene_num} with {model_name}: {e}")
                traceback.print_exc()
                break  # Try next model

    print(f"  ❌ All image models exhausted for Scene {scene_num}")
    return None

def generate_story_continuation(
    previous_raw_text: str,
    continuation_prompt: str,
    episode_number: int = 2,
    tone: str = "",
    age_group: str = ""
) -> str | None:
    """Generate a continuation/next episode of an existing story.
    
    Reuses the CHARACTER BIBLE from the previous episode so characters
    and visual style remain consistent. Only the plot changes based on
    the user's new continuation prompt.
    """
    print(f"📖 Generating story continuation (Episode {episode_number})...")
    
    # Extract character bible from the previous story
    character_bible = parse_character_bible(previous_raw_text)
    
    tone_instruction = f"\nThe story tone should be: {tone}." if tone else ""
    age_instruction = f"\nTarget age group: {age_group}." if age_group else ""
    
    prompt = f"""You are continuing an ongoing children's story series. This is EPISODE {episode_number}.

=== EXISTING CHARACTER BIBLE (YOU MUST REUSE EXACTLY) ===
{character_bible if character_bible else "Extract characters from the previous episode below."}

=== PREVIOUS EPISODE'S STORY ===
{previous_raw_text}

=== NEW EPISODE DIRECTION ===
The user wants the next episode to be about: {continuation_prompt}
{tone_instruction}{age_instruction}

CRITICAL INSTRUCTION: The story MUST be moral-based. 
It MUST include a clear, positive moral lesson naturally woven into the narrative.
The FINAL scene MUST conclude by reinforcing this moral lesson in a heartwarming way.

IMPORTANT RULES FOR CONTINUATION:
1. You MUST use the EXACT SAME characters with the EXACT SAME appearance, clothing, AND voice descriptions from the Character Bible above. Do NOT change any character's look or voice.
2. The world/setting should feel like the same universe as the previous episode.
3. The story should feel like a natural sequel — characters can reference previous events briefly.
4. Generate a NEW story arc based on the user's continuation prompt above.

You MUST follow this EXACT format:

=== STEP 1: CHARACTER BIBLE ===
(Copy the EXACT same character bible from above — do NOT modify appearances, clothing, or voice)

CHARACTER: [Name]
APPEARANCE: [EXACT same description as before]
CLOTHING: [EXACT same description as before]
VOICE: [EXACT same voice description as before]

=== STEP 2: SCENES ===
Create 4-6 scenes. For EACH scene, format EXACTLY like this:

SCENE 1: [Short 2-sentence story text for narration]
PROMPT 1: [Detailed image prompt. You MUST repeat the FULL character appearance and clothing description from the Character Bible for EVERY character in this scene. Include: 3D Pixar animation style, specific background environment, lighting, colors, character poses, camera angle.]
VIDEO_PROMPT 1: [Cinematic motion prompt for a 10-second video. Start with "Animated scene of" and describe: the exact same characters with their full appearance descriptions, what they are doing (specific movements), camera motion, environmental animation, lighting changes.]
AUDIO_PROMPT 1: [Complete audio description for this scene. You MUST include ALL of the following:
- NARRATION/DIALOGUE: For every spoken line, format exactly as:
  character: [role], text: [exact spoken line]
  (Where [role] MUST be one of: 'narrator', 'boy_hero', 'girl', or 'old_man'. The 'narrator' role should speak the scene text.)
- AMBIENT: Environmental/background sounds (e.g. birds chirping, gentle stream flowing, leaves rustling in wind)
- MUSIC: Background music mood and instruments (e.g. soft whimsical piano melody, gentle orchestral strings)
- SFX: Specific sound effects synced to actions (e.g. door creaking open, magical sparkle whoosh)]

SCENE 2: ...
PROMPT 2: ...
VIDEO_PROMPT 2: ...
AUDIO_PROMPT 2: ...

...continue for all scenes...

CRITICAL RULES:
- EVERY image prompt MUST include the FULL character appearance+clothing description (copy from Character Bible). Never just say a character name.
- ALL scenes must use "3D Pixar animation style" for visual consistency.
- Each VIDEO_PROMPT must describe specific MOTION.
- Each AUDIO_PROMPT MUST include narration voiceover of the scene text, character dialogue lines with voice descriptions, ambient sounds, background music mood, and sound effects.
- Each SCENE text should be 2 sentences suitable for voiceover.
- Number scenes sequentially starting from 1.
- The story MUST teach a positive moral lesson.
- NEVER use words like 'child', 'children', 'boy', 'girl', 'kid', 'baby', 'toddler' in image or video prompts. Always use 'animated character', 'cartoon figure', 'young animated hero' etc.
"""
    
    models_to_try = [
        "gemini-2.5-flash-lite",
        "gemini-2.5-flash",
        "gemini-flash-latest",
        "gemini-2.5-pro",
    ]
    
    for model_name in models_to_try:
        print(f"  Trying model: {model_name}...")
        for attempt in range(2):
            try:
                response = client.models.generate_content(
                    model=model_name, 
                    contents=prompt
                )
                
                prompt_feedback = getattr(response, 'prompt_feedback', None)
                if prompt_feedback:
                    block_reason = getattr(prompt_feedback, 'block_reason', None)
                    if block_reason:
                        print(f"  ⚠️ {model_name}: prompt BLOCKED! reason={block_reason}")
                        break
                
                text = None
                try:
                    text = response.text
                except ValueError as ve:
                    print(f"  ℹ️ response.text raised ValueError (thinking model?): {ve}")
                except Exception as text_err:
                    print(f"  ⚠️ response.text raised {type(text_err).__name__}: {text_err}")
                
                if text is None:
                    try:
                        candidates = response.candidates
                        if candidates and len(candidates) > 0:
                            content = candidates[0].content
                            if content and content.parts:
                                text_parts = []
                                for p in content.parts:
                                    is_thought = getattr(p, 'thought', False)
                                    if is_thought:
                                        continue
                                    part_text = getattr(p, 'text', None)
                                    if part_text:
                                        text_parts.append(part_text)
                                text = "\n".join(text_parts) if text_parts else None
                    except Exception as parse_err:
                        print(f"  ⚠️ Could not parse response parts: {type(parse_err).__name__}: {parse_err}")
                        text = None
                
                if text:
                    print(f"  ✅ Continuation success with {model_name} ({len(text)} chars)")
                    return text
                else:
                    print(f"  ⚠️ {model_name} returned empty/None text. Trying next model.")
                    break
            except errors.ServerError:
                print(f"  ⚠️ {model_name} busy (503). Retrying in 5s... (Attempt {attempt+1}/2)")
                time.sleep(5)
            except errors.ClientError as e:
                print(f"  ❌ {model_name} unavailable: {e}")
                break
    
    print("❌ All models failed for continuation. Please try again.")
    return None


def generate_educational_summary(story_text: str) -> dict | None:
    """Generate a brief moral lesson and learning outcome from a story."""
    try:
        prompt = f"""Based on the following children's story, extract a brief Key Moral Lesson (1 sentence) and Learning Outcomes (1-2 sentences).
Format your response exactly as JSON:
{{
  "moralLesson": "...",
  "educationalSummary": "..."
}}

Story:
{story_text}"""
        
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json"
            )
        )
        
        import json
        return json.loads(response.text)
    except Exception as e:
        print(f"❌ Error generating summary: {e}")
        return None

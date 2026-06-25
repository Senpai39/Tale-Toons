"""Test script to check what Gemini/Imagen models are available with your API key."""
import os
import sys

# Fix Windows encoding
if sys.platform == "win32":
    os.environ["PYTHONUTF8"] = "1"
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

from dotenv import load_dotenv

# Load .env from parent directory
dotenv_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
load_dotenv(dotenv_path)

from google import genai
from google.genai import types

API_KEY = os.environ.get("GEMINI_API_KEY", "")
print(f"API Key: {API_KEY[:10]}...{API_KEY[-4:]}")
print()

client = genai.Client(api_key=API_KEY, http_options={'api_version': 'v1beta'})

# ==================== LIST ALL MODELS ====================
print("=" * 60)
print("LISTING ALL AVAILABLE MODELS")
print("=" * 60)

try:
    models = client.models.list()
    text_models = []
    image_models = []
    
    for model in models:
        name = model.name
        desc = getattr(model, 'description', '') or ''
        methods = getattr(model, 'supported_generation_methods', []) or []
        
        if 'imagen' in name.lower() or 'image' in desc.lower():
            image_models.append((name, desc[:80], methods))
        elif 'gemini' in name.lower():
            text_models.append((name, desc[:80], methods))
    
    print(f"\n📝 TEXT MODELS (Gemini): {len(text_models)} found")
    print("-" * 50)
    for name, desc, methods in sorted(text_models):
        print(f"  {name}")
    
    print(f"\n🖼️  IMAGE MODELS (Imagen): {len(image_models)} found")
    print("-" * 50)
    for name, desc, methods in sorted(image_models):
        print(f"  {name}")
        
except Exception as e:
    print(f"❌ Failed to list models: {e}")
    import traceback
    traceback.print_exc()

# ==================== TEST TEXT GENERATION ====================
print("\n" + "=" * 60)
print("TESTING TEXT GENERATION")
print("=" * 60)

test_text_models = [
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-pro",
]

for model_name in test_text_models:
    try:
        response = client.models.generate_content(
            model=model_name,
            contents="Say hello in one word."
        )
        print(f"  ✅ {model_name}: {response.text.strip()[:50]}")
    except Exception as e:
        print(f"  ❌ {model_name}: {e}")

# ==================== TEST IMAGE GENERATION ====================
print("\n" + "=" * 60)
print("TESTING IMAGE GENERATION")
print("=" * 60)

test_image_models = [
    "imagen-4.0-generate-001",
    "imagen-3.0-generate-001",
    "imagen-3.0-fast-generate-001",
]

for model_name in test_image_models:
    try:
        print(f"  🔄 Testing {model_name}...")
        response = client.models.generate_images(
            model=model_name,
            prompt="A cute cartoon panda sitting in a forest, 3D Pixar animation style",
            config=types.GenerateImagesConfig(
                number_of_images=1,
                aspect_ratio="16:9",
                output_mime_type="image/png"
            )
        )
        if response.generated_images:
            img_bytes = response.generated_images[0].image.image_bytes
            print(f"  ✅ {model_name}: SUCCESS ({len(img_bytes) / 1024:.0f} KB)")
        else:
            print(f"  ⚠️ {model_name}: No images returned (content filter?)")
    except Exception as e:
        print(f"  ❌ {model_name}: {e}")

# ==================== TEST STORY PARSE (dry run) ====================
print("\n" + "=" * 60)
print("TESTING FULL STORY PIPELINE (text only)")
print("=" * 60)

try:
    from generate import generate_story, parse_scenes
    
    story_text = generate_story("a brave little cat", tone="happy", age_group="6-8")
    if story_text:
        print(f"  ✅ Story generated: {len(story_text)} chars")
        scenes = parse_scenes(story_text)
        if scenes:
            print(f"  ✅ Parsed {len(scenes)} scenes")
            for s in scenes:
                print(f"     Scene {s['scene_num']}: text={len(s['story_text'])}ch, img_prompt={len(s['image_prompt'])}ch, vid_prompt={len(s['video_prompt'])}ch")
        else:
            print(f"  ❌ parse_scenes returned empty!")
            print(f"  📄 Raw story text (first 500 chars):\n{story_text[:500]}")
    else:
        print(f"  ❌ generate_story returned None")
except Exception as e:
    print(f"  ❌ Pipeline error: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 60)
print("DONE")
print("=" * 60)

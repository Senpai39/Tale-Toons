"""Debug script to inspect the raw Gemini response object."""
import os, sys
if sys.platform == "win32":
    os.environ["PYTHONUTF8"] = "1"
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

from dotenv import load_dotenv
dotenv_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
load_dotenv(dotenv_path)

from google import genai
from google.genai import types

API_KEY = os.environ.get("GEMINI_API_KEY", "")
client = genai.Client(api_key=API_KEY, http_options={'api_version': 'v1beta'})

prompt = "Write a short 2-sentence children's story about two pandas in a forest."

for model_name in ["gemini-2.5-flash-lite", "gemini-2.5-flash"]:
    print(f"\n{'='*60}")
    print(f"MODEL: {model_name}")
    print(f"{'='*60}")
    
    try:
        response = client.models.generate_content(
            model=model_name,
            contents=prompt
        )
        
        # Inspect response object
        print(f"\ntype(response) = {type(response)}")
        print(f"dir(response) = {[a for a in dir(response) if not a.startswith('_')]}")
        
        # Check .text
        print(f"\n--- response.text ---")
        try:
            t = response.text
            print(f"  type: {type(t)}")
            print(f"  value: {repr(t[:200]) if t else t}")
        except Exception as e:
            print(f"  EXCEPTION: {type(e).__name__}: {e}")
        
        # Check .candidates
        print(f"\n--- response.candidates ---")
        candidates = response.candidates
        print(f"  type: {type(candidates)}")
        print(f"  value: {candidates}")
        
        if candidates:
            print(f"  len: {len(candidates)}")
            for i, c in enumerate(candidates):
                print(f"\n  --- candidate[{i}] ---")
                print(f"    type: {type(c)}")
                print(f"    attrs: {[a for a in dir(c) if not a.startswith('_')]}")
                
                if hasattr(c, 'content'):
                    content = c.content
                    print(f"    content type: {type(content)}")
                    if content and hasattr(content, 'parts'):
                        parts = content.parts
                        print(f"    parts type: {type(parts)}, len: {len(parts) if parts else 0}")
                        if parts:
                            for j, p in enumerate(parts):
                                print(f"      part[{j}] type: {type(p)}")
                                print(f"      part[{j}] attrs: {[a for a in dir(p) if not a.startswith('_')]}")
                                if hasattr(p, 'text'):
                                    print(f"      part[{j}].text = {repr(p.text[:200]) if p.text else p.text}")
                                if hasattr(p, 'thought'):
                                    print(f"      part[{j}].thought = {p.thought}")
                    else:
                        print(f"    content.parts = {content.parts if content else 'N/A'}")
                
                if hasattr(c, 'finish_reason'):
                    print(f"    finish_reason: {c.finish_reason}")
        
    except Exception as e:
        print(f"EXCEPTION: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()

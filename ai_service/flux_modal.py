"""
FLUX.1-dev Image Generation on Modal
Deploy: modal deploy ai_service/flux_modal.py
"""
import os
import modal
import io

# Setup the Modal Image for FLUX
flux_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "torch>=2.5.0",
        "torchvision",
        "diffusers>=0.30.0",
        "transformers>=4.43.0",
        "accelerate>=0.33.0",
        "sentencepiece",
        "protobuf",
        "safetensors",
        "huggingface_hub[hf_transfer]",
        "Pillow",
        "fastapi[standard]",
    )
    .env({"HF_HUB_ENABLE_HF_TRANSFER": "1"})  # faster HF downloads
)

app = modal.App("tale-toons-flux", image=flux_image)
volume = modal.Volume.from_name("flux-model-cache", create_if_missing=True)

try:
    _hf_secret = modal.Secret.from_name("huggingface-secret")
except:
    _hf_secret = modal.Secret.from_dict({"HF_TOKEN": os.environ.get("HF_TOKEN", "")})

from pathlib import Path
VOLUME_PATH = Path("/model-cache")
MODEL_DIR   = VOLUME_PATH / "FLUX.1-dev"

@app.cls(
    gpu="A100-80GB",
    timeout=600,
    max_containers=5,
    volumes={VOLUME_PATH: volume},
    secrets=[_hf_secret]
)
class FluxModel:
    @modal.enter()
    def setup(self):
        import torch
        from diffusers import FluxPipeline
        
        print("Loading FLUX.1-dev model from cache...")
        self.pipe = FluxPipeline.from_pretrained(
            str(MODEL_DIR),
            torch_dtype=torch.bfloat16,
        )
        self.pipe.enable_model_cpu_offload() 
        print("FLUX.1-dev model loaded successfully.")

    @modal.method()
    def generate(self, prompt: str, seed: int) -> bytes:
        import torch
        print(f"🎨 Generating with FLUX. Seed: {seed}")
        generator = torch.Generator(device="cuda" if torch.cuda.is_available() else "cpu").manual_seed(seed)
        
        # 16:9 ratio for story videos
        image = self.pipe(
            prompt,
            output_type="pil",
            num_inference_steps=25,
            generator=generator,
            guidance_scale=3.5,
            width=1344,
            height=768
        ).images[0]
        
        img_byte_arr = io.BytesIO()
        image.save(img_byte_arr, format='PNG')
        return img_byte_arr.getvalue()

@app.function(
    volumes={VOLUME_PATH: volume},
    secrets=[_hf_secret]
)
def generate_scene_image_flux(visual_description: str, character_bible: str, scene_number: int, character_seed: int) -> bytes:
    """Wrapper function to invoke FLUX on Modal."""
    full_prompt = (
        "Digital 3D animated cartoon illustration, non-photorealistic, stylized Pixar animation style, "
        "children's storybook illustration, vibrant colors, soft lighting. "
        f"{visual_description} "
        f"Characters MUST precisely match these descriptions: {character_bible}"
    )
    
    # Clean up restricted terms just in case, though FLUX is more lenient than Imagen
    import re
    full_prompt = re.sub(r'\b(children|child)\b', 'young animated characters', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(little girl|young girl)\b', 'small animated female character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(little boy|young boy)\b', 'small animated male character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(kid|kids)\b', 'young animated characters', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(baby|toddler|infant)\b', 'tiny animated character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(boy)\b', 'animated male character', full_prompt, flags=re.IGNORECASE)
    full_prompt = re.sub(r'\b(girl)\b', 'animated female character', full_prompt, flags=re.IGNORECASE)
    
    model = FluxModel()
    return model.generate.remote(full_prompt, character_seed)

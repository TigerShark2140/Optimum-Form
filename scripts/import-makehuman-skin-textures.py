#!/usr/bin/env python3
"""Import a curated, licence-checked set of MakeHuman CC0 skin maps.

The importer runs only in GitHub Actions. The resulting WebP maps are bundled
inside Optimum 3D Editor; the app never requests these sources at runtime.
"""
from __future__ import annotations

import hashlib
import io
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "optimum-3d-editor" / "assets" / "skin-textures"
HACKFEST_REPO = "Hackfest-X-Saividya/neural-nexus-t1-11"
HACKFEST_SHA = "2225ef520715773cce5d7ec58fe9d96b7f74e325"
SYSTEM_REPO = "NitroxNova/hz_import_environment"
SYSTEM_SHA = "53864e98a3e8f4c732557c09c4c35ce828f5f08c"

COMMUNITY = {
    "male": [
        "jartur69_middleage_slavic_male_with_genitals_and_beard",
        "jartur69_old_slavic_male_with_genitals_and_beard",
        "ken1138_caucasian_male_tattooed_skin",
        "mindfront_aksel_skin",
        "mindfront_skin_male_african_middleage",
        "onlytheghosts_old_eurasian_male",
        "rehmanpolanski_skin_viking_tattoos",
        "toigo_light_skin_male_bronze",
        "toigo_light_skin_male_freckles",
        "toigo_light_skin_male_ginger",
        "toigo_light_skin_male_with_goth_makeup",
    ],
    "female": [
        "bobby_03_young_female_hairless",
        "callharvey3d_midtoned_female",
        "cutoff3d_indian_female_enhanced",
        "cutoff3d_indian_female_skin",
        "flower-angel_red_head_skin",
        "nyloseth_zoeyskin",
        "onlytheghosts_middle_aged_eurasian_female",
        "onlytheghosts_old_eurasian_female",
        "saltycowdawg_genuine_caucasian_female_with_genitals",
        "skalldyrssuppe_creamy_female",
        "spreadcore_alana_caucasian_female_with_genitals_skin",
    ],
}
SYSTEM = {
    "male": [
        "middleage_african_male", "middleage_asian_male", "middleage_caucasian_male",
        "old_african_male", "old_asian_male", "old_caucasian_male",
        "young_african_male", "young_asian_male", "young_caucasian_male",
    ],
    "female": [
        "middleage_african_female", "middleage_asian_female", "middleage_caucasian_female",
        "old_african_female", "old_asian_female", "old_caucasian_female",
        "young_african_female", "young_asian_female", "young_caucasian_female",
    ],
}


def raw_url(repo: str, sha: str, path: str) -> str:
    encoded = urllib.parse.quote(path, safe="/")
    return f"https://raw.githubusercontent.com/{repo}/{sha}/{encoded}"


def get_bytes(repo: str, sha: str, path: str) -> bytes:
    url = raw_url(repo, sha, path)
    request = urllib.request.Request(url, headers={"User-Agent": "OptimumSkinAssetImporter/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read()
    if not data:
        raise RuntimeError(f"Empty download: {url}")
    return data


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def parse_texture(material_text: str) -> str:
    match = re.search(r"^diffuseTexture\s+(.+?)\s*$", material_text, re.MULTILINE)
    if not match:
        raise RuntimeError("Material has no diffuseTexture entry")
    texture = match.group(1).strip().replace("\\", "/")
    if texture.startswith("/") or ".." in Path(texture).parts:
        raise RuntimeError(f"Unsafe texture path: {texture}")
    return texture


def convert_webp(data: bytes, destination: Path) -> tuple[int, int]:
    with Image.open(io.BytesIO(data)) as opened:
        image = ImageOps.exif_transpose(opened)
        image.load()
        if image.width < 1024 or image.height < 1024:
            raise RuntimeError(f"Texture resolution is too small: {image.size}")
        if max(image.size) > 2048:
            scale = 2048 / max(image.size)
            size = (round(image.width * scale), round(image.height * scale))
            image = image.resize(size, Image.Resampling.LANCZOS)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        destination.parent.mkdir(parents=True, exist_ok=True)
        image.save(destination, "WEBP", quality=90, method=6)
        return image.size


def community_manifest(sex: str) -> tuple[dict, str]:
    pack = "skins02" if sex == "male" else "skins01"
    folder = "MALE SKIN'" if sex == "male" else "FEMALE SKIN"
    path = f"assets/models/{folder}/packs/{pack}.json"
    manifest = json.loads(get_bytes(HACKFEST_REPO, HACKFEST_SHA, path))
    return manifest, folder


def add_skin(sex: str, name: str, kind: str, records: list[dict]) -> None:
    if kind == "community":
        pack_manifest, folder = community_manifest(sex)
        entry = pack_manifest.get(name)
        if not entry or entry.get("license") != "CC0" or entry.get("type") != "skin":
            raise RuntimeError(f"Community asset is not verified CC0: {sex}/{name}")
        source_repo, source_sha = HACKFEST_REPO, HACKFEST_SHA
        base = f"assets/models/{folder}/skins/{name}"
        author = entry.get("author", "Unknown")
        original_source = entry.get("source", "")
        pack = "MakeHuman skins02 (male)" if sex == "male" else "MakeHuman skins01 (female)"
        license_note = "CC0, confirmed in the source pack manifest and official MakeHuman asset-pack catalogue"
    else:
        source_repo, source_sha = SYSTEM_REPO, SYSTEM_SHA
        base = f"data/input/equipment/body/Default/{name}"
        author = "MakeHuman team"
        original_source = "https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html"
        pack = "MakeHuman system assets"
        license_note = "CC0, confirmed by the source material header and official MakeHuman system-assets catalogue"

    material_path = f"{base}/{name}.mhmat"
    material_data = get_bytes(source_repo, source_sha, material_path)
    material_text = material_data.decode("utf-8")
    if kind == "system" and "explicitly released as cc0 in september 2020" not in material_text.lower():
        raise RuntimeError(f"System material lacks its CC0 header: {name}")
    diffuse_name = parse_texture(material_text)
    diffuse_path = f"{base}/{diffuse_name}"
    original = get_bytes(source_repo, source_sha, diffuse_path)

    asset_id = f"{sex}-{name}"
    output_path = OUT / sex / f"{asset_id}.webp"
    dimensions = convert_webp(original, output_path)
    output_bytes = output_path.read_bytes()
    records.append({
        "id": asset_id,
        "label": name.replace("_", " ").replace("-", " ").title(),
        "sex": sex,
        "path": f"assets/skin-textures/{sex}/{asset_id}.webp",
        "source_pack": pack,
        "source_asset": name,
        "source_author": author,
        "license": "CC0",
        "license_evidence": license_note,
        "original_source": original_source,
        "source_repository": source_repo,
        "source_commit": source_sha,
        "source_material_path": material_path,
        "source_texture_path": diffuse_path,
        "source_texture_sha256": sha256(original),
        "bundled_texture_sha256": sha256(output_bytes),
        "dimensions": list(dimensions),
        "format": "webp",
    })


def main() -> None:
    records: list[dict] = []
    for sex in ("male", "female"):
        for name in SYSTEM[sex]:
            add_skin(sex, name, "system", records)
        for name in COMMUNITY[sex]:
            add_skin(sex, name, "community", records)

    for sex in ("male", "female"):
        count = sum(1 for item in records if item["sex"] == sex)
        if count != 20:
            raise RuntimeError(f"Expected exactly 20 {sex} textures, found {count}")
    if len({item["id"] for item in records}) != 40:
        raise RuntimeError("Skin texture IDs are not unique")

    manifest = {
        "version": 1,
        "default": {"male": None, "female": None},
        "count": {"male": 20, "female": 20},
        "runtime": "All maps are bundled locally; no runtime network requests.",
        "initial_compatibility": "Approved MakeHuman-UV base male and female models only.",
        "textures": records,
    }
    manifest_path = OUT / "skin-textures.json"
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    readme = """# Optimum skin texture library

This directory contains 20 male and 20 female MakeHuman-compatible diffuse skin maps.
All selected source assets are CC0. Each entry in skin-textures.json records its
source pack, author, source commit, original map checksum, bundled checksum, and
licence evidence.

The images are bundled as 2048px-maximum WebP files for offline use. They are not
loaded from a remote service at runtime. The initial selector is intended only for
the approved Male and Female base models whose MakeHuman UV layout was verified;
alternate body models remain on their existing material until separately checked.

Sources:
- https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
- https://static.makehumancommunity.org/assets/assetpacks/skins02.html
- https://static.makehumancommunity.org/assets/assetpacks/skins01.html
"""
    (OUT / "README.md").write_text(readme, encoding="utf-8")
    print(f"Imported {len(records)} verified CC0 skin maps into {OUT}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Build deterministic PlanarLinkModelAnalysis portable and source archives, with no dependencies.

Usage (Python 3.10+): python3 tools/build_portable.py --output-dir ../plma-dist
Generated artifacts stay outside the public source repository.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import html
import json
import re
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
VERSION = "1.0.0"
STEM = "PlanarLinkModelAnalysis-VU1.0"
ZIP_DATE = (2026, 1, 1, 0, 0, 0)
DOCS_URL = "https://daydreamer2812.github.io/PlanarLinkModelAnalysis/docs/"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def resource(url: str, root: Path = ROOT) -> Path:
    parsed = urlsplit(url)
    if parsed.scheme or parsed.netloc or parsed.path.startswith("/"):
        raise ValueError(f"non-local dependency: {url!r}")
    target = (root / parsed.path).resolve()
    if not target.is_relative_to(ROOT) or not target.is_file():
        raise ValueError(f"dependency outside source tree or missing: {url!r}")
    return target


class Tags(HTMLParser):
    def __init__(self, source: str):
        super().__init__(convert_charrefs=False)
        self.tags: list[tuple[str, dict]] = []
        self.feed(source)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.tags.append((tag, dict(attrs)))


def safe_raw(source: str, tag: str) -> str:
    # Reject a raw-text terminator rather than rewriting JS semantics: the
    # current source has none. Also reject legacy script-escaped mode.
    if re.search(rf"</{tag}(?=[\s/>])", source, re.I):
        raise ValueError(f"embedded {tag} has a raw-text terminator")
    if tag == "script" and "<!--" in source:
        raise ValueError("embedded script has an HTML-comment opener")
    return source


def js_string(value: object) -> str:
    # A serialized string containing '</script>' or HTML comment openers
    # must not terminate the outer inline script. Escaping '<' is lossless.
    return json.dumps(value, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")


def make_portable() -> str:
    source = read(ROOT / "index.html")
    license_text = read(ROOT / "LICENSE")
    if "--" in license_text:
        raise ValueError("License text not safe to embed verbatim in an HTML comment")
    if not license_text.strip():
        raise ValueError("LICENSE is empty")
    scripts: dict[Path, str] = {}
    styles: list[Path] = []
    pattern = re.compile(r"<link\b[^>]*>|<script\b[^>]*>\s*</script\s*>", re.I)

    def inline(match: re.Match) -> str:
        tag, attrs = Tags(match.group()).tags[0]
        if tag == "link" and (attrs.get("rel") or "").lower() == "stylesheet":
            if set(attrs) != {"rel", "href"}:
                raise ValueError("unexpected stylesheet attributes; update packer")
            path = resource(attrs["href"])
            css = read(path)
            if re.search(r"@import\b|url\s*\(", css, re.I):
                raise ValueError(f"review external CSS dependencies in {path.name}")
            styles.append(path)
            return f'<style data-portable-source="{html.escape(path.relative_to(ROOT).as_posix())}">\n{safe_raw(css, "style")}\n</style>'
        if tag == "link" and (attrs.get("rel") or "").lower() == "icon":
            icon = resource(attrs["href"])
            if icon.suffix.lower() != ".svg":
                raise ValueError("packer requires a local SVG icon")
            encoded = base64.b64encode(icon.read_bytes()).decode("ascii")
            return f'<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,{encoded}">'
        if tag == "script" and "src" in attrs:
            if set(attrs) != {"src"}:
                raise ValueError("unexpected script attributes; update packer")
            path = resource(attrs["src"])
            if path in scripts:
                raise ValueError(f"duplicate classic script: {path.name}")
            id_ = f"gPortableScript{len(scripts)}"
            scripts[path] = id_
            return f'<script id="{id_}" data-portable-source="{html.escape(path.relative_to(ROOT).as_posix())}">\n{safe_raw(read(path), "script")}\n</script>'
        return match.group()

    packed = pattern.sub(inline, source)
    expected_scripts = [resource(a["src"]) for t, a in Tags(source).tags if t == "script" and a.get("src")]
    expected_styles = [resource(a["href"]) for t, a in Tags(source).tags if t == "link" and a.get("rel") == "stylesheet"]
    if list(scripts) != expected_scripts or styles != expected_styles:
        raise ValueError("did not preserve source script / stylesheet order")

    worker = read(ROOT / "src" / "solver-worker.js")
    call = re.search(r"\bimportScripts\(([^)]*)\);", worker)
    if not call or len(re.findall(r"\bimportScripts\s*\(", worker)) != 1:
        raise ValueError("worker imports must be a single static importScripts call")
    raw_imports = call.group(1)
    names = re.findall(r"""['"]([^'"]+)['"]""", raw_imports)
    if re.sub(r"""['"][^'"]+['"]|[\s,]+""", "", raw_imports):
        raise ValueError("worker imports must be static string paths")
    worker_paths = [resource(name, ROOT / "src") for name in names]
    if not worker_paths or any(p not in scripts for p in worker_paths):
        raise ValueError("every worker dependency must be a classic script in index.html")
    worker_ids = [scripts[p] for p in worker_paths]
    reference = read(ROOT / "reference" / "offset-slider-crank.html")
    # The worker reuses the main HTML's embedded script text: no duplicate
    # solver payload, no network, no dynamic evaluation on the UI thread.
    boot = (
        "<script id=\"gPortableBootstrap\">\n"
        "const gPortableSolverSource=()=>"
        + js_string(worker[:call.start()] + "\n;\n")
        + "+"
        + js_string(worker_ids)
        + ".map(id=>document.getElementById(id).textContent).join('\\n;\\n')+"
        + js_string("\n;\n" + worker[call.end():])
        + ";\nconst gPortableReferenceHTML="
        + js_string(reference)
        + ";\n</script>\n"
    )
    # Insert before the application's first script; dependencies are looked
    # up only on Run, after the entire page has loaded.
    first = packed.index('<script id="gPortableScript0"')
    packed = packed[:first] + boot + packed[first:]
    packed = packed.replace("<!doctype html>", "<!doctype html>\n<!--\n" + license_text.rstrip() + "\n-->\n", 1)
    for tag, attrs in Tags(packed).tags:
        if attrs.get("src") and not attrs["src"].startswith("data:"):
            raise ValueError(f"remaining external src on {tag}: {attrs['src']}")
        if attrs.get("href") and tag in {"link", "use"} and not attrs["href"].startswith(("#", "data:")):
            raise ValueError(f"remaining resource href on {tag}: {attrs['href']}")
    return packed


def source_files() -> dict[str, bytes]:
    """Explicit allowlist; never include .git, test kit, generated output or user data."""
    result: dict[str, bytes] = {}
    for name in (".nojekyll", "README.md", "LICENSE", "index.html", "styles.css",
                 "CHANGELOG.md", "CITATION.cff", "CONTRIBUTING.md", "SECURITY.md"):
        p = ROOT / name
        if p.is_file():
            result[name] = p.read_bytes()
    for folder, suffixes in (
        ("src", {".js"}), ("assets", {".css", ".svg"}),
        ("reference", {".html"}), ("docs", {".md", ".html", ".css", ".js", ".svg", ".json"}),
        ("tools", {".py", ".cjs"}),
    ):
        for p in sorted((ROOT / folder).rglob("*")):
            if p.is_file() and p.suffix in suffixes and p.resolve().is_relative_to(ROOT):
                result[p.relative_to(ROOT).as_posix()] = p.read_bytes()
    return result


def write_zip(path: Path, entries: dict[str, bytes]) -> None:
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, data in sorted(entries.items()):
            info = zipfile.ZipInfo(name, date_time=ZIP_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o100644 << 16)
            info.create_system = 3
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(output: Path, docs_url: str) -> list[Path]:
    if output.resolve().is_relative_to(ROOT):
        raise ValueError("choose an output directory outside the source repository")
    output.mkdir(parents=True, exist_ok=True)
    content = make_portable().encode("utf-8")
    standalone = output / (STEM + ".html")
    if urlsplit(docs_url).scheme != "https":
        raise ValueError("--docs-url must use HTTPS")
    standalone_content = content.replace(b'href="./docs/index.html"', f'href="{html.escape(docs_url, quote=True)}"'.encode())
    standalone.write_bytes(standalone_content)
    source = source_files()
    required = {"index.html", "LICENSE", "README.md", "tools/build_portable.py"}
    if not required <= source.keys():
        raise ValueError("missing source distribution files")
    # Single HTML is the complete runtime; docs/license are packaged separately.
    offline_md = f"""# PlanarLinkModelAnalysis {VERSION} — portable edition

1. Extract this ZIP to a folder.
2. Double-click `index.html` in a current desktop Chromium / Firefox browser.
3. Choose Examples, select a model, and click Run. No internet, installer,
   server, account, or package manager is required for the simulator itself.
4. Save assemblies as JSON and export plots directly from the workbench.

This distribution embeds the application, styles, and independent historical
slider-crank reference in one HTML file. It assembles the standard solver
worker from embedded source. If the browser does not allow Blob workers,
the same calculation runs in cooperative mode. The numerical method is
unchanged; file-origin browser policy can affect downloads or clipboard access.

Open docs/index.html for the full offline manual and see LICENSE for terms.
The source distribution
contains the editable modular code, reference page, manual and build tool.
Generated archives are not part of the Git repository.
"""
    portable = output / (STEM + "-portable.zip")
    portable_entries = {"index.html": content, "OFFLINE.md": offline_md.encode(), "LICENSE": source["LICENSE"]}
    portable_entries.update({k: v for k, v in source.items() if k.startswith("docs/")})
    write_zip(portable, portable_entries)
    source_zip = output / (STEM + "-source.zip")
    write_zip(source_zip, {f"{STEM}/{k}": v for k, v in source.items()})
    outputs = [standalone, portable, source_zip]
    manifest = output / "SHA256SUMS.txt"
    manifest.write_text("".join(f"{sha256(p)}  {p.name}\n" for p in outputs), encoding="ascii", newline="\n")
    return [*outputs, manifest]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--docs-url", default=DOCS_URL, help="HTTPS documentation link for standalone HTML")
    args = parser.parse_args()
    for file in build(args.output_dir.resolve(), args.docs_url):
        print(f"{file.name}\t{file.stat().st_size:,} bytes\t{sha256(file)}")

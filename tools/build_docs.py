#!/usr/bin/env python3
"""Build the self-contained documentation portal. Requires Pandoc at build time."""
from pathlib import Path
import html
import re
import subprocess
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / "docs"
GROUPS = [
    ("Tutorials", [
        ("guide/quickstart.md", "Getting started"),
        ("guide/robotics.md", "Robotics · serial and parallel"),
        ("guide/illustrated-modeling.md", "Illustrated modeling · 14 lessons"),
        ("guide/illustrated-analysis.md", "Illustrated analysis · 8 lessons"),
        ("guide/modeling.md", "Modeling bodies and joints"),
        ("guide/motion-and-loads.md", "Motion, loads and control"),
        ("guide/results.md", "Plots, traces and measurements"),
        ("guide/studies.md", "Studies and comparisons"),
        ("guide/troubleshooting.md", "Troubleshooting and shortcuts"),
    ]),
    ("Reference", [
        ("reference/model-format.md", "Model JSON format"),
        ("reference/solvers.md", "Numerical solvers"),
        ("reference/channels.md", "Result channels and units"),
        ("reference/examples.md", "Example catalog"),
        ("reference/brown-catalog.md", "507 Movements collection"),
        ("reference/architecture.md", "Source architecture"),
        ("reference/cli.md", "Headless execution"),
    ]),
]
PAGES = {p: (Path(p).stem, title) for _, group in GROUPS for p, title in group}

def esc(s): return html.escape(str(s), quote=True)

def render_body(rel):
    slug, title = PAGES[rel]
    source = DOC / rel
    content = subprocess.check_output(
        ["pandoc", "--from=markdown+pipe_tables+tex_math_dollars+tex_math_single_backslash+gfm_auto_identifiers", "--to=html5", "--mathml",
         "--id-prefix=" + slug + "-", "--wrap=none", str(source)], text=True, cwd=DOC
    )
    def link(match):
        attr, encoded = match.groups()
        val = html.unescape(encoded)
        url = urllib.parse.urlsplit(val)
        if url.scheme or url.netloc or val.startswith("//"):
            return match.group(0)
        if not url.path:
            fragment = url.fragment
            if fragment and not fragment.startswith(slug + "-"):
                return f'{attr}="#{esc(slug + "-" + fragment)}"'
            return match.group(0)
        absolute = (source.parent / urllib.parse.unquote(url.path)).resolve()
        try: relative = absolute.relative_to(DOC).as_posix()
        except ValueError: relative = None
        if relative in PAGES:
            target = PAGES[relative][0]
            fragment = ("-" + url.fragment) if url.fragment else ""
            return f'{attr}="#chapter-{esc(target)}"' if not fragment else f'{attr}="#{esc(target + fragment)}"'
        if absolute == DOC / "README.md":
            return f'{attr}="#overview"'
        if absolute.is_relative_to(ROOT):
            dest = "../" + absolute.relative_to(ROOT).as_posix()
            if url.fragment: dest += "#" + url.fragment
            if url.query: dest += "?" + url.query
            return f'{attr}="{esc(dest)}"'
        return match.group(0)
    content = re.sub(r'(href|src)="([^"]*)"', link, content)
    # Keep a stable, independently linkable chapter ID; subheadings retain namespaced IDs.
    return f'<article id="chapter-{slug}" data-chapter="{esc(title)}" tabindex="-1">\n<div class="eyebrow">Documentation / {esc(title)}</div>\n{content}\n<a class="back" href="#overview">↑ Documentation index</a>\n</article>'

CSS = """
:root{color-scheme:light;--ink:#24323b;--muted:#596c79;--side:#f3f6f7;--line:#d8e0e3;--accent:#116e70;--accent-light:#e0efee;scroll-padding-top:90px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:15px/1.68 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;color:var(--ink);background:#fff}a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}button,input{font:inherit}button{cursor:pointer}button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid #0f777c;outline-offset:3px}
.top{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:18px;min-height:64px;background:#26343c;color:#e9f3f3;padding:9px 26px;box-shadow:0 1px 2px #0002}.logo{display:flex;align-items:center;gap:10px;font-size:20px;letter-spacing:-.5px;font-weight:700;color:white}.logo svg{width:30px;height:30px;flex:none}.version{font:12px/1.1 ui-monospace,monospace;padding:6px 8px;border:1px solid #889ba4;border-radius:3px;color:#f0f5f7}.top .grow{flex:1}.top a:not(.logo){color:#d5e7e7;font-size:13px;white-space:nowrap}.top a.primary{color:#fff;border:1px solid #699697;padding:6px 12px;background:#116e70;border-radius:4px}.shell{display:grid;grid-template-columns:272px minmax(0,1fr);min-height:calc(100vh - 64px)}.sidebar{background:var(--side);border-right:1px solid var(--line);position:sticky;top:64px;align-self:start;max-height:calc(100vh - 64px);overflow:auto;padding:22px 14px}.sidebar h2{font-size:11px;text-transform:uppercase;letter-spacing:1.3px;color:var(--muted);margin:21px 10px 6px}.sidebar a{display:block;color:#334650;font-size:13px;padding:7px 10px;border-left:3px solid transparent;border-radius:3px;line-height:1.35}.sidebar a:hover,.sidebar a[aria-current="location"]{background:var(--accent-light);border-left-color:var(--accent);text-decoration:none;color:#155a5d;font-weight:650}.search{padding:0 8px}.search label{display:block;font-size:12px;font-weight:600;color:var(--muted);margin-bottom:5px}.search input{width:100%;border:1px solid #b7c8ce;border-radius:4px;padding:8px 10px;background:white;color:var(--ink)}#search-status{font-size:12px;color:var(--muted);margin:6px 8px}#search-results{margin:0 4px 10px}.search-result{border-bottom:1px solid var(--line)}.search-result small{display:block;color:var(--muted);font-weight:400;font-size:11px;margin-top:3px}.page{max-width:1180px;margin:0 auto;width:100%;padding:42px clamp(20px,4vw,65px) 80px}.hero{border-bottom:1px solid var(--line);padding-bottom:28px;margin-bottom:30px}.eyebrow{font-size:12px;color:var(--muted);letter-spacing:.4px;margin-bottom:7px}.hero h1{font-size:38px;line-height:1.15;letter-spacing:-1.3px;margin:0 0 12px;font-weight:680}.hero p{max-width:830px;margin:10px 0}.hero-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:21px}.hero-actions a{padding:9px 13px;border:1px solid var(--line);border-radius:4px;font-weight:600;font-size:13px}.hero-actions a:first-child{color:white;background:var(--accent);border-color:var(--accent)}.quicklinks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:26px 0}.quicklinks a{display:block;border:1px solid var(--line);padding:14px 16px;border-left:3px solid var(--accent);border-radius:4px;font-size:14px;color:var(--ink)}.quicklinks a span{display:block;font-size:12px;color:var(--muted);margin-top:4px}.quicklinks a:hover{background:#f5faf9;text-decoration:none}article{border-top:1px solid var(--line);padding-top:36px;margin-top:48px;scroll-margin-top:86px}article h1{font-size:30px;line-height:1.2;margin:0 0 20px;letter-spacing:-.6px}article h2{font-size:23px;line-height:1.3;margin:32px 0 12px;border-bottom:1px solid #e4eaec;padding-bottom:6px}article h3{font-size:18px;margin:24px 0 10px}article h4{font-size:16px;margin:20px 0 8px}article h2,article h3,article h4{scroll-margin-top:85px}article img{display:block;max-width:100%;height:auto;margin:18px auto;border-radius:5px}article figure{margin:18px 0}article figcaption{color:var(--muted);font-size:12px;text-align:center}article p,article ul,article ol{max-width:940px}article li{margin:4px 0}pre{font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;background:#f2f5f6;border:1px solid #dce4e7;border-left:3px solid #7d959e;padding:14px 16px;overflow:auto;border-radius:4px;tab-size:2}code{font:0.89em ui-monospace,SFMono-Regular,Consolas,monospace;background:#eff3f4;color:#2f535e;padding:.09em .3em;border-radius:3px}pre code{background:transparent;padding:0;color:#26343c}blockquote{margin:18px 0;border-left:3px solid #a1bdbd;background:#f4f9f8;padding:9px 16px;color:#40565e}blockquote p{margin:5px 0}table{border-collapse:collapse;display:block;overflow-x:auto;width:100%;font-size:13px;margin:19px 0;border:1px solid var(--line)}th,td{text-align:left;border-bottom:1px solid var(--line);padding:9px 11px;vertical-align:top}th{background:#eaf1f2;font-weight:650;color:#263c47}tr:nth-child(even){background:#f9fbfb}caption{text-align:left;font-weight:600;padding:8px}math[display=block]{overflow:auto;margin:20px 0}.back{display:inline-block;font-size:13px;margin-top:22px}.footer{margin-top:48px;border-top:1px solid var(--line);padding-top:16px;color:var(--muted);font-size:12px}.nav-toggle{display:none}#search-results[hidden],#search-status[hidden]{display:none!important}
@media(max-width:850px){.shell{grid-template-columns:220px minmax(0,1fr)}.sidebar{padding:15px 7px}.top{padding:9px 14px;gap:12px}.page{padding:28px 24px}.hero h1{font-size:31px}.top .github{display:none}}@media(max-width:620px){.top{min-height:54px;flex-wrap:wrap;gap:8px}.logo{font-size:17px}.version{font-size:10px}.top a.primary{padding:5px 8px}.nav-toggle{display:block;border:1px solid #7f999d;background:transparent;color:#fff;border-radius:3px;padding:4px 8px}.shell{display:block}.sidebar{position:static;max-height:none;display:none;border-right:0;border-bottom:1px solid var(--line)}.sidebar.open{display:block}.page{padding:24px 16px 50px}.quicklinks{grid-template-columns:1fr}article h1{font-size:27px}article h2{font-size:21px}}@media print{.top,.sidebar,.hero-actions,.back{display:none}.shell{display:block}.page{max-width:none;padding:0}article{break-before:page}table{display:table}pre{white-space:pre-wrap}}
"""
JS = r"""
(() => {
 const input=document.getElementById('doc-search'),results=document.getElementById('search-results'),status=document.getElementById('search-status');
 const articles=Array.from(document.querySelectorAll('article[data-chapter]')), nav=Array.from(document.querySelectorAll('.side-link'));
 const sections=[];
 for(const article of articles){
  const headings=Array.from(article.querySelectorAll('h1,h2,h3,h4'));
  for(const heading of headings){
   if(!heading.id) continue;
   const parts=[];let t=heading.nextElementSibling;
   while(t&&!/^H[1-4]$/.test(t.tagName)){parts.push(t.textContent);t=t.nextElementSibling}
   sections.push({title:heading.textContent.trim(),id:heading.id,chapter:article.dataset.chapter,text:parts.join(' ').replace(/\s+/g,' ').trim()});
  }
 }
 function search(){const q=input.value.toLowerCase().trim();results.replaceChildren();results.hidden=!q;status.hidden=!q;if(!q)return;const terms=q.split(/\s+/),hits=sections.map(s=>{const a=(s.title+' '+s.chapter).toLowerCase(),b=s.text.toLowerCase();return {s,score:terms.every(t=>a.includes(t)||b.includes(t))?terms.reduce((sum,t)=>sum+(a.includes(t)?5:1),0):0}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 status.textContent=hits.length+' matching sections'+(hits.length>20?' · showing first 20':'');
 for(const {s} of hits.slice(0,20)){const a=document.createElement('a');a.className='search-result';a.href='#'+s.id;a.textContent=s.title;const small=document.createElement('small');small.textContent=s.chapter;a.append(small);results.append(a)}
 }
 input.addEventListener('input',search);input.addEventListener('keydown',e=>{if(e.key==='Escape'){input.value='';search()}});
 const toggle=document.querySelector('.nav-toggle'),sidebar=document.querySelector('.sidebar');
 toggle.addEventListener('click',()=>{const open=sidebar.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))});
 sidebar.addEventListener('click',e=>{if(e.target.closest('a')){sidebar.classList.remove('open');toggle.setAttribute('aria-expanded','false')}});
 const setActive=()=>{const y=window.scrollY+100;let active='overview';for(const a of articles)if(a.offsetTop<=y)active=a.id;for(const l of nav){if(l.hash==='#'+active)l.setAttribute('aria-current','location');else l.removeAttribute('aria-current')}};
 let pending=false;window.addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(()=>{setActive();pending=false})}},{passive:true});setActive();
})();
"""
nav = '<a class="side-link" href="#overview">Documentation home</a>'
for group, links in GROUPS:
    nav += f'<h2>{esc(group)}</h2>'
    for rel, title in links:
        nav += f'<a class="side-link" href="#chapter-{PAGES[rel][0]}">{esc(title)}</a>'
logo = (ROOT / "assets/plma.svg").read_text(encoding="utf-8")
hero = """<section class="hero" id="overview"><div class="eyebrow">VU1.0 / v1.0.0 · User and developer manual</div><h1>PlanarLinkModelAnalysis documentation</h1><p>Design planar mechanisms, simulate constrained motion and forces, validate numerical results, and reproduce model studies. Learn the workflow step by step or consult the technical reference for exact units, model fields and solver assumptions.</p><div class="hero-actions"><a href="#chapter-quickstart">Start a tutorial →</a><a href="#chapter-model-format">Model JSON reference</a><a href="#chapter-cli">Run from a terminal</a></div></section>
<div class="quicklinks"><a href="#chapter-illustrated-modeling">Build a mechanism<span>Body frames, markers, revolute and prismatic joints</span></a><a href="#chapter-motion-and-loads">Set up a simulation<span>Prescribed motion, springs, forces and bounded PD</span></a><a href="#chapter-illustrated-analysis">Explore and export results<span>Instruments, plots, paths and reaction quantities</span></a><a href="#chapter-solvers">Understand the equations<span>Constraint Jacobians, dynamics and numerical checks</span></a><a href="#chapter-examples">Browse 114 examples<span>Robotics, classical mechanisms, machines and dynamics</span></a><a href="#chapter-troubleshooting">Diagnose a problem<span>Assembly failures, conditioning and interaction</span></a></div>"""
body = "\n".join(render_body(p) for p in PAGES)
output = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PlanarLinkModelAnalysis Documentation | VU1.0</title><meta name="description" content="User manual and technical reference for the PlanarLinkModelAnalysis planar multibody framework."><style>'+CSS+'</style></head><body><header class="top"><button type="button" class="nav-toggle" aria-controls="documentation-nav" aria-expanded="false">Menu</button><a class="logo" href="#overview">'+logo+'<span title="PlanarLinkModelAnalysis">PLMA</span></a><span class="version">VU1.0</span><span class="grow"></span><a class="github" href="https://github.com/Daydreamer2812/PlanarLinkModelAnalysis">GitHub ↗</a><a class="primary" href="../index.html">Launch workbench ↗</a></header><div class="shell"><aside class="sidebar" id="documentation-nav"><div class="search"><label for="doc-search">Search the manual</label><input type="search" id="doc-search" placeholder="e.g. prismatic, damping" autocomplete="off"></div><p id="search-status" role="status" hidden></p><div id="search-results" hidden></div><nav aria-label="Documentation chapters">'+nav+'</nav></aside><main class="page">'+hero+body+'<footer class="footer">PlanarLinkModelAnalysis VU1.0 · MIT License · Illustrative engineering models; validate real-world results independently.</footer></main></div><script>'+JS+'</script></body></html>\n'
(DOC / "index.html").write_text(output, encoding="utf-8")
print(f"Built {len(PAGES)} chapters, {len(output.encode('utf-8')):,} bytes → docs/index.html")

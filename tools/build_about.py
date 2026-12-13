#!/usr/bin/env python3
"""Build world-v5-upgrade/about.html: what Zerconda is, then every credit.

Credits come from two places so nothing is missed:
  1. the licence data Sketchfab and other tools embed in each .glb (asset.extras / asset.copyright)
  2. every credit, attribution, source and licence text file in the repository
Run from the repository root:  python3 tools/build_about.py
"""
import glob, html, json, os, re, struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "about.html")
os.chdir(ROOT)

def glb_asset(path):
    try:
        with open(path, "rb") as f:
            head = f.read(20)
            if head[:4] != b"glTF": return None
            n = struct.unpack("<I", head[12:16])[0]
            return json.loads(f.read(n)).get("asset", {})
    except Exception:
        return None

def skip(path):
    base = os.path.basename(path)
    return base.startswith("zz-") or "/node_modules/" in path

# 1. models with embedded licence data
models = {}
for path in sorted(glob.glob("**/*.glb", recursive=True)):
    if skip(path): continue
    a = glb_asset(path)
    if not a: continue
    ex = a.get("extras") or {}
    key = ex.get("source") or a.get("copyright") or ""
    if not key or "kblood/CharacterCreator" in key: continue  # generated CC0 bodies, credited below
    m = models.setdefault(key, {"title": ex.get("title", ""), "author": ex.get("author", ""),
                                "license": ex.get("license", ""), "source": ex.get("source", ""),
                                "note": "" if ex.get("source") else a.get("copyright", ""), "files": []})
    m["files"].append(os.path.basename(path))

def link(text):
    """Escape text and turn bare URLs and [text](url) into links."""
    out, pos = [], 0
    for mt in re.finditer(r"\[([^\]]+)\]\((https?://[^)\s]+)\)|(https?://[^\s<>\")]+[^\s<>\").,;])", text):
        out.append(html.escape(text[pos:mt.start()]))
        label, url = (mt.group(1), mt.group(2)) if mt.group(2) else (mt.group(3), mt.group(3))
        out.append(f'<a href="{html.escape(url)}" target="_blank" rel="noopener">{html.escape(label)}</a>')
        pos = mt.end()
    out.append(html.escape(text[pos:]))
    s = "".join(out)
    return re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s).replace("`", "")

def author_link(author):
    mt = re.match(r"\s*(.*?)\s*\((https?://[^)]+)\)\s*$", author or "")
    if mt: return f'<a href="{html.escape(mt.group(2))}" target="_blank" rel="noopener">{html.escape(mt.group(1))}</a>'
    return html.escape(author or "")

def licence_label(lic):
    mt = re.match(r"\s*([^()]+?)\s*\((https?://[^)]+)\)", lic or "")
    if mt: return f'<a href="{html.escape(mt.group(2))}" target="_blank" rel="noopener">{html.escape(mt.group(1))}</a>'
    return link(lic or "")

rows = []
for m in sorted(models.values(), key=lambda m: (m["title"] or m["note"]).lower()):
    if m["source"]:
        name = m["title"]
        if not name:
            slug = m["source"].rstrip("/").split("/")[-1]
            slug = re.sub(r"-[0-9a-f]{32}$", "", slug)
            name = "MakeHuman base body (CharacterCreator baseline)" if "makehuman" in (m["source"] + m["license"]).lower() else slug.replace("-", " ").replace("_", " ").title()
        title = f'<a href="{html.escape(m["source"])}" target="_blank" rel="noopener">{html.escape(name)}</a>'
        rows.append(f"<tr><td>{title}</td><td>{author_link(m['author'])}</td><td>{licence_label(m['license'])}</td></tr>")
    else:
        rows.append(f'<tr><td colspan="3">{link(m["note"])}</td></tr>')

# 2. credit and licence files
pattern = re.compile(r"(CREDIT|ATTRIBUTION|SOURCE|LICENSE|LICENCE)", re.I)
files = [p for p in sorted(glob.glob("**/*.md", recursive=True) + glob.glob("**/*.txt", recursive=True))
         if pattern.search(os.path.basename(p)) and not skip(p) and not p.startswith("tools/")]

def file_section(path):
    text = open(path, encoding="utf-8", errors="replace").read().strip()
    long_licence = re.search(r"LICEN[SC]E", os.path.basename(path), re.I) and len(text) > 1500
    paras = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    body = []
    for p in paras:
        lines = [l.rstrip() for l in p.splitlines()]
        if lines and lines[0].startswith("#"):
            body.append(f"<h4>{link(lines[0].lstrip('# '))}</h4>")
            lines = lines[1:]
        items = [l for l in lines if re.match(r"\s*[-*] ", l)]
        if lines and len(items) == len(lines):
            body.append("<ul>" + "".join(f"<li>{link(re.sub(r'^\s*[-*] ', '', l))}</li>" for l in lines) + "</ul>")
        elif lines:
            body.append(f"<p>{'<br>'.join(link(l) for l in lines)}</p>")
    name = html.escape(path)
    inner = "".join(body)
    if long_licence:
        return f'<details class="file"><summary>{name} <span class="muted">(full licence text)</span></summary>{inner}</details>'
    return f'<section class="file"><h3>{name}</h3>{inner}</section>'

sections = "\n".join(file_section(p) for p in files)

HEAD = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{TITLE}}</title>
<style>
:root{{--bg:#0b1524;--panel:#111e33;--line:#24365a;--text:#e9eef7;--muted:#9fb0c8;--blue:#3d8bff;--gold:#e8b84a}}
*{{box-sizing:border-box}}
body{{margin:0;background:radial-gradient(1200px 600px at 70% -10%,#1c3a6b 0,transparent 60%),var(--bg);color:var(--text);
 font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}}
a{{color:#8fbaff}} a:hover{{color:#fff}}
header{{display:flex;align-items:center;justify-content:space-between;padding:14px 26px;border-bottom:1px solid var(--line)}}
header .brand{{display:inline-block;padding:11px 20px;text-decoration:none;font:700 22px/1 "Segoe UI",system-ui,-apple-system,Roboto,sans-serif;letter-spacing:.05em;color:#f3f1e7;
 background:radial-gradient(ellipse at 50% 0%,#16436488,transparent 65%),repeating-linear-gradient(135deg,#ffffff03 0 1px,transparent 1px 4px),linear-gradient(145deg,#132635,#030b12 80%);border:2px solid #b7c9d8;border-radius:16px;
 box-shadow:inset 0 0 0 2px #182a39,inset 0 0 0 4px #647d91,inset 0 0 20px #008acc38,0 0 0 2px #07111d,0 0 0 3px #748a9b,0 0 14px #00adff77,0 8px 24px #0009;text-shadow:0 1px 1px #000,0 0 3px #6fd0ff,0 0 7px #3fb8ffdd,0 0 13px #1e9cffaa}}
header nav a{{margin-left:20px;color:var(--muted);text-decoration:none;font-weight:600}}
header nav a:hover{{color:#fff}}
main{{max-width:980px;margin:0 auto;padding:40px 24px 80px}}
h1{{font-family:Georgia,"Times New Roman",serif;font-variant:small-caps;font-size:46px;line-height:1.1;margin:0 0 8px}}
h1 span{{color:var(--blue)}}
.lead{{font-size:20px;color:var(--muted);margin:0 0 32px}}
h2{{font-family:Georgia,"Times New Roman",serif;font-variant:small-caps;font-size:30px;margin:56px 0 12px;border-bottom:2px solid var(--gold);padding-bottom:6px;display:inline-block}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:20px 0}}
.card{{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px}}
.card b{{display:block;color:#fff;margin-bottom:4px}}
.card p{{margin:0;color:var(--muted);font-size:15px}}
table{{width:100%;border-collapse:collapse;font-size:15px;margin:12px 0}}
th,td{{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}}
th{{color:var(--gold);font-weight:700}}
.file{{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px 18px;margin:12px 0;font-size:14px;overflow-wrap:anywhere}}
.file h3{{font-size:14px;margin:0 0 6px;color:var(--gold);font-family:ui-monospace,Menlo,monospace}}
.file h4{{margin:10px 0 4px;font-size:15px}}
.file p,.file ul{{margin:6px 0;color:#cfd8e6}}
details.file summary{{cursor:pointer;color:var(--gold);font-family:ui-monospace,Menlo,monospace}}
.muted{{color:var(--muted)}}
a.play{{display:inline-block;padding:11px 20px;border-radius:8px;background:var(--gold);color:#1b1407;font-weight:800;text-decoration:none}}
footer{{border-top:1px solid var(--line);padding:22px 28px;color:var(--muted);font-size:14px;text-align:center}}
footer .foot{{margin-bottom:8px}} footer .foot a{{margin:0 10px;color:var(--muted);text-decoration:none}} footer .foot a:hover{{color:#fff}}
form.contact{{display:grid;gap:12px;max-width:560px}} form.contact label{{display:grid;gap:4px;font-weight:600}}
form.contact input,form.contact textarea{{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--text)}}
form.contact button{{justify-self:start;font:inherit;font-weight:800;padding:11px 22px;border:0;border-radius:8px;background:var(--blue);color:#fff;cursor:pointer}}
</style></head>
<body>
"""
HEADER = """<header><a class="brand" href="./">ZERCONDA</a></header>
"""
ABOUT = """<main>
<section id="about">
<h1>About <span>Zerconda</span></h1>
<p class="lead">The virtual world and game of survival.</p>
<p>Zerconda is a living city you explore with your own character. Build a home and make it yours, explore every corner of the world,
choose the life you want to lead, and complete objectives to earn and spend Zer Bucks as you go.</p>
<div class="grid">
 <div class="card"><b>Make your Zercondian</b><p>Choose from 30 starting characters, then change hair, skin, eyes, facial hair and clothes in your profile.</p></div>
 <div class="card"><b>Meet new people</b><p>Town Plaza, Club Zerconda, the pier and the boardwalk are always busy with residents and visitors.</p></div>
 <div class="card"><b>Find a home</b><p>Start in an apartment, then look at homes across town and customise the one you choose.</p></div>
 <div class="card"><b>Get around</b><p>Walk or run, hire a scooter, or call a Z Cab to take you across the city.</p></div>
 <div class="card"><b>Things to do</b><p>Bowling, darts, the carnival, the skate park, fishing, golf and the view from the top of the Z-View needle.</p></div>
 <div class="card"><b>Earn &amp; spend Zer Bucks</b><p>Pick up rewards as you play and spend them on clothes, items and your home.</p></div>
</div>
</section>

<section id="explore">
<h2>Explore</h2>
<p>A whole city to walk, ride and drive through, from Town Plaza and the Z-View needle to the pier, the woods and the airfield.</p>
<div class="grid">
 <div class="card"><b>Town Plaza &amp; Z-View</b><p>Start at the fountain, then ride the elevator to the top of the Z-View needle for the view over the city and mountains.</p></div>
 <div class="card"><b>Beach, pier &amp; boardwalk</b><p>Rent a scooter, take a watercraft out from the pier or just walk the boardwalk.</p></div>
 <div class="card"><b>Neighbourhoods</b><p>Apartments, family homes and estates, each with its own streets, yards and neighbours.</p></div>
 <div class="card"><b>Out of town</b><p>Forest trails, the campground, the airfield and more beyond the city limits.</p></div>
</div>
</section>
<section id="rewards">
<h2>Rewards</h2>
<p>Earn Zer Bucks as you play: complete objectives, try the activities around town and keep coming back.</p>
<div class="grid">
 <div class="card"><b>Objectives</b><p>Goals around the city that pay out as you complete them.</p></div>
 <div class="card"><b>Activities</b><p>Bowling, fishing, darts and more, each with its own bests to beat.</p></div>
</div>
</section>
<section id="store">
<h2>Store</h2>
<p>Spend Zer Bucks on what makes your Zercondian yours.</p>
<div class="grid">
 <div class="card"><b>Clothing &amp; style</b><p>New looks at Thread &amp; Coast, cuts at Z Style Cuts and ink at Z Tattoo.</p></div>
 <div class="card"><b>Homes</b><p>Move up from your first apartment to a house you can make your own.</p></div>
 <div class="card"><b>Vehicles</b><p>From rental scooters to the dealership showroom.</p></div>
</div>
</section>
<section id="play">
<h2>Play</h2>
<p>Zerconda runs in your web browser, with nothing to install. Walk with W A S D or the left stick, look around with the mouse or right stick, and use the on-screen buttons for doors, rides and activities.</p>
<p><a class="play" href="https://zerconda.github.io/zerconda-assets/world-v5-upgrade/index.html?avatars=shared">Play Zerconda</a></p>
</section>
</main>
"""
CREDITS = f"""<main>
<section id="credits">
<h1>Credits</h1>
<p>Zerconda is built with help from many artists who share their work. Thank you to every one of them.
Assets marked CC0 are public domain; CC BY and similar licences ask for the credit below, which we give gladly.
Models listed here were adapted for the game (simplified, rigged, refitted or retextured) unless noted otherwise.
Third-party assets remain the property of their creators and are used under the licences listed on this page.</p>

<h3>3D models</h3>
<table><thead><tr><th>Model</th><th>Creator</th><th>Licence</th></tr></thead><tbody>
{''.join(rows)}
</tbody></table>

<h3>Characters, clothing and hair</h3>
<p>The shared player bodies are built from the MakeHuman base mesh, targets and rig (MakeHuman community, CC0 1.0) with
the MPFB tools, and from character files generated by <a href="https://github.com/kblood/CharacterCreator" target="_blank" rel="noopener">CharacterCreator</a>
by Kasper Olesen (generated files released as CC0 1.0).</p>

<h3>Full credit and licence notes</h3>
{sections}
</section>
</main>
"""
FOOT = """<footer><nav class="foot"><a href="./about.html">About Zerconda</a><a href="./credits.html">Credits</a><a href="./terms.html">Terms of Use</a><a href="./privacy.html">Privacy Notice</a><a href="./contact.html">Contact Us</a></nav>
© <span id="year">2026</span> Zerconda.com.</footer>
<script>document.getElementById("year").textContent=new Date().getFullYear();</script>
</body></html>
"""
TERMS = """<main><h1>Terms of Use</h1><p class="muted">Coming soon.</p></main>"""
PRIVACY = """<main><h1>Privacy Notice</h1><p class="muted">Coming soon.</p></main>"""
CONTACT = """<main><h1>Contact Us</h1>
<p>Send us a message, and our team will respond to the email address you provide as soon as possible.</p>
<form class="contact" id="contact">
 <label>Your name<input name="name" autocomplete="name" required maxlength="80"></label>
 <label>Your email<input name="email" type="email" autocomplete="email" required maxlength="120"></label>
 <label>Subject<input name="subject" required maxlength="120"></label>
 <label>Message<textarea name="message" rows="7" required maxlength="4000"></textarea></label>
 <button type="submit">Send message</button>
 <input type="text" name="_honey" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
 <p class="muted" id="contact-note" role="status"></p>
</form>
<script>
// Messages are delivered to support@zerconda.com by FormSubmit (formsubmit.co).
document.getElementById("contact").onsubmit = async e => {
 e.preventDefault();
 const f = e.target, note = document.getElementById("contact-note"), btn = f.querySelector("button");
 if (f._honey.value) return;
 btn.disabled = true; note.textContent = "Sending…";
 try {
  const r = await fetch("https://formsubmit.co/ajax/support@zerconda.com", {method: "POST", headers: {"Content-Type": "application/json", "Accept": "application/json"},
   body: JSON.stringify({name: f.name.value, email: f.email.value, _replyto: f.email.value, _subject: "[Zerconda] " + f.subject.value, subject: f.subject.value, message: f.message.value, _template: "table", _captcha: "false"})});
  const d = await r.json().catch(() => ({}));
  if (r.ok && String(d.success) !== "false") { f.reset(); note.textContent = "Thanks! Your message was sent. We'll reply to the email you gave."; }
  else note.textContent = "Sorry, your message couldn't be sent. Please try again in a moment.";
 } catch { note.textContent = "Sorry, your message couldn't be sent. Check your connection and try again."; }
 finally { btn.disabled = false; }
};
</script>
</main>"""
for name, title, body in [("terms.html", "Terms of Use · Zerconda", TERMS), ("privacy.html", "Privacy Notice · Zerconda", PRIVACY), ("contact.html", "Contact Us · Zerconda", CONTACT), ("about.html", "About Zerconda", ABOUT), ("credits.html", "Credits · Zerconda", CREDITS)]:
    page = HEAD.replace("{TITLE}", title) + HEADER + body.replace("{{", "{").replace("}}", "}") if name != "credits.html" else HEAD.replace("{TITLE}", title) + HEADER + body
    open(os.path.join(ROOT, name), "w", encoding="utf-8").write(page + FOOT)

print("wrote about.html and credits.html,", len(rows), "models,", len(files), "credit files")

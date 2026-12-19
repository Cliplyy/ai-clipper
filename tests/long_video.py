"""Run from the repo root: python tests/long_video.py [--speech]
Requires FFmpeg (libvpx, libopus, flite), Playwright Chromium and internet.
Generates a small 21:05 recording with speech near 00:00 and 20:40.
"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright


def run(folder):
    source = Path(folder) / "long.webm"
    subprocess.run([
        "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
        "color=c=blue:s=160x90:r=1:d=1265", "-f", "lavfi", "-i",
        "flite=text='Why is this important? You can turn a long video into short clips. The first step is to find a good story.':voice=slt",
        "-filter_complex", "[1:a]asplit[a][b];[b]adelay=1240000:all=1[c];[a][c]amix=inputs=2:duration=longest,apad[aout]",
        "-map", "0:v", "-map", "[aout]", "-t", "1265",
        "-c:v", "libvpx", "-c:a", "libopus", "-b:a", "32k", str(source)
    ], check=True)
    with sync_playwright() as pw:
        proxy = os.getenv("HTTPS_PROXY")
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                     proxy={"server": proxy} if proxy else None)
        page = browser.new_page()
        if os.getenv("MEDIABUNNY_MODULE"):
            page.route("https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/**",
                       lambda r: r.fulfill(path=os.environ["MEDIABUNNY_MODULE"],
                                           content_type="text/javascript",
                                           headers={"Access-Control-Allow-Origin": "*"}))
        page.route("http://localhost:8543/**", lambda r: r.fulfill(
            path="index.html", content_type="text/html"))
        page.goto("http://localhost:8543/#dashboard", wait_until="domcontentloaded")
        page.set_input_files("#pick", str(source))
        page.wait_for_function("!$('scan').disabled")
        speech = "--speech" in sys.argv
        if speech:
            page.select_option("#mode", "english")
        page.evaluate("$('scan').click()")
        page.wait_for_function("!$('scanProgress').hidden")
        page.evaluate("$('cancelScan').click()")
        assert page.evaluate("$('scanProgress').hidden && !$('scan').disabled")
        page.evaluate("$('scan').click()")
        page.wait_for_function("!$('scan').disabled", timeout=300000)
        print(page.inner_text("#scanMsg"))
        assert page.evaluate("!analysis.visual && analysis.starts.some(t=>t>1200)")
        assert page.evaluate("analysis.starts.some(t=>t<15)")
        if speech:
            assert page.evaluate("analysis.words.some(w=>Math.abs(w.timestamp[0]-1240)<3)")
        print(page.inner_text("#choices"))
        browser.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        run(folder)

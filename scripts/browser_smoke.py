from __future__ import annotations

import asyncio
import base64
import json
import os
import shutil
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any

import websockets


APP_URL = os.environ.get("SMOKE_URL", "http://127.0.0.1:8000")
DEBUG_PORT = int(os.environ.get("CHROME_DEBUG_PORT", "9222"))
SCREENSHOT_PATH = Path(os.environ.get("SMOKE_SCREENSHOT", "/tmp/stereometry-cdp-smoke.png"))


def find_chrome() -> str:
    for name in ("google-chrome", "chromium", "chromium-browser"):
        executable = shutil.which(name)
        if executable:
            return executable
    raise RuntimeError("Chrome/Chromium executable was not found")


def wait_for_cdp() -> str:
    deadline = time.time() + 8
    endpoint = f"http://127.0.0.1:{DEBUG_PORT}/json"
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(endpoint, timeout=0.5) as response:
                payload = json.loads(response.read().decode("utf-8"))
                for target in payload:
                    if target.get("type") == "page" and target.get("webSocketDebuggerUrl"):
                        return target["webSocketDebuggerUrl"]
        except Exception:
            time.sleep(0.1)
    raise RuntimeError("Chrome DevTools endpoint did not start")


async def run_cdp_check(ws_url: str) -> dict[str, Any]:
    message_id = 0

    async with websockets.connect(ws_url, max_size=8 * 1024 * 1024) as websocket:
        async def command(method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
            nonlocal message_id
            message_id += 1
            await websocket.send(json.dumps({"id": message_id, "method": method, "params": params or {}}))
            while True:
                message = json.loads(await websocket.recv())
                if message.get("id") != message_id:
                    continue
                if "error" in message:
                    raise RuntimeError(f"{method}: {message['error']}")
                return message.get("result", {})

        await command("Page.enable")
        await command("Runtime.enable")
        await command("Page.navigate", {"url": APP_URL})

        expression = r"""
          (async () => {
            const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const start = performance.now();
            while (performance.now() - start < 6000) {
              const ready = document.readyState === "complete";
              const cameraText = document.querySelector("#camera-position")?.textContent || "";
              if (ready && cameraText.includes("Камера")) break;
              await delay(100);
            }

            document.querySelector('[data-add="box"]').click();
            await delay(800);

            const canvas = document.querySelector("#scene-canvas");
            const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
            if (!gl) {
              return { ok: false, reason: "webgl-unavailable" };
            }

            const pixel = new Uint8Array(4);
            const seen = new Set();
            let nonBlankSamples = 0;
            const stepX = Math.max(1, Math.floor(gl.drawingBufferWidth / 48));
            const stepY = Math.max(1, Math.floor(gl.drawingBufferHeight / 36));

            for (let y = 0; y < gl.drawingBufferHeight; y += stepY) {
              for (let x = 0; x < gl.drawingBufferWidth; x += stepX) {
                gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
                seen.add(`${pixel[0]},${pixel[1]},${pixel[2]},${pixel[3]}`);
                if (!(pixel[0] > 238 && pixel[1] > 242 && pixel[2] > 245)) {
                  nonBlankSamples += 1;
                }
              }
            }

            return {
              ok: true,
              objectCount: document.querySelector("#object-count").textContent.trim(),
              selectedHasWidthField: Boolean(document.querySelector('[data-path="params.width"]')),
              canvasWidth: canvas.width,
              canvasHeight: canvas.height,
              sampledColors: seen.size,
              nonBlankSamples,
            };
          })()
        """
        result = await command(
            "Runtime.evaluate",
            {"expression": expression, "awaitPromise": True, "returnByValue": True},
        )
        value = result["result"]["value"]

        screenshot = await command("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        SCREENSHOT_PATH.write_bytes(base64.b64decode(screenshot["data"]))
        return value


async def main() -> None:
    chrome = find_chrome()
    with tempfile.TemporaryDirectory(prefix="stereometry-chrome-") as profile:
        process = subprocess.Popen(
            [
                chrome,
                "--headless=new",
                "--no-sandbox",
                "--disable-gpu",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                f"--remote-debugging-port={DEBUG_PORT}",
                f"--user-data-dir={profile}",
                "--window-size=1440,900",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            result = await run_cdp_check(wait_for_cdp())
        finally:
            process.terminate()
            process.wait(timeout=5)

    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    if not result.get("ok"):
        raise SystemExit(1)
    if result["objectCount"] != "1":
        raise SystemExit("Expected object count to be 1")
    if not result["selectedHasWidthField"]:
        raise SystemExit("Expected the box width field to be visible")
    if result["sampledColors"] < 8 or result["nonBlankSamples"] < 30:
        raise SystemExit("Canvas pixel check did not detect enough rendered detail")


if __name__ == "__main__":
    asyncio.run(main())

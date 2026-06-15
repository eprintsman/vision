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
VIEWPORT_WIDTH = int(os.environ.get("SMOKE_VIEWPORT_WIDTH", "1440"))
VIEWPORT_HEIGHT = int(os.environ.get("SMOKE_VIEWPORT_HEIGHT", "900"))
SCREENSHOT_PATH = Path(
    os.environ.get(
        "SMOKE_SCREENSHOT",
        str(Path(tempfile.gettempdir()) / "stereometry-cdp-smoke.png"),
    )
)


def find_chrome() -> str:
    for name in ("google-chrome", "chrome", "chromium", "chromium-browser", "msedge"):
        executable = shutil.which(name)
        if executable:
            return executable

    for path in (
        Path("C:/Program Files/Google/Chrome/Application/chrome.exe"),
        Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"),
    ):
        if path.exists():
            return str(path)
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
        await command(
            "Emulation.setDeviceMetricsOverride",
            {
                "width": VIEWPORT_WIDTH,
                "height": VIEWPORT_HEIGHT,
                "deviceScaleFactor": 1,
                "mobile": VIEWPORT_WIDTH <= 880,
            },
        )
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
            await delay(500);

            const selectedHasWidthField = Boolean(document.querySelector('[data-path="params.width"]'));
            const fillToggle = document.querySelector('[data-path="material.filled"]');
            fillToggle?.click();
            await delay(500);

            const projectPlacementWorldToCanvas = (world) => {
              const cameraPosition = [7, 6, 8];
              const cameraTarget = [0, 0.6, 0];
              const subtract = (first, second) => first.map((value, index) => value - second[index]);
              const dot = (first, second) =>
                first.reduce((sum, value, index) => sum + value * second[index], 0);
              const cross = (first, second) => [
                first[1] * second[2] - first[2] * second[1],
                first[2] * second[0] - first[0] * second[2],
                first[0] * second[1] - first[1] * second[0],
              ];
              const normalize = (vector) => {
                const length = Math.sqrt(dot(vector, vector));
                return vector.map((value) => value / length);
              };
              const forward = normalize(subtract(cameraTarget, cameraPosition));
              const right = normalize(cross(forward, [0, 1, 0]));
              const up = cross(right, forward);
              const relative = subtract(world, cameraPosition);
              const depth = dot(relative, forward);
              const tangent = Math.tan((48 * Math.PI) / 360);
              const rect = document.querySelector("#scene-canvas").getBoundingClientRect();
              return {
                x: rect.left + ((dot(relative, right) / (depth * tangent * (rect.width / rect.height)) + 1) / 2) * rect.width,
                y: rect.top + ((1 - dot(relative, up) / (depth * tangent)) / 2) * rect.height,
              };
            };
            const placePoint = async (world) => {
              const position = projectPlacementWorldToCanvas(world);
              const canvas = document.querySelector("#scene-canvas");
              canvas.dispatchEvent(new PointerEvent("pointermove", {
                bubbles: true,
                clientX: position.x,
                clientY: position.y,
                pointerId: 1,
                pointerType: "mouse",
              }));
              canvas.dispatchEvent(new PointerEvent("pointerdown", {
                bubbles: true,
                button: 0,
                buttons: 1,
                clientX: position.x,
                clientY: position.y,
                pointerId: 1,
                pointerType: "mouse",
              }));
              canvas.dispatchEvent(new PointerEvent("pointerup", {
                bubbles: true,
                button: 0,
                buttons: 0,
                clientX: position.x,
                clientY: position.y,
                pointerId: 1,
                pointerType: "mouse",
              }));
              await delay(180);
            };
            document.querySelector("#point-tool").click();
            await placePoint([-2.2, 1.1, -1.2]);
            await placePoint([-1.6, 0.7, -1.2]);
            await placePoint([-2.2, 1.1, -1.2]);
            await placePoint([-1.0, 1.9, -1.2]);
            await delay(300);

            const pointIds = [...document.querySelectorAll("[data-object-id]")]
              .filter((row) => row.querySelector(".object-main span")?.textContent.trim() === "Точка")
              .map((row) => row.dataset.objectId);
            const pointLabelPosition = projectPlacementWorldToCanvas([-2.2, 1.26, -1.2]);
            document.querySelector("#scene-canvas").dispatchEvent(new MouseEvent("dblclick", {
              bubbles: true,
              button: 0,
              clientX: pointLabelPosition.x,
              clientY: pointLabelPosition.y,
            }));
            await delay(250);
            const standalonePointLabelEditingFocused =
              document.activeElement?.dataset?.path === "params.label";
            const clickObjectRow = (id) => {
              [...document.querySelectorAll("[data-object-id]")]
                .find((row) => row.dataset.objectId === id)
                ?.click();
            };

            document.querySelector("#segment-tool").click();
            clickObjectRow(pointIds[0]);
            clickObjectRow(pointIds[1]);
            await delay(500);

            document.querySelector("#point-tool").click();
            await placePoint([-3.1, 0.55, -1.2]);
            await placePoint([-2.775, 0.25, -1.2]);
            await placePoint([-2.775, 0.85, -1.2]);
            const crossingDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const newlyPlacedCrossingPointIds = (crossingDraft.objects || [])
              .filter((item) => item.type === "point" && !item.params?.autoIntersection)
              .slice(-3)
              .map((item) => item.id);
            const crossingPointIds = [
              newlyPlacedCrossingPointIds[0],
              pointIds[1],
              newlyPlacedCrossingPointIds[1],
              newlyPlacedCrossingPointIds[2],
            ];
            document.querySelector("#segment-tool").click();
            clickObjectRow(crossingPointIds[0]);
            clickObjectRow(crossingPointIds[1]);
            clickObjectRow(crossingPointIds[2]);
            clickObjectRow(crossingPointIds[3]);
            await delay(500);

            const intersectionDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const automaticIntersectionPoints = (intersectionDraft.objects || []).filter(
              (item) => item.type === "point" && item.params?.autoIntersection,
            );
            const automaticIntersectionPointCreated = automaticIntersectionPoints.length === 1;
            const automaticIntersectionPosition = automaticIntersectionPoints[0]?.transform?.position;
            const automaticIntersectionPositionCorrect = Boolean(
              automaticIntersectionPosition &&
              Math.abs(automaticIntersectionPosition.x + 2.775) < 0.03 &&
              Math.abs(automaticIntersectionPosition.y - 0.5825) < 0.03 &&
              Math.abs(automaticIntersectionPosition.z + 1.2) < 0.03
            );
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            const crossingPointYInput =
              document.querySelector('[data-path="transform.position.y"]');
            crossingPointYInput.value = "1.5";
            crossingPointYInput.dispatchEvent(new Event("change", { bubbles: true }));
            await delay(350);
            let changedIntersectionDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const automaticIntersectionRemoved = !(changedIntersectionDraft.objects || []).some(
              (item) => item.type === "point" && item.params?.autoIntersection,
            );
            crossingPointYInput.value = "0.55";
            crossingPointYInput.dispatchEvent(new Event("change", { bubbles: true }));
            await delay(350);
            changedIntersectionDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const automaticIntersectionRestored = (changedIntersectionDraft.objects || []).some(
              (item) => item.type === "point" && item.params?.autoIntersection,
            );
            const automaticIntersectionLabelRestored = (changedIntersectionDraft.objects || []).some(
              (item) =>
                item.type === "point" &&
                item.params?.autoIntersection &&
                typeof item.params?.label === "string" &&
                item.params.label.trim().length > 0,
            );

            const canvas = document.querySelector("#scene-canvas");
            document.querySelector('[data-add="sphere"]').click();
            document.querySelector('[data-add="cone"]').click();
            await delay(300);
            const placedSolidsDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const placedSphere = (placedSolidsDraft.objects || []).find(
              (item) => item.type === "sphere",
            );
            const placedCone = (placedSolidsDraft.objects || []).find(
              (item) => item.type === "cone",
            );
            const sphereCenter = [
              placedSphere.transform.position.x,
              placedSphere.transform.position.y,
              placedSphere.transform.position.z,
            ];
            const coneBaseCenter = [
              placedCone.transform.position.x,
              placedCone.transform.position.y - placedCone.params.height / 2,
              placedCone.transform.position.z,
            ];

            const projectWorldToCanvas = (world) => {
              const cameraPosition = [7, 6, 8];
              const cameraTarget = [0, 0.6, 0];
              const subtract = (first, second) => first.map((value, index) => value - second[index]);
              const dot = (first, second) =>
                first.reduce((sum, value, index) => sum + value * second[index], 0);
              const cross = (first, second) => [
                first[1] * second[2] - first[2] * second[1],
                first[2] * second[0] - first[0] * second[2],
                first[0] * second[1] - first[1] * second[0],
              ];
              const normalize = (vector) => {
                const length = Math.sqrt(dot(vector, vector));
                return vector.map((value) => value / length);
              };

              const forward = normalize(subtract(cameraTarget, cameraPosition));
              const right = normalize(cross(forward, [0, 1, 0]));
              const up = cross(right, forward);
              const relative = subtract(world, cameraPosition);
              const depth = dot(relative, forward);
              const tangent = Math.tan((48 * Math.PI) / 360);
              const rect = canvas.getBoundingClientRect();
              const ndcX = dot(relative, right) / (depth * tangent * (rect.width / rect.height));
              const ndcY = dot(relative, up) / (depth * tangent);
              return {
                x: rect.left + ((ndcX + 1) / 2) * rect.width,
                y: rect.top + ((1 - ndcY) / 2) * rect.height,
              };
            };
            const clickWorldPoint = (world) => {
              const position = projectWorldToCanvas(world);
              canvas.dispatchEvent(new PointerEvent("pointerdown", {
                bubbles: true,
                button: 0,
                buttons: 1,
                clientX: position.x,
                clientY: position.y,
                pointerId: 1,
                pointerType: "mouse",
              }));
            };
            const clickWorldPointAndRelease = (world) => {
              const position = projectWorldToCanvas(world);
              clickWorldPoint(world);
              canvas.dispatchEvent(new PointerEvent("pointerup", {
                bubbles: true,
                button: 0,
                buttons: 0,
                clientX: position.x,
                clientY: position.y,
                pointerId: 1,
                pointerType: "mouse",
              }));
            };
            const doubleClickWorldPoint = (world) => {
              const position = projectWorldToCanvas(world);
              canvas.dispatchEvent(new MouseEvent("dblclick", {
                bubbles: true,
                button: 0,
                clientX: position.x,
                clientY: position.y,
              }));
            };

            document.querySelector("#segment-tool").click();
            clickWorldPoint(sphereCenter);
            await delay(200);
            clickWorldPoint(coneBaseCenter);
            await delay(500);

            const segmentLabels = [...document.querySelectorAll(".object-main span")]
              .filter((label) => label.textContent.trim() === "Отрезок");
            const anchorEndpointValues = [...document.querySelectorAll('#property-form input[readonly]')]
              .map((input) => input.value);
            const segmentEndpointFields = document.querySelectorAll('#property-form input[readonly]').length;
            await delay(400);
            let persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedAnchorSegment = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "segment");

            doubleClickWorldPoint(sphereCenter);
            await delay(300);
            const anchorLabelInput = document.querySelector("[data-anchor-label='center']");
            const centerSelectedForRename = Boolean(anchorLabelInput);
            const characteristicPointLabelEditingFocused =
              document.activeElement === anchorLabelInput;
            if (anchorLabelInput) {
              anchorLabelInput.value = "S";
              anchorLabelInput.dispatchEvent(new Event("input", { bubbles: true }));
              anchorLabelInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
            await delay(500);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedBox = (persistedDraft.objects || []).find((item) => item.type === "box");
            const persistedSphere = (persistedDraft.objects || []).find((item) => item.type === "sphere");
            const autoBoxLabels = Object.values(persistedBox?.params?.anchorLabels || {}).join("");
            const renamedCenterPersisted = persistedSphere?.params?.anchorLabels?.center === "S";
            const renamedCenterHeading = document.querySelector("#inspector-heading")?.textContent || "";

            const rightSidebar = document.querySelector(".sidebar-right");
            rightSidebar.scrollTop = 0;
            const boxRow = [...document.querySelectorAll("[data-object-id]")]
              .find((row) => row.querySelector(".object-main span")?.textContent.trim() === "Параллелепипед");
            boxRow?.click();
            await delay(500);
            const inspectorRect = document.querySelector(".inspector-section")?.getBoundingClientRect();
            const inspectorScrolledToSelection = window.innerWidth <= 880
              ? Boolean(inspectorRect && inspectorRect.top < window.innerHeight && inspectorRect.bottom > 0)
              : rightSidebar.scrollTop > 0;
            const selectedInspectorHeading = document.querySelector("#inspector-heading")?.textContent || "";

            if (false) {
            document.querySelector("#point-tool").click();
            await placePoint([-0.7, 1.0, 0.8485]);
            await placePoint([0.7, 1.0, 0.8485]);
            await placePoint([0, 0.3, 0.8485]);
            await placePoint([0, 1.7, 0.8485]);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const crossingPointIds = (persistedDraft.objects || [])
              .filter((item) => item.type === "point" && !item.params?.autoIntersection)
              .slice(-4)
              .map((item) => item.id);
            document.querySelector("#segment-tool").click();
            clickObjectRow(crossingPointIds[0]);
            clickObjectRow(crossingPointIds[1]);
            clickObjectRow(crossingPointIds[2]);
            clickObjectRow(crossingPointIds[3]);
            await delay(500);

            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const automaticIntersectionPoints = (persistedDraft.objects || []).filter(
              (item) => item.type === "point" && item.params?.autoIntersection,
            );
            const automaticIntersectionPointCreated = automaticIntersectionPoints.length === 1;
            const automaticIntersectionPosition = automaticIntersectionPoints[0]?.transform?.position;
            const automaticIntersectionPositionCorrect = Boolean(
              automaticIntersectionPosition &&
              Math.abs(automaticIntersectionPosition.x) < 0.03 &&
              Math.abs(automaticIntersectionPosition.y - 1) < 0.03 &&
              Math.abs(automaticIntersectionPosition.z - 0.8485) < 0.03
            );
            }
            document.querySelector("#plane-tool").click();
            clickObjectRow(pointIds[0]);
            clickObjectRow(pointIds[1]);
            clickWorldPoint(sphereCenter);
            await delay(500);

            const subtractVectors = (first, second) =>
              first.map((value, index) => value - second[index]);
            const addScaledVector = (origin, direction, scale) =>
              origin.map((value, index) => value + direction[index] * scale);
            const vectorDot = (first, second) =>
              first.reduce((sum, value, index) => sum + value * second[index], 0);
            const vectorCross = (first, second) => [
              first[1] * second[2] - first[2] * second[1],
              first[2] * second[0] - first[0] * second[2],
              first[0] * second[1] - first[1] * second[0],
            ];
            const normalizeVector = (vector) => {
              const length = Math.sqrt(vectorDot(vector, vector));
              return vector.map((value) => value / length);
            };
            const planePoints = [
              [-2.2, 1.1, -1.2],
              [-1.6, 0.7, -1.2],
              sphereCenter,
            ];
            const planeOrigin = planePoints[0];
            const planeU = normalizeVector(subtractVectors(planePoints[1], planeOrigin));
            const planeNormal = normalizeVector(vectorCross(
              subtractVectors(planePoints[1], planeOrigin),
              subtractVectors(planePoints[2], planeOrigin),
            ));
            const planeV = normalizeVector(vectorCross(planeNormal, planeU));
            const projectedPlanePoints = planePoints.map((point) => {
              const relative = subtractVectors(point, planeOrigin);
              return { u: vectorDot(relative, planeU), v: vectorDot(relative, planeV) };
            });
            const planeUValues = projectedPlanePoints.map((point) => point.u);
            const planeVValues = projectedPlanePoints.map((point) => point.v);
            const minPlaneU = Math.min(...planeUValues);
            const maxPlaneU = Math.max(...planeUValues);
            const minPlaneV = Math.min(...planeVValues);
            const maxPlaneV = Math.max(...planeVValues);
            const planeMargin = Math.max(
              0.45,
              Math.max(maxPlaneU - minPlaneU, maxPlaneV - minPlaneV) * 0.22,
            );
            const boundaryPoint = addScaledVector(
              addScaledVector(planeOrigin, planeU, minPlaneU - planeMargin),
              planeV,
              minPlaneV - planeMargin,
            );
            const objectCountBeforeBoundaryClick =
              Number(document.querySelector("#object-count").textContent.trim());
            document.querySelector("#point-tool").click();
            await placePoint(boundaryPoint);
            const objectCountAfterBoundaryClick =
              Number(document.querySelector("#object-count").textContent.trim());
            const sectionDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const planeConstructed = (sectionDraft.objects || []).some(
              (item) => item.type === "plane",
            );
            const planeBoundaryPlacementBlocked =
              objectCountAfterBoundaryClick === objectCountBeforeBoundaryClick;
            const sectionIntersectionPoints = (sectionDraft.objects || []).filter(
              (item) =>
                item.type === "point" &&
                item.params?.autoIntersection?.candidateKeys?.some(
                  (key) => key.startsWith("section:"),
                ),
            );
            const sectionIntersectionPointsNamed =
              sectionIntersectionPoints.length >= 2 &&
              sectionIntersectionPoints.every((item) => item.params?.label?.trim());
            const linkedPlane = (sectionDraft.objects || []).find(
              (item) => item.type === "plane",
            );
            clickObjectRow(linkedPlane?.id);
            await delay(120);
            const planeWidthInput = document.querySelector('[data-path="params.width"]');
            const planeHeightInput = document.querySelector('[data-path="params.height"]');
            if (planeWidthInput && planeHeightInput) {
              planeWidthInput.value = "8";
              planeWidthInput.dispatchEvent(new Event("input", { bubbles: true }));
              planeHeightInput.value = "6";
              planeHeightInput.dispatchEvent(new Event("input", { bubbles: true }));
            }
            await delay(220);
            const resizedPlaneDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const resizedPlane = (resizedPlaneDraft.objects || []).find(
              (item) => item.id === linkedPlane?.id,
            );
            const linkedPlaneDimensionsPersisted =
              resizedPlane?.params?.width === 8 &&
              resizedPlane?.params?.height === 6;

            document.querySelector("#planimetry-tool").click();
            clickObjectRow(pointIds[0]);
            clickObjectRow(pointIds[1]);
            for (const point of sectionIntersectionPoints) {
              if (!document.querySelector("#planimetry-layer").hidden) break;
              clickObjectRow(point.id);
            }
            await delay(350);
            const sectionWindowRenamed =
              document.querySelector("#planimetry-title")?.textContent.trim() === "Сечение";
            document.querySelector("#planimetry-pencil")?.click();
            const sectionCanvas = document.querySelector("#planimetry-canvas");
            const sectionRect = sectionCanvas.getBoundingClientRect();
            sectionCanvas.dispatchEvent(new PointerEvent("pointerdown", {
              bubbles: true,
              button: 0,
              buttons: 1,
              pointerId: 44,
              pointerType: "mouse",
              clientX: sectionRect.left + sectionRect.width * 0.35,
              clientY: sectionRect.top + sectionRect.height * 0.4,
            }));
            sectionCanvas.dispatchEvent(new PointerEvent("pointermove", {
              bubbles: true,
              button: 0,
              buttons: 1,
              pointerId: 44,
              pointerType: "mouse",
              clientX: sectionRect.left + sectionRect.width * 0.62,
              clientY: sectionRect.top + sectionRect.height * 0.58,
            }));
            sectionCanvas.dispatchEvent(new PointerEvent("pointerup", {
              bubbles: true,
              button: 0,
              buttons: 0,
              pointerId: 44,
              pointerType: "mouse",
              clientX: sectionRect.left + sectionRect.width * 0.62,
              clientY: sectionRect.top + sectionRect.height * 0.58,
            }));
            await delay(220);
            const sectionPencilDraws =
              sectionCanvas.dataset.strokeCount === "1";
            document.querySelector("#planimetry-close")?.click();

            if (false) {
            await placePoint([-3.1, 0.55, -1.2]);
            await placePoint([-2.45, 0.55, -1.2]);
            await placePoint([-2.775, 0.25, -1.2]);
            await placePoint([-2.775, 0.85, -1.2]);
            let allPointIdsBeforeIntersection = [...document.querySelectorAll("[data-object-id]")]
              .filter((row) => row.querySelector(".object-main span")?.textContent.trim() === "РўРѕС‡РєР°")
              .map((row) => row.dataset.objectId);
            allPointIdsBeforeIntersection = (persistedDraft.objects || [])
              .filter((item) => item.type === "point" && !item.params?.autoIntersection)
              .slice(-4)
              .map((item) => item.id);
            const crossingPointIds = allPointIdsBeforeIntersection.slice(-4);
            document.querySelector("#segment-tool").click();
            clickObjectRow(crossingPointIds[0]);
            clickObjectRow(crossingPointIds[1]);
            clickObjectRow(crossingPointIds[2]);
            clickObjectRow(crossingPointIds[3]);
            await delay(500);

            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const automaticIntersectionPoints = (persistedDraft.objects || []).filter(
              (item) => item.type === "point" && item.params?.autoIntersection,
            );
            const automaticIntersectionPointCreated = automaticIntersectionPoints.length === 1;
            const automaticIntersectionPosition = automaticIntersectionPoints[0]?.transform?.position;
            const automaticIntersectionPositionCorrect = Boolean(
              automaticIntersectionPosition &&
              Math.abs(automaticIntersectionPosition.x + 2.775) < 0.03 &&
              Math.abs(automaticIntersectionPosition.y - 0.55) < 0.03 &&
              Math.abs(automaticIntersectionPosition.z + 1.2) < 0.03
            );

            }
            const visibleLengthLabelCount = Number(canvas.dataset.lengthLabels || 0);
            document.querySelector("#toggle-lengths").click();
            await delay(350);
            const lengthLabelsHidden =
              canvas.dataset.showLengths === "false" &&
              Number(canvas.dataset.lengthLabels || 0) === 0;
            document.querySelector("#toggle-lengths").click();
            await delay(350);
            const lengthLabelsRestored =
              canvas.dataset.showLengths === "true" &&
              Number(canvas.dataset.lengthLabels || 0) > 0;

            document.querySelector("#point-tool").click();
            for (const type of ["cube", "pyramid", "prism", "truncatedCone", "truncatedPyramid"]) {
              document.querySelector(`[data-add="${type}"]`).click();
              await delay(180);
            }
            await delay(300);

            const setBaseSides = async (type, value) => {
              let draft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
              const object = (draft.objects || []).find((item) => item.type === type);
              clickObjectRow(object.id);
              await delay(120);
              const input = document.querySelector('[data-path="params.baseSides"]');
              input.value = String(value);
              input.dispatchEvent(new Event("change", { bubbles: true }));
              await delay(260);
            };
            await setBaseSides("pyramid", 3);
            await setBaseSides("prism", 3);
            await setBaseSides("truncatedPyramid", 6);

            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedByType = Object.fromEntries(
              (persistedDraft.objects || []).map((item) => [item.type, item]),
            );
            const newSolidTypesPresent = [
              "cube",
              "pyramid",
              "prism",
              "truncatedCone",
              "truncatedPyramid",
            ].every((type) => Boolean(persistedByType[type]));
            const pyramidVertexCount =
              Object.keys(persistedByType.pyramid?.params?.anchorLabels || {}).length;
            const prismVertexCount =
              Object.keys(persistedByType.prism?.params?.anchorLabels || {}).length;
            const truncatedPyramidVertexCount =
              Object.keys(persistedByType.truncatedPyramid?.params?.anchorLabels || {}).length;
            const truncatedConeCenterCount =
              Object.keys(persistedByType.truncatedCone?.params?.anchorLabels || {}).length;
            const cubeVertexCount =
              Object.keys(persistedByType.cube?.params?.anchorLabels || {}).length;
            const polygonSideValuesPersisted =
              persistedByType.pyramid?.params?.baseSides === 3 &&
              persistedByType.prism?.params?.baseSides === 3 &&
              persistedByType.truncatedPyramid?.params?.baseSides === 6;

            const cubeForEdge = persistedByType.cube;
            document.querySelector("#reset-camera").click();
            await delay(220);
            clickObjectRow(cubeForEdge.id);
            await delay(120);
            for (const [axis, value] of [["x", 3], ["y", 3], ["z", 0]]) {
              const input = document.querySelector(
                `[data-path="transform.position.${axis}"]`,
              );
              input.value = String(value);
              input.dispatchEvent(new Event("input", { bubbles: true }));
            }
            await delay(260);
            document.querySelector("#midpoint-tool").click();
            clickWorldPointAndRelease([2, 4, 1]);
            clickWorldPointAndRelease([4, 4, 1]);
            await delay(260);
            let dependencyDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const solidEdgeMidpointCreated = (dependencyDraft.objects || []).some(
              (item) =>
                item.type === "point" &&
                item.params?.midpoint?.sourceObjectId === cubeForEdge.id,
            );

            document.querySelector("#point-tool").click();
            await placePoint([3, 4, 0]);
            await delay(220);
            dependencyDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const attachedPoint = [...(dependencyDraft.objects || [])]
              .reverse()
              .find(
                (item) =>
                  item.type === "point" &&
                  item.params?.attachment?.objectId === cubeForEdge.id,
              );
            clickObjectRow(cubeForEdge.id);
            await delay(100);
            const cubeXInput = document.querySelector(
              '[data-path="transform.position.x"]',
            );
            cubeXInput.value = "4";
            cubeXInput.dispatchEvent(new Event("input", { bubbles: true }));
            await delay(260);
            dependencyDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const movedAttachedPoint = (dependencyDraft.objects || []).find(
              (item) => item.id === attachedPoint?.id,
            );
            const attachedPointMovedWithSolid = Boolean(
              attachedPoint &&
              movedAttachedPoint &&
              Math.abs(
                Number(movedAttachedPoint.transform?.position?.x) -
                Number(attachedPoint.transform?.position?.x) -
                1
              ) < 0.02
            );

            const objectCountBeforeBisector =
              document.querySelector("#object-count").textContent.trim();
            document.querySelector("#bisector-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            clickObjectRow(newlyPlacedCrossingPointIds[1]);
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedBisector = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "bisector");
            const bisectorSelectionOrderCorrect = Boolean(
              persistedBisector?.params?.firstRayEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              persistedBisector?.params?.vertexEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              persistedBisector?.params?.secondRayEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2]
            );
            const bisectorDefaultLengthCorrect = persistedBisector?.params?.length === 5;
            const bisectorLengthInput = document.querySelector('[data-path="params.length"]');
            if (bisectorLengthInput) {
              bisectorLengthInput.value = "7.5";
              bisectorLengthInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
            await delay(350);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const adjustedBisector = (persistedDraft.objects || []).find(
              (item) => item.id === persistedBisector?.id,
            );
            const bisectorAdjustedLengthPersisted =
              adjustedBisector?.params?.length === 7.5;

            document.querySelector("#line-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            clickObjectRow(newlyPlacedCrossingPointIds[1]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedLine = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "line");
            const lineEndpointsPersisted = Boolean(
              persistedLine?.params?.startEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              persistedLine?.params?.endEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1]
            );
            const lineDisplayLengthInput = document.querySelector(
              '[data-path="params.displayLength"]',
            );
            if (lineDisplayLengthInput) {
              lineDisplayLengthInput.value = "42";
              lineDisplayLengthInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
            await delay(350);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const adjustedLine = (persistedDraft.objects || []).find(
              (item) => item.id === persistedLine?.id,
            );
            const lineDisplayLengthPersisted =
              adjustedLine?.params?.displayLength === 42;

            document.querySelector("#ray-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            clickObjectRow(newlyPlacedCrossingPointIds[1]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedRay = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "ray");
            const rayDirectionPersisted = Boolean(
              persistedRay?.params?.startEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2] &&
              persistedRay?.params?.directionEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1]
            );
            const rayDisplayLengthInput = document.querySelector(
              '[data-path="params.displayLength"]',
            );
            if (rayDisplayLengthInput) {
              rayDisplayLengthInput.value = "8";
              rayDisplayLengthInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
            await delay(350);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const adjustedRay = (persistedDraft.objects || []).find(
              (item) => item.id === persistedRay?.id,
            );
            const rayDisplayLengthPersisted =
              adjustedRay?.params?.displayLength === 8;

            document.querySelector("#median-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            clickObjectRow(newlyPlacedCrossingPointIds[1]);
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const pointMedian = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "median");
            const threePointMedianPersisted = Boolean(
              pointMedian?.params?.firstBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              pointMedian?.params?.vertexEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              pointMedian?.params?.secondBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2] &&
              !pointMedian?.params?.baseObjectId
            );

            document.querySelector("#median-tool").click();
            document.querySelector("#median-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            clickObjectRow(persistedLine.id);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const lineMedian = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "median");
            const pointAndLineMedianPersisted = Boolean(
              lineMedian?.id !== pointMedian?.id &&
              lineMedian?.params?.vertexEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2] &&
              lineMedian?.params?.firstBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              lineMedian?.params?.secondBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              lineMedian?.params?.baseObjectId === persistedLine.id
            );
            const medianIntersectionPoint = (persistedDraft.objects || []).find(
              (item) =>
                item.type === "point" &&
                item.params?.autoIntersection?.candidateKeys?.includes(
                  `median:${lineMedian?.id}:midpoint`,
                ),
            );
            const medianIntersectionPointNamed = Boolean(
              medianIntersectionPoint?.id &&
              typeof medianIntersectionPoint?.params?.label === "string" &&
              medianIntersectionPoint.params.label.trim(),
            );
            clickObjectRow(medianIntersectionPoint?.id);
            const medianPointLabelInput = document.querySelector(
              '[data-path="params.label"]',
            );
            if (medianPointLabelInput) {
              medianPointLabelInput.value = "M1";
              medianPointLabelInput.dispatchEvent(
                new Event("change", { bubbles: true }),
              );
            }
            await delay(260);
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            const movingMedianBaseXInput = document.querySelector(
              '[data-path="transform.position.x"]',
            );
            const movingMedianBaseOriginalX =
              Number(movingMedianBaseXInput?.value);
            if (movingMedianBaseXInput) {
              movingMedianBaseXInput.value =
                String(movingMedianBaseOriginalX - 0.35);
              movingMedianBaseXInput.dispatchEvent(
                new Event("input", { bubbles: true }),
              );
            }
            await delay(420);
            let movedMedianDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const movedMedianIntersectionPoint = (
              movedMedianDraft.objects || []
            ).find((item) => item.id === medianIntersectionPoint?.id);
            const automaticPointIdentityStable = Boolean(
              movedMedianIntersectionPoint?.params?.label === "M1" &&
              movedMedianIntersectionPoint?.params?.autoIntersection
                ?.candidateKeys?.includes(`median:${lineMedian?.id}:midpoint`),
            );
            if (movingMedianBaseXInput) {
              movingMedianBaseXInput.value =
                String(movingMedianBaseOriginalX);
              movingMedianBaseXInput.dispatchEvent(
                new Event("change", { bubbles: true }),
              );
            }
            await delay(350);

            document.querySelector("#altitude-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            clickObjectRow(newlyPlacedCrossingPointIds[1]);
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const pointAltitude = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "altitude");
            const threePointAltitudePersisted = Boolean(
              pointAltitude?.params?.firstBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              pointAltitude?.params?.vertexEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              pointAltitude?.params?.secondBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2] &&
              !pointAltitude?.params?.baseObjectId
            );

            document.querySelector("#altitude-tool").click();
            document.querySelector("#altitude-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            clickObjectRow(persistedLine.id);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const lineAltitude = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "altitude");
            const pointAndLineAltitudePersisted = Boolean(
              lineAltitude?.id !== pointAltitude?.id &&
              lineAltitude?.params?.vertexEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2] &&
              lineAltitude?.params?.firstBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              lineAltitude?.params?.secondBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              lineAltitude?.params?.baseObjectId === persistedLine.id
            );
            const altitudeFootNamed = (persistedDraft.objects || []).some(
              (item) =>
                item.type === "point" &&
                item.params?.autoIntersection?.candidateKeys?.includes(
                  `altitude:${lineAltitude?.id}:foot`,
                ) &&
                typeof item.params?.label === "string" &&
                item.params.label.trim(),
            );
            const altitudeInspectorAvailable = Boolean(
              document.querySelector('[data-path="params.markColor"]') &&
              document.querySelector("#inspector-heading")?.textContent.includes("Высота")
            );

            document.querySelector("#perpendicular-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            clickObjectRow(persistedLine.id);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedPerpendicular = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "perpendicular");
            const perpendicularPersisted = Boolean(
              persistedPerpendicular?.params?.pointEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[2] &&
              persistedPerpendicular?.params?.firstBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              persistedPerpendicular?.params?.secondBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              persistedPerpendicular?.params?.baseObjectId === persistedLine.id
            );
            const perpendicularFootNamed = (persistedDraft.objects || []).some(
              (item) =>
                item.type === "point" &&
                item.params?.autoIntersection?.candidateKeys?.includes(
                  `perpendicular:${persistedPerpendicular?.id}:foot`,
                ) &&
                typeof item.params?.label === "string" &&
                item.params.label.trim(),
            );

            document.querySelector("#parallel-tool").click();
            clickObjectRow(pointIds[0]);
            const parallelBaseLineMidpoint = [-2.9375, 0.4, -1.2];
            const parallelBaseLinePosition =
              projectWorldToCanvas(parallelBaseLineMidpoint);
            canvas.dispatchEvent(new PointerEvent("pointermove", {
              bubbles: true,
              clientX: parallelBaseLinePosition.x,
              clientY: parallelBaseLinePosition.y,
              pointerId: 1,
              pointerType: "mouse",
            }));
            await delay(120);
            const parallelLineHoverVisible =
              canvas.classList.contains("line-selection-hover");
            clickWorldPointAndRelease(parallelBaseLineMidpoint);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedParallel = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "parallel");
            const parallelPersisted = Boolean(
              persistedParallel?.params?.pointEndpoint?.objectId ===
                pointIds[0] &&
              persistedParallel?.params?.firstBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              persistedParallel?.params?.secondBaseEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              persistedParallel?.params?.baseObjectId === persistedLine.id
            );

            if (document.querySelector("#parallel-tool").classList.contains("active")) {
              document.querySelector("#parallel-tool").click();
            }
            document.querySelector("#parallel-tool").click();
            clickObjectRow(pointIds[1]);
            clickObjectRow(pointIds[0]);
            clickObjectRow(newlyPlacedCrossingPointIds[2]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const parallelByTwoPointsPersisted = (persistedDraft.objects || []).some(
              (item) =>
                item.type === "parallel" &&
                item.params?.pointEndpoint?.objectId === pointIds[1] &&
                item.params?.firstBaseEndpoint?.objectId === pointIds[0] &&
                item.params?.secondBaseEndpoint?.objectId ===
                  newlyPlacedCrossingPointIds[2] &&
                !item.params?.baseObjectId
            );

            document.querySelector("#midpoint-tool").click();
            clickObjectRow(newlyPlacedCrossingPointIds[0]);
            clickObjectRow(newlyPlacedCrossingPointIds[1]);
            await delay(450);
            persistedDraft = JSON.parse(localStorage.getItem("stereometry-3d-draft") || "{}");
            const persistedMidpoint = [...(persistedDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "point" && item.params?.midpoint);
            const firstMidpointSource = (persistedDraft.objects || []).find(
              (item) => item.id === newlyPlacedCrossingPointIds[0],
            );
            const secondMidpointSource = (persistedDraft.objects || []).find(
              (item) => item.id === newlyPlacedCrossingPointIds[1],
            );
            const expectedMidpoint = ["x", "y", "z"].map(
              (axis) =>
                (
                  Number(firstMidpointSource?.transform?.position?.[axis]) +
                  Number(secondMidpointSource?.transform?.position?.[axis])
                ) / 2,
            );
            const midpointPosition = persistedMidpoint?.transform?.position;
            const midpointPersisted = Boolean(
              persistedMidpoint?.params?.midpoint?.sourceObjectId === persistedLine.id &&
              persistedMidpoint?.params?.midpoint?.firstEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[0] &&
              persistedMidpoint?.params?.midpoint?.secondEndpoint?.objectId ===
                newlyPlacedCrossingPointIds[1] &&
              Math.abs(Number(midpointPosition?.x) - expectedMidpoint[0]) < 0.011 &&
              Math.abs(Number(midpointPosition?.y) - expectedMidpoint[1]) < 0.011 &&
              Math.abs(Number(midpointPosition?.z) - expectedMidpoint[2]) < 0.011
            );
            const midpointInspectorAvailable = Boolean(
              document.querySelector('[data-path="params.label"]') &&
              document.querySelector("#inspector-heading")?.textContent.includes("Точка середины")
            );

            document.querySelector('[data-add="label"]').click();
            await delay(260);
            let multilineLabelInput = document.querySelector(
              'textarea[data-path="params.text"]',
            );
            const initialLabelDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const initialLabel = [...(initialLabelDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "label");
            const initialLabelSize = Number(initialLabel?.params?.size);
            await delay(120);
            const sceneResizeCorner = String(
              canvas.dataset.labelResizeCornerSe || "",
            ).split(",").map(Number);
            const sceneResizeHandles =
              Number(canvas.dataset.labelResizeHandles || 0);
            let resizeHoverVisible = false;
            if (sceneResizeCorner.length === 2 && sceneResizeCorner.every(Number.isFinite)) {
              canvas.dispatchEvent(new PointerEvent("pointermove", {
                bubbles: true,
                clientX: sceneResizeCorner[0],
                clientY: sceneResizeCorner[1],
                pointerId: 2,
                pointerType: "mouse",
              }));
              await delay(80);
              resizeHoverVisible =
                canvas.classList.contains("label-resize-hover");
              canvas.dispatchEvent(new PointerEvent("pointerdown", {
                bubbles: true,
                button: 0,
                buttons: 1,
                clientX: sceneResizeCorner[0],
                clientY: sceneResizeCorner[1],
                pointerId: 2,
                pointerType: "mouse",
              }));
              window.dispatchEvent(new PointerEvent("pointermove", {
                bubbles: true,
                buttons: 1,
                clientX: sceneResizeCorner[0] + 60,
                clientY: sceneResizeCorner[1] + 40,
                pointerId: 2,
                pointerType: "mouse",
              }));
              window.dispatchEvent(new PointerEvent("pointerup", {
                bubbles: true,
                button: 0,
                buttons: 0,
                clientX: sceneResizeCorner[0] + 60,
                clientY: sceneResizeCorner[1] + 40,
                pointerId: 2,
                pointerType: "mouse",
              }));
            }
            await delay(260);
            const resizedLabelDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const resizedLabel = [...(resizedLabelDraft.objects || [])]
              .reverse()
              .find((item) => item.type === "label");
            const labelSceneResizable = Boolean(
              !multilineLabelInput?.closest(".resizable-textarea") &&
              sceneResizeHandles === 4 &&
              resizeHoverVisible &&
              Number(resizedLabel?.params?.size) > initialLabelSize + 0.02
            );
            multilineLabelInput = document.querySelector(
              'textarea[data-path="params.text"]',
            );
            if (multilineLabelInput) {
              multilineLabelInput.value = "Первая строка\nВторая строка";
              multilineLabelInput.dispatchEvent(new Event("input", { bubbles: true }));
            }
            const geometrySymbolButtons = [
              ...document.querySelectorAll("[data-geometry-symbol]"),
            ];
            const geometrySymbolSequence = geometrySymbolButtons
              .map((button) => button.dataset.geometrySymbol)
              .join("");
            multilineLabelInput?.setSelectionRange(
              multilineLabelInput.value.length,
              multilineLabelInput.value.length,
            );
            geometrySymbolButtons.forEach((button) => button.click());
            await delay(220);
            const multilineDraft = JSON.parse(
              localStorage.getItem("stereometry-3d-draft") || "{}",
            );
            const multilineLabelPersisted = (multilineDraft.objects || []).some(
              (item) =>
                item.type === "label" &&
                item.params?.text ===
                  `Первая строка\nВторая строка${geometrySymbolSequence}`,
            );
            const geometrySymbolPaletteComplete =
              geometrySymbolButtons.length === 15 &&
              geometrySymbolSequence === "∠°⟂√△≈∈∉∋∌∩∩̸∃∄∀";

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
              selectedHasWidthField,
              fillToggleAvailable: Boolean(fillToggle),
              fillDisabled: fillToggle?.checked === false,
              pointCount: pointIds.length,
              duplicatePointPlacementBlocked: pointIds.length === 2,
              standalonePointLabelEditingFocused,
              characteristicPointLabelEditingFocused,
              planeBoundaryPlacementBlocked,
              planeConstructed,
              sectionIntersectionPointCount: sectionIntersectionPoints.length,
              sectionIntersectionPointsNamed,
              linkedPlaneDimensionsPersisted,
              sectionWindowRenamed,
              sectionPencilDraws,
              solidEdgeMidpointCreated,
              attachedPointMovedWithSolid,
              multilineLabelPersisted,
              geometrySymbolPaletteComplete,
              automaticIntersectionPointCreated,
              automaticIntersectionPositionCorrect,
              automaticIntersectionRemoved,
              automaticIntersectionRestored,
              automaticIntersectionLabelRestored,
              crossingPointCount: crossingPointIds.length,
              crossingPointPositions: (persistedDraft.objects || [])
                .filter((item) => crossingPointIds.includes(item.id))
                .map((item) => item.transform?.position),
              visibleLengthLabelCount,
              lengthLabelsHidden,
              lengthLabelsRestored,
              newSolidTypesPresent,
              pyramidVertexCount,
              prismVertexCount,
              truncatedPyramidVertexCount,
              truncatedConeCenterCount,
              cubeVertexCount,
              polygonSideValuesPersisted,
              objectCountBeforeBisector,
              bisectorSelectionOrderCorrect,
              bisectorDefaultLengthCorrect,
              bisectorAdjustedLengthPersisted,
              lineEndpointsPersisted,
              lineDisplayLengthPersisted,
              rayDirectionPersisted,
              rayDisplayLengthPersisted,
              threePointMedianPersisted,
              pointAndLineMedianPersisted,
              medianIntersectionPointNamed,
              automaticPointIdentityStable,
              threePointAltitudePersisted,
              pointAndLineAltitudePersisted,
              altitudeFootNamed,
              altitudeInspectorAvailable,
              perpendicularPersisted,
              perpendicularFootNamed,
              parallelPersisted,
              parallelLineHoverVisible,
              parallelByTwoPointsPersisted,
              midpointPersisted,
              midpointInspectorAvailable,
              labelSceneResizable,
              segmentCount: segmentLabels.length,
              segmentEndpointFields,
              anchorEndpointValues,
              autoBoxLabels,
              centerSelectedForRename,
              renamedCenterPersisted,
              renamedCenterHeading,
              inspectorScrolledToSelection,
              selectedInspectorHeading,
              anchorRefsPersisted: Boolean(
                persistedAnchorSegment?.params?.startEndpoint?.kind === "anchor" &&
                persistedAnchorSegment?.params?.endEndpoint?.kind === "anchor"
              ),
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
                f"--window-size={VIEWPORT_WIDTH},{VIEWPORT_HEIGHT}",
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
    if int(result["objectCountBeforeBisector"]) < 23:
        raise SystemExit(
            "Expected the original scene, section points, crossing construction and five configurable solids"
        )
    if not result["selectedHasWidthField"]:
        raise SystemExit("Expected the box width field to be visible")
    if not result["fillToggleAvailable"] or not result["fillDisabled"]:
        raise SystemExit("Expected the color fill toggle to disable the fill")
    if result["pointCount"] != 2 or result["segmentCount"] != 4:
        raise SystemExit("Expected segments built from standalone and characteristic points")
    if not result["duplicatePointPlacementBlocked"]:
        raise SystemExit("Expected point placement on an existing point or vertex to be blocked")
    if not result["standalonePointLabelEditingFocused"]:
        raise SystemExit("Expected double-clicking a point label to focus its name field")
    if not result["characteristicPointLabelEditingFocused"]:
        raise SystemExit("Expected double-clicking a characteristic point to focus its name field")
    if not result["planeBoundaryPlacementBlocked"]:
        raise SystemExit("Expected the conditional plane boundary to reject point placement")
    if not result["planeConstructed"]:
        raise SystemExit("Expected a plane to be constructed before checking its boundary")
    if result["sectionIntersectionPointCount"] < 2 or not result["sectionIntersectionPointsNamed"]:
        raise SystemExit("Expected named automatic points on the box section")
    if not result["linkedPlaneDimensionsPersisted"]:
        raise SystemExit("Expected editable linked-plane length and width")
    if not result["sectionWindowRenamed"] or not result["sectionPencilDraws"]:
        raise SystemExit("Expected the section window and its pencil tool")
    if not result["solidEdgeMidpointCreated"]:
        raise SystemExit("Expected midpoint construction on a solid edge")
    if not result["attachedPointMovedWithSolid"]:
        raise SystemExit("Expected an attached point to move with its solid")
    if not result["multilineLabelPersisted"]:
        raise SystemExit("Expected label line breaks to persist")
    if not result["geometrySymbolPaletteComplete"]:
        raise SystemExit("Expected all geometry symbols to be available")
    if not result["automaticIntersectionPointCreated"]:
        raise SystemExit("Expected one automatic point where two segments intersect")
    if not result["automaticIntersectionPositionCorrect"]:
        raise SystemExit("Expected the automatic point at the segment intersection")
    if not result["automaticIntersectionRemoved"] or not result["automaticIntersectionRestored"]:
        raise SystemExit("Expected the automatic point to follow changes in its source segments")
    if not result["automaticIntersectionLabelRestored"]:
        raise SystemExit("Expected an automatic intersection point to keep its visible label")
    if result["visibleLengthLabelCount"] <= 0:
        raise SystemExit("Expected visible length labels")
    if not result["lengthLabelsHidden"] or not result["lengthLabelsRestored"]:
        raise SystemExit("Expected the length label toggle to hide and restore labels")
    if not result["newSolidTypesPresent"]:
        raise SystemExit("Expected cube, pyramid, prism and both truncated solids")
    if not result["polygonSideValuesPersisted"]:
        raise SystemExit("Expected polygon base side counts to persist")
    if not result["bisectorSelectionOrderCorrect"]:
        raise SystemExit("Expected the second selected point to be the angle vertex")
    if not result["bisectorDefaultLengthCorrect"]:
        raise SystemExit("Expected a default bisector length of five for arbitrary points")
    if not result["bisectorAdjustedLengthPersisted"]:
        raise SystemExit("Expected an adjusted bisector length to persist")
    if not result["lineEndpointsPersisted"]:
        raise SystemExit("Expected a straight line to persist both selected point references")
    if not result["lineDisplayLengthPersisted"]:
        raise SystemExit("Expected the visible straight-line length to persist")
    if not result["rayDirectionPersisted"]:
        raise SystemExit("Expected a ray to preserve its start and direction point order")
    if not result["rayDisplayLengthPersisted"]:
        raise SystemExit("Expected the visible ray length to persist")
    if not result["threePointMedianPersisted"]:
        raise SystemExit("Expected the second of three selected points to start the median")
    if not result["pointAndLineMedianPersisted"]:
        raise SystemExit("Expected a median built from a start point and a selected line")
    if not result["medianIntersectionPointNamed"]:
        raise SystemExit("Expected a named point where a median meets its base")
    if not result["automaticPointIdentityStable"]:
        raise SystemExit("Expected an automatic point to keep its id and custom label while moving")
    if not result["threePointAltitudePersisted"]:
        raise SystemExit("Expected the second of three selected points to start the altitude")
    if not result["pointAndLineAltitudePersisted"]:
        raise SystemExit("Expected an altitude built from a start point and a selected line")
    if not result["altitudeFootNamed"]:
        raise SystemExit("Expected a named point at the foot of an altitude")
    if not result["altitudeInspectorAvailable"]:
        raise SystemExit("Expected altitude properties and right-angle mark controls")
    if not result["perpendicularPersisted"]:
        raise SystemExit("Expected a perpendicular through a point to the selected line")
    if not result["perpendicularFootNamed"]:
        raise SystemExit("Expected a named point at the foot of a perpendicular")
    if not result["parallelPersisted"]:
        raise SystemExit("Expected a parallel line through a point")
    if not result["parallelLineHoverVisible"]:
        raise SystemExit("Expected a selectable line to be highlighted on hover")
    if not result["parallelByTwoPointsPersisted"]:
        raise SystemExit("Expected a parallel line direction defined by two points")
    if not result["midpointPersisted"]:
        raise SystemExit("Expected a linked point at the exact midpoint of the selected line")
    if not result["midpointInspectorAvailable"]:
        raise SystemExit("Expected the midpoint to remain a named, editable point")
    if not result["labelSceneResizable"]:
        raise SystemExit("Expected the scene label to resize from its corner handles")
    if result["pyramidVertexCount"] != 4:
        raise SystemExit("Expected three base vertices and one apex on a triangular pyramid")
    if result["prismVertexCount"] != 6:
        raise SystemExit("Expected six vertices on a triangular prism")
    if result["truncatedPyramidVertexCount"] != 12:
        raise SystemExit("Expected twelve vertices on a truncated hexagonal pyramid")
    if result["cubeVertexCount"] != 8 or result["truncatedConeCenterCount"] != 2:
        raise SystemExit("Expected cube vertices and truncated cone centers")
    if result["segmentEndpointFields"] != 2:
        raise SystemExit("Expected both segment endpoints in the inspector")
    if not any(": O" in value for value in result["anchorEndpointValues"]):
        raise SystemExit("Expected automatic point labels in the segment inspector")
    if not any(": O1" in value for value in result["anchorEndpointValues"]):
        raise SystemExit("Expected unique automatic center labels in the segment inspector")
    if not result["anchorRefsPersisted"]:
        raise SystemExit("Expected characteristic point references in the persisted scene draft")
    if result["autoBoxLabels"] != "ABCDEFGH":
        raise SystemExit("Expected automatic Latin labels on box vertices")
    if not result["centerSelectedForRename"]:
        raise SystemExit("Expected the sphere center to open the point name editor")
    if not result["renamedCenterPersisted"] or "S" not in result["renamedCenterHeading"]:
        raise SystemExit("Expected the renamed sphere center to persist and update the inspector")
    if not result["inspectorScrolledToSelection"]:
        raise SystemExit("Expected the right sidebar to scroll to the selected object properties")
    if "Параллелепипед" not in result["selectedInspectorHeading"]:
        raise SystemExit("Expected the selected object name in the inspector heading")
    if result["sampledColors"] < 8 or result["nonBlankSamples"] < 30:
        raise SystemExit("Canvas pixel check did not detect enough rendered detail")


if __name__ == "__main__":
    asyncio.run(main())

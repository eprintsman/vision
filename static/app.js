import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

const canvas = document.querySelector("#scene-canvas");
const canvasWrap = document.querySelector("#canvas-wrap");
const statusText = document.querySelector("#status-text");
const cameraPosition = document.querySelector("#camera-position");
const objectList = document.querySelector("#object-list");
const objectCount = document.querySelector("#object-count");
const propertyForm = document.querySelector("#property-form");
const inspectorHeading = document.querySelector("#inspector-heading");
const sceneNameInput = document.querySelector("#scene-name");
const sceneList = document.querySelector("#scene-list");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#f5f8fb");

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1000);
camera.position.set(7, 6, 8);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.08;
orbitControls.target.set(0, 0.6, 0);

const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setMode("translate");
transformControls.setSize(0.82);
scene.add(transformControls);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const objectRegistry = new Map();
const pickables = new Set();
const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0xd95d39);
selectionBox.visible = false;
scene.add(selectionBox);

const TYPE_LABELS = {
  box: "Параллелепипед",
  sphere: "Сфера",
  cylinder: "Цилиндр",
  cone: "Конус",
  pyramid: "Пирамида",
  point: "Точка",
  plane: "Плоскость",
  label: "Подпись",
};

const DEFAULTS = {
  box: {
    params: { width: 2.4, height: 1.8, depth: 2.0, label: "" },
    material: { color: "#457b9d", opacity: 0.72, visible: true },
  },
  sphere: {
    params: { radius: 1.1, label: "" },
    material: { color: "#2a9d8f", opacity: 0.68, visible: true },
  },
  cylinder: {
    params: { radius: 0.85, height: 2.3, label: "" },
    material: { color: "#7f6a93", opacity: 0.72, visible: true },
  },
  cone: {
    params: { radius: 1.0, height: 2.4, label: "" },
    material: { color: "#e07a5f", opacity: 0.74, visible: true },
  },
  pyramid: {
    params: { width: 2.2, depth: 2.2, height: 2.4, label: "" },
    material: { color: "#f2b84b", opacity: 0.78, visible: true },
  },
  point: {
    params: { radius: 0.1, label: "A" },
    material: { color: "#d95d39", opacity: 1, visible: true },
  },
  plane: {
    params: { width: 4.2, height: 3.2, label: "α" },
    material: { color: "#76b7b2", opacity: 0.32, visible: true },
    rotation: { x: -90, y: 0, z: 0 },
  },
  label: {
    params: { text: "Подпись", size: 0.42 },
    material: { color: "#18212b", opacity: 1, visible: true },
  },
};

const defaultCamera = {
  position: { x: 7, y: 6, z: 8 },
  target: { x: 0, y: 0.6, z: 0 },
};

let appState = {
  id: null,
  name: "Новая сцена",
  objects: [],
  camera: clone(defaultCamera),
  meta: { version: 1 },
};

let selectedId = null;
let controlMode = "translate";
let localSaveTimer = null;

initScene();
initEvents();
loadDraft();
rebuildObjects();
renderAllPanels();
refreshSceneList();
animate();

function initScene() {
  const grid = new THREE.GridHelper(24, 24, "#9aa8b4", "#d4dde5");
  grid.position.y = 0;
  scene.add(grid);

  const axes = new THREE.AxesHelper(3.2);
  axes.position.set(0, 0.01, 0);
  scene.add(axes);

  const ambient = new THREE.HemisphereLight("#ffffff", "#c9d6df", 1.8);
  scene.add(ambient);

  const key = new THREE.DirectionalLight("#ffffff", 2.1);
  key.position.set(5, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  scene.add(key);

  const fill = new THREE.DirectionalLight("#d8f0ff", 0.6);
  fill.position.set(-6, 5, -3);
  scene.add(fill);
}

function initEvents() {
  document.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => addObject(button.dataset.add));
  });

  document.querySelector("#mode-select").addEventListener("click", () => setControlMode("select"));
  document.querySelector("#mode-move").addEventListener("click", () => setControlMode("translate"));
  document.querySelector("#mode-rotate").addEventListener("click", () => setControlMode("rotate"));
  document.querySelector("#reset-camera").addEventListener("click", resetCamera);
  document.querySelector("#fit-scene").addEventListener("click", fitScene);

  document.querySelector("#new-scene").addEventListener("click", newScene);
  document.querySelector("#save-scene").addEventListener("click", saveScene);
  document.querySelector("#load-scene").addEventListener("click", loadSelectedScene);
  document.querySelector("#delete-scene").addEventListener("click", deleteSelectedScene);
  document.querySelector("#export-json").addEventListener("click", exportJson);
  document.querySelector("#export-png").addEventListener("click", exportPng);
  document.querySelector("#import-json").addEventListener("click", () => {
    document.querySelector("#import-json-file").click();
  });
  document.querySelector("#import-json-file").addEventListener("change", importJson);
  document.querySelector("#delete-object").addEventListener("click", deleteSelectedObject);

  sceneNameInput.addEventListener("input", () => {
    appState.name = sceneNameInput.value.trim() || "Новая сцена";
    markChanged("Название сцены обновлено");
  });

  propertyForm.addEventListener("input", handlePropertyInput);
  propertyForm.addEventListener("change", handlePropertyInput);

  objectList.addEventListener("click", (event) => {
    const row = event.target.closest("[data-object-id]");
    if (!row) return;
    selectObject(row.dataset.objectId);
  });

  canvas.addEventListener("pointerdown", handleCanvasPointer);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("resize", resizeRenderer);

  orbitControls.addEventListener("change", () => updateCameraStatus());

  transformControls.addEventListener("dragging-changed", (event) => {
    orbitControls.enabled = !event.value;
  });
  transformControls.addEventListener("objectChange", syncSelectedTransform);
  transformControls.addEventListener("mouseUp", () => {
    renderInspector();
    renderObjectList();
    markChanged("Объект перемещен");
  });

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function addObject(type) {
  if (!DEFAULTS[type]) return;

  const record = createObjectRecord(type);
  appState.objects.push(record);
  buildObject(record);
  selectObject(record.id);
  renderAllPanels();
  markChanged(`${TYPE_LABELS[type]} добавлен`);
}

function createObjectRecord(type) {
  const definition = DEFAULTS[type];
  const index = appState.objects.filter((item) => item.type === type).length + 1;
  const position = nextObjectPosition();
  const rotation = definition.rotation ? clone(definition.rotation) : { x: 0, y: 0, z: 0 };

  return {
    id: `${type}-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type,
    name: `${TYPE_LABELS[type]} ${index}`,
    transform: { position, rotation },
    params: clone(definition.params),
    material: clone(definition.material),
  };
}

function nextObjectPosition() {
  const count = appState.objects.length;
  const column = count % 3;
  const row = Math.floor(count / 3) % 3;
  return {
    x: round((column - 1) * 2.2),
    y: 1,
    z: round((row - 1) * 2.2),
  };
}

function rebuildObjects() {
  for (const group of objectRegistry.values()) {
    scene.remove(group);
    disposeObject(group);
  }
  objectRegistry.clear();
  pickables.clear();
  appState.objects.forEach(buildObject);
  attachTransform();
  updateSelectionBox();
}

function buildObject(record) {
  const previous = objectRegistry.get(record.id);
  if (previous) {
    scene.remove(previous);
    disposeObject(previous);
    objectRegistry.delete(record.id);
  }

  const group = new THREE.Group();
  group.name = record.name;
  group.userData.objectId = record.id;
  group.position.copy(vectorFrom(record.transform.position));
  group.rotation.set(
    THREE.MathUtils.degToRad(Number(record.transform.rotation.x) || 0),
    THREE.MathUtils.degToRad(Number(record.transform.rotation.y) || 0),
    THREE.MathUtils.degToRad(Number(record.transform.rotation.z) || 0),
  );
  group.visible = record.material.visible !== false;

  const material = createMaterial(record);
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: "#26323d",
    transparent: true,
    opacity: 0.72,
  });

  if (record.type === "box") {
    const geometry = new THREE.BoxGeometry(
      positive(record.params.width, 2),
      positive(record.params.height, 2),
      positive(record.params.depth, 2),
    );
    addMeshWithEdges(group, geometry, material, edgeMaterial, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2) / 2 + 0.32);
  }

  if (record.type === "sphere") {
    const geometry = new THREE.SphereGeometry(positive(record.params.radius, 1), 48, 24);
    addMeshWithEdges(group, geometry, material, edgeMaterial, record.id);
    addObjectLabel(group, record, positive(record.params.radius, 1) + 0.34);
  }

  if (record.type === "cylinder") {
    const geometry = new THREE.CylinderGeometry(
      positive(record.params.radius, 0.8),
      positive(record.params.radius, 0.8),
      positive(record.params.height, 2),
      48,
      1,
      false,
    );
    addMeshWithEdges(group, geometry, material, edgeMaterial, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2) / 2 + 0.32);
  }

  if (record.type === "cone") {
    const geometry = new THREE.ConeGeometry(
      positive(record.params.radius, 1),
      positive(record.params.height, 2),
      48,
    );
    addMeshWithEdges(group, geometry, material, edgeMaterial, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2) / 2 + 0.32);
  }

  if (record.type === "pyramid") {
    const geometry = createPyramidGeometry(
      positive(record.params.width, 2),
      positive(record.params.depth, 2),
      positive(record.params.height, 2.2),
    );
    addMeshWithEdges(group, geometry, material, edgeMaterial, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2.2) / 2 + 0.32);
  }

  if (record.type === "point") {
    const geometry = new THREE.SphereGeometry(positive(record.params.radius, 0.1), 24, 16);
    addMeshWithEdges(group, geometry, material, edgeMaterial, record.id);
    addObjectLabel(group, record, positive(record.params.radius, 0.1) + 0.2, true);
  }

  if (record.type === "plane") {
    const geometry = new THREE.PlaneGeometry(
      positive(record.params.width, 4),
      positive(record.params.height, 3),
    );
    const mesh = new THREE.Mesh(geometry, material);
    decoratePickable(mesh, record.id);
    group.add(mesh);

    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: "#0a6d6f", transparent: true, opacity: 0.9 }),
    );
    decoratePickable(outline, record.id);
    group.add(outline);
    group.add(createPlaneGrid(positive(record.params.width, 4), positive(record.params.height, 3), record.id));
    addObjectLabel(group, record, 0.18, true);
  }

  if (record.type === "label") {
    const sprite = createTextSprite(record.params.text || record.name, {
      color: record.material.color,
      worldHeight: positive(record.params.size, 0.42),
      opacity: positive(record.material.opacity, 1),
    });
    decoratePickable(sprite, record.id);
    group.add(sprite);
  }

  scene.add(group);
  objectRegistry.set(record.id, group);
  attachTransform();
  updateSelectionBox();
}

function addMeshWithEdges(group, geometry, material, edgeMaterial, objectId) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  decoratePickable(mesh, objectId);
  group.add(mesh);

  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 20), edgeMaterial.clone());
  decoratePickable(edges, objectId);
  group.add(edges);
}

function createMaterial(record) {
  if (record.type === "plane") {
    return new THREE.MeshBasicMaterial({
      color: record.material.color,
      transparent: true,
      opacity: clamp(Number(record.material.opacity), 0.05, 1),
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: record.material.color,
    transparent: Number(record.material.opacity) < 1,
    opacity: clamp(Number(record.material.opacity), 0.05, 1),
    roughness: 0.58,
    metalness: 0.04,
  });
}

function createPyramidGeometry(width, depth, height) {
  const hw = width / 2;
  const hd = depth / 2;
  const hh = height / 2;
  const geometry = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    -hw, -hh, -hd,
    hw, -hh, -hd,
    hw, -hh, hd,
    -hw, -hh, hd,
    0, hh, 0,
  ]);
  const indices = [
    0, 2, 1,
    0, 3, 2,
    0, 1, 4,
    1, 2, 4,
    2, 3, 4,
    3, 0, 4,
  ];
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createPlaneGrid(width, height, objectId) {
  const vertices = [];
  const vertical = 8;
  const horizontal = 6;
  for (let i = 0; i <= vertical; i += 1) {
    const x = -width / 2 + (width * i) / vertical;
    vertices.push(x, -height / 2, 0.004, x, height / 2, 0.004);
  }
  for (let i = 0; i <= horizontal; i += 1) {
    const y = -height / 2 + (height * i) / horizontal;
    vertices.push(-width / 2, y, 0.004, width / 2, y, 0.004);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  const material = new THREE.LineBasicMaterial({
    color: "#0a6d6f",
    transparent: true,
    opacity: 0.28,
  });
  const grid = new THREE.LineSegments(geometry, material);
  decoratePickable(grid, objectId);
  return grid;
}

function addObjectLabel(group, record, yOffset, force = false) {
  const text = record.params.label;
  if (!force && !text) return;
  if (!text) return;

  const sprite = createTextSprite(text, {
    color: "#18212b",
    worldHeight: record.type === "point" ? 0.34 : 0.38,
    opacity: 0.96,
  });
  sprite.position.set(0, yOffset, 0);
  decoratePickable(sprite, record.id);
  group.add(sprite);
}

function createTextSprite(text, options = {}) {
  const fontSize = 54;
  const paddingX = 18;
  const paddingY = 11;
  const scale = 2;
  const canvasElement = document.createElement("canvas");
  const context = canvasElement.getContext("2d");
  context.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
  const metrics = context.measureText(text);
  const width = Math.max(72, metrics.width + paddingX * 2);
  const height = fontSize + paddingY * 2;

  canvasElement.width = Math.ceil(width * scale);
  canvasElement.height = Math.ceil(height * scale);
  context.scale(scale, scale);
  context.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
  context.textBaseline = "middle";
  context.fillStyle = `rgba(255, 255, 255, ${options.opacity ?? 0.94})`;
  roundRect(context, 0, 0, width, height, 8);
  context.fill();
  context.strokeStyle = "rgba(24, 33, 43, 0.18)";
  context.lineWidth = 1;
  roundRect(context, 0.5, 0.5, width - 1, height - 1, 8);
  context.stroke();
  context.fillStyle = options.color || "#18212b";
  context.fillText(text, paddingX, height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvasElement);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    opacity: options.opacity ?? 1,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  const worldHeight = options.worldHeight || 0.38;
  sprite.scale.set((worldHeight * canvasElement.width) / canvasElement.height, worldHeight, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function roundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function decoratePickable(object, objectId) {
  object.userData.objectId = objectId;
  object.userData.pickable = true;
  pickables.add(object);
}

function selectObject(id) {
  selectedId = id && appState.objects.some((item) => item.id === id) ? id : null;
  attachTransform();
  updateSelectionBox();
  renderInspector();
  renderObjectList();
}

function attachTransform() {
  const group = selectedId ? objectRegistry.get(selectedId) : null;
  if (!group || controlMode === "select") {
    transformControls.detach();
    return;
  }
  transformControls.setMode(controlMode);
  transformControls.attach(group);
}

function setControlMode(mode) {
  controlMode = mode === "rotate" ? "rotate" : mode === "select" ? "select" : "translate";
  document.querySelector("#mode-select").classList.toggle("active", controlMode === "select");
  document.querySelector("#mode-move").classList.toggle("active", controlMode === "translate");
  document.querySelector("#mode-rotate").classList.toggle("active", controlMode === "rotate");
  attachTransform();
}

function updateSelectionBox() {
  const group = selectedId ? objectRegistry.get(selectedId) : null;
  if (!group || !group.visible) {
    selectionBox.visible = false;
    return;
  }
  selectionBox.setFromObject(group);
  selectionBox.visible = true;
}

function syncSelectedTransform() {
  const record = selectedRecord();
  const group = selectedId ? objectRegistry.get(selectedId) : null;
  if (!record || !group) return;

  record.transform.position = {
    x: round(group.position.x),
    y: round(group.position.y),
    z: round(group.position.z),
  };
  record.transform.rotation = {
    x: round(THREE.MathUtils.radToDeg(group.rotation.x)),
    y: round(THREE.MathUtils.radToDeg(group.rotation.y)),
    z: round(THREE.MathUtils.radToDeg(group.rotation.z)),
  };
  updateLiveTransformInputs(record);
  updateSelectionBox();
  persistDraftSoon();
}

function handleCanvasPointer(event) {
  if (transformControls.dragging) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const intersections = raycaster.intersectObjects(Array.from(pickables), true);
  if (intersections.length > 0) {
    selectObject(intersections[0].object.userData.objectId);
    return;
  }
  selectObject(null);
}

function renderAllPanels() {
  sceneNameInput.value = appState.name;
  renderInspector();
  renderObjectList();
  updateCounts();
  updateCameraStatus();
}

function renderObjectList() {
  if (!appState.objects.length) {
    objectList.innerHTML = `<div class="empty-state">Список пуст</div>`;
    updateCounts();
    return;
  }

  objectList.innerHTML = appState.objects
    .map((item) => {
      const material = item.material || {};
      const active = item.id === selectedId ? " active" : "";
      return `
        <button class="object-row${active}" data-object-id="${escapeHtml(item.id)}" type="button">
          <span class="object-main">
            <strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(TYPE_LABELS[item.type] || item.type)}</span>
          </span>
          <span class="swatch" style="background:${escapeHtml(material.color || "#457b9d")}"></span>
        </button>
      `;
    })
    .join("");
  updateCounts();
}

function renderInspector() {
  const record = selectedRecord();
  const deleteButton = document.querySelector("#delete-object");
  deleteButton.disabled = !record;

  if (!record) {
    inspectorHeading.textContent = "Свойства";
    propertyForm.innerHTML = `<div class="empty-state">Выберите объект</div>`;
    return;
  }

  inspectorHeading.textContent = TYPE_LABELS[record.type] || "Объект";
  propertyForm.innerHTML = [
    textField("Название", "name", record.name),
    checkField("Отображать", "material.visible", record.material.visible !== false),
    colorField("Цвет", "material.color", record.material.color),
    numberField("Прозрачность", "material.opacity", record.material.opacity, 0.05, 1, 0.05),
    vectorFields("Координаты", "transform.position", record.transform.position),
    vectorFields("Поворот", "transform.rotation", record.transform.rotation),
    ...paramFields(record),
  ].join("");
}

function paramFields(record) {
  if (record.type === "box") {
    return [
      vectorFields("Размеры", "params", {
        width: record.params.width,
        height: record.params.height,
        depth: record.params.depth,
      }, ["width", "height", "depth"], ["Ш", "В", "Г"]),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "sphere") {
    return [
      numberField("Радиус", "params.radius", record.params.radius, 0.05, 20, 0.05),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "cylinder" || record.type === "cone") {
    return [
      vectorFields("Размеры", "params", {
        radius: record.params.radius,
        height: record.params.height,
      }, ["radius", "height"], ["R", "H"], "two"),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "pyramid") {
    return [
      vectorFields("Размеры", "params", {
        width: record.params.width,
        height: record.params.height,
        depth: record.params.depth,
      }, ["width", "height", "depth"], ["Ш", "В", "Г"]),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "point") {
    return [
      numberField("Радиус", "params.radius", record.params.radius, 0.03, 2, 0.01),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "plane") {
    return [
      vectorFields("Размеры", "params", {
        width: record.params.width,
        height: record.params.height,
      }, ["width", "height"], ["Ш", "В"], "two"),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "label") {
    return [
      textField("Текст", "params.text", record.params.text || ""),
      numberField("Размер", "params.size", record.params.size, 0.12, 2, 0.02),
    ];
  }
  return [];
}

function textField(label, path, value) {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <input data-path="${escapeHtml(path)}" type="text" value="${escapeAttr(value ?? "")}" />
    </label>
  `;
}

function colorField(label, path, value) {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <input data-path="${escapeHtml(path)}" type="color" value="${escapeAttr(value || "#457b9d")}" />
    </label>
  `;
}

function numberField(label, path, value, min, max, step) {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <input
        data-path="${escapeHtml(path)}"
        type="number"
        value="${escapeAttr(value ?? 0)}"
        min="${min}"
        max="${max}"
        step="${step}"
      />
    </label>
  `;
}

function checkField(label, path, value) {
  return `
    <label class="check-field">
      <span>${escapeHtml(label)}</span>
      <input data-path="${escapeHtml(path)}" type="checkbox" ${value ? "checked" : ""} />
    </label>
  `;
}

function vectorFields(title, basePath, vector, keys = ["x", "y", "z"], labels = ["X", "Y", "Z"], extraClass = "") {
  const inputs = keys
    .map((key, index) => {
      return `
        <label class="mini-field">
          <span>${escapeHtml(labels[index])}</span>
          <input data-path="${escapeHtml(`${basePath}.${key}`)}" type="number" step="0.05" value="${escapeAttr(vector[key] ?? 0)}" />
        </label>
      `;
    })
    .join("");
  return `
    <div>
      <div class="vector-title">${escapeHtml(title)}</div>
      <div class="vector-grid ${extraClass}">
        ${inputs}
      </div>
    </div>
  `;
}

function handlePropertyInput(event) {
  const input = event.target.closest("[data-path]");
  if (!input) return;
  const record = selectedRecord();
  if (!record) return;

  const path = input.dataset.path;
  const value = readInputValue(input);
  setByPath(record, path, value);

  if (path === "name" && !record.name.trim()) {
    record.name = TYPE_LABELS[record.type] || "Объект";
  }

  buildObject(record);
  renderObjectList();
  markChanged("Свойства обновлены");
}

function updateLiveTransformInputs(record) {
  for (const axis of ["x", "y", "z"]) {
    const position = propertyForm.querySelector(`[data-path="transform.position.${axis}"]`);
    const rotation = propertyForm.querySelector(`[data-path="transform.rotation.${axis}"]`);
    if (position && document.activeElement !== position) {
      position.value = record.transform.position[axis];
    }
    if (rotation && document.activeElement !== rotation) {
      rotation.value = record.transform.rotation[axis];
    }
  }
}

function readInputValue(input) {
  if (input.type === "checkbox") return input.checked;
  if (input.type === "number") {
    const number = Number(input.value);
    return Number.isFinite(number) ? number : 0;
  }
  return input.value;
}

function deleteSelectedObject() {
  if (!selectedId) return;
  const index = appState.objects.findIndex((item) => item.id === selectedId);
  if (index === -1) return;
  const [removed] = appState.objects.splice(index, 1);
  const group = objectRegistry.get(removed.id);
  if (group) {
    scene.remove(group);
    disposeObject(group);
    objectRegistry.delete(removed.id);
  }
  selectedId = null;
  transformControls.detach();
  updateSelectionBox();
  renderAllPanels();
  markChanged("Объект удален");
}

function handleKeyDown(event) {
  const active = document.activeElement;
  const editing = active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName);
  if (editing) return;

  if (event.key === "Delete" || event.key === "Backspace") {
    deleteSelectedObject();
  }
  if (event.key.toLowerCase() === "v") setControlMode("select");
  if (event.key.toLowerCase() === "g") setControlMode("translate");
  if (event.key.toLowerCase() === "r") setControlMode("rotate");
}

function newScene() {
  appState = {
    id: null,
    name: "Новая сцена",
    objects: [],
    camera: clone(defaultCamera),
    meta: { version: 1 },
  };
  selectedId = null;
  applyCamera(appState.camera);
  rebuildObjects();
  renderAllPanels();
  markChanged("Создана новая сцена");
}

async function saveScene() {
  captureCamera();
  const payload = scenePayload();
  const url = appState.id ? `/api/scenes/${appState.id}` : "/api/scenes";
  const method = appState.id ? "PUT" : "POST";

  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const saved = await response.json();
    appState = normalizeScene(saved);
    sceneNameInput.value = appState.name;
    await refreshSceneList();
    setStatus("Сцена сохранена");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось сохранить сцену");
  }
}

async function refreshSceneList() {
  try {
    const response = await fetch("/api/scenes");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const scenes = await response.json();
    if (!scenes.length) {
      sceneList.innerHTML = `<option value="">Нет сохраненных сцен</option>`;
      return;
    }
    sceneList.innerHTML = scenes
      .map((item) => {
        const selected = item.id === appState.id ? "selected" : "";
        const count = `${item.object_count ?? 0}`;
        return `<option value="${escapeAttr(item.id)}" ${selected}>${escapeHtml(item.name)} · ${count}</option>`;
      })
      .join("");
  } catch (error) {
    console.error(error);
    sceneList.innerHTML = `<option value="">Список недоступен</option>`;
  }
}

async function loadSelectedScene() {
  const id = sceneList.value;
  if (!id) return;
  try {
    const response = await fetch(`/api/scenes/${id}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const sceneData = await response.json();
    appState = normalizeScene(sceneData);
    selectedId = null;
    applyCamera(appState.camera);
    rebuildObjects();
    renderAllPanels();
    setStatus("Сцена открыта");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось открыть сцену");
  }
}

async function deleteSelectedScene() {
  const id = sceneList.value;
  if (!id) return;
  try {
    const response = await fetch(`/api/scenes/${id}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (appState.id === id) {
      appState.id = null;
    }
    await refreshSceneList();
    setStatus("Сцена удалена");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось удалить сцену");
  }
}

async function exportJson() {
  captureCamera();
  let exported = scenePayload();
  try {
    const response = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exported),
    });
    if (response.ok) exported = await response.json();
  } catch (error) {
    console.warn(error);
  }

  downloadBlob(
    JSON.stringify(exported, null, 2),
    `${slugify(appState.name)}.json`,
    "application/json",
  );
  setStatus("JSON экспортирован");
}

function exportPng() {
  const wasBoxVisible = selectionBox.visible;
  const wasControlsVisible = transformControls.visible;
  selectionBox.visible = false;
  transformControls.visible = false;
  renderer.render(scene, camera);

  canvas.toBlob((blob) => {
    selectionBox.visible = wasBoxVisible;
    transformControls.visible = wasControlsVisible;
    if (!blob) {
      setStatus("PNG недоступен");
      return;
    }
    downloadBlob(blob, `${slugify(appState.name)}.png`, "image/png");
    setStatus("PNG экспортирован");
  }, "image/png");
}

function importJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const imported = JSON.parse(String(reader.result));
      appState = normalizeScene({ ...imported, id: null });
      selectedId = null;
      applyCamera(appState.camera);
      rebuildObjects();
      renderAllPanels();
      markChanged("JSON импортирован");
    } catch (error) {
      console.error(error);
      setStatus("Файл не прочитан");
    } finally {
      event.target.value = "";
    }
  });
  reader.readAsText(file);
}

function scenePayload() {
  return {
    name: appState.name || "Новая сцена",
    objects: appState.objects,
    camera: appState.camera,
    meta: { ...appState.meta, version: 1 },
  };
}

function normalizeScene(raw) {
  const objects = Array.isArray(raw.objects) ? raw.objects.map(normalizeRecord).filter(Boolean) : [];
  return {
    id: raw.id || null,
    name: raw.name || "Новая сцена",
    objects,
    camera: normalizeCamera(raw.camera),
    meta: { version: 1, ...(raw.meta || {}) },
  };
}

function normalizeRecord(raw) {
  if (!raw || !DEFAULTS[raw.type]) return null;
  const defaults = DEFAULTS[raw.type];
  const id = raw.id || `${raw.type}-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`;
  return {
    id,
    type: raw.type,
    name: raw.name || TYPE_LABELS[raw.type] || "Объект",
    transform: {
      position: { x: 0, y: 0, z: 0, ...(raw.transform?.position || {}) },
      rotation: { x: 0, y: 0, z: 0, ...(defaults.rotation || {}), ...(raw.transform?.rotation || {}) },
    },
    params: { ...clone(defaults.params), ...(raw.params || {}) },
    material: { ...clone(defaults.material), ...(raw.material || {}) },
  };
}

function normalizeCamera(raw) {
  return {
    position: { ...defaultCamera.position, ...(raw?.position || {}) },
    target: { ...defaultCamera.target, ...(raw?.target || {}) },
  };
}

function loadDraft() {
  const draft = localStorage.getItem("stereometry-3d-draft");
  if (!draft) return;
  try {
    appState = normalizeScene(JSON.parse(draft));
    applyCamera(appState.camera);
  } catch (error) {
    console.warn(error);
  }
}

function markChanged(message) {
  captureCamera();
  updateCounts();
  persistDraftSoon();
  setStatus(message);
}

function persistDraftSoon() {
  clearTimeout(localSaveTimer);
  localSaveTimer = setTimeout(() => {
    try {
      localStorage.setItem("stereometry-3d-draft", JSON.stringify(scenePayload()));
    } catch (error) {
      console.warn(error);
    }
  }, 180);
}

function captureCamera() {
  appState.camera = {
    position: {
      x: round(camera.position.x),
      y: round(camera.position.y),
      z: round(camera.position.z),
    },
    target: {
      x: round(orbitControls.target.x),
      y: round(orbitControls.target.y),
      z: round(orbitControls.target.z),
    },
  };
}

function applyCamera(cameraState) {
  const normalized = normalizeCamera(cameraState);
  camera.position.copy(vectorFrom(normalized.position));
  orbitControls.target.copy(vectorFrom(normalized.target));
  orbitControls.update();
}

function resetCamera() {
  applyCamera(defaultCamera);
  captureCamera();
  setStatus("Камера сброшена");
}

function fitScene() {
  if (!appState.objects.length) {
    resetCamera();
    return;
  }

  const box = new THREE.Box3();
  for (const group of objectRegistry.values()) {
    box.expandByObject(group);
  }
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const maxSize = Math.max(size.x, size.y, size.z, 2);
  const distance = maxSize * 1.65;
  camera.position.set(center.x + distance, center.y + distance * 0.74, center.z + distance);
  orbitControls.target.copy(center);
  orbitControls.update();
  captureCamera();
  setStatus("Сцена вписана");
}

function updateCameraStatus() {
  cameraPosition.textContent = `Камера ${round(camera.position.x)}, ${round(camera.position.y)}, ${round(camera.position.z)}`;
}

function updateCounts() {
  objectCount.textContent = String(appState.objects.length);
}

function setStatus(message) {
  statusText.textContent = message;
}

function animate() {
  resizeRenderer();
  orbitControls.update();
  updateSelectionBox();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function resizeRenderer() {
  const width = Math.max(1, canvasWrap.clientWidth);
  const height = Math.max(1, canvasWrap.clientHeight);
  const displayWidth = Math.floor(width * renderer.getPixelRatio());
  const displayHeight = Math.floor(height * renderer.getPixelRatio());
  if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
}

function selectedRecord() {
  return appState.objects.find((item) => item.id === selectedId) || null;
}

function vectorFrom(value) {
  return new THREE.Vector3(Number(value?.x) || 0, Number(value?.y) || 0, Number(value?.z) || 0);
}

function setByPath(target, path, value) {
  const parts = path.split(".");
  let cursor = target;
  while (parts.length > 1) {
    const part = parts.shift();
    if (!cursor[part] || typeof cursor[part] !== "object") cursor[part] = {};
    cursor = cursor[part];
  }
  cursor[parts[0]] = value;
}

function positive(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

function round(value) {
  return Number(Number(value).toFixed(2));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function slugify(value) {
  return String(value || "scene")
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    || "scene";
}

function downloadBlob(content, filename, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if (material.map) material.map.dispose();
        material.dispose();
      });
    }
    pickables.delete(child);
  });
}

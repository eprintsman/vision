import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

const canvas = document.querySelector("#scene-canvas");
const canvasWrap = document.querySelector("#canvas-wrap");
const appShell = document.querySelector(".app-shell");
const statusText = document.querySelector("#status-text");
const cameraPosition = document.querySelector("#camera-position");
const objectList = document.querySelector("#object-list");
const objectCount = document.querySelector("#object-count");
const propertyForm = document.querySelector("#property-form");
const inspectorHeading = document.querySelector("#inspector-heading");
const inspectorSection = document.querySelector(".inspector-section");
const rightSidebar = document.querySelector(".sidebar-right");
const sceneNameInput = document.querySelector("#scene-name");
const undoButton = document.querySelector("#undo-action");
const redoButton = document.querySelector("#redo-action");
const themeToggle = document.querySelector("#theme-toggle");
const lengthToggle = document.querySelector("#toggle-lengths");
const pointToolButton = document.querySelector("#point-tool");
const segmentToolButton = document.querySelector("#segment-tool");
const lineToolButton = document.querySelector("#line-tool");
const rayToolButton = document.querySelector("#ray-tool");
const bisectorToolButton = document.querySelector("#bisector-tool");
const medianToolButton = document.querySelector("#median-tool");
const altitudeToolButton = document.querySelector("#altitude-tool");
const perpendicularToolButton = document.querySelector("#perpendicular-tool");
const parallelToolButton = document.querySelector("#parallel-tool");
const midpointToolButton = document.querySelector("#midpoint-tool");
const planeToolButton = document.querySelector("#plane-tool");
const planimetryToolButton = document.querySelector("#planimetry-tool");
const planimetryLayer = document.querySelector("#planimetry-layer");
const planimetryWindow = document.querySelector("#planimetry-window");
const planimetryCanvas = document.querySelector("#planimetry-canvas");
const planimetryPlaneLabel = document.querySelector("#planimetry-plane-label");
const planimetryDragHandle = document.querySelector("#planimetry-drag-handle");
const planimetryResizeHandle = document.querySelector("#planimetry-resize-handle");
const planimetryPencilButton = document.querySelector("#planimetry-pencil");
const planimetryInkColor = document.querySelector("#planimetry-ink-color");
const planimetryClearButton = document.querySelector("#planimetry-clear");
const newSceneConfirmation = document.querySelector("#new-scene-confirmation");
const leftSidebarResizer = document.querySelector("#left-sidebar-resizer");
const rightSidebarResizer = document.querySelector("#right-sidebar-resizer");
const sceneList = document.querySelector("#scene-list");
const fileManagerOverlay = document.querySelector("#file-manager-overlay");
const fileManagerContent = document.querySelector("#file-manager-content");
const fileBreadcrumbs = document.querySelector("#file-breadcrumbs");
const newFolderForm = document.querySelector("#new-folder-form");
const newFolderNameInput = document.querySelector("#new-folder-name");
const authForm = document.querySelector("#auth-form");
const authBadge = document.querySelector("#auth-badge");
const authUserPanel = document.querySelector("#auth-user-panel");
const authNickname = document.querySelector("#auth-nickname");
const authEmail = document.querySelector("#auth-email");
const authIdentifierInput = document.querySelector("#auth-identifier");
const authRegisterNicknameInput = document.querySelector("#auth-register-nickname");
const authEmailInput = document.querySelector("#auth-email-input");
const authPasswordInput = document.querySelector("#auth-password");
const authPasswordToggle = document.querySelector("#auth-password-toggle");
const authSubmitLabel = document.querySelector("#auth-submit-label");
const authMessage = document.querySelector("#auth-message");

const AUTH_TOKEN_KEY = "vision-auth-token";
const DRAFT_STORAGE_KEY = "stereometry-3d-draft";
const UNSAVED_CHANGES_KEY = "vision-unsaved-changes";
const THEME_STORAGE_KEY = "vision-theme";
const HISTORY_LIMIT = 80;
const SIDEBAR_COLLAPSE_WIDTH = 56;
const SIDEBAR_DEFAULT_WIDTHS = {
  left: 272,
  right: 328,
};
const SIDEBAR_COMPACT_WIDTHS = {
  left: 230,
  right: 292,
};
const SCENE_THEMES = {
  light: {
    background: "#f5f8fb",
    gridCenter: "#9aa8b4",
    grid: "#d4dde5",
  },
  dark: {
    background: "#111821",
    gridCenter: "#516477",
    grid: "#2a3744",
  },
};
const initialTheme = normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY) || document.documentElement.dataset.theme);
document.documentElement.dataset.theme = initialTheme;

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
scene.background = new THREE.Color(SCENE_THEMES[initialTheme].background);
const planeIntersectionGroup = new THREE.Group();
planeIntersectionGroup.name = "plane-intersections";
scene.add(planeIntersectionGroup);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1000);
camera.position.set(7, 6, 8);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.08;
orbitControls.zoomToCursor = true;
orbitControls.target.set(0, 0.6, 0);

const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setMode("translate");
transformControls.setSize(0.82);
scene.add(transformControls);

const raycaster = new THREE.Raycaster();
raycaster.params.Line.threshold = 0.12;
const pointer = new THREE.Vector2();
const objectRegistry = new Map();
const pickables = new Set();
const pointPlacementTargets = new Set();
const pointPlacementBlockers = new Set();
const pointPlacementForbiddenLines = new Set();
const POINT_MARKER_RADIUS = 0.06;
const ROUND_SOLID_SEGMENTS = 96;
const POINT_OCCUPANCY_RADIUS = POINT_MARKER_RADIUS * 2.2;
let gridHelper = null;
const pointPlacementPreview = new THREE.Mesh(
  new THREE.SphereGeometry(POINT_MARKER_RADIUS, 24, 16),
  new THREE.MeshBasicMaterial({
    color: "#e63946",
    transparent: true,
    opacity: 0.62,
    depthTest: false,
    depthWrite: false,
  }),
);
pointPlacementPreview.visible = false;
pointPlacementPreview.renderOrder = 30;
scene.add(pointPlacementPreview);

const TYPE_LABELS = {
  box: "Параллелепипед",
  cube: "Куб",
  sphere: "Сфера",
  cylinder: "Цилиндр",
  cone: "Конус",
  pyramid: "Пирамида",
  prism: "Призма",
  truncatedCone: "Усечённый конус",
  truncatedPyramid: "Усечённая пирамида",
  point: "Точка",
  segment: "Отрезок",
  line: "Прямая",
  ray: "Луч",
  bisector: "Биссектриса",
  median: "Медиана",
  altitude: "Высота",
  perpendicular: "Перпендикуляр",
  parallel: "Параллельная прямая",
  plane: "Плоскость",
  label: "Подпись",
};

const GEOMETRY_TEXT_SYMBOLS = [
  { symbol: "∠", label: "Угол" },
  { symbol: "°", label: "Градус" },
  { symbol: "⟂", label: "Перпендикуляр" },
  { symbol: "√", label: "Квадратный корень" },
  { symbol: "△", label: "Треугольник" },
  { symbol: "≈", label: "Приблизительно равно" },
  { symbol: "∈", label: "Принадлежит" },
  { symbol: "∉", label: "Не принадлежит" },
  { symbol: "∋", label: "Содержит" },
  { symbol: "∌", label: "Не содержит" },
  { symbol: "∩", label: "Пересекается" },
  { symbol: "∩̸", label: "Не пересекается" },
  { symbol: "∃", label: "Существует" },
  { symbol: "∄", label: "Не существует" },
  { symbol: "∀", label: "Для любого" },
];

const DEFAULTS = {
  box: {
    params: { width: 2.4, height: 1.8, depth: 2.0, label: "" },
    material: { color: "#457b9d", opacity: 0.72, visible: true, filled: true },
  },
  cube: {
    params: { size: 2, label: "" },
    material: { color: "#5f7c8a", opacity: 0.74, visible: true, filled: true },
  },
  sphere: {
    params: { radius: 1.1, label: "" },
    material: { color: "#2a9d8f", opacity: 0.68, visible: true, filled: true },
  },
  cylinder: {
    params: { radius: 0.85, height: 2.3, label: "" },
    material: { color: "#7f6a93", opacity: 0.72, visible: true, filled: true },
  },
  cone: {
    params: { radius: 1.0, height: 2.4, label: "" },
    material: { color: "#e07a5f", opacity: 0.74, visible: true, filled: true },
  },
  pyramid: {
    params: { width: 2.2, depth: 2.2, height: 2.4, baseSides: 4, label: "" },
    material: { color: "#f2b84b", opacity: 0.78, visible: true, filled: true },
  },
  prism: {
    params: { width: 2.2, depth: 2.2, height: 2.4, baseSides: 6, label: "" },
    material: { color: "#4f8f78", opacity: 0.74, visible: true, filled: true },
  },
  truncatedCone: {
    params: { bottomRadius: 1.1, topRadius: 0.6, height: 2.4, label: "" },
    material: { color: "#c46c5a", opacity: 0.74, visible: true, filled: true },
  },
  truncatedPyramid: {
    params: {
      bottomWidth: 2.4,
      bottomDepth: 2.4,
      topWidth: 1.2,
      topDepth: 1.2,
      height: 2.4,
      baseSides: 4,
      label: "",
    },
    material: { color: "#b88746", opacity: 0.76, visible: true, filled: true },
  },
  point: {
    params: { radius: POINT_MARKER_RADIUS, label: "A" },
    material: { color: "#d95d39", opacity: 1, visible: true },
  },
  segment: {
    params: { startEndpoint: null, endEndpoint: null },
    material: { color: "#0f8b8d", opacity: 1, visible: true },
  },
  line: {
    params: { startEndpoint: null, endEndpoint: null, displayLength: 30 },
    material: { color: "#355f8a", opacity: 1, visible: true },
  },
  ray: {
    params: { startEndpoint: null, directionEndpoint: null, displayLength: 10 },
    material: { color: "#5d4777", opacity: 1, visible: true },
  },
  bisector: {
    params: {
      vertexEndpoint: null,
      firstRayEndpoint: null,
      secondRayEndpoint: null,
      length: 5,
      markColor: "#d95d39",
    },
    material: { color: "#0f8b8d", opacity: 1, visible: true },
  },
  median: {
    params: {
      vertexEndpoint: null,
      firstBaseEndpoint: null,
      secondBaseEndpoint: null,
      baseObjectId: null,
      markColor: "#d95d39",
    },
    material: { color: "#2f6f9f", opacity: 1, visible: true },
  },
  altitude: {
    params: {
      vertexEndpoint: null,
      firstBaseEndpoint: null,
      secondBaseEndpoint: null,
      baseObjectId: null,
      markColor: "#d95d39",
    },
    material: { color: "#7b4f9d", opacity: 1, visible: true },
  },
  perpendicular: {
    params: {
      pointEndpoint: null,
      firstBaseEndpoint: null,
      secondBaseEndpoint: null,
      baseObjectId: null,
      displayLength: 30,
      markColor: "#d95d39",
    },
    material: { color: "#8b5e34", opacity: 1, visible: true },
  },
  parallel: {
    params: {
      pointEndpoint: null,
      firstBaseEndpoint: null,
      secondBaseEndpoint: null,
      baseObjectId: null,
      displayLength: 30,
    },
    material: { color: "#347c63", opacity: 1, visible: true },
  },
  plane: {
    params: { width: 4.2, height: 3.2, label: "a", pointEndpoints: null },
    material: { color: "#76b7b2", opacity: 0.32, visible: true, filled: true },
    rotation: { x: -90, y: 0, z: 0 },
  },
  label: {
    params: { text: "Подпись", size: 0.42 },
    material: { color: "#18212b", opacity: 1, visible: true },
  },
};

const SOLID_TYPES = new Set([
  "box",
  "cube",
  "sphere",
  "cylinder",
  "cone",
  "truncatedCone",
  "pyramid",
  "prism",
  "truncatedPyramid",
]);

const defaultCamera = {
  position: { x: 7, y: 6, z: 8 },
  target: { x: 0, y: 0.6, z: 0 },
};

let appState = {
  id: null,
  folder_id: null,
  preview_data_url: null,
  name: "Новая сцена",
  objects: [],
  camera: clone(defaultCamera),
  meta: { version: 1, showLengths: true },
};

let selectedId = null;
let selectedAnchorEndpoint = null;
let controlMode = "translate";
let localSaveTimer = null;
let authMode = "login";
let authToken = localStorage.getItem(AUTH_TOKEN_KEY) || "";
let currentUser = null;
let undoStack = [];
let redoStack = [];
let isApplyingHistory = false;
let scheduledResizeFrame = null;
let hasUnsavedChanges = false;
let cleanSnapshot = null;
let currentTheme = initialTheme;
let constructionMode = null;
let pointPlacementPosition = null;
let segmentStartEndpoint = null;
let lineStartEndpoint = null;
let rayStartEndpoint = null;
let bisectorEndpoints = [];
let medianEndpoints = [];
let altitudeEndpoints = [];
let perpendicularPointEndpoint = null;
let parallelPointEndpoint = null;
let parallelBaseEndpoints = [];
let midpointEndpoints = [];
let planeEndpoints = [];
let planimetryEndpoints = [];
let planimetryView = null;
let planimetryDrawFrame = null;
let planimetryResizeObserver = null;
let planimetryPencilActive = false;
let planimetryCurrentStroke = null;
let newSceneConfirmationResolver = null;
let sceneSummaries = [];
let userFolders = [];
let activeFolderId = null;
let editingFileItem = null;
let draggedFileItem = null;
let planeIntersectionFrame = null;
let hoveredConstructionLineId = null;
let liveDependencyFrame = null;
let liveDependencyOwnerId = null;
let labelResizeState = null;

initScene();
initEvents();
loadDraft();
resetHistory();
if (!hasUnsavedChanges) {
  markSceneClean();
}
rebuildObjects();
renderAllPanels();
renderAuth();
restoreSession();
animate();

function initScene() {
  gridHelper = createSceneGrid();
  scene.add(gridHelper);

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
  initSidebarResizers();
  initPlanimetryWindow();

  document.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => {
      cancelConstructionMode({ silent: true });
      addObject(button.dataset.add);
    });
  });
  pointToolButton.addEventListener("click", togglePointTool);
  segmentToolButton.addEventListener("click", toggleSegmentTool);
  lineToolButton.addEventListener("click", toggleLineTool);
  rayToolButton.addEventListener("click", toggleRayTool);
  bisectorToolButton.addEventListener("click", toggleBisectorTool);
  medianToolButton.addEventListener("click", toggleMedianTool);
  altitudeToolButton.addEventListener("click", toggleAltitudeTool);
  perpendicularToolButton.addEventListener("click", togglePerpendicularTool);
  parallelToolButton.addEventListener("click", toggleParallelTool);
  midpointToolButton.addEventListener("click", toggleMidpointTool);
  planeToolButton.addEventListener("click", togglePlaneTool);
  planimetryToolButton.addEventListener("click", togglePlanimetryTool);

  document.querySelector("#mode-select").addEventListener("click", () => setControlMode("select"));
  document.querySelector("#mode-move").addEventListener("click", () => setControlMode("translate"));
  document.querySelector("#mode-rotate").addEventListener("click", () => setControlMode("rotate"));
  undoButton.addEventListener("click", undoAction);
  redoButton.addEventListener("click", redoAction);
  themeToggle.addEventListener("click", toggleTheme);
  lengthToggle.addEventListener("click", toggleLengthLabels);
  document.querySelector("#reset-camera").addEventListener("click", resetCamera);
  document.querySelector("#fit-scene").addEventListener("click", fitScene);

  document.querySelector("#new-scene").addEventListener("click", requestNewScene);
  document.querySelector("#save-scene").addEventListener("click", saveScene);
  document.querySelector("#load-scene").addEventListener("click", openFileManager);
  document.querySelector("#delete-scene").addEventListener("click", deleteSelectedScene);
  document.querySelector("#export-json").addEventListener("click", exportJson);
  document.querySelector("#export-png").addEventListener("click", exportPng);
  document.querySelector("#import-json").addEventListener("click", () => {
    document.querySelector("#import-json-file").click();
  });
  document.querySelector("#import-json-file").addEventListener("change", importJson);
  document.querySelector("#delete-object").addEventListener("click", deleteSelectedObject);
  document.querySelector("#file-manager-close").addEventListener("click", closeFileManager);
  document.querySelector("#planimetry-close").addEventListener("click", closePlanimetryWindow);
  planimetryPencilButton.addEventListener("click", togglePlanimetryPencil);
  planimetryClearButton.addEventListener("click", clearPlanimetryDrawing);
  planimetryCanvas.addEventListener("pointerdown", startPlanimetryStroke);
  planimetryCanvas.addEventListener("pointermove", continuePlanimetryStroke);
  planimetryCanvas.addEventListener("pointerup", finishPlanimetryStroke);
  planimetryCanvas.addEventListener("pointercancel", finishPlanimetryStroke);
  document.querySelector("#new-scene-save").addEventListener("click", () => {
    resolveNewSceneConfirmation("save");
  });
  document.querySelector("#new-scene-discard").addEventListener("click", () => {
    resolveNewSceneConfirmation("discard");
  });
  document.querySelector("#new-scene-cancel").addEventListener("click", () => {
    resolveNewSceneConfirmation("cancel");
  });
  newSceneConfirmation.addEventListener("click", (event) => {
    if (event.target === newSceneConfirmation) {
      resolveNewSceneConfirmation("cancel");
    }
  });
  document.querySelector("#file-new-folder").addEventListener("click", showNewFolderForm);
  document.querySelector("#new-folder-cancel").addEventListener("click", hideNewFolderForm);
  document.querySelector("#file-save-here").addEventListener("click", saveSceneToActiveFolder);
  newFolderForm.addEventListener("submit", createFolderFromForm);
  fileManagerOverlay.addEventListener("click", handleFileManagerClick);
  fileManagerOverlay.addEventListener("dragstart", handleFileManagerDragStart);
  fileManagerOverlay.addEventListener("dragover", handleFileManagerDragOver);
  fileManagerOverlay.addEventListener("dragleave", handleFileManagerDragLeave);
  fileManagerOverlay.addEventListener("drop", handleFileManagerDrop);
  fileManagerOverlay.addEventListener("dragend", clearFileManagerDragState);
  fileManagerContent.addEventListener("keydown", handleFileManagerKeyDown);
  fileManagerContent.addEventListener("focusout", handleFileManagerFocusOut);

  authForm.addEventListener("submit", handleAuthSubmit);
  authPasswordToggle.addEventListener("click", togglePasswordVisibility);
  document.querySelector("#auth-logout").addEventListener("click", logout);
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
  });

  sceneNameInput.addEventListener("input", () => {
    appState.name = sceneNameInput.value.trim() || "Новая сцена";
    markChanged("Название сцены обновлено");
  });

  propertyForm.addEventListener("input", handlePropertyInput);
  propertyForm.addEventListener("change", handlePropertyInput);
  propertyForm.addEventListener("pointerdown", handleGeometrySymbolPointerDown);
  propertyForm.addEventListener("click", insertGeometryTextSymbol);

  objectList.addEventListener("click", (event) => {
    const row = event.target.closest("[data-object-id]");
    if (!row) return;
    handleObjectSelection(row.dataset.objectId);
  });

  canvas.addEventListener("pointerdown", handleCanvasPointer);
  canvas.addEventListener("dblclick", handleCanvasDoubleClick);
  canvas.addEventListener("pointermove", handlePointPlacementPointerMove);
  canvas.addEventListener("pointermove", handleConstructionHover);
  canvas.addEventListener("pointermove", handleLabelResizeHover);
  canvas.addEventListener("pointerleave", handleCanvasPointerLeave);
  window.addEventListener("pointermove", continueLabelSceneResize);
  window.addEventListener("pointerup", finishLabelSceneResize);
  window.addEventListener("pointercancel", finishLabelSceneResize);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("resize", handleWindowResize);
  window.addEventListener("beforeunload", handleBeforeUnload);

  orbitControls.addEventListener("change", () => updateCameraStatus());

  transformControls.addEventListener("dragging-changed", (event) => {
    orbitControls.enabled = !event.value;
  });
  transformControls.addEventListener("objectChange", syncSelectedTransform);
  transformControls.addEventListener("mouseUp", () => {
    flushLiveDependencyRebuild();
    rebuildConnectedSegments(selectedId);
    synchronizeAutomaticIntersectionPoints();
    renderInspector();
    renderObjectList();
    markChanged("Объект перемещен");
  });

  if (window.lucide) {
    window.lucide.createIcons();
  }
  updateThemeButton();
}

function normalizeTheme(theme) {
  return theme === "dark" ? "dark" : "light";
}

function toggleTheme() {
  setTheme(currentTheme === "dark" ? "light" : "dark");
}

function setTheme(theme, options = {}) {
  currentTheme = normalizeTheme(theme);
  document.documentElement.dataset.theme = currentTheme;
  applySceneTheme();
  updateThemeButton();

  if (options.persist === false) return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
  } catch (error) {
    console.warn(error);
  }
}

function updateThemeButton() {
  const isDark = currentTheme === "dark";
  const label = isDark ? "Включить светлую тему" : "Включить темную тему";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
}

function toggleLengthLabels() {
  appState.meta.showLengths = appState.meta.showLengths === false;
  updateLengthToggle();
  rebuildObjects();
  markChanged(appState.meta.showLengths ? "Длины показаны" : "Длины скрыты");
}

function updateLengthToggle() {
  const visible = appState.meta.showLengths !== false;
  const label = visible ? "Скрыть длины" : "Показать длины";
  lengthToggle.classList.toggle("active", visible);
  lengthToggle.setAttribute("aria-pressed", String(visible));
  lengthToggle.setAttribute("aria-label", label);
  lengthToggle.title = label;
}

function createSceneGrid() {
  const theme = SCENE_THEMES[currentTheme];
  const grid = new THREE.GridHelper(24, 24, theme.gridCenter, theme.grid);
  grid.position.y = 0;
  return grid;
}

function applySceneTheme() {
  const theme = SCENE_THEMES[currentTheme];
  scene.background.set(theme.background);

  if (gridHelper) {
    scene.remove(gridHelper);
    disposeObject(gridHelper);
    gridHelper = createSceneGrid();
    scene.add(gridHelper);
  }

  rebuildObjects();
}

function setAuthMode(mode) {
  setPasswordVisibility(false);
  authMode = mode === "register" ? "register" : "login";
  authForm.dataset.mode = authMode;
  authForm.autocomplete = "off";
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.authMode === authMode);
  });
  authIdentifierInput.required = authMode === "login";
  authRegisterNicknameInput.required = authMode === "register";
  authEmailInput.required = authMode === "register";
  authPasswordInput.required = true;
  authIdentifierInput.autocomplete = "off";
  authRegisterNicknameInput.autocomplete = "off";
  authEmailInput.autocomplete = "off";
  authPasswordInput.autocomplete = authMode === "register" ? "new-password" : "off";
  authPasswordInput.name = authMode === "register" ? "register-password" : "login-password";
  if (authMode === "register") {
    clearRegistrationFields();
    requestAnimationFrame(clearRegistrationFields);
  }
  authSubmitLabel.textContent = authMode === "register" ? "Создать аккаунт" : "Войти";
  setAuthMessage("");
}

function togglePasswordVisibility() {
  setPasswordVisibility(authPasswordInput.type === "password");
  authPasswordInput.focus({ preventScroll: true });
}

function setPasswordVisibility(isVisible) {
  const visible = Boolean(isVisible);
  authPasswordInput.type = visible ? "text" : "password";
  authPasswordToggle.setAttribute("aria-pressed", String(visible));
  authPasswordToggle.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
  authPasswordToggle.title = visible ? "Скрыть пароль" : "Показать пароль";
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  setAuthMessage("");

  const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
  const payload =
    authMode === "register"
      ? {
          nickname: authRegisterNicknameInput.value.trim(),
          email: authEmailInput.value.trim(),
          password: authPasswordInput.value,
        }
      : {
          identifier: authIdentifierInput.value.trim(),
          password: authPasswordInput.value,
        };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(await readApiError(response, "Не удалось войти"));

    const data = await response.json();
    setAuthState(data.token, data.user);
    clearAuthForm();
    await refreshSceneList();
    setStatus(authMode === "register" ? "Аккаунт создан" : "Вход выполнен");
  } catch (error) {
    setAuthMessage(error.message, true);
  }
}

async function restoreSession() {
  if (!authToken) {
    updateSceneAccess();
    return;
  }

  try {
    const response = await authFetch("/api/auth/me");
    if (!response.ok) throw new Error("Сессия завершена");
    currentUser = await response.json();
  } catch (error) {
    console.warn(error);
    clearAuthState();
  } finally {
    renderAuth();
    await refreshSceneList();
  }
}

async function logout() {
  try {
    if (authToken) {
      await authFetch("/api/auth/logout", { method: "POST" });
    }
  } catch (error) {
    console.warn(error);
  } finally {
    clearAuthState();
    requestAnimationFrame(clearAuthForm);
    resetToEmptyScene();
    setStatus("Вы вышли из аккаунта");
  }
}

function setAuthState(token, user) {
  authToken = token || "";
  currentUser = user || null;
  if (authToken) {
    localStorage.setItem(AUTH_TOKEN_KEY, authToken);
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
  renderAuth();
}

function clearAuthState() {
  authToken = "";
  currentUser = null;
  authMode = "login";
  sceneSummaries = [];
  userFolders = [];
  activeFolderId = null;
  closeFileManager();
  localStorage.removeItem(AUTH_TOKEN_KEY);
  clearAuthForm();
  renderAuth();
  updateSceneAccess();
}

function renderAuth() {
  const signedIn = Boolean(currentUser);
  authForm.hidden = signedIn;
  authUserPanel.hidden = !signedIn;
  authBadge.textContent = signedIn ? "В аккаунте" : "Гость";
  authBadge.classList.toggle("active", signedIn);
  authNickname.textContent = currentUser?.nickname || "";
  authEmail.textContent = currentUser?.email || "";
  setAuthMode(authMode);
  updateSceneAccess();
}

function updateSceneAccess() {
  const signedIn = Boolean(currentUser);
  sceneList.disabled = !signedIn;
  document.querySelector("#save-scene").disabled = false;
  document.querySelector("#load-scene").disabled = !signedIn;
  document.querySelector("#delete-scene").disabled = !signedIn || !appState.id;
  if (!signedIn) {
    sceneList.innerHTML = `<option value="">Войдите в аккаунт</option>`;
  }
}

function authFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  return fetch(url, { ...options, headers });
}

async function readApiError(response, fallback) {
  try {
    const data = await response.json();
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail.length) {
      return data.detail[0].msg || fallback;
    }
  } catch (error) {
    console.warn(error);
  }
  return fallback;
}

function handleUnauthorized() {
  clearAuthState();
  showAuthPrompt("Войдите или зарегистрируйтесь, чтобы продолжить");
  setStatus("Войдите в аккаунт");
}

function setAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle("error", isError);
}

function clearAuthForm() {
  authForm.reset();
  setPasswordVisibility(false);
  authIdentifierInput.value = "";
  authRegisterNicknameInput.value = "";
  authEmailInput.value = "";
  authPasswordInput.value = "";
  setAuthMessage("");
}

function clearRegistrationFields() {
  setPasswordVisibility(false);
  authRegisterNicknameInput.value = "";
  authEmailInput.value = "";
  authPasswordInput.value = "";
}

function showAuthPrompt(message = "Войдите или зарегистрируйтесь, чтобы сохранить сцену") {
  if (window.innerWidth > 880) {
    const defaultWidth = defaultSidebarWidth("right");
    if (currentSidebarWidth("right") < defaultWidth) {
      setSidebarWidth("right", defaultWidth);
    }
  }

  setAuthMode("login");
  setAuthMessage(message);
  authForm.hidden = false;
  authUserPanel.hidden = true;

  requestAnimationFrame(() => {
    authForm.scrollIntoView({ block: "nearest", behavior: "smooth" });
    authIdentifierInput.focus({ preventScroll: true });
  });
}

function initSidebarResizers() {
  setSidebarWidth("left", defaultSidebarWidth("left"));
  setSidebarWidth("right", defaultSidebarWidth("right"));

  bindSidebarResizer(leftSidebarResizer, "left");
  bindSidebarResizer(rightSidebarResizer, "right");
}

function bindSidebarResizer(handle, side) {
  if (!handle) return;

  handle.setAttribute("aria-valuemin", "0");
  handle.setAttribute("aria-valuemax", String(maxSidebarWidth()));

  handle.addEventListener("pointerdown", (event) => {
    if (window.innerWidth <= 880) return;
    event.preventDefault();

    const startX = event.clientX;
    const startWidth = currentSidebarWidth(side);

    handle.classList.add("active");
    document.body.classList.add("resizing-sidebar");
    handle.setPointerCapture?.(event.pointerId);

    const move = (moveEvent) => {
      const delta = moveEvent.clientX - startX;
      const nextWidth = side === "left" ? startWidth + delta : startWidth - delta;
      setSidebarWidth(side, nextWidth);
    };

    const stop = () => {
      handle.classList.remove("active");
      document.body.classList.remove("resizing-sidebar");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      setSidebarWidth(side, currentSidebarWidth(side));
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  });

  handle.addEventListener("dblclick", () => {
    const nextWidth = currentSidebarWidth(side) === 0 ? defaultSidebarWidth(side) : 0;
    setSidebarWidth(side, nextWidth);
  });
}

function initPlanimetryWindow() {
  if (!planimetryWindow) return;

  planimetryDragHandle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("button, input")) return;
    event.preventDefault();
    const rect = planimetryWindow.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;

    planimetryWindow.classList.add("dragging");
    planimetryDragHandle.setPointerCapture?.(event.pointerId);

    const move = (moveEvent) => {
      const maximumLeft = Math.max(12, window.innerWidth - rect.width - 12);
      const maximumTop = Math.max(12, window.innerHeight - rect.height - 12);
      const left = clamp(rect.left + moveEvent.clientX - startX, 12, maximumLeft);
      const top = clamp(rect.top + moveEvent.clientY - startY, 12, maximumTop);
      planimetryWindow.style.left = `${left}px`;
      planimetryWindow.style.top = `${top}px`;
    };

    const stop = () => {
      planimetryWindow.classList.remove("dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  });

  planimetryResizeHandle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = planimetryWindow.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;

    planimetryWindow.classList.add("resizing");
    planimetryResizeHandle.setPointerCapture?.(event.pointerId);

    const move = (moveEvent) => {
      const minWidth = Math.min(360, Math.max(220, window.innerWidth - 24));
      const minHeight = Math.min(300, Math.max(220, window.innerHeight - 24));
      const maxWidth = Math.max(minWidth, window.innerWidth - rect.left - 12);
      const maxHeight = Math.max(minHeight, window.innerHeight - rect.top - 12);
      planimetryWindow.style.width = `${clamp(
        rect.width + moveEvent.clientX - startX,
        minWidth,
        maxWidth,
      )}px`;
      planimetryWindow.style.height = `${clamp(
        rect.height + moveEvent.clientY - startY,
        minHeight,
        maxHeight,
      )}px`;
    };

    const stop = () => {
      planimetryWindow.classList.remove("resizing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      schedulePlanimetryDrawing();
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  });

  planimetryResizeObserver = new ResizeObserver(schedulePlanimetryDrawing);
  planimetryResizeObserver.observe(planimetryWindow);
}

function openPlanimetryWindow(endpoints) {
  const positions = planeEndpointPositions(endpoints);
  if (!positions) {
    setStatus("Не удалось определить выбранную плоскость");
    return;
  }

  planimetryView = { endpoints: endpoints.map(clone), strokes: [] };
  planimetryPlaneLabel.textContent = `Плоскость ${endpoints
    .map(planimetryEndpointLabel)
    .join(" · ")}`;

  const width = Math.min(760, Math.max(220, window.innerWidth - 24));
  const height = Math.min(560, Math.max(220, window.innerHeight - 24));
  planimetryWindow.style.width = `${width}px`;
  planimetryWindow.style.height = `${height}px`;
  planimetryWindow.style.left = `${Math.max(12, (window.innerWidth - width) / 2)}px`;
  planimetryWindow.style.top = `${Math.max(12, (window.innerHeight - height) / 2)}px`;
  planimetryLayer.hidden = false;
  schedulePlanimetryDrawing();
}

function closePlanimetryWindow() {
  planimetryLayer.hidden = true;
  planimetryView = null;
  planimetryCurrentStroke = null;
  setPlanimetryPencilActive(false);
  if (planimetryDrawFrame !== null) {
    cancelAnimationFrame(planimetryDrawFrame);
    planimetryDrawFrame = null;
  }
}

function setPlanimetryPencilActive(active) {
  planimetryPencilActive = Boolean(active);
  planimetryPencilButton.classList.toggle("active", planimetryPencilActive);
  planimetryPencilButton.setAttribute(
    "aria-pressed",
    String(planimetryPencilActive),
  );
  planimetryCanvas.classList.toggle(
    "pencil-active",
    planimetryPencilActive,
  );
}

function togglePlanimetryPencil() {
  setPlanimetryPencilActive(!planimetryPencilActive);
}

function clearPlanimetryDrawing() {
  if (!planimetryView) return;
  planimetryView.strokes = [];
  planimetryCurrentStroke = null;
  schedulePlanimetryDrawing();
}

function planimetryPointerPosition(event) {
  const rect = planimetryCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
    y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
  };
}

function startPlanimetryStroke(event) {
  if (!planimetryPencilActive || !planimetryView || event.button !== 0) return;
  const point = planimetryPointerPosition(event);
  if (!point) return;
  event.preventDefault();
  try {
    planimetryCanvas.setPointerCapture?.(event.pointerId);
  } catch {
    // Synthetic events used by browser checks do not own a native pointer.
  }
  planimetryCurrentStroke = {
    color: planimetryInkColor.value || "#d95d39",
    points: [point],
  };
  planimetryView.strokes.push(planimetryCurrentStroke);
  schedulePlanimetryDrawing();
}

function continuePlanimetryStroke(event) {
  if (!planimetryCurrentStroke || !planimetryPencilActive) return;
  const point = planimetryPointerPosition(event);
  if (!point) return;
  event.preventDefault();
  const previous =
    planimetryCurrentStroke.points[planimetryCurrentStroke.points.length - 1];
  if (
    previous &&
    Math.hypot(point.x - previous.x, point.y - previous.y) < 0.0015
  ) {
    return;
  }
  planimetryCurrentStroke.points.push(point);
  schedulePlanimetryDrawing();
}

function finishPlanimetryStroke(event) {
  if (!planimetryCurrentStroke) return;
  try {
    planimetryCanvas.releasePointerCapture?.(event.pointerId);
  } catch {
    // The pointer can already be released when leaving or resizing the window.
  }
  planimetryCurrentStroke = null;
}

function planimetryEndpointLabel(endpoint) {
  const normalized = normalizeEndpoint(endpoint);
  const owner = appState.objects.find((item) => item.id === normalized?.objectId);
  if (!owner) return "?";
  if (normalized.kind === "point") {
    return String(owner.params?.label || owner.name || "Точка").trim();
  }
  return anchorDisplayLabel(owner, normalized.anchorKey);
}

function clampPlanimetryWindow() {
  if (planimetryLayer.hidden) return;
  const rect = planimetryWindow.getBoundingClientRect();
  const width = Math.min(rect.width, Math.max(220, window.innerWidth - 24));
  const height = Math.min(rect.height, Math.max(220, window.innerHeight - 24));
  planimetryWindow.style.width = `${width}px`;
  planimetryWindow.style.height = `${height}px`;
  planimetryWindow.style.left = `${clamp(
    rect.left,
    12,
    Math.max(12, window.innerWidth - width - 12),
  )}px`;
  planimetryWindow.style.top = `${clamp(
    rect.top,
    12,
    Math.max(12, window.innerHeight - height - 12),
  )}px`;
  schedulePlanimetryDrawing();
}

function defaultSidebarWidth(side) {
  const widths = window.innerWidth <= 1120 ? SIDEBAR_COMPACT_WIDTHS : SIDEBAR_DEFAULT_WIDTHS;
  return widths[side];
}

function maxSidebarWidth() {
  return Math.max(0, Math.floor((window.innerWidth - 16) / 3));
}

function normalizeSidebarWidth(width) {
  const value = Number(width);
  if (!Number.isFinite(value) || value <= SIDEBAR_COLLAPSE_WIDTH) {
    return 0;
  }
  return clamp(value, 0, maxSidebarWidth());
}

function currentSidebarWidth(side) {
  const value = getComputedStyle(appShell).getPropertyValue(`--${side}-sidebar-width`);
  return Number.parseFloat(value) || 0;
}

function setSidebarWidth(side, width) {
  const normalized = normalizeSidebarWidth(width);
  appShell.style.setProperty(`--${side}-sidebar-width`, `${normalized}px`);
  appShell.classList.toggle(`${side}-sidebar-collapsed`, normalized === 0);

  const handle = side === "left" ? leftSidebarResizer : rightSidebarResizer;
  handle?.setAttribute("aria-valuenow", String(normalized));
  handle?.setAttribute("aria-valuemax", String(maxSidebarWidth()));

  scheduleViewportResize();
}

function clampSidebarWidths() {
  for (const side of ["left", "right"]) {
    const width = currentSidebarWidth(side);
    if (width > maxSidebarWidth()) {
      setSidebarWidth(side, width);
    }
  }
}

function handleWindowResize() {
  clampSidebarWidths();
  clampPlanimetryWindow();
  scheduleViewportResize();
}

function handleBeforeUnload(event) {
  if (!hasUnsavedChanges) return;

  event.preventDefault();
  event.returnValue = "";
  return "";
}

function scheduleViewportResize() {
  resizeRenderer();

  if (scheduledResizeFrame !== null) {
    cancelAnimationFrame(scheduledResizeFrame);
  }

  scheduledResizeFrame = requestAnimationFrame(() => {
    resizeRenderer();
    orbitControls.update();

    scheduledResizeFrame = requestAnimationFrame(() => {
      scheduledResizeFrame = null;
      resizeRenderer();
      orbitControls.update();
    });
  });
}

function togglePointTool() {
  if (constructionMode === "point") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "point";
  pointPlacementPosition = null;
  pointToolButton.classList.add("active");
  pointToolButton.setAttribute("aria-pressed", "true");
  canvas.classList.add("point-placement-active");
  setControlMode("select", { keepConstruction: true });
  setStatus("Точка: наведите курсор на линию, ребро или поверхность");
}

function toggleSegmentTool() {
  if (constructionMode === "segment") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "segment";
  segmentStartEndpoint = null;
  segmentToolButton.classList.add("active");
  segmentToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Отрезок: выберите первую точку, вершину или центр");
}

function toggleLineTool() {
  if (constructionMode === "line") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "line";
  lineStartEndpoint = null;
  lineToolButton.classList.add("active");
  lineToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Прямая: выберите первую точку, вершину или центр");
}

function toggleRayTool() {
  if (constructionMode === "ray") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "ray";
  rayStartEndpoint = null;
  rayToolButton.classList.add("active");
  rayToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Луч: выберите точку начала, вершину или центр");
}

function togglePlaneTool() {
  if (constructionMode === "plane") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "plane";
  planeEndpoints = [];
  planeToolButton.classList.add("active");
  planeToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Плоскость: выберите первую точку");
}

function togglePlanimetryTool() {
  if (constructionMode === "planimetry") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "planimetry";
  planimetryEndpoints = [];
  planimetryToolButton.classList.add("active");
  planimetryToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Сечение: выберите первую точку плоскости");
}

function toggleBisectorTool() {
  if (constructionMode === "bisector") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "bisector";
  bisectorEndpoints = [];
  bisectorToolButton.classList.add("active");
  bisectorToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Биссектриса: выберите точку на первой стороне угла");
}

function toggleMedianTool() {
  if (constructionMode === "median") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "median";
  medianEndpoints = [];
  medianToolButton.classList.add("active");
  medianToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Медиана: выберите точку, затем отрезок, либо выберите три точки");
}

function toggleAltitudeTool() {
  if (constructionMode === "altitude") {
    cancelConstructionMode();
    return;
  }

  cancelConstructionMode({ silent: true });
  constructionMode = "altitude";
  altitudeEndpoints = [];
  altitudeToolButton.classList.add("active");
  altitudeToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Высота: выберите точку, затем прямую, либо выберите три точки");
}

function togglePerpendicularTool() {
  if (constructionMode === "perpendicular") {
    cancelConstructionMode();
    return;
  }
  cancelConstructionMode({ silent: true });
  constructionMode = "perpendicular";
  perpendicularPointEndpoint = null;
  perpendicularToolButton.classList.add("active");
  perpendicularToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Перпендикуляр: выберите точку, через которую он будет проходить");
}

function toggleParallelTool() {
  if (constructionMode === "parallel") {
    cancelConstructionMode();
    return;
  }
  cancelConstructionMode({ silent: true });
  constructionMode = "parallel";
  parallelPointEndpoint = null;
  parallelBaseEndpoints = [];
  parallelToolButton.classList.add("active");
  parallelToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Параллельная прямая: выберите точку, через которую она будет проходить");
}

function toggleMidpointTool() {
  if (constructionMode === "midpoint") {
    cancelConstructionMode();
    return;
  }
  cancelConstructionMode({ silent: true });
  constructionMode = "midpoint";
  midpointEndpoints = [];
  midpointToolButton.classList.add("active");
  midpointToolButton.setAttribute("aria-pressed", "true");
  setControlMode("select", { keepConstruction: true });
  setStatus("Середина: выберите отрезок или две соединённые точки");
}

function cancelConstructionMode(options = {}) {
  const wasActive = constructionMode !== null;
  constructionMode = null;
  pointPlacementPosition = null;
  segmentStartEndpoint = null;
  lineStartEndpoint = null;
  rayStartEndpoint = null;
  bisectorEndpoints = [];
  medianEndpoints = [];
  altitudeEndpoints = [];
  perpendicularPointEndpoint = null;
  parallelPointEndpoint = null;
  parallelBaseEndpoints = [];
  setConstructionLineHover(null);
  midpointEndpoints = [];
  planeEndpoints = [];
  planimetryEndpoints = [];
  pointToolButton.classList.remove("active");
  pointToolButton.setAttribute("aria-pressed", "false");
  canvas.classList.remove("point-placement-active");
  hidePointPlacementPreview();
  segmentToolButton.classList.remove("active");
  segmentToolButton.setAttribute("aria-pressed", "false");
  lineToolButton.classList.remove("active");
  lineToolButton.setAttribute("aria-pressed", "false");
  rayToolButton.classList.remove("active");
  rayToolButton.setAttribute("aria-pressed", "false");
  bisectorToolButton.classList.remove("active");
  bisectorToolButton.setAttribute("aria-pressed", "false");
  medianToolButton.classList.remove("active");
  medianToolButton.setAttribute("aria-pressed", "false");
  altitudeToolButton.classList.remove("active");
  altitudeToolButton.setAttribute("aria-pressed", "false");
  perpendicularToolButton.classList.remove("active");
  perpendicularToolButton.setAttribute("aria-pressed", "false");
  parallelToolButton.classList.remove("active");
  parallelToolButton.setAttribute("aria-pressed", "false");
  midpointToolButton.classList.remove("active");
  midpointToolButton.setAttribute("aria-pressed", "false");
  planeToolButton.classList.remove("active");
  planeToolButton.setAttribute("aria-pressed", "false");
  planimetryToolButton.classList.remove("active");
  planimetryToolButton.setAttribute("aria-pressed", "false");
  if (wasActive && !options.silent) {
    setStatus("Построение отменено");
  }
}

function handleObjectSelection(id) {
  if (constructionMode && constructionMode !== "point") {
    const record = appState.objects.find((item) => item.id === id);
    if (record?.type === "point") {
      chooseConstructionEndpoint(pointEndpoint(record.id));
    } else if (
      ["median", "altitude"].includes(constructionMode) &&
      ["segment", "line", "ray"].includes(record?.type)
    ) {
      if (constructionMode === "median") {
        chooseMedianBaseObject(record);
      } else {
        chooseAltitudeBaseObject(record);
      }
    } else if (
      ["perpendicular", "parallel"].includes(constructionMode) &&
      ["segment", "line", "ray"].includes(record?.type)
    ) {
      if (constructionMode === "perpendicular") {
        choosePerpendicularBaseObject(record);
      } else {
        chooseParallelBaseObject(record);
      }
    } else if (
      constructionMode === "midpoint" &&
      ["segment", "line"].includes(record?.type)
    ) {
      chooseMidpointBaseObject(record);
    } else {
      setStatus(
        ["median", "altitude", "perpendicular", "parallel", "midpoint"].includes(
          constructionMode,
        )
          ? "Выберите точку или линию с двумя определяющими точками"
          : "Выберите точку, вершину или центр фигуры",
      );
    }
    return;
  }
  selectObject(id);
}

function handlePointPlacementPointerMove(event) {
  if (constructionMode !== "point") return;
  const hit = pointPlacementHit(event);
  if (!hit) {
    hidePointPlacementPreview();
    return;
  }
  pointPlacementPosition = hit.point.clone();
  pointPlacementPreview.position.copy(pointPlacementPosition);
  pointPlacementPreview.visible = true;
}

function hidePointPlacementPreview() {
  pointPlacementPosition = null;
  pointPlacementPreview.visible = false;
}

function pointPlacementHit(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (raycaster.intersectObjects(Array.from(pointPlacementBlockers), false).length) {
    return null;
  }
  if (raycaster.intersectObjects(Array.from(pointPlacementForbiddenLines), false).length) {
    return null;
  }
  const intersections = raycaster.intersectObjects(
    Array.from(pointPlacementTargets),
    false,
  );
  if (!intersections.length) return null;

  const firstSurface = intersections.find(
    (intersection) => intersection.object.userData.pointPlacementKind === "surface",
  );
  const firstLine = intersections.find(
    (intersection) => intersection.object.userData.pointPlacementKind === "line",
  );
  const hit = firstLine || firstSurface || intersections[0];
  return isPointPlacementOccupied(hit.point) || isConditionalPlaneBoundaryHit(hit) ? null : hit;
}

function isPointPlacementOccupied(position) {
  const maximumDistanceSquared = POINT_OCCUPANCY_RADIUS ** 2;
  for (const record of appState.objects) {
    if (
      record.type === "point" &&
      endpointPosition(pointEndpoint(record.id))?.distanceToSquared(position) <=
        maximumDistanceSquared
    ) {
      return true;
    }
    for (const descriptor of characteristicPointDescriptors(record)) {
      const anchorPosition = endpointPosition(anchorEndpoint(record.id, descriptor.key));
      if (anchorPosition?.distanceToSquared(position) <= maximumDistanceSquared) {
        return true;
      }
    }
  }
  return false;
}

function isConditionalPlaneBoundaryHit(hit) {
  const objectId = hit.object.userData.objectId;
  const record = appState.objects.find(
    (item) => item.id === objectId && item.type === "plane",
  );
  if (!record) return false;

  const patch = planeWorldPatch(record);
  if (!patch?.corners?.length) return false;
  const boundaryThreshold = Math.max(raycaster.params.Line.threshold, POINT_MARKER_RADIUS * 1.5);
  const closestPoint = new THREE.Vector3();
  return patch.corners.some((corner, index) => {
    const nextCorner = patch.corners[(index + 1) % patch.corners.length];
    new THREE.Line3(corner, nextCorner).closestPointToPoint(hit.point, true, closestPoint);
    return closestPoint.distanceTo(hit.point) <= boundaryThreshold;
  });
}

function placePointAtPreview(event) {
  const hit = pointPlacementHit(event);
  if (!hit) {
    hidePointPlacementPreview();
    setStatus("Здесь нельзя поставить точку");
    return;
  }

  const point = createPlacedPointRecord(
    hit.point,
    pointAttachmentFromPlacementHit(hit),
  );
  appState.objects.push(point);
  buildObject(point);
  selectObject(point.id);
  renderAllPanels();
  markChanged("Точка поставлена");
  hidePointPlacementPreview();
  setStatus("Точка поставлена. Выберите следующее место");
}

function pointAttachmentFromPlacementHit(hit) {
  const objectId = hit?.object?.userData?.objectId;
  const owner = appState.objects.find((item) => item.id === objectId);
  const group = objectId ? objectRegistry.get(objectId) : null;
  if (!owner || !group || !SOLID_TYPES.has(owner.type)) return null;
  group.updateMatrixWorld(true);
  const localPosition = group.worldToLocal(hit.point.clone());
  return {
    objectId,
    localPosition: {
      x: localPosition.x,
      y: localPosition.y,
      z: localPosition.z,
    },
  };
}

function createPlacedPointRecord(position, attachment = null) {
  const definition = DEFAULTS.point;
  const index = appState.objects.filter((item) => item.type === "point").length + 1;
  const params = clone(definition.params);
  params.label = nextUniqueStandalonePointLabel(appState.objects);
  if (attachment) params.attachment = attachment;
  return {
    id: `point-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "point",
    name: `${TYPE_LABELS.point} ${index}`,
    transform: {
      position: {
        x: round(position.x),
        y: round(position.y),
        z: round(position.z),
      },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params,
    material: clone(definition.material),
  };
}

function chooseConstructionEndpoint(endpoint) {
  if (constructionMode === "segment") {
    chooseSegmentEndpoint(endpoint);
  } else if (constructionMode === "line") {
    chooseLineEndpoint(endpoint);
  } else if (constructionMode === "ray") {
    chooseRayEndpoint(endpoint);
  } else if (constructionMode === "bisector") {
    chooseBisectorEndpoint(endpoint);
  } else if (constructionMode === "median") {
    chooseMedianEndpoint(endpoint);
  } else if (constructionMode === "altitude") {
    chooseAltitudeEndpoint(endpoint);
  } else if (constructionMode === "perpendicular") {
    choosePerpendicularPoint(endpoint);
  } else if (constructionMode === "parallel") {
    if (parallelPointEndpoint) {
      chooseParallelBaseEndpoint(endpoint);
    } else {
      chooseParallelPoint(endpoint);
    }
  } else if (constructionMode === "midpoint") {
    chooseMidpointEndpoint(endpoint);
  } else if (constructionMode === "plane") {
    choosePlaneEndpoint(endpoint);
  } else if (constructionMode === "planimetry") {
    choosePlanimetryEndpoint(endpoint);
  }
}

function chooseLineEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (!lineStartEndpoint) {
    lineStartEndpoint = clone(endpoint);
    selectObject(endpoint.objectId, { revealProperties: false });
    setStatus(`Первая точка: ${endpointName(endpoint)}. Выберите вторую точку`);
    return;
  }
  if (endpointsEqual(lineStartEndpoint, endpoint)) {
    setStatus("Выберите другую точку");
    return;
  }

  const existing = appState.objects.find((item) => {
    if (item.type !== "line") return false;
    const linked = lineEndpoints(item);
    return (
      (endpointsEqual(linked.start, lineStartEndpoint) &&
        endpointsEqual(linked.end, endpoint)) ||
      (endpointsEqual(linked.start, endpoint) &&
        endpointsEqual(linked.end, lineStartEndpoint))
    );
  });
  if (existing) {
    lineStartEndpoint = null;
    selectObject(existing.id);
    setStatus("Такая прямая уже существует. Выберите первую точку");
    return;
  }

  const line = createLineRecord(lineStartEndpoint, endpoint);
  appState.objects.push(line);
  buildObject(line);
  synchronizeAutomaticIntersectionPoints();
  lineStartEndpoint = null;
  selectObject(line.id);
  renderAllPanels();
  markChanged("Прямая построена");
  setStatus("Прямая построена. Выберите первую точку следующей прямой");
}

function chooseRayEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (!rayStartEndpoint) {
    rayStartEndpoint = clone(endpoint);
    selectObject(endpoint.objectId, { revealProperties: false });
    setStatus(`Начало луча: ${endpointName(endpoint)}. Выберите точку направления`);
    return;
  }
  if (endpointsEqual(rayStartEndpoint, endpoint)) {
    setStatus("Точка направления должна отличаться от начала луча");
    return;
  }

  const existing = appState.objects.find((item) => {
    if (item.type !== "ray") return false;
    const linked = rayEndpoints(item);
    return (
      endpointsEqual(linked.start, rayStartEndpoint) &&
      endpointsEqual(linked.direction, endpoint)
    );
  });
  if (existing) {
    rayStartEndpoint = null;
    selectObject(existing.id);
    setStatus("Такой луч уже существует. Выберите начало следующего луча");
    return;
  }

  const ray = createRayRecord(rayStartEndpoint, endpoint);
  appState.objects.push(ray);
  buildObject(ray);
  synchronizeAutomaticIntersectionPoints();
  rayStartEndpoint = null;
  selectObject(ray.id);
  renderAllPanels();
  markChanged("Луч построен");
  setStatus("Луч построен. Выберите начало следующего луча");
}

function chooseSegmentEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }

  if (!segmentStartEndpoint) {
    segmentStartEndpoint = clone(endpoint);
    selectObject(endpoint.objectId, { revealProperties: false });
    setStatus(`Первая точка: ${endpointName(endpoint)}. Выберите вторую точку`);
    return;
  }

  if (endpointsEqual(segmentStartEndpoint, endpoint)) {
    setStatus("Выберите другую точку");
    return;
  }

  const existing = appState.objects.find(
    (item) => {
      if (item.type !== "segment") return false;
      const linked = segmentEndpoints(item);
      return (
        (endpointsEqual(linked.start, segmentStartEndpoint) &&
          endpointsEqual(linked.end, endpoint)) ||
        (endpointsEqual(linked.start, endpoint) &&
          endpointsEqual(linked.end, segmentStartEndpoint))
      );
    },
  );
  if (existing) {
    segmentStartEndpoint = null;
    selectObject(existing.id);
    setStatus("Такой отрезок уже существует. Выберите первую точку");
    return;
  }

  const segment = createSegmentRecord(segmentStartEndpoint, endpoint);
  appState.objects.push(segment);
  buildObject(segment);
  synchronizeAutomaticIntersectionPoints();
  segmentStartEndpoint = null;
  selectObject(segment.id);
  renderAllPanels();
  markChanged("Отрезок построен");
  setStatus("Отрезок построен. Выберите первую точку следующего отрезка");
}

function chooseBisectorEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (bisectorEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Для угла выберите другую точку");
    return;
  }

  const nextEndpoints = [...bisectorEndpoints, clone(endpoint)];
  if (
    nextEndpoints.length === 3 &&
    !bisectorConstructionData(bisectorSelectionToCanonical(nextEndpoints))
  ) {
    setStatus("Эти точки не образуют угол. Выберите другую третью точку");
    return;
  }

  bisectorEndpoints = nextEndpoints;
  selectObject(endpoint.objectId, { revealProperties: false });
  if (bisectorEndpoints.length === 1) {
    setStatus(`Первая сторона: ${endpointName(endpoint)}. Выберите вершину угла`);
    return;
  }
  if (bisectorEndpoints.length === 2) {
    setStatus("Выберите точку на второй стороне угла");
    return;
  }

  const existing = appState.objects.find((item) => {
    if (item.type !== "bisector") return false;
    const linked = bisectorRecordEndpoints(item);
    return (
      endpointsEqual(linked.vertex, bisectorEndpoints[1]) &&
      (
        (endpointsEqual(linked.firstRay, bisectorEndpoints[0]) &&
          endpointsEqual(linked.secondRay, bisectorEndpoints[2])) ||
        (endpointsEqual(linked.firstRay, bisectorEndpoints[2]) &&
          endpointsEqual(linked.secondRay, bisectorEndpoints[0]))
      )
    );
  });
  if (existing) {
    bisectorEndpoints = [];
    selectObject(existing.id);
    setStatus("Такая биссектриса уже построена. Выберите точку на первой стороне следующего угла");
    return;
  }

  const bisector = createBisectorRecord(bisectorEndpoints);
  appState.objects.push(bisector);
  buildObject(bisector);
  synchronizeAutomaticIntersectionPoints();
  bisectorEndpoints = [];
  selectObject(bisector.id);
  renderAllPanels();
  markChanged("Биссектриса построена");
  setStatus("Биссектриса построена. Выберите точку на первой стороне следующего угла");
}

function chooseMedianEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (medianEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Для медианы выберите другую точку");
    return;
  }

  medianEndpoints = [...medianEndpoints, clone(endpoint)];
  selectObject(endpoint.objectId, { revealProperties: false });
  if (medianEndpoints.length === 1) {
    setStatus(
      `Выбрана точка ${endpointName(endpoint)}. Теперь выберите отрезок либо вторую точку`,
    );
    return;
  }
  if (medianEndpoints.length === 2) {
    setStatus(
      `Начало медианы: ${endpointName(endpoint)}. Выберите третью точку стороны`,
    );
    return;
  }

  const data = medianConstructionData([
    medianEndpoints[1],
    medianEndpoints[0],
    medianEndpoints[2],
  ]);
  if (!data) {
    medianEndpoints = medianEndpoints.slice(0, 2);
    setStatus("Эти точки не образуют треугольник. Выберите другую третью точку");
    return;
  }

  finishMedianConstruction(
    medianEndpoints[1],
    medianEndpoints[0],
    medianEndpoints[2],
  );
}

function chooseMedianBaseObject(record) {
  if (medianEndpoints.length !== 1) {
    setStatus("Сначала выберите точку, из которой должна выходить медиана");
    return;
  }
  const linked = constructionObjectEndpoints(record);
  if (!linked?.start || !linked?.end) {
    setStatus("У выбранной линии нет двух доступных определяющих точек");
    return;
  }
  if (
    endpointsEqual(medianEndpoints[0], linked.start) ||
    endpointsEqual(medianEndpoints[0], linked.end)
  ) {
    setStatus("Начало медианы не должно совпадать с концом выбранной стороны");
    return;
  }
  if (!medianConstructionData([medianEndpoints[0], linked.start, linked.end])) {
    setStatus("Точка и выбранная линия не образуют треугольник");
    return;
  }
  finishMedianConstruction(
    medianEndpoints[0],
    linked.start,
    linked.end,
    record.id,
  );
}

function finishMedianConstruction(
  vertexEndpoint,
  firstBaseEndpoint,
  secondBaseEndpoint,
  baseObjectId = null,
) {
  const existing = appState.objects.find((item) => {
    if (item.type !== "median") return false;
    const linked = medianRecordEndpoints(item);
    return (
      endpointsEqual(linked.vertex, vertexEndpoint) &&
      (
        (endpointsEqual(linked.firstBase, firstBaseEndpoint) &&
          endpointsEqual(linked.secondBase, secondBaseEndpoint)) ||
        (endpointsEqual(linked.firstBase, secondBaseEndpoint) &&
          endpointsEqual(linked.secondBase, firstBaseEndpoint))
      )
    );
  });
  medianEndpoints = [];
  if (existing) {
    selectObject(existing.id);
    setStatus("Такая медиана уже существует. Выберите точки следующей медианы");
    return;
  }

  const median = createMedianRecord(
    vertexEndpoint,
    firstBaseEndpoint,
    secondBaseEndpoint,
    baseObjectId,
  );
  appState.objects.push(median);
  buildObject(median);
  synchronizeAutomaticIntersectionPoints();
  selectObject(median.id);
  renderAllPanels();
  markChanged("Медиана построена");
  setStatus("Медиана построена. Выберите точки следующей медианы");
}

function chooseAltitudeEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (altitudeEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Для высоты выберите другую точку");
    return;
  }

  altitudeEndpoints = [...altitudeEndpoints, clone(endpoint)];
  selectObject(endpoint.objectId, { revealProperties: false });
  if (altitudeEndpoints.length === 1) {
    setStatus(
      `Выбрана точка ${endpointName(endpoint)}. Теперь выберите прямую либо вторую точку`,
    );
    return;
  }
  if (altitudeEndpoints.length === 2) {
    setStatus(
      `Начало высоты: ${endpointName(endpoint)}. Выберите третью точку основания`,
    );
    return;
  }

  const data = altitudeConstructionData([
    altitudeEndpoints[1],
    altitudeEndpoints[0],
    altitudeEndpoints[2],
  ]);
  if (!data) {
    altitudeEndpoints = altitudeEndpoints.slice(0, 2);
    setStatus("Эти точки не задают высоту. Выберите другую третью точку");
    return;
  }

  finishAltitudeConstruction(
    altitudeEndpoints[1],
    altitudeEndpoints[0],
    altitudeEndpoints[2],
  );
}

function chooseAltitudeBaseObject(record) {
  if (altitudeEndpoints.length !== 1) {
    setStatus("Сначала выберите точку, из которой должна выходить высота");
    return;
  }
  const linked = constructionObjectEndpoints(record);
  if (!linked?.start || !linked?.end) {
    setStatus("У выбранной линии нет двух доступных определяющих точек");
    return;
  }
  if (!altitudeConstructionData([altitudeEndpoints[0], linked.start, linked.end])) {
    setStatus("Выбранная точка лежит на этой прямой. Высоту построить нельзя");
    return;
  }
  finishAltitudeConstruction(
    altitudeEndpoints[0],
    linked.start,
    linked.end,
    record.id,
  );
}

function finishAltitudeConstruction(
  vertexEndpoint,
  firstBaseEndpoint,
  secondBaseEndpoint,
  baseObjectId = null,
) {
  const existing = appState.objects.find((item) => {
    if (item.type !== "altitude") return false;
    const linked = altitudeRecordEndpoints(item);
    return (
      endpointsEqual(linked.vertex, vertexEndpoint) &&
      (
        (endpointsEqual(linked.firstBase, firstBaseEndpoint) &&
          endpointsEqual(linked.secondBase, secondBaseEndpoint)) ||
        (endpointsEqual(linked.firstBase, secondBaseEndpoint) &&
          endpointsEqual(linked.secondBase, firstBaseEndpoint))
      )
    );
  });
  altitudeEndpoints = [];
  if (existing) {
    selectObject(existing.id);
    setStatus("Такая высота уже существует. Выберите точки следующей высоты");
    return;
  }

  const altitude = createAltitudeRecord(
    vertexEndpoint,
    firstBaseEndpoint,
    secondBaseEndpoint,
    baseObjectId,
  );
  appState.objects.push(altitude);
  buildObject(altitude);
  synchronizeAutomaticIntersectionPoints();
  selectObject(altitude.id);
  renderAllPanels();
  markChanged("Высота построена");
  setStatus("Высота построена. Выберите точки следующей высоты");
}

function choosePerpendicularPoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  perpendicularPointEndpoint = clone(endpoint);
  selectObject(endpoint.objectId, { revealProperties: false });
  setStatus(
    `Выбрана точка ${endpointName(endpoint)}. Теперь выберите прямую, к которой нужен перпендикуляр`,
  );
}

function choosePerpendicularBaseObject(record) {
  if (!perpendicularPointEndpoint) {
    setStatus("Сначала выберите точку, через которую должен проходить перпендикуляр");
    return;
  }
  const linked = constructionObjectEndpoints(record);
  if (!linked?.start || !linked?.end) return;
  const data = perpendicularConstructionData(
    perpendicularPointEndpoint,
    linked.start,
    linked.end,
  );
  if (!data) {
    setStatus("Точка лежит на выбранной прямой: направление перпендикуляра не определено");
    return;
  }

  const result = createPerpendicularRecord(
    perpendicularPointEndpoint,
    linked.start,
    linked.end,
    record.id,
  );
  perpendicularPointEndpoint = null;
  finishDerivedLine(result, "Перпендикуляр построен");
}

function chooseParallelPoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  parallelPointEndpoint = clone(endpoint);
  parallelBaseEndpoints = [];
  selectObject(endpoint.objectId, { revealProperties: false });
  setStatus(
    `Выбрана точка ${endpointName(endpoint)}. Выберите прямую или две точки её направления`,
  );
}

function chooseParallelBaseEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (parallelBaseEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Для направления выберите другую точку");
    return;
  }

  parallelBaseEndpoints = [...parallelBaseEndpoints, clone(endpoint)];
  selectObject(endpoint.objectId, { revealProperties: false });
  if (parallelBaseEndpoints.length < 2) {
    setStatus("Выберите вторую точку, задающую направление прямой");
    return;
  }

  const [firstBaseEndpoint, secondBaseEndpoint] = parallelBaseEndpoints;
  if (
    !parallelConstructionData(
      parallelPointEndpoint,
      firstBaseEndpoint,
      secondBaseEndpoint,
    )
  ) {
    parallelBaseEndpoints = parallelBaseEndpoints.slice(0, 1);
    setStatus("Эти точки не задают направление. Выберите другую вторую точку");
    return;
  }

  const result = createParallelRecord(
    parallelPointEndpoint,
    firstBaseEndpoint,
    secondBaseEndpoint,
    null,
  );
  parallelPointEndpoint = null;
  parallelBaseEndpoints = [];
  setConstructionLineHover(null);
  finishDerivedLine(result, "Параллельная прямая построена");
}

function chooseParallelBaseObject(record) {
  if (!parallelPointEndpoint) {
    setStatus("Сначала выберите точку, через которую должна проходить параллельная прямая");
    return;
  }
  const linked = constructionObjectEndpoints(record);
  if (!linked?.start || !linked?.end) return;
  if (!parallelConstructionData(parallelPointEndpoint, linked.start, linked.end)) {
    setStatus("У выбранной прямой недоступно направление");
    return;
  }

  const result = createParallelRecord(
    parallelPointEndpoint,
    linked.start,
    linked.end,
    record.id,
  );
  parallelPointEndpoint = null;
  parallelBaseEndpoints = [];
  setConstructionLineHover(null);
  finishDerivedLine(result, "Параллельная прямая построена");
}

function finishDerivedLine(record, message) {
  const duplicate = appState.objects.find((item) => {
    if (item.type !== record.type) return false;
    const linked = derivedLineRecordEndpoints(item);
    const candidate = derivedLineRecordEndpoints(record);
    if (!endpointsEqual(linked.point, candidate.point)) return false;
    if (item.params.baseObjectId || record.params.baseObjectId) {
      return item.params.baseObjectId === record.params.baseObjectId;
    }
    return (
      (endpointsEqual(linked.firstBase, candidate.firstBase) &&
        endpointsEqual(linked.secondBase, candidate.secondBase)) ||
      (endpointsEqual(linked.firstBase, candidate.secondBase) &&
        endpointsEqual(linked.secondBase, candidate.firstBase))
    );
  });
  if (duplicate) {
    selectObject(duplicate.id);
    setStatus("Такая конструкция уже существует");
    return;
  }

  appState.objects.push(record);
  buildObject(record);
  synchronizeAutomaticIntersectionPoints();
  selectObject(record.id);
  renderAllPanels();
  markChanged(message);
  setStatus(`${message}. Выберите точку следующей конструкции`);
}

function chooseMidpointEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (midpointEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Выберите другую точку");
    return;
  }
  midpointEndpoints = [...midpointEndpoints, clone(endpoint)];
  selectObject(endpoint.objectId, { revealProperties: false });
  if (midpointEndpoints.length === 1) {
    setStatus("Выберите вторую точку существующего отрезка, прямой или ребра фигуры");
    return;
  }

  const source = findConnectingLine(midpointEndpoints[0], midpointEndpoints[1]);
  if (!source) {
    midpointEndpoints = midpointEndpoints.slice(0, 1);
    setStatus("Выбранные точки не соединены отрезком, прямой или ребром фигуры");
    return;
  }
  finishMidpointConstruction(
    midpointEndpoints[0],
    midpointEndpoints[1],
    source.id,
  );
}

function chooseMidpointBaseObject(record) {
  const linked = constructionObjectEndpoints(record);
  if (!linked?.start || !linked?.end) return;
  finishMidpointConstruction(linked.start, linked.end, record.id);
}

function findConnectingLine(firstEndpoint, secondEndpoint) {
  const explicitLine = appState.objects.find((item) => {
    if (!["segment", "line"].includes(item.type)) return false;
    const linked = constructionObjectEndpoints(item);
    return (
      (endpointsEqual(linked.start, firstEndpoint) &&
        endpointsEqual(linked.end, secondEndpoint)) ||
      (endpointsEqual(linked.start, secondEndpoint) &&
        endpointsEqual(linked.end, firstEndpoint))
    );
  });
  if (explicitLine) return explicitLine;

  const firstPosition = endpointPosition(firstEndpoint);
  const secondPosition = endpointPosition(secondEndpoint);
  if (!firstPosition || !secondPosition) return null;
  return appState.objects.find((item) => {
    if (!SOLID_TYPES.has(item.type)) return false;
    return solidEdgeSegmentsForRecord(item).some((edge) => {
      const direct =
        edge.start.distanceToSquared(firstPosition) < 0.0004 &&
        edge.end.distanceToSquared(secondPosition) < 0.0004;
      const reversed =
        edge.start.distanceToSquared(secondPosition) < 0.0004 &&
        edge.end.distanceToSquared(firstPosition) < 0.0004;
      return direct || reversed;
    });
  }) || null;
}

function isMidpointSourceType(type) {
  return ["segment", "line"].includes(type) || SOLID_TYPES.has(type);
}

function finishMidpointConstruction(firstEndpoint, secondEndpoint, sourceObjectId) {
  midpointEndpoints = [];
  const existing = appState.objects.find((item) => {
    if (item.type !== "point" || !item.params?.midpoint) return false;
    const definition = item.params.midpoint;
    return (
      (endpointsEqual(definition.firstEndpoint, firstEndpoint) &&
        endpointsEqual(definition.secondEndpoint, secondEndpoint)) ||
      (endpointsEqual(definition.firstEndpoint, secondEndpoint) &&
        endpointsEqual(definition.secondEndpoint, firstEndpoint))
    );
  });
  if (existing) {
    selectObject(existing.id);
    setStatus("Точка середины этого отрезка уже существует");
    return;
  }

  const point = createMidpointPointRecord(
    firstEndpoint,
    secondEndpoint,
    sourceObjectId,
  );
  if (!point) {
    setStatus("Не удалось определить середину");
    return;
  }
  appState.objects.push(point);
  buildObject(point);
  selectObject(point.id);
  renderAllPanels();
  markChanged("Точка середины построена");
  setStatus("Точка середины построена. Выберите следующий отрезок");
}

function choosePlaneEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (planeEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Для плоскости выберите другую точку");
    return;
  }

  const nextEndpoints = [...planeEndpoints, clone(endpoint)];
  if (nextEndpoints.length === 3 && !planeEndpointPositions(nextEndpoints)) {
    setStatus("Три точки лежат на одной прямой. Выберите другую третью точку");
    return;
  }

  planeEndpoints = nextEndpoints;
  selectObject(endpoint.objectId, { revealProperties: false });
  if (planeEndpoints.length < 3) {
    setStatus(`Плоскость: выбрана точка ${planeEndpoints.length} из 3`);
    return;
  }

  const plane = createPlaneRecord(planeEndpoints);
  appState.objects.push(plane);
  buildObject(plane);
  synchronizeAutomaticIntersectionPoints();
  planeEndpoints = [];
  selectObject(plane.id);
  renderAllPanels();
  markChanged("Плоскость построена по трём точкам");
  setStatus("Плоскость построена. Выберите первую точку следующей плоскости");
}

function choosePlanimetryEndpoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpointExists(endpoint)) {
    setStatus("Эта точка больше недоступна");
    return;
  }
  if (planimetryEndpoints.some((item) => endpointsEqual(item, endpoint))) {
    setStatus("Для плоскости выберите другую точку");
    return;
  }

  const nextEndpoints = [...planimetryEndpoints, clone(endpoint)];
  if (nextEndpoints.length === 3 && !planeEndpointPositions(nextEndpoints)) {
    setStatus("Три точки лежат на одной прямой. Выберите другую третью точку");
    return;
  }

  planimetryEndpoints = nextEndpoints;
  selectObject(endpoint.objectId, { revealProperties: false });
  if (planimetryEndpoints.length < 3) {
    setStatus(`Сечение: выбрана точка ${planimetryEndpoints.length} из 3`);
    return;
  }

  const selectedEndpoints = planimetryEndpoints.map(clone);
  openPlanimetryWindow(selectedEndpoints);
  cancelConstructionMode({ silent: true });
  setStatus("Сечение открыто");
}

function createBisectorRecord(endpoints) {
  const definition = DEFAULTS.bisector;
  const index = appState.objects.filter((item) => item.type === "bisector").length + 1;
  const canonicalEndpoints = bisectorSelectionToCanonical(endpoints);
  return {
    id: `bisector-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "bisector",
    name: `${TYPE_LABELS.bisector} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      vertexEndpoint: clone(canonicalEndpoints[0]),
      firstRayEndpoint: clone(canonicalEndpoints[1]),
      secondRayEndpoint: clone(canonicalEndpoints[2]),
      length: defaultBisectorLength(canonicalEndpoints),
    },
    material: clone(definition.material),
  };
}

function createMedianRecord(
  vertexEndpoint,
  firstBaseEndpoint,
  secondBaseEndpoint,
  baseObjectId = null,
) {
  const definition = DEFAULTS.median;
  const index = appState.objects.filter((item) => item.type === "median").length + 1;
  return {
    id: `median-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "median",
    name: `${TYPE_LABELS.median} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      vertexEndpoint: clone(vertexEndpoint),
      firstBaseEndpoint: clone(firstBaseEndpoint),
      secondBaseEndpoint: clone(secondBaseEndpoint),
      baseObjectId,
    },
    material: clone(definition.material),
  };
}

function createAltitudeRecord(
  vertexEndpoint,
  firstBaseEndpoint,
  secondBaseEndpoint,
  baseObjectId = null,
) {
  const definition = DEFAULTS.altitude;
  const index = appState.objects.filter((item) => item.type === "altitude").length + 1;
  return {
    id: `altitude-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "altitude",
    name: `${TYPE_LABELS.altitude} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      vertexEndpoint: clone(vertexEndpoint),
      firstBaseEndpoint: clone(firstBaseEndpoint),
      secondBaseEndpoint: clone(secondBaseEndpoint),
      baseObjectId,
    },
    material: clone(definition.material),
  };
}

function createPerpendicularRecord(
  pointEndpointValue,
  firstBaseEndpoint,
  secondBaseEndpoint,
  baseObjectId,
) {
  const definition = DEFAULTS.perpendicular;
  const index =
    appState.objects.filter((item) => item.type === "perpendicular").length + 1;
  return {
    id: `perpendicular-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "perpendicular",
    name: `${TYPE_LABELS.perpendicular} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      pointEndpoint: clone(pointEndpointValue),
      firstBaseEndpoint: clone(firstBaseEndpoint),
      secondBaseEndpoint: clone(secondBaseEndpoint),
      baseObjectId,
    },
    material: clone(definition.material),
  };
}

function createParallelRecord(
  pointEndpointValue,
  firstBaseEndpoint,
  secondBaseEndpoint,
  baseObjectId,
) {
  const definition = DEFAULTS.parallel;
  const index = appState.objects.filter((item) => item.type === "parallel").length + 1;
  return {
    id: `parallel-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "parallel",
    name: `${TYPE_LABELS.parallel} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      pointEndpoint: clone(pointEndpointValue),
      firstBaseEndpoint: clone(firstBaseEndpoint),
      secondBaseEndpoint: clone(secondBaseEndpoint),
      baseObjectId,
    },
    material: clone(definition.material),
  };
}

function createMidpointPointRecord(firstEndpoint, secondEndpoint, sourceObjectId) {
  const first = endpointPosition(firstEndpoint);
  const second = endpointPosition(secondEndpoint);
  if (!first || !second) return null;
  const definition = DEFAULTS.point;
  const index = appState.objects.filter((item) => item.type === "point").length + 1;
  const position = first.clone().lerp(second, 0.5);
  return {
    id: `point-midpoint-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "point",
    name: `Точка середины ${index}`,
    transform: {
      position: {
        x: round(position.x),
        y: round(position.y),
        z: round(position.z),
      },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      label: nextUniqueStandalonePointLabel(appState.objects),
      midpoint: {
        firstEndpoint: clone(firstEndpoint),
        secondEndpoint: clone(secondEndpoint),
        sourceObjectId,
      },
    },
    material: clone(definition.material),
  };
}

function createSegmentRecord(startEndpoint, endEndpoint) {
  const definition = DEFAULTS.segment;
  const index = appState.objects.filter((item) => item.type === "segment").length + 1;
  return {
    id: `segment-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "segment",
    name: `${TYPE_LABELS.segment} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      startEndpoint: clone(startEndpoint),
      endEndpoint: clone(endEndpoint),
    },
    material: clone(definition.material),
  };
}

function createLineRecord(startEndpoint, endEndpoint) {
  const definition = DEFAULTS.line;
  const index = appState.objects.filter((item) => item.type === "line").length + 1;
  return {
    id: `line-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "line",
    name: `${TYPE_LABELS.line} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      startEndpoint: clone(startEndpoint),
      endEndpoint: clone(endEndpoint),
    },
    material: clone(definition.material),
  };
}

function createRayRecord(startEndpoint, directionEndpoint) {
  const definition = DEFAULTS.ray;
  const index = appState.objects.filter((item) => item.type === "ray").length + 1;
  return {
    id: `ray-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "ray",
    name: `${TYPE_LABELS.ray} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      startEndpoint: clone(startEndpoint),
      directionEndpoint: clone(directionEndpoint),
    },
    material: clone(definition.material),
  };
}

function createPlaneRecord(endpoints) {
  const definition = DEFAULTS.plane;
  const index = appState.objects.filter((item) => item.type === "plane").length + 1;
  return {
    id: `plane-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "plane",
    name: `${TYPE_LABELS.plane} ${index}`,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      label: nextUniquePlaneLabel(appState.objects),
      pointEndpoints: endpoints.map(clone),
      anchorLabels: {},
    },
    material: clone(definition.material),
  };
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
  const params = clone(definition.params);
  if (type === "plane") {
    params.label = nextUniquePlaneLabel(appState.objects);
  }
  const record = {
    id: `${type}-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type,
    name: `${TYPE_LABELS[type]} ${index}`,
    transform: { position, rotation },
    params,
    material: clone(definition.material),
  };
  const anchorLabels = createUniqueAnchorLabels(record, appState.objects);
  if (Object.keys(anchorLabels).length) {
    record.params.anchorLabels = anchorLabels;
  }
  return record;
}

function anchorDefinitions(subject) {
  const record = typeof subject === "string" ? { type: subject, params: {} } : subject;
  const type = record?.type;
  const vertices = (count) =>
    Array.from({ length: count }, (_, index) => ({
      key: `vertex-${index + 1}`,
      kind: "vertex",
    }));

  if (type === "box") return vertices(8);
  if (type === "cube") return vertices(8);
  if (type === "pyramid") return vertices(polygonSideCount(record.params?.baseSides, 4) + 1);
  if (type === "prism" || type === "truncatedPyramid") {
    return vertices(polygonSideCount(record.params?.baseSides, type === "prism" ? 6 : 4) * 2);
  }
  if (type === "plane") return vertices(4);
  if (type === "cone") {
    return [
      { key: "base-center", kind: "center" },
      { key: "apex", kind: "vertex" },
    ];
  }
  if (type === "cylinder") {
    return [
      { key: "bottom-center", kind: "center" },
      { key: "top-center", kind: "center" },
    ];
  }
  if (type === "truncatedCone") {
    return [
      { key: "bottom-center", kind: "center" },
      { key: "top-center", kind: "center" },
    ];
  }
  if (type === "sphere") return [{ key: "center", kind: "center" }];
  return [];
}

function createUniqueAnchorLabels(subject, objects, existingLabels = {}) {
  const definitions = anchorDefinitions(subject);
  if (!definitions.length) return {};

  const usedLabels = new Set();
  const usedCenterLabels = new Set();
  for (const object of objects) {
    for (const definition of anchorDefinitions(object)) {
      const label = object.params?.anchorLabels?.[definition.key];
      if (typeof label !== "string" || !label.trim()) continue;
      const normalized = label.trim().toUpperCase();
      usedLabels.add(normalized);
      if (definition.kind === "center") usedCenterLabels.add(normalized);
    }
  }
  for (const label of Object.values(existingLabels)) {
    if (typeof label === "string" && label.trim()) {
      usedLabels.add(label.trim().toUpperCase());
    }
  }

  const labels = {};
  let vertexIndex = 0;
  let centerIndex = 0;
  for (const definition of definitions) {
    const existing = existingLabels[definition.key];
    if (typeof existing === "string" && existing.trim()) {
      labels[definition.key] = existing.trim().slice(0, 12);
      continue;
    }

    if (definition.kind === "center") {
      let candidate = centerIndex === 0 ? "O" : `O${centerIndex}`;
      while (usedCenterLabels.has(candidate) || usedLabels.has(candidate)) {
        centerIndex += 1;
        candidate = `O${centerIndex}`;
      }
      labels[definition.key] = candidate;
      usedLabels.add(candidate);
      usedCenterLabels.add(candidate);
      centerIndex += 1;
      continue;
    }

    let candidate = latinPointLabel(vertexIndex);
    while (usedLabels.has(candidate)) {
      vertexIndex += 1;
      candidate = latinPointLabel(vertexIndex);
    }
    labels[definition.key] = candidate;
    usedLabels.add(candidate);
    vertexIndex += 1;
  }
  return labels;
}

function latinPointLabel(index) {
  const value = Math.max(0, Math.floor(Number(index) || 0));
  const letter = String.fromCharCode(65 + (value % 26));
  const cycle = Math.floor(value / 26);
  return cycle === 0 ? letter : `${letter}${cycle}`;
}

function latinAlphabeticLabel(index) {
  let value = Math.max(0, Math.floor(Number(index) || 0));
  let label = "";
  do {
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return label;
}

function nextUniqueStandalonePointLabel(objects) {
  const used = new Set();
  for (const object of objects) {
    if (object.type === "point" && typeof object.params?.label === "string") {
      used.add(object.params.label.trim().toUpperCase());
    }
    for (const label of Object.values(object.params?.anchorLabels || {})) {
      if (typeof label === "string" && label.trim()) {
        used.add(label.trim().toUpperCase());
      }
    }
  }
  let index = 0;
  let candidate = latinPointLabel(index);
  while (used.has(candidate)) {
    index += 1;
    candidate = latinPointLabel(index);
  }
  return candidate;
}

function latinPlaneLabel(index) {
  return latinAlphabeticLabel(index).toLowerCase();
}

function normalizedPlaneLabel(value) {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/[^a-z]/g, "").slice(0, 12)
    : "";
}

function nextUniquePlaneLabel(objects, preferred = "", excludedId = null) {
  const used = new Set(
    objects
      .filter((object) => object.type === "plane" && object.id !== excludedId)
      .map((object) => normalizedPlaneLabel(object.params?.label))
      .filter(Boolean),
  );
  const normalizedPreferred = normalizedPlaneLabel(preferred);
  if (normalizedPreferred && !used.has(normalizedPreferred)) {
    return normalizedPreferred;
  }

  let index = 0;
  let candidate = latinPlaneLabel(index);
  while (used.has(candidate)) {
    index += 1;
    candidate = latinPlaneLabel(index);
  }
  return candidate;
}

function ensurePlaneLabels(objects) {
  const assigned = [];
  for (const object of objects) {
    if (object.type !== "plane") continue;
    object.params.label = nextUniquePlaneLabel(
      assigned,
      object.params?.label,
      object.id,
    );
    assigned.push(object);
  }
}

function normalizedAnchorLabels(subject, rawLabels) {
  const labels = {};
  for (const definition of anchorDefinitions(subject)) {
    const candidate = typeof rawLabels?.[definition.key] === "string"
      ? rawLabels[definition.key].trim()
      : "";
    if (candidate) labels[definition.key] = candidate.slice(0, 12);
  }
  return labels;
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
  if (liveDependencyFrame !== null) {
    cancelAnimationFrame(liveDependencyFrame);
    liveDependencyFrame = null;
    liveDependencyOwnerId = null;
  }
  if (constructionMode === "point") {
    hidePointPlacementPreview();
  }
  transformControls.detach();
  for (const group of objectRegistry.values()) {
    scene.remove(group);
    disposeObject(group);
  }
  objectRegistry.clear();
  pickables.clear();
  pointPlacementTargets.clear();
  pointPlacementBlockers.clear();
  pointPlacementForbiddenLines.clear();
  appState.objects.forEach(buildObject);
  synchronizeAutomaticIntersectionPoints();
  updateLengthLabelCount();
  attachTransform();
  schedulePlaneIntersectionRebuild();
  schedulePlanimetryDrawing();
}

function buildObject(record, options = {}) {
  const previous = objectRegistry.get(record.id);
  if (previous) {
    scene.remove(previous);
    disposeObject(previous);
    objectRegistry.delete(record.id);
  }

  if (record.type === "point") {
    const linkedPosition =
      linkedMidpointData(record)?.position ||
      attachedPointPosition(record);
    if (linkedPosition) {
      record.transform.position = {
        x: round(linkedPosition.x),
        y: round(linkedPosition.y),
        z: round(linkedPosition.z),
      };
    }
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

  const material = [
    "segment",
    "line",
    "ray",
    "bisector",
    "median",
    "altitude",
    "perpendicular",
    "parallel",
  ].includes(record.type)
    ? null
    : createMaterial(record);

  if (record.type === "box") {
    const geometry = new THREE.BoxGeometry(
      positive(record.params.width, 2),
      positive(record.params.height, 2),
      positive(record.params.depth, 2),
    );
    addMeshWithEdges(group, geometry, material, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2) / 2 + 0.32);
  }

  if (record.type === "cube") {
    const size = positive(record.params.size, 2);
    const geometry = new THREE.BoxGeometry(size, size, size);
    addMeshWithEdges(group, geometry, material, record.id);
    addObjectLabel(group, record, size / 2 + 0.32);
  }

  if (record.type === "sphere") {
    const geometry = new THREE.SphereGeometry(positive(record.params.radius, 1), 48, 24);
    addMeshWithEdges(group, geometry, material, record.id, { showEdges: false });
    addRoundedShapeEdges(group, record);
    addObjectLabel(group, record, positive(record.params.radius, 1) + 0.34);
  }

  if (record.type === "cylinder") {
    const geometry = new THREE.CylinderGeometry(
      positive(record.params.radius, 0.8),
      positive(record.params.radius, 0.8),
      positive(record.params.height, 2),
      ROUND_SOLID_SEGMENTS,
      1,
      false,
    );
    addMeshWithEdges(group, geometry, material, record.id, { showEdges: false });
    addRoundedShapeEdges(group, record);
    addObjectLabel(group, record, positive(record.params.height, 2) / 2 + 0.32);
  }

  if (record.type === "cone") {
    const geometry = new THREE.ConeGeometry(
      positive(record.params.radius, 1),
      positive(record.params.height, 2),
      ROUND_SOLID_SEGMENTS,
    );
    addMeshWithEdges(group, geometry, material, record.id, { showEdges: false });
    addRoundedShapeEdges(group, record);
    addObjectLabel(group, record, positive(record.params.height, 2) / 2 + 0.32);
  }

  if (record.type === "truncatedCone") {
    const bottomRadius = positive(record.params.bottomRadius, 1.1);
    const topRadius = positive(record.params.topRadius, 0.6);
    const height = positive(record.params.height, 2.4);
    const geometry = new THREE.CylinderGeometry(
      topRadius,
      bottomRadius,
      height,
      ROUND_SOLID_SEGMENTS,
      1,
      false,
    );
    addMeshWithEdges(group, geometry, material, record.id, { showEdges: false });
    addRoundedShapeEdges(group, record);
    addObjectLabel(group, record, height / 2 + 0.32);
  }

  if (record.type === "pyramid") {
    const geometry = createPyramidGeometry(
      positive(record.params.width, 2),
      positive(record.params.depth, 2),
      positive(record.params.height, 2.2),
      polygonSideCount(record.params.baseSides, 4),
    );
    addMeshWithEdges(group, geometry, material, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2.2) / 2 + 0.32);
  }

  if (record.type === "prism") {
    const geometry = createPrismGeometry(
      positive(record.params.width, 2.2),
      positive(record.params.depth, 2.2),
      positive(record.params.height, 2.4),
      polygonSideCount(record.params.baseSides, 6),
    );
    addMeshWithEdges(group, geometry, material, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2.4) / 2 + 0.32);
  }

  if (record.type === "truncatedPyramid") {
    const geometry = createTruncatedPyramidGeometry(
      positive(record.params.bottomWidth, 2.4),
      positive(record.params.bottomDepth, 2.4),
      positive(record.params.topWidth, 1.2),
      positive(record.params.topDepth, 1.2),
      positive(record.params.height, 2.4),
      polygonSideCount(record.params.baseSides, 4),
    );
    addMeshWithEdges(group, geometry, material, record.id);
    addObjectLabel(group, record, positive(record.params.height, 2.4) / 2 + 0.32);
  }

  if (record.type === "point") {
    const geometry = new THREE.SphereGeometry(POINT_MARKER_RADIUS, 24, 16);
    material.depthTest = false;
    material.depthWrite = false;
    const pointMesh = addMeshWithEdges(group, geometry, material, record.id, {
      showEdges: false,
      placementSurface: false,
    });
    pointMesh.renderOrder = 18;
    pointMesh.userData.endpointRef = pointEndpoint(record.id);
    registerPointPlacementBlocker(pointMesh);
    const endpoint = pointEndpoint(record.id);
    const label = createTextSprite(record.params.label || record.name, {
      color: currentTheme === "dark" ? "#f5f8fb" : "#18212b",
      worldHeight: 0.24,
      opacity: 1,
      compact: true,
    });
    label.position.set(
      POINT_MARKER_RADIUS * 2.5,
      POINT_MARKER_RADIUS * 2.6,
      0,
    );
    label.userData.endpointRef = endpoint;
    decoratePickable(label, record.id);
    group.add(label);
  }

  if (record.type === "segment") {
    const linked = segmentEndpoints(record);
    const start = endpointPosition(linked.start);
    const end = endpointPosition(linked.end);
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (start && end) {
      addDepthAwareSegment(group, start, end, record);
    }
  }

  if (record.type === "line") {
    const data = lineDisplayData(record);
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.start, data.end, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "ray") {
    const data = rayDisplayData(record);
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.start, data.end, record);
      addRayArrowhead(group, data.start, data.arrowEnd, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "bisector") {
    const data = bisectorConstructionData(
      Object.values(bisectorRecordEndpoints(record)),
      record.params.length,
    );
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.vertex, data.end, record);
      addBisectorAngleMarks(group, data, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "median") {
    const data = medianConstructionData(
      Object.values(medianRecordEndpoints(record)),
    );
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.vertex, data.midpoint, record);
      addMedianMarks(group, data, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "altitude") {
    const data = altitudeConstructionData(
      Object.values(altitudeRecordEndpoints(record)),
    );
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.vertex, data.foot, record);
      addAltitudeMarks(group, data, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "perpendicular") {
    const data = perpendicularRecordData(record);
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.start, data.end, record);
      addAltitudeMarks(group, data, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "parallel") {
    const data = parallelRecordData(record);
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    if (data) {
      addDepthAwareSegment(group, data.start, data.end, record);
    } else {
      group.visible = false;
    }
  }

  if (record.type === "plane") {
    const linkedEndpoints = Array.isArray(record.params.pointEndpoints);
    if (linkedEndpoints) {
      const positions = planeEndpointPositions(record.params.pointEndpoints);
      if (!positions) {
        group.visible = false;
      } else {
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      const linkedPlane = createPlaneGeometryFromPoints(
        positions,
        record.params.width,
        record.params.height,
      );
      const mesh = new THREE.Mesh(linkedPlane.geometry, material);
      mesh.renderOrder = 0;
      decoratePickable(mesh, record.id);
      registerPointPlacementTarget(mesh, "surface");
      group.add(mesh);

      addPlaneOutline(group, linkedPlane.corners, record);
      addPlaneCornerLabel(
        group,
        record,
        linkedPlane.corners,
        linkedPlane.center,
        linkedPlane.normal,
      );
      }
    } else {
      const geometry = new THREE.PlaneGeometry(
        positive(record.params.width, 4),
        positive(record.params.height, 3),
      );
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = 0;
      decoratePickable(mesh, record.id);
      registerPointPlacementTarget(mesh, "surface");
      group.add(mesh);

      const width = positive(record.params.width, 4);
      const height = positive(record.params.height, 3);
      const corners = [
        new THREE.Vector3(-width / 2, -height / 2, 0),
        new THREE.Vector3(width / 2, -height / 2, 0),
        new THREE.Vector3(width / 2, height / 2, 0),
        new THREE.Vector3(-width / 2, height / 2, 0),
      ];
      addPlaneOutline(group, corners, record);
      group.add(createPlaneGrid(positive(record.params.width, 4), positive(record.params.height, 3), record.id));
      addPlaneCornerLabel(
        group,
        record,
        corners,
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 1),
      );
    }
  }

  if (record.type === "label") {
    const sprite = createTextSprite(record.params.text || record.name, {
      color: record.material.color,
      worldHeight: positive(record.params.size, 0.42),
      opacity: positive(record.material.opacity, 1),
    });
    sprite.userData.labelSprite = true;
    decoratePickable(sprite, record.id);
    group.add(sprite);
    group.userData.labelSprite = sprite;
    addLabelResizeHandles(group, record);
  }

  addCharacteristicPoints(group, record);
  scene.add(group);
  objectRegistry.set(record.id, group);
  if (record.type === "label") {
    syncLabelResizeHandleVisibility();
  }
  if (!options.deferFinalize) {
    updateLengthLabelCount();
    attachTransform();
    schedulePlaneIntersectionRebuild();
    schedulePlanimetryDrawing();
  }
}

function pointEndpoint(objectId) {
  return { kind: "point", objectId };
}

function anchorEndpoint(objectId, anchorKey) {
  return { kind: "anchor", objectId, anchorKey };
}

function normalizeEndpoint(raw, legacyPointId = null) {
  if (typeof raw === "string") {
    return pointEndpoint(raw);
  }
  if (raw?.kind === "point" && raw.objectId) {
    return pointEndpoint(String(raw.objectId));
  }
  if (raw?.kind === "anchor" && raw.objectId && raw.anchorKey) {
    return anchorEndpoint(String(raw.objectId), String(raw.anchorKey));
  }
  return legacyPointId ? pointEndpoint(String(legacyPointId)) : null;
}

function segmentEndpoints(record) {
  return {
    start: normalizeEndpoint(record?.params?.startEndpoint, record?.params?.startPointId),
    end: normalizeEndpoint(record?.params?.endEndpoint, record?.params?.endPointId),
  };
}

function lineEndpoints(record) {
  return {
    start: normalizeEndpoint(record?.params?.startEndpoint, record?.params?.startPointId),
    end: normalizeEndpoint(record?.params?.endEndpoint, record?.params?.endPointId),
  };
}

function lineDisplayData(record) {
  const linked = lineEndpoints(record);
  const first = endpointPosition(linked.start);
  const second = endpointPosition(linked.end);
  if (!first || !second) return null;

  const direction = second.clone().sub(first);
  if (direction.lengthSq() < 1e-10) return null;
  direction.normalize();

  const displayLength = positive(record.params.displayLength, DEFAULTS.line.params.displayLength);
  const midpoint = first.clone().lerp(second, 0.5);
  return {
    linked,
    start: midpoint.clone().addScaledVector(direction, -displayLength / 2),
    end: midpoint.clone().addScaledVector(direction, displayLength / 2),
  };
}

function rayEndpoints(record) {
  return {
    start: normalizeEndpoint(record?.params?.startEndpoint, record?.params?.startPointId),
    direction: normalizeEndpoint(
      record?.params?.directionEndpoint,
      record?.params?.directionPointId,
    ),
  };
}

function rayDisplayData(record) {
  const linked = rayEndpoints(record);
  const start = endpointPosition(linked.start);
  const through = endpointPosition(linked.direction);
  if (!start || !through) return null;

  const direction = through.clone().sub(start);
  if (direction.lengthSq() < 1e-10) return null;
  direction.normalize();

  const directionPointDistance = start.distanceTo(through);
  const requestedDisplayLength = positive(
    record.params.displayLength,
    DEFAULTS.ray.params.displayLength,
  );
  const displayLength = Math.max(requestedDisplayLength, directionPointDistance + 0.8);
  const arrowDistance = Math.min(
    displayLength * 0.75,
    Math.max(directionPointDistance + 0.4, displayLength * 0.45),
  );
  return {
    linked,
    start,
    end: start.clone().addScaledVector(direction, displayLength),
    arrowEnd: start.clone().addScaledVector(direction, arrowDistance),
  };
}

function constructionObjectEndpoints(record) {
  if (record?.type === "segment") return segmentEndpoints(record);
  if (record?.type === "line") return lineEndpoints(record);
  if (record?.type === "ray") {
    const linked = rayEndpoints(record);
    return { start: linked.start, end: linked.direction };
  }
  return null;
}

function bisectorRecordEndpoints(record) {
  return {
    vertex: normalizeEndpoint(record?.params?.vertexEndpoint),
    firstRay: normalizeEndpoint(record?.params?.firstRayEndpoint),
    secondRay: normalizeEndpoint(record?.params?.secondRayEndpoint),
  };
}

function medianRecordEndpoints(record) {
  return {
    vertex: normalizeEndpoint(record?.params?.vertexEndpoint),
    firstBase: normalizeEndpoint(record?.params?.firstBaseEndpoint),
    secondBase: normalizeEndpoint(record?.params?.secondBaseEndpoint),
  };
}

function medianConstructionData(rawEndpoints) {
  if (!Array.isArray(rawEndpoints) || rawEndpoints.length !== 3) return null;
  const positions = rawEndpoints.map((endpoint) => endpointPosition(endpoint));
  if (positions.some((position) => !position)) return null;

  const [vertex, firstBase, secondBase] = positions;
  const baseDirection = secondBase.clone().sub(firstBase);
  const vertexDirection = vertex.clone().sub(firstBase);
  if (
    baseDirection.lengthSq() < 1e-10 ||
    baseDirection.clone().cross(vertexDirection).lengthSq() < 1e-9
  ) {
    return null;
  }
  return {
    vertex,
    firstBase,
    secondBase,
    midpoint: firstBase.clone().lerp(secondBase, 0.5),
  };
}

function altitudeRecordEndpoints(record) {
  return {
    vertex: normalizeEndpoint(record?.params?.vertexEndpoint),
    firstBase: normalizeEndpoint(record?.params?.firstBaseEndpoint),
    secondBase: normalizeEndpoint(record?.params?.secondBaseEndpoint),
  };
}

function altitudeConstructionData(rawEndpoints) {
  if (!Array.isArray(rawEndpoints) || rawEndpoints.length !== 3) return null;
  const positions = rawEndpoints.map((endpoint) => endpointPosition(endpoint));
  if (positions.some((position) => !position)) return null;

  const [vertex, firstBase, secondBase] = positions;
  const baseVector = secondBase.clone().sub(firstBase);
  const baseLengthSquared = baseVector.lengthSq();
  if (baseLengthSquared < 1e-10) return null;

  const projectionAmount = vertex.clone().sub(firstBase).dot(baseVector) / baseLengthSquared;
  const foot = firstBase.clone().addScaledVector(baseVector, projectionAmount);
  const altitudeVector = vertex.clone().sub(foot);
  if (altitudeVector.lengthSq() < 1e-9) return null;

  return {
    vertex,
    firstBase,
    secondBase,
    foot,
    baseDirection: baseVector.normalize(),
    altitudeDirection: altitudeVector.normalize(),
  };
}

function derivedLineRecordEndpoints(record) {
  return {
    point: normalizeEndpoint(record?.params?.pointEndpoint),
    firstBase: normalizeEndpoint(record?.params?.firstBaseEndpoint),
    secondBase: normalizeEndpoint(record?.params?.secondBaseEndpoint),
  };
}

function perpendicularConstructionData(
  pointEndpointValue,
  firstBaseEndpoint,
  secondBaseEndpoint,
) {
  const point = endpointPosition(pointEndpointValue);
  const firstBase = endpointPosition(firstBaseEndpoint);
  const secondBase = endpointPosition(secondBaseEndpoint);
  if (!point || !firstBase || !secondBase) return null;

  const baseVector = secondBase.clone().sub(firstBase);
  const baseLengthSquared = baseVector.lengthSq();
  if (baseLengthSquared < 1e-10) return null;
  const projectionAmount = point.clone().sub(firstBase).dot(baseVector) / baseLengthSquared;
  const foot = firstBase.clone().addScaledVector(baseVector, projectionAmount);
  const perpendicularVector = point.clone().sub(foot);
  if (perpendicularVector.lengthSq() < 1e-9) return null;

  return {
    vertex: point,
    foot,
    firstBase,
    secondBase,
    baseDirection: baseVector.normalize(),
    altitudeDirection: perpendicularVector.normalize(),
  };
}

function perpendicularRecordData(record) {
  const linked = derivedLineRecordEndpoints(record);
  const construction = perpendicularConstructionData(
    linked.point,
    linked.firstBase,
    linked.secondBase,
  );
  if (!construction) return null;
  const length = positive(
    record.params.displayLength,
    DEFAULTS.perpendicular.params.displayLength,
  );
  const direction = construction.vertex.clone().sub(construction.foot).normalize();
  return {
    ...construction,
    linked,
    start: construction.vertex.clone().addScaledVector(direction, -length / 2),
    end: construction.vertex.clone().addScaledVector(direction, length / 2),
  };
}

function parallelConstructionData(
  pointEndpointValue,
  firstBaseEndpoint,
  secondBaseEndpoint,
) {
  const point = endpointPosition(pointEndpointValue);
  const firstBase = endpointPosition(firstBaseEndpoint);
  const secondBase = endpointPosition(secondBaseEndpoint);
  if (!point || !firstBase || !secondBase) return null;
  const direction = secondBase.clone().sub(firstBase);
  if (direction.lengthSq() < 1e-10) return null;
  return { point, firstBase, secondBase, direction: direction.normalize() };
}

function parallelRecordData(record) {
  const linked = derivedLineRecordEndpoints(record);
  const construction = parallelConstructionData(
    linked.point,
    linked.firstBase,
    linked.secondBase,
  );
  if (!construction) return null;
  const length = positive(
    record.params.displayLength,
    DEFAULTS.parallel.params.displayLength,
  );
  return {
    ...construction,
    linked,
    start: construction.point.clone().addScaledVector(construction.direction, -length / 2),
    end: construction.point.clone().addScaledVector(construction.direction, length / 2),
  };
}

function linkedMidpointData(record) {
  const definition = record?.params?.midpoint;
  if (!definition) return null;
  const firstEndpoint = normalizeEndpoint(definition.firstEndpoint);
  const secondEndpoint = normalizeEndpoint(definition.secondEndpoint);
  const first = endpointPosition(firstEndpoint);
  const second = endpointPosition(secondEndpoint);
  if (!first || !second) return null;
  return {
    firstEndpoint,
    secondEndpoint,
    sourceObjectId: definition.sourceObjectId || null,
    position: first.clone().lerp(second, 0.5),
  };
}

function bisectorSelectionToCanonical(endpoints) {
  if (!Array.isArray(endpoints) || endpoints.length !== 3) return endpoints;
  return [endpoints[1], endpoints[0], endpoints[2]];
}

function defaultBisectorLength(canonicalEndpoints) {
  if (!Array.isArray(canonicalEndpoints) || canonicalEndpoints.length !== 3) return 5;
  const ownerIds = canonicalEndpoints.map(endpointOwnerId);
  const commonOwnerId =
    ownerIds[0] && ownerIds.every((ownerId) => ownerId === ownerIds[0])
      ? ownerIds[0]
      : null;
  const owner = commonOwnerId
    ? appState.objects.find((item) => item.id === commonOwnerId)
    : null;
  if (!owner || !SOLID_TYPES.has(owner.type)) return 5;

  const positions = canonicalEndpoints.map(endpointPosition);
  if (positions.some((position) => !position)) return 5;
  const [vertex, firstPoint, secondPoint] = positions;
  const sideLength = Math.max(
    vertex.distanceTo(firstPoint),
    vertex.distanceTo(secondPoint),
  );
  return sideLength > 1e-7 ? round(sideLength * 1.5) : 5;
}

function bisectorConstructionData(rawEndpoints, requestedLength = null) {
  if (!Array.isArray(rawEndpoints) || rawEndpoints.length !== 3) return null;
  const positions = rawEndpoints.map((endpoint) => endpointPosition(endpoint));
  if (positions.some((position) => !position)) return null;

  const [vertex, firstPoint, secondPoint] = positions;
  const firstVector = firstPoint.clone().sub(vertex);
  const secondVector = secondPoint.clone().sub(vertex);
  const firstLength = firstVector.length();
  const secondLength = secondVector.length();
  if (firstLength < 1e-7 || secondLength < 1e-7) return null;

  const firstDirection = firstVector.multiplyScalar(1 / firstLength);
  const secondDirection = secondVector.multiplyScalar(1 / secondLength);
  const dot = clamp(firstDirection.dot(secondDirection), -1, 1);
  if (dot > 0.9999 || dot < -0.9999) return null;

  const normal = firstDirection.clone().cross(secondDirection);
  if (normal.lengthSq() < 1e-9) return null;
  normal.normalize();

  const direction = firstDirection.clone().add(secondDirection);
  if (direction.lengthSq() < 1e-9) return null;
  direction.normalize();

  const angle = Math.acos(dot);
  const sourceLength = Math.min(firstLength, secondLength);
  const length = positive(requestedLength, Math.max(0.55, sourceLength));
  const arcRadius = clamp(sourceLength * 0.22, 0.18, 0.62);
  return {
    vertex,
    firstDirection,
    secondDirection,
    direction,
    normal,
    halfAngle: angle / 2,
    arcRadius,
    end: vertex.clone().addScaledVector(direction, length),
  };
}

function endpointKey(endpoint) {
  const normalized = normalizeEndpoint(endpoint);
  if (!normalized) return "";
  return normalized.kind === "anchor"
    ? `anchor:${normalized.objectId}:${normalized.anchorKey}`
    : `point:${normalized.objectId}`;
}

function endpointsEqual(first, second) {
  const firstKey = endpointKey(first);
  return Boolean(firstKey) && firstKey === endpointKey(second);
}

function endpointOwnerId(endpoint) {
  return normalizeEndpoint(endpoint)?.objectId || null;
}

function endpointExists(endpoint) {
  return endpointExistsInObjects(endpoint, appState.objects);
}

function endpointExistsInObjects(endpoint, objects) {
  const normalized = normalizeEndpoint(endpoint);
  if (!normalized) return false;
  const owner = objects.find((item) => item.id === normalized.objectId);
  if (!owner) return false;
  if (normalized.kind === "point") return owner.type === "point";
  return characteristicPointDescriptors(owner).some(
    (descriptor) => descriptor.key === normalized.anchorKey,
  );
}

function endpointPosition(endpoint) {
  const normalized = normalizeEndpoint(endpoint);
  if (!normalized) return null;
  const owner = appState.objects.find((item) => item.id === normalized.objectId);
  if (!owner) return null;
  if (normalized.kind === "point") {
    if (owner.type !== "point") return null;
    return (
      linkedMidpointData(owner)?.position ||
      attachedPointPosition(owner) ||
      vectorFrom(owner.transform.position)
    );
  }

  const descriptor = characteristicPointDescriptors(owner).find(
    (item) => item.key === normalized.anchorKey,
  );
  if (!descriptor) return null;
  const rotation = new THREE.Euler(
    THREE.MathUtils.degToRad(Number(owner.transform.rotation.x) || 0),
    THREE.MathUtils.degToRad(Number(owner.transform.rotation.y) || 0),
    THREE.MathUtils.degToRad(Number(owner.transform.rotation.z) || 0),
  );
  return descriptor.position.clone().applyEuler(rotation).add(vectorFrom(owner.transform.position));
}

function attachedPointPosition(record) {
  const attachment = record?.params?.attachment;
  if (!attachment?.objectId || !attachment.localPosition) return null;
  const owner = appState.objects.find((item) => item.id === attachment.objectId);
  if (!owner || !SOLID_TYPES.has(owner.type)) return null;
  const rotation = new THREE.Euler(
    THREE.MathUtils.degToRad(Number(owner.transform.rotation.x) || 0),
    THREE.MathUtils.degToRad(Number(owner.transform.rotation.y) || 0),
    THREE.MathUtils.degToRad(Number(owner.transform.rotation.z) || 0),
  );
  return vectorFrom(attachment.localPosition)
    .applyEuler(rotation)
    .add(vectorFrom(owner.transform.position));
}

function updateAttachedPointLocalPosition(record) {
  const attachment = record?.params?.attachment;
  const group = attachment?.objectId
    ? objectRegistry.get(attachment.objectId)
    : null;
  if (!attachment || !group) return;
  group.updateMatrixWorld(true);
  const localPosition = group.worldToLocal(
    vectorFrom(record.transform.position),
  );
  attachment.localPosition = {
    x: localPosition.x,
    y: localPosition.y,
    z: localPosition.z,
  };
}

function planeEndpointPositions(rawEndpoints) {
  if (!Array.isArray(rawEndpoints) || rawEndpoints.length !== 3) return null;
  const positions = rawEndpoints.map((endpoint) => endpointPosition(endpoint));
  if (positions.some((position) => !position)) return null;
  const normal = positions[1]
    .clone()
    .sub(positions[0])
    .cross(positions[2].clone().sub(positions[0]));
  return normal.lengthSq() > 1e-8 ? positions : null;
}

function createPlaneGeometryFromPoints(points, requestedWidth = null, requestedHeight = null) {
  const origin = points[0];
  const u = points[1].clone().sub(origin).normalize();
  const normal = points[1]
    .clone()
    .sub(origin)
    .cross(points[2].clone().sub(origin))
    .normalize();
  const v = normal.clone().cross(u).normalize();
  const projected = points.map((point) => {
    const relative = point.clone().sub(origin);
    return { u: relative.dot(u), v: relative.dot(v) };
  });
  const uValues = projected.map((item) => item.u);
  const vValues = projected.map((item) => item.v);
  const minU = Math.min(...uValues);
  const maxU = Math.max(...uValues);
  const minV = Math.min(...vValues);
  const maxV = Math.max(...vValues);
  const margin = Math.max(0.45, Math.max(maxU - minU, maxV - minV) * 0.22);
  const centerU = (minU + maxU) / 2;
  const centerV = (minV + maxV) / 2;
  const naturalWidth = maxU - minU + margin * 2;
  const naturalHeight = maxV - minV + margin * 2;
  const width = Math.max(naturalWidth, positive(requestedWidth, naturalWidth));
  const height = Math.max(naturalHeight, positive(requestedHeight, naturalHeight));
  const pointAt = (uValue, vValue) =>
    origin.clone().addScaledVector(u, uValue).addScaledVector(v, vValue);
  const corners = [
    pointAt(centerU - width / 2, centerV - height / 2),
    pointAt(centerU + width / 2, centerV - height / 2),
    pointAt(centerU + width / 2, centerV + height / 2),
    pointAt(centerU - width / 2, centerV + height / 2),
  ];
  const geometry = new THREE.BufferGeometry().setFromPoints(corners);
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  const center = corners.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(0.25);
  return { geometry, corners, center, normal };
}

function endpointName(endpoint) {
  const normalized = normalizeEndpoint(endpoint);
  if (!normalized) return "Точка удалена";
  const owner = appState.objects.find((item) => item.id === normalized.objectId);
  if (!owner) return "Точка удалена";
  if (normalized.kind === "point") return owner.name;
  const descriptor = characteristicPointDescriptors(owner).find(
    (item) => item.key === normalized.anchorKey,
  );
  return descriptor ? `${owner.name}: ${anchorDisplayLabel(owner, descriptor.key)}` : "Точка удалена";
}

function anchorDisplayLabel(record, anchorKey) {
  const definition = anchorDefinitions(record).find((item) => item.key === anchorKey);
  const fallback = definition?.kind === "center" ? "O" : "A";
  const value = record.params?.anchorLabels?.[anchorKey];
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 12) : fallback;
}

function updateLinkedPointPosition(record) {
  const position =
    linkedMidpointData(record)?.position ||
    attachedPointPosition(record);
  const group = objectRegistry.get(record.id);
  if (!position || !group) return false;
  record.transform.position = {
    x: round(position.x),
    y: round(position.y),
    z: round(position.z),
  };
  group.position.copy(position);
  group.updateMatrixWorld(true);
  return true;
}

function rebuildConnectedSegments(objectId, options = {}) {
  if (!objectId) return;
  const changedOwnerIds = new Set([objectId]);
  const buildOptions = options.live ? { deferFinalize: true } : {};

  let foundAttachedPoint = true;
  while (foundAttachedPoint) {
    foundAttachedPoint = false;
    for (const item of appState.objects) {
      if (
        item.type !== "point" ||
        !item.params?.attachment ||
        changedOwnerIds.has(item.id) ||
        !changedOwnerIds.has(item.params.attachment.objectId)
      ) {
        continue;
      }
      if (!options.live || !updateLinkedPointPosition(item)) {
        buildObject(item, buildOptions);
      }
      changedOwnerIds.add(item.id);
      foundAttachedPoint = true;
    }
  }

  let foundMidpoint = true;
  while (foundMidpoint) {
    foundMidpoint = false;
    for (const item of appState.objects) {
      if (
        item.type !== "point" ||
        !item.params?.midpoint ||
        changedOwnerIds.has(item.id)
      ) {
        continue;
      }
      const data = item.params.midpoint;
      if (
        changedOwnerIds.has(endpointOwnerId(data.firstEndpoint)) ||
        changedOwnerIds.has(endpointOwnerId(data.secondEndpoint)) ||
        changedOwnerIds.has(data.sourceObjectId)
      ) {
        if (!options.live || !updateLinkedPointPosition(item)) {
          buildObject(item, buildOptions);
        }
        changedOwnerIds.add(item.id);
        foundMidpoint = true;
      }
    }
  }

  appState.objects
    .filter(
      (item) => {
        const endpointDependsOnChangedOwner = (endpoint) =>
          changedOwnerIds.has(endpointOwnerId(endpoint));
        if (["segment", "line", "ray"].includes(item.type)) {
          const linked =
            item.type === "line"
              ? lineEndpoints(item)
              : item.type === "ray"
                ? rayEndpoints(item)
                : segmentEndpoints(item);
          return (
            endpointDependsOnChangedOwner(linked.start) ||
            endpointDependsOnChangedOwner(linked.end || linked.direction)
          );
        }
        if (item.type === "bisector") {
          const linked = bisectorRecordEndpoints(item);
          return Object.values(linked).some(
            endpointDependsOnChangedOwner,
          );
        }
        if (item.type === "median") {
          const linked = medianRecordEndpoints(item);
          return (
            changedOwnerIds.has(item.params.baseObjectId) ||
            Object.values(linked).some(endpointDependsOnChangedOwner)
          );
        }
        if (item.type === "altitude") {
          const linked = altitudeRecordEndpoints(item);
          return (
            changedOwnerIds.has(item.params.baseObjectId) ||
            Object.values(linked).some(endpointDependsOnChangedOwner)
          );
        }
        if (["perpendicular", "parallel"].includes(item.type)) {
          const linked = derivedLineRecordEndpoints(item);
          return (
            changedOwnerIds.has(item.params.baseObjectId) ||
            Object.values(linked).some(endpointDependsOnChangedOwner)
          );
        }
        if (item.type === "plane" && Array.isArray(item.params.pointEndpoints)) {
          return item.params.pointEndpoints.some(endpointDependsOnChangedOwner);
        }
        return false;
      },
    )
    .forEach((item) => buildObject(item, buildOptions));

  if (options.live) {
    updateLengthLabelCount();
  }
}

function lineSegmentForRecord(record) {
  if (record.type === "segment") {
    const linked = segmentEndpoints(record);
    const start = endpointPosition(linked.start);
    const end = endpointPosition(linked.end);
    return start && end ? { record, start, end } : null;
  }
  if (record.type === "bisector") {
    const data = bisectorConstructionData(
      Object.values(bisectorRecordEndpoints(record)),
      record.params.length,
    );
    return data ? { record, start: data.vertex, end: data.end } : null;
  }
  if (record.type === "median") {
    const data = medianConstructionData(
      Object.values(medianRecordEndpoints(record)),
    );
    return data ? { record, start: data.vertex, end: data.midpoint } : null;
  }
  if (record.type === "altitude") {
    const data = altitudeConstructionData(
      Object.values(altitudeRecordEndpoints(record)),
    );
    return data ? { record, start: data.vertex, end: data.foot } : null;
  }
  if (record.type === "perpendicular") {
    const data = perpendicularRecordData(record);
    return data
      ? { record, start: data.start, end: data.end, unbounded: true }
      : null;
  }
  if (record.type === "parallel") {
    const data = parallelRecordData(record);
    return data
      ? { record, start: data.start, end: data.end, unbounded: true }
      : null;
  }
  if (record.type === "line") {
    const linked = lineEndpoints(record);
    const start = endpointPosition(linked.start);
    const end = endpointPosition(linked.end);
    return start && end ? { record, start, end, unbounded: true } : null;
  }
  if (record.type === "ray") {
    const linked = rayEndpoints(record);
    const start = endpointPosition(linked.start);
    const end = endpointPosition(linked.direction);
    return start && end ? { record, start, end, ray: true } : null;
  }
  return null;
}

function solidEdgeSegmentsForRecord(record) {
  const group = objectRegistry.get(record.id);
  if (!group) return [];
  group.updateMatrixWorld(true);
  const edgeObject = group.children.find(
    (child) =>
      child.isLineSegments &&
      child.material?.isLineBasicMaterial &&
      !child.material?.isLineDashedMaterial &&
      child.geometry?.attributes?.position,
  );
  if (!edgeObject) return [];

  edgeObject.updateMatrixWorld(true);
  const position = edgeObject.geometry.attributes.position;
  const segments = [];
  const seen = new Set();
  for (let index = 0; index + 1 < position.count; index += 2) {
    const start = new THREE.Vector3()
      .fromBufferAttribute(position, index)
      .applyMatrix4(edgeObject.matrixWorld);
    const end = new THREE.Vector3()
      .fromBufferAttribute(position, index + 1)
      .applyMatrix4(edgeObject.matrixWorld);
    const key = segmentKey(start, end);
    if (seen.has(key)) continue;
    seen.add(key);
    segments.push({
      record,
      start,
      end,
      solidEdge: true,
      edgeKey: String(index / 2),
    });
  }
  return segments;
}

function lineContainsAmount(line, amount) {
  const margin = 1e-4;
  if (line.unbounded) return true;
  if (line.ray) return amount >= -margin;
  return amount >= -margin && amount <= 1 + margin;
}

function intersectFiniteSegments(first, second) {
  const firstDirection = first.end.clone().sub(first.start);
  const secondDirection = second.end.clone().sub(second.start);
  const offset = first.start.clone().sub(second.start);
  const a = firstDirection.dot(firstDirection);
  const b = firstDirection.dot(secondDirection);
  const c = secondDirection.dot(secondDirection);
  const d = firstDirection.dot(offset);
  const e = secondDirection.dot(offset);
  const denominator = a * c - b * b;
  if (a < 1e-10 || c < 1e-10 || Math.abs(denominator) < 1e-10) return null;

  const firstAmount = (b * e - c * d) / denominator;
  const secondAmount = (a * e - b * d) / denominator;
  if (
    !lineContainsAmount(first, firstAmount) ||
    !lineContainsAmount(second, secondAmount)
  ) {
    return null;
  }

  const firstPoint = first.start.clone().addScaledVector(firstDirection, firstAmount);
  const secondPoint = second.start.clone().addScaledVector(secondDirection, secondAmount);
  if (firstPoint.distanceToSquared(secondPoint) > 0.0004) return null;
  return firstPoint.add(secondPoint).multiplyScalar(0.5);
}

function addAutomaticIntersectionCandidate(
  candidates,
  position,
  sourceIds,
  candidateKey,
) {
  const normalizedSourceIds = [...new Set(sourceIds)].sort();
  const existing = candidates.find(
    (candidate) => candidate.position.distanceToSquared(position) < 0.0016,
  );
  if (existing) {
    existing.sourceIds = [
      ...new Set([...existing.sourceIds, ...normalizedSourceIds]),
    ].sort();
    existing.candidateKeys = [
      ...new Set([...existing.candidateKeys, candidateKey]),
    ].sort();
    return;
  }
  candidates.push({
    position,
    sourceIds: normalizedSourceIds,
    candidateKeys: [candidateKey],
  });
}

function automaticLineIdentity(line) {
  if (line.solidEdge) {
    return `${line.record.id}:edge:${line.edgeKey}`;
  }
  return line.record.id;
}

function addDerivedConstructionPointCandidates(candidates) {
  for (const record of appState.objects) {
    if (record.material?.visible === false) continue;
    if (record.type === "median") {
      const data = medianConstructionData(
        Object.values(medianRecordEndpoints(record)),
      );
      if (!data || isExistingNonGeneratedPoint(data.midpoint, 1e-4)) continue;
      addAutomaticIntersectionCandidate(
        candidates,
        data.midpoint,
        [record.id],
        `median:${record.id}:midpoint`,
      );
    }
    if (record.type === "altitude") {
      const data = altitudeConstructionData(
        Object.values(altitudeRecordEndpoints(record)),
      );
      if (!data || isExistingNonGeneratedPoint(data.foot, 1e-4)) continue;
      addAutomaticIntersectionCandidate(
        candidates,
        data.foot,
        [record.id],
        `altitude:${record.id}:foot`,
      );
    }
    if (record.type === "perpendicular") {
      const data = perpendicularRecordData(record);
      if (!data || isExistingNonGeneratedPoint(data.foot, 1e-4)) continue;
      addAutomaticIntersectionCandidate(
        candidates,
        data.foot,
        [record.id],
        `perpendicular:${record.id}:foot`,
      );
    }
  }
}

function intersectSolidEdgeWithPlanePatch(edge, patch) {
  const epsilon = 1e-6;
  const origin = patch.corners[0];
  const startDistance = patch.normal.dot(edge.start.clone().sub(origin));
  const endDistance = patch.normal.dot(edge.end.clone().sub(origin));

  if (
    Math.abs(startDistance) <= epsilon &&
    Math.abs(endDistance) <= epsilon
  ) {
    return null;
  }
  if (
    (startDistance > epsilon && endDistance > epsilon) ||
    (startDistance < -epsilon && endDistance < -epsilon)
  ) {
    return null;
  }

  const denominator = startDistance - endDistance;
  if (Math.abs(denominator) <= epsilon) return null;
  const amount = startDistance / denominator;
  if (amount < -epsilon || amount > 1 + epsilon) return null;

  const position = edge.start.clone().lerp(edge.end, clamp(amount, 0, 1));
  return pointInsidePlanePatch(position, patch, 1e-5) ? position : null;
}

function automaticIntersectionCandidates() {
  const lines = appState.objects
    .filter((item) => item.material?.visible !== false)
    .flatMap((item) => {
      if (SOLID_TYPES.has(item.type)) {
        return solidEdgeSegmentsForRecord(item);
      }
      const line = lineSegmentForRecord(item);
      return line ? [line] : [];
    })
    .filter(Boolean);
  const candidates = [];
  addDerivedConstructionPointCandidates(candidates);
  for (let firstIndex = 0; firstIndex < lines.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < lines.length; secondIndex += 1) {
      if (lines[firstIndex].record.id === lines[secondIndex].record.id) continue;
      const position = intersectFiniteSegments(lines[firstIndex], lines[secondIndex]);
      if (!position || isExistingNonGeneratedPoint(position)) continue;
      const sourceIds = [
        lines[firstIndex].record.id,
        lines[secondIndex].record.id,
      ];
      const lineKeys = [
        automaticLineIdentity(lines[firstIndex]),
        automaticLineIdentity(lines[secondIndex]),
      ].sort();
      addAutomaticIntersectionCandidate(
        candidates,
        position,
        sourceIds,
        `lines:${lineKeys.join("|")}`,
      );
    }
  }

  const patches = appState.objects
    .filter(
      (record) =>
        record.type === "plane" &&
        record.material?.visible !== false,
    )
    .map(planeWorldPatch)
    .filter(Boolean);
  const solids = appState.objects.filter(
    (record) =>
      SOLID_TYPES.has(record.type) &&
      record.material?.visible !== false,
  );

  for (const patch of patches) {
    for (const solid of solids) {
      for (const edge of solidEdgeSegmentsForRecord(solid)) {
        const position = intersectSolidEdgeWithPlanePatch(edge, patch);
        if (!position || isExistingNonGeneratedPoint(position)) continue;
        addAutomaticIntersectionCandidate(
          candidates,
          position,
          [patch.record.id, solid.id],
          `section:${patch.record.id}:${solid.id}:${edge.edgeKey}`,
        );
      }
    }
  }
  return candidates;
}

function isExistingNonGeneratedPoint(
  position,
  maximumDistance = POINT_OCCUPANCY_RADIUS,
) {
  const maximumDistanceSquared = maximumDistance ** 2;
  for (const record of appState.objects) {
    if (
      record.type === "point" &&
      !record.params?.autoIntersection &&
      endpointPosition(pointEndpoint(record.id))?.distanceToSquared(position) <=
        maximumDistanceSquared
    ) {
      return true;
    }
    for (const descriptor of characteristicPointDescriptors(record)) {
      const anchorPosition = endpointPosition(anchorEndpoint(record.id, descriptor.key));
      if (anchorPosition?.distanceToSquared(position) <= maximumDistanceSquared) return true;
    }
  }
  return false;
}

function automaticIntersectionKey(values) {
  return [...values].sort().join("|");
}

function storedAutomaticIntersectionKey(autoIntersection) {
  const candidateKeys = autoIntersection?.candidateKeys;
  return automaticIntersectionKey(
    Array.isArray(candidateKeys) && candidateKeys.length
      ? candidateKeys
      : autoIntersection?.sourceObjectIds || [],
  );
}

function storedAutomaticCandidateKeys(autoIntersection) {
  if (Array.isArray(autoIntersection?.candidateKeys)) {
    return autoIntersection.candidateKeys.filter(
      (key) => typeof key === "string" && key,
    );
  }
  return [];
}

function createAutomaticIntersectionPoint(candidate, existingPoints = []) {
  const definition = DEFAULTS.point;
  const index = appState.objects.filter((item) => item.type === "point").length + 1;
  return {
    id: `point-intersection-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`,
    type: "point",
    name: `Точка пересечения ${index}`,
    transform: {
      position: {
        x: round(candidate.position.x),
        y: round(candidate.position.y),
        z: round(candidate.position.z),
      },
      rotation: { x: 0, y: 0, z: 0 },
    },
    params: {
      ...clone(definition.params),
      label: nextUniqueStandalonePointLabel([...appState.objects, ...existingPoints]),
      autoIntersection: {
        sourceObjectIds: candidate.sourceIds,
        candidateKeys: candidate.candidateKeys,
      },
    },
    material: clone(definition.material),
  };
}

function synchronizeAutomaticIntersectionPoints(options = {}) {
  const shouldBuild = options.build !== false;
  const transient = options.transient === true;
  const buildOptions = options.buildOptions || {};
  const generated = appState.objects.filter(
    (item) => item.type === "point" && item.params?.autoIntersection,
  );
  const candidates = automaticIntersectionCandidates();
  const retained = [];
  const usedIds = new Set();

  for (const candidate of candidates) {
    const key = automaticIntersectionKey(candidate.candidateKeys);
    const exactMatch = generated.find(
      (point) =>
        !usedIds.has(point.id) &&
        storedAutomaticIntersectionKey(point.params.autoIntersection) === key,
    );
    const candidateKeySet = new Set(candidate.candidateKeys);
    const topologyMatch = generated.find(
      (point) =>
        !usedIds.has(point.id) &&
        storedAutomaticCandidateKeys(point.params.autoIntersection).some(
          (candidateKey) => candidateKeySet.has(candidateKey),
        ),
    );
    const nearbyMatch = generated.find(
      (point) =>
        !usedIds.has(point.id) &&
        vectorFrom(point.transform.position).distanceToSquared(candidate.position) < 0.0016,
    );
    const existing = exactMatch || topologyMatch || nearbyMatch;
    const point = existing || createAutomaticIntersectionPoint(candidate, retained);
    point.transform.position = {
      x: round(candidate.position.x),
      y: round(candidate.position.y),
      z: round(candidate.position.z),
    };
    if (typeof point.params.label !== "string" || !point.params.label.trim()) {
      point.params.label = nextUniqueStandalonePointLabel([
        ...appState.objects.filter((item) => item.id !== point.id),
        ...retained,
      ]);
    }
    point.params.autoIntersection = {
      sourceObjectIds: candidate.sourceIds,
      candidateKeys: candidate.candidateKeys,
    };
    retained.push(point);
    usedIds.add(point.id);
  }

  const staleIds = new Set(
    generated.filter((point) => !usedIds.has(point.id)).map((point) => point.id),
  );
  const newPoints = retained.filter(
    (point) => !appState.objects.some((item) => item.id === point.id),
  );
  let orphanedPointIds = new Set();

  if (transient) {
    appState.objects.push(...newPoints);
  } else {
    appState.objects = appState.objects
      .filter((item) => !item.params?.autoIntersection || usedIds.has(item.id))
      .concat(newPoints);

    for (const id of staleIds) {
      const group = objectRegistry.get(id);
      if (!group) continue;
      scene.remove(group);
      disposeObject(group);
      objectRegistry.delete(id);
    }
    removeInvalidLinkedConstructions();
    const existingObjectIds = new Set(appState.objects.map((item) => item.id));
    orphanedPointIds = new Set(
      appState.objects
        .filter(
          (item) =>
            item.params?.autoIntersection &&
            !(item.params.autoIntersection.sourceObjectIds || []).every(
              (sourceId) => existingObjectIds.has(sourceId),
            ),
        )
        .map((item) => item.id),
    );
    if (orphanedPointIds.size) {
      appState.objects = appState.objects.filter((item) => !orphanedPointIds.has(item.id));
      for (const id of orphanedPointIds) {
        const group = objectRegistry.get(id);
        if (!group) continue;
        scene.remove(group);
        disposeObject(group);
        objectRegistry.delete(id);
      }
    }
  }

  if (shouldBuild) {
    retained
      .filter((point) => !orphanedPointIds.has(point.id))
      .forEach((point) => {
        const group = transient ? objectRegistry.get(point.id) : null;
        if (group) {
          group.position.copy(vectorFrom(point.transform.position));
          group.updateMatrixWorld(true);
        } else {
          buildObject(point, buildOptions);
        }
      });
    updateLengthLabelCount();
  }
}

function removeInvalidLinkedConstructions() {
  const objects = appState.objects;
  const invalidIds = new Set(
    objects
      .filter((item) => {
        if (item.type === "point" && item.params?.attachment) {
          return !objects.some(
            (candidate) =>
              candidate.id === item.params.attachment.objectId &&
              SOLID_TYPES.has(candidate.type),
          );
        }
        if (item.type === "point" && item.params?.midpoint) {
          const definition = item.params.midpoint;
          return (
            !endpointExistsInObjects(definition.firstEndpoint, objects) ||
            !endpointExistsInObjects(definition.secondEndpoint, objects) ||
            endpointsEqual(definition.firstEndpoint, definition.secondEndpoint) ||
            !objects.some(
              (candidate) =>
                candidate.id === definition.sourceObjectId &&
                isMidpointSourceType(candidate.type),
            )
          );
        }
        if (["segment", "line", "ray"].includes(item.type)) {
          const linked =
            item.type === "line"
              ? lineEndpoints(item)
              : item.type === "ray"
                ? rayEndpoints(item)
                : segmentEndpoints(item);
          const end = linked.end || linked.direction;
          return (
            !endpointExistsInObjects(linked.start, objects) ||
            !endpointExistsInObjects(end, objects) ||
            endpointsEqual(linked.start, end)
          );
        }
        if (item.type === "bisector") {
          const endpoints = Object.values(bisectorRecordEndpoints(item));
          const keys = endpoints.map(endpointKey);
          return (
            !keys.every(Boolean) ||
            new Set(keys).size !== 3 ||
            !endpoints.every((endpoint) => endpointExistsInObjects(endpoint, objects))
          );
        }
        if (item.type === "median") {
          const endpoints = Object.values(medianRecordEndpoints(item));
          const keys = endpoints.map(endpointKey);
          return (
            !keys.every(Boolean) ||
            new Set(keys).size !== 3 ||
            !endpoints.every((endpoint) => endpointExistsInObjects(endpoint, objects)) ||
            (
              item.params.baseObjectId &&
              !objects.some((candidate) => candidate.id === item.params.baseObjectId)
            )
          );
        }
        if (item.type === "altitude") {
          const endpoints = Object.values(altitudeRecordEndpoints(item));
          const keys = endpoints.map(endpointKey);
          return (
            !keys.every(Boolean) ||
            new Set(keys).size !== 3 ||
            !endpoints.every((endpoint) => endpointExistsInObjects(endpoint, objects)) ||
            (
              item.params.baseObjectId &&
              !objects.some((candidate) => candidate.id === item.params.baseObjectId)
            )
          );
        }
        if (["perpendicular", "parallel"].includes(item.type)) {
          const endpoints = Object.values(derivedLineRecordEndpoints(item));
          return (
            !endpoints.every((endpoint) => endpointExistsInObjects(endpoint, objects)) ||
            endpointsEqual(endpoints[1], endpoints[2]) ||
            (
              (item.type === "perpendicular" || item.params.baseObjectId) &&
              !objects.some(
                (candidate) =>
                  candidate.id === item.params.baseObjectId &&
                  ["segment", "line", "ray"].includes(candidate.type),
              )
            )
          );
        }
        if (item.type === "plane" && Array.isArray(item.params.pointEndpoints)) {
          const keys = item.params.pointEndpoints.map(endpointKey);
          return (
            item.params.pointEndpoints.length !== 3 ||
            !keys.every(Boolean) ||
            new Set(keys).size !== 3 ||
            !item.params.pointEndpoints.every((endpoint) =>
              endpointExistsInObjects(endpoint, objects))
          );
        }
        return false;
      })
      .map((item) => item.id),
  );
  if (!invalidIds.size) return;

  for (const id of invalidIds) {
    const group = objectRegistry.get(id);
    if (!group) continue;
    scene.remove(group);
    disposeObject(group);
    objectRegistry.delete(id);
  }
  appState.objects = objects.filter((item) => !invalidIds.has(item.id));
}

function addMeshWithEdges(group, geometry, material, objectId, options = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.surfaceMesh = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.renderOrder = 0;
  decoratePickable(mesh, objectId);
  if (options.placementSurface !== false) {
    registerPointPlacementTarget(mesh, "surface");
  }
  group.add(mesh);

  if (options.showEdges === false) return mesh;
  const edgeGeometry = new THREE.EdgesGeometry(geometry, 20);
  addEdgeGeometryLayers(group, edgeGeometry, objectId);
  return mesh;
}

function addEdgeGeometryLayers(group, edgeGeometry, objectId) {
  const edgeColor = currentTheme === "dark" ? "#d9e4eb" : "#26323d";

  const hiddenEdges = new THREE.LineSegments(
    edgeGeometry.clone(),
    new THREE.LineDashedMaterial({
      color: edgeColor,
      dashSize: 0.13,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.58,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    }),
  );
  hiddenEdges.computeLineDistances();
  hiddenEdges.renderOrder = 1;
  decoratePickable(hiddenEdges, objectId);
  group.add(hiddenEdges);

  const visibleEdges = new THREE.LineSegments(
    edgeGeometry,
    new THREE.LineBasicMaterial({
      color: edgeColor,
      transparent: true,
      opacity: 0.86,
      depthFunc: THREE.LessEqualDepth,
      depthWrite: false,
    }),
  );
  visibleEdges.renderOrder = 2;
  decoratePickable(visibleEdges, objectId);
  registerPointPlacementTarget(visibleEdges, "line");
  group.add(visibleEdges);

  if (appState.meta.showLengths !== false) {
    addEdgeLengthLabels(group, edgeGeometry);
  }
}

function addEdgeLengthLabels(group, edgeGeometry) {
  const positions = edgeGeometry.attributes.position;
  if (!positions) return;
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  for (let index = 0; index + 1 < positions.count; index += 2) {
    start.fromBufferAttribute(positions, index);
    end.fromBufferAttribute(positions, index + 1);
    addLengthLabel(group, start, end);
  }
}

function addRoundedShapeEdges(group, record) {
  const radius = positive(record.params.radius, 1);

  if (record.type === "sphere") {
    addDepthAwareCurve(group, circleCurve(radius, "xy"), record.id, true);
    addDepthAwareCurve(group, circleCurve(radius, "xz"), record.id, true);
    addDepthAwareCurve(group, circleCurve(radius, "yz"), record.id, true);
    return;
  }

  const halfHeight = positive(record.params.height, 2) / 2;

  if (record.type === "cylinder") {
    addDepthAwareCurve(group, circleCurve(radius, "xz", -halfHeight), record.id, true);
    addDepthAwareCurve(group, circleCurve(radius, "xz", halfHeight), record.id, true);
    for (const [x, z] of cardinalCirclePoints(radius)) {
      addDepthAwareCurve(
        group,
        [new THREE.Vector3(x, -halfHeight, z), new THREE.Vector3(x, halfHeight, z)],
        record.id,
      );
    }
  }

  if (record.type === "cone") {
    addDepthAwareCurve(group, circleCurve(radius, "xz", -halfHeight), record.id, true);
    const apex = new THREE.Vector3(0, halfHeight, 0);
    for (const [x, z] of cardinalCirclePoints(radius)) {
      addDepthAwareCurve(
        group,
        [new THREE.Vector3(x, -halfHeight, z), apex],
        record.id,
      );
    }
  }

  if (record.type === "truncatedCone") {
    const bottomRadius = positive(record.params.bottomRadius, 1.1);
    const topRadius = positive(record.params.topRadius, 0.6);
    addDepthAwareCurve(group, circleCurve(bottomRadius, "xz", -halfHeight), record.id, true);
    addDepthAwareCurve(group, circleCurve(topRadius, "xz", halfHeight), record.id, true);
    const bottomPoints = cardinalCirclePoints(bottomRadius);
    const topPoints = cardinalCirclePoints(topRadius);
    for (let index = 0; index < bottomPoints.length; index += 1) {
      const [bottomX, bottomZ] = bottomPoints[index];
      const [topX, topZ] = topPoints[index];
      addDepthAwareCurve(
        group,
        [
          new THREE.Vector3(bottomX, -halfHeight, bottomZ),
          new THREE.Vector3(topX, halfHeight, topZ),
        ],
        record.id,
      );
    }
  }
}

function circleCurve(radius, plane, offset = 0) {
  const points = [];
  const segments = ROUND_SOLID_SEGMENTS;
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    const a = Math.cos(angle) * radius;
    const b = Math.sin(angle) * radius;
    if (plane === "xy") points.push(new THREE.Vector3(a, b, offset));
    if (plane === "xz") points.push(new THREE.Vector3(a, offset, b));
    if (plane === "yz") points.push(new THREE.Vector3(offset, a, b));
  }
  return points;
}

function cardinalCirclePoints(radius) {
  return [
    [radius, 0],
    [0, radius],
    [-radius, 0],
    [0, -radius],
  ];
}

function addDepthAwareCurve(group, sourcePoints, objectId, closed = false, options = {}) {
  if (sourcePoints.length < 2) return;
  const points = closed ? [...sourcePoints, sourcePoints[0]] : sourcePoints;
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const edgeColor = options.color || (currentTheme === "dark" ? "#d9e4eb" : "#26323d");
  const visibleOpacity = options.opacity ?? 0.86;
  const hiddenOpacity = options.hiddenOpacity ?? 0.58;
  const renderOrder = options.renderOrder ?? 1;

  const hiddenLine = new THREE.Line(
    geometry.clone(),
    new THREE.LineDashedMaterial({
      color: edgeColor,
      dashSize: 0.13,
      gapSize: 0.09,
      transparent: true,
      opacity: hiddenOpacity,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    }),
  );
  hiddenLine.computeLineDistances();
  hiddenLine.renderOrder = renderOrder;
  if (options.pickable !== false) {
    decoratePickable(hiddenLine, objectId);
  }
  if (options.placementForbidden === true) {
    pointPlacementForbiddenLines.add(hiddenLine);
  }
  group.add(hiddenLine);

  const visibleLine = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: edgeColor,
      transparent: true,
      opacity: visibleOpacity,
      depthFunc: THREE.LessEqualDepth,
      depthWrite: false,
    }),
  );
  visibleLine.renderOrder = renderOrder + 1;
  if (options.pickable !== false) {
    decoratePickable(visibleLine, objectId);
  }
  if (options.placementTarget !== false) {
    registerPointPlacementTarget(visibleLine, "line");
  }
  if (options.placementForbidden === true) {
    pointPlacementForbiddenLines.add(visibleLine);
  }
  group.add(visibleLine);
}

function addPlaneOutline(group, corners, record) {
  addDepthAwareCurve(group, corners, record.id, true, {
    color: record.material.color || "#0a6d6f",
    opacity: 0.96,
    hiddenOpacity: 0.8,
    renderOrder: 5,
    placementTarget: false,
    placementForbidden: true,
  });
}

function addPlaneCornerLabel(group, record, corners, center, normal) {
  if (!corners.length) return;
  const corner = corners[0];
  const labelPosition = corner.clone().lerp(center, 0.14).addScaledVector(normal, 0.045);
  const label = createTextSprite(record.params.label || "a", {
    color: record.material.color || "#0a6d6f",
    worldHeight: 0.34,
    opacity: 1,
    compact: true,
  });
  label.position.copy(labelPosition);
  decoratePickable(label, record.id);
  group.add(label);
}

function addBisectorAngleMarks(group, data, record) {
  const markColor = record.params.markColor || "#d95d39";
  const firstArc = angleArcPoints(
    data.vertex,
    data.firstDirection,
    data.normal,
    data.halfAngle,
    data.arcRadius,
  );
  const secondArc = angleArcPoints(
    data.vertex,
    data.direction,
    data.normal,
    data.halfAngle,
    data.arcRadius,
  );
  const options = {
    color: markColor,
    opacity: 1,
    hiddenOpacity: 0.72,
    renderOrder: 7,
    placementTarget: false,
  };
  addDepthAwareCurve(group, firstArc, record.id, false, options);
  addDepthAwareCurve(group, secondArc, record.id, false, options);
}

function addMedianMarks(group, data, record) {
  const color = record.params.markColor || "#d95d39";
  const baseDirection = data.secondBase.clone().sub(data.firstBase);
  const baseLength = baseDirection.length();
  if (baseLength < 1e-7) return;
  baseDirection.normalize();

  const normal = data.secondBase
    .clone()
    .sub(data.firstBase)
    .cross(data.vertex.clone().sub(data.firstBase));
  if (normal.lengthSq() < 1e-9) return;
  normal.normalize();
  const tickDirection = normal.clone().cross(baseDirection).normalize();
  const tickHalfLength = clamp(baseLength * 0.035, 0.055, 0.12);
  const options = {
    color,
    opacity: 1,
    hiddenOpacity: 0.72,
    renderOrder: 7,
    placementTarget: false,
  };
  for (const amount of [0.25, 0.75]) {
    const center = data.firstBase.clone().lerp(data.secondBase, amount);
    addDepthAwareCurve(
      group,
      [
        center.clone().addScaledVector(tickDirection, -tickHalfLength),
        center.clone().addScaledVector(tickDirection, tickHalfLength),
      ],
      record.id,
      false,
      options,
    );
  }

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(POINT_MARKER_RADIUS, 16, 12),
    new THREE.MeshBasicMaterial({
      color,
      depthTest: false,
      depthWrite: false,
    }),
  );
  marker.position.copy(data.midpoint);
  marker.renderOrder = 8;
  decoratePickable(marker, record.id);
  group.add(marker);
}

function addAltitudeMarks(group, data, record) {
  const color = record.params.markColor || "#d95d39";
  const height = data.vertex.distanceTo(data.foot);
  const baseLength = data.firstBase.distanceTo(data.secondBase);
  const size = clamp(Math.min(height, baseLength) * 0.16, 0.12, 0.32);
  const altitudeCorner = data.foot
    .clone()
    .addScaledVector(data.altitudeDirection, size);
  const outerCorner = altitudeCorner
    .clone()
    .addScaledVector(data.baseDirection, size);
  const baseCorner = data.foot
    .clone()
    .addScaledVector(data.baseDirection, size);
  addDepthAwareCurve(
    group,
    [data.foot, altitudeCorner, outerCorner, baseCorner, data.foot],
    record.id,
    false,
    {
      color,
      opacity: 1,
      hiddenOpacity: 0.72,
      renderOrder: 7,
      placementTarget: false,
    },
  );

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(POINT_MARKER_RADIUS, 16, 12),
    new THREE.MeshBasicMaterial({
      color,
      depthTest: false,
      depthWrite: false,
    }),
  );
  marker.position.copy(data.foot);
  marker.renderOrder = 8;
  decoratePickable(marker, record.id);
  group.add(marker);
}

function angleArcPoints(vertex, startDirection, normal, angle, radius) {
  const segments = Math.max(12, Math.ceil(28 * angle / Math.PI));
  const points = [];
  for (let index = 0; index <= segments; index += 1) {
    const direction = startDirection
      .clone()
      .applyAxisAngle(normal, angle * index / segments);
    points.push(vertex.clone().addScaledVector(direction, radius));
  }
  return points;
}

function schedulePlaneIntersectionRebuild() {
  if (planeIntersectionFrame !== null) return;
  planeIntersectionFrame = requestAnimationFrame(() => {
    planeIntersectionFrame = null;
    rebuildPlaneIntersections();
  });
}

function rebuildPlaneIntersections() {
  for (const child of [...planeIntersectionGroup.children]) {
    planeIntersectionGroup.remove(child);
    disposeObject(child);
  }

  const patches = appState.objects
    .filter((record) => record.type === "plane" && record.material.visible !== false)
    .map(planeWorldPatch)
    .filter(Boolean);
  const solids = appState.objects.filter(
    (record) =>
      SOLID_TYPES.has(record.type) &&
      record.material.visible !== false,
  );
  let intersectionCount = 0;
  let solidIntersectionCount = 0;

  for (let firstIndex = 0; firstIndex < patches.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < patches.length; secondIndex += 1) {
      const intersection = intersectPlanePatches(
        patches[firstIndex],
        patches[secondIndex],
      );
      if (!intersection) continue;

      const lineGroup = new THREE.Group();
      lineGroup.userData.planeIntersection = [
        patches[firstIndex].record.id,
        patches[secondIndex].record.id,
      ];
      addDepthAwareCurve(
        lineGroup,
        [intersection.start, intersection.end],
        "",
        false,
        {
          color: currentTheme === "dark" ? "#ffd166" : "#b42318",
          opacity: 1,
          hiddenOpacity: 0.72,
          renderOrder: 8,
          pickable: false,
        },
      );
      planeIntersectionGroup.add(lineGroup);
      intersectionCount += 1;
    }
  }

  for (const patch of patches) {
    for (const solid of solids) {
      const segments = intersectPlaneWithSolid(patch, solid);
      if (!segments.length) continue;

      const sectionGroup = new THREE.Group();
      sectionGroup.userData.planeSolidIntersection = [patch.record.id, solid.id];
      addDepthAwareLineSegments(sectionGroup, segments, {
        color: currentTheme === "dark" ? "#ffd166" : "#c92a2a",
        opacity: 1,
        hiddenOpacity: 0.74,
        renderOrder: 9,
      });
      planeIntersectionGroup.add(sectionGroup);
      solidIntersectionCount += 1;
    }
  }
  canvas.dataset.planeIntersections = String(intersectionCount);
  canvas.dataset.planeSolidIntersections = String(solidIntersectionCount);
}

function intersectPlaneWithSolid(patch, record) {
  const group = objectRegistry.get(record.id);
  const mesh = group?.children.find(
    (child) => child.isMesh && child.userData.surfaceMesh,
  );
  if (!mesh?.geometry?.attributes?.position) return [];

  mesh.updateMatrixWorld(true);
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const index = geometry.index;
  const triangleCount = index ? index.count / 3 : position.count / 3;
  const segments = [];
  const seen = new Set();

  for (let triangleIndex = 0; triangleIndex < triangleCount; triangleIndex += 1) {
    const vertices = [0, 1, 2].map((offset) => {
      const vertexIndex = index
        ? index.getX(triangleIndex * 3 + offset)
        : triangleIndex * 3 + offset;
      return new THREE.Vector3()
        .fromBufferAttribute(position, vertexIndex)
        .applyMatrix4(mesh.matrixWorld);
    });
    const segment = intersectTriangleWithPlanePatch(vertices, patch);
    if (!segment) continue;
    const key = segmentKey(segment.start, segment.end);
    if (seen.has(key)) continue;
    seen.add(key);
    segments.push(segment);
  }
  return segments;
}

function intersectTriangleWithPlanePatch(vertices, patch) {
  const epsilon = 1e-6;
  const planeOrigin = patch.corners[0];
  const distances = vertices.map((vertex) =>
    patch.normal.dot(vertex.clone().sub(planeOrigin)));
  if (distances.every((distance) => Math.abs(distance) <= epsilon)) {
    return null;
  }

  const points = [];
  const addPoint = (point) => {
    if (!points.some((existing) => existing.distanceToSquared(point) < 1e-10)) {
      points.push(point);
    }
  };
  const edges = [[0, 1], [1, 2], [2, 0]];
  for (const [firstIndex, secondIndex] of edges) {
    const first = vertices[firstIndex];
    const second = vertices[secondIndex];
    const firstDistance = distances[firstIndex];
    const secondDistance = distances[secondIndex];
    if (Math.abs(firstDistance) <= epsilon) addPoint(first.clone());
    if (Math.abs(secondDistance) <= epsilon) addPoint(second.clone());
    if (
      (firstDistance < -epsilon && secondDistance > epsilon) ||
      (firstDistance > epsilon && secondDistance < -epsilon)
    ) {
      const amount = firstDistance / (firstDistance - secondDistance);
      addPoint(first.clone().lerp(second, amount));
    }
  }
  if (points.length < 2) return null;

  let start = points[0];
  let end = points[1];
  let longest = start.distanceToSquared(end);
  for (let firstIndex = 0; firstIndex < points.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < points.length; secondIndex += 1) {
      const distance = points[firstIndex].distanceToSquared(points[secondIndex]);
      if (distance > longest) {
        longest = distance;
        start = points[firstIndex];
        end = points[secondIndex];
      }
    }
  }
  if (longest < 1e-10) return null;
  return clipSegmentToPlanePatch(start, end, patch.corners);
}

function clipSegmentToPlanePatch(start, end, corners) {
  const origin = corners[0];
  const u = corners[1].clone().sub(origin);
  const v = corners[3].clone().sub(origin);
  const delta = end.clone().sub(start);
  const relative = start.clone().sub(origin);
  const uLengthSq = u.lengthSq();
  const vLengthSq = v.lengthSq();
  if (uLengthSq < 1e-10 || vLengthSq < 1e-10) return null;

  let interval = { min: 0, max: 1 };
  interval = clipLineCoordinate(
    relative.dot(u) / uLengthSq,
    delta.dot(u) / uLengthSq,
    interval,
  );
  if (!interval) return null;
  interval = clipLineCoordinate(
    relative.dot(v) / vLengthSq,
    delta.dot(v) / vLengthSq,
    interval,
  );
  if (!interval || interval.max - interval.min < 1e-6) return null;
  return {
    start: start.clone().addScaledVector(delta, interval.min),
    end: start.clone().addScaledVector(delta, interval.max),
  };
}

function segmentKey(first, second) {
  const pointKey = (point) =>
    [point.x, point.y, point.z].map((value) => Math.round(value * 100000)).join(",");
  const keys = [pointKey(first), pointKey(second)].sort();
  return keys.join("|");
}

function addDepthAwareLineSegments(group, segments, options = {}) {
  const points = segments.flatMap((segment) => [segment.start, segment.end]);
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const hidden = new THREE.LineSegments(
    geometry.clone(),
    new THREE.LineDashedMaterial({
      color: options.color,
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: options.hiddenOpacity ?? 0.7,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    }),
  );
  hidden.computeLineDistances();
  hidden.renderOrder = options.renderOrder ?? 9;
  group.add(hidden);

  const visible = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: options.color,
      transparent: true,
      opacity: options.opacity ?? 1,
      depthFunc: THREE.LessEqualDepth,
      depthWrite: false,
    }),
  );
  visible.renderOrder = (options.renderOrder ?? 9) + 1;
  registerPointPlacementTarget(visible, "line");
  group.add(visible);
}

function planeWorldPatch(record) {
  let corners;
  if (Array.isArray(record.params.pointEndpoints)) {
    const positions = planeEndpointPositions(record.params.pointEndpoints);
    if (!positions) return null;
    corners = createPlaneGeometryFromPoints(
      positions,
      record.params.width,
      record.params.height,
    ).corners;
  } else {
    const width = positive(record.params.width, 4);
    const height = positive(record.params.height, 3);
    corners = [
      new THREE.Vector3(-width / 2, -height / 2, 0),
      new THREE.Vector3(width / 2, -height / 2, 0),
      new THREE.Vector3(width / 2, height / 2, 0),
      new THREE.Vector3(-width / 2, height / 2, 0),
    ];
    const group = objectRegistry.get(record.id);
    if (group) {
      group.updateMatrixWorld(true);
      corners = corners.map((corner) => corner.applyMatrix4(group.matrixWorld));
    } else {
      const rotation = new THREE.Euler(
        THREE.MathUtils.degToRad(Number(record.transform.rotation.x) || 0),
        THREE.MathUtils.degToRad(Number(record.transform.rotation.y) || 0),
        THREE.MathUtils.degToRad(Number(record.transform.rotation.z) || 0),
      );
      const position = vectorFrom(record.transform.position);
      corners = corners.map((corner) => corner.applyEuler(rotation).add(position));
    }
  }

  const normal = corners[1]
    .clone()
    .sub(corners[0])
    .cross(corners[3].clone().sub(corners[0]));
  if (normal.lengthSq() < 1e-10) return null;
  normal.normalize();
  return { record, corners, normal };
}

function schedulePlanimetryDrawing() {
  if (!planimetryView || planimetryLayer.hidden || planimetryDrawFrame !== null) return;
  planimetryDrawFrame = requestAnimationFrame(() => {
    planimetryDrawFrame = null;
    renderPlanimetryDrawing();
  });
}

function renderPlanimetryDrawing() {
  if (!planimetryView || planimetryLayer.hidden) return;
  const context = planimetryCanvas.getContext("2d");
  const width = Math.max(1, planimetryCanvas.clientWidth);
  const height = Math.max(1, planimetryCanvas.clientHeight);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const displayWidth = Math.floor(width * pixelRatio);
  const displayHeight = Math.floor(height * pixelRatio);
  if (
    planimetryCanvas.width !== displayWidth ||
    planimetryCanvas.height !== displayHeight
  ) {
    planimetryCanvas.width = displayWidth;
    planimetryCanvas.height = displayHeight;
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  const rootStyle = getComputedStyle(document.documentElement);
  const color = (name, fallback) => rootStyle.getPropertyValue(name).trim() || fallback;
  const palette = {
    background: color("--canvas", "#f5f8fb"),
    grid: color("--line", "#dce3ea"),
    gridStrong: color("--line-strong", "#c7d2dd"),
    text: color("--text", "#18212b"),
    muted: color("--muted", "#607080"),
    accent: color("--accent", "#0f8b8d"),
    warn: color("--warn", "#d95d39"),
    ink: color("--ink", "#26323d"),
    panel: color("--panel", "#ffffff"),
  };
  context.fillStyle = palette.background;
  context.fillRect(0, 0, width, height);

  const positions = planeEndpointPositions(planimetryView.endpoints);
  if (!positions) {
    drawPlanimetryMessage(context, width, height, "Чертёж недоступен", palette);
    planimetryCanvas.dataset.ready = "false";
    return;
  }

  const geometryData = createPlaneGeometryFromPoints(positions);
  const patch = {
    record: null,
    corners: geometryData.corners.map((point) => point.clone()),
    normal: geometryData.normal.clone(),
  };
  geometryData.geometry.dispose();

  const origin = patch.corners[0];
  const uVector = patch.corners[1].clone().sub(origin);
  const vVector = patch.corners[3].clone().sub(origin);
  const patchWidth = uVector.length();
  const patchHeight = vVector.length();
  if (patchWidth < 1e-7 || patchHeight < 1e-7) {
    drawPlanimetryMessage(context, width, height, "Чертёж недоступен", palette);
    planimetryCanvas.dataset.ready = "false";
    return;
  }
  const uDirection = uVector.clone().normalize();
  const vDirection = vVector.clone().normalize();
  const padding = Math.min(44, Math.max(22, Math.min(width, height) * 0.08));
  const scale = Math.max(
    1,
    Math.min(
      (width - padding * 2) / patchWidth,
      (height - padding * 2) / patchHeight,
    ),
  );
  const drawingWidth = patchWidth * scale;
  const drawingHeight = patchHeight * scale;
  const left = (width - drawingWidth) / 2;
  const top = (height - drawingHeight) / 2;
  const tolerance = Math.max(patchWidth, patchHeight, 1) * 1e-4;
  const project = (point) => {
    const relative = point.clone().sub(origin);
    return {
      x: left + relative.dot(uDirection) * scale,
      y: top + drawingHeight - relative.dot(vDirection) * scale,
    };
  };

  drawPlanimetryGrid(
    context,
    { left, top, width: drawingWidth, height: drawingHeight, scale, patchWidth, patchHeight },
    palette,
  );

  let lineCount = 0;
  let sectionCount = 0;
  for (const record of appState.objects) {
    if (record.material?.visible === false) continue;

    if (SOLID_TYPES.has(record.type)) {
      for (const segment of planimetrySolidEdgeSegments(record, patch, tolerance)) {
        drawPlanimetrySegment(context, project, segment, {
          color: palette.ink,
          opacity: 0.72,
          width: 1.4,
        });
        lineCount += 1;
      }
      const sections = intersectPlaneWithSolid(patch, record);
      for (const segment of sections) {
        drawPlanimetrySegment(context, project, segment, {
          color: palette.warn,
          width: 2.2,
        });
        sectionCount += 1;
      }
      continue;
    }

    if (record.type === "plane") {
      const otherPatch = planeWorldPatch(record);
      const intersection = otherPatch
        ? intersectPlanePatches(patch, otherPatch)
        : null;
      if (intersection) {
        drawPlanimetrySegment(context, project, intersection, {
          color: palette.warn,
          width: 2,
        });
        lineCount += 1;
      }
      continue;
    }

    const line = planimetryRecordLine(record);
    if (
      !line ||
      !pointOnPlane(line.start, patch, tolerance) ||
      !pointOnPlane(line.end, patch, tolerance)
    ) {
      continue;
    }
    const clipped = clipSegmentToPlanePatch(line.start, line.end, patch.corners);
    if (!clipped) continue;
    drawPlanimetrySegment(context, project, clipped, {
      color: record.material?.color || palette.accent,
      opacity: clamp(Number(record.material?.opacity ?? 1), 0.15, 1),
      width: line.type === "segment" ? 2.3 : 1.9,
      arrow: line.type === "ray",
    });
    if (line.type === "segment" && appState.meta.showLengths !== false) {
      drawPlanimetryLength(context, project, clipped, palette);
    }
    lineCount += 1;
  }

  const points = collectPlanimetryPoints(patch, tolerance);
  for (const point of points) {
    drawPlanimetryPoint(context, project(point.position), point, palette, width, height);
  }
  drawPlanimetryAnnotations(context, width, height);

  planimetryCanvas.dataset.ready = "true";
  planimetryCanvas.dataset.pointCount = String(points.length);
  planimetryCanvas.dataset.lineCount = String(lineCount);
  planimetryCanvas.dataset.sectionCount = String(sectionCount);
}

function drawPlanimetryAnnotations(context, width, height) {
  const strokes = planimetryView?.strokes || [];
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 2.4;
  for (const stroke of strokes) {
    if (!stroke.points?.length) continue;
    context.strokeStyle = stroke.color || "#d95d39";
    context.fillStyle = stroke.color || "#d95d39";
    if (stroke.points.length === 1) {
      context.beginPath();
      context.arc(
        stroke.points[0].x * width,
        stroke.points[0].y * height,
        context.lineWidth / 2,
        0,
        Math.PI * 2,
      );
      context.fill();
      continue;
    }
    context.beginPath();
    stroke.points.forEach((point, index) => {
      const x = point.x * width;
      const y = point.y * height;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
  }
  context.restore();
  planimetryCanvas.dataset.strokeCount = String(strokes.length);
}

function drawPlanimetryGrid(context, metrics, palette) {
  const {
    left,
    top,
    width,
    height,
    scale,
    patchWidth,
    patchHeight,
  } = metrics;
  const step = scale >= 90 ? 0.5 : scale < 24 ? 2 : 1;
  context.save();
  context.beginPath();
  context.rect(left, top, width, height);
  context.clip();
  context.lineWidth = 1;
  context.strokeStyle = palette.grid;

  for (let value = 0; value <= patchWidth + 1e-7; value += step) {
    const x = left + value * scale;
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, top + height);
    context.stroke();
  }
  for (let value = 0; value <= patchHeight + 1e-7; value += step) {
    const y = top + height - value * scale;
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(left + width, y);
    context.stroke();
  }
  context.restore();
}

function drawPlanimetrySegment(context, project, segment, options = {}) {
  const start = project(segment.start);
  const end = project(segment.end);
  context.save();
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.strokeStyle = options.color || "#26323d";
  context.globalAlpha = options.opacity ?? 1;
  context.lineWidth = options.width || 2;
  context.lineCap = "round";
  context.stroke();

  if (options.arrow) {
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const size = 9;
    context.beginPath();
    context.moveTo(end.x, end.y);
    context.lineTo(
      end.x - Math.cos(angle - Math.PI / 6) * size,
      end.y - Math.sin(angle - Math.PI / 6) * size,
    );
    context.moveTo(end.x, end.y);
    context.lineTo(
      end.x - Math.cos(angle + Math.PI / 6) * size,
      end.y - Math.sin(angle + Math.PI / 6) * size,
    );
    context.stroke();
  }
  context.restore();
}

function drawPlanimetryLength(context, project, segment, palette) {
  const middle = project(segment.start.clone().lerp(segment.end, 0.5));
  const text = formatLength(segment.start.distanceTo(segment.end));
  context.save();
  context.font = "600 12px Inter, Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  const width = context.measureText(text).width + 8;
  context.fillStyle = palette.panel;
  context.fillRect(middle.x - width / 2, middle.y - 9, width, 18);
  context.fillStyle = palette.text;
  context.fillText(text, middle.x, middle.y);
  context.restore();
}

function drawPlanimetryPoint(context, screenPoint, point, palette, width, height) {
  context.save();
  context.beginPath();
  context.arc(screenPoint.x, screenPoint.y, point.selected ? 4.5 : 3.5, 0, Math.PI * 2);
  context.fillStyle = point.selected ? palette.accent : palette.warn;
  context.fill();
  if (point.selected) {
    context.lineWidth = 2;
    context.strokeStyle = palette.panel;
    context.stroke();
  }

  const label = Array.from(point.labels).join("/");
  context.font = "700 13px Inter, Arial, sans-serif";
  context.textAlign = screenPoint.x > width - 55 ? "right" : "left";
  context.textBaseline = screenPoint.y < 24 ? "top" : "bottom";
  context.lineJoin = "round";
  context.lineWidth = 4;
  context.strokeStyle = palette.panel;
  const labelX = screenPoint.x + (context.textAlign === "right" ? -7 : 7);
  const labelY = screenPoint.y + (context.textBaseline === "top" ? 7 : -7);
  context.strokeText(label, labelX, labelY);
  context.fillStyle = palette.text;
  context.fillText(label, labelX, labelY);
  context.restore();
}

function drawPlanimetryMessage(context, width, height, message, palette) {
  context.save();
  context.fillStyle = palette.muted;
  context.font = "600 14px Inter, Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(message, width / 2, height / 2);
  context.restore();
}

function planimetryRecordLine(record) {
  if (record.type === "segment") {
    const linked = segmentEndpoints(record);
    const start = endpointPosition(linked.start);
    const end = endpointPosition(linked.end);
    return start && end ? { type: record.type, start, end } : null;
  }
  if (record.type === "line") {
    const data = lineDisplayData(record);
    return data ? { type: record.type, start: data.start, end: data.end } : null;
  }
  if (record.type === "ray") {
    const data = rayDisplayData(record);
    return data ? { type: record.type, start: data.start, end: data.end } : null;
  }
  if (record.type === "bisector") {
    const data = bisectorConstructionData(
      Object.values(bisectorRecordEndpoints(record)),
      record.params.length,
    );
    return data ? { type: record.type, start: data.vertex, end: data.end } : null;
  }
  if (record.type === "median") {
    const data = medianConstructionData(Object.values(medianRecordEndpoints(record)));
    return data ? { type: record.type, start: data.vertex, end: data.midpoint } : null;
  }
  if (record.type === "altitude") {
    const data = altitudeConstructionData(Object.values(altitudeRecordEndpoints(record)));
    return data ? { type: record.type, start: data.vertex, end: data.foot } : null;
  }
  if (record.type === "perpendicular") {
    const data = perpendicularRecordData(record);
    return data ? { type: record.type, start: data.start, end: data.end } : null;
  }
  if (record.type === "parallel") {
    const data = parallelRecordData(record);
    return data ? { type: record.type, start: data.start, end: data.end } : null;
  }
  return null;
}

function pointOnPlane(point, patch, tolerance) {
  return (
    Math.abs(patch.normal.dot(point.clone().sub(patch.corners[0]))) <= tolerance
  );
}

function pointInsidePlanePatch(point, patch, tolerance) {
  const origin = patch.corners[0];
  const u = patch.corners[1].clone().sub(origin);
  const v = patch.corners[3].clone().sub(origin);
  const relative = point.clone().sub(origin);
  const uAmount = relative.dot(u) / u.lengthSq();
  const vAmount = relative.dot(v) / v.lengthSq();
  return (
    uAmount >= -tolerance &&
    uAmount <= 1 + tolerance &&
    vAmount >= -tolerance &&
    vAmount <= 1 + tolerance
  );
}

function collectPlanimetryPoints(patch, tolerance) {
  const points = new Map();
  const selectedKeys = new Set(planimetryView.endpoints.map(endpointKey));
  const addEndpoint = (endpoint) => {
    const position = endpointPosition(endpoint);
    if (
      !position ||
      !pointOnPlane(position, patch, tolerance) ||
      !pointInsidePlanePatch(position, patch, 1e-5)
    ) {
      return;
    }
    const key = [position.x, position.y, position.z]
      .map((value) => Math.round(value * 10000))
      .join(",");
    const existing = points.get(key) || {
      position,
      labels: new Set(),
      selected: false,
    };
    existing.labels.add(planimetryEndpointLabel(endpoint));
    existing.selected ||= selectedKeys.has(endpointKey(endpoint));
    points.set(key, existing);
  };

  for (const record of appState.objects) {
    if (record.material?.visible === false) continue;
    if (record.type === "point") {
      addEndpoint(pointEndpoint(record.id));
    }
    for (const descriptor of characteristicPointDescriptors(record)) {
      addEndpoint(anchorEndpoint(record.id, descriptor.key));
    }
  }
  for (const endpoint of planimetryView.endpoints) {
    addEndpoint(endpoint);
  }
  return Array.from(points.values());
}

function planimetrySolidEdgeSegments(record, patch, tolerance) {
  const group = objectRegistry.get(record.id);
  if (!group) return [];
  group.updateMatrixWorld(true);
  const edgeObject = group.children.find(
    (child) =>
      child.isLineSegments &&
      child.material?.isLineBasicMaterial &&
      !child.material?.isLineDashedMaterial &&
      child.geometry?.attributes?.position,
  );
  if (!edgeObject) return [];
  edgeObject.updateMatrixWorld(true);

  const position = edgeObject.geometry.attributes.position;
  const segments = [];
  const seen = new Set();
  for (let index = 0; index + 1 < position.count; index += 2) {
    const start = new THREE.Vector3()
      .fromBufferAttribute(position, index)
      .applyMatrix4(edgeObject.matrixWorld);
    const end = new THREE.Vector3()
      .fromBufferAttribute(position, index + 1)
      .applyMatrix4(edgeObject.matrixWorld);
    if (
      !pointOnPlane(start, patch, tolerance) ||
      !pointOnPlane(end, patch, tolerance)
    ) {
      continue;
    }
    const clipped = clipSegmentToPlanePatch(start, end, patch.corners);
    if (!clipped) continue;
    const key = segmentKey(clipped.start, clipped.end);
    if (seen.has(key)) continue;
    seen.add(key);
    segments.push(clipped);
  }
  return segments;
}

function intersectPlanePatches(first, second) {
  const direction = first.normal.clone().cross(second.normal);
  const directionLengthSq = direction.lengthSq();
  if (directionLengthSq < 1e-9) return null;

  const firstDistance = first.normal.dot(first.corners[0]);
  const secondDistance = second.normal.dot(second.corners[0]);
  const point = second.normal
    .clone()
    .cross(direction)
    .multiplyScalar(firstDistance)
    .add(
      direction
        .clone()
        .cross(first.normal)
        .multiplyScalar(secondDistance),
    )
    .divideScalar(directionLengthSq);
  direction.normalize();

  const firstInterval = lineIntervalInPlanePatch(point, direction, first.corners);
  const secondInterval = lineIntervalInPlanePatch(point, direction, second.corners);
  if (!firstInterval || !secondInterval) return null;

  const startValue = Math.max(firstInterval.min, secondInterval.min);
  const endValue = Math.min(firstInterval.max, secondInterval.max);
  if (endValue - startValue < 1e-4) return null;

  return {
    start: point.clone().addScaledVector(direction, startValue),
    end: point.clone().addScaledVector(direction, endValue),
  };
}

function lineIntervalInPlanePatch(point, direction, corners) {
  const origin = corners[0];
  const u = corners[1].clone().sub(origin);
  const v = corners[3].clone().sub(origin);
  const uLengthSq = u.lengthSq();
  const vLengthSq = v.lengthSq();
  if (uLengthSq < 1e-10 || vLengthSq < 1e-10) return null;

  const relative = point.clone().sub(origin);
  let interval = { min: Number.NEGATIVE_INFINITY, max: Number.POSITIVE_INFINITY };
  interval = clipLineCoordinate(
    relative.dot(u) / uLengthSq,
    direction.dot(u) / uLengthSq,
    interval,
  );
  if (!interval) return null;
  return clipLineCoordinate(
    relative.dot(v) / vLengthSq,
    direction.dot(v) / vLengthSq,
    interval,
  );
}

function clipLineCoordinate(base, delta, interval) {
  if (Math.abs(delta) < 1e-10) {
    return base >= -1e-7 && base <= 1 + 1e-7 ? interval : null;
  }
  const first = (0 - base) / delta;
  const second = (1 - base) / delta;
  return {
    min: Math.max(interval.min, Math.min(first, second)),
    max: Math.min(interval.max, Math.max(first, second)),
  };
}

function addDepthAwareSegment(group, start, end, record) {
  const color = record.material.color || "#0f8b8d";
  const opacity = clamp(Number(record.material.opacity), 0.05, 1);
  const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);

  const hiddenLine = new THREE.Line(
    geometry.clone(),
    new THREE.LineDashedMaterial({
      color,
      dashSize: 0.16,
      gapSize: 0.11,
      transparent: true,
      opacity: opacity * 0.78,
      depthTest: true,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    }),
  );
  hiddenLine.computeLineDistances();
  hiddenLine.renderOrder = 3;
  hiddenLine.userData.segmentLayer = "hidden";
  decoratePickable(hiddenLine, record.id);
  group.add(hiddenLine);

  const visibleLine = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthTest: true,
      depthFunc: THREE.LessEqualDepth,
      depthWrite: false,
    }),
  );
  visibleLine.renderOrder = 4;
  visibleLine.userData.segmentLayer = "visible";
  decoratePickable(visibleLine, record.id);
  registerPointPlacementTarget(visibleLine, "line");
  group.add(visibleLine);

  if (record.type === "segment" && appState.meta.showLengths !== false) {
    addLengthLabel(group, start, end);
  }
}

function addRayArrowhead(group, start, end, record) {
  const direction = end.clone().sub(start);
  if (direction.lengthSq() < 1e-10) return;
  direction.normalize();

  const height = 0.28;
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, height, 16),
    new THREE.MeshBasicMaterial({
      color: record.material.color || "#5d4777",
      transparent: Number(record.material.opacity) < 1,
      opacity: clamp(Number(record.material.opacity), 0.05, 1),
      depthTest: true,
      depthWrite: false,
    }),
  );
  arrow.position.copy(end).addScaledVector(direction, -height / 2);
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  arrow.renderOrder = 4;
  decoratePickable(arrow, record.id);
  group.add(arrow);
}

function addLengthLabel(group, start, end) {
  const length = start.distanceTo(end);
  if (!Number.isFinite(length) || length < 1e-6) return;
  const midpoint = start.clone().lerp(end, 0.5);
  const offset = midpoint.clone();
  offset.y = 0;
  if (offset.lengthSq() < 1e-8) {
    offset.set(0, 0.08, 0);
  } else {
    offset.normalize().multiplyScalar(0.08);
    offset.y += 0.035;
  }
  const label = createTextSprite(formatLength(length), {
    color: currentTheme === "dark" ? "#f5f8fb" : "#18212b",
    worldHeight: 0.22,
    opacity: 1,
    compact: true,
  });
  label.position.copy(midpoint).add(offset);
  label.userData.lengthLabel = true;
  group.add(label);
}

function formatLength(value) {
  return String(Number(value.toFixed(2)));
}

function updateLengthLabelCount() {
  let count = 0;
  for (const group of objectRegistry.values()) {
    group.traverse((child) => {
      if (child.userData.lengthLabel) count += 1;
    });
  }
  canvas.dataset.lengthLabels = String(count);
  canvas.dataset.showLengths = String(appState.meta.showLengths !== false);
}

function addCharacteristicPoints(group, record) {
  const descriptors = characteristicPointDescriptors(record);
  if (!descriptors.length) return;

  const markerRadius = characteristicPointRadius(record);
  for (const descriptor of descriptors) {
    const endpoint = anchorEndpoint(record.id, descriptor.key);
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(markerRadius, 16, 12),
      new THREE.MeshBasicMaterial({
        color: "#d95d39",
        depthTest: false,
        depthWrite: false,
      }),
    );
    marker.position.copy(descriptor.position);
    marker.userData.endpointRef = endpoint;
    marker.renderOrder = 4;
    decoratePickable(marker, record.id);
    registerPointPlacementBlocker(marker);
    group.add(marker);

    const label = createTextSprite(anchorDisplayLabel(record, descriptor.key), {
      color: currentTheme === "dark" ? "#f5f8fb" : "#18212b",
      worldHeight: 0.24,
      opacity: 1,
      compact: true,
    });
    label.position.copy(descriptor.position);
    label.position.x += markerRadius * 2.5;
    label.position.y += markerRadius * 2.6;
    label.userData.endpointRef = endpoint;
    decoratePickable(label, record.id);
    group.add(label);
  }
}

function characteristicPointDescriptors(record) {
  const vertices = (points) =>
    points.map((position, index) => ({
      key: `vertex-${index + 1}`,
      label: `вершина ${index + 1}`,
      position,
    }));

  if (record.type === "box") {
    const x = positive(record.params.width, 2) / 2;
    const y = positive(record.params.height, 2) / 2;
    const z = positive(record.params.depth, 2) / 2;
    return vertices([
      new THREE.Vector3(-x, -y, -z),
      new THREE.Vector3(x, -y, -z),
      new THREE.Vector3(x, -y, z),
      new THREE.Vector3(-x, -y, z),
      new THREE.Vector3(-x, y, -z),
      new THREE.Vector3(x, y, -z),
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(-x, y, z),
    ]);
  }

  if (record.type === "cube") {
    const half = positive(record.params.size, 2) / 2;
    return vertices([
      new THREE.Vector3(-half, -half, -half),
      new THREE.Vector3(half, -half, -half),
      new THREE.Vector3(half, -half, half),
      new THREE.Vector3(-half, -half, half),
      new THREE.Vector3(-half, half, -half),
      new THREE.Vector3(half, half, -half),
      new THREE.Vector3(half, half, half),
      new THREE.Vector3(-half, half, half),
    ]);
  }

  if (record.type === "pyramid") {
    const height = positive(record.params.height, 2.2);
    const bottom = polygonRingPoints(
      record.params.baseSides,
      positive(record.params.width, 2),
      positive(record.params.depth, 2),
      -height / 2,
    );
    return vertices([...bottom, new THREE.Vector3(0, height / 2, 0)]);
  }

  if (record.type === "prism") {
    const height = positive(record.params.height, 2.4);
    const sides = polygonSideCount(record.params.baseSides, 6);
    return vertices([
      ...polygonRingPoints(
        sides,
        positive(record.params.width, 2.2),
        positive(record.params.depth, 2.2),
        -height / 2,
      ),
      ...polygonRingPoints(
        sides,
        positive(record.params.width, 2.2),
        positive(record.params.depth, 2.2),
        height / 2,
      ),
    ]);
  }

  if (record.type === "truncatedPyramid") {
    const height = positive(record.params.height, 2.4);
    const sides = polygonSideCount(record.params.baseSides, 4);
    return vertices([
      ...polygonRingPoints(
        sides,
        positive(record.params.bottomWidth, 2.4),
        positive(record.params.bottomDepth, 2.4),
        -height / 2,
      ),
      ...polygonRingPoints(
        sides,
        positive(record.params.topWidth, 1.2),
        positive(record.params.topDepth, 1.2),
        height / 2,
      ),
    ]);
  }

  if (record.type === "cone") {
    const y = positive(record.params.height, 2) / 2;
    return [
      { key: "base-center", label: "центр основания", position: new THREE.Vector3(0, -y, 0) },
      { key: "apex", label: "вершина", position: new THREE.Vector3(0, y, 0) },
    ];
  }

  if (record.type === "cylinder") {
    const y = positive(record.params.height, 2) / 2;
    return [
      {
        key: "bottom-center",
        label: "центр нижнего основания",
        position: new THREE.Vector3(0, -y, 0),
      },
      {
        key: "top-center",
        label: "центр верхнего основания",
        position: new THREE.Vector3(0, y, 0),
      },
    ];
  }

  if (record.type === "truncatedCone") {
    const y = positive(record.params.height, 2.4) / 2;
    return [
      {
        key: "bottom-center",
        label: "центр нижнего основания",
        position: new THREE.Vector3(0, -y, 0),
      },
      {
        key: "top-center",
        label: "центр верхнего основания",
        position: new THREE.Vector3(0, y, 0),
      },
    ];
  }

  if (record.type === "sphere") {
    return [{ key: "center", label: "центр", position: new THREE.Vector3(0, 0, 0) }];
  }

  if (record.type === "plane") {
    if (Array.isArray(record.params.pointEndpoints)) {
      return [];
    }
    const x = positive(record.params.width, 4) / 2;
    const y = positive(record.params.height, 3) / 2;
    return vertices([
      new THREE.Vector3(-x, -y, 0.01),
      new THREE.Vector3(x, -y, 0.01),
      new THREE.Vector3(x, y, 0.01),
      new THREE.Vector3(-x, y, 0.01),
    ]);
  }

  return [];
}

function characteristicPointRadius() {
  return POINT_MARKER_RADIUS;
}

function createMaterial(record) {
  const filled = record.material.filled !== false;
  const opacity = clamp(Number(record.material.opacity), 0.05, 1);

  if (!filled) {
    return new THREE.MeshBasicMaterial({
      color: record.material.color,
      colorWrite: false,
      depthTest: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  }

  if (record.type === "plane") {
    return new THREE.MeshBasicMaterial({
      color: record.material.color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: record.material.color,
    transparent: opacity < 1,
    opacity,
    roughness: 0.58,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

function polygonRingPoints(sides, width, depth, y) {
  const count = polygonSideCount(sides, 4);
  const diameter = Math.min(
    positive(width, 2),
    positive(depth, positive(width, 2)),
  );
  const radius = diameter / 2;
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
    return new THREE.Vector3(
      Math.cos(angle) * radius,
      y,
      Math.sin(angle) * radius,
    );
  });
}

function createRingSolidGeometry(bottom, top) {
  const sides = bottom.length;
  const positions = [...bottom, ...top].flatMap((point) => [point.x, point.y, point.z]);
  const indices = [];
  for (let index = 1; index < sides - 1; index += 1) {
    indices.push(0, index + 1, index);
    indices.push(sides, sides + index, sides + index + 1);
  }
  for (let index = 0; index < sides; index += 1) {
    const next = (index + 1) % sides;
    indices.push(index, next, sides + next);
    indices.push(index, sides + next, sides + index);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  return flatPolyhedronGeometry(geometry);
}

function createPyramidGeometry(width, depth, height, sides = 4) {
  const bottom = polygonRingPoints(sides, width, depth, -height / 2);
  const apex = new THREE.Vector3(0, height / 2, 0);
  const positions = [...bottom, apex].flatMap((point) => [point.x, point.y, point.z]);
  const apexIndex = bottom.length;
  const indices = [];
  for (let index = 1; index < bottom.length - 1; index += 1) {
    indices.push(0, index + 1, index);
  }
  for (let index = 0; index < bottom.length; index += 1) {
    indices.push(index, (index + 1) % bottom.length, apexIndex);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  return flatPolyhedronGeometry(geometry);
}

function createPrismGeometry(width, depth, height, sides = 6) {
  const bottom = polygonRingPoints(sides, width, depth, -height / 2);
  const top = polygonRingPoints(sides, width, depth, height / 2);
  return createRingSolidGeometry(bottom, top);
}

function createTruncatedPyramidGeometry(
  bottomWidth,
  bottomDepth,
  topWidth,
  topDepth,
  height,
  sides = 4,
) {
  const bottom = polygonRingPoints(sides, bottomWidth, bottomDepth, -height / 2);
  const top = polygonRingPoints(sides, topWidth, topDepth, height / 2);
  return createRingSolidGeometry(bottom, top);
}

function flatPolyhedronGeometry(geometry) {
  const flatGeometry = geometry.toNonIndexed();
  geometry.dispose();
  flatGeometry.computeVertexNormals();
  return flatGeometry;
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
  if (!force && !text) return null;
  if (!text) return null;

  const sprite = createTextSprite(text, {
    color: "#18212b",
    worldHeight: record.type === "point" ? 0.34 : 0.38,
    opacity: 0.96,
  });
  sprite.position.set(0, yOffset, 0);
  decoratePickable(sprite, record.id);
  group.add(sprite);
  return sprite;
}

function createTextSprite(text, options = {}) {
  const compact = options.compact === true;
  const fontSize = compact ? 48 : 54;
  const paddingX = compact ? 8 : 18;
  const paddingY = compact ? 5 : 11;
  const lineHeight = Math.ceil(fontSize * 1.18);
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const scale = 2;
  const canvasElement = document.createElement("canvas");
  const context = canvasElement.getContext("2d");
  context.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
  const textWidth = Math.max(...lines.map((line) => context.measureText(line || " ").width));
  const width = Math.max(72, textWidth + paddingX * 2);
  const height = lineHeight * lines.length + paddingY * 2;

  canvasElement.width = Math.ceil(width * scale);
  canvasElement.height = Math.ceil(height * scale);
  context.scale(scale, scale);
  context.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
  context.textBaseline = "middle";
  if (!compact) {
    context.fillStyle = `rgba(255, 255, 255, ${options.opacity ?? 0.94})`;
    roundRect(context, 0, 0, width, height, 8);
    context.fill();
    context.strokeStyle = "rgba(24, 33, 43, 0.18)";
    context.lineWidth = 1;
    roundRect(context, 0.5, 0.5, width - 1, height - 1, 8);
    context.stroke();
  } else {
    context.strokeStyle = currentTheme === "dark" ? "rgba(17, 24, 33, 0.95)" : "rgba(255, 255, 255, 0.98)";
    context.lineWidth = 6;
    context.lineJoin = "round";
    lines.forEach((line, index) => {
      context.strokeText(
        line,
        paddingX,
        paddingY + lineHeight * (index + 0.5) + 1,
      );
    });
  }
  context.fillStyle = options.color || "#18212b";
  lines.forEach((line, index) => {
    context.fillText(
      line,
      paddingX,
      paddingY + lineHeight * (index + 0.5) + 1,
    );
  });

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
  const totalWorldHeight = worldHeight * lines.length;
  sprite.scale.set(
    (totalWorldHeight * canvasElement.width) / canvasElement.height,
    totalWorldHeight,
    1,
  );
  sprite.userData.textAspect = canvasElement.width / canvasElement.height;
  sprite.userData.textLineCount = lines.length;
  sprite.renderOrder = 20;
  return sprite;
}

function addLabelResizeHandles(group, record) {
  const handles = [];
  for (const corner of ["nw", "ne", "sw", "se"]) {
    const handle = new THREE.Sprite(
      new THREE.SpriteMaterial({
        color: "#0f8b8d",
        depthTest: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.96,
      }),
    );
    handle.name = `label-resize-${corner}`;
    handle.userData.labelResizeCorner = corner;
    handle.renderOrder = 26;
    decoratePickable(handle, record.id);
    group.add(handle);
    handles.push(handle);
  }
  group.userData.labelResizeHandles = handles;
  updateLabelSceneVisual(record, group);
}

function updateLabelSceneVisual(record, group = objectRegistry.get(record.id)) {
  const sprite = group?.userData?.labelSprite;
  if (!group || !sprite) return;

  const lineCount = Math.max(1, Number(sprite.userData.textLineCount) || 1);
  const aspect = positive(sprite.userData.textAspect, 1);
  const totalHeight = positive(record.params.size, 0.42) * lineCount;
  const totalWidth = totalHeight * aspect;
  sprite.scale.set(totalWidth, totalHeight, 1);

  const handles = group.userData.labelResizeHandles || [];
  const cameraQuaternion = camera.getWorldQuaternion(new THREE.Quaternion());
  const groupQuaternion = group.getWorldQuaternion(new THREE.Quaternion());
  const inverseGroupQuaternion = groupQuaternion.invert();
  const localRight = new THREE.Vector3(1, 0, 0)
    .applyQuaternion(cameraQuaternion)
    .applyQuaternion(inverseGroupQuaternion);
  const localUp = new THREE.Vector3(0, 1, 0)
    .applyQuaternion(cameraQuaternion)
    .applyQuaternion(inverseGroupQuaternion);
  const handleSize = clamp(totalHeight * 0.16, 0.11, 0.18);
  const offset = handleSize * 0.35;

  for (const handle of handles) {
    const corner = handle.userData.labelResizeCorner;
    const horizontal = corner.includes("e") ? 1 : -1;
    const vertical = corner.includes("n") ? 1 : -1;
    handle.position
      .copy(localRight)
      .multiplyScalar(horizontal * (totalWidth / 2 + offset))
      .addScaledVector(localUp, vertical * (totalHeight / 2 + offset));
    handle.scale.set(handleSize, handleSize, 1);
  }
}

function syncLabelResizeHandleVisibility() {
  let visibleHandleCount = 0;
  for (const [id, group] of objectRegistry) {
    const handles = group.userData.labelResizeHandles || [];
    if (!handles.length) continue;
    const visible =
      id === selectedId &&
      constructionMode === null;
    handles.forEach((handle) => {
      handle.visible = visible;
    });
    if (visible) {
      const record = appState.objects.find((item) => item.id === id);
      if (record) updateLabelSceneVisual(record, group);
      visibleHandleCount = handles.length;
    }
  }
  canvas.dataset.labelResizeHandles = String(visibleHandleCount);
}

function hideLabelResizeHandles() {
  for (const group of objectRegistry.values()) {
    for (const handle of group.userData.labelResizeHandles || []) {
      handle.visible = false;
    }
  }
}

function updateLabelResizeHandleTelemetry() {
  const group = selectedId ? objectRegistry.get(selectedId) : null;
  const handles = group?.userData?.labelResizeHandles || [];
  if (!handles.length || !handles.some((handle) => handle.visible)) {
    delete canvas.dataset.labelResizeCornerSe;
    return;
  }
  const handle = handles.find(
    (candidate) => candidate.userData.labelResizeCorner === "se",
  );
  if (!handle) return;
  const position = handle.getWorldPosition(new THREE.Vector3()).project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  const x = rect.left + ((position.x + 1) / 2) * rect.width;
  const y = rect.top + ((1 - position.y) / 2) * rect.height;
  canvas.dataset.labelResizeCornerSe = `${round(x)},${round(y)}`;
}

function handleLabelResizeHover(event) {
  if (labelResizeState) return;
  const selected = selectedRecord();
  if (selected?.type !== "label" || constructionMode) {
    canvas.classList.remove("label-resize-hover");
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster
    .intersectObjects(Array.from(pickables), true)
    .some((intersection) => intersection.object.userData.labelResizeCorner);
  canvas.classList.toggle("label-resize-hover", hit);
}

function beginLabelSceneResize(event, intersection) {
  const objectId = intersection.object.userData.objectId;
  const record = appState.objects.find(
    (item) => item.id === objectId && item.type === "label",
  );
  const group = objectRegistry.get(objectId);
  if (!record || !group) return;

  event.preventDefault();
  event.stopPropagation();
  selectObject(objectId, { revealProperties: false });
  const center = group.getWorldPosition(new THREE.Vector3()).project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  const centerX = rect.left + ((center.x + 1) / 2) * rect.width;
  const centerY = rect.top + ((1 - center.y) / 2) * rect.height;
  labelResizeState = {
    objectId,
    pointerId: event.pointerId,
    centerX,
    centerY,
    startDistance: Math.max(12, Math.hypot(event.clientX - centerX, event.clientY - centerY)),
    startSize: positive(record.params.size, 0.42),
    changed: false,
    orbitWasEnabled: orbitControls.enabled,
    controlsWereVisible: transformControls.visible,
    controlsWereEnabled: transformControls.enabled,
  };
  orbitControls.enabled = false;
  transformControls.detach();
  transformControls.visible = false;
  transformControls.enabled = false;
  try {
    canvas.setPointerCapture?.(event.pointerId);
  } catch {
    // Pointer capture may be unavailable for synthetic or already-ended pointers.
  }
  canvas.classList.add("label-resize-hover");
}

function continueLabelSceneResize(event) {
  if (!labelResizeState || event.pointerId !== labelResizeState.pointerId) return;
  const record = appState.objects.find(
    (item) => item.id === labelResizeState.objectId && item.type === "label",
  );
  if (!record) return;

  const distance = Math.hypot(
    event.clientX - labelResizeState.centerX,
    event.clientY - labelResizeState.centerY,
  );
  const nextSize = round(
    clamp(
      labelResizeState.startSize * (distance / labelResizeState.startDistance),
      0.12,
      4,
    ),
  );
  if (Math.abs(nextSize - Number(record.params.size)) < 0.001) return;
  record.params.size = nextSize;
  labelResizeState.changed = true;
  updateLabelSceneVisual(record);
  const sizeInput = propertyForm.querySelector('[data-path="params.size"]');
  if (sizeInput && document.activeElement !== sizeInput) {
    sizeInput.value = String(nextSize);
  }
}

function finishLabelSceneResize(event) {
  if (!labelResizeState || event.pointerId !== labelResizeState.pointerId) return;
  const state = labelResizeState;
  labelResizeState = null;
  if (canvas.hasPointerCapture?.(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  orbitControls.enabled = state.orbitWasEnabled;
  transformControls.visible = state.controlsWereVisible;
  transformControls.enabled = state.controlsWereEnabled;
  canvas.classList.remove("label-resize-hover");
  attachTransform();
  syncLabelResizeHandleVisibility();
  if (state.changed) {
    markChanged("Размер подписи изменён");
  }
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

function registerPointPlacementTarget(object, kind) {
  object.userData.pointPlacementKind = kind;
  pointPlacementTargets.add(object);
}

function registerPointPlacementBlocker(object) {
  pointPlacementBlockers.add(object);
}

function selectObject(id, options = {}) {
  selectedAnchorEndpoint = null;
  selectedId = id && appState.objects.some((item) => item.id === id) ? id : null;
  syncLabelResizeHandleVisibility();
  attachTransform();
  renderInspector();
  renderObjectList();
  if (selectedId && options.revealProperties !== false) {
    revealSelectedObjectProperties();
  }
}

function selectCharacteristicPoint(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (endpoint?.kind !== "anchor" || !endpointExists(endpoint)) return;

  selectedId = endpoint.objectId;
  selectedAnchorEndpoint = clone(endpoint);
  attachTransform();
  renderInspector();
  renderObjectList();
  revealSelectedObjectProperties();
  setStatus(`Выбрана точка ${endpointName(endpoint)}`);
}

function revealSelectedObjectProperties() {
  if (!inspectorSection || !rightSidebar) return;

  if (window.innerWidth > 880 && currentSidebarWidth("right") === 0) {
    setSidebarWidth("right", defaultSidebarWidth("right"));
  }

  requestAnimationFrame(() => {
    if (window.innerWidth <= 880) {
      inspectorSection.scrollIntoView({ block: "start", behavior: "smooth" });
    } else {
      rightSidebar.scrollTo({
        top: Math.max(0, inspectorSection.offsetTop - 12),
        behavior: "smooth",
      });
    }

    inspectorSection.classList.remove("selection-revealed");
    void inspectorSection.offsetWidth;
    inspectorSection.classList.add("selection-revealed");
    window.setTimeout(() => inspectorSection.classList.remove("selection-revealed"), 900);
  });
}

function attachTransform() {
  const record = selectedRecord();
  const group = selectedId ? objectRegistry.get(selectedId) : null;
  const linkedPlane = record?.type === "plane" && Array.isArray(record.params.pointEndpoints);
  const automaticPoint = record?.type === "point" && Boolean(record.params?.autoIntersection);
  const linkedMidpoint = record?.type === "point" && Boolean(record.params?.midpoint);
  const attachedPoint = record?.type === "point" && Boolean(record.params?.attachment);
  if (
    !group ||
    selectedAnchorEndpoint ||
    controlMode === "select" ||
    [
      "segment",
      "line",
      "ray",
      "bisector",
      "median",
      "altitude",
      "perpendicular",
      "parallel",
    ].includes(record?.type) ||
    linkedPlane ||
    automaticPoint ||
    linkedMidpoint ||
    attachedPoint
  ) {
    transformControls.detach();
    return;
  }
  transformControls.setMode(controlMode);
  transformControls.attach(group);
}

function setControlMode(mode, options = {}) {
  if (!options.keepConstruction) {
    cancelConstructionMode();
  }
  controlMode = mode === "rotate" ? "rotate" : mode === "select" ? "select" : "translate";
  document.querySelector("#mode-select").classList.toggle("active", controlMode === "select");
  document.querySelector("#mode-move").classList.toggle("active", controlMode === "translate");
  document.querySelector("#mode-rotate").classList.toggle("active", controlMode === "rotate");
  attachTransform();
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
  scheduleLiveDependencyRebuild(record.id);
  schedulePlanimetryDrawing();
  persistDraftSoon();
}

function scheduleLiveDependencyRebuild(objectId) {
  liveDependencyOwnerId = objectId;
  if (liveDependencyFrame !== null) return;
  liveDependencyFrame = requestAnimationFrame(() => {
    liveDependencyFrame = null;
    const ownerId = liveDependencyOwnerId;
    liveDependencyOwnerId = null;
    if (!ownerId) return;
    rebuildConnectedSegments(ownerId, { live: true });
    synchronizeAutomaticIntersectionPoints({
      transient: true,
      buildOptions: { deferFinalize: true },
    });
    const owner = appState.objects.find((item) => item.id === ownerId);
    if (owner?.type === "plane" || SOLID_TYPES.has(owner?.type)) {
      schedulePlaneIntersectionRebuild();
    }
    canvas.dataset.liveDependencyUpdates = String(
      Number(canvas.dataset.liveDependencyUpdates || 0) + 1,
    );
  });
}

function flushLiveDependencyRebuild() {
  if (liveDependencyFrame !== null) {
    cancelAnimationFrame(liveDependencyFrame);
    liveDependencyFrame = null;
  }
  const ownerId = liveDependencyOwnerId;
  liveDependencyOwnerId = null;
  if (!ownerId) return;
  rebuildConnectedSegments(ownerId, { live: true });
  synchronizeAutomaticIntersectionPoints({
    transient: true,
    buildOptions: { deferFinalize: true },
  });
}

function handleCanvasPointer(event) {
  if (transformControls.dragging) return;
  if (constructionMode === "point") {
    event.preventDefault();
    placePointAtPreview(event);
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const intersections = raycaster.intersectObjects(Array.from(pickables), true);
  const labelResizeHit = intersections.find(
    (intersection) => intersection.object.userData.labelResizeCorner,
  );
  if (labelResizeHit) {
    beginLabelSceneResize(event, labelResizeHit);
    return;
  }
  const selectableLineHit = findSelectableConstructionLineHit(intersections);
  if (
    constructionMode === "parallel" &&
    parallelPointEndpoint &&
    selectableLineHit
  ) {
    event.preventDefault();
    chooseParallelBaseObject(selectableLineHit.record);
    return;
  }
  const endpointHit = intersections.find((intersection) => intersection.object.userData.endpointRef);
  if (constructionMode) {
    if (endpointHit) {
      chooseConstructionEndpoint(endpointHit.object.userData.endpointRef);
      return;
    }
  }
  if (endpointHit?.object.userData.endpointRef?.kind === "anchor") {
    selectCharacteristicPoint(endpointHit.object.userData.endpointRef);
    return;
  }
  if (intersections.length > 0) {
    handleObjectSelection(intersections[0].object.userData.objectId);
    return;
  }
  if (constructionMode === "segment") {
    setStatus("Отрезок: нажмите на точку, вершину или центр фигуры");
    return;
  }
  if (constructionMode === "line") {
    setStatus("Прямая: нажмите на точку, вершину или центр фигуры");
    return;
  }
  if (constructionMode === "ray") {
    setStatus("Луч: нажмите на точку, вершину или центр фигуры");
    return;
  }
  if (constructionMode === "bisector") {
    setStatus("Биссектриса: нажмите на точку, вершину или центр фигуры");
    return;
  }
  if (constructionMode === "median") {
    setStatus("Медиана: выберите точку или линию с двумя определяющими точками");
    return;
  }
  if (constructionMode === "altitude") {
    setStatus("Высота: выберите точку или линию с двумя определяющими точками");
    return;
  }
  if (constructionMode === "perpendicular") {
    setStatus("Перпендикуляр: выберите точку, затем исходную прямую");
    return;
  }
  if (constructionMode === "parallel") {
    setStatus("Параллельная прямая: выберите точку, затем исходную прямую");
    return;
  }
  if (constructionMode === "midpoint") {
    setStatus("Середина: выберите отрезок или две соединённые точки");
    return;
  }
  if (constructionMode === "plane") {
    setStatus("Плоскость: нажмите на точку, вершину или центр фигуры");
    return;
  }
  if (constructionMode === "planimetry") {
    setStatus("Сечение: нажмите на точку, вершину или центр фигуры");
    return;
  }
  selectObject(null);
}

function findSelectableConstructionLineHit(intersections) {
  for (const intersection of intersections) {
    const objectId = intersection.object.userData.objectId;
    const record = appState.objects.find((item) => item.id === objectId);
    if (record && ["segment", "line", "ray"].includes(record.type)) {
      return { intersection, record };
    }
  }
  return null;
}

function handleConstructionHover(event) {
  const expectsParallelLine =
    constructionMode === "parallel" &&
    Boolean(parallelPointEndpoint);
  if (!expectsParallelLine || transformControls.dragging) {
    setConstructionLineHover(null);
    return;
  }

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = findSelectableConstructionLineHit(
    raycaster.intersectObjects(Array.from(pickables), true),
  );
  setConstructionLineHover(hit?.record.id || null);
}

function setConstructionLineHover(objectId) {
  if (hoveredConstructionLineId === objectId) return;

  const restore = (id) => {
    const group = id ? objectRegistry.get(id) : null;
    group?.traverse((child) => {
      const originalColor = child.material?.userData?.constructionHoverColor;
      if (originalColor === undefined || !child.material?.color) return;
      child.material.color.setHex(originalColor);
      delete child.material.userData.constructionHoverColor;
    });
  };
  restore(hoveredConstructionLineId);
  hoveredConstructionLineId = objectId;

  const group = objectId ? objectRegistry.get(objectId) : null;
  group?.traverse((child) => {
    if (!child.material?.color) return;
    child.material.userData.constructionHoverColor =
      child.material.color.getHex();
    child.material.color.offsetHSL(0, 0, -0.2);
  });
  canvas.classList.toggle("line-selection-hover", Boolean(objectId));
}

function handleCanvasPointerLeave() {
  hidePointPlacementPreview();
  setConstructionLineHover(null);
  if (!labelResizeState) {
    canvas.classList.remove("label-resize-hover");
  }
}

function handleCanvasDoubleClick(event) {
  if (transformControls.dragging) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const endpointHit = raycaster
    .intersectObjects(Array.from(pickables), true)
    .find((intersection) => intersection.object.userData.endpointRef);
  if (!endpointHit) return;

  event.preventDefault();
  event.stopPropagation();
  cancelConstructionMode({ silent: true });
  startPointLabelEditing(endpointHit.object.userData.endpointRef);
}

function startPointLabelEditing(rawEndpoint) {
  const endpoint = normalizeEndpoint(rawEndpoint);
  if (!endpoint || !endpointExists(endpoint)) return;

  if (endpoint.kind === "anchor") {
    selectCharacteristicPoint(endpoint);
  } else {
    selectObject(endpoint.objectId);
  }

  requestAnimationFrame(() => {
    const selector = endpoint.kind === "anchor"
      ? `[data-anchor-label="${CSS.escape(endpoint.anchorKey)}"]`
      : '[data-path="params.label"]';
    const input = propertyForm.querySelector(selector);
    input?.focus({ preventScroll: true });
    input?.select();
  });
}

function renderAllPanels() {
  sceneNameInput.value = appState.name;
  updateLengthToggle();
  renderInspector();
  renderObjectList();
  updateCounts();
  updateCameraStatus();
  updateSceneAccess();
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
      const unfilled = supportsColoredFill(item) && material.filled === false;
      const swatchClass = unfilled ? "swatch unfilled" : "swatch";
      const swatchStyle = unfilled
        ? ""
        : ` style="background:${escapeHtml(material.color || "#457b9d")}"`;
      return `
        <button class="object-row${active}" data-object-id="${escapeHtml(item.id)}" type="button">
          <span class="object-main">
            <strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(TYPE_LABELS[item.type] || item.type)}</span>
          </span>
          <span class="${swatchClass}"${swatchStyle}></span>
        </button>
      `;
    })
    .join("");
  updateCounts();
}

function renderInspector() {
  const record = selectedRecord();
  const deleteButton = document.querySelector("#delete-object");
  deleteButton.disabled =
    !record ||
    Boolean(selectedAnchorEndpoint) ||
    Boolean(record.params?.autoIntersection);

  if (!record) {
    inspectorHeading.textContent = "Свойства";
    propertyForm.innerHTML = `<p class="inspector-empty">Выберите объект</p>`;
    return;
  }

  if (selectedAnchorEndpoint) {
    const descriptor = characteristicPointDescriptors(record).find(
      (item) => item.key === selectedAnchorEndpoint.anchorKey,
    );
    if (descriptor) {
      const label = anchorDisplayLabel(record, descriptor.key);
      inspectorHeading.textContent = `Точка ${label}`;
      propertyForm.innerHTML = [
        anchorLabelField("Название точки", descriptor.key, label),
        readonlyField("Объект", record.name),
        readonlyField("Тип точки", descriptor.label),
      ].join("");
      return;
    }
    selectedAnchorEndpoint = null;
  }

  inspectorHeading.textContent = `Свойства: ${record.name}`;
  const linkedPlane = record.type === "plane" && Array.isArray(record.params.pointEndpoints);
  const transformFields =
    [
      "segment",
      "line",
      "ray",
      "bisector",
      "median",
      "altitude",
      "perpendicular",
      "parallel",
    ].includes(record.type) ||
    linkedPlane ||
    Boolean(record.params?.autoIntersection) ||
    Boolean(record.params?.midpoint)
      ? []
      : [
          vectorFields("Координаты", "transform.position", record.transform.position),
          vectorFields("Поворот", "transform.rotation", record.transform.rotation),
        ];
  propertyForm.innerHTML = [
    textField("Название", "name", record.name),
    checkField("Отображать", "material.visible", record.material.visible !== false),
    ...(supportsColoredFill(record)
      ? [checkField("Цветная заливка", "material.filled", record.material.filled !== false)]
      : []),
    colorField("Цвет", "material.color", record.material.color),
    numberField("Прозрачность", "material.opacity", record.material.opacity, 0.05, 1, 0.05),
    ...transformFields,
    ...paramFields(record),
  ].join("");
}

function supportsColoredFill(record) {
  return ![
    "point",
    "label",
    "segment",
    "line",
    "ray",
    "bisector",
    "median",
    "altitude",
    "perpendicular",
    "parallel",
  ].includes(record.type);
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
  if (record.type === "cube") {
    return [
      numberField("Длина ребра", "params.size", record.params.size, 0.1, 20, 0.05),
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
  if (record.type === "truncatedCone") {
    return [
      vectorFields("Размеры", "params", {
        bottomRadius: record.params.bottomRadius,
        topRadius: record.params.topRadius,
        height: record.params.height,
      }, ["bottomRadius", "topRadius", "height"], ["R1", "R2", "H"]),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "pyramid" || record.type === "prism") {
    return [
      vectorFields("Размеры", "params", {
        width: record.params.width,
        height: record.params.height,
        depth: record.params.depth,
      }, ["width", "height", "depth"], ["Ш", "В", "Г"]),
      numberField(
        "Количество сторон основания",
        "params.baseSides",
        record.params.baseSides,
        3,
        12,
        1,
      ),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "truncatedPyramid") {
    return [
      vectorFields("Нижнее основание", "params", {
        bottomWidth: record.params.bottomWidth,
        bottomDepth: record.params.bottomDepth,
      }, ["bottomWidth", "bottomDepth"], ["Ш", "Г"], "two"),
      vectorFields("Верхнее основание", "params", {
        topWidth: record.params.topWidth,
        topDepth: record.params.topDepth,
      }, ["topWidth", "topDepth"], ["Ш", "Г"], "two"),
      numberField("Высота", "params.height", record.params.height, 0.1, 20, 0.05),
      numberField(
        "Количество сторон основания",
        "params.baseSides",
        record.params.baseSides,
        3,
        12,
        1,
      ),
      textField("Подпись", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "point") {
    const midpoint = linkedMidpointData(record);
    const attachedOwner = record.params?.attachment?.objectId
      ? appState.objects.find(
          (item) => item.id === record.params.attachment.objectId,
        )
      : null;
    return [
      textField("Название точки", "params.label", record.params.label || ""),
      ...(midpoint
        ? [
            readonlyField("Первая точка отрезка", endpointName(midpoint.firstEndpoint)),
            readonlyField("Вторая точка отрезка", endpointName(midpoint.secondEndpoint)),
          ]
        : attachedOwner
          ? [readonlyField("Привязана к фигуре", attachedOwner.name)]
          : []),
    ];
  }
  if (record.type === "segment") {
    const linked = segmentEndpoints(record);
    return [
      readonlyField("Первая точка", endpointName(linked.start)),
      readonlyField("Вторая точка", endpointName(linked.end)),
    ];
  }
  if (record.type === "line") {
    const linked = lineEndpoints(record);
    return [
      readonlyField("Первая точка", endpointName(linked.start)),
      readonlyField("Вторая точка", endpointName(linked.end)),
      numberField(
        "Длина отображаемого участка",
        "params.displayLength",
        record.params.displayLength,
        5,
        200,
        1,
      ),
    ];
  }
  if (record.type === "ray") {
    const linked = rayEndpoints(record);
    return [
      readonlyField("Начало луча", endpointName(linked.start)),
      readonlyField("Точка направления", endpointName(linked.direction)),
      numberField(
        "Длина отображаемого участка",
        "params.displayLength",
        record.params.displayLength,
        5,
        200,
        1,
      ),
    ];
  }
  if (record.type === "bisector") {
    const linked = bisectorRecordEndpoints(record);
    return [
      readonlyField("Первая выбранная точка", endpointName(linked.firstRay)),
      readonlyField("Вершина угла", endpointName(linked.vertex)),
      readonlyField("Третья выбранная точка", endpointName(linked.secondRay)),
      numberField("Длина биссектрисы", "params.length", record.params.length, 0.1, 100, 0.1),
      colorField("Цвет отметок угла", "params.markColor", record.params.markColor),
    ];
  }
  if (record.type === "median") {
    const linked = medianRecordEndpoints(record);
    const baseObject = record.params.baseObjectId
      ? appState.objects.find((item) => item.id === record.params.baseObjectId)
      : null;
    return [
      readonlyField("Начало медианы", endpointName(linked.vertex)),
      readonlyField("Первая точка стороны", endpointName(linked.firstBase)),
      readonlyField("Вторая точка стороны", endpointName(linked.secondBase)),
      ...(baseObject ? [readonlyField("Выбранная линия", baseObject.name)] : []),
      colorField("Цвет отметок середины", "params.markColor", record.params.markColor),
    ];
  }
  if (record.type === "altitude") {
    const linked = altitudeRecordEndpoints(record);
    const baseObject = record.params.baseObjectId
      ? appState.objects.find((item) => item.id === record.params.baseObjectId)
      : null;
    return [
      readonlyField("Начало высоты", endpointName(linked.vertex)),
      readonlyField("Первая точка прямой", endpointName(linked.firstBase)),
      readonlyField("Вторая точка прямой", endpointName(linked.secondBase)),
      ...(baseObject ? [readonlyField("Выбранная прямая", baseObject.name)] : []),
      colorField("Цвет отметки прямого угла", "params.markColor", record.params.markColor),
    ];
  }
  if (["perpendicular", "parallel"].includes(record.type)) {
    const linked = derivedLineRecordEndpoints(record);
    const baseObject = record.params.baseObjectId
      ? appState.objects.find((item) => item.id === record.params.baseObjectId)
      : null;
    return [
      readonlyField("Точка прохождения", endpointName(linked.point)),
      readonlyField("Первая точка исходной прямой", endpointName(linked.firstBase)),
      readonlyField("Вторая точка исходной прямой", endpointName(linked.secondBase)),
      ...(baseObject ? [readonlyField("Исходная прямая", baseObject.name)] : []),
      numberField(
        "Длина отображаемого участка",
        "params.displayLength",
        record.params.displayLength,
        5,
        200,
        1,
      ),
      ...(record.type === "perpendicular"
        ? [
            colorField(
              "Цвет отметки прямого угла",
              "params.markColor",
              record.params.markColor,
            ),
          ]
        : []),
    ];
  }
  if (record.type === "plane") {
    if (Array.isArray(record.params.pointEndpoints)) {
      return [
        ...record.params.pointEndpoints.map((endpoint, index) =>
          readonlyField(`Точка ${index + 1}`, endpointName(endpoint))),
        vectorFields("Видимая область", "params", {
          width: record.params.width,
          height: record.params.height,
        }, ["width", "height"], ["Длина", "Ширина"], "two"),
        textField("Обозначение плоскости", "params.label", record.params.label || ""),
      ];
    }
    return [
      vectorFields("Размеры", "params", {
        width: record.params.width,
        height: record.params.height,
      }, ["width", "height"], ["Длина", "Ширина"], "two"),
      textField("Обозначение плоскости", "params.label", record.params.label || ""),
    ];
  }
  if (record.type === "label") {
    return [
      multilineTextField("Текст", "params.text", record.params.text || ""),
      numberField("Размер", "params.size", record.params.size, 0.12, 4, 0.02),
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

function multilineTextField(label, path, value) {
  const symbolButtons = GEOMETRY_TEXT_SYMBOLS.map(
    ({ symbol, label: symbolLabel }) => `
      <button
        class="geometry-symbol-button"
        data-geometry-symbol="${escapeAttr(symbol)}"
        type="button"
        title="${escapeAttr(symbolLabel)}"
        aria-label="${escapeAttr(`Вставить символ: ${symbolLabel}`)}"
      >${escapeHtml(symbol)}</button>
    `,
  ).join("");
  return `
    <div class="field label-text-field">
      <label for="label-text-input">${escapeHtml(label)}</label>
      <textarea id="label-text-input" data-path="${escapeHtml(path)}" maxlength="1000" rows="5">${escapeHtml(value ?? "")}</textarea>
      <div class="geometry-symbol-palette" aria-label="Геометрические символы">
        ${symbolButtons}
      </div>
    </div>
  `;
}

function handleGeometrySymbolPointerDown(event) {
  if (event.target.closest("[data-geometry-symbol]")) {
    event.preventDefault();
  }
}

function insertGeometryTextSymbol(event) {
  const button = event.target.closest("[data-geometry-symbol]");
  if (!button) return;
  const input = propertyForm.querySelector(
    'textarea[data-path="params.text"]',
  );
  if (!input) return;

  const symbol = button.dataset.geometrySymbol || "";
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  input.value =
    input.value.slice(0, start) +
    symbol +
    input.value.slice(end);
  const caretPosition = start + symbol.length;
  input.focus();
  input.setSelectionRange(caretPosition, caretPosition);
  input.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: symbol,
    }),
  );
}

function anchorLabelField(label, anchorKey, value) {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <input
        data-path="${escapeHtml(`params.anchorLabels.${anchorKey}`)}"
        data-anchor-label="${escapeHtml(anchorKey)}"
        type="text"
        value="${escapeAttr(value)}"
        maxlength="12"
        autocomplete="off"
      />
    </label>
  `;
}

function readonlyField(label, value) {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <input type="text" value="${escapeAttr(value)}" readonly />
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
  let value = readInputValue(input);
  const changesBaseSides = path === "params.baseSides";
  if (changesBaseSides) {
    value = polygonSideCount(value, record.params.baseSides);
    input.value = value;
  }
  if (input.dataset.anchorLabel) {
    const fallback = anchorDisplayLabel(record, input.dataset.anchorLabel);
    const normalized = String(value).trim().slice(0, 12);
    value = normalized || fallback;
    inspectorHeading.textContent = `Точка ${value}`;
    if (event.type === "change") {
      input.value = value;
    }
  }
  if (record.type === "plane" && path === "params.label") {
    value = normalizedPlaneLabel(value);
    if (event.type === "change") {
      value = nextUniquePlaneLabel(appState.objects, value, record.id);
      input.value = value;
    }
  }
  setByPath(record, path, value);
  if (
    record.type === "point" &&
    record.params?.attachment &&
    path.startsWith("transform.position.")
  ) {
    updateAttachedPointLocalPosition(record);
  }
  if (changesBaseSides) {
    const existingLabels = normalizedAnchorLabels(record, record.params.anchorLabels);
    record.params.anchorLabels = createUniqueAnchorLabels(
      record,
      appState.objects.filter((item) => item.id !== record.id),
      existingLabels,
    );
    removeInvalidLinkedConstructions();
  }

  if (path === "name" && !record.name.trim()) {
    record.name = TYPE_LABELS[record.type] || "Объект";
  }

  buildObject(record);
  rebuildConnectedSegments(record.id);
  synchronizeAutomaticIntersectionPoints();
  renderObjectList();
  markChanged(input.dataset.anchorLabel ? `Точка переименована в ${value}` : "Свойства обновлены");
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
  if (selectedAnchorEndpoint) {
    setStatus("Точка является частью фигуры и не может быть удалена");
    return;
  }
  const selected = selectedRecord();
  if (!selected) return;
  if (selected.params?.autoIntersection) {
    setStatus("Точка пересечения управляется пересекающимися отрезками");
    return;
  }

  const removedIds = new Set([selected.id]);
  let foundDependentObject = true;
  while (foundDependentObject) {
    foundDependentObject = false;
    for (const item of appState.objects) {
      if (removedIds.has(item.id)) continue;
      let dependsOnRemovedObject = false;
      if (item.type === "point" && item.params?.attachment) {
        dependsOnRemovedObject = removedIds.has(item.params.attachment.objectId);
      }
      if (item.type === "point" && item.params?.midpoint) {
        const definition = item.params.midpoint;
        dependsOnRemovedObject ||= (
          removedIds.has(definition.sourceObjectId) ||
          removedIds.has(endpointOwnerId(definition.firstEndpoint)) ||
          removedIds.has(endpointOwnerId(definition.secondEndpoint))
        );
      }
      if (["segment", "line", "ray"].includes(item.type)) {
        const linked =
          item.type === "line"
            ? lineEndpoints(item)
            : item.type === "ray"
              ? rayEndpoints(item)
              : segmentEndpoints(item);
        dependsOnRemovedObject ||= (
          removedIds.has(endpointOwnerId(linked.start)) ||
          removedIds.has(endpointOwnerId(linked.end || linked.direction))
        );
      }
      if (item.type === "bisector") {
        dependsOnRemovedObject ||= Object.values(bisectorRecordEndpoints(item)).some(
          (endpoint) => removedIds.has(endpointOwnerId(endpoint)),
        );
      }
      if (item.type === "median") {
        dependsOnRemovedObject ||= (
          removedIds.has(item.params.baseObjectId) ||
          Object.values(medianRecordEndpoints(item)).some(
            (endpoint) => removedIds.has(endpointOwnerId(endpoint)),
          )
        );
      }
      if (item.type === "altitude") {
        dependsOnRemovedObject ||= (
          removedIds.has(item.params.baseObjectId) ||
          Object.values(altitudeRecordEndpoints(item)).some(
            (endpoint) => removedIds.has(endpointOwnerId(endpoint)),
          )
        );
      }
      if (["perpendicular", "parallel"].includes(item.type)) {
        dependsOnRemovedObject ||= (
          removedIds.has(item.params.baseObjectId) ||
          Object.values(derivedLineRecordEndpoints(item)).some(
            (endpoint) => removedIds.has(endpointOwnerId(endpoint)),
          )
        );
      }
      if (item.type === "plane" && Array.isArray(item.params.pointEndpoints)) {
        dependsOnRemovedObject ||= item.params.pointEndpoints.some(
          (endpoint) => removedIds.has(endpointOwnerId(endpoint)),
        );
      }
      if (dependsOnRemovedObject) {
        removedIds.add(item.id);
        foundDependentObject = true;
      }
    }
  }

  appState.objects = appState.objects.filter((item) => !removedIds.has(item.id));
  for (const id of removedIds) {
    const group = objectRegistry.get(id);
    if (!group) continue;
    scene.remove(group);
    disposeObject(group);
    objectRegistry.delete(id);
  }
  updateLengthLabelCount();

  if (removedIds.has(endpointOwnerId(segmentStartEndpoint))) {
    segmentStartEndpoint = null;
  }
  if (removedIds.has(endpointOwnerId(lineStartEndpoint))) {
    lineStartEndpoint = null;
  }
  if (removedIds.has(endpointOwnerId(rayStartEndpoint))) {
    rayStartEndpoint = null;
  }
  bisectorEndpoints = bisectorEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  medianEndpoints = medianEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  altitudeEndpoints = altitudeEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  if (removedIds.has(endpointOwnerId(perpendicularPointEndpoint))) {
    perpendicularPointEndpoint = null;
  }
  if (removedIds.has(endpointOwnerId(parallelPointEndpoint))) {
    parallelPointEndpoint = null;
  }
  parallelBaseEndpoints = parallelBaseEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  midpointEndpoints = midpointEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  planeEndpoints = planeEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  planimetryEndpoints = planimetryEndpoints.filter(
    (endpoint) => !removedIds.has(endpointOwnerId(endpoint)),
  );
  if (
    planimetryView?.endpoints.some((endpoint) =>
      removedIds.has(endpointOwnerId(endpoint)))
  ) {
    closePlanimetryWindow();
  }
  selectedId = null;
  selectedAnchorEndpoint = null;
  transformControls.detach();
  synchronizeAutomaticIntersectionPoints();
  schedulePlaneIntersectionRebuild();
  renderAllPanels();
  markChanged(removedIds.size > 1 ? "Объект и связанные построения удалены" : "Объект удален");
}

function handleKeyDown(event) {
  const active = document.activeElement;
  const key = event.key.toLowerCase();
  const code = event.code;
  const shortcut = event.ctrlKey || event.metaKey;
  const authEditing = active && authForm.contains(active);
  const undoShortcut = key === "z" || code === "KeyZ";
  const redoShortcut = key === "y" || code === "KeyY";
  const saveShortcut = key === "s" || code === "KeyS";

  if (event.key === "Escape" && !fileManagerOverlay.hidden) {
    event.preventDefault();
    closeFileManager();
    return;
  }
  if (event.key === "Escape" && !newSceneConfirmation.hidden) {
    event.preventDefault();
    resolveNewSceneConfirmation("cancel");
    return;
  }
  if (event.key === "Escape" && !planimetryLayer.hidden) {
    event.preventDefault();
    closePlanimetryWindow();
    return;
  }
  if (shortcut && !authEditing && undoShortcut && !event.shiftKey) {
    event.preventDefault();
    undoAction();
    return;
  }
  if (shortcut && !authEditing && (redoShortcut || (undoShortcut && event.shiftKey))) {
    event.preventDefault();
    redoAction();
    return;
  }
  if (shortcut && saveShortcut) {
    event.preventDefault();
    saveScene();
    return;
  }
  if (event.key === "Escape" && constructionMode) {
    event.preventDefault();
    cancelConstructionMode();
    return;
  }

  const editing = active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName);
  if (editing) return;
  if (shortcut) return;

  if (event.key === "Delete" || event.key === "Backspace") {
    deleteSelectedObject();
  }
  if (key === "v") setControlMode("select");
  if (key === "g") setControlMode("translate");
  if (key === "r") setControlMode("rotate");
}

async function requestNewScene() {
  if (hasUnsavedChanges) {
    const choice = await askNewSceneConfirmation();
    if (choice === "cancel") return;
    if (choice === "save" && !(await saveScene())) return;
  }
  newScene();
}

function askNewSceneConfirmation() {
  if (newSceneConfirmationResolver) {
    return Promise.resolve("cancel");
  }
  newSceneConfirmation.hidden = false;
  document.querySelector("#new-scene-save").focus();
  return new Promise((resolve) => {
    newSceneConfirmationResolver = resolve;
  });
}

function resolveNewSceneConfirmation(choice) {
  if (!newSceneConfirmationResolver) return;
  const resolve = newSceneConfirmationResolver;
  newSceneConfirmationResolver = null;
  newSceneConfirmation.hidden = true;
  resolve(choice);
}

function newScene() {
  cancelConstructionMode({ silent: true });
  closePlanimetryWindow();
  appState = {
    id: null,
    folder_id: null,
    preview_data_url: null,
    name: "Новая сцена",
    objects: [],
    camera: clone(defaultCamera),
    meta: { version: 1, showLengths: true },
  };
  selectedId = null;
  selectedAnchorEndpoint = null;
  applyCamera(appState.camera);
  rebuildObjects();
  renderAllPanels();
  resetHistory();
  markSceneClean();
  persistDraftSoon();
  setStatus("Создана новая сцена");
}

function resetToEmptyScene() {
  cancelConstructionMode({ silent: true });
  closePlanimetryWindow();
  appState = normalizeScene({});
  selectedId = null;
  selectedAnchorEndpoint = null;
  applyCamera(appState.camera);
  rebuildObjects();
  renderAllPanels();
  resetHistory();
  markSceneClean();
  clearPersistedDraft();
}

async function saveScene(options = {}) {
  if (!currentUser) {
    showAuthPrompt();
    setStatus("Войдите в аккаунт, чтобы сохранить сцену");
    return false;
  }

  const settings = options instanceof Event ? {} : options;
  const folderId = Object.hasOwn(settings, "folderId")
    ? settings.folderId
    : appState.folder_id || null;
  captureCamera();
  const previewDataUrl = captureScenePreview();
  const payload = scenePayload({ folderId, previewDataUrl, includePreview: true });
  const url = appState.id ? `/api/scenes/${appState.id}` : "/api/scenes";
  const method = appState.id ? "PUT" : "POST";

  try {
    const response = await authFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.status === 401) {
      handleUnauthorized();
      return false;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const saved = await response.json();
    appState = normalizeScene(saved);
    if (!endpointExists(selectedAnchorEndpoint)) {
      selectedAnchorEndpoint = null;
    }
    sceneNameInput.value = appState.name;
    replaceHistoryState();
    markSceneClean();
    persistDraftSoon();
    await refreshSceneList();
    if (settings.keepFileManagerOpen) {
      activeFolderId = folderId;
      renderFileManager();
    }
    setStatus("Сцена сохранена");
    return true;
  } catch (error) {
    console.error(error);
    setStatus("Не удалось сохранить сцену");
    return false;
  }
}

function captureScenePreview() {
  const wasControlsVisible = transformControls.visible;
  const wasPointPreviewVisible = pointPlacementPreview.visible;
  try {
    transformControls.visible = false;
    pointPlacementPreview.visible = false;
    hideLabelResizeHandles();
    renderer.render(scene, camera);

    const previewCanvas = document.createElement("canvas");
    previewCanvas.width = 480;
    previewCanvas.height = 300;
    const context = previewCanvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = SCENE_THEMES[currentTheme].background;
    context.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
    context.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
    const preview = previewCanvas.toDataURL("image/png");
    return preview.startsWith("data:image/png;base64,") ? preview : null;
  } catch (error) {
    console.error("Не удалось создать превью сцены", error);
    return null;
  } finally {
    transformControls.visible = wasControlsVisible;
    pointPlacementPreview.visible = wasPointPreviewVisible;
    syncLabelResizeHandleVisibility();
    renderer.render(scene, camera);
  }
}

async function refreshSceneList() {
  if (!currentUser) {
    updateSceneAccess();
    return;
  }

  try {
    const [sceneResponse, folderResponse] = await Promise.all([
      authFetch("/api/scenes"),
      authFetch("/api/folders"),
    ]);
    if (sceneResponse.status === 401 || folderResponse.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!sceneResponse.ok || !folderResponse.ok) {
      throw new Error(`HTTP ${sceneResponse.status}/${folderResponse.status}`);
    }
    sceneSummaries = await sceneResponse.json();
    userFolders = await folderResponse.json();
    if (!sceneSummaries.length) {
      sceneList.innerHTML = `<option value="">Нет сохраненных сцен</option>`;
    } else {
      sceneList.innerHTML = sceneSummaries
        .map((item) => {
          const selected = item.id === appState.id ? "selected" : "";
          const count = `${item.object_count ?? 0}`;
          return `<option value="${escapeAttr(item.id)}" ${selected}>${escapeHtml(item.name)} · ${count}</option>`;
        })
        .join("");
    }
    if (activeFolderId && !userFolders.some((folder) => folder.id === activeFolderId)) {
      activeFolderId = null;
    }
    if (!fileManagerOverlay.hidden) renderFileManager();
    updateSceneAccess();
  } catch (error) {
    console.error(error);
    sceneList.innerHTML = `<option value="">Список недоступен</option>`;
  }
}

async function loadSelectedScene() {
  return loadSceneById(sceneList.value);
}

async function loadSceneById(id) {
  if (!currentUser) {
    setStatus("Войдите в аккаунт, чтобы открыть сцену");
    return;
  }

  if (!id) return;
  try {
    const response = await authFetch(`/api/scenes/${id}`);
    if (response.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const sceneData = await response.json();
    cancelConstructionMode({ silent: true });
    closePlanimetryWindow();
    appState = normalizeScene(sceneData);
    selectedId = null;
    selectedAnchorEndpoint = null;
    applyCamera(appState.camera);
    rebuildObjects();
    renderAllPanels();
    resetHistory();
    markSceneClean();
    persistDraftSoon();
    closeFileManager();
    setStatus("Сцена открыта");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось открыть сцену");
  }
}

async function deleteSelectedScene() {
  if (!currentUser) {
    setStatus("Войдите в аккаунт, чтобы удалить сцену");
    return;
  }

  const id = appState.id;
  if (!id) return;
  return deleteSceneById(id);
}

async function deleteSceneById(id) {
  try {
    const response = await authFetch(`/api/scenes/${id}`, { method: "DELETE" });
    if (response.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (appState.id === id) {
      appState.id = null;
      replaceHistoryState();
      updateUnsavedChanges();
    }
    await refreshSceneList();
    updateSceneAccess();
    renderFileManager();
    setStatus("Сцена удалена");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось удалить сцену");
  }
}

async function openFileManager() {
  if (!currentUser) {
    showAuthPrompt("Войдите или зарегистрируйтесь, чтобы открыть свои файлы");
    setStatus("Войдите в аккаунт, чтобы открыть файлы");
    return;
  }

  activeFolderId =
    appState.folder_id && userFolders.some((folder) => folder.id === appState.folder_id)
      ? appState.folder_id
      : null;
  fileManagerOverlay.hidden = false;
  hideNewFolderForm();
  fileManagerContent.innerHTML = `<div class="file-manager-loading">Загрузка...</div>`;
  await refreshSceneList();
  renderFileManager();
}

function closeFileManager() {
  if (!fileManagerOverlay) return;
  fileManagerOverlay.hidden = true;
  editingFileItem = null;
  clearFileManagerDragState();
  hideNewFolderForm();
}

function showNewFolderForm() {
  newFolderForm.hidden = false;
  newFolderNameInput.value = "";
  newFolderNameInput.focus();
}

function hideNewFolderForm() {
  if (!newFolderForm) return;
  newFolderForm.hidden = true;
  newFolderNameInput.value = "";
}

async function createFolderFromForm(event) {
  event.preventDefault();
  const name = newFolderNameInput.value.trim();
  if (!name) return;
  try {
    const response = await authFetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parent_id: activeFolderId }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    hideNewFolderForm();
    await refreshSceneList();
    setStatus("Папка создана");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось создать папку");
  }
}

function handleFileManagerClick(event) {
  if (event.target === fileManagerOverlay) {
    closeFileManager();
    return;
  }

  const breadcrumb = event.target.closest("[data-breadcrumb-folder]");
  if (breadcrumb) {
    editingFileItem = null;
    activeFolderId = breadcrumb.dataset.breadcrumbFolder || null;
    renderFileManager();
    return;
  }

  const confirmRenameButton = event.target.closest("[data-confirm-file-rename]");
  if (confirmRenameButton) {
    commitInlineRename();
    return;
  }

  const cancelRenameButton = event.target.closest("[data-cancel-file-rename]");
  if (cancelRenameButton) {
    cancelInlineRename();
    return;
  }

  const editButton = event.target.closest("[data-edit-file]");
  if (editButton) {
    startInlineRename(editButton.dataset.editFile, editButton.dataset.fileId);
    return;
  }

  const folderButton = event.target.closest("[data-open-folder]");
  if (folderButton) {
    editingFileItem = null;
    activeFolderId = folderButton.dataset.openFolder;
    renderFileManager();
    return;
  }

  const sceneButton = event.target.closest("[data-open-scene]");
  if (sceneButton) {
    loadSceneById(sceneButton.dataset.openScene);
    return;
  }

  const deleteFolderButton = event.target.closest("[data-delete-folder]");
  if (deleteFolderButton) {
    deleteFolderById(deleteFolderButton.dataset.deleteFolder);
    return;
  }

  const deleteSceneButton = event.target.closest("[data-delete-scene]");
  if (deleteSceneButton) {
    const scene = sceneSummaries.find((item) => item.id === deleteSceneButton.dataset.deleteScene);
    if (scene && window.confirm(`Удалить сцену «${scene.name}»?`)) {
      deleteSceneById(scene.id);
    }
  }
}

function startInlineRename(kind, id) {
  editingFileItem = { kind, id };
  renderFileManager();
  requestAnimationFrame(() => {
    const input = fileManagerContent.querySelector(
      `[data-inline-name="${kind}"][data-file-id="${CSS.escape(id)}"]`,
    );
    input?.focus();
    input?.select();
  });
}

function cancelInlineRename() {
  editingFileItem = null;
  renderFileManager();
}

function handleFileManagerKeyDown(event) {
  const input = event.target.closest("[data-inline-name]");
  if (!input) return;
  if (event.key === "Enter") {
    event.preventDefault();
    commitInlineRename();
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelInlineRename();
  }
}

function handleFileManagerFocusOut(event) {
  if (!event.target.matches("[data-inline-name]")) return;
  setTimeout(() => {
    if (!editingFileItem) return;
    const activeEditor = document.activeElement?.closest("[data-file-editing]");
    if (!activeEditor) commitInlineRename();
  }, 0);
}

async function commitInlineRename() {
  if (!editingFileItem) return;
  const { kind, id } = editingFileItem;
  const input = fileManagerContent.querySelector(
    `[data-inline-name="${kind}"][data-file-id="${CSS.escape(id)}"]`,
  );
  const name = input?.value.trim();
  const current =
    kind === "folder"
      ? userFolders.find((item) => item.id === id)
      : sceneSummaries.find((item) => item.id === id);
  if (!current || !name || name === current.name) {
    cancelInlineRename();
    return;
  }

  editingFileItem = null;
  try {
    const url = kind === "folder" ? `/api/folders/${id}` : `/api/scenes/${id}/name`;
    const response = await authFetch(url, {
      method: kind === "folder" ? "PUT" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (kind === "scene" && appState.id === id) {
      appState.name = name;
      sceneNameInput.value = name;
    }
    await refreshSceneList();
    setStatus(kind === "folder" ? "Папка переименована" : "Сцена переименована");
  } catch (error) {
    console.error(error);
    renderFileManager();
    setStatus(kind === "folder" ? "Не удалось переименовать папку" : "Не удалось переименовать сцену");
  }
}

async function deleteFolderById(folderId) {
  const folder = userFolders.find((item) => item.id === folderId);
  if (!folder || !window.confirm(`Удалить папку «${folder.name}»? Её содержимое будет перемещено выше.`)) {
    return;
  }
  try {
    const response = await authFetch(`/api/folders/${folderId}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (activeFolderId === folderId) activeFolderId = folder.parent_id || null;
    if (appState.folder_id === folderId) appState.folder_id = folder.parent_id || null;
    await refreshSceneList();
    setStatus("Папка удалена");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось удалить папку");
  }
}

async function moveSceneToFolder(sceneId, folderId) {
  try {
    const response = await authFetch(`/api/scenes/${sceneId}/folder`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_id: folderId }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (appState.id === sceneId) appState.folder_id = folderId;
    await refreshSceneList();
    setStatus("Сцена перемещена");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось переместить сцену");
  }
}

async function moveFolderToFolder(folderId, parentId) {
  const folder = userFolders.find((item) => item.id === folderId);
  if (!folder || (folder.parent_id || null) === (parentId || null)) return;
  try {
    const response = await authFetch(`/api/folders/${folderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parent_id: parentId }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await refreshSceneList();
    setStatus("Папка перемещена");
  } catch (error) {
    console.error(error);
    setStatus("Не удалось переместить папку");
  }
}

function handleFileManagerDragStart(event) {
  const item = event.target.closest("[data-drag-kind]");
  if (!item || event.target.closest(".folder-actions, .scene-card-actions, input")) {
    event.preventDefault();
    return;
  }
  draggedFileItem = {
    kind: item.dataset.dragKind,
    id: item.dataset.dragId,
  };
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", JSON.stringify(draggedFileItem));
  requestAnimationFrame(() => item.classList.add("dragging"));
}

function handleFileManagerDragOver(event) {
  const target = event.target.closest("[data-drop-folder]");
  if (!target || !draggedFileItem) return;
  const folderId = target.dataset.dropFolder || null;
  if (!canDropFileItem(draggedFileItem, folderId)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  clearFileManagerDropTargets();
  target.classList.add("file-drop-target");
}

function handleFileManagerDragLeave(event) {
  const target = event.target.closest("[data-drop-folder]");
  if (target && !target.contains(event.relatedTarget)) {
    target.classList.remove("file-drop-target");
  }
}

function handleFileManagerDrop(event) {
  const target = event.target.closest("[data-drop-folder]");
  if (!target || !draggedFileItem) return;
  const folderId = target.dataset.dropFolder || null;
  if (!canDropFileItem(draggedFileItem, folderId)) return;
  event.preventDefault();
  event.stopPropagation();
  const item = draggedFileItem;
  clearFileManagerDragState();
  if (item.kind === "scene") {
    moveSceneToFolder(item.id, folderId);
  } else if (item.kind === "folder") {
    moveFolderToFolder(item.id, folderId);
  }
}

function canDropFileItem(item, folderId) {
  if (item.kind !== "folder") return true;
  if (item.id === folderId) return false;
  let cursor = folderId;
  const visited = new Set();
  while (cursor && !visited.has(cursor)) {
    if (cursor === item.id) return false;
    visited.add(cursor);
    cursor = userFolders.find((folder) => folder.id === cursor)?.parent_id || null;
  }
  return true;
}

function clearFileManagerDropTargets() {
  fileManagerOverlay
    .querySelectorAll(".file-drop-target")
    .forEach((element) => element.classList.remove("file-drop-target"));
}

function clearFileManagerDragState() {
  draggedFileItem = null;
  clearFileManagerDropTargets();
  fileManagerOverlay
    .querySelectorAll(".dragging")
    .forEach((element) => element.classList.remove("dragging"));
}

async function saveSceneToActiveFolder() {
  await saveScene({ folderId: activeFolderId, keepFileManagerOpen: true });
}

function renderFileManager() {
  renderFileBreadcrumbs();
  fileManagerContent.dataset.dropFolder = activeFolderId || "";
  const folders = userFolders.filter(
    (folder) => (folder.parent_id || null) === activeFolderId,
  );
  const scenes = sceneSummaries.filter(
    (item) => (item.folder_id || null) === activeFolderId,
  );

  const folderMarkup = folders.length
    ? `
      <section class="file-section">
        <h3 class="file-section-title">Папки</h3>
        <div class="folder-grid">
          ${folders.map(folderMarkupFor).join("")}
        </div>
      </section>
    `
    : "";
  const sceneMarkup = scenes.length
    ? `
      <section class="file-section">
        <h3 class="file-section-title">Сцены</h3>
        <div class="scene-file-grid">
          ${scenes.map(sceneMarkupFor).join("")}
        </div>
      </section>
    `
    : "";

  fileManagerContent.innerHTML = (folderMarkup || sceneMarkup)
    ? `${folderMarkup}${sceneMarkup}`
    : `<div class="file-manager-empty">В этой папке пока нет сцен и папок</div>`;
  window.lucide?.createIcons();
}

function renderFileBreadcrumbs() {
  const path = [];
  let current = activeFolderId
    ? userFolders.find((folder) => folder.id === activeFolderId)
    : null;
  const visited = new Set();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.unshift(current);
    current = current.parent_id
      ? userFolders.find((folder) => folder.id === current.parent_id)
      : null;
  }

  fileBreadcrumbs.innerHTML = [
    `<button class="breadcrumb-button${activeFolderId ? "" : " active"}" data-breadcrumb-folder="" data-drop-folder="" type="button">Мои сцены</button>`,
    ...path.flatMap((folder, index) => [
      `<span class="breadcrumb-separator">/</span>`,
      `<button class="breadcrumb-button${index === path.length - 1 ? " active" : ""}" data-breadcrumb-folder="${escapeAttr(folder.id)}" data-drop-folder="${escapeAttr(folder.id)}" type="button">${escapeHtml(folder.name)}</button>`,
    ]),
  ].join("");
}

function folderMarkupFor(folder) {
  const isEditing =
    editingFileItem?.kind === "folder" && editingFileItem.id === folder.id;
  const nameMarkup = isEditing
    ? `<input class="file-inline-name" data-inline-name="folder" data-file-id="${escapeAttr(folder.id)}" type="text" maxlength="80" value="${escapeAttr(folder.name)}" aria-label="Название папки" />`
    : `<span>${escapeHtml(folder.name)}</span>`;
  const actionsMarkup = isEditing
    ? inlineRenameActions()
    : `
        <button class="icon-button" data-edit-file="folder" data-file-id="${escapeAttr(folder.id)}" type="button" title="Переименовать" aria-label="Переименовать">
          <i data-lucide="pencil"></i>
        </button>
        <button class="icon-button danger-icon" data-delete-folder="${escapeAttr(folder.id)}" type="button" title="Удалить" aria-label="Удалить">
          <i data-lucide="trash-2"></i>
        </button>
      `;
  return `
    <article class="folder-item" draggable="${isEditing ? "false" : "true"}" data-drag-kind="folder" data-drag-id="${escapeAttr(folder.id)}" data-drop-folder="${escapeAttr(folder.id)}"${isEditing ? " data-file-editing" : ""}>
      <${isEditing ? "div" : "button"} class="folder-open-button"${isEditing ? "" : ` data-open-folder="${escapeAttr(folder.id)}" type="button"`}>
        <i data-lucide="folder"></i>
        ${nameMarkup}
      </${isEditing ? "div" : "button"}>
      <div class="folder-actions">
        ${actionsMarkup}
      </div>
    </article>
  `;
}

function sceneMarkupFor(item) {
  const isEditing =
    editingFileItem?.kind === "scene" && editingFileItem.id === item.id;
  const preview = safePreviewUrl(item.preview_data_url);
  const previewMarkup = preview
    ? `<img src="${escapeAttr(preview)}" alt="Превью сцены ${escapeAttr(item.name)}" draggable="false" />`
    : `<span class="scene-preview-placeholder"><i data-lucide="box"></i></span>`;
  const nameMarkup = isEditing
    ? `<input class="file-inline-name scene-inline-name" data-inline-name="scene" data-file-id="${escapeAttr(item.id)}" type="text" maxlength="120" value="${escapeAttr(item.name)}" aria-label="Название сцены" />`
    : `<strong>${escapeHtml(item.name)}</strong>`;
  const actionsMarkup = isEditing
    ? inlineRenameActions()
    : `
        <button class="icon-button" data-edit-file="scene" data-file-id="${escapeAttr(item.id)}" type="button" title="Переименовать сцену" aria-label="Переименовать сцену">
          <i data-lucide="pencil"></i>
        </button>
        <button class="icon-button danger-icon" data-delete-scene="${escapeAttr(item.id)}" type="button" title="Удалить сцену" aria-label="Удалить сцену">
          <i data-lucide="trash-2"></i>
        </button>
      `;
  return `
    <article class="scene-file-card${item.id === appState.id ? " current" : ""}" draggable="${isEditing ? "false" : "true"}" data-drag-kind="scene" data-drag-id="${escapeAttr(item.id)}"${isEditing ? " data-file-editing" : ""}>
      <button class="scene-preview-button" data-open-scene="${escapeAttr(item.id)}" type="button" title="Открыть ${escapeAttr(item.name)}">
        ${previewMarkup}
      </button>
      <div class="scene-file-info">
        ${nameMarkup}
        <div class="scene-file-meta">
          <time datetime="${escapeAttr(item.updated_at || "")}">${escapeHtml(formatSceneDate(item.updated_at))}</time>
          <div class="scene-card-actions">
            ${actionsMarkup}
          </div>
        </div>
      </div>
    </article>
  `;
}

function inlineRenameActions() {
  return `
    <button class="icon-button" data-confirm-file-rename type="button" title="Сохранить название" aria-label="Сохранить название">
      <i data-lucide="check"></i>
    </button>
    <button class="icon-button" data-cancel-file-rename type="button" title="Отменить" aria-label="Отменить">
      <i data-lucide="x"></i>
    </button>
  `;
}

function safePreviewUrl(value) {
  return typeof value === "string" && /^data:image\/(?:jpeg|png|webp);base64,/i.test(value)
    ? value
    : "";
}

function formatSceneDate(value) {
  if (!value) return "Дата не указана";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Дата не указана";
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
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
  const wasControlsVisible = transformControls.visible;
  const wasPointPreviewVisible = pointPlacementPreview.visible;
  transformControls.visible = false;
  pointPlacementPreview.visible = false;
  hideLabelResizeHandles();
  renderer.render(scene, camera);

  canvas.toBlob((blob) => {
    transformControls.visible = wasControlsVisible;
    pointPlacementPreview.visible = wasPointPreviewVisible;
    syncLabelResizeHandleVisibility();
    renderer.render(scene, camera);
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
      cancelConstructionMode({ silent: true });
      closePlanimetryWindow();
      appState = normalizeScene({ ...imported, id: null });
      selectedId = null;
      selectedAnchorEndpoint = null;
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

function scenePayload(options = {}) {
  ensurePlaneLabels(appState.objects);
  const payload = {
    name: appState.name || "Новая сцена",
    folder_id: Object.hasOwn(options, "folderId")
      ? options.folderId
      : appState.folder_id || null,
    objects: appState.objects,
    camera: appState.camera,
    meta: { ...appState.meta, version: 1 },
  };
  if (options.includePreview) {
    payload.preview_data_url = options.previewDataUrl || null;
  }
  return payload;
}

function normalizeScene(raw) {
  const normalizedObjects = Array.isArray(raw.objects)
    ? raw.objects.map(normalizeRecord).filter(Boolean)
    : [];
  ensureAnchorLabels(normalizedObjects);
  ensurePlaneLabels(normalizedObjects);
  const objects = normalizedObjects.filter(
    (item) => {
      if (item.type === "point" && item.params?.attachment) {
        return normalizedObjects.some(
          (candidate) =>
            candidate.id === item.params.attachment.objectId &&
            SOLID_TYPES.has(candidate.type),
        );
      }
      if (item.type === "point" && item.params?.midpoint) {
        const definition = item.params.midpoint;
        return (
          endpointExistsInObjects(definition.firstEndpoint, normalizedObjects) &&
          endpointExistsInObjects(definition.secondEndpoint, normalizedObjects) &&
          !endpointsEqual(definition.firstEndpoint, definition.secondEndpoint) &&
          normalizedObjects.some(
            (candidate) =>
              candidate.id === definition.sourceObjectId &&
              isMidpointSourceType(candidate.type),
          )
        );
      }
      if (["segment", "line", "ray"].includes(item.type)) {
        const linked =
          item.type === "line"
            ? lineEndpoints(item)
            : item.type === "ray"
              ? rayEndpoints(item)
              : segmentEndpoints(item);
        const end = linked.end || linked.direction;
        return (
          endpointExistsInObjects(linked.start, normalizedObjects) &&
          endpointExistsInObjects(end, normalizedObjects) &&
          !endpointsEqual(linked.start, end)
        );
      }
      if (item.type === "bisector") {
        const linked = Object.values(bisectorRecordEndpoints(item));
        const keys = linked.map(endpointKey);
        return (
          keys.every(Boolean) &&
          new Set(keys).size === 3 &&
          linked.every((endpoint) => endpointExistsInObjects(endpoint, normalizedObjects))
        );
      }
      if (item.type === "median") {
        const linked = Object.values(medianRecordEndpoints(item));
        const keys = linked.map(endpointKey);
        return (
          keys.every(Boolean) &&
          new Set(keys).size === 3 &&
          linked.every((endpoint) => endpointExistsInObjects(endpoint, normalizedObjects)) &&
          (
            !item.params.baseObjectId ||
            normalizedObjects.some(
              (candidate) => candidate.id === item.params.baseObjectId,
            )
          )
        );
      }
      if (item.type === "altitude") {
        const linked = Object.values(altitudeRecordEndpoints(item));
        const keys = linked.map(endpointKey);
        return (
          keys.every(Boolean) &&
          new Set(keys).size === 3 &&
          linked.every((endpoint) => endpointExistsInObjects(endpoint, normalizedObjects)) &&
          (
            !item.params.baseObjectId ||
            normalizedObjects.some(
              (candidate) => candidate.id === item.params.baseObjectId,
            )
          )
        );
      }
      if (["perpendicular", "parallel"].includes(item.type)) {
        const linked = derivedLineRecordEndpoints(item);
        return (
          Object.values(linked).every((endpoint) =>
            endpointExistsInObjects(endpoint, normalizedObjects)) &&
          !endpointsEqual(linked.firstBase, linked.secondBase) &&
          (
            (item.type === "parallel" && !item.params.baseObjectId) ||
            normalizedObjects.some(
              (candidate) =>
                candidate.id === item.params.baseObjectId &&
                ["segment", "line", "ray"].includes(candidate.type),
            )
          )
        );
      }
      if (item.type === "plane" && Array.isArray(item.params.pointEndpoints)) {
        const keys = item.params.pointEndpoints.map(endpointKey);
        return (
          item.params.pointEndpoints.length === 3 &&
          keys.every(Boolean) &&
          new Set(keys).size === 3 &&
          item.params.pointEndpoints.every((endpoint) =>
            endpointExistsInObjects(endpoint, normalizedObjects))
        );
      }
      return true;
    },
  );
  return {
    id: raw.id || null,
    folder_id: raw.folder_id || null,
    name: raw.name || "Новая сцена",
    objects,
    camera: normalizeCamera(raw.camera),
    meta: { version: 1, showLengths: true, ...(raw.meta || {}) },
  };
}

function ensureAnchorLabels(objects) {
  for (const object of objects) {
    const definitions = anchorDefinitions(object);
    if (!definitions.length) continue;
    const existing = normalizedAnchorLabels(object, object.params?.anchorLabels);
    object.params.anchorLabels = createUniqueAnchorLabels(
      object,
      objects.filter((candidate) => candidate.id !== object.id),
      existing,
    );
  }
}

function normalizeRecord(raw) {
  if (!raw || !DEFAULTS[raw.type]) return null;
  const defaults = DEFAULTS[raw.type];
  const id = raw.id || `${raw.type}-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`;
  const normalized = {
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
  if (["pyramid", "prism", "truncatedPyramid"].includes(normalized.type)) {
    normalized.params.baseSides = polygonSideCount(
      normalized.params.baseSides,
      defaults.params.baseSides,
    );
  }
  const anchorLabels = normalizedAnchorLabels(normalized, raw.params?.anchorLabels);
  if (Object.keys(anchorLabels).length) {
    normalized.params.anchorLabels = anchorLabels;
  }
  if (normalized.type === "point") {
    normalized.params.radius = POINT_MARKER_RADIUS;
    if (
      raw.params?.attachment?.objectId &&
      raw.params?.attachment?.localPosition
    ) {
      normalized.params.attachment = {
        objectId: String(raw.params.attachment.objectId),
        localPosition: {
          x: Number(raw.params.attachment.localPosition.x) || 0,
          y: Number(raw.params.attachment.localPosition.y) || 0,
          z: Number(raw.params.attachment.localPosition.z) || 0,
        },
      };
    }
    if (raw.params?.midpoint) {
      normalized.params.midpoint = {
        firstEndpoint: normalizeEndpoint(raw.params.midpoint.firstEndpoint),
        secondEndpoint: normalizeEndpoint(raw.params.midpoint.secondEndpoint),
        sourceObjectId: raw.params.midpoint.sourceObjectId || null,
      };
    }
  } else if (normalized.type === "segment") {
    normalized.params = {
      startEndpoint: normalizeEndpoint(raw.params?.startEndpoint, raw.params?.startPointId),
      endEndpoint: normalizeEndpoint(raw.params?.endEndpoint, raw.params?.endPointId),
    };
  } else if (normalized.type === "line") {
    normalized.params = {
      startEndpoint: normalizeEndpoint(raw.params?.startEndpoint, raw.params?.startPointId),
      endEndpoint: normalizeEndpoint(raw.params?.endEndpoint, raw.params?.endPointId),
      displayLength: positive(
        raw.params?.displayLength,
        defaults.params.displayLength,
      ),
    };
  } else if (normalized.type === "ray") {
    normalized.params = {
      startEndpoint: normalizeEndpoint(raw.params?.startEndpoint, raw.params?.startPointId),
      directionEndpoint: normalizeEndpoint(
        raw.params?.directionEndpoint,
        raw.params?.directionPointId,
      ),
      displayLength: positive(
        raw.params?.displayLength,
        defaults.params.displayLength,
      ),
    };
  } else if (normalized.type === "bisector") {
    normalized.params = {
      ...clone(defaults.params),
      markColor: raw.params?.markColor || defaults.params.markColor,
      length: positive(raw.params?.length, defaults.params.length),
      vertexEndpoint: normalizeEndpoint(raw.params?.vertexEndpoint),
      firstRayEndpoint: normalizeEndpoint(raw.params?.firstRayEndpoint),
      secondRayEndpoint: normalizeEndpoint(raw.params?.secondRayEndpoint),
    };
  } else if (normalized.type === "median") {
    normalized.params = {
      ...clone(defaults.params),
      markColor: raw.params?.markColor || defaults.params.markColor,
      vertexEndpoint: normalizeEndpoint(raw.params?.vertexEndpoint),
      firstBaseEndpoint: normalizeEndpoint(raw.params?.firstBaseEndpoint),
      secondBaseEndpoint: normalizeEndpoint(raw.params?.secondBaseEndpoint),
      baseObjectId: raw.params?.baseObjectId || null,
    };
  } else if (normalized.type === "altitude") {
    normalized.params = {
      ...clone(defaults.params),
      markColor: raw.params?.markColor || defaults.params.markColor,
      vertexEndpoint: normalizeEndpoint(raw.params?.vertexEndpoint),
      firstBaseEndpoint: normalizeEndpoint(raw.params?.firstBaseEndpoint),
      secondBaseEndpoint: normalizeEndpoint(raw.params?.secondBaseEndpoint),
      baseObjectId: raw.params?.baseObjectId || null,
    };
  } else if (["perpendicular", "parallel"].includes(normalized.type)) {
    normalized.params = {
      ...clone(defaults.params),
      pointEndpoint: normalizeEndpoint(raw.params?.pointEndpoint),
      firstBaseEndpoint: normalizeEndpoint(raw.params?.firstBaseEndpoint),
      secondBaseEndpoint: normalizeEndpoint(raw.params?.secondBaseEndpoint),
      baseObjectId: raw.params?.baseObjectId || null,
      displayLength: positive(
        raw.params?.displayLength,
        defaults.params.displayLength,
      ),
      ...(normalized.type === "perpendicular"
        ? { markColor: raw.params?.markColor || defaults.params.markColor }
        : {}),
    };
  } else if (normalized.type === "plane" && Array.isArray(raw.params?.pointEndpoints)) {
    normalized.params.pointEndpoints = raw.params.pointEndpoints.map((endpoint) =>
      normalizeEndpoint(endpoint));
  }
  return normalized;
}

function normalizeCamera(raw) {
  return {
    position: { ...defaultCamera.position, ...(raw?.position || {}) },
    target: { ...defaultCamera.target, ...(raw?.target || {}) },
  };
}

function loadDraft() {
  const draft = localStorage.getItem(DRAFT_STORAGE_KEY);
  setUnsavedChanges(localStorage.getItem(UNSAVED_CHANGES_KEY) === "1", { persist: false });
  if (!draft) return;
  try {
    appState = normalizeScene(JSON.parse(draft));
    applyCamera(appState.camera);
  } catch (error) {
    console.warn(error);
  }
}

function historySnapshot() {
  return JSON.stringify({
    appState: clone(appState),
    selectedId,
    selectedAnchorEndpoint: clone(selectedAnchorEndpoint),
  });
}

function resetHistory() {
  captureCamera();
  undoStack = [historySnapshot()];
  redoStack = [];
  updateHistoryControls();
}

function replaceHistoryState() {
  captureCamera();
  if (!undoStack.length) {
    resetHistory();
    return;
  }
  undoStack[undoStack.length - 1] = historySnapshot();
  updateHistoryControls();
}

function pushHistoryState() {
  if (isApplyingHistory) return;
  captureCamera();

  const snapshot = historySnapshot();
  if (snapshot === undoStack[undoStack.length - 1]) {
    updateHistoryControls();
    return;
  }

  undoStack.push(snapshot);
  if (undoStack.length > HISTORY_LIMIT) {
    undoStack.shift();
  }
  redoStack = [];
  updateHistoryControls();
}

function applyHistorySnapshot(snapshot, message) {
  try {
    const parsed = JSON.parse(snapshot);
    isApplyingHistory = true;
    cancelConstructionMode({ silent: true });
    appState = normalizeScene(parsed.appState || {});
    selectedId =
      parsed.selectedId && appState.objects.some((item) => item.id === parsed.selectedId)
        ? parsed.selectedId
        : null;
    selectedAnchorEndpoint =
      selectedId && endpointExists(parsed.selectedAnchorEndpoint)
        ? normalizeEndpoint(parsed.selectedAnchorEndpoint)
        : null;
    applyCamera(appState.camera);
    rebuildObjects();
    renderAllPanels();
    persistDraftSoon();
    updateUnsavedChanges();
    setStatus(message);
  } catch (error) {
    console.warn(error);
    setStatus("Не удалось восстановить состояние сцены");
  } finally {
    isApplyingHistory = false;
    updateHistoryControls();
  }
}

function undoAction() {
  if (undoStack.length <= 1) return;
  redoStack.push(undoStack.pop());
  applyHistorySnapshot(undoStack[undoStack.length - 1], "Действие отменено");
}

function redoAction() {
  if (!redoStack.length) return;
  const snapshot = redoStack.pop();
  undoStack.push(snapshot);
  applyHistorySnapshot(snapshot, "Действие возвращено");
}

function updateHistoryControls() {
  undoButton.disabled = undoStack.length <= 1;
  redoButton.disabled = redoStack.length === 0;
}

function setUnsavedChanges(isDirty, options = {}) {
  hasUnsavedChanges = Boolean(isDirty);
  if (options.persist === false) return;

  try {
    if (hasUnsavedChanges) {
      localStorage.setItem(UNSAVED_CHANGES_KEY, "1");
    } else {
      localStorage.removeItem(UNSAVED_CHANGES_KEY);
    }
  } catch (error) {
    console.warn(error);
  }
}

function markSceneClean() {
  captureCamera();
  cleanSnapshot = historySnapshot();
  setUnsavedChanges(false);
}

function updateUnsavedChanges() {
  setUnsavedChanges(cleanSnapshot === null || historySnapshot() !== cleanSnapshot);
}

function markChanged(message) {
  pushHistoryState();
  updateUnsavedChanges();
  updateCounts();
  persistDraftSoon();
  schedulePlanimetryDrawing();
  setStatus(message);
}

function persistDraftSoon() {
  clearTimeout(localSaveTimer);
  localSaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(scenePayload()));
    } catch (error) {
      console.warn(error);
    }
  }, 180);
}

function clearPersistedDraft() {
  clearTimeout(localSaveTimer);
  localSaveTimer = null;
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    localStorage.removeItem(UNSAVED_CHANGES_KEY);
  } catch (error) {
    console.warn(error);
  }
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
  markChanged("Камера сброшена");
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
  markChanged("Сцена вписана");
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
  syncLabelResizeHandleVisibility();
  updateLabelResizeHandleTelemetry();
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

function polygonSideCount(value, fallback = 4) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? clamp(number, 3, 12) : fallback;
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
    pointPlacementTargets.delete(child);
    pointPlacementBlockers.delete(child);
    pointPlacementForbiddenLines.delete(child);
  });
}

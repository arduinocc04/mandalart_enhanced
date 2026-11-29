import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const STORAGE_KEY = 'mandalart-cube-project';
const GROUND_Y = -0.002;
const FACE_SURFACE_OFFSET = 0.006;
const GRAVITY = 9.81;
const RESTITUTION = 0.12;
const GROUND_FRICTION = 0.82;
const GROUND_SLIDING_DRAG = 1.8;
const GROUND_ROLLING_DRAG = 2.4;
const CAMERA_FRAME_MARGIN = 0.82;
const figures = [
	{ id: 'tetrahedron', name: 'Tetrahedron', faces: 4, columns: 2, Geometry: THREE.TetrahedronGeometry },
	{ id: 'cube', name: 'Cube', faces: 6, columns: 3, Geometry: THREE.BoxGeometry },
	{ id: 'octahedron', name: 'Octahedron', faces: 8, columns: 2, Geometry: THREE.OctahedronGeometry },
	{ id: 'dodecahedron', name: 'Dodecahedron', faces: 12, columns: 3, Geometry: THREE.DodecahedronGeometry },
	{ id: 'icosahedron', name: 'Icosahedron', faces: 20, columns: 4, Geometry: THREE.IcosahedronGeometry }
];
const defaultProject = {
	main: 'Build a better life',
	figureId: 'cube',
	paletteId: 'earth',
	goals: [
		{ title: 'Health', actions: ['Exercise', 'Nutrition', 'Sleep', 'Checkups', 'Hydration', 'Posture', 'Recovery', 'Mindfulness'] },
		{ title: 'Learning', actions: ['Read', 'Take courses', 'Practice', 'Find mentors', 'Build projects', 'Review notes', 'Share ideas', 'Stay curious'] },
		{ title: 'Career', actions: ['Set goals', 'Improve skills', 'Network', 'Track progress', 'Find roles', 'Ask feedback', 'Document wins', 'Plan next'] },
		{ title: 'Finance', actions: ['Make budget', 'Save money', 'Cut expenses', 'Invest', 'Plan taxes', 'Track spending', 'Build reserve', 'Review monthly'] },
		{ title: 'Relationships', actions: ['Call family', 'Meet friends', 'Listen', 'Be present', 'Help others', 'Join groups', 'Resolve issues', 'Celebrate'] },
		{ title: 'Creativity', actions: ['Sketch', 'Write', 'Play', 'Collect ideas', 'Finish work', 'Share work', 'Learn tools', 'Try new styles'] }
	]
};

const palettes = [
	{ id: 'earth', name: 'Earth', goals: [0x78856a, 0xb46e4f, 0xc49b54, 0x64807c, 0x987889, 0x70849a], actions: 0xfaf7ef },
	{ id: 'garden', name: 'Garden', goals: [0x54745c, 0x8a9b68, 0xc1a264, 0xd17f5f, 0x6f9c99, 0x9a7898], actions: 0xf1f4e9 },
	{ id: 'coastal', name: 'Coastal', goals: [0x3f7180, 0x69a5a2, 0xd0ae73, 0xcc826b, 0x65789f, 0x8e7c9a], actions: 0xeaf3f2 },
	{ id: 'sunset', name: 'Sunset', goals: [0xa95745, 0xc87552, 0xe0a353, 0x718b78, 0x8b7187, 0x6d8294], actions: 0xf7eee5 }
];

let project = loadProject();
let camera, scene, renderer, controls, raycaster, pointer;
let figureRoot, figureShadow;
let editing = null;
let rollAnimation = null;
let cameraPanTarget = null;
let cameraBaseDistance = null;
let cameraZoomActive = false;
let previousAnimationTime = performance.now();
let supportPoints = [];
let figureFaceNormals = [];
let pointerDown = null;
const tileObjects = [];
let hoveredTile = null;
const stage = document.querySelector('#stage');
const breadcrumb = document.querySelector('#breadcrumb');
const hierarchy = document.querySelector('#hierarchy-content');
const editor = document.querySelector('#editor');
const editorInput = document.querySelector('#editor-input');
const palettePicker = document.querySelector('#palette-picker');
const paletteSwatches = document.querySelector('#palette-swatches');
const figurePicker = document.querySelector('#figure-picker');
const collapsedGoals = new Set(project.goals.map((_, index) => index));

init();
renderAll();
animate();

function init() {
	scene = new THREE.Scene();
	scene.background = new THREE.Color(0xf2ede3);
	const ground = new THREE.Mesh(
		new THREE.PlaneGeometry(200, 200),
		new THREE.MeshBasicMaterial({ color: 0xe9e2d5, side: THREE.DoubleSide })
	);
	ground.rotation.x = -Math.PI / 2;
	ground.position.y = GROUND_Y;
	scene.add(ground);
	figureShadow = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		new THREE.MeshBasicMaterial({
			map: createShadowTexture(),
			transparent: true,
			depthWrite: false,
			toneMapped: false
		})
	);
	figureShadow.rotation.x = -Math.PI / 2;
	figureShadow.position.y = GROUND_Y + 0.003;
	figureShadow.renderOrder = 1;
	scene.add(figureShadow);
	camera = new THREE.PerspectiveCamera(38, stage.clientWidth / stage.clientHeight, 0.1, 500);
	camera.position.set(17, 12, 19);

	renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.setSize(stage.clientWidth, stage.clientHeight);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	stage.appendChild(renderer.domElement);

	controls = new OrbitControls(camera, renderer.domElement);
	controls.enableDamping = true;
	controls.dampingFactor = 0.055;
	controls.minDistance = 10;
	controls.maxDistance = 200;
	controls.target.set(0, 0, 0);

	raycaster = new THREE.Raycaster();
	pointer = new THREE.Vector2();

	renderer.domElement.addEventListener('pointermove', onPointerMove);
	renderer.domElement.addEventListener('pointerdown', onFigurePointerDown);
	renderer.domElement.addEventListener('pointercancel', onFigurePointerCancel);
	renderer.domElement.addEventListener('click', onFigureClick);
	window.addEventListener('resize', onWindowResize);

	document.querySelector('#roll-figure').addEventListener('click', startRoll);
	document.querySelector('#share-plan').addEventListener('click', sharePlan);
	document.querySelector('#export-model').addEventListener('click', exportModel);
	document.querySelector('#export-image').addEventListener('click', exportImage);
	const controlsToggle = document.querySelector('#controls-toggle');
	const controlsPanel = document.querySelector('#controls-panel');
	controlsToggle.addEventListener('click', () => {
		const isExpanded = controlsToggle.getAttribute('aria-expanded') === 'true';
		controlsToggle.setAttribute('aria-expanded', String(!isExpanded));
		controlsToggle.textContent = isExpanded ? 'Show 3D tools' : 'Hide 3D tools';
		controlsPanel.hidden = isExpanded;
	});
	document.querySelector('#cancel-edit').addEventListener('click', closeEditor);
	document.querySelector('#save-edit').addEventListener('click', saveEditor);
	figurePicker.addEventListener('change', () => changeFigure(figurePicker.value));
	palettePicker.addEventListener('change', () => {
		project.paletteId = palettePicker.value;
		renderPaletteSwatches();
		renderFigure();
		saveProject();
	});
	paletteSwatches.addEventListener('input', (event) => {
		const input = event.target;
		if (!(input instanceof HTMLInputElement) || input.type !== 'color') return;

		const palette = getPalette();
		const colors = {
			goals: palette.goals.map(colorToHex),
			actions: colorToHex(palette.actions)
		};
		const colorIndex = Number(input.dataset.colorIndex);
		if (colorIndex === project.goals.length) colors.actions = input.value;
		else colors.goals[colorIndex] = input.value;

		project.paletteColors ??= {};
		project.paletteColors[project.paletteId] = colors;
		renderFigure();
		saveProject();
	});
	editorInput.addEventListener('keydown', (event) => {
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			saveEditor();
		}
		if (event.key === 'Escape') closeEditor();
	});
}

function loadProject() {
	const sharedProject = loadSharedProject();
	if (sharedProject) return sharedProject;

	try {
		const saved = localStorage.getItem(STORAGE_KEY);
		if (saved) {
			const value = JSON.parse(saved);
			if (value.main && Array.isArray(value.goals)) {
				const figureId = figures.some((figure) => figure.id === value.figureId) ? value.figureId : 'cube';
				value.figureId = figureId;
				value.figureGoals ??= {};
				value.figureGoals[figureId] ??= value.goals;
				value.goals = normalizeGoals(value.figureGoals[figureId], figureId);
				return value;
			}
		}
	} catch (error) {
		console.warn('Could not load the saved project.', error);
	}
	return structuredClone(defaultProject);
}

function loadSharedProject() {
	const token = new URLSearchParams(window.location.search).get('plan');
	if (!token) return null;

	try {
		const base64 = token.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(token.length / 4) * 4, '=');
		const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
		const value = JSON.parse(new TextDecoder().decode(bytes));
		if (!value || typeof value.main !== 'string' || !Array.isArray(value.goals)) {
			throw new Error('The shared plan has an invalid format.');
		}
		if (!figures.some((figure) => figure.id === value.figureId)) {
			throw new Error('The shared plan uses an unsupported figure.');
		}
		return {
			...structuredClone(defaultProject),
			main: value.main,
			figureId: value.figureId,
			goals: normalizeGoals(value.goals, value.figureId)
		};
	} catch (error) {
		console.warn('Could not load the shared plan from the URL.', error);
		return null;
	}
}

async function sharePlan() {
	const value = JSON.stringify({
		main: project.main,
		figureId: project.figureId,
		goals: project.goals
	});
	const bytes = new TextEncoder().encode(value);
	const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
	const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	const url = new URL(window.location.href);
	url.searchParams.set('plan', token);
	const shareStatus = document.querySelector('#share-status');

	try {
		if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
		await navigator.clipboard.writeText(url.toString());
		shareStatus.textContent = 'Share link copied to clipboard.';
	} catch (error) {
		console.warn('Could not copy the share link.', error);
		const copiedLink = window.prompt('Copy this share link:', url.toString());
		shareStatus.textContent = copiedLink === null
			? 'Copying the share link was cancelled.'
			: 'Use the prompt to copy the share link.';
	}
}

function saveProject() {
	project.figureGoals ??= {};
	project.figureGoals[project.figureId] = project.goals;
	localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
}

function normalizeGoals(goals, figureId) {
	const figure = figures.find((option) => option.id === figureId) ?? figures[1];
	return Array.from({ length: figure.faces }, (_, index) => {
		const existing = goals?.[index];
		const actions = Array.isArray(existing?.actions) ? existing.actions : [];
		return {
			title: typeof existing?.title === 'string' ? existing.title : `${figure.name} goal ${index + 1}`,
			actions: Array.from({ length: figure.columns ** 2 - 1 }, (_, actionIndex) =>
				typeof actions[actionIndex] === 'string'
					? actions[actionIndex]
					: `Action ${actionIndex + 1}`)
		};
	});
}

function changeFigure(figureId) {
	project.figureGoals ??= {};
	project.figureGoals[project.figureId] = project.goals;
	project.figureId = figureId;
	project.goals = normalizeGoals(project.figureGoals[figureId], figureId);
	project.figureGoals[figureId] = project.goals;
	collapsedGoals.clear();
	project.goals.forEach((_, index) => collapsedGoals.add(index));
	renderAll();
}

function renderAll() {
	renderFigurePicker();
	renderPalettePicker();
	renderHierarchy();
	renderFigure();
	breadcrumb.textContent = `Main goal: ${project.main}`;
	saveProject();
}

function renderFigurePicker() {
	figurePicker.replaceChildren(...figures.map((figure) => {
		const option = document.createElement('option');
		option.value = figure.id;
		option.textContent = figure.name;
		return option;
	}));
	figurePicker.value = project.figureId;
}

function getPalette() {
	const palette = palettes.find((option) => option.id === project.paletteId) ?? palettes[0];
	const customColors = project.paletteColors?.[palette.id];
	return {
		...palette,
		goals: Array.from({ length: Math.max(palette.goals.length, figureInfo().faces) }, (_, index) =>
			parseHexColor(customColors?.goals?.[index]) ?? palette.goals[index % palette.goals.length]),
		actions: parseHexColor(customColors?.actions) ?? palette.actions
	};
}

function figureInfo() {
	return figures.find((figure) => figure.id === project.figureId) ?? figures[1];
}

function parseHexColor(value) {
	return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
		? Number.parseInt(value.slice(1), 16)
		: null;
}

function colorToHex(color) {
	return `#${color.toString(16).padStart(6, '0')}`;
}

function renderPalettePicker() {
	const selectedPalette = getPalette();
	project.paletteId = selectedPalette.id;
	palettePicker.replaceChildren(...palettes.map((palette) => {
		const option = document.createElement('option');
		option.value = palette.id;
		option.textContent = palette.name;
		return option;
	}));
	palettePicker.value = selectedPalette.id;
	renderPaletteSwatches();
}

function renderPaletteSwatches() {
	const palette = getPalette();
	const goalColors = project.goals.map((_, index) => palette.goals[index] ?? palette.goals[index % palette.goals.length]);
	paletteSwatches.replaceChildren(...[...goalColors, palette.actions].map((color, index) => {
		const control = document.createElement('label');
		control.className = 'palette-color-control';
		const name = index < project.goals.length ? `Face ${index + 1}` : 'Actions';
		const input = document.createElement('input');
		input.type = 'color';
		input.value = colorToHex(color);
		input.dataset.colorIndex = String(index);
		input.setAttribute('aria-label', index < 6 ? `${name} color` : 'Shared action color');
		const label = document.createElement('span');
		label.textContent = name;
		control.append(input, label);
		return control;
	}));
	document.querySelector('#palette-caption').textContent =
		`${project.goals.length} face colors · 1 shared action color`;
}

function renderHierarchy() {
	hierarchy.innerHTML = '';
	const mainRow = document.createElement('div');
	mainRow.className = 'main-row';
	mainRow.innerHTML = '<label>Main goal</label>';
	mainRow.appendChild(makeInput(project.main, 'main', null, null));
	hierarchy.appendChild(mainRow);

	project.goals.forEach((goal, goalIndex) => {
		const section = document.createElement('div');
		section.className = 'subgoal';

		const goalRow = document.createElement('div');
		goalRow.className = 'goal-row subgoal-row';
		const isCollapsed = collapsedGoals.has(goalIndex);
		const toggle = document.createElement('button');
		toggle.type = 'button';
		toggle.className = 'branch-toggle';
		toggle.textContent = isCollapsed ? '›' : '⌄';
		toggle.setAttribute('aria-expanded', String(!isCollapsed));
		toggle.setAttribute('aria-label', `${isCollapsed ? 'Expand' : 'Collapse'} ${goal.title} actions`);
		toggle.addEventListener('click', () => {
			if (collapsedGoals.has(goalIndex)) collapsedGoals.delete(goalIndex);
			else collapsedGoals.add(goalIndex);
			renderHierarchy();
		});
		goalRow.appendChild(toggle);
		goalRow.appendChild(makeInput(goal.title, 'goal', goalIndex, null));
		section.appendChild(goalRow);

		const actionList = document.createElement('div');
		actionList.id = `goal-actions-${goalIndex}`;
		actionList.className = 'goal-actions';
		actionList.hidden = isCollapsed;
		toggle.setAttribute('aria-controls', actionList.id);
		goal.actions.forEach((action, actionIndex) => {
			const actionRow = document.createElement('div');
			actionRow.className = 'goal-row action-row';
			actionRow.innerHTML = '<span class="branch">└</span>';
			actionRow.appendChild(makeInput(action, 'action', goalIndex, actionIndex));
			actionList.appendChild(actionRow);
		});
		section.appendChild(actionList);
		hierarchy.appendChild(section);
	});
}

function makeInput(value, kind, goalIndex, actionIndex) {
	const input = document.createElement('input');
	input.type = 'text';
	input.value = value;
	input.maxLength = 80;
	input.setAttribute('aria-label', kind === 'main' ? 'Main goal' : kind === 'goal' ? 'Subgoal' : 'Action');
	input.id = kind === 'main' ? 'main-input' : '';
	input.addEventListener('input', () => {
		updateText(kind, goalIndex, actionIndex, input.value);
	});
	return input;
}

function updateText(kind, goalIndex, actionIndex, text) {
	if (kind === 'main') project.main = text;
	if (kind === 'goal') project.goals[goalIndex].title = text;
	if (kind === 'action') project.goals[goalIndex].actions[actionIndex] = text;
	renderFigure();
	breadcrumb.textContent = `Main goal: ${project.main}`;
	saveProject();
}

function renderFigure() {
	cameraPanTarget = null;
	if (figureRoot) {
		scene.remove(figureRoot);
		disposeObject(figureRoot);
	}
	rollAnimation = null;
	tileObjects.length = 0;
	hoveredTile = null;
	figureRoot = new THREE.Group();
	scene.add(figureRoot);
	const { Geometry, id } = figureInfo();
	const geometry = id === 'cube'
		? new Geometry(10.1, 10.1, 10.1)
		: new Geometry(7.5, 0);
	supportPoints = collectSupportPoints(geometry);
	const solid = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xddd4c4 }));
	figureRoot.add(solid);
	const faces = collectFaces(geometry);
	figureFaceNormals = faces.map((face) => face.normal.clone());
	faces.forEach((face, faceIndex) => createFace(face, faceIndex));
	figureRoot.position.y = getRestHeight(new THREE.Quaternion()) + FACE_SURFACE_OFFSET + GROUND_Y;
	updateFigureShadow();
	centerCameraOnFigure();
}

function createShadowTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = 128;
	canvas.height = 128;
	const context = canvas.getContext('2d');
	const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
	gradient.addColorStop(0, 'rgba(40, 35, 27, 0.38)');
	gradient.addColorStop(0.55, 'rgba(40, 35, 27, 0.2)');
	gradient.addColorStop(1, 'rgba(40, 35, 27, 0)');
	context.fillStyle = gradient;
	context.fillRect(0, 0, canvas.width, canvas.height);

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

function updateFigureShadow() {
	if (!figureRoot || !figureShadow) return;
	const lowestPoint = Math.min(...supportPoints.map((point) =>
		point.clone().applyQuaternion(figureRoot.quaternion).y));
	const height = Math.max(0,
		figureRoot.position.y + lowestPoint - FACE_SURFACE_OFFSET - GROUND_Y);
	const diameter = 10 + Math.min(height, 30) * 0.45;

	figureShadow.position.x = figureRoot.position.x;
	figureShadow.position.z = figureRoot.position.z;
	figureShadow.scale.set(diameter, diameter, 1);
	figureShadow.material.opacity = 0.9 * Math.exp(-height / 22);
}

function collectSupportPoints(geometry) {
	const positions = geometry.attributes.position;
	const points = [];
	for (let index = 0; index < positions.count; index++) {
		const point = new THREE.Vector3().fromBufferAttribute(positions, index);
		if (!points.some((existing) => existing.distanceToSquared(point) < 1e-8)) points.push(point);
	}
	return points;
}

function getRestHeight(rotation) {
	let lowestPoint = Infinity;
	supportPoints.forEach((point) => {
		lowestPoint = Math.min(lowestPoint, point.clone().applyQuaternion(rotation).y);
	});
	return -lowestPoint;
}

function getNearestFaceDownOrientation(rotation) {
	const down = new THREE.Vector3(0, -1, 0);
	const faceNormal = figureFaceNormals.reduce((nearest, normal) => {
		const worldNormal = normal.clone().applyQuaternion(rotation);
		return worldNormal.y < nearest.y ? worldNormal : nearest;
	}, new THREE.Vector3(0, 1, 0));
	const correction = new THREE.Quaternion().setFromUnitVectors(faceNormal, down);
	return correction.multiply(rotation.clone()).normalize();
}

function collectFaces(geometry) {
	const positions = geometry.attributes.position;
	const indices = geometry.index;
	const faceGroups = [];
	const tolerance = 1e-4;
	const triangleIndices = indices ? indices.count : positions.count;
	for (let index = 0; index < triangleIndices; index += 3) {
		const vertices = [0, 1, 2].map((offset) => {
			const vertexIndex = indices ? indices.getX(index + offset) : index + offset;
			return new THREE.Vector3().fromBufferAttribute(positions, vertexIndex);
		});
		const normal = new THREE.Vector3()
			.subVectors(vertices[1], vertices[0])
			.cross(new THREE.Vector3().subVectors(vertices[2], vertices[0]))
			.normalize();
		const distance = normal.dot(vertices[0]);
		let group = faceGroups.find((candidate) =>
			candidate.normal.distanceTo(normal) < tolerance && Math.abs(candidate.distance - distance) < tolerance);
		if (!group) {
			group = { normal, distance, vertices: [] };
			faceGroups.push(group);
		}
		group.vertices.push(...vertices);
	}

	return faceGroups.map(({ normal, vertices }) => {
		const uniqueVertices = [];
		vertices.forEach((vertex) => {
			if (!uniqueVertices.some((existing) => existing.distanceToSquared(vertex) < tolerance ** 2)) {
				uniqueVertices.push(vertex);
			}
		});
		const center = uniqueVertices.reduce((sum, vertex) => sum.add(vertex), new THREE.Vector3())
			.multiplyScalar(1 / uniqueVertices.length);
		const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
		const inverseRotation = rotation.clone().invert();
		const polygon = uniqueVertices.map((vertex) => vertex.clone().sub(center).applyQuaternion(inverseRotation));
		polygon.sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
		return { center, normal, rotation, polygon };
	});
}

function createFace(faceData, faceIndex) {
	const face = new THREE.Group();
	face.position.copy(faceData.center).addScaledVector(faceData.normal, 0.002);
	face.quaternion.copy(faceData.rotation);
	figureRoot.add(face);
	const polygon = faceData.polygon;
	const labelAngle = getBottomEdgeAngle(polygon);
	const { columns } = figureInfo();
	const bounds = polygon.reduce((result, point) => ({
		minX: Math.min(result.minX, point.x),
		maxX: Math.max(result.maxX, point.x),
		minY: Math.min(result.minY, point.y),
		maxY: Math.max(result.maxY, point.y)
	}), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
	const faceSize = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
	const cellWidth = faceSize / columns;
	const cellHeight = cellWidth;
	const palette = getPalette();
	const goal = project.goals[faceIndex];
	const { cells, centerIndex } = createFaceCells(polygon, columns);
	cells.forEach((cell, cellIndex) => {
		const isCenter = cellIndex === centerIndex;
		const actionIndex = cellIndex < centerIndex ? cellIndex : cellIndex - 1;
		const text = isCenter ? goal.title : goal.actions[actionIndex] ?? '';
		const color = isCenter ? palette.goals[faceIndex] : palette.actions;
		const shape = new THREE.BufferGeometry();
		const vertices = [];
		const center = polygonCenter(cell);
		for (let index = 0; index < cell.length; index++) {
			const current = cell[index];
			const next = cell[(index + 1) % cell.length];
			vertices.push(center.x, center.y, 0.004, current.x, current.y, 0.004, next.x, next.y, 0.004);
		}
		shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
		shape.computeVertexNormals();
		const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
		mesh.userData.baseColor = color;
		mesh.userData.hoverColor = new THREE.Color(color).multiplyScalar(isCenter ? 0.78 : 0.88).getHex();
		mesh.userData.editable = isCenter
			? { kind: 'goal', goalIndex: faceIndex, actionIndex: null }
			: { kind: 'action', goalIndex: faceIndex, actionIndex };
		face.add(mesh);
		tileObjects.push(mesh);

		const borderPoints = cell.map((point) => new THREE.Vector3(point.x, point.y, 0.008));
		borderPoints.push(borderPoints[0]);
		face.add(new THREE.Line(
			new THREE.BufferGeometry().setFromPoints(borderPoints),
			new THREE.LineBasicMaterial({ color: 0x716b60, transparent: true, opacity: 0.62 })
		));
		const labelScale = columns >= 3 ? 0.72 : 0.5;
		const labelFontSize = columns >= 3 ? 50 : 42;
		const label = makeTextSprite(text, 300, labelFontSize, isCenter ? '#fffaf1' : '#4a4b41');
		const labelCenter = isCenter ? new THREE.Vector2() : polygonCenter(cell);
		label.position.set(labelCenter.x, labelCenter.y, 0.012);
		label.rotation.z = labelAngle;
		const labelWidth = Math.min(cellWidth, cellHeight) * labelScale;
		label.scale.set(labelWidth, labelWidth * label.userData.aspectRatio, 1);
		face.add(label);
	});
}

function getBottomEdgeAngle(polygon) {
	let lowestMidpoint = Infinity;
	let angle = 0;
	polygon.forEach((start, index) => {
		const end = polygon[(index + 1) % polygon.length];
		const midpointY = (start.y + end.y) / 2;
		if (midpointY < lowestMidpoint) {
			lowestMidpoint = midpointY;
			angle = Math.atan2(end.y - start.y, end.x - start.x);
		}
	});
	if (angle > Math.PI / 2) angle -= Math.PI;
	if (angle < -Math.PI / 2) angle += Math.PI;
	return angle;
}

function createFaceCells(polygon, columns) {
	if (polygon.length === 3) {
		const cells = subdivideTriangle(polygon, columns);
		const centerIndex = cells.reduce((bestIndex, cell, index) =>
			polygonCenter(cell).lengthSq() < polygonCenter(cells[bestIndex]).lengthSq() ? index : bestIndex, 0);
		return { cells, centerIndex };
	}

	if (polygon.length === 4) {
		const minX = Math.min(...polygon.map((point) => point.x));
		const maxX = Math.max(...polygon.map((point) => point.x));
		const minY = Math.min(...polygon.map((point) => point.y));
		const maxY = Math.max(...polygon.map((point) => point.y));
		const cells = [];
		for (let row = 0; row < columns; row++) {
			for (let column = 0; column < columns; column++) {
				const left = minX + (maxX - minX) * column / columns;
				const right = minX + (maxX - minX) * (column + 1) / columns;
				const bottom = minY + (maxY - minY) * row / columns;
				const top = minY + (maxY - minY) * (row + 1) / columns;
				cells.push([
					new THREE.Vector2(left, bottom),
					new THREE.Vector2(right, bottom),
					new THREE.Vector2(right, top),
					new THREE.Vector2(left, top)
				]);
			}
		}
		return { cells, centerIndex: Math.floor(cells.length / 2) };
	}

	if (polygon.length === 5 && columns === 3) {
		const centerCellScale = 1 / 3;
		const centerCell = polygon.map((point) => point.clone().multiplyScalar(centerCellScale));
		const cells = [centerCell];
		polygon.forEach((outerA, index) => {
			const outerB = polygon[(index + 1) % polygon.length];
			const innerA = outerA.clone().multiplyScalar(centerCellScale);
			const innerB = outerB.clone().multiplyScalar(centerCellScale);
			if (index < 3) {
				const outerMidpoint = outerA.clone().add(outerB).multiplyScalar(0.5);
				const innerMidpoint = innerA.clone().add(innerB).multiplyScalar(0.5);
				cells.push(
					[outerA, outerMidpoint, innerMidpoint, innerA],
					[outerMidpoint, outerB, innerB, innerMidpoint]
				);
			} else {
				cells.push([outerA, outerB, innerB, innerA]);
			}
		});
		return { cells, centerIndex: 0 };
	}

	throw new Error(`Unsupported face with ${polygon.length} sides and ${columns} columns.`);
}

function subdivideTriangle(vertices, divisions) {
	const [a, b, c] = vertices;
	const pointAt = (i, j) => a.clone()
		.multiplyScalar((divisions - i - j) / divisions)
		.addScaledVector(b, i / divisions)
		.addScaledVector(c, j / divisions);
	const cells = [];
	for (let i = 0; i < divisions; i++) {
		for (let j = 0; i + j < divisions; j++) {
			cells.push([pointAt(i, j), pointAt(i + 1, j), pointAt(i, j + 1)]);
			if (i + j < divisions - 1) {
				cells.push([pointAt(i + 1, j), pointAt(i + 1, j + 1), pointAt(i, j + 1)]);
			}
		}
	}
	return cells;
}

function polygonCenter(polygon) {
	return polygon.reduce((center, point) => center.add(point), new THREE.Vector2())
		.multiplyScalar(1 / polygon.length);
}

function makeTextSprite(text, width, fontSize, textColor) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	let context = canvas.getContext('2d');
	const fontFamily = 'ui-rounded, "Trebuchet MS", "Arial Rounded MT Bold", system-ui, sans-serif';
	const paragraphs = text.split(/\r?\n/).map((paragraph) => paragraph.trim().split(/\s+/).filter(Boolean));
	let renderedFontSize = fontSize;
	let lines = wrapText(renderedFontSize);
	while (renderedFontSize > 30 && lines.length * (renderedFontSize + 5) > width * 0.85) {
		renderedFontSize -= 2;
		lines = wrapText(renderedFontSize);
	}

	const lineHeight = renderedFontSize + 5;
	canvas.height = Math.max(100, lines.length * lineHeight + 16);
	context = canvas.getContext('2d');
	context.font = `700 ${renderedFontSize}px ${fontFamily}`;
	context.textAlign = 'center';
	context.textBaseline = 'alphabetic';
	context.fillStyle = textColor;
	lines.forEach((textLine, index) => {
		const metrics = context.measureText(textLine);
		const ascent = metrics.actualBoundingBoxAscent || renderedFontSize * 0.8;
		const descent = metrics.actualBoundingBoxDescent || renderedFontSize * 0.2;
		const glyphHeight = ascent + descent;
		const baseline = 8 + lineHeight * index + (lineHeight - glyphHeight) / 2 + ascent;
		context.fillText(textLine, canvas.width / 2, baseline);
	});

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
	const label = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false })
	);
	label.userData.aspectRatio = canvas.height / canvas.width;
	label.userData.isTextLabel = true;
	return label;

	function wrapText(size) {
		context.font = `700 ${size}px ${fontFamily}`;
		const maxWidth = width - 24;
		const wrappedLines = [];
		paragraphs.forEach((words, paragraphIndex) => {
			if (paragraphIndex > 0 && words.length === 0) wrappedLines.push('');
			let line = '';
			const pushWord = (word) => {
			const isCjk = /[\u1100-\u11ff\u3130-\u318f\u3400-\u9fff\ua960-\ua97f\uac00-\ud7ff]/i.test(word);
			if (isCjk) {
				const graphemes = typeof Intl.Segmenter === 'function'
					? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word), (part) => part.segment)
					: Array.from(word);
				let separator = line ? ' ' : '';
				graphemes.forEach((grapheme) => {
					const candidate = `${line}${separator}${grapheme}`;
					if (line && context.measureText(candidate).width > maxWidth) {
						wrappedLines.push(line);
						line = grapheme;
					} else {
						line = candidate;
					}
					separator = '';
				});
				return;
			}

			let remaining = word;
			while (context.measureText(remaining).width > maxWidth) {
				let split = 1;
				const graphemes = Array.from(remaining);
				while (split < graphemes.length && context.measureText(`${graphemes.slice(0, split + 1).join('')}-`).width <= maxWidth) split++;
				if (line) {
					wrappedLines.push(line);
					line = '';
				}
				wrappedLines.push(`${graphemes.slice(0, split).join('')}-`);
				remaining = graphemes.slice(split).join('');
			}
			const candidate = line ? `${line} ${remaining}` : remaining;
			if (line && context.measureText(candidate).width > maxWidth) {
				wrappedLines.push(line);
				line = remaining;
			} else {
				line = candidate;
			}
			};
			words.forEach(pushWord);
			if (line) wrappedLines.push(line);
		});
		return wrappedLines.length ? wrappedLines : [''];
	}
}

function onPointerMove(event) {
	const rect = renderer.domElement.getBoundingClientRect();
	pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
	pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
	raycaster.setFromCamera(pointer, camera);
	const hits = raycaster.intersectObjects(tileObjects, false);
	document.body.style.cursor = hits.length ? 'pointer' : 'default';
	const nextHoveredTile = hits[0]?.object;
	if (hoveredTile && hoveredTile !== nextHoveredTile) {
		hoveredTile.material.color.setHex(hoveredTile.userData.baseColor);
	}
	if (nextHoveredTile) nextHoveredTile.material.color.setHex(nextHoveredTile.userData.hoverColor);
	hoveredTile = nextHoveredTile ?? null;
}

function onFigureClick(event) {
	const start = pointerDown;
	pointerDown = null;
	if (!start || start.pointerId !== event.pointerId) return;
	if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;

	const tile = getTileAtPointer(event.clientX, event.clientY);
	if (!tile || tile !== start.tile) return;
	const editable = tile.userData.editable;
	if (editable) openEditor(editable);
}

function onFigurePointerDown(event) {
	if (event.button !== 0) {
		pointerDown = null;
		return;
	}
	pointerDown = {
		pointerId: event.pointerId,
		x: event.clientX,
		y: event.clientY,
		tile: getTileAtPointer(event.clientX, event.clientY)
	};
}

function onFigurePointerCancel(event) {
	if (pointerDown?.pointerId === event.pointerId) pointerDown = null;
}

function getTileAtPointer(clientX, clientY) {
	const rect = renderer.domElement.getBoundingClientRect();
	pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
	pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
	raycaster.setFromCamera(pointer, camera);
	return raycaster.intersectObjects(tileObjects, false)[0]?.object ?? null;
}

function openEditor(editable) {
	editing = editable;
	let text = project.main;
	if (editable.kind === 'goal') text = project.goals[editable.goalIndex].title;
	if (editable.kind === 'action') text = project.goals[editable.goalIndex].actions[editable.actionIndex];
	editorInput.value = text;
	editor.classList.add('open');
	editorInput.focus();
	editorInput.select();
}

function closeEditor() {
	editing = null;
	editor.classList.remove('open');
}

function saveEditor() {
	if (!editing) return;
	const text = editorInput.value.trim();
	if (!text) return;
	updateText(editing.kind, editing.goalIndex, editing.actionIndex, text);
	renderHierarchy();
	closeEditor();
}

function exportModel() {
	const exporter = new GLTFExporter();
	exporter.parse(
		figureRoot,
		(result) => {
			if (!(result instanceof ArrayBuffer)) {
				window.alert('The 3D model export did not produce a binary GLB file.');
				return;
			}
			const blob = new Blob([result], { type: 'model/gltf-binary' });
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = `mandalart-${figureInfo().id}.glb`;
			link.click();
			URL.revokeObjectURL(url);
		},
		(error) => {
			console.error('Could not export the 3D model.', error);
			window.alert('Could not export the 3D model. Please try again.');
		},
		{ binary: true }
	);
}

function exportImage() {
	renderer.render(scene, camera);
	const link = document.createElement('a');
	link.download = `mandalart-${figureInfo().id}.png`;
	link.href = renderer.domElement.toDataURL('image/png');
	link.click();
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
	});
}

function onWindowResize() {
	camera.aspect = stage.clientWidth / stage.clientHeight;
	camera.updateProjectionMatrix();
	renderer.setSize(stage.clientWidth, stage.clientHeight);
}

function animate() {
	requestAnimationFrame(animate);
	const now = performance.now();
	const frameDelta = Math.min((now - previousAnimationTime) / 1000, 0.05);
	previousAnimationTime = now;
	controls.update();
	updateRollAnimation(now);
	updateFigureShadow();
	updateCameraPan(frameDelta);
	updateCameraZoom(frameDelta);
	renderer.render(scene, camera);
}

function startRoll() {
	if (!figureRoot) return;
	cameraPanTarget = null;
	cameraBaseDistance = camera.position.distanceTo(controls.target);
	cameraZoomActive = true;
	rollAnimation = {
		linearVelocity: new THREE.Vector3(
			(Math.random() - 0.5) * 9,
			11 + Math.random() * 4,
			(Math.random() - 0.5) * 9
		),
		angularVelocity: new THREE.Vector3(
			(Math.random() - 0.5) * 18,
			(Math.random() - 0.5) * 18,
			(Math.random() - 0.5) * 18
		),
		lastUpdate: performance.now(),
		sleepTime: 0
	};
}

function centerCameraOnFigure() {
	const movement = figureRoot.position.clone().sub(controls.target);
	camera.position.add(movement);
	controls.target.copy(figureRoot.position);
	controls.update();
	cameraBaseDistance = camera.position.distanceTo(controls.target);
	cameraZoomActive = true;
}

function updateCameraPan(deltaTime) {
	if (!cameraPanTarget) return;
	const remaining = cameraPanTarget.clone().sub(controls.target);
	if (remaining.length() < 0.01) {
		camera.position.add(remaining);
		controls.target.copy(cameraPanTarget);
		cameraPanTarget = null;
		return;
	}

	const movement = remaining.multiplyScalar(1 - Math.exp(-4 * deltaTime));
	camera.position.add(movement);
	controls.target.add(movement);
}

function getRequiredCameraDistance() {
	const viewDirection = camera.getWorldDirection(new THREE.Vector3());
	const viewRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
	const viewUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
	const offset = figureRoot.position.clone().sub(controls.target);
	const depthOffset = offset.dot(viewDirection);
	const radius = supportPoints.reduce((maxRadius, point) => Math.max(maxRadius, point.length()), 0) * 1.12 + 0.25;
	const verticalHalfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
	const verticalRoom = Math.tan(verticalHalfAngle) * CAMERA_FRAME_MARGIN;
	const horizontalRoom = verticalRoom * camera.aspect;
	const requiredVerticalDistance = (Math.abs(offset.dot(viewUp)) + radius) / verticalRoom - depthOffset;
	const requiredHorizontalDistance = (Math.abs(offset.dot(viewRight)) + radius) / horizontalRoom - depthOffset;
	return Math.max(controls.minDistance, requiredVerticalDistance, requiredHorizontalDistance);
}

function updateCameraZoom(deltaTime) {
	if (!figureRoot || cameraBaseDistance === null) return;
	if (!rollAnimation && !cameraPanTarget && !cameraZoomActive) return;

	const desiredDistance = Math.min(
		controls.maxDistance,
		Math.max(cameraBaseDistance, getRequiredCameraDistance())
	);
	const currentDistance = camera.position.distanceTo(controls.target);
	const difference = desiredDistance - currentDistance;
	if (Math.abs(difference) < 0.02) {
		cameraZoomActive = false;
		return;
	}

	cameraZoomActive = true;
	const nextDistance = currentDistance + difference * (1 - Math.exp(-5 * deltaTime));
	const cameraOffset = camera.position.clone().sub(controls.target).setLength(nextDistance);
	camera.position.copy(controls.target).add(cameraOffset);
}

function updateRollAnimation(now) {
	if (!rollAnimation) return;
	const elapsed = Math.max(0, Math.min((now - rollAnimation.lastUpdate) / 1000, 0.05));
	rollAnimation.lastUpdate = now;
	const steps = Math.max(1, Math.ceil(elapsed / (1 / 120)));
	const stepSize = elapsed / steps;
	for (let step = 0; step < steps && rollAnimation; step++) {
		stepFigurePhysics(stepSize);
	}
}

function stepFigurePhysics(deltaTime) {
	const state = rollAnimation;
	const root = figureRoot;
	if (state.settling) {
		const settle = state.settling;
		settle.elapsed += deltaTime;
		const progress = Math.min(settle.elapsed / settle.duration, 1);
		const easedProgress = progress * progress * (3 - 2 * progress);
		root.quaternion.copy(settle.from).slerp(settle.to, easedProgress);
		root.position.y = getRestHeight(root.quaternion) + FACE_SURFACE_OFFSET + GROUND_Y;
		if (progress === 1) {
			rollAnimation = null;
			cameraPanTarget = root.position.clone();
		}
		return;
	}

	state.linearVelocity.y -= GRAVITY * deltaTime;
	root.position.addScaledVector(state.linearVelocity, deltaTime);

	const angularSpeed = state.angularVelocity.length();
	if (angularSpeed > 1e-8) {
		const angularStep = new THREE.Quaternion().setFromAxisAngle(
			state.angularVelocity.clone().multiplyScalar(1 / angularSpeed),
			angularSpeed * deltaTime
		);
		root.quaternion.premultiply(angularStep).normalize();
	}

	const rotatedSupport = supportPoints.map((point) => point.clone().applyQuaternion(root.quaternion));
	const lowestPointY = root.position.y + Math.min(...rotatedSupport.map((point) => point.y)) - FACE_SURFACE_OFFSET;
	let inContact = lowestPointY <= GROUND_Y + 0.001;
	if (inContact) {
		if (lowestPointY < GROUND_Y) root.position.y += GROUND_Y - lowestPointY;
		resolveGroundContact(rotatedSupport, lowestPointY, state, deltaTime);
		const slidingDamping = Math.exp(-GROUND_SLIDING_DRAG * deltaTime);
		state.linearVelocity.x *= slidingDamping;
		state.linearVelocity.z *= slidingDamping;
		state.angularVelocity.multiplyScalar(Math.exp(-GROUND_ROLLING_DRAG * deltaTime));
	}

	if (inContact && state.linearVelocity.length() < 0.5 && state.angularVelocity.length() < 0.7) {
		state.sleepTime += deltaTime;
		if (state.sleepTime >= 0.3) {
			const contactCount = rotatedSupport.filter((point) =>
				root.position.y + point.y - FACE_SURFACE_OFFSET <= GROUND_Y + 0.02).length;
			if (project.figureId === 'tetrahedron' && contactCount < 3) {
				state.settling = {
					from: root.quaternion.clone(),
					to: getNearestFaceDownOrientation(root.quaternion),
					elapsed: 0,
					duration: 0.24
				};
				state.linearVelocity.set(0, 0, 0);
				state.angularVelocity.set(0, 0, 0);
				return;
			}
			root.position.y = getRestHeight(root.quaternion) + FACE_SURFACE_OFFSET + GROUND_Y;
			state.linearVelocity.set(0, 0, 0);
			state.angularVelocity.set(0, 0, 0);
			rollAnimation = null;
			cameraPanTarget = root.position.clone();
		}
	} else {
		state.sleepTime = 0;
	}
}

function resolveGroundContact(rotatedSupport, lowestPointY, state, deltaTime) {
	const contacts = rotatedSupport.filter((point) =>
		figureRoot.position.y + point.y - FACE_SURFACE_OFFSET <= GROUND_Y + 0.02);
	const contactOffset = contacts.reduce((sum, point) => sum.add(point), new THREE.Vector3())
		.multiplyScalar(1 / contacts.length);
	const normal = new THREE.Vector3(0, 1, 0);
	const inertia = 0.4 * supportPoints.reduce((radius, point) => Math.max(radius, point.length()), 0) ** 2;
	const inverseMass = 1;
	const pointVelocity = state.linearVelocity.clone()
		.add(new THREE.Vector3().crossVectors(state.angularVelocity, contactOffset));
	const normalSpeed = pointVelocity.dot(normal);
	const normalArm = new THREE.Vector3().crossVectors(contactOffset, normal);
	const normalDenominator = inverseMass + normalArm.lengthSq() / inertia;
	const isImpact = normalSpeed < -0.45;
	const isSupported = lowestPointY <= GROUND_Y + 0.0001 && state.linearVelocity.y <= 0.05;
	const normalImpulseMagnitude = normalSpeed < 0
		? -(1 + (isImpact ? RESTITUTION : 0)) * normalSpeed / normalDenominator
		: isSupported ? GRAVITY * deltaTime : 0;
	if (normalImpulseMagnitude === 0) return;
	const normalImpulse = normal.clone().multiplyScalar(normalImpulseMagnitude);
	state.linearVelocity.addScaledVector(normalImpulse, inverseMass);
	state.angularVelocity.add(
		new THREE.Vector3().crossVectors(contactOffset, normalImpulse).multiplyScalar(1 / inertia)
	);

	const contactVelocity = state.linearVelocity.clone()
		.add(new THREE.Vector3().crossVectors(state.angularVelocity, contactOffset));
	const tangent = contactVelocity.sub(normal.clone().multiplyScalar(contactVelocity.dot(normal)));
	const tangentSpeed = tangent.length();
	if (tangentSpeed < 1e-8) return;
	tangent.multiplyScalar(-1 / tangentSpeed);
	const tangentArm = new THREE.Vector3().crossVectors(contactOffset, tangent);
	const tangentDenominator = inverseMass + tangentArm.lengthSq() / inertia;
	const frictionMagnitude = Math.min(tangentSpeed / tangentDenominator, GROUND_FRICTION * normalImpulseMagnitude);
	const frictionImpulse = tangent.multiplyScalar(frictionMagnitude);
	state.linearVelocity.addScaledVector(frictionImpulse, inverseMass);
	state.angularVelocity.add(
		new THREE.Vector3().crossVectors(contactOffset, frictionImpulse).multiplyScalar(1 / inertia)
	);
}

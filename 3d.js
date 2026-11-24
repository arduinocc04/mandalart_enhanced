import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const STORAGE_KEY = 'mandalart-cube-project';
const defaultProject = {
	main: 'Build a better life',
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
let cubeRoot;
let editing = null;
const tileObjects = [];
let hoveredTile = null;
const stage = document.querySelector('#stage');
const breadcrumb = document.querySelector('#breadcrumb');
const hierarchy = document.querySelector('#hierarchy-content');
const editor = document.querySelector('#editor');
const editorInput = document.querySelector('#editor-input');
const palettePicker = document.querySelector('#palette-picker');
const paletteSwatches = document.querySelector('#palette-swatches');
const collapsedGoals = new Set([0, 1, 2, 3, 4, 5]);

const faceDirections = [
	new THREE.Vector3(1, 0, 0),
	new THREE.Vector3(-1, 0, 0),
	new THREE.Vector3(0, 1, 0),
	new THREE.Vector3(0, -1, 0),
	new THREE.Vector3(0, 0, 1),
	new THREE.Vector3(0, 0, -1)
];

init();
renderAll();
animate();

function init() {
	scene = new THREE.Scene();
	scene.background = new THREE.Color(0xf2ede3);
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
	controls.minDistance = 14;
	controls.maxDistance = 40;
	controls.target.set(0, 0, 0);

	raycaster = new THREE.Raycaster();
	pointer = new THREE.Vector2();

	renderer.domElement.addEventListener('pointermove', onPointerMove);
	renderer.domElement.addEventListener('click', onCubeClick);
	window.addEventListener('resize', onWindowResize);

	document.querySelector('#export-model').addEventListener('click', exportModel);
	document.querySelector('#export-image').addEventListener('click', exportImage);
	document.querySelector('#cancel-edit').addEventListener('click', closeEditor);
	document.querySelector('#save-edit').addEventListener('click', saveEditor);
	palettePicker.addEventListener('change', () => {
		project.paletteId = palettePicker.value;
		renderPaletteSwatches();
		renderCube();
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
		if (colorIndex === 6) colors.actions = input.value;
		else colors.goals[colorIndex] = input.value;

		project.paletteColors ??= {};
		project.paletteColors[project.paletteId] = colors;
		renderCube();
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
	try {
		const saved = localStorage.getItem(STORAGE_KEY);
		if (saved) {
			const value = JSON.parse(saved);
			if (value.main && Array.isArray(value.goals) && value.goals.length === 6) return value;
		}
	} catch (error) {
		console.warn('Could not load the saved project.', error);
	}
	return structuredClone(defaultProject);
}

function saveProject() {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
}

function renderAll() {
	renderPalettePicker();
	renderHierarchy();
	renderCube();
	breadcrumb.textContent = `Main goal: ${project.main}`;
	saveProject();
}

function getPalette() {
	const palette = palettes.find((option) => option.id === project.paletteId) ?? palettes[0];
	const customColors = project.paletteColors?.[palette.id];
	if (!customColors) return palette;
	return {
		...palette,
		goals: palette.goals.map((color, index) => parseHexColor(customColors.goals?.[index]) ?? color),
		actions: parseHexColor(customColors.actions) ?? palette.actions
	};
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
	paletteSwatches.replaceChildren(...[...palette.goals, palette.actions].map((color, index) => {
		const control = document.createElement('label');
		control.className = 'palette-color-control';
		const name = index < 6 ? `Goal ${index + 1}` : 'Actions';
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
	renderCube();
	breadcrumb.textContent = `Main goal: ${project.main}`;
	saveProject();
}

function renderCube() {
	if (cubeRoot) {
		scene.remove(cubeRoot);
		disposeObject(cubeRoot);
	}
	tileObjects.length = 0;
	hoveredTile = null;
	cubeRoot = new THREE.Group();
	scene.add(cubeRoot);

	faceDirections.forEach((normal, faceIndex) => createFace(normal, faceIndex));
}

function createFace(normal, faceIndex) {
	const face = new THREE.Group();
	face.position.copy(normal).multiplyScalar(5.02);
	face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
	cubeRoot.add(face);

	const goal = project.goals[faceIndex];
	const tileSize = 10.14 / 3;
	const positions = [
		[-tileSize, tileSize], [0, tileSize], [tileSize, tileSize],
		[-tileSize, 0], [0, 0], [tileSize, 0],
		[-tileSize, -tileSize], [0, -tileSize], [tileSize, -tileSize]
	];
	const palette = getPalette();
	const gridPoints = [];
	for (let index = 0; index <= 3; index++) {
		const edge = -tileSize * 1.5 + tileSize * index;
		gridPoints.push(
			new THREE.Vector3(-tileSize * 1.5, edge, 0.036),
			new THREE.Vector3(tileSize * 1.5, edge, 0.036),
			new THREE.Vector3(edge, -tileSize * 1.5, 0.036),
			new THREE.Vector3(edge, tileSize * 1.5, 0.036)
		);
	}
	const gridGeometry = new THREE.BufferGeometry().setFromPoints(gridPoints);
	face.add(new THREE.LineSegments(
		gridGeometry,
		new THREE.LineBasicMaterial({ color: 0x716b60, transparent: true, opacity: 0.38 })
	));

	positions.forEach(([x, y], gridIndex) => {
		const isCenter = gridIndex === 4;
		const actionIndex = gridIndex > 4 ? gridIndex - 1 : gridIndex;
		const text = isCenter ? goal.title : goal.actions[actionIndex];
		const tile = new THREE.Group();
		const geometry = new THREE.PlaneGeometry(tileSize, tileSize);
		const color = isCenter ? palette.goals[faceIndex] : palette.actions;
		const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
		mesh.userData.baseColor = color;
		mesh.userData.hoverColor = new THREE.Color(color).multiplyScalar(isCenter ? 0.78 : 0.88).getHex();
		mesh.userData.editable = isCenter
			? { kind: 'goal', goalIndex: faceIndex, actionIndex: null }
			: { kind: 'action', goalIndex: faceIndex, actionIndex };
		mesh.userData.tileGroup = tile;
		tile.add(mesh);
		tileObjects.push(mesh);

		const label = makeTextSprite(text, 300, 56, isCenter ? '#fffaf1' : '#4a4b41');
		label.position.z = 0.045;
		const labelWidth = 2.75;
		label.scale.set(labelWidth, labelWidth * label.userData.aspectRatio, 1);
		tile.add(label);
		tile.position.set(x, y, 0.035);
		face.add(tile);
	});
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

function onCubeClick(event) {
	const rect = renderer.domElement.getBoundingClientRect();
	pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
	pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
	raycaster.setFromCamera(pointer, camera);
	const hit = raycaster.intersectObjects(tileObjects, false)[0];
	if (!hit) return;
	const editable = hit.object.userData.editable;
	if (editable) openEditor(editable);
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
		cubeRoot,
		(result) => {
			if (!(result instanceof ArrayBuffer)) {
				window.alert('The 3D model export did not produce a binary GLB file.');
				return;
			}
			const blob = new Blob([result], { type: 'model/gltf-binary' });
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = 'mandalart-cube.glb';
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
	link.download = 'mandalart-cube.png';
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
	controls.update();
	renderer.render(scene, camera);
}

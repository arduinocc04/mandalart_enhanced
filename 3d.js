import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const STORAGE_KEY = 'mandalart-cube-project';
const defaultProject = {
	main: 'Build a better life',
	goals: [
		{ title: 'Health', actions: ['Exercise', 'Nutrition', 'Sleep', 'Checkups', 'Hydration', 'Posture', 'Recovery', 'Mindfulness'] },
		{ title: 'Learning', actions: ['Read', 'Take courses', 'Practice', 'Find mentors', 'Build projects', 'Review notes', 'Share ideas', 'Stay curious'] },
		{ title: 'Career', actions: ['Set goals', 'Improve skills', 'Network', 'Track progress', 'Find roles', 'Ask feedback', 'Document wins', 'Plan next'] },
		{ title: 'Finance', actions: ['Make budget', 'Save money', 'Cut expenses', 'Invest', 'Plan taxes', 'Track spending', 'Build reserve', 'Review monthly'] },
		{ title: 'Relationships', actions: ['Call family', 'Meet friends', 'Listen', 'Be present', 'Help others', 'Join groups', 'Resolve issues', 'Celebrate'] },
		{ title: 'Creativity', actions: ['Sketch', 'Write', 'Play', 'Collect ideas', 'Finish work', 'Share work', 'Learn tools', 'Try new styles'] }
	]
};

let project = loadProject();
let camera, scene, renderer, controls, raycaster, pointer;
let cubeRoot;
let editing = null;
const tileObjects = [];
const stage = document.querySelector('#stage');
const breadcrumb = document.querySelector('#breadcrumb');
const hierarchy = document.querySelector('#hierarchy-content');
const editor = document.querySelector('#editor');
const editorInput = document.querySelector('#editor-input');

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
	scene.fog = new THREE.FogExp2(0x090e19, 0.018);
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

	scene.add(new THREE.HemisphereLight(0xd7e3ff, 0x111827, 2.1));
	const light = new THREE.DirectionalLight(0xffffff, 2.4);
	light.position.set(12, 18, 16);
	scene.add(light);

	raycaster = new THREE.Raycaster();
	pointer = new THREE.Vector2();
	createStarField();

	renderer.domElement.addEventListener('pointermove', onPointerMove);
	renderer.domElement.addEventListener('click', onCubeClick);
	window.addEventListener('resize', onWindowResize);

	document.querySelector('#export-json').addEventListener('click', exportJson);
	document.querySelector('#import-json').addEventListener('click', () => document.querySelector('#import-file').click());
	document.querySelector('#import-file').addEventListener('change', importJson);
	document.querySelector('#export-image').addEventListener('click', exportImage);
	document.querySelector('#cancel-edit').addEventListener('click', closeEditor);
	document.querySelector('#save-edit').addEventListener('click', saveEditor);
	editorInput.addEventListener('keydown', (event) => {
		if (event.key === 'Enter') saveEditor();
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
	renderHierarchy();
	renderCube();
	breadcrumb.textContent = `Main goal: ${project.main}`;
	saveProject();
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
		goalRow.innerHTML = `<span class="branch">${goalIndex === 0 ? '└' : '├'}</span>`;
		goalRow.appendChild(makeInput(goal.title, 'goal', goalIndex, null));
		section.appendChild(goalRow);

		goal.actions.forEach((action, actionIndex) => {
			const actionRow = document.createElement('div');
			actionRow.className = 'goal-row action-row';
			actionRow.innerHTML = '<span class="branch">└</span>';
			actionRow.appendChild(makeInput(action, 'action', goalIndex, actionIndex));
			section.appendChild(actionRow);
		});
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
	cubeRoot = new THREE.Group();
	scene.add(cubeRoot);

	const core = new THREE.Mesh(
		new THREE.BoxGeometry(10, 10, 10),
		new THREE.MeshPhysicalMaterial({
			color: 0x263551, transparent: true, opacity: 0.16,
			roughness: 0.16, metalness: 0.18, side: THREE.DoubleSide, depthWrite: false
		})
	);
	cubeRoot.add(core);
	cubeRoot.add(new THREE.LineSegments(
		new THREE.EdgesGeometry(core.geometry),
		new THREE.LineBasicMaterial({ color: 0xaac1ed, transparent: true, opacity: 0.62 })
	));

	faceDirections.forEach((normal, faceIndex) => createFace(normal, faceIndex));

	const title = makeTextSprite(project.main, 480, 58);
	title.position.set(0, 0, 0);
	title.scale.set(7.2, 2.2, 1);
	title.userData.editable = { kind: 'main', goalIndex: null, actionIndex: null };
	tileObjects.push(title);
	cubeRoot.add(title);
}

function createFace(normal, faceIndex) {
	const face = new THREE.Group();
	face.position.copy(normal).multiplyScalar(5.02);
	face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
	cubeRoot.add(face);

	const goal = project.goals[faceIndex];
	const positions = [
		[-3.1, 3.1], [0, 3.1], [3.1, 3.1],
		[-3.1, 0], [0, 0], [3.1, 0],
		[-3.1, -3.1], [0, -3.1], [3.1, -3.1]
	];
	const palette = [0x70a5ff, 0xc08cff, 0x69d3bd, 0xf2b86b, 0xf17c91, 0x8fbcff];

	positions.forEach(([x, y], gridIndex) => {
		const isCenter = gridIndex === 4;
		const actionIndex = gridIndex > 4 ? gridIndex - 1 : gridIndex;
		const text = isCenter ? goal.title : goal.actions[actionIndex];
		const tile = new THREE.Group();
		const geometry = new THREE.BoxGeometry(2.72, 2.72, isCenter ? 0.16 : 0.10);
		const color = isCenter ? palette[faceIndex] : 0x1c2a43;
		const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
			color, roughness: 0.32, metalness: 0.10,
			emissive: new THREE.Color(color).multiplyScalar(isCenter ? 0.12 : 0.025),
			transparent: true, opacity: isCenter ? 0.92 : 0.78
		}));
		mesh.userData.editable = isCenter
			? { kind: 'goal', goalIndex: faceIndex, actionIndex: null }
			: { kind: 'action', goalIndex: faceIndex, actionIndex };
		mesh.userData.tileGroup = tile;
		tile.add(mesh);
		tileObjects.push(mesh);

		tile.add(new THREE.LineSegments(
			new THREE.EdgesGeometry(geometry),
			new THREE.LineBasicMaterial({
				color: isCenter ? 0xffffff : 0x8ba1c4,
				transparent: true, opacity: isCenter ? 0.82 : 0.38
			})
		));

		const label = makeTextSprite(text, isCenter ? 300 : 270, isCenter ? 54 : 46);
		label.position.z = isCenter ? 0.12 : 0.09;
		label.scale.set(isCenter ? 2.15 : 1.9, isCenter ? 0.72 : 0.64, 1);
		tile.add(label);
		tile.position.set(x, y, 0.035);
		face.add(tile);
	});
}

function makeTextSprite(text, width, fontSize) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = 150;
	const context = canvas.getContext('2d');
	context.clearRect(0, 0, canvas.width, canvas.height);
	context.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
	context.textAlign = 'center';
	context.textBaseline = 'middle';
	context.fillStyle = '#ffffff';
	context.shadowColor = 'rgba(0,0,0,.8)';
	context.shadowBlur = 8;

	const words = text.split(' ');
	const lines = [];
	let line = '';
	words.forEach((word) => {
		const test = line ? `${line} ${word}` : word;
		if (context.measureText(test).width > canvas.width - 24) {
			lines.push(line);
			line = word;
		} else {
			line = test;
		}
	});
	lines.push(line);

	const lineHeight = fontSize + 5;
	const startY = 75 - ((lines.length - 1) * lineHeight) / 2;
	lines.forEach((textLine, index) => context.fillText(textLine, canvas.width / 2, startY + index * lineHeight));

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
	return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
}

function createStarField() {
	const positions = [];
	for (let i = 0; i < 1000; i++) {
		positions.push(THREE.MathUtils.randFloatSpread(90), THREE.MathUtils.randFloatSpread(90), THREE.MathUtils.randFloatSpread(70) - 18);
	}
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
	scene.add(new THREE.Points(
		geometry,
		new THREE.PointsMaterial({ color: 0xa4b9d9, size: 0.028, transparent: true, opacity: 0.62 })
	));
}

function onPointerMove(event) {
	const rect = renderer.domElement.getBoundingClientRect();
	pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
	pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
	raycaster.setFromCamera(pointer, camera);
	const hits = raycaster.intersectObjects(tileObjects, false);
	document.body.style.cursor = hits.length ? 'pointer' : 'default';
	tileObjects.forEach((object) => {
		if (object.userData.tileGroup) object.userData.tileGroup.scale.setScalar(1);
	});
	if (hits.length && hits[0].object.userData.tileGroup) {
		hits[0].object.userData.tileGroup.scale.setScalar(1.06);
	}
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

function exportJson() {
	const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = 'mandalart-cube.json';
	link.click();
	URL.revokeObjectURL(url);
}

function importJson(event) {
	const file = event.target.files[0];
	if (!file) return;
	const reader = new FileReader();
	reader.onload = () => {
		try {
			const value = JSON.parse(reader.result);
			if (typeof value.main !== 'string' || !Array.isArray(value.goals) || value.goals.length !== 6) {
				throw new Error('Invalid Mandalart project');
			}
			project = value;
			renderAll();
		} catch (error) {
			window.alert('Could not import this file. Choose a valid Mandalart JSON export.');
		}
		event.target.value = '';
	};
	reader.readAsText(file);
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

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let camera, scene, renderer, controls;
let mesh;

init();
animate();

function init() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({antialias: true});
    renderer.setSize(window.innerWidth, window.innerHeight);
    controls = new OrbitControls(camera, renderer.domElement);
    document.body.appendChild(renderer.domElement);

    camera.position.set( 0, 0, 100 );
    camera.lookAt( 0, 0, 0 );

    const shape = getRegularNGonMesh(0, 0, 500, 3, 0);

    const geometry = new THREE.ShapeGeometry(shape);
    const texture = genTextTexture("Asdf");
    const material = new THREE.MeshBasicMaterial({map:texture});
    mesh = new THREE.Mesh( geometry, material );
    scene.add( mesh );

    controls.update();

    window.addEventListener('resize', onWindowResize);
}

function getRegularNGonMesh(x, y, length, n, bias=0) {
    const shape = new THREE.Shape();
    const theta = 2*Math.PI/n;
    const R = length/(2*Math.sin(theta/2));
    let points = [];

    for(let i = 0; i < n; i++) {
        points.push([x + R*Math.cos(i*theta + bias), y + R*Math.sin(i*theta + bias)]);
    }
    
    shape.moveTo(points[0][0], points[0][1]);
    for(let i = 1; i < n; i++) {
        shape.lineTo(points[i][0], points[i][1]);
    }
    shape.lineTo(points[0][0], points[0][1]);
    
    return shape;
}

function animate() {
	requestAnimationFrame( animate );
    // mesh.rotation.x += 0.01;
    // mesh.rotation.y += 0.01;
	renderer.render( scene, camera );
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize( window.innerWidth, window.innerHeight );

}

function genTextTexture(text) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "red";
    ctx.font = "15px serif";
    ctx.fillText(text, 0, 15);

    return new THREE.CanvasTexture(canvas);
}
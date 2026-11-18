"use strict";

// ========================================================
// GVT - Einsendeaufgabe 6: Fliegende Kugeln
// Grundlage: eigene EA5 (WebGL, Geometrie, Kamera)
// ========================================================

// START EA6 - WebGL und Shader (aus EA5 übernommen und angepasst)
const canvas = document.getElementById("glCanvas");
const gl = canvas.getContext("webgl", { antialias: true });

if (!gl) throw new Error("WebGL konnte nicht initialisiert werden.");
if (typeof mat4 === "undefined") {
    throw new Error("Die glMatrix-Bibliothek wurde nicht geladen.");
}

gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.clearColor(0.06, 0.08, 0.14, 1.0);

const vertexShaderSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying float vLight;

    void main() {
        vec3 normal = normalize(mat3(uModel) * aNormal);
        vec3 lightDirection = normalize(vec3(-0.4, 0.8, 0.6));
        vLight = 0.35 + 0.65 * max(dot(normal, lightDirection), 0.0);
        gl_Position = uProjection * uView * uModel * vec4(aPosition, 1.0);
    }
`;

const fragmentShaderSource = `
    precision mediump float;
    uniform vec3 uColor;
    uniform float uLighting;
    varying float vLight;

    void main() {
        float brightness = mix(1.0, vLight, uLighting);
        gl_FragColor = vec4(uColor * brightness, 1.0);
    }
`;

function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error("Shader-Fehler: " + message);
    }
    return shader;
}

const vertexShader = compileShader(gl.VERTEX_SHADER, vertexShaderSource);
const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
const program = gl.createProgram();
gl.attachShader(program, vertexShader);
gl.attachShader(program, fragmentShader);
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error("Shader-Programm-Fehler: " + gl.getProgramInfoLog(program));
}
gl.useProgram(program);
gl.deleteShader(vertexShader);
gl.deleteShader(fragmentShader);

const aPosition = gl.getAttribLocation(program, "aPosition");
const aNormal = gl.getAttribLocation(program, "aNormal");
const uProjection = gl.getUniformLocation(program, "uProjection");
const uView = gl.getUniformLocation(program, "uView");
const uModel = gl.getUniformLocation(program, "uModel");
const uColor = gl.getUniformLocation(program, "uColor");
const uLighting = gl.getUniformLocation(program, "uLighting");
// END EA6 - WebGL und Shader

// START EA6 - Geometrie (Torus und rekursive Kugel aus EA5 übernommen)
function addVertex(data, position, normal) {
    data.push(...position, ...normal);
}

function addTriangle(data, a, b, c) {
    for (const vertex of [a, b, c]) {
        addVertex(data, vertex.position, vertex.normal);
    }
}

function makeVertex(position, normal) {
    return { position, normal };
}

function createTorusData() {
    const data = [];
    const R = 0.95;
    const r = 0.32;
    const segmentsU = 64;
    const segmentsV = 28;

    function torusVertex(u, v) {
        const cu = Math.cos(u), su = Math.sin(u);
        const cv = Math.cos(v), sv = Math.sin(v);
        return makeVertex(
            [(R + r * cv) * cu, (R + r * cv) * su, r * sv],
            [cv * cu, cv * su, sv]
        );
    }

    for (let i = 0; i < segmentsU; i++) {
        for (let j = 0; j < segmentsV; j++) {
            const u0 = i * 2 * Math.PI / segmentsU;
            const u1 = (i + 1) * 2 * Math.PI / segmentsU;
            const v0 = j * 2 * Math.PI / segmentsV;
            const v1 = (j + 1) * 2 * Math.PI / segmentsV;
            const a = torusVertex(u0, v0);
            const b = torusVertex(u1, v0);
            const c = torusVertex(u1, v1);
            const d = torusVertex(u0, v1);
            addTriangle(data, a, b, c);
            addTriangle(data, a, c, d);
        }
    }
    return data;
}

const sphereRadius = 0.22;

function normalizeMidpoint(a, b) {
    const x = (a[0] + b[0]) / 2;
    const y = (a[1] + b[1]) / 2;
    const z = (a[2] + b[2]) / 2;
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
}

function createRecursiveSphereData(depth) {
    const data = [];

    function subdivide(a, b, c, remaining) {
        if (remaining === 0) {
            addTriangle(data,
                makeVertex(a.map(v => v * sphereRadius), a),
                makeVertex(b.map(v => v * sphereRadius), b),
                makeVertex(c.map(v => v * sphereRadius), c)
            );
            return;
        }
        const ab = normalizeMidpoint(a, b);
        const bc = normalizeMidpoint(b, c);
        const ca = normalizeMidpoint(c, a);
        subdivide(a, ab, ca, remaining - 1);
        subdivide(ab, b, bc, remaining - 1);
        subdivide(ca, bc, c, remaining - 1);
        subdivide(ab, bc, ca, remaining - 1);
    }

    const top = [0, 1, 0], bottom = [0, -1, 0];
    const east = [1, 0, 0], west = [-1, 0, 0];
    const north = [0, 0, 1], south = [0, 0, -1];
    const faces = [
        [top, north, east], [top, west, north],
        [top, south, west], [top, east, south],
        [bottom, east, north], [bottom, north, west],
        [bottom, west, south], [bottom, south, east]
    ];
    for (const face of faces) subdivide(...face, depth);
    return data;
}

function createMesh(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { buffer, count: data.length / 6 };
}

const torus = createMesh(createTorusData());
const sphere = createMesh(createRecursiveSphereData(4));
// END EA6 - Geometrie

// START EA6 - Gitterebene und sichtbare Flugbahn
const orbitRadius = 1.25;

function addLine(data, from, to) {
    addVertex(data, from, [0, 1, 0]);
    addVertex(data, to, [0, 1, 0]);
}

function createGridData() {
    const data = [];
    const size = 4.5;
    const y = -1.7;
    for (let i = -9; i <= 9; i++) {
        const v = i * 0.5;
        addLine(data, [-size, y, v], [size, y, v]);
        addLine(data, [v, y, -size], [v, y, size]);
    }
    return data;
}

function localOrbitPosition(angle) {
    return [
        orbitRadius * (1 + Math.cos(angle)),
        0,
        orbitRadius * Math.sin(angle)
    ];
}

function createOrbitData() {
    const data = [];
    const segments = 144;
    for (let i = 0; i < segments; i++) {
        const from = 2 * Math.PI * i / segments;
        const to = 2 * Math.PI * (i + 1) / segments;
        addLine(data, localOrbitPosition(from), localOrbitPosition(to));
    }
    return data;
}

const grid = createMesh(createGridData());
const orbit = createMesh(createOrbitData());
// END EA6 - Gitterebene und Flugbahn

// START EA6 - Kamera (aus EA5 übernommen)
const camera = {
    angle: 0.4,
    distance: 8.0,
    height: 2.5,
    center: [0.6, 0, 0],
    up: [0, 1, 0]
};

const projectionMatrix = mat4.create();
const viewMatrix = mat4.create();
const modelMatrix = mat4.create();

function updateCamera() {
    const eye = [
        camera.center[0] + camera.distance * Math.sin(camera.angle),
        camera.center[1] + camera.height,
        camera.center[2] + camera.distance * Math.cos(camera.angle)
    ];
    mat4.lookAt(viewMatrix, eye, camera.center, camera.up);

    // Wie in EA5: Kamerahöhe und Öffnungswinkel aufeinander abstimmen.
    const referenceDistance = Math.hypot(camera.distance, 2.5);
    const actualDistance = Math.hypot(camera.distance, camera.height);
    const fov = 2 * Math.atan(
        Math.tan(Math.PI / 8) * referenceDistance / actualDistance
    );
    mat4.perspective(projectionMatrix, fov,
        gl.drawingBufferWidth / gl.drawingBufferHeight, 0.1, 100);
}

function updateCameraStatus() {
    const degrees = ((camera.angle * 180 / Math.PI) % 360 + 360) % 360;
    document.getElementById("cameraStatus").textContent =
        "Kamera – Winkel: " + degrees.toFixed(1) + "°" +
        " | Radius: " + camera.distance.toFixed(1) +
        " | Höhe: " + camera.height.toFixed(1);
}
// END EA6 - Kamera

// START EA6 - Kollisionsfreie, synchronisierte Animation
const ballColors = [
    [0.10, 0.94, 0.95], // Türkis
    [1.00, 0.30, 0.70], // Pink
    [0.38, 0.57, 1.00], // Blau
    [1.00, 0.84, 0.20]  // Gelb
];

const animation = {
    phase: 0,
    playing: true,
    speed: 1
};

const angularSpeed = 0.9; // Radiant pro Sekunde
const stepAngle = Math.PI / 18; // 10° je Tastendruck

function updateAnimationStatus() {
    document.getElementById("toggleAnimation").textContent =
        animation.playing ? "Animation pausieren (A)" : "Animation starten (A)";
    document.getElementById("animationStatus").textContent =
        "Animation: " + (animation.playing ? "läuft" : "pausiert") +
        " | Geschwindigkeit: " + animation.speed.toFixed(2).replace(".", ",") + "×";
    document.getElementById("speedValue").textContent =
        animation.speed.toFixed(2).replace(".", ",") + "×";
}

function toggleAnimation() {
    animation.playing = !animation.playing;
    updateAnimationStatus();
}

function singleStep() {
    animation.playing = false;
    animation.phase += stepAngle;
    updateAnimationStatus();
    render();
}

function resetAnimation() {
    animation.playing = false;
    animation.phase = 0;
    updateAnimationStatus();
    render();
}
// END EA6 - Animation

// START EA6 - Rendering und Modelltransformationen
function drawMesh(mesh, color, matrix, mode = gl.TRIANGLES) {
    gl.uniformMatrix4fv(uModel, false, matrix);
    gl.uniform3fv(uColor, color);
    gl.uniform1f(uLighting, mode === gl.LINES ? 0 : 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aNormal);
    gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(mode, 0, mesh.count);
}

function render() {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    updateCamera();
    gl.uniformMatrix4fv(uProjection, false, projectionMatrix);
    gl.uniformMatrix4fv(uView, false, viewMatrix);

    // Ruhende Gitterebene unter den Objekten.
    mat4.identity(modelMatrix);
    drawMesh(grid, [0.31, 0.42, 0.57], modelMatrix, gl.LINES);

    // Torus um Y drehen: kein bloßes Rollen wie ein Autoreifen.
    const torusAngle = animation.phase * 0.5;
    mat4.identity(modelMatrix);
    mat4.rotateY(modelMatrix, modelMatrix, torusAngle);
    drawMesh(orbit, [0.42, 0.58, 0.72], modelMatrix, gl.LINES);
    drawMesh(torus, [1.00, 0.58, 0.21], modelMatrix);

    // Alle vier Kugeln im festen Abstand von 90° auf einer Kreisbahn.
    // Die gemeinsame Y-Rotation hält die Bahn relativ zum Torus fest.
    for (let i = 0; i < 4; i++) {
        const angle = animation.phase + i * Math.PI / 2;
        const position = localOrbitPosition(angle);
        mat4.identity(modelMatrix);
        mat4.rotateY(modelMatrix, modelMatrix, torusAngle);
        mat4.translate(modelMatrix, modelMatrix, position);
        drawMesh(sphere, ballColors[i], modelMatrix);
    }
}

let previousTime = null;
function animate(timestamp) {
    if (previousTime === null) previousTime = timestamp;
    const delta = Math.min((timestamp - previousTime) / 1000, 0.05);
    previousTime = timestamp;

    if (animation.playing) {
        animation.phase += angularSpeed * animation.speed * delta;
        render();
    }
    requestAnimationFrame(animate);
}
// END EA6 - Rendering

// START EA6 - Bedienung (K/A/R und Kamera aus EA5)
document.getElementById("toggleAnimation").addEventListener("click", toggleAnimation);
document.getElementById("singleStep").addEventListener("click", singleStep);
document.getElementById("resetAnimation").addEventListener("click", resetAnimation);
document.getElementById("speed").addEventListener("input", function(event) {
    animation.speed = Number(event.target.value);
    updateAnimationStatus();
});

window.addEventListener("keydown", function(event) {
    // Der Geschwindigkeitsregler soll mit der Tastatur bedienbar bleiben.
    if (event.target instanceof HTMLInputElement) return;

    const key = event.key.toLowerCase();
    if (event.repeat && (key === "a" || key === "k" || key === "r")) return;

    if (key === "a") {
        toggleAnimation();
    } else if (key === "k") {
        singleStep();
    } else if (key === "r") {
        resetAnimation();
    } else if (event.key === "ArrowLeft") {
        camera.angle -= 5 * Math.PI / 180;
    } else if (event.key === "ArrowRight") {
        camera.angle += 5 * Math.PI / 180;
    } else if (event.key === "ArrowUp") {
        camera.height = Math.min(camera.height + 1, 30);
    } else if (event.key === "ArrowDown") {
        camera.height = Math.max(camera.height - 1, -30);
    } else if (key === "n") {
        const newDistance = camera.distance + (event.shiftKey ? 0.4 : -0.4);
        camera.distance = Math.max(5.4, Math.min(16, newDistance));
    } else {
        return;
    }
    event.preventDefault();
    updateCameraStatus();
    render();
});
// END EA6 - Bedienung

// START EA6 - Programmstart
updateCameraStatus();
updateAnimationStatus();
render();
requestAnimationFrame(animate);
console.log("EA6: WebGL-Szene mit vier Kugeln und rotierendem Torus gestartet.");
// END EA6 - Programmstart
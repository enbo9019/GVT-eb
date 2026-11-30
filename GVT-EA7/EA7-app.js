"use strict";

// ========================================================
// GVT - Einsendeaufgabe 7: Z-Buffer Visualisierung
// Grundlage: eigene EA5 und EA6
// WebGL, Geometrie, Tiefenvisualisierung und Interaktion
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

// START EA7 - Near- und Far-Clipping-Plane
const near = 1.0;
const far = 25.0;
// END EA7 - Near- und Far-Clipping-Plane

// START EA7 - Vertex-Shader ohne Beleuchtung
const vertexShaderSource = `
    attribute vec3 aPosition;

    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform mat4 uModel;

    void main() {
        gl_Position = uProjection * uView * uModel
                      * vec4(aPosition, 1.0);
    }
`;
// END EA7 - Vertex-Shader ohne Beleuchtung


// START EA7 - Linearisierte Z-Buffer Visualisierung
const fragmentShaderSource = `
    precision highp float;

    uniform float uNear;
    uniform float uFar;

    // Nichtlinearen Tiefenwert linearisieren.
    float linearizeDepth(float depth) {
        float z = depth * 2.0 - 1.0;

        return (2.0 * uNear * uFar) /
               (uFar + uNear - z * (uFar - uNear));
    }

    void main() {
        // Tiefenwert des aktuellen Fragments.
        float depth = gl_FragCoord.z;

        // Lineare Tiefe im Kamerakoordinatensystem.
        float linearDepth = linearizeDepth(depth);

        // Tiefenbereich fuer die Graustufendarstellung.
        float minDepth = 6.0;
        float maxDepth = 10.0;

        // Skalierung auf den Wertebereich [0, 1].
        float gray = clamp(
            (linearDepth - minDepth) /
            (maxDepth - minDepth),
            0.0,
            1.0
        );

        gl_FragColor = vec4(gray, gray, gray, 1.0);
    }
`;
// END EA7 - Linearisierte Z-Buffer Visualisierung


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

// START EA7 - Shader-Attribute und Uniforms
const aPosition = gl.getAttribLocation(program, "aPosition");
const uProjection = gl.getUniformLocation(program, "uProjection");
const uView = gl.getUniformLocation(program, "uView");
const uModel = gl.getUniformLocation(program, "uModel");
const uNear = gl.getUniformLocation(program, "uNear");
const uFar = gl.getUniformLocation(program, "uFar");
// END EA7 - Shader-Attribute und Uniforms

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

// START EA7 - Kugelradius anpassen
const sphereRadius = 0.85;
// END EA7 - Kugelradius anpassen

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


// START EA7 - Kegelgeometrie (aus EA5 übernommen)
function createConeData() {
    const data = [];
    const segments = 48;
    const radius = 0.8;
    const top = 1.1;
    const bottom = -1.0;

    function sideNormal(angle) {
        const slope = radius / (top - bottom);
        const length = Math.sqrt(1 + slope * slope);

        return [
            Math.cos(angle) / length,
            slope / length,
            Math.sin(angle) / length
        ];
    }

    for (let i = 0; i < segments; i++) {
        const a = i * 2 * Math.PI / segments;
        const b = (i + 1) * 2 * Math.PI / segments;

        const p1 = [
            radius * Math.cos(a),
            bottom,
            radius * Math.sin(a)
        ];

        const p2 = [
            radius * Math.cos(b),
            bottom,
            radius * Math.sin(b)
        ];

        // Mantelfläche.
        addTriangle(
            data,
            makeVertex([0, top, 0], sideNormal((a + b) / 2)),
            makeVertex(p2, sideNormal(b)),
            makeVertex(p1, sideNormal(a))
        );

        // Bodenfläche.
        const down = [0, -1, 0];

        addTriangle(
            data,
            makeVertex([0, bottom, 0], down),
            makeVertex(p1, down),
            makeVertex(p2, down)
        );
    }

    return data;
}
// END EA7 - Kegelgeometrie


function createMesh(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { buffer, count: data.length / 6 };
}

const torus = createMesh(createTorusData());
const sphere = createMesh(createRecursiveSphereData(4));
// END EA6 - Geometrie

// START EA7 - Kegel initialisieren
const cone = createMesh(createConeData());
// END EA7 - Kegel initialisieren


// START EA7 - Gitterebene (aus EA6 übernommen)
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

const grid = createMesh(createGridData());
// END EA7 - Gitterebene


// START EA6 - Kamera (aus EA5 übernommen)

// START EA7 - Kamera fuer Bewegung in der XY-Ebene
const camera = {
    x: 0.0,
    y: 0.0,
    baseEye: [
        8.0 * Math.sin(0.4),
        2.5,
        8.0 * Math.cos(0.4)
    ],
    up: [0, 1, 0],
    step: 0.2,
    maxX: 5.0,
    maxY: 5.0
};
// END EA7 - Kamera fuer Bewegung in der XY-Ebene

const projectionMatrix = mat4.create();
const viewMatrix = mat4.create();
const modelMatrix = mat4.create();

// START EA7 - Szenenrotation
const sceneMatrix = mat4.create();

const sceneRotation = {
    x: 0.0,
    y: 0.0,
    step: 5 * Math.PI / 180
};
// END EA7 - Szenenrotation

// START EA7 - View- und Projektionsmatrix
function updateCamera() {
    const eye = [
        camera.baseEye[0] + camera.x,
        camera.baseEye[1] + camera.y,
        camera.baseEye[2]
    ];

    const center = [
        camera.x,
        camera.y,
        0
    ];

    mat4.lookAt(viewMatrix, eye, center, camera.up);

    mat4.perspective(
        projectionMatrix,
        Math.PI / 4,
        gl.drawingBufferWidth / gl.drawingBufferHeight,
        near,
        far
    );
}
// END EA7 - View- und Projektionsmatrix

// START EA7 - Anzeige der Kamera- und Szenenwerte
function updateCameraStatus() {
    const rotationX =
        sceneRotation.x * 180 / Math.PI;

    const rotationY =
        sceneRotation.y * 180 / Math.PI;

    document.getElementById("cameraStatus").textContent =
        "Kameraverschiebung – X: " + camera.x.toFixed(1) +
        " | Y: " + camera.y.toFixed(1) +
        " | Szenenrotation – X: " + rotationX.toFixed(1) + "°" +
        " | Y: " + rotationY.toFixed(1) + "°";
}
// END EA7 - Anzeige der Kamera- und Szenenwerte
// END EA6 - Kamera

// START EA7 - Zeichnen der Geometrie ohne Beleuchtung
function drawMesh(mesh, matrix, mode = gl.TRIANGLES) {
    gl.uniformMatrix4fv(uModel, false, matrix);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);

    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(
        aPosition, 3, gl.FLOAT, false, 24, 0
    );

    gl.drawArrays(mode, 0, mesh.count);
}
// END EA7 - Zeichnen der Geometrie ohne Beleuchtung

// START EA7 - Rendering mit interaktiver Szenenrotation
function render() {
    gl.viewport(
        0, 0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight
    );

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    updateCamera();

    gl.uniformMatrix4fv(uProjection, false, projectionMatrix);
    gl.uniformMatrix4fv(uView, false, viewMatrix);

    // Clipping-Ebenen an Shader uebergeben.
    gl.uniform1f(uNear, near);
    gl.uniform1f(uFar, far);

    // Gemeinsame Rotation der gesamten Szene.
    mat4.identity(sceneMatrix);
    mat4.rotateY(sceneMatrix, sceneMatrix, sceneRotation.y);
    mat4.rotateX(sceneMatrix, sceneMatrix, sceneRotation.x);

    // Gitterebene.
    mat4.copy(modelMatrix, sceneMatrix);
    drawMesh(grid, modelMatrix, gl.LINES);

    // Grundkoerper 1: Torus.
    mat4.copy(modelMatrix, sceneMatrix);
    mat4.rotateY(modelMatrix, modelMatrix, -0.55);
    mat4.rotateX(modelMatrix, modelMatrix, 0.25);

    drawMesh(torus, modelMatrix);

    // Grundkoerper 2: Kegel.
    mat4.copy(modelMatrix, sceneMatrix);
    mat4.translate(modelMatrix, modelMatrix, [0.48, 0.12, -0.35]);

    drawMesh(cone, modelMatrix);

    // Grundkoerper 3: Kugel.
    mat4.copy(modelMatrix, sceneMatrix);
    mat4.translate(modelMatrix, modelMatrix, [-0.52, -0.30, 0.48]);

    drawMesh(sphere, modelMatrix);
}
// END EA7 - Rendering mit interaktiver Szenenrotation

// START EA7 - Kamerasteuerung und Szenenrotation
window.addEventListener("keydown", function(event) {
    const key = event.key.toLowerCase();

    switch (key) {
        // START EA7 - Begrenzte Kamerabewegung
        case "w":
            camera.y = Math.min(camera.y + camera.step, camera.maxY);
            break;

        case "s":
            camera.y = Math.max(camera.y - camera.step, -camera.maxY);
            break;

        case "a":
            camera.x = Math.max(camera.x - camera.step, -camera.maxX);
            break;

        case "d":
            camera.x = Math.min(camera.x + camera.step, camera.maxX);
            break;
        // END EA7 - Begrenzte Kamerabewegung

        // Rotation der gesamten Szene.
        case "arrowleft":
            sceneRotation.y -= sceneRotation.step;
            break;

        case "arrowright":
            sceneRotation.y += sceneRotation.step;
            break;

        case "arrowup":
            sceneRotation.x -= sceneRotation.step;
            break;

        case "arrowdown":
            sceneRotation.x += sceneRotation.step;
            break;
        
        // START EA7 - Kamera und Szenenrotation zuruecksetzen
        case "r":
            camera.x = 0.0;
            camera.y = 0.0;
            sceneRotation.x = 0.0;
            sceneRotation.y = 0.0;
            break;
        // END EA7 - Reset

        default:
            return;
    }

    event.preventDefault();

    updateCameraStatus();
    render();
});
// END EA7 - Kamerasteuerung und Szenenrotation

// START EA7 - Programmstart
updateCameraStatus();
render();

console.log("EA7: WebGL-Szene mit Kugel, Torus und Kegel gestartet.");
// END EA7 - Programmstart
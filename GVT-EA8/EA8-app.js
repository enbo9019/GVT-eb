"use strict";

// GVT - Einsendeaufgabe 8: Lichter auf einer Kreisbahn mit Toon Shading
// Grundlage: BEL-02, BEL-03 und BEL-04; eigene EA5 bis EA7.

// START EA8 - WebGL und Shader
const canvas = document.getElementById("glCanvas");
const gl = canvas.getContext("webgl", { antialias: true });
if (!gl) throw new Error("WebGL konnte nicht initialisiert werden.");
gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.clearColor(0.06, 0.08, 0.14, 1.0);

// Weltkoordinaten: Beleuchtung und Kamera liegen im gleichen System.
const vertexShaderSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform vec3 uTranslation;
    uniform float uScale;
    varying vec3 vPosition;
    varying vec3 vNormal;

    void main() {
        vPosition = aPosition * uScale + uTranslation;
        // Ausschließlich uniforme positive Skalierung und Translation.
        vNormal = aNormal;
        gl_Position = uProjection * uView * vec4(vPosition, 1.0);
    }
`;

const fragmentShaderSource = `
    precision mediump float;
    varying vec3 vPosition;
    varying vec3 vNormal;
    struct PhongMaterial {
        vec3 ka;
        vec3 kd;
        vec3 ks;
        float ke;
    };
    struct LightSource {
        vec3 position;
        vec3 color;
    };
    uniform PhongMaterial material;
    uniform LightSource light[2];
    uniform vec3 ambientLight;
    uniform vec3 uEye;
    uniform bool uToon;
    uniform bool uUnlit;
    uniform vec3 uFlatColor;

    // START EA8 - Toon-Shading im Fragment-Shader
    // Vier diskrete diffuse Helligkeitsstufen statt eines Verlaufs.
    float toonDiffuse(float sn) {
        if (sn <= 0.0) return 0.0;
        if (sn < 0.30) return 0.20;
        if (sn < 0.65) return 0.50;
        return 1.0;
    }

    vec3 phong(vec3 p, vec3 n, vec3 v, LightSource l) {
        vec3 s = normalize(l.position - p);
        vec3 r = reflect(-s, n);
        float sn = max(dot(s, n), 0.0);
        float rv = max(dot(r, v), 0.0);
        float spec = sn > 0.0 ? pow(rv, material.ke) : 0.0;
        if (uToon) {
            sn = toonDiffuse(sn);
            spec = step(0.45, spec);
        }
        return material.kd * l.color * sn
             + material.ks * l.color * spec;
    }
    // END EA8 - Toon-Shading im Fragment-Shader

    void main() {
        // Lichtmarker und Kreisbahn werden ohne Beleuchtung gezeichnet.
        if (uUnlit) {
            gl_FragColor = vec4(uFlatColor, 1.0);
            return;
        }
        vec3 n = normalize(vNormal);
        vec3 v = normalize(uEye - vPosition);
        vec3 result = material.ka * ambientLight;
        for (int j = 0; j < 2; j++) {
            result += phong(vPosition, n, v, light[j]);
        }
        gl_FragColor = vec4(clamp(result, 0.0, 1.0), 1.0);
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
const uniforms = {};
for (const name of ["uProjection", "uView", "uTranslation", "uScale", "uEye",
    "uToon", "uUnlit", "uFlatColor", "ambientLight", "material.ka", "material.kd",
    "material.ks", "material.ke", "light[0].position", "light[0].color",
    "light[1].position", "light[1].color"]) {
    uniforms[name] = gl.getUniformLocation(program, name);
}
// END EA8 - WebGL und Shader

// Geometrie aus EA5/EA6/EA7 übernommen; Kugelradius angepasst.
// START EA8 - Geometrie für BEL-03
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

const sphereRadius = 0.5;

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


function createPlaneData() {
    const data = [];
    const n = [0, 1, 0];
    const size = 3.8;
    const a = makeVertex([-size, 0, -size], n);
    const b = makeVertex([-size, 0, size], n);
    const c = makeVertex([size, 0, size], n);
    const d = makeVertex([size, 0, -size], n);
    addTriangle(data, a, b, c);
    addTriangle(data, a, c, d);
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
const plane = createMesh(createPlaneData());
// END EA8 - Geometrie für BEL-03

// START EA8 - Materialien gemäß BEL-03
function createPhongMaterial(color, specular = [0.26, 0.26, 0.26]) {
    return { ka: color, kd: color, ks: specular, ke: 24.0 };
}
const models = [
    { mesh: plane, position: [0, 0, 0], scale: 1,
      material: createPhongMaterial([0.60, 0.60, 0.60], [0, 0, 0]) },
    { mesh: torus, position: [0, 0.91, 0], scale: 0.71,
      material: createPhongMaterial([0.95, 0.13, 0.15]) },
    { mesh: sphere, position: [-1.25, 0.5, 0], scale: 1,
      material: createPhongMaterial([0.12, 0.82, 0.33]) },
    { mesh: sphere, position: [1.25, 0.5, 0], scale: 1,
      material: createPhongMaterial([0.15, 0.39, 0.97]) }
];
// END EA8 - Materialien gemäß BEL-03

// START EA8 - Zwei synchron bewegte Lichtquellen im Weltkoordinatensystem
const lightOrbit = { radius: 3.05, height: 1.65, angle: Math.PI / 4,
    step: Math.PI / 12 };
const illumination = {
    ambientLight: [0.28, 0.28, 0.28],
    light: [
        { position: [0, 0, 0], color: [0.82, 0.82, 0.82] },
        { position: [0, 0, 0], color: [0.62, 0.62, 0.62] }
    ]
};
function orbitPosition(angle) {
    return [lightOrbit.radius * Math.cos(angle), lightOrbit.height,
            lightOrbit.radius * Math.sin(angle)];
}
function updateLights() {
    for (let i = 0; i < 2; i++) {
        const light = illumination.light[i];
        light.position = orbitPosition(lightOrbit.angle + i * Math.PI);
        gl.uniform3fv(uniforms[`light[${i}].position`], light.position);
        gl.uniform3fv(uniforms[`light[${i}].color`], light.color);
    }
    gl.uniform3fv(uniforms.ambientLight, illumination.ambientLight);
}
function createOrbitData() {
    const data = [];
    for (let i = 0; i < 128; i++) {
        addVertex(data, orbitPosition(i * 2 * Math.PI / 128), [0, 1, 0]);
    }
    return data;
}
const orbit = createMesh(createOrbitData());
let toonEnabled = false;
let markersEnabled = true;
// END EA8 - Zwei synchron bewegte Lichtquellen im Weltkoordinatensystem

// START EA8 - Kamera und Projektionsmatrix ohne externe Bibliothek
const camera = { angle: 0.25, height: 4.5, radius: 8.9 };
function normalize(v) {
    const len = Math.hypot(...v);
    return v.map(x => x / len);
}
function subtract(a, b) { return a.map((v, i) => v - b[i]); }
function dot(a, b) { return a.reduce((sum, v, i) => sum + v * b[i], 0); }
function cross(a, b) {
    return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
function lookAt(eye, center, up) {
    const z = normalize(subtract(eye, center));
    const x = normalize(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([
        x[0], y[0], z[0], 0, x[1], y[1], z[1], 0,
        x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
    ]);
}
function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    return new Float32Array([
        f/aspect, 0, 0, 0, 0, f, 0, 0, 0, 0,
        (far+near)/(near-far), -1, 0, 0, 2*far*near/(near-far), 0
    ]);
}
function updateCamera() {
    const eye = [camera.radius * Math.sin(camera.angle), camera.height,
                 camera.radius * Math.cos(camera.angle)];
    gl.uniform3fv(uniforms.uEye, eye);
    gl.uniformMatrix4fv(uniforms.uView, false, lookAt(eye, [0, 0.65, 0], [0, 1, 0]));
    gl.uniformMatrix4fv(uniforms.uProjection, false,
        perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 50));
}
// END EA8 - Kamera und Projektionsmatrix ohne externe Bibliothek

// START EA8 - Rendering und sichtbare Lichtmarker
function drawMesh(mesh, position, scale, mode = gl.TRIANGLES) {
    gl.uniform3fv(uniforms.uTranslation, position);
    gl.uniform1f(uniforms.uScale, scale);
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
    updateLights();
    gl.uniform1i(uniforms.uToon, toonEnabled ? 1 : 0);
    gl.uniform1i(uniforms.uUnlit, 0);
    for (const model of models) {
        for (const k of ["ka", "kd", "ks"]) {
            gl.uniform3fv(uniforms[`material.${k}`], model.material[k]);
        }
        gl.uniform1f(uniforms["material.ke"], model.material.ke);
        drawMesh(model.mesh, model.position, model.scale);
    }
    if (markersEnabled) {
        gl.uniform1i(uniforms.uUnlit, 1);
        gl.uniform3fv(uniforms.uFlatColor, [0.39, 0.49, 0.61]);
        drawMesh(orbit, [0, 0, 0], 1, gl.LINE_LOOP);
        for (let i = 0; i < 2; i++) {
            // Markerfarben dienen nur der Unterscheidung; beide Lichter sind weiß.
            gl.uniform3fv(uniforms.uFlatColor, i === 0 ? [1, 0.88, 0.30] : [0.72, 0.90, 1]);
            drawMesh(sphere, illumination.light[i].position, 0.27);
        }
    }
    const angle = ((Math.round(lightOrbit.angle * 180 / Math.PI) % 360) + 360) % 360;
    document.getElementById("lightStatus").textContent = `Licht 1: ${angle}° | Licht 2: ${(angle+180)%360}°`;
    document.getElementById("shaderStatus").textContent = toonEnabled ? "Toon Shading" : "Phong Shading";
    document.getElementById("toonButton").setAttribute("aria-pressed", String(toonEnabled));
    document.getElementById("markerButton").setAttribute("aria-pressed", String(markersEnabled));
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error("WebGL-Fehler: " + error);
}
// END EA8 - Rendering und sichtbare Lichtmarker

// START EA8 - Interaktion
function stepLights() {
    lightOrbit.angle = (lightOrbit.angle + lightOrbit.step) % (2 * Math.PI);
    render();
}
function toggleToon() { toonEnabled = !toonEnabled; render(); }
function toggleMarkers() { markersEnabled = !markersEnabled; render(); }
function reset() {
    lightOrbit.angle = Math.PI / 4;
    camera.angle = 0.25;
    camera.height = 4.5;
    toonEnabled = false;
    markersEnabled = true;
    render();
}
function moveCamera(key) {
    if (key === "ArrowLeft") camera.angle -= Math.PI / 18;
    if (key === "ArrowRight") camera.angle += Math.PI / 18;
    if (key === "ArrowUp") camera.height = Math.min(7, camera.height + 0.35);
    if (key === "ArrowDown") camera.height = Math.max(1.6, camera.height - 0.35);
    render();
}
window.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === "l") stepLights();
    else if (key === "t") toggleToon();
    else if (key === "m") toggleMarkers();
    else if (key === "r") reset();
    else if (event.key.startsWith("Arrow")) {
        event.preventDefault();
        moveCamera(event.key);
    }
});
document.getElementById("lightButton").addEventListener("click", stepLights);
document.getElementById("toonButton").addEventListener("click", toggleToon);
document.getElementById("markerButton").addEventListener("click", toggleMarkers);
document.getElementById("resetButton").addEventListener("click", reset);
render();
// END EA8 - Interaktion

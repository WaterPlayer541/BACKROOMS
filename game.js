
import * as THREE from 'three';

// ============================================
// THE BACKROOMS v0.2
// ============================================

const SIZE = 25;
const WIDTH = SIZE * 2 + 1;
const TILE = 2.5;
const WALL_HEIGHT = 5;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9b8b45);
scene.fog = new THREE.Fog(0x9b8b45, 25, 115);

const camera = new THREE.PerspectiveCamera(
    75, innerWidth / innerHeight, 0.1, 180
);

const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance"
});

renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.touchAction = "none";

document.getElementById("game").appendChild(renderer.domElement);

// ============================================
// LIGHTING
// ============================================

scene.add(new THREE.AmbientLight(0xffe6a1, 0.75));

const flashlight = new THREE.SpotLight(
    0xffefc0, 7, 28, Math.PI / 5, 0.5, 1
);

camera.add(flashlight);
camera.add(flashlight.target);
scene.add(camera);

flashlight.target.position.set(0, 0, -1);

const ceilingLight = new THREE.PointLight(
    0xffe7a5, 1.4, 18
);
scene.add(ceilingLight);

// ============================================
// MAZE
// ============================================

const maze = Array.from(
    { length: WIDTH },
    () => Array(WIDTH).fill(1)
);

function generateMaze() {
    const stack = [[0, 0]];
    const visited = new Set(["0,0"]);

    maze[1][1] = 0;

    while (stack.length) {
        const [x, z] = stack[stack.length - 1];

        const directions = [
            [0, -1], [0, 1],
            [-1, 0], [1, 0]
        ].sort(() => Math.random() - 0.5);

        let found = false;

        for (const [dx, dz] of directions) {
            const nx = x + dx;
            const nz = z + dz;
            const key = `${nx},${nz}`;

            if (
                nx >= 0 && nx < SIZE &&
                nz >= 0 && nz < SIZE &&
                !visited.has(key)
            ) {
                visited.add(key);

                maze[1 + nz * 2][1 + nx * 2] = 0;
                maze[1 + z * 2 + dz][1 + x * 2 + dx] = 0;

                stack.push([nx, nz]);
                found = true;
                break;
            }
        }

        if (!found) stack.pop();
    }
}

generateMaze();

// ============================================
// COORDINATES
// ============================================

function worldX(x) {
    return (x - WIDTH / 2 + 0.5) * TILE;
}

function worldZ(z) {
    return (z - WIDTH / 2 + 0.5) * TILE;
}

function gridX(x) {
    return Math.floor(x / TILE + WIDTH / 2);
}

function gridZ(z) {
    return Math.floor(z / TILE + WIDTH / 2);
}

function isWall(x, z) {
    const mx = gridX(x);
    const mz = gridZ(z);

    if (
        mx < 0 || mz < 0 ||
        mx >= WIDTH || mz >= WIDTH
    ) return true;

    return maze[mz][mx] === 1;
}

// ============================================
// TEXTURES
// ============================================

function createTexture(color) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;

    const ctx = c.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 128, 128);

    for (let i = 0; i < 2500; i++) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
        ctx.fillRect(
            Math.random() * 128,
            Math.random() * 128,
            1 + Math.random() * 3,
            1 + Math.random() * 3
        );
    }

    const texture = new THREE.CanvasTexture(c);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
}

const wallMat = new THREE.MeshStandardMaterial({
    map: createTexture("#b9a44f"),
    roughness: 1
});

const floorMat = new THREE.MeshStandardMaterial({
    map: createTexture("#79715d"),
    roughness: 1
});

const ceilingMat = new THREE.MeshStandardMaterial({
    map: createTexture("#aaa17d"),
    roughness: 1
});

// ============================================
// BUILD WORLD
// ============================================

const wallGeo = new THREE.BoxGeometry(
    TILE, WALL_HEIGHT, TILE
);

const floorGeo = new THREE.PlaneGeometry(TILE, TILE);

const ceilingGeo = new THREE.PlaneGeometry(TILE, TILE);

for (let z = 0; z < WIDTH; z++) {
    for (let x = 0; x < WIDTH; x++) {
        const wx = worldX(x);
        const wz = worldZ(z);

        if (maze[z][x] === 1) {
            const wall = new THREE.Mesh(wallGeo, wallMat);
            wall.position.set(wx, WALL_HEIGHT / 2, wz);
            scene.add(wall);
        } else {
            const floor = new THREE.Mesh(floorGeo, floorMat);
            floor.rotation.x = -Math.PI / 2;
            floor.position.set(wx, 0, wz);
            scene.add(floor);

            const ceiling = new THREE.Mesh(
                ceilingGeo, ceilingMat
            );

            ceiling.rotation.x = Math.PI / 2;
            ceiling.position.set(wx, WALL_HEIGHT, wz);
            scene.add(ceiling);

            if (Math.random() < 0.12) {
                const panel = new THREE.Mesh(
                    new THREE.BoxGeometry(1.5, 0.12, 1.5),
                    new THREE.MeshBasicMaterial({
                        color: 0xffedb5
                    })
                );

                panel.position.set(wx, WALL_HEIGHT - 0.08, wz);
                scene.add(panel);
            }
        }
    }
}

// ============================================
// PLAYER
// ============================================

const player = {
    x: worldX(1),
    z: worldZ(1),
    speed: 5,
    radius: 0.55
};

let yaw = 0;
let pitch = 0;
let started = false;
let escaped = false;
let flashlightOn = true;

camera.position.set(player.x, 1.75, player.z);

function canMove(x, z) {
    const r = player.radius;

    return (
        !isWall(x - r, z - r) &&
        !isWall(x + r, z - r) &&
        !isWall(x - r, z + r) &&
        !isWall(x + r, z + r)
    );
}

// ============================================
// EXIT
// ============================================

const exitX = WIDTH - 2;
const exitZ = WIDTH - 2;

const exit = new THREE.Group();

const frame = new THREE.Mesh(
    new THREE.BoxGeometry(2, 3.6, 0.3),
    new THREE.MeshBasicMaterial({ color: 0x26ff70 })
);

frame.position.y = 1.8;
exit.add(frame);

const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 3.2, 0.4),
    new THREE.MeshBasicMaterial({ color: 0x073c20 })
);

door.position.set(0, 1.6, 0.15);
exit.add(door);

const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.3, 0.7),
    new THREE.MeshBasicMaterial({ color: 0x00ff55 })
);

beacon.position.y = 4;
exit.add(beacon);

const exitLight = new THREE.PointLight(0x00ff55, 5, 22);
exitLight.position.y = 2;
exit.add(exitLight);

exit.position.set(worldX(exitX), 0, worldZ(exitZ));
scene.add(exit);

// ============================================
// MONSTER
// ============================================

const monster = new THREE.Group();

const darkMat = new THREE.MeshBasicMaterial({
    color: 0x080606
});

const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.2, 0.75),
    darkMat
);

body.position.y = 1.2;
monster.add(body);

const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.8, 0.8),
    darkMat
);

head.position.y = 2.7;
monster.add(head);

const eyeMat = new THREE.MeshBasicMaterial({
    color: 0xff0000
});

for (const x of [-0.2, 0.2]) {
    const eye = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 0.06),
        eyeMat
    );

    eye.position.set(x, 2.8, -0.42);
    monster.add(eye);
}

monster.position.set(
    worldX(9),
    0,
    worldZ(9)
);

scene.add(monster);

// ============================================
// MONSTER PATHFINDING
// ============================================

let monsterPath = [];
let pathTimer = 0;

function findPath(sx, sz, tx, tz) {
    const queue = [[sx, sz]];
    const parents = new Map();

    const key = (x, z) => `${x},${z}`;

    parents.set(key(sx, sz), null);

    const directions = [
        [0, -1], [0, 1],
        [-1, 0], [1, 0]
    ];

    let found = false;

    while (queue.length) {
        const [x, z] = queue.shift();

        if (x === tx && z === tz) {
            found = true;
            break;
        }

        for (const [dx, dz] of directions) {
            const nx = x + dx;
            const nz = z + dz;
            const k = key(nx, nz);

            if (
                nx < 0 || nz < 0 ||
                nx >= WIDTH || nz >= WIDTH ||
                maze[nz][nx] === 1 ||
                parents.has(k)
            ) continue;

            parents.set(k, key(x, z));
            queue.push([nx, nz]);
        }
    }

    if (!found) return [];

    const path = [];
    let current = key(tx, tz);

    while (current !== null) {
        const [x, z] = current.split(",").map(Number);
        path.unshift([x, z]);
        current = parents.get(current);
    }

    return path;
}

function updateMonster(delta) {
    pathTimer -= delta;

    const mx = gridX(monster.position.x);
    const mz = gridZ(monster.position.z);

    const px = gridX(player.x);
    const pz = gridZ(player.z);

    if (pathTimer <= 0) {
        monsterPath = findPath(mx, mz, px, pz);
        pathTimer = 0.3;
    }

    if (monsterPath.length > 1) {
        const [nextX, nextZ] = monsterPath[1];

        const tx = worldX(nextX);
        const tz = worldZ(nextZ);

        const dx = tx - monster.position.x;
        const dz = tz - monster.position.z;

        const distance = Math.hypot(dx, dz);

        if (distance > 0.05) {
            const speed = 3.2;

            monster.position.x +=
                dx / distance * Math.min(speed * delta, distance);

            monster.position.z +=
                dz / distance * Math.min(speed * delta, distance);
        }

        monster.lookAt(player.x, 1, player.z);
    }

    const distance = Math.hypot(
        player.x - monster.position.x,
        player.z - monster.position.z
    );

    const signal = document.getElementById("monsterStatus");

    if (distance < 14) {
        signal.textContent = "SIGNAL: NEAR";
        signal.style.color = "#ff6666";

        document.getElementById("message").textContent =
            "SOMETHING IS FOLLOWING YOU...";
    } else {
        signal.textContent = "SIGNAL: CLEAR";
        signal.style.color = "#a7d68a";

        document.getElementById("message").textContent = "";
    }

    if (distance < 1.5) {
        escaped = true;

        document.getElementById("ending").style.display = "flex";
        document.getElementById("endingTitle").textContent = "IT FOUND YOU";
        document.getElementById("endingText").textContent =
            "You didn't escape Level 0.";

        document.exitPointerLock?.();
    }
}

// ============================================
// JOYSTICK
// ============================================

const joystick = document.getElementById("joystick");
const stick = document.getElementById("stick");

let moveX = 0;
let moveY = 0;
let joyID = null;

function resetStick() {
    moveX = 0;
    moveY = 0;
    stick.style.left = "32px";
    stick.style.top = "32px";
}

joystick.addEventListener("pointerdown", e => {
    joyID = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
});

joystick.addEventListener("pointermove", e => {
    if (e.pointerId !== joyID) return;

    const rect = joystick.getBoundingClientRect();

    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);

    const max = 38;
    const length = Math.hypot(dx, dy);

    if (length > max) {
        dx = dx / length * max;
        dy = dy / length * max;
    }

    moveX = dx / max;
    moveY = dy / max;

    stick.style.left = `${32 + dx}px`;
    stick.style.top = `${32 + dy}px`;
});

function endJoystick(e) {
    if (e.pointerId !== joyID) return;

    joyID = null;
    resetStick();
}

joystick.addEventListener("pointerup", endJoystick);
joystick.addEventListener("pointercancel", endJoystick);

// ============================================
// CAMERA LOOK
// ============================================

let lookID = null;
let lastX = 0;
let lastY = 0;

renderer.domElement.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch" || !started || escaped) return;

    lookID = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
});

renderer.domElement.addEventListener("pointermove", e => {
    if (e.pointerId !== lookID) return;

    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;

    yaw -= dx * 0.006;
    pitch -= dy * 0.004;

    pitch = THREE.MathUtils.clamp(pitch, -1, 1);

    lastX = e.clientX;
    lastY = e.clientY;
});

function endLook(e) {
    if (e.pointerId === lookID) lookID = null;
}

renderer.domElement.addEventListener("pointerup", endLook);
renderer.domElement.addEventListener("pointercancel", endLook);

// Desktop mouse
renderer.domElement.addEventListener("click", () => {
    if (started && !escaped) {
        renderer.domElement.requestPointerLock?.();
    }
});

document.addEventListener("mousemove", e => {
    if (document.pointerLockElement === renderer.domElement) {
        yaw -= e.movementX * 0.002;
        pitch -= e.movementY * 0.002;
        pitch = THREE.MathUtils.clamp(pitch, -1, 1);
    }
});

// ============================================
// KEYBOARD
// ============================================

const keys = {};

document.addEventListener("keydown", e => {
    keys[e.code] = true;

    if (e.code === "KeyF" && started) {
        toggleFlashlight();
    }
});

document.addEventListener("keyup", e => {
    keys[e.code] = false;
});

// ============================================
// FLASHLIGHT
// ============================================

function toggleFlashlight() {
    flashlightOn = !flashlightOn;
    flashlight.intensity = flashlightOn ? 7 : 0;

    document.getElementById("status").textContent =
        flashlightOn ? "FLASHLIGHT: ON" : "FLASHLIGHT: OFF";
}

document.getElementById("flashButton")
    .addEventListener("click", toggleFlashlight);

// ============================================
// START GAME
// ============================================

document.getElementById("startButton")
    .addEventListener("click", () => {
        started = true;

        document.getElementById("intro").style.display = "none";
        document.getElementById("hud").style.display = "block";

        if (!("ontouchstart" in window)) {
            renderer.domElement.requestPointerLock?.();
        }
    });

// ============================================
// MAIN LOOP
// ============================================

const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);

    if (started && !escaped) {
        let forward = moveY;
        let sideways = moveX;

        if (keys["KeyW"] || keys["ArrowUp"]) forward += 1;
        if (keys["KeyS"] || keys["ArrowDown"]) forward -= 1;
        if (keys["KeyA"] || keys["ArrowLeft"]) sideways -= 1;
        if (keys["KeyD"] || keys["ArrowRight"]) sideways += 1;

        const length = Math.hypot(forward, sideways);

        if (length > 1) {
            forward /= length;
            sideways /= length;
        }

        const fx = -Math.sin(yaw);
        const fz = -Math.cos(yaw);

        const rx = Math.cos(yaw);
        const rz = -Math.sin(yaw);

        const speed = player.speed * delta;

        const nx = player.x +
            (fx * forward + rx * sideways) * speed;

        const nz = player.z +
            (fz * forward + rz * sideways) * speed;

        if (canMove(nx, player.z)) player.x = nx;
        if (canMove(player.x, nz)) player.z = nz;

        camera.position.set(player.x, 1.75, player.z);

        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        ceilingLight.position.set(
            player.x + 2,
            WALL_HEIGHT - 0.4,
            player.z + 2
        );

        updateMonster(delta);

        const distanceToExit = Math.hypot(
            player.x - worldX(exitX),
            player.z - worldZ(exitZ)
        );

        if (distanceToExit < 2) {
            escaped = true;

            document.getElementById("ending").style.display = "flex";
            document.getElementById("endingTitle").textContent = "YOU ESCAPED";
            document.getElementById("endingText").textContent =
                "You made it out of Level 0.";

            document.exitPointerLock?.();
        }
    }

    beacon.rotation.y += delta * 0.8;

    renderer.render(scene, camera);
}

animate();

// ============================================
// RESIZE
// ============================================

window.addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
});

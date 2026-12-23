
import * as THREE from 'three';

// ======================================
// THE BACKROOMS - VERSION 0.1
// ======================================

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9b8c43);
scene.fog = new THREE.FogExp2(0x9b8c43, 0.045);

const camera = new THREE.PerspectiveCamera(
    75, window.innerWidth / window.innerHeight, 0.1, 100
);

const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance"
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(0.8);
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;

document.getElementById("game").appendChild(renderer.domElement);

// ======================================
// LIGHTING
// ======================================

scene.add(new THREE.AmbientLight(0xffe6a1, 0.65));

const flashlight = new THREE.SpotLight(
    0xfff2c5, 5, 18, Math.PI / 6, 0.5, 1
);

camera.add(flashlight);
camera.add(flashlight.target);
flashlight.position.set(0, 0, 0);
flashlight.target.position.set(0, 0, -1);
scene.add(camera);

const ceilingLight = new THREE.PointLight(0xffe5a0, 1.2, 12);
ceilingLight.position.set(0, 3.5, 0);
scene.add(ceilingLight);

// ======================================
// PROCEDURAL MAZE
// ======================================

const SIZE = 15;
const WIDTH = SIZE * 2 + 1;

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
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0]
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
                maze[1 + (z + nz) ][1 + (x + nx)] = 0;

                stack.push([nx, nz]);
                found = true;
                break;
            }
        }

        if (!found) stack.pop();
    }
}

generateMaze();

// ======================================
// TEXTURES
// ======================================

function makeTexture(base, noise, size = 128) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1800; i++) {
        const shade = Math.floor(Math.random() * noise);
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
        ctx.fillRect(
            Math.random() * size,
            Math.random() * size,
            shade / 3 + 1,
            shade / 3 + 1
        );
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

const wallTexture = makeTexture("#b9a44f", 20);
const floorTexture = makeTexture("#77705b", 15);
const ceilingTexture = makeTexture("#a49b79", 15);

const wallMaterial = new THREE.MeshStandardMaterial({
    map: wallTexture,
    roughness: 1
});

const floorMaterial = new THREE.MeshStandardMaterial({
    map: floorTexture,
    roughness: 1
});

const ceilingMaterial = new THREE.MeshStandardMaterial({
    map: ceilingTexture,
    roughness: 1
});

// ======================================
// WORLD
// ======================================

const wallGeometry = new THREE.BoxGeometry(1, 4, 1);
const floorGeometry = new THREE.PlaneGeometry(1, 1);
const ceilingGeometry = new THREE.PlaneGeometry(1, 1);

const wallMeshes = [];

for (let z = 0; z < WIDTH; z++) {
    for (let x = 0; x < WIDTH; x++) {

        const wx = x - WIDTH / 2;
        const wz = z - WIDTH / 2;

        if (maze[z][x] === 1) {
            const wall = new THREE.Mesh(
                wallGeometry,
                wallMaterial
            );

            wall.position.set(wx, 2, wz);
            scene.add(wall);
            wallMeshes.push(wall);
        } else {
            const floor = new THREE.Mesh(
                floorGeometry,
                floorMaterial
            );

            floor.rotation.x = -Math.PI / 2;
            floor.position.set(wx, 0, wz);
            scene.add(floor);

            const ceiling = new THREE.Mesh(
                ceilingGeometry,
                ceilingMaterial
            );

            ceiling.rotation.x = Math.PI / 2;
            ceiling.position.set(wx, 4, wz);
            scene.add(ceiling);

            // Fluorescent ceiling panels
            if ((x + z) % 4 === 0) {
                const panel = new THREE.Mesh(
                    new THREE.BoxGeometry(0.7, 0.06, 0.7),
                    new THREE.MeshBasicMaterial({
                        color: 0xffedac
                    })
                );

                panel.position.set(wx, 3.94, wz);
                scene.add(panel);
            }
        }
    }
}

// ======================================
// PLAYER
// ======================================

const player = {
    x: -WIDTH / 2 + 1,
    z: -WIDTH / 2 + 1,
    speed: 3.5,
    radius: 0.22
};

let yaw = 0;
let pitch = 0;
let flashlightOn = true;
let started = false;
let escaped = false;

camera.position.set(player.x, 1.65, player.z);

// ======================================
// COLLISION
// ======================================

function isWall(x, z) {
    const mx = Math.floor(x + WIDTH / 2 + 0.5);
    const mz = Math.floor(z + WIDTH / 2 + 0.5);

    if (
        mx < 0 || mz < 0 ||
        mx >= WIDTH || mz >= WIDTH
    ) return true;

    return maze[mz][mx] === 1;
}

function canMove(x, z) {
    const r = player.radius;

    return !(
        isWall(x - r, z - r) ||
        isWall(x + r, z - r) ||
        isWall(x - r, z + r) ||
        isWall(x + r, z + r)
    );
}

// ======================================
// EXIT
// ======================================

const exitX = WIDTH / 2 - 1;
const exitZ = WIDTH / 2 - 1;

const exit = new THREE.Group();

const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 2.2, 0.15),
    new THREE.MeshBasicMaterial({ color: 0x17472b })
);

door.position.y = 1.1;
exit.add(door);

const exitLight = new THREE.PointLight(0x22ff77, 2, 8);
exitLight.position.set(0, 2, 0);
exit.add(exitLight);

exit.position.set(exitX, 0, exitZ);
scene.add(exit);

// ======================================
// MONSTER
// ======================================

const monster = new THREE.Group();

const monsterMaterial = new THREE.MeshBasicMaterial({
    color: 0x090806
});

const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 1.7, 0.4),
    monsterMaterial
);
body.position.y = 1;

const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    monsterMaterial
);
head.position.y = 2;

monster.add(body, head);

// Eyes
const eyeMaterial = new THREE.MeshBasicMaterial({
    color: 0xff2525
});

for (const x of [-0.13, 0.13]) {
    const eye = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.07, 0.03),
        eyeMaterial
    );

    eye.position.set(x, 2.05, -0.26);
    monster.add(eye);
}

monster.position.set(
    -WIDTH / 2 + 3,
    0,
    -WIDTH / 2 + 3
);

scene.add(monster);

let monsterAwake = false;
let monsterTimer = 0;

// ======================================
// MOBILE CONTROLS
// ======================================

const joystick = document.getElementById("joystick");
const stick = document.getElementById("stick");

let moveX = 0;
let moveY = 0;
let joystickTouch = null;
let lookTouch = null;
let lastLookX = 0;
let lastLookY = 0;

function resetStick() {
    moveX = 0;
    moveY = 0;
    stick.style.left = "32px";
    stick.style.top = "32px";
}

joystick.addEventListener("pointerdown", e => {
    joystickTouch = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
});

joystick.addEventListener("pointermove", e => {
    if (e.pointerId !== joystickTouch) return;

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
    if (e.pointerId !== joystickTouch) return;
    joystickTouch = null;
    resetStick();
}

joystick.addEventListener("pointerup", endJoystick);
joystick.addEventListener("pointercancel", endJoystick);

// Swipe to look
renderer.domElement.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") {
        lookTouch = e.pointerId;
        lastLookX = e.clientX;
        lastLookY = e.clientY;
    }
});

renderer.domElement.addEventListener("pointermove", e => {
    if (e.pointerId !== lookTouch) return;

    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;

    yaw -= dx * 0.006;
    pitch -= dy * 0.004;

    pitch = THREE.MathUtils.clamp(
        pitch, -1.2, 1.2
    );

    lastLookX = e.clientX;
    lastLookY = e.clientY;
});

function endLook(e) {
    if (e.pointerId === lookTouch) lookTouch = null;
}

renderer.domElement.addEventListener("pointerup", endLook);
renderer.domElement.addEventListener("pointercancel", endLook);

// Desktop mouse
renderer.domElement.addEventListener("click", () => {
    if (started && !escaped && !("ontouchstart" in window)) {
        renderer.domElement.requestPointerLock();
    }
});

document.addEventListener("mousemove", e => {
    if (document.pointerLockElement === renderer.domElement) {
        yaw -= e.movementX * 0.002;
        pitch -= e.movementY * 0.002;
        pitch = THREE.MathUtils.clamp(pitch, -1.2, 1.2);
    }
});

// Keyboard
const keys = {};

document.addEventListener("keydown", e => {
    keys[e.code] = true;
});

document.addEventListener("keyup", e => {
    keys[e.code] = false;
});

// Flashlight
document.getElementById("flashButton")
    .addEventListener("click", toggleFlashlight);

function toggleFlashlight() {
    flashlightOn = !flashlightOn;
    flashlight.intensity = flashlightOn ? 5 : 0;

    document.getElementById("status").textContent =
        flashlightOn ? "FLASHLIGHT: ON" : "FLASHLIGHT: OFF";
}

// ======================================
// START GAME
// ======================================

document.getElementById("startButton").addEventListener("click", () => {
    started = true;
    document.getElementById("intro").style.display = "none";
    document.getElementById("hud").style.display = "block";

    if (!("ontouchstart" in window)) {
        renderer.domElement.requestPointerLock();
    }
});

// ======================================
// MONSTER AI
// ======================================

function updateMonster(delta) {
    monsterTimer += delta;

    if (monsterTimer > 20) {
        monsterAwake = true;
    }

    if (!monsterAwake) return;

    const dx = player.x - monster.position.x;
    const dz = player.z - monster.position.z;
    const distance = Math.hypot(dx, dz);

    if (distance > 0.01 && distance < 35) {
        const speed = 1.25;

        const nx = monster.position.x +
            dx / distance * speed * delta;

        const nz = monster.position.z +
            dz / distance * speed * delta;

        // Collision for monster
        if (!isWall(nx, monster.position.z)) {
            monster.position.x = nx;
        }

        if (!isWall(monster.position.x, nz)) {
            monster.position.z = nz;
        }

        monster.lookAt(player.x, 1, player.z);
    }

    // Flicker effect
    if (Math.random() < 0.015) {
        ceilingLight.intensity = Math.random() > 0.5 ? 0.1 : 1.2;
    }

    if (distance < 1.1) {
        document.getElementById("message").textContent =
            "IT FOUND YOU.";

        monsterAwake = false;
        monsterTimer = 0;

        monster.position.set(
            -WIDTH / 2 + 3,
            0,
            -WIDTH / 2 + 3
        );
    }
}

// ======================================
// GAME LOOP
// ======================================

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

        const speed = player.speed * delta;

        const directionX = -Math.sin(yaw);
        const directionZ = -Math.cos(yaw);

        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);

        const nx = player.x +
            (directionX * forward + rightX * sideways) * speed;

        const nz = player.z +
            (directionZ * forward + rightZ * sideways) * speed;

        if (canMove(nx, player.z)) player.x = nx;
        if (canMove(player.x, nz)) player.z = nz;

        camera.position.set(player.x, 1.65, player.z);

        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        updateMonster(delta);

        // Exit check
        const exitDistance = Math.hypot(
            player.x - exitX,
            player.z - exitZ
        );

        if (exitDistance < 1.3) {
            escaped = true;
            document.getElementById("ending").style.display = "flex";
            document.exitPointerLock?.();
        }
    }

    renderer.render(scene, camera);
}

animate();

// ======================================
// RESIZE
// ======================================

window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);
});

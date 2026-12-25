import * as THREE from "three";

export class ParkourPlayer {
  constructor(camera, world, platforms, mode) {
    this.camera = camera;
    this.world = world;
    this.platforms = platforms;
    this.mode = mode;
    this.index = 0;
    this.jumpT = 1;
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.onGround = true;
    this.keys = new Set();
    this.yaw = Math.PI;
    this.pitch = -0.06;
    this.landDip = 0;
    this.eye = 1.62;
    this.placeAt(0);
  }

  placeAt(index) {
    const p = this.platforms[index];
    this.index = index;
    this.pos.set(p.x, p.y, p.z);
    this.jumpT = 1;
    const ahead = this.platforms[Math.min(index + 3, this.platforms.length - 1)];
    this.yaw = Math.atan2(-(ahead.x - p.x), -(ahead.z - p.z));
    this.pitch = -0.06;
  }

  bindManual(canvas) {
    this.canvas = canvas;
    window.addEventListener("keydown", (e) => this.keys.add(e.code));
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    canvas.addEventListener("click", () => canvas.requestPointerLock());
    document.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch -= e.movementY * 0.0022;
      this.pitch = Math.max(-1.2, Math.min(1.0, this.pitch));
    });
  }

  update(dt) {
    if (this.mode === "auto") this.updateAuto(dt);
    else this.updateManual(dt);
    this.landDip = Math.max(0, this.landDip - dt * 2.8);
    this.camera.position.copy(this.pos);
    this.camera.position.y += this.eye - this.landDip;
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  updateAuto(dt) {
    if (this.index >= this.platforms.length - 1) {
      this.placeAt(0);
    }
    if (this.jumpT >= 1) {
      this.from.copy(this.pos);
      const next = this.platforms[this.index + 1];
      this.to.set(next.x, next.y, next.z);
      const dist = Math.hypot(this.to.x - this.from.x, this.to.z - this.from.z);
      this.jumpDuration = 0.36 + dist * 0.04;
      this.arc = 0.38 + Math.min(0.28, dist * 0.05);
      this.jumpT = 0;
    }

    this.jumpT += dt / this.jumpDuration;
    const t = Math.min(1, this.jumpT);
    this.pos.x = THREE.MathUtils.lerp(this.from.x, this.to.x, t);
    this.pos.z = THREE.MathUtils.lerp(this.from.z, this.to.z, t);
    this.pos.y = THREE.MathUtils.lerp(this.from.y, this.to.y, t) + Math.sin(Math.PI * t) * this.arc;

    const a = this.platforms[Math.min(this.index + 2, this.platforms.length - 1)];
    const b = this.platforms[Math.min(this.index + 4, this.platforms.length - 1)];
    const lookX = (a.x + b.x) * 0.5;
    const lookZ = (a.z + b.z) * 0.5;
    const targetYaw = Math.atan2(-(lookX - this.pos.x), -(lookZ - this.pos.z));
    this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.pow(0.0004, dt));
    this.pitch = THREE.MathUtils.lerp(this.pitch, -0.06, 10 * dt);

    if (t >= 1) {
      this.index += 1;
      this.landDip = 0.035;
      this.pos.set(this.to.x, this.to.y, this.to.z);
    }
  }

  updateManual(dt) {
    const speed = this.keys.has("ShiftLeft") ? 6.4 : 4.4;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3();
    if (this.keys.has("KeyW")) wish.add(forward);
    if (this.keys.has("KeyS")) wish.sub(forward);
    if (this.keys.has("KeyD")) wish.add(right);
    if (this.keys.has("KeyA")) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    this.velocity.x = wish.x;
    this.velocity.z = wish.z;
    this.velocity.y -= 28 * dt;
    if (this.onGround && this.keys.has("Space")) {
      this.velocity.y = 8.6;
      this.onGround = false;
    }

    this.moveAxis("x", this.velocity.x * dt);
    this.moveAxis("z", this.velocity.z * dt);
    this.moveAxis("y", this.velocity.y * dt);
  }

  moveAxis(axis, delta) {
    this.pos[axis] += delta;
    const radius = 0.3;
    const minY = this.pos.y;
    const maxY = this.pos.y + 1.7;
    const minX = this.pos.x - radius;
    const maxX = this.pos.x + radius;
    const minZ = this.pos.z - radius;
    const maxZ = this.pos.z + radius;
    const x0 = Math.floor(minX);
    const x1 = Math.floor(maxX);
    const y0 = Math.floor(minY);
    const y1 = Math.floor(maxY);
    const z0 = Math.floor(minZ);
    const z1 = Math.floor(maxZ);

    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (!this.world.solidAt(x, y, z)) continue;
          const bx0 = x;
          const bx1 = x + 1;
          const by0 = y;
          const by1 = y + 1;
          const bz0 = z;
          const bz1 = z + 1;
          if (maxX <= bx0 || minX >= bx1 || maxY <= by0 || minY >= by1 || maxZ <= bz0 || minZ >= bz1) {
            continue;
          }
          if (axis === "x") {
            this.pos.x = delta > 0 ? bx0 - radius : bx1 + radius;
          } else if (axis === "z") {
            this.pos.z = delta > 0 ? bz0 - radius : bz1 + radius;
          } else if (delta < 0) {
            this.pos.y = by1;
            this.velocity.y = 0;
            this.onGround = true;
          } else {
            this.pos.y = by0 - 1.7;
            this.velocity.y = 0;
          }
        }
      }
    }
    if (axis === "y" && delta < 0 && this.velocity.y < -1) this.onGround = false;
  }
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Load the browser scene with only the Phaser services these checks exercise.
const source = readFileSync(join(__dirname, '../js/GameScene.js'), 'utf8')
    .replace(/^import .*;\r?\n/, '')
    .replace('export class GameScene', 'class GameScene');
const Phaser = {
    Scene: class {},
    Math: { Between: (min, max) => (min + max) / 2 },
    Animations: { Events: { ANIMATION_COMPLETE: 'complete' } }
};
const GameScene = new Function('Phaser', 'W', 'H', 'GOD_MODE',
    source + '\nreturn GameScene;')(Phaser, 960, 540, true);

test('player shots hit visible satellites regardless of altitude', () => {
    const scene = new GameScene();
    const satellite = { active: true, altitude: 150 };
    const burst = { active: true, altitude: 20 };
    assert.equal(scene.playerBurstCanHitSatellite(burst, satellite), true);
    burst.active = false;
    assert.equal(scene.playerBurstCanHitSatellite(burst, satellite), false);
    burst.active = true;
    satellite.active = false;
    assert.equal(scene.playerBurstCanHitSatellite(burst, satellite), false);
});

test('enemy burst satellite hits require active objects at matching altitudes', () => {
    const scene = new GameScene();
    const satellite = { active: true, altitude: 80 };
    for (const altitude of [62, 80, 98]) {
        assert.equal(scene.burstCanHitSatellite({ active: true, altitude }, satellite), true);
    }
    for (const altitude of [61, 99, undefined]) {
        assert.equal(scene.burstCanHitSatellite({ active: true, altitude }, satellite), false);
    }
    assert.equal(scene.burstCanHitSatellite({ active: false, altitude: 80 }, satellite), false);
    satellite.active = false;
    assert.equal(scene.burstCanHitSatellite({ active: true, altitude: 80 }, satellite), false);
});

for (const [handler, expectedScore] of [['bulletHitEnemyShip', 500], ['enemyBurstHitSatellite', 0]]) {
    test(`${handler} destroys both objects and awards ${expectedScore} points`, () => {
        const scene = new GameScene();
        scene.score = 0;
        let animation;
        let onComplete;
        let explosionDestroyed = false;
        const explosion = {
            setScale() { return this; },
            setDepth() { return this; },
            once(event, callback) { onComplete = callback; },
            play(key) { animation = key; },
            destroy() { explosionDestroyed = true; }
        };
        scene.add = { sprite: () => explosion };
        const object = () => ({
            active: true, x: 200, y: 200, altitude: 80,
            destroy() { this.active = false; }
        });
        const burst = object();
        const satellite = object();
        scene[handler](burst, satellite);
        assert.equal(burst.active, false);
        assert.equal(satellite.active, false);
        assert.equal(scene.score, expectedScore);
        assert.equal(animation, 'explosion_1');
        onComplete();
        assert.equal(explosionDestroyed, true);
    });
}

test('boss triggers once at 80% of level three', () => {
    const scene = new GameScene();
    scene.player = { x: 320 };
    scene.backgrounds = [null, null, { x: 0, width: 1800, scaleX: 3 }];
    scene.bossMissiles = { getChildren: () => [] };
    scene.time = { now: 0 };
    let spawned = 0;
    scene.spawnBoss = () => { spawned += 1; scene.bossSpawned = true; };
    for (const progress of [0.79, 0.8, 0.85]) {
        scene.backgrounds[2].x = 320 - (110 + 1600 * progress - 900) * 3;
        assert(Math.abs(scene.getLevelThreeProgress() - progress) < 1e-10);
        scene.updateBoss();
        assert.equal(spawned, progress < 0.8 ? 0 : 1);
    }
});

test('boss missile cadence increases on successive loops with a lower bound', () => {
    const scene = new GameScene();
    scene.courseLoop = 0;
    const firstDelay = scene.bossFireDelay();
    scene.courseLoop = 1;
    assert(scene.bossFireDelay() < firstDelay);
    scene.courseLoop = 100;
    assert.equal(scene.bossFireDelay(), 650);
});

test('boss missiles aim at the player and expire', () => {
    const scene = new GameScene();
    scene.player = { x: 200, y: 400 };
    scene.altitude = 80;
    scene.time = { now: 1000 };
    const missile = {
        setScale() { return this; }, setDepth() { return this; },
        setVelocity(x, y) { this.vx = x; this.vy = y; }, setAngle() {}
    };
    scene.bossMissiles = { create: () => missile };
    scene.fireBossMissile({ x: 600, y: 200 });
    assert(missile.vx < 0 && missile.vy > 0);
    assert(Math.abs(missile.vx / missile.vy + 2) < 1e-10);
    assert(Math.abs(Math.hypot(missile.vx, missile.vy) - 230) < 1e-10);
    assert.equal(missile.altitude, 80);
    assert.equal(missile.expiresAt, 7000);
});

test('boss flashes frame one on hit and returns to frame zero', () => {
    const scene = new GameScene();
    scene.time = { now: 1000 };
    scene.player = { x: 200, y: 400 };
    scene.scale = { width: 960, height: 540 };
    scene.bossSpawned = true;
    scene.bossMissiles = { getChildren: () => [] };
    scene.getLevelThreeProgress = () => 0.85;
    const boss = {
        active: true, health: 8, x: 450, y: 275, altitude: 80, nextFireAt: 10000,
        setFrame(frame) { this.frame = frame; }, setVelocity() {},
        boss_shadow: { setPosition(x, y) { this.x = x; this.y = y; } }
    };
    scene.boss = boss;
    let destroyed = false;
    scene.bulletHitBoss({ destroy() { destroyed = true; } }, boss);
    assert(destroyed);
    assert.equal(boss.health, 7);
    assert.equal(boss.frame, 1);
    scene.updateBoss();
    assert.equal(boss.frame, 1);
    assert.equal(boss.boss_shadow.y, 355);
    scene.time.now = 1180;
    scene.updateBoss();
    assert.equal(boss.frame, 0);
});

test('fixed isometric bounds survive lateral movement, altitude changes, and edge holding', () => {
    Phaser.Math.Clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    Phaser.Math.Linear = (a, b, t) => a + (b - a) * t;
    Phaser.Input = { Keyboard: { JustDown: () => false } };
    for (const altitude of [20, 80, 160, 240]) {
        const scene = new GameScene();
        scene.altitude = altitude;
        scene.game = { loop: { delta: 100 } };
        const groundIsoY = 432 - (34.5 + 320) / 4;
        scene.player = { x: 240, y: groundIsoY + 120 - altitude, setFrame() {}, body: { updateFromGameObject() {} } };
        scene.shadow = { setScale() {}, setAngle() {} };
        scene.cursors = Object.fromEntries(['left', 'right', 'up', 'down'].map(key =>
            [key, { isDown: false, isUp: true }]));
        scene.keys = { Z: { isDown: false }, X: { isDown: false }, SPACE: {} };
        scene.walls = [];
        scene.getPlayerMapPosition = () => ({});
        const hold = direction => {
            for (const [key, state] of Object.entries(scene.cursors)) {
                state.isDown = key === direction;
                state.isUp = key !== direction;
            }
            for (let frame = 0; frame < 100; frame++) scene.updatePlayer();
        };
        const isoY = () => scene.player.y - scene.player.x / 2;
        hold('left');
        assert.equal(scene.player.x, 34.5);
        assert.equal(isoY(), groundIsoY - altitude);
        assert.equal(scene.altitude, altitude);
        hold('right');
        assert.equal(scene.player.x, 320);
        assert.equal(isoY(), groundIsoY - altitude);
        assert.equal(scene.altitude, altitude);
        hold('up');
        assert.equal(isoY(), scene.playerBounds.minIsoY);
        assert.equal(scene.altitude, 240);
        const groundAtRight = scene.shadow.y;
        hold('up');
        assert.equal(scene.shadow.y, groundAtRight, 'holding climb at the ceiling cannot move the shadow');
        hold('left');
        assert.equal(isoY(), scene.playerBounds.minIsoY);
        assert.equal(scene.shadow.y, groundAtRight - (320 - 34.5) / 2);
        hold('down');
        assert.equal(isoY(), scene.playerBounds.maxIsoY);
        assert.equal(scene.altitude, 20);
        const groundAtLeft = scene.shadow.y;
        hold('down');
        assert.equal(scene.shadow.y, groundAtLeft, 'holding descend at the floor cannot move the shadow');
        hold('right');
        assert.equal(isoY(), scene.playerBounds.maxIsoY);
        assert.equal(scene.shadow.y, groundAtRight);
        hold('up');
        assert.equal(isoY(), scene.playerBounds.minIsoY);
    }
});

test('horizontal range and spawn center align with fortress middle lane and stay fixed while scrolling', () => {
    const scene = new GameScene();
    scene.background = { x: 2500, y: -700, width: 2265, height: 1245, scaleX: 3, scaleY: 3 };
    scene.centerPlayerRangeOnGround();
    const bounds = scene.playerBounds;
    const centerX = (bounds.minX + bounds.maxX) / 2;
    assert.equal(centerX, 402.5);
    assert.equal(bounds.maxX - bounds.minX, 285.5);
    assert.equal(bounds.maxIsoY - bounds.minIsoY, 220);
    scene.player = { x: centerX, y: 352 };
    scene.altitude = 80;
    assert(Math.abs(scene.getPlayerMapPosition().y - 3) < 1e-10);
    scene.background.x -= 100;
    scene.background.y += 50;
    assert(Math.abs(scene.getPlayerMapPosition().y - 3) < 1e-10);
    assert.equal(scene.playerBounds, bounds);
    assert(Object.isFrozen(bounds));
});

test('attract steering stays continuous across frame rates without bank-frame chatter', () => {
    const splashSource = readFileSync(join(__dirname, '../js/SplashScene.js'), 'utf8')
        .replace(/^import .*;\r?\n/gm, '')
        .replace('export class SplashScene', 'class SplashScene');
    const SplashScene = new Function('GameScene', 'Phaser', 'W', 'H',
        splashSource + '\nreturn SplashScene;')(GameScene, Phaser, 960, 540);
    for (const fps of [30, 60, 120]) {
        const scene = new SplashScene();
        scene.startedAt = 0;
        scene.time = { now: 10000 };
        scene.altitude = 160;
        scene.game = { loop: { delta: 1000 / fps } };
        const centerX = (scene.playerBounds.minX + scene.playerBounds.maxX) / 2;
        let frameChanges = 0;
        let lastFrame = 0;
        scene.player = {
            x: centerX, y: 272,
            setFrame(frame) { if (frame !== lastFrame) frameChanges++; lastFrame = frame; },
            body: { updateFromGameObject() {} }
        };
        scene.shadow = { setScale() {}, setAngle() {} };
        scene.walls = [];
        scene.keys = { SPACE: {} };
        scene.getPlayerMapPosition = () => ({});
        const groundIsoY = scene.player.y + scene.altitude - centerX / 2;
        for (let tick = 0; tick < fps * 20; tick++) {
            scene.time.now = 10000 + tick * 1000 / fps;
            const motion = scene.getPlayerMotion();
            if (tick > fps && tick < fps * 2) {
                assert(motion.vx > 10, 'steady lateral travel must not alternate between moving and stopping');
            }
            scene.updatePlayer();
            assert(scene.player.x >= scene.playerBounds.minX && scene.player.x <= scene.playerBounds.maxX);
            assert(scene.altitude >= 20 && scene.altitude <= 240);
            assert(Math.abs(scene.shadow.y - scene.shadow.x / 2 - groundIsoY) < 1e-8);
        }
        assert(frameChanges < 15, `only bank at turns, not every few frames (${fps} fps: ${frameChanges})`);
    }
});

test('wall objects share artwork outlines and stay aligned through scroll and recycling', () => {
    const scene = new GameScene();
    scene.background = { x: 2500, y: -700, width: 2265, height: 1245, scaleX: 3, scaleY: 3 };
    scene.textures = { get: () => ({ getSourceImage: () => ({}) }), exists: () => true };
    scene.add = { image: () => ({
        setOrigin() { return this; },
        setPosition(x, y) { this.x = x; this.y = y; return this; },
        setScale(x, y) { this.scaleX = x; this.scaleY = y; return this; },
        setDepth() { return this; }
    }) };
    scene.createWallOverlays();
    assert.equal(scene.walls, scene.wallOverlays);
    assert.equal(scene.walls.length, 4, 'one object per visible wall, not per map cell');
    for (const offset of [0, -500, 6000]) {
        scene.background.x = 2500 + offset;
        scene.background.y = -700 - offset / 2;
        scene.updateWallOverlay();
        for (const wall of scene.walls) {
            const points = scene.getWallScreenPoints(wall);
            wall.boundaryPoints.forEach((point, index) => {
                assert.equal(points[index].x, wall.image.x + point.x * wall.image.scaleX);
                assert.equal(points[index].y, wall.image.y + point.y * wall.image.scaleY);
            });
        }
    }
    // Rebuilding map enemies on a course loop must not replace traced walls.
    const walls = scene.walls;
    scene.cache = { text: { get: () => 'Ww...W' } };
    scene.createGroundEnemies();
    assert.equal(scene.walls, walls);
});

test('wall contact follows visible masonry rather than the old radar cell', () => {
    Phaser.Geom = { Rectangle: { Contains: (box, x, y) =>
        x >= box.left && x <= box.right && y >= box.top && y <= box.bottom } };
    const scene = new GameScene();
    scene.background = { x: 0, y: 0, width: 0, height: 0, scaleX: 3, scaleY: 3 };
    const wall = {
        sourceOrigin: { x: 929, y: 730 }, sourceScale: 1,
        boundaryPoints: [[0, 4], [9, 0], [72, 32], [72, 26], [86, 22], [106, 33], [76, 49], [0, 13]]
            .map(([x, y]) => ({ x, y }))
    };
    const box = (x, y) => ({ left: x * 3 - 1, right: x * 3 + 1, top: y * 3 - 1, bottom: y * 3 + 1 });
    assert(scene.wallIntersectsBounds(wall, box(950, 744)), 'masonry blocks ships and shots');
    assert(!scene.wallIntersectsBounds(wall, box(950, 730)), 'above the visible wall is clear');
    assert(!scene.wallIntersectsBounds(wall, box(950, 765)), 'ground below the wall is clear');
    assert(!scene.wallIntersectsBounds(wall, box(1005, 748)), 'the stepped top is not a bounding rectangle');
    scene.background.x = -120;
    scene.background.y = 60;
    const moved = box(950, 744);
    moved.left -= 120; moved.right -= 120; moved.top += 60; moved.bottom += 60;
    assert(scene.wallIntersectsBounds(wall, moved), 'contact follows the scrolling artwork');
});

test('zap streams follow walls at 480 pixels per second and expire offscreen', () => {
    const scene = new GameScene();
    scene.time = { now: 0 };
    scene.game = { loop: { delta: 1000 / 60 } };
    scene.backgrounds = [null, null, { x: -800, y: -2600, width: 0, height: 0, scaleX: 3, scaleY: 3 }];
    const shots = [];
    scene.zaps = {
        create(x, y, texture) {
            const shot = {
                x, y, texture, active: true,
                body: { moves: true, updateFromGameObject() {} },
                setScale() { return this; }, setDepth() { return this; },
                setAngle(angle) { this.angle = angle; return this; },
                setPosition(x, y) { this.x = x; this.y = y; return this; },
                getBounds() { return { left: this.x - 48, right: this.x + 48, top: this.y - 48, bottom: this.y + 48 }; },
                destroy() { this.active = false; shots.splice(shots.indexOf(this), 1); }
            };
            shots.push(shot);
            return shot;
        },
        getChildren: () => shots
    };
    scene.createZappers();
    assert.equal(scene.zappers.length, 8);
    assert.equal(scene.zappers.filter(zapper => zapper.kind === 'wall').length, 4);
    scene.updateZappers();
    assert.equal(shots.length, 0, 'initial firing delay');
    scene.time.now = 2000;
    scene.updateZappers();
    assert(shots.length > 0 && shots.length < 8, 'only visible emitters fire');
    const count = shots.length;
    const shot = shots[0];
    const origin = scene.backgroundToScreen(shot.sourcePoint, scene.backgrounds[2]);
    const dx = shot.x - origin.x;
    const dy = shot.y - origin.y;
    assert(Math.abs(dy - dx / 2) < 1e-10, 'segments move parallel to cross-course walls');
    assert(dx > 0 && dy > 0, 'fire inward across the course');
    assert(Math.abs(Math.hypot(dx, dy) - 480 / 60) < 1e-10);
    assert.equal(shot.texture, 'zap');
    assert.equal(shot.body.moves, false, 'physics must not integrate manual motion twice');
    scene.backgrounds[2].x -= 10;
    scene.backgrounds[2].y += 5;
    scene.updateZappers();
    assert.equal(shots.length, count, 'cooldown prevents firing every frame');
    assert(Math.abs(shot.x - (origin.x - 10 + dx * 2)) < 1e-10, 'segments share the scrolling emitter origin');
    assert(Math.abs(shot.y - (origin.y + 5 + dy * 2)) < 1e-10);
    for (let frame = 0; frame < 11; frame++) {
        scene.time.now += 1000 / 60;
        scene.updateZappers();
    }
    scene.time.now = 2200;
    scene.updateZappers();
    const next = shots.find(zap => zap !== shot && zap.sourcePoint.x === shot.sourcePoint.x);
    assert(next, 'emit another segment after 200ms');
    const spacing = Math.hypot(shot.x - next.x, shot.y - next.y);
    assert(spacing > 0 && spacing < 32 * 3 * Math.SQRT2, 'segments overlap into a connected stream');
    shots.forEach(zap => { zap.distance = 5000; });
    scene.updateZappers();
    assert.equal(shots.length, 0, 'all expired shots are removed even when destruction mutates the group');
});

test('zap contact removes the shot and uses the normal player crash handling', () => {
    const scene = new GameScene();
    let crashed = false;
    let destroyed = false;
    scene.crashPlayer = () => { crashed = true; };
    scene.zapHitPlayer({}, { destroy() { destroyed = true; } });
    assert(crashed && destroyed);
});

test('flying enemies wait until the whole entrance wall has left the screen', () => {
    const scene = new GameScene();
    scene.flyingEnemiesUnlocked = false;
    scene.walls = [{}];
    scene.enemyShips = { getChildren: () => [] };
    scene.time = { now: 30000 };
    scene.nextEnemyShipAt = 0;
    let rightEdge = 100;
    scene.getWallScreenPoints = () => [{ x: -600 }, { x: rightEdge }];
    let spawns = 0;
    scene.spawnEnemyShip = () => { spawns++; };
    for (const edge of [100, 1, 0]) {
        rightEdge = edge;
        scene.updateEnemyShips();
        assert.equal(spawns, 0, 'even the last visible wall pixel blocks spawning');
    }
    rightEdge = -1;
    scene.updateEnemyShips();
    assert.equal(spawns, 1);
    assert(scene.flyingEnemiesUnlocked);
    scene.updateEnemyShips();
    assert.equal(spawns, 1, 'normal spawn cooldown still applies');
    rightEdge = 5000;
    scene.time.now = scene.nextEnemyShipAt;
    scene.updateEnemyShips();
    assert.equal(spawns, 2, 'recycling the background does not relock flying enemies');
});

test('player shadow appears only over land while enemy shadows remain visible', () => {
    const scene = new GameScene();
    scene.backgrounds = [null, { x: 765, width: 510, scaleX: 3 }];
    const shadow = () => ({ visible: true, setVisible(value) { this.visible = value; } });
    scene.player = { x: 0 };
    scene.shadow = shadow();
    const enemy = { x: -1, shadow: shadow() };
    scene.enemyShips = { getChildren: () => [enemy] };
    scene.boss = { active: true, x: 1530, boss_shadow: shadow() };
    scene.updateShadowVisibility();
    assert.equal(scene.shadow.visible, false, 'space entry hides the player shadow');
    assert.equal(enemy.shadow.visible, true, 'enemy still over land keeps its shadow');
    assert.equal(scene.boss.boss_shadow.visible, true, 'space exit restores the boss shadow');
    scene.player.x = 1530;
    enemy.x = 700;
    scene.boss.x = 1000;
    scene.updateShadowVisibility();
    assert.equal(scene.shadow.visible, true);
    assert.equal(enemy.shadow.visible, true);
    assert.equal(scene.boss.boss_shadow.visible, true);
    scene.isPlayerCrashed = true;
    scene.updateShadowVisibility();
    assert.equal(scene.shadow.visible, false, 'crash shadow stays hidden');
});

test('terrain matches reference speed independently of frame rate', () => {
    for (const fps of [30, 60, 120]) {
        const scene = new GameScene();
        scene.game = { loop: { delta: 1000 / fps } };
        scene.backgrounds = [0, 1, 2].map(index => ({
            x: 2000 + index * 1000, y: -1000 - index * 500,
            scaleX: 3, scaleY: 3, displayWidth: 6000
        }));
        for (let frame = 0; frame < fps; frame++) scene.updateBackgroundSequence();
        scene.backgrounds.forEach((background, index) => {
            assert(Math.abs(background.x - (1820 + index * 1000)) < 1e-8);
            assert(Math.abs(background.y - (-910 - index * 500)) < 1e-8);
        });
        scene.game.loop.delta = 2000;
        const before = scene.backgrounds[0].x;
        scene.updateBackgroundSequence();
        assert.equal(before - scene.backgrounds[0].x, 9, 'stalled frames cannot jump the course');
    }
});

test('ground targets follow terrain without additional physics movement', () => {
    const scene = new GameScene();
    scene.time = { now: 0 };
    scene.cache = { text: { get: () => 'FRG' } };
    scene.groundEnemies = [];
    scene.background = { x: 2500, y: -700, width: 2265, height: 1245, scaleX: 3, scaleY: 3 };
    scene.add = { sprite: () => ({
        setScale() { return this; }, setTint() { return this; },
        setAlpha(alpha) { this.alpha = alpha; return this; },
        setDepth(depth) { this.depth = depth; return this; },
        setPosition(x, y) { this.x = x; this.y = y; return this; },
        destroy() { this.destroyed = true; }
    }) };
    scene.obstacles = { create: () => ({
        active: true,
        body: { moves: true, updateFromGameObject() {} },
        setScale() { return this; }, setDepth() { return this; },
        setImmovable() { return this; },
        once(event, callback) { this.onDestroy = callback; },
        setPosition(x, y) { this.x = x; this.y = y; return this; }
    }) };
    scene.updateCannon = () => {};
    scene.createGroundEnemies();
    scene.createAirstripPlanes();
    assert.equal(scene.groundEnemies.length, 5);
    for (const delta of [1.5, 3, 2.25, 4.5]) {
        scene.background.x -= delta;
        scene.background.y += delta / 2;
        scene.updateGroundEnemies();
        for (const enemy of scene.groundEnemies) {
            assert.equal(enemy.body.moves, false);
            const position = scene.backgroundToScreen(enemy.mapSourcePoint);
            assert.equal(enemy.x, position.x);
            assert.equal(enemy.y, position.y);
            if (enemy.shadow) {
                assert.equal(enemy.shadow.x, enemy.x);
                assert.equal(enemy.shadow.y, enemy.y + 6);
                assert.equal(enemy.shadow.alpha, 0.5);
                assert.equal(enemy.shadow.depth, -1);
            }
        }
    }
    for (const plane of scene.groundEnemies.filter(enemy => enemy.shadow)) {
        plane.onDestroy();
        assert(plane.shadow.destroyed, 'destroying a parked plane removes its shadow');
    }
});

test('minimap switches to level three map coordinates, zappers and boss', () => {
    const scene = new GameScene();
    scene.cache = { text: { get: () => readFileSync(join(__dirname, '../assets/maps/enemy-map-2.txt'), 'utf8') } };
    scene.createLevelThreeRadar();
    scene.time = { now: 0 };
    scene.createZappers();
    scene.backgrounds = [
        { x: -10000, y: 0, width: 2265, height: 1245, scaleX: 3, scaleY: 3 },
        { x: -5000, y: 0, width: 510, height: 500, scaleX: 3, scaleY: 3 },
        { x: 0, y: 0, width: 1832, height: 1264, scaleX: 3, scaleY: 3 }
    ];
    scene.altitude = 160;
    const point = { x: 910, y: 760 }; // Halfway along level three's centerline.
    const position = scene.backgroundToScreen(point, scene.backgrounds[2]);
    scene.player = { x: position.x, y: position.y - scene.altitude };
    scene.boss = { active: true, x: position.x + 200, y: position.y - 160, altitude: 160 };
    let data = scene.getMinimapData();
    assert.equal(data.level, 3);
    assert(Math.abs(data.player.x - scene.levelThreeRadarColumns / 2) < 1e-8);
    assert(Math.abs(data.player.y - 3) < 1e-8);
    assert(data.walls.length > 0);
    assert(data.obstacles.length > 8);
    assert.equal(data.obstacles.filter(object => object.radarColor === 0x00ffff).length, 8);
    assert.equal(data.obstacles.filter(object => object.radarColor === 0xff66ff).length, 1);
    scene.backgrounds[2].x -= 180;
    scene.backgrounds[2].y += 90;
    data = scene.getMinimapData();
    assert(data.player.x > scene.levelThreeRadarColumns / 2, 'radar advances with level three scrolling');
    assert(Math.abs(data.player.y - 3) < 1e-8);
    scene.backgrounds[0].x = 0;
    scene.backgrounds[2].x = 10000;
    scene.background = scene.backgrounds[0];
    scene.player.x = 0;
    scene.walls = [];
    scene.groundEnemies = [];
    data = scene.getMinimapData();
    assert.equal(data.level, 1, 'radar returns to the first fortress after recycling');
});

test('a second space section connects level three to the next fortress', () => {
    const scene = new GameScene();
    const sizes = { background1: { width: 2265, height: 1245 },
        background2: { width: 510, height: 500 }, background3: { width: 1832, height: 1264 } };
    scene.textures = { exists: () => true, get: key => ({ getSourceImage: () => sizes[key] }) };
    scene.add = { image: (x, y, key) => ({ x, y, ...sizes[key.replace('-course', '')],
        setScale(scale) { this.scaleX = this.scaleY = scale; return this; },
        setDepth() { return this; }
    }) };
    scene.createBackgroundSequence();
    assert.equal(scene.backgrounds.length, 4);
    const exit = scene.backgroundToScreen({ x: 1710, y: 360 }, scene.backgrounds[2]);
    const entry = scene.backgroundToScreen({ x: 0, y: 400 }, scene.backgrounds[3]);
    assert.deepEqual(entry, exit);
    const spaceExit = scene.backgroundToScreen({ x: 510, y: 145 }, scene.backgrounds[3]);
    const nextEntry = scene.backgroundToScreen({ x: 550, y: 940 }, scene.backgrounds[0]);
    assert.deepEqual(spaceExit, { x: nextEntry.x + scene.backgroundLoop.x, y: nextEntry.y + scene.backgroundLoop.y });
    scene.player = { x: (entry.x + spaceExit.x) / 2, y: 200 };
    scene.altitude = 160;
    assert(scene.isOverSpace(scene.player.x), 'new space section enables satellites');
    const radar = scene.getMinimapData();
    assert.equal(radar.isSpace, true);
    assert.deepEqual(radar.walls, []);
    assert.deepEqual(radar.obstacles, []);
});

test('terrain stops when the boss enters and resumes after destruction', () => {
    const scene = new GameScene();
    scene.game = { loop: { delta: 1000 / 60 } };
    scene.backgrounds = [0, 1, 2, 3].map(index => ({
        x: 2000 + index * 1000, y: -1000, scaleX: 3, scaleY: 3, displayWidth: 6000
    }));
    let bounds = { left: 1000, right: 1168, top: 100, bottom: 301 };
    scene.boss = { active: true, getBounds: () => bounds };
    scene.updateBackgroundSequence();
    assert.equal(scene.backgrounds[0].x, 1997, 'scroll while boss is still offscreen');
    bounds = { left: 959, right: 1127, top: 100, bottom: 301 };
    const positions = scene.backgrounds.map(background => [background.x, background.y]);
    scene.updateBackgroundSequence();
    assert.equal(scene.bossEncounterActive, true);
    assert.deepEqual(scene.backgrounds.map(background => [background.x, background.y]), positions);
    bounds.left = 1000;
    scene.updateBackgroundSequence();
    assert.deepEqual(scene.backgrounds.map(background => [background.x, background.y]), positions,
        'scroll stays paused until destruction');
    scene.boss.active = false;
    scene.updateBackgroundSequence();
    assert.equal(scene.bossEncounterActive, false);
    scene.backgrounds.forEach((background, index) => {
        assert.equal(background.x, positions[index][0] - 3);
        assert.equal(background.y, positions[index][1] + 1.5);
    });
});

test('fuel drains consistently and refills without exceeding capacity', () => {
    for (const fps of [30, 60, 120]) {
        const scene = new GameScene();
        scene.fuelAmount = 100;
        scene.fuelDepleted = false;
        scene.fuelText = { setText() {}, setColor() {} };
        scene.game = { loop: { delta: 1000 / fps } };
        for (let frame = 0; frame < fps * 10; frame++) scene.updateFuel();
        assert(Math.abs(scene.fuelAmount - 85) < 1e-8);
        scene.replenishFuel();
        assert.equal(scene.fuelAmount, 100);
        scene.fuelAmount = 40;
        scene.replenishFuel();
        assert.equal(scene.fuelAmount, 65);
        scene.fuelAmount = 0.001;
        scene.updateFuel();
        assert.equal(scene.fuelAmount, 0);
        assert.equal(scene.fuelDepleted, true);
        scene.replenishFuel();
        assert.equal(scene.fuelAmount, 0, 'empty tank starts an irreversible forced landing');
    }
});

test('only destroyed fuel tanks replenish fuel, once per tank', () => {
    const scene = new GameScene();
    scene.fuelAmount = 20;
    scene.fuelText = { setText() {}, setColor() {} };
    scene.groundExplosions = [];
    scene.score = 0;
    scene.add = { sprite: () => ({
        setScale() { return this; }, setDepth() { return this; }, once() {}, play() {}
    }) };
    const target = isFuelTank => ({ active: true, isFuelTank, mapSourcePoint: {},
        destroy() { this.active = false; } });
    const bullet = { destroy() {} };
    scene.bulletHit(bullet, target(false));
    assert.equal(scene.fuelAmount, 20);
    const tank = target(true);
    scene.bulletHit(bullet, tank);
    assert.equal(scene.fuelAmount, 45);
    scene.bulletHit(bullet, tank);
    assert.equal(scene.fuelAmount, 45);
});

test('empty fuel descends to the ground and crashes even with God Mode enabled', () => {
    const scene = new GameScene();
    scene.game = { loop: { delta: 1000 / 60 } };
    scene.fuelDepleted = true;
    scene.altitude = 160;
    scene.player = { x: 400, y: 272, depth: 20,
        setFrame() {}, body: { updateFromGameObject() {} },
        setVelocity() { return this; }, setVisible() { return this; }
    };
    scene.shadow = { setScale() {}, setVisible() {} };
    let paused = false;
    let exploded = false;
    scene.physics = { pause() { paused = true; } };
    scene.add = { sprite: () => ({
        setScale() { return this; }, setDepth() { return this; }, once() {},
        play() { exploded = true; }
    }) };
    scene.updatePlayer();
    assert(scene.altitude < 160 && scene.altitude > 0);
    assert.equal(scene.player.y + scene.altitude, 432);
    assert(!scene.isPlayerCrashed);
    for (let frame = 0; frame < 150 && !scene.isPlayerCrashed; frame++) scene.updatePlayer();
    assert.equal(scene.altitude, 0);
    assert.equal(scene.player.x, 400);
    assert(Math.abs(scene.player.y - 432) < 1e-8);
    assert(scene.isPlayerCrashed && paused && exploded);
});

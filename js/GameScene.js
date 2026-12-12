import { W, H, GOD_MODE } from "./config.js";


let scroll = 0;
// zaxxon.mp4 gameplay: about 60 source pixels left and 30 down per second.
const terrain_scroll_speed = 60;
let score = 0;
let scoreText, altText;
const background_start_y = -700;
const background_start_x = 2500;
// Source-pixel flight-path anchors; each exit meets the next section's entrance.
const background_sections = [
    { key: "background1", entry: { x: 550, y: 940 }, exit: { x: 2150, y: 140 } },
    { key: "background2", isSpace: true, entry: { x: 0, y: 400 }, exit: { x: 510, y: 145 } },
    { key: "background3", entry: { x: 110, y: 1160 }, exit: { x: 1710, y: 360 } },
    { key: "background2", isSpace: true, entry: { x: 0, y: 400 }, exit: { x: 510, y: 145 } }
];
const start_altitude = 160;
const player_start_y = H * .8 - start_altitude;
// The reference reaches roughly three ship-lengths above its ground shadow.
const altitude_max = 240;
const altitude_min = 20;
const fuel_capacity = 100;
const fuel_drain_per_second = 1.5;
const fuel_tank_refill = 25;
const fuel_descent_speed = 70;
// Fixed flight envelope: lateral steering moves diagonally along the ground;
// height moves only the ship, leaving the shadow on that ground track.
const ground_iso_y = H * .8 - (34.5 + W / 3) / 4;
const player_bounds = Object.freeze({
    minX: 34.5, maxX: W / 3,
    minIsoY: ground_iso_y - altitude_max,
    maxIsoY: ground_iso_y - altitude_min
});
const altimeter_x = W * .05;
const altimeter_y = H * .5;
const altimeter_frame_max = 14;
const shadow_scale_low = 3;
const shadow_scale_high = 2.5;
const ground_enemy_frames = { F: 0, R: 1, G: 2 };
const ground_enemy_heights = { F: 24, R: 42, G: 34 };
// Shared source-pixel wall outlines for rendering, debug and collision geometry.
const background_wall_shapes = [
    [[480, 897], [486, 838], [520, 824], [524, 847], [632, 901], [640, 893], [714, 927], [637, 965]],
    [[929, 734], [938, 730], [1001, 762], [1001, 756], [1015, 752], [1035, 763], [1005, 779], [929, 743]],
    [[1280, 511], [1288, 507], [1361, 543], [1361, 551], [1353, 555], [1280, 519]],
    [[1970, 111], [2058, 55], [2062, 77], [2170, 131], [2170, 122], [2253, 157], [2181, 195], [2041, 126], [2037, 137]]
];
const cannon_burst_speed = 260;
const blast_depth = 21;
// Matched to the slotted faces in zappers.png, in background3 source pixels.
// Both the freestanding towers and the recessed wall pillars emit electricity.
const level_three_zappers = [
    { x: 328, y: 984, kind: "wall" },
    { x: 500, y: 894, kind: "tower" },
    { x: 600, y: 832, kind: "wall" },
    { x: 772, y: 758, kind: "tower" },
    { x: 832, y: 748, kind: "wall" },
    { x: 1004, y: 642, kind: "tower" },
    { x: 1096, y: 600, kind: "wall" },
    { x: 1268, y: 510, kind: "tower" }
];
const zap_speed = 480;
// 96px spacing overlaps the ~136px diagonal length of each scaled zap.
const zap_fire_delay = 200;
// Cross-course walls run down/right at a 1:2 slope in the isometric artwork.
const zap_direction = { x: 2 / Math.sqrt(5), y: 1 / Math.sqrt(5) };
const cannon_fire_delay = { min: 1200, max: 2400 };
const enemy_ship_spawn_delay = { min: 15000, max: 25000 };
const enemy_ship_fire_delay = { min: 650, max: 1200 };
const enemy_ship_fire_range = { x: 500, y: 250 };
const ship_altitude_tolerance = 18;
const enemy_map_anchor = { column: 9, row: 4, x: 980, y: 760 };
// The course advances toward the upper-right in the background artwork.
const enemy_map_column_step = { x: 40, y: -20 };
const enemy_map_row_step = { x: 13, y: 27 };
const radar_ship_radius = 8;
const radar_travel_behind = 7;
const radar_travel_ahead = 17;
export class GameScene extends Phaser.Scene {

    constructor(key = "GameScene") {
        super(key);
        this.playerBounds = player_bounds;
    }


    preload() {
        this.load.path = '../assets/images/';

        this.load.image('background1', 'zaxxon_background_1.png');
        this.load.image('background2', 'zaxxon_background_2.png');
        this.load.image('background3', 'zaxxon_background_3.png');
        this.load.image('H', 'H.png');
        this.load.image('L', 'L.png');

        this.load.path = '../assets/maps/';
        this.load.text('enemy_map_1', 'enemy-map-1.txt');
        this.load.text('enemy_map_2', 'enemy-map-2.txt');

        this.load.path = '../assets/spritesheets/';
        this.load.image('zap', 'zap.png');
        this.load.spritesheet('wall_sprites', 'wall_sprites.png', {
            frameWidth: 32,
            frameHeight: 33
        });

        this.load.spritesheet('enemy_cannons', 'enemy_cannons.png', {
            frameWidth: 29,
            frameHeight: 24
        });

        this.load.spritesheet('enemy_ship', 'enemy_ship.png', {
            frameWidth: 25,
            frameHeight: 17
        });
        this.load.spritesheet('satellite', 'satellite.png', {
            frameWidth: 25,
            frameHeight: 28
        });
        this.load.spritesheet('boss', 'boss.png', {
            frameWidth: 56,
            frameHeight: 67
        });
        this.load.spritesheet('boss_missile', 'boss_missile.png', {
            frameWidth: 30,
            frameHeight: 23
        });
        this.load.spritesheet('ground_enemies', 'ground_enemies.png', {
            frameWidth: 30,
            frameHeight: 30
        });
        this.load.spritesheet('explosion', 'explosion.png', {
            frameWidth: 32,
            frameHeight: 33
        });
        this.load.spritesheet('green_burst', 'green_burst.png', {
            frameWidth: 16,
            frameHeight: 9
        });
        this.load.spritesheet('red_burst', 'red_burst.png', {
            frameWidth: 12,
            frameHeight: 7
        });
        this.load.spritesheet('ship', 'ship.png', {
            frameWidth: 23,
            frameHeight: 18
        });
        this.load.spritesheet('altimeter', 'altimeter.png', {
            frameWidth: 8,
            frameHeight: 19
        });
    }


    isoToScreen(x, y, z = 0) {
        return {
            x: this.scale.width / 2 + (x - y) * 1.4,
            y: 120 + (x + y) * 0.7 - z
        };
    }

    screenToIso(x, y, z = 0) {
        const difference = (x - this.scale.width / 2) / 1.4;
        const sum = (y - 120 + z) / 0.7;

        return {
            x: (sum + difference) / 2,
            y: (sum - difference) / 2
        };
    }


    create() {

        this.scroll = 0;
        this.score = 0;
        this.altitude = start_altitude;
        this.fuelAmount = fuel_capacity;
        this.fuelDepleted = false;
        this.cursors = this.input.keyboard.createCursorKeys();
        this.keys = this.input.keyboard.addKeys("Z,X,SPACE,V");

        this.obstacles = this.physics.add.group();
        this.bullets = this.physics.add.group();
        this.enemyBursts = this.physics.add.group();
        this.zaps = this.physics.add.group();
        this.enemyShips = this.physics.add.group();
        this.satellites = this.physics.add.group();
        this.nextSatelliteAt = 0;
        this.bosses = this.physics.add.group();
        this.bossMissiles = this.physics.add.group();
        this.boss = null;
        this.bossSpawned = false;
        this.bossEncounterActive = false;
        this.courseLoop = 0;
        this.flyingEnemiesUnlocked = false;
        this.scheduleEnemyShip();
        this.walls = [];
        this.groundEnemies = [];
        this.groundExplosions = [];
        this.groundCraters = [];
        this.isHittingWall = false;
        this.isPlayerCrashed = false;
        this.physics.resume();
        this.altimeter = [];
        this.minimap = {
            x: W - 292,
            y: 18,
            width: 274,
            height: 174,
            padding: 12,
            headerHeight: 44,
            view: "X"
        };

        this.createBackgroundSequence();
        this.createZappers();
        this.createLevelThreeRadar();
        this.centerPlayerRangeOnGround();
        const playerCenterX = (this.playerBounds.minX + this.playerBounds.maxX) / 2;

        // Fly above the wall overlays; the ground shadow stays below them at depth -1.
        this.player = this.physics.add.sprite(playerCenterX, player_start_y, "ship", 0)
            .setScale(3)
            .setDepth(20);
        // Integrate movement here so physics cannot carry the ship beyond its fixed limits.
        this.player.body.moves = false;

        this.shadow = this.add.sprite(playerCenterX, player_start_y + start_altitude, "ship", 3)
            .setScale(3)
            .setTint(0x000000)
            .setAlpha(0.5)
            .setDepth(-1);
        this.H = this.add.image(altimeter_x, altimeter_y, "H").setScale(3);
        this.L = this.add.image(altimeter_x, altimeter_y + 240, "L").setScale(3);
        for (let index = 0; index < 4; index++) {
            const altimeterSection = this.physics.add.sprite(altimeter_x, (altimeter_y + 50) + 46 * index, "altimeter", 0)
                .setScale(3)
                .setFrame(0);
            this.altimeter.push(altimeterSection);
        }
        this.updateAltimeter();


        this.scoreText = this.add.text(16, 16, "SCORE 0", {
            fontFamily: "monospace",
            fontSize: 20,
            color: "#ffffff"
        });

        this.altText = this.add.text(16, 44, `ALT ${start_altitude}`, {
            fontFamily: "monospace",
            fontSize: 20,
            color: "#66ffcc"
        });

        this.minimapGraphics = this.add.graphics().setDepth(1000);
        this.fuelText = this.add.text(16, 110, "", {
            fontFamily: "monospace", fontSize: 18, color: "#66ffcc",
            backgroundColor: "#071712", padding: { x: 6, y: 4 }
        }).setDepth(1000);
        this.updateFuelDisplay();
        this.minimapTitle = this.add.text(
            this.minimap.x + this.minimap.padding,
            this.minimap.y + 7,
            "RADAR",
            {
                fontFamily: "monospace",
                fontSize: 13,
                color: "#66ffcc"
            }
        ).setDepth(1001);
        this.minimapReadout = this.add.text(
            this.minimap.x + this.minimap.padding,
            this.minimap.y + 26,
            "",
            {
                fontFamily: "monospace",
                fontSize: 10,
                color: "#ffffff",
                align: "left"
            }
        ).setDepth(1001);
        this.minimapViewButtons = ["X", "Y", "Z"].map((axis, index) =>
            this.add.text(
                this.minimap.x + this.minimap.width - 66 + index * 20,
                this.minimap.y + 5,
                axis,
                {
                    fontFamily: "monospace",
                    fontSize: 14,
                    color: "#78958d",
                    backgroundColor: "#071712",
                    padding: { x: 4, y: 1 }
                }
            )
                .setDepth(1001)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => {
                    this.minimap.view = axis;
                    this.updateMinimap();
                })
        );
        this.updateMinimap();

        this.createGroundEnemies();
        this.createAirstripPlanes();
        this.createWallOverlays();
        this.updateGroundEnemies();
        this.updateWallOverlay();
        // Keep the HUD above the depth-sorted playfield.
        [this.scoreText, this.altText, this.H, this.L, ...this.altimeter]
            .forEach(object => object.setDepth(1000));
        this.createDebugToggle();

        this.physics.add.overlap(
            this.player,
            this.obstacles,
            this.hitPlayer,
            null,
            this
        );

        this.physics.add.overlap(
            this.bullets,
            this.obstacles,
            this.bulletHit,
            this.bulletCanHit,
            this
        );
        this.physics.add.overlap(
            this.player,
            this.enemyBursts,
            this.enemyBurstHitPlayer,
            null,
            this
        );
        this.physics.add.overlap(this.player, this.zaps, this.zapHitPlayer, null, this);
        this.createExplosionAnimations();
        this.physics.add.overlap(
            this.bullets, this.bosses, this.bulletHitBoss,
            (bullet, boss) => bullet.active && boss.active &&
                Math.abs(bullet.altitude - boss.altitude) <= ship_altitude_tolerance,
            this
        );
        this.physics.add.overlap(
            this.player, this.bosses, () => this.crashPlayer(),
            (player, boss) => Math.abs(this.altitude - boss.altitude) <= ship_altitude_tolerance,
            this
        );
        this.physics.add.overlap(
            this.player, this.bossMissiles, this.enemyBurstHitPlayer,
            null, this
        );
        if (!this.anims.exists("satellite_drift")) {
            this.anims.create({
                key: "satellite_drift",
                frames: this.anims.generateFrameNumbers("satellite", { start: 0, end: 1 }),
                frameRate: 4,
                repeat: -1
            });
        }
        this.physics.add.overlap(
            this.bullets, this.satellites, this.bulletHitEnemyShip,
            this.playerBurstCanHitSatellite,
            this
        );
        this.physics.add.overlap(
            this.enemyBursts, this.satellites, this.enemyBurstHitSatellite,
            this.burstCanHitSatellite,
            this
        );
        this.physics.add.overlap(
            this.player, this.satellites, () => this.crashPlayer(),
            (player, satellite) => Math.abs(this.altitude - satellite.altitude) <= ship_altitude_tolerance,
            this
        );
        this.physics.add.overlap(
            this.bullets, this.enemyShips, this.bulletHitEnemyShip,
            (bullet, enemy) => Math.abs(bullet.altitude - enemy.altitude) <= ship_altitude_tolerance,
            this
        );
        this.physics.add.overlap(
            this.player, this.enemyShips, this.enemyShipHitPlayer,
            (player, enemy) => Math.abs(this.altitude - enemy.altitude) <= ship_altitude_tolerance,
            this
        );
    }
    createDebugToggle() {
        this.debugOutlinesEnabled = false;
        this.debugOutlines = this.add.graphics().setDepth(999).setVisible(false);
        this.debugButton = this.add.text(16, 74, "DEBUG: OFF", {
            fontFamily: "monospace",
            fontSize: 14,
            color: "#ffffff",
            backgroundColor: "#17302c",
            padding: { x: 8, y: 6 }
        }).setDepth(1001).setInteractive({ useHandCursor: true });
        this.debugButton.on("pointerdown", () => {
            this.debugOutlinesEnabled = !this.debugOutlinesEnabled;
            this.debugButton.setText(this.debugOutlinesEnabled ? "DEBUG: ON" : "DEBUG: OFF");
            this.debugButton.setColor(this.debugOutlinesEnabled ? "#66ffcc" : "#ffffff");
            this.debugOutlines.setVisible(this.debugOutlinesEnabled);
            this.updateDebugOutlines();
        });
        // Refresh after movement, including while the game is paused after a crash.
        this.events.on("postupdate", this.updateDebugOutlines, this);
        this.events.once("shutdown", () => {
            this.events.off("postupdate", this.updateDebugOutlines, this);
        });
    }

    updateDebugOutlines() {
        const graphics = this.debugOutlines;
        graphics.clear();
        if (!this.debugOutlinesEnabled) return;

        for (const object of this.children.list) {
            if (!object.active || !object.visible || object.depth >= 999 ||
                !object.getBounds || this.backgrounds.includes(object)) continue;
            const bounds = object.getBounds();
            if (bounds.right < 0 || bounds.left > this.scale.width ||
                bounds.bottom < 0 || bounds.top > this.scale.height) continue;
            // Cyan outlines visible art; yellow outlines the physics collision body.
            graphics.lineStyle(1, 0x00ffff, 0.9);
            graphics.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
            if (object.body && object.body.enable) {
                const body = object.body;
                graphics.lineStyle(1, 0xffff00, 1);
                graphics.strokeRect(body.x, body.y, body.width, body.height);
            }
        }
        graphics.lineStyle(2, 0xff66ff, 1);
        for (const wall of this.walls) {
            graphics.strokePoints(this.getWallScreenPoints(wall), true);
        }
        graphics.lineStyle(2, 0x00ffff, 1);
        for (const zapper of this.zappers) {
            const point = this.backgroundToScreen(zapper.sourcePoint, this.backgrounds[2]);
            graphics.strokeCircle(point.x, point.y, 9);
        }
    }

    createBackgroundSequence() {
        const scale = 3;
        const first = this.textures.get("background1").getSourceImage();
        const start = {
            x: background_start_x - first.width * scale / 2,
            y: background_start_y - first.height * scale / 2
        };
        let offset = { x: 0, y: 0 };
        this.backgrounds = background_sections.map((section, index) => {
            const source = this.textures.get(section.key).getSourceImage();
            const key = `${section.key}-course`;
            if (!this.textures.exists(key)) {
                // Black margins must not cover the neighboring diagonal section.
                const texture = this.textures.createCanvas(key, source.width, source.height);
                const context = texture.getContext();
                context.drawImage(source, 0, 0);
                const pixels = context.getImageData(0, 0, source.width, source.height);
                for (let i = 0; i < pixels.data.length; i += 4) {
                    if (pixels.data[i] === 0 && pixels.data[i + 1] === 0 && pixels.data[i + 2] === 0) {
                        pixels.data[i + 3] = 0;
                    }
                }
                context.putImageData(pixels, 0, 0);
                texture.refresh();
            }
            const image = this.add.image(
                start.x + (offset.x + source.width / 2) * scale,
                start.y + (offset.y + source.height / 2) * scale, key
            ).setScale(scale).setDepth(-10);
            const next = background_sections[(index + 1) % background_sections.length];
            offset = {
                x: offset.x + section.exit.x - next.entry.x,
                y: offset.y + section.exit.y - next.entry.y
            };
            return image;
        });
        this.backgroundLoop = { x: offset.x * scale, y: offset.y * scale };
        this.background = this.backgrounds[0];
    }

    centerPlayerRangeOnGround() {
        // Rows 0..6 span the fortress; row 3 defines its longitudinal centerline.
        const center = this.backgroundToScreen(this.enemyMapCellToBackground(enemy_map_anchor.column, 3));
        const groundY = player_start_y + start_altitude;
        // Ground travels along y = -x/2 + intercept. Intersect at spawn ground Y.
        const centerX = center.x + (center.y - groundY) * 2;
        const offsetX = centerX - (player_bounds.minX + player_bounds.maxX) / 2;
        // Translate the entire flight envelope horizontally without changing its shape.
        // Compute once: scrolling and ship movement must never move the limits.
        this.playerBounds = Object.freeze({
            minX: player_bounds.minX + offsetX,
            maxX: player_bounds.maxX + offsetX,
            minIsoY: player_bounds.minIsoY - offsetX / 2,
            maxIsoY: player_bounds.maxIsoY - offsetX / 2
        });
    }

    updateBackgroundSequence() {
        if (this.boss && this.boss.active) {
            const bounds = this.boss.getBounds();
            if (bounds.right > 0 && bounds.left < W && bounds.bottom > 0 && bounds.top < H) {
                this.bossEncounterActive = true;
            }
        } else {
            this.bossEncounterActive = false;
        }
        // Once the boss enters, hold the arena until it is destroyed, even if
        // it briefly moves outside the viewport. Combat continues normally.
        if (this.bossEncounterActive) return;
        const travel = terrain_scroll_speed * Math.min(this.game.loop.delta, 50) / 1000;
        for (const background of this.backgrounds) {
            background.x -= travel * background.scaleX;
            background.y += travel * background.scaleY * 0.5;
            if (background.x + background.displayWidth / 2 >= 0) continue;

            // Recycle only after the whole image has left the viewport.
            background.x += this.backgroundLoop.x;
            background.y += this.backgroundLoop.y;
            background.courseLap = (background.courseLap || 0) + 1;
            if (background === this.backgrounds[2]) {
                this.courseLoop += 1;
                this.bossSpawned = false;
                this.zaps.clear(true, true);
                this.createZappers();
            }
            if (background === this.background) {
                for (const object of [...this.groundEnemies, ...this.groundExplosions, ...this.groundCraters]) {
                    if (object.active) object.destroy();
                }
                this.groundEnemies = [];
                this.groundExplosions = [];
                this.groundCraters = [];
                this.createGroundEnemies();
                this.createAirstripPlanes();
            }
        }
    }

    getLevelThreeProgress() {
        const background = this.backgrounds[2];
        const section = background_sections[2];
        const sourceX = (this.player.x - background.x) / background.scaleX + background.width / 2;
        return (sourceX - section.entry.x) / (section.exit.x - section.entry.x);
    }

    createZappers() {
        this.zappers = level_three_zappers.map((point, index) => ({
            sourcePoint: { x: point.x, y: point.y },
            kind: point.kind,
            nextFireAt: this.time.now + 400 + index * 130
        }));
    }

    fireZapper(zapper) {
        const position = this.backgroundToScreen(zapper.sourcePoint, this.backgrounds[2]);
        const zap = this.zaps.create(position.x, position.y, "zap")
            .setScale(3).setDepth(20);
        // zap.png runs diagonally down/right at 45 degrees. Rotate its artwork
        // to run parallel to the cross-course walls.
        zap.setAngle(Math.atan2(zap_direction.y, zap_direction.x) * 180 / Math.PI - 45);
        zap.body.moves = false;
        zap.sourcePoint = { ...zapper.sourcePoint };
        zap.distance = 0;
        zap.body.updateFromGameObject();
    }

    updateZappers() {
        const background = this.backgrounds[2];
        for (const zapper of this.zappers) {
            const point = this.backgroundToScreen(zapper.sourcePoint, background);
            if (point.x < -48 || point.x > W + 48 || point.y < -48 || point.y > H + 48) continue;
            if (this.time.now < zapper.nextFireAt) continue;
            this.fireZapper(zapper);
            zapper.nextFireAt = this.time.now + zap_fire_delay;
        }
        const step = zap_speed * Math.min(this.game.loop.delta, 50) / 1000;
        for (const zap of [...this.zaps.getChildren()]) {
            zap.distance += step;
            // Every segment shares the scrolling emitter origin, keeping the
            // stream connected and parallel to the walls as the terrain moves.
            const origin = this.backgroundToScreen(zap.sourcePoint, background);
            zap.setPosition(origin.x + zap_direction.x * zap.distance,
                origin.y + zap_direction.y * zap.distance);
            zap.body.updateFromGameObject();
            const bounds = zap.getBounds();
            if (bounds.right < 0 || bounds.left > W || bounds.bottom < 0 || bounds.top > H) {
                zap.destroy();
            }
        }
    }

    zapHitPlayer(player, zap) {
        zap.destroy();
        this.crashPlayer();
    }

    bossFireDelay() {
        return Math.max(650, Phaser.Math.Between(2400, 3600) / (1 + this.courseLoop * 0.4));
    }

    spawnBoss() {
        this.bossSpawned = true;
        const x = this.scale.width + 100;
        const y = this.player.y - (x - this.player.x) * 0.5;
        const boss = this.bosses.create(x, y, "boss", 0).setScale(3).setDepth(20);
        boss.altitude = this.altitude;
        boss.health = 8;
        boss.hitUntil = 0;
        boss.nextFireAt = this.time.now + this.bossFireDelay();
        boss.boss_shadow = this.add.sprite(x, y + boss.altitude, "boss", 2)
            .setName("boss_shadow").setScale(3).setAlpha(0.5).setDepth(-1);
        boss.once("destroy", () => boss.boss_shadow.destroy());
        this.boss = boss;
    }

    fireBossMissile(boss) {
        const dx = this.player.x - boss.x;
        const dy = this.player.y - boss.y;
        const distance = Math.hypot(dx, dy) || 1;
        const missile = this.bossMissiles.create(boss.x, boss.y, "boss_missile", 0)
            .setScale(3).setDepth(19);
        missile.setVelocity(dx / distance * 230, dy / distance * 230);
        // The source missile points diagonally down-left.
        missile.setAngle(Math.atan2(dy, dx) * 180 / Math.PI - 153.435);
        missile.altitude = this.altitude;
        missile.expiresAt = this.time.now + 6000;
    }

    bulletHitBoss(bullet, boss) {
        bullet.destroy();
        boss.health -= 1;
        boss.setFrame(1);
        boss.hitUntil = this.time.now + 180;
        if (boss.health <= 0) {
            const explosion = this.add.sprite(boss.x, boss.y, "explosion")
                .setScale(5).setDepth(blast_depth);
            explosion.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => explosion.destroy());
            explosion.play("explosion_1");
            boss.destroy();
            this.boss = null;
            this.score += 5000;
        }
    }

    updateBoss() {
        const progress = this.getLevelThreeProgress();
        if (!this.bossSpawned && progress >= 0.8 && progress < 1) this.spawnBoss();

        const boss = this.boss;
        if (boss && boss.active) {
            if (progress >= 1 && !this.bossEncounterActive) {
                boss.destroy();
                this.boss = null;
            } else {
                // Approach from upper-right, then hold within the player's firing range.
                const targetX = this.player.x + 250;
                const targetY = this.player.y - 125;
                const dx = targetX - boss.x;
                const dy = targetY - boss.y;
                const distance = Math.hypot(dx, dy);
                const velocity = Math.min(220, distance * 2);
                boss.setVelocity(distance ? dx / distance * velocity : 0,
                    distance ? dy / distance * velocity : 0);
                boss.boss_shadow.setPosition(boss.x, boss.y + boss.altitude);
                if (this.time.now >= boss.hitUntil) boss.setFrame(0);
                if (boss.x < this.scale.width - 84 && boss.y > 0 &&
                    this.time.now >= boss.nextFireAt) {
                    this.fireBossMissile(boss);
                    boss.nextFireAt = this.time.now + this.bossFireDelay();
                }
            }
        }
        for (const missile of this.bossMissiles.getChildren().slice()) {
            if (this.time.now >= missile.expiresAt || missile.x < -100 ||
                missile.x > this.scale.width + 100 || missile.y < -100 ||
                missile.y > this.scale.height + 100) missile.destroy();
        }
    }

    isOverSpace(x) {
        return this.backgrounds.some((background, index) => {
            const section = background_sections[index];
            if (!section.isSpace || !background) return false;
            const sourceX = (x - background.x) / background.scaleX + background.width / 2;
            return sourceX >= section.entry.x && sourceX < section.exit.x;
        });
    }

    updateShadowVisibility() {
        this.shadow.setVisible(!this.isPlayerCrashed && !this.isOverSpace(this.player.x));
        for (const enemy of this.enemyShips.getChildren()) {
            enemy.shadow.setVisible(true);
        }
        if (this.boss && this.boss.active) {
            this.boss.boss_shadow.setVisible(true);
        }
    }

    updateSatellites() {
        const inSpace = this.isOverSpace(this.player.x);

        if (!inSpace) {
            this.satellites.clear(true, true);
            this.nextSatelliteAt = this.time.now;
            return;
        }

        if (this.time.now >= this.nextSatelliteAt) {
            // Enter along the lower-right edge and drift diagonally up-left.
            const satellite = this.satellites.create(
                Phaser.Math.Between(Math.round(this.scale.width * 0.55), this.scale.width),
                this.scale.height + 48,
                "satellite"
            ).setScale(3).setDepth(15);
            satellite.altitude = Phaser.Math.Between(altitude_min, altitude_max);
            satellite.setVelocity(-100, -65);
            satellite.play("satellite_drift");
            this.nextSatelliteAt = this.time.now + Phaser.Math.Between(2500, 4000);
        }

        for (const satellite of this.satellites.getChildren().slice()) {
            if (satellite.x < -80 || satellite.y < -80) satellite.destroy();
        }
    }

    scheduleEnemyShip() {
        this.nextEnemyShipAt = this.time.now + Phaser.Math.Between(
            enemy_ship_spawn_delay.min, enemy_ship_spawn_delay.max
        );
    }

    spawnEnemyShip() {
        // Approach from offscreen, beyond the next wall in the player's lane.
        const playerMapPosition = this.getPlayerMapPosition();
        const nextWall = this.walls
            .filter(wall => wall.mapColumn > playerMapPosition.x &&
                playerMapPosition.y >= Math.min(...wall.mapPoints.map(point => point.y)) &&
                playerMapPosition.y <= Math.max(...wall.mapPoints.map(point => point.y)))
            .sort((a, b) => a.mapColumn - b.mapColumn)[0];
        const wallX = nextWall ? this.backgroundToScreen(nextWall.sourceOrigin).x : this.player.x;
        const x = Math.max(W + 720, this.player.x + 1400, wallX + 720);
        const y = this.player.y - (x - this.player.x) * 0.5;
        const enemy = this.enemyShips.create(x, y, "enemy_ship", 1)
            .setScale(3);
        enemy.altitude = this.altitude;
        const shadow = this.add.sprite(x, y + enemy.altitude, "enemy_ship", 3)
            .setScale(3)
            .setAlpha(0.5)
            .setDepth(-1);
        enemy.shadow = shadow;
        enemy.once("destroy", () => shadow.destroy());
        enemy.fireDirection = { x: -1, y: 0.5 };
        enemy.setVelocity(-150, 75);
        enemy.nextFireAt = this.time.now + Phaser.Math.Between(
            enemy_ship_fire_delay.min, enemy_ship_fire_delay.max
        );
        enemy.life = (x + 80) / 150 * 1000 + 1000;
    }

    updateEnemyShips() {
        if (!this.flyingEnemiesUnlocked && this.walls[0]) {
            // Wait for the rightmost point of the entrance wall, not its origin
            // or center. Latch this so later background recycling cannot relock it.
            this.flyingEnemiesUnlocked = this.getWallScreenPoints(this.walls[0])
                .every(point => point.x < 0);
        }
        if (this.flyingEnemiesUnlocked && this.time.now >= this.nextEnemyShipAt) {
            this.spawnEnemyShip();
            this.scheduleEnemyShip();
        }
        for (const enemy of this.enemyShips.getChildren().slice()) {
            enemy.life -= this.game.loop.delta;
            if (enemy.life <= 0 || enemy.x < -80 || enemy.y > H + 80) {
                enemy.destroy();
                continue;
            }
            // Pursue across the flight path, perpendicular to the fixed forward velocity (-150, 75).
            const lateralX = 1 / Math.sqrt(5);
            const lateralY = 2 / Math.sqrt(5);
            const lateralDistance = (this.player.x - enemy.x) * lateralX +
                (this.player.y - enemy.y) * lateralY;
            const lateralSpeed = Phaser.Math.Clamp(lateralDistance * 2, -75, 75);
            const velocityX = -150 + lateralSpeed * lateralX;
            const velocityY = 75 + lateralSpeed * lateralY;
            enemy.setVelocity(velocityX, velocityY);
            enemy.setFrame(velocityX < 0 ? 1 : velocityX > 0 ? 2 : 0);
            enemy.shadow.setPosition(enemy.x, enemy.y + enemy.altitude);
            if (enemy.x >= 0 && enemy.x <= W && enemy.y >= 0 && enemy.y <= H &&
                Math.abs(this.player.x - enemy.x) <= enemy_ship_fire_range.x &&
                Math.abs(this.player.y - enemy.y) <= enemy_ship_fire_range.y &&
                this.time.now >= enemy.nextFireAt) {
                this.fireEnemyBurst(enemy);
                enemy.nextFireAt = this.time.now + Phaser.Math.Between(
                    enemy_ship_fire_delay.min, enemy_ship_fire_delay.max
                );
            }
        }
    }

    playerBurstCanHitSatellite(burst, satellite) {
        // Satellites have no visible altitude cue: a screen-space hit counts.
        return burst.active && satellite.active;
    }

    burstCanHitSatellite(burst, satellite) {
        return burst.active && satellite.active &&
            Math.abs((burst.altitude ?? 0) - satellite.altitude) <= ship_altitude_tolerance;
    }

    enemyBurstHitSatellite(burst, satellite) {
        this.explodeAirborneTarget(burst, satellite);
    }

    explodeAirborneTarget(bullet, enemy) {
        const explosion = this.add.sprite(enemy.x, enemy.y, "explosion")
            .setScale(3).setDepth(blast_depth);
        explosion.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => explosion.destroy());
        explosion.play("explosion_1");
        bullet.destroy();
        enemy.destroy();
    }

    bulletHitEnemyShip(bullet, enemy) {
        this.explodeAirborneTarget(bullet, enemy);
        this.score += 500;
    }
    createExplosionAnimations() {
        const mk = (key, frames, frameRate = 8, repeat = -1) => {
            if (this.anims.exists(key)) return;

            this.anims.create({
                key,
                frames: this.anims.generateFrameNumbers("explosion", { frames }),
                frameRate,
                repeat
            });
        };

        mk("explosion_1", [0, 1, 2, 3, 4, 5], 8, 0);
        mk("explosion_2", [6, 7, 6, 7, 6, 7, 6, 7], 8, 0);
        mk("explosion_3", [8, 9, 8, 9, 8, 9, 8, 9], 8, 0);
        mk("explosion_4", [10, 11, 10, 11, 10, 11, 10, 11]);
    }

    hitPlayer(player, obj) {
        console.log(`[Player collision] ${obj.collisionType || "ground obstacle"}`, {
            x: player.x, y: player.y, altitude: this.altitude
        });
    }

    enemyShipHitPlayer(player, enemy) {
        console.log("[Player collision] enemy ship", {
            x: player.x, y: player.y, altitude: this.altitude,
            enemyAltitude: enemy.altitude
        });
        this.crashPlayer();
    }

    enemyBurstHitPlayer(player, burst) {
        if (burst.altitude !== undefined &&
            Math.abs(this.altitude - burst.altitude) > ship_altitude_tolerance) return;
        const isShipBurst = burst.altitude !== undefined;
        console.log(`[Player collision] ${isShipBurst ? "enemy ship burst" : "cannon burst"}`, {
            x: player.x, y: player.y, altitude: this.altitude,
            burstAltitude: burst.altitude
        });
        burst.destroy();
        if (GOD_MODE) return;
        if (isShipBurst) {
            this.crashPlayer();
            return;
        }
    }

    crashIntoWall() {
        console.log("[Player collision] wall", {
            x: this.player.x, y: this.player.y, altitude: this.altitude
        });
        this.crashPlayer();
    }

    crashPlayer(force = false) {
        if ((!force && GOD_MODE) || this.isPlayerCrashed) return;

        this.isPlayerCrashed = true;
        this.physics.pause();
        this.player.setVelocity(0, 0).setVisible(false);
        this.shadow.setVisible(false);

        const explosion = this.add.sprite(this.player.x, this.player.y, "explosion")
            .setScale(3)
            .setDepth(blast_depth);
        explosion.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
            this.scene.restart();
        });
        explosion.play("explosion_1");
    }

    createGroundEnemies() {
        const mapRows = this.cache.text.get("enemy_map_1")
            .split(/\r?\n/)
            .filter(line => /^[.WwFGRSP]+$/.test(line));

        mapRows.forEach((line, row) => {
            [...line].forEach((symbol, column) => {
                // W/w cells are approximate annotations, not wall geometry.
                const frame = ground_enemy_frames[symbol];
                if (frame === undefined) return;

                const enemy = this.obstacles.create(0, 0, "ground_enemies", frame)
                    .setScale(3)
                    .setDepth(-8)
                    .setImmovable(true);
                // Scrolling positions these objects manually. Immoveable alone
                // does not stop Arcade Physics from applying a second movement.
                enemy.body.moves = false;
                enemy.mapSourcePoint = this.enemyMapCellToBackground(column, row);
                enemy.mapColumn = column;
                enemy.mapRow = row;
                enemy.obstacleHeight = ground_enemy_heights[symbol];
                enemy.isCannon = symbol === "G";
                enemy.isFuelTank = symbol === "F";
                enemy.collisionType = { F: "fuel drum", R: "radar", G: "ground cannon" }[symbol];
                if (enemy.isCannon) {
                    enemy.nextFireAt = this.time.now + Phaser.Math.Between(
                        cannon_fire_delay.min,
                        cannon_fire_delay.max
                    );
                }
                this.groundEnemies.push(enemy);
            });
        });
    }

    createAirstripPlanes() {
        // Park on background1's runway centerline. Frame 0 points down-left,
        // toward the approaching player, opposite the course's direction.
        for (const sourcePoint of [{ x: 1540, y: 402 }, { x: 1780, y: 282 }]) {
            const position = this.backgroundToScreen(sourcePoint);
            const plane = this.obstacles.create(position.x, position.y, "enemy_ship", 0)
                .setScale(3)
                .setDepth(this.getWorldDepth(position.y))
                .setImmovable(true);
            plane.body.moves = false;
            plane.mapSourcePoint = sourcePoint;
            const mapPoint = this.backgroundPointToMap(sourcePoint);
            plane.mapColumn = mapPoint.x;
            plane.mapRow = mapPoint.y;
            plane.obstacleHeight = 30;
            plane.isCannon = false;
            plane.collisionType = "parked enemy plane";
            plane.shadow = this.add.sprite(position.x, position.y + 6, "enemy_ship", 3)
                .setScale(3).setTint(0x000000).setAlpha(0.5).setDepth(-1);
            plane.once("destroy", () => plane.shadow.destroy());
            this.groundEnemies.push(plane);
        }
    }

    enemyMapCellToBackground(column, row) {
        const columnOffset = column - enemy_map_anchor.column;
        const rowOffset = row - enemy_map_anchor.row;

        return {
            x: enemy_map_anchor.x + columnOffset * enemy_map_column_step.x +
                rowOffset * enemy_map_row_step.x,
            y: enemy_map_anchor.y + columnOffset * enemy_map_column_step.y +
                rowOffset * enemy_map_row_step.y
        };
    }

    updateGroundEnemies() {
        for (const enemy of this.groundEnemies) {
            if (!enemy.active) continue;

            const position = this.backgroundToScreen(enemy.mapSourcePoint);
            enemy.setPosition(position.x, position.y);
            enemy.body.updateFromGameObject();
            if (enemy.shadow) enemy.shadow.setPosition(position.x, position.y + 6);

            if (enemy.isCannon) this.updateCannon(enemy);
        }
    }

    updateCannon(cannon) {
        const facingForward = this.player.x >= cannon.x;
        cannon.setFrame(facingForward ? 3 : 2);
        cannon.fireDirection = facingForward
            ? { x: 1, y: -0.5 }
            : { x: -1, y: 0.5 };

        const isOnScreen =
            cannon.x >= -cannon.displayWidth &&
            cannon.x <= W + cannon.displayWidth &&
            cannon.y >= -cannon.displayHeight &&
            cannon.y <= H + cannon.displayHeight;

        if (!isOnScreen || this.time.now < cannon.nextFireAt) return;

        this.fireEnemyBurst(cannon);
        cannon.nextFireAt = this.time.now + Phaser.Math.Between(
            cannon_fire_delay.min,
            cannon_fire_delay.max
        );
    }

    fireEnemyBurst(cannon) {
        const direction = new Phaser.Math.Vector2(
            cannon.fireDirection.x,
            cannon.fireDirection.y
        ).normalize();
        const muzzleDistance = cannon.displayWidth * 0.45;
        const burst = this.enemyBursts.create(
            cannon.x + direction.x * muzzleDistance,
            cannon.y + direction.y * muzzleDistance,
            "red_burst"
        ).setScale(3).setDepth(blast_depth);

        burst.setVelocity(
            direction.x * cannon_burst_speed,
            direction.y * cannon_burst_speed
        );
        burst.setAngle(
            Phaser.Math.RadToDeg(Math.atan2(direction.y, direction.x)) + 26.565
        );
        burst.life = 3000;
        burst.altitude = cannon.altitude;
    }

    updateEnemyBursts() {
        this.enemyBursts.children.each(burst => {
            burst.life -= this.game.loop.delta;
            if (
                burst.life <= 0 ||
                burst.x < -50 ||
                burst.x > W + 50 ||
                burst.y < -50 ||
                burst.y > H + 50
            ) {
                burst.destroy();
            }
        });
    }

    updateGroundEffects() {
        for (const effect of [...this.groundExplosions, ...this.groundCraters]) {
            if (!effect.active) continue;

            const position = this.backgroundToScreen(effect.mapSourcePoint);
            effect.setPosition(position.x, position.y);
        }
    }

    backgroundToScreen(point, background = this.background) {
        return {
            x: background.x + (point.x - background.width / 2) * background.scaleX,
            y: background.y + (point.y - background.height / 2) * background.scaleY
        };
    }

    getWallScreenPoints(wall) {
        const origin = this.backgroundToScreen(wall.sourceOrigin);
        const scaleX = this.background.scaleX * wall.sourceScale;
        const scaleY = this.background.scaleY * wall.sourceScale;

        return wall.boundaryPoints.map(point => ({
            x: origin.x + point.x * scaleX,
            y: origin.y + point.y * scaleY
        }));
    }

    createWallOverlays() {
        const source = this.textures.get("background1").getSourceImage();
        this.wallOverlays = background_wall_shapes.map((points, index) => {
            const x = Math.min(...points.map(point => point[0]));
            const y = Math.min(...points.map(point => point[1]));
            const width = Math.max(...points.map(point => point[0])) - x;
            const height = Math.max(...points.map(point => point[1])) - y;
            const key = `background1-wall-${index}`;
            if (!this.textures.exists(key)) {
                const texture = this.textures.createCanvas(key, width, height);
                const context = texture.getContext();
                context.beginPath();
                points.forEach(([px, py], vertex) => {
                    if (vertex === 0) context.moveTo(px - x, py - y);
                    else context.lineTo(px - x, py - y);
                });
                context.closePath();
                context.clip();
                context.drawImage(source, -x, -y);
                texture.refresh();
            }
            return {
                sourceOrigin: { x, y },
                sourceScale: 1,
                boundaryPoints: points.map(([px, py]) => ({ x: px - x, y: py - y })),
                mapPoints: points.map(([px, py]) => this.backgroundPointToMap({ x: px, y: py })),
                mapColumn: this.backgroundPointToMap({ x: x + width / 2, y: y + height }).x,
                mapRow: this.backgroundPointToMap({ x: x + width / 2, y: y + height }).y,
                height: [60, 16, 8, 60][index] * this.background.scaleY,
                groundPoint: { x: x + width / 2, y: y + height },
                image: this.add.image(0, 0, key).setOrigin(0, 0)
            };
        });
        this.walls = this.wallOverlays;
    }

    wallIntersectsBounds(wall, bounds) {
        // Altitude is already represented in the object's screen position.
        return this.polygonIntersectsRectangle(this.getWallScreenPoints(wall), bounds);
    }

    updateWallOverlay() {
        for (const wall of this.wallOverlays || []) {
            const origin = this.backgroundToScreen(wall.sourceOrigin);
            wall.image
                .setPosition(origin.x, origin.y)
                .setScale(this.background.scaleX, this.background.scaleY)
                .setDepth(this.getWorldDepth(this.backgroundToScreen(wall.groundPoint).y));
        }
    }

    getWorldDepth(groundY) {
        return 10 + groundY / 10000;
    }

    updateWorldDepths() {
        for (const enemy of this.groundEnemies) {
            if (enemy.active) enemy.setDepth(this.getWorldDepth(enemy.y));
        }
        // Shots and explosions stay in front of the wall overlays.
        for (const enemy of this.enemyShips.getChildren()) {
            enemy.setDepth(this.getWorldDepth(enemy.y + (enemy.altitude || 0)));
        }
        for (const effect of this.groundExplosions) {
            if (effect.active) {
                effect.setDepth(blast_depth);
            }
        }
    }

    polygonIntersectsRectangle(points, rectangle) {
        const rectanglePoints = [
            { x: rectangle.left, y: rectangle.top },
            { x: rectangle.right, y: rectangle.top },
            { x: rectangle.right, y: rectangle.bottom },
            { x: rectangle.left, y: rectangle.bottom }
        ];

        if (points.some(point => Phaser.Geom.Rectangle.Contains(rectangle, point.x, point.y))) return true;
        if (rectanglePoints.some(point => this.pointInPolygon(point, points))) return true;

        for (let polygonIndex = 0; polygonIndex < points.length; polygonIndex++) {
            const polygonStart = points[polygonIndex];
            const polygonEnd = points[(polygonIndex + 1) % points.length];

            for (let rectangleIndex = 0; rectangleIndex < rectanglePoints.length; rectangleIndex++) {
                const rectangleStart = rectanglePoints[rectangleIndex];
                const rectangleEnd = rectanglePoints[(rectangleIndex + 1) % rectanglePoints.length];

                if (this.lineSegmentsIntersect(
                    polygonStart,
                    polygonEnd,
                    rectangleStart,
                    rectangleEnd
                )) return true;
            }
        }

        return false;
    }

    pointInPolygon(point, points) {
        let inside = false;

        for (let current = 0, previous = points.length - 1; current < points.length; previous = current++) {
            const a = points[current];
            const b = points[previous];
            const crosses = (a.y > point.y) !== (b.y > point.y) &&
                point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x;
            if (crosses) inside = !inside;
        }

        return inside;
    }

    lineSegmentsIntersect(a, b, c, d) {
        const cross = (start, end, point) =>
            (end.x - start.x) * (point.y - start.y) -
            (end.y - start.y) * (point.x - start.x);
        const onSegment = (start, end, point) =>
            point.x >= Math.min(start.x, end.x) &&
            point.x <= Math.max(start.x, end.x) &&
            point.y >= Math.min(start.y, end.y) &&
            point.y <= Math.max(start.y, end.y);
        const abC = cross(a, b, c);
        const abD = cross(a, b, d);
        const cdA = cross(c, d, a);
        const cdB = cross(c, d, b);

        if (((abC < 0 && abD > 0) || (abC > 0 && abD < 0)) &&
            ((cdA < 0 && cdB > 0) || (cdA > 0 && cdB < 0))) return true;

        return (abC === 0 && onSegment(a, b, c)) ||
            (abD === 0 && onSegment(a, b, d)) ||
            (cdA === 0 && onSegment(c, d, a)) ||
            (cdB === 0 && onSegment(c, d, b));
    }

    getShipBox() {
        // Use the full ship footprint so its nose and wings contact walls sooner.
        const width = this.player.displayWidth;
        const height = this.player.displayHeight;

        return new Phaser.Geom.Rectangle(
            this.player.x - width / 2,
            this.player.y + this.altitude - height / 2,
            width,
            height
        );
    }
    bulletHit(bullet, obj) {
        if (!obj.active) return;
        if (obj.isFuelTank) this.replenishFuel();
        const explosion = this.add.sprite(
            obj.x,
            obj.y,
            "explosion",
            6
        ).setScale(3).setDepth(blast_depth);
        explosion.mapSourcePoint = obj.mapSourcePoint;
        this.groundExplosions.push(explosion);
        explosion.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
            const position = this.backgroundToScreen(explosion.mapSourcePoint);
            const crater = this.add.sprite(position.x, position.y, "explosion", 11)
                .setScale(3)
                .setDepth(-9);
            crater.mapSourcePoint = explosion.mapSourcePoint;
            this.groundCraters.push(crater);
            const index = this.groundExplosions.indexOf(explosion);
            if (index !== -1) this.groundExplosions.splice(index, 1);
            explosion.destroy();
        });
        explosion.play("explosion_2");

        bullet.destroy();
        obj.destroy();
        this.score += 500;
    }

    bulletCanHit(bullet, obj) {
        return bullet.altitude <= obj.obstacleHeight;
    }

    updateFuelDisplay() {
        const segments = Math.ceil(this.fuelAmount / 10);
        this.fuelText.setText(`FUEL ${Math.ceil(this.fuelAmount)}% [${"|".repeat(segments)}${".".repeat(10 - segments)}]`);
        this.fuelText.setColor(this.fuelAmount <= 20 ? "#ff5555" : "#66ffcc");
    }

    updateFuel() {
        if (!this.fuelDepleted) {
            const dt = Math.min(this.game.loop.delta, 50) / 1000;
            this.fuelAmount = Math.max(0, this.fuelAmount - fuel_drain_per_second * dt);
            if (this.fuelAmount === 0) this.fuelDepleted = true;
        }
        this.updateFuelDisplay();
    }

    replenishFuel() {
        // Once the engine has stopped, an already airborne shot cannot cancel
        // the forced landing. A new game starts with a full tank.
        if (this.fuelDepleted || this.isPlayerCrashed) return;
        this.fuelAmount = Math.min(fuel_capacity, this.fuelAmount + fuel_tank_refill);
        this.updateFuelDisplay();
    }

    updateFuelDescent() {
        const groundY = this.player.y + this.altitude;
        const dt = Math.min(this.game.loop.delta, 50) / 1000;
        this.altitude = Math.max(0, this.altitude - fuel_descent_speed * dt);
        this.player.y = groundY - this.altitude;
        this.player.setFrame(0);
        this.player.body.updateFromGameObject();
        this.shadow.x = this.player.x;
        this.shadow.y = groundY;
        this.shadow.setScale(shadow_scale_low);
        if (this.altitude === 0) this.crashPlayer(true);
    }

    update() {
        if (this.isPlayerCrashed) return;

        this.updateBackgroundSequence();
        this.updateWallOverlay();
        this.updateGroundEnemies();
        this.updateGroundEffects();
        this.updateEnemyBursts();
        this.updateFuel();
        this.updatePlayer();
        if (this.isPlayerCrashed) return;
        this.updateZappers();
        this.updateEnemyShips();
        this.updateSatellites();
        this.updateBoss();
        this.updateBullets();
        this.updateWorldDepths();
        this.updateShadowVisibility();

        this.score += 1;
        this.scoreText.setText("SCORE " + this.score);
        this.altText.setText("ALT " + Math.floor(this.altitude));
        this.updateAltimeter();
        if (Phaser.Input.Keyboard.JustDown(this.keys.V)) {
            const views = ["X", "Y", "Z"];
            this.minimap.view = views[(views.indexOf(this.minimap.view) + 1) % views.length];
        }
        this.updateMinimap();
    }

    getPlayerMapPosition() {
        const sourceX = (this.player.x - this.background.x) / this.background.scaleX +
            this.background.width / 2;
        const groundY = this.player.y + this.altitude;
        const sourceY = (groundY - this.background.y) / this.background.scaleY +
            this.background.height / 2;
        return { ...this.backgroundPointToMap({ x: sourceX, y: sourceY }), z: this.altitude };
    }

    backgroundPointToMap(point) {
        const offsetX = point.x - enemy_map_anchor.x;
        const offsetY = point.y - enemy_map_anchor.y;
        const determinant = enemy_map_column_step.x * enemy_map_row_step.y -
            enemy_map_row_step.x * enemy_map_column_step.y;

        return {
            x: enemy_map_anchor.column +
                (offsetX * enemy_map_row_step.y - enemy_map_row_step.x * offsetY) / determinant,
            y: enemy_map_anchor.row +
                (enemy_map_column_step.x * offsetY - offsetX * enemy_map_column_step.y) / determinant
        };
    }

    createLevelThreeRadar() {
        const rows = this.cache.text.get("enemy_map_2").split(/\r?\n/)
            .filter(line => /^[.WwFGRSPB]+$/.test(line));
        this.levelThreeRadarColumns = Math.max(...rows.map(row => row.length)) - 1;
        this.levelThreeRadar = { walls: [], obstacles: [] };
        rows.forEach((line, row) => [...line].forEach((symbol, column) => {
            if (symbol === "W" || symbol === "w") {
                this.levelThreeRadar.walls.push({
                    height: symbol === "W" ? 180 : 60,
                    mapPoints: [
                        { x: column - 0.5, y: row - 0.5 },
                        { x: column + 0.5, y: row - 0.5 },
                        { x: column + 0.5, y: row + 0.5 },
                        { x: column - 0.5, y: row + 0.5 }
                    ]
                });
            } else if (ground_enemy_heights[symbol] !== undefined) {
                this.levelThreeRadar.obstacles.push({
                    active: true, mapColumn: column, mapRow: row,
                    obstacleHeight: ground_enemy_heights[symbol]
                });
            }
        }));
    }

    levelThreePointToMap(point) {
        const section = background_sections[2];
        const stepX = (section.exit.x - section.entry.x) / this.levelThreeRadarColumns;
        const stepY = (section.exit.y - section.entry.y) / this.levelThreeRadarColumns;
        const dx = point.x - section.entry.x;
        const dy = point.y - section.entry.y;
        const determinant = stepX * enemy_map_row_step.y - stepY * enemy_map_row_step.x;
        return {
            x: (dx * enemy_map_row_step.y - dy * enemy_map_row_step.x) / determinant,
            y: 3 + (stepX * dy - stepY * dx) / determinant
        };
    }

    getMinimapData() {
        // Pick the section under the ship, including transitions and course loops.
        let index = 0;
        let nearest = Infinity;
        this.backgrounds.forEach((background, candidate) => {
            const section = background_sections[candidate];
            const sourceX = (this.player.x - background.x) / background.scaleX + background.width / 2;
            const distance = Math.max(section.entry.x - sourceX, 0, sourceX - section.exit.x);
            if (distance < nearest) { nearest = distance; index = candidate; }
        });
        if (index === 0) {
            return { level: 1 + 3 * (this.backgrounds[0].courseLap || 0), player: this.getPlayerMapPosition(), walls: this.walls, obstacles: this.groundEnemies };
        }
        const background = this.backgrounds[index];
        const sourcePoint = (x, y) => ({
            x: (x - background.x) / background.scaleX + background.width / 2,
            y: (y - background.y) / background.scaleY + background.height / 2
        });
        if (background_sections[index].isSpace) {
            return {
                level: 2 + 3 * (background.courseLap || 0), isSpace: true,
                player: { x: 0, y: 3, z: this.altitude }, walls: [], obstacles: []
            };
        }
        const player = this.levelThreePointToMap(sourcePoint(this.player.x, this.player.y + this.altitude));
        const obstacles = [...this.levelThreeRadar.obstacles];
        for (const zapper of this.zappers) {
            const point = this.levelThreePointToMap(zapper.sourcePoint);
            obstacles.push({
                active: true, mapColumn: point.x, mapRow: point.y,
                obstacleHeight: 120, radarColor: 0x00ffff
            });
        }
        if (this.boss && this.boss.active) {
            const point = this.levelThreePointToMap(sourcePoint(this.boss.x, this.boss.y + this.boss.altitude));
            obstacles.push({
                active: true, mapColumn: point.x, mapRow: point.y,
                obstacleHeight: this.boss.altitude, radarColor: 0xff66ff
            });
        }
        return { level: 3 + 3 * (background.courseLap || 0), player: { ...player, z: this.altitude }, walls: this.levelThreeRadar.walls, obstacles };
    }

    updateMinimap() {
        const radar = this.minimap;
        const plotLeft = radar.x + radar.padding;
        const plotRight = radar.x + radar.width - radar.padding;
        const plotTop = radar.y + radar.headerHeight + radar.padding;
        const plotBottom = radar.y + radar.height - radar.padding - 14;
        const plotWidth = plotRight - plotLeft;
        const plotHeight = plotBottom - plotTop;
        const graphics = this.minimapGraphics;
        const view = radar.view;
        const data = this.getMinimapData();
        const player = data.player;
        const travelBehind = radar_travel_behind;
        const travelAhead = radar_travel_ahead;
        const longitudinalX = x => plotLeft + Phaser.Math.Clamp(
            (x - player.x + travelBehind) / (travelBehind + travelAhead), 0, 1
        ) * plotWidth;
        const laneX = y => plotLeft + Phaser.Math.Clamp(y / 6, 0, 1) * plotWidth;
        const altitudeY = z => plotBottom - Phaser.Math.Clamp(z / altitude_max, 0, 1) * plotHeight;
        const laneY = y => plotTop + Phaser.Math.Clamp(y / 6, 0, 1) * plotHeight;

        graphics.clear();
        graphics.fillStyle(0x02090d, 0.88);
        graphics.fillRoundedRect(radar.x, radar.y, radar.width, radar.height, 5);
        graphics.lineStyle(2, 0x2aa67b, 0.9);
        graphics.strokeRoundedRect(radar.x, radar.y, radar.width, radar.height, 5);
        graphics.lineStyle(1, 0x194e43, 0.75);
        graphics.lineBetween(radar.x, radar.y + radar.headerHeight, radar.x + radar.width, radar.y + radar.headerHeight);

        for (let column = 0; column <= 6; column++) {
            const x = plotLeft + column / 6 * plotWidth;
            graphics.lineStyle(1, 0x164238, column === 0 || column === 6 ? 0.8 : 0.4);
            graphics.lineBetween(x, plotTop, x, plotBottom);
        }
        for (let band = 0; band <= 3; band++) {
            const y = plotTop + band / 3 * plotHeight;
            graphics.lineStyle(1, 0x164238, band === 3 ? 0.9 : 0.4);
            graphics.lineBetween(plotLeft, y, plotRight, y);
        }

        for (const wall of data.walls) {
            const minColumn = Math.min(...wall.mapPoints.map(point => point.x));
            const maxColumn = Math.max(...wall.mapPoints.map(point => point.x));
            const minRow = Math.min(...wall.mapPoints.map(point => point.y));
            const maxRow = Math.max(...wall.mapPoints.map(point => point.y));
            const visible = view === "Z"
                ? maxColumn >= player.x - 2.5 && minColumn <= player.x + 2.5
                : maxColumn >= player.x - travelBehind && minColumn <= player.x + travelAhead;
            if (!visible) continue;

            const left = view === "Z"
                ? laneX(minRow)
                : longitudinalX(minColumn);
            const right = view === "Z"
                ? laneX(maxRow)
                : longitudinalX(maxColumn);
            const top = view === "X" ? laneY(minRow) : altitudeY(wall.height);
            const bottom = view === "X" ? laneY(maxRow) : plotBottom;

            // Above view uses axis-aligned footprints, not the angled artwork.
            const color = wall.height >= 150 ? 0x739dff : 0x91d5ef;
            graphics.fillStyle(color, 0.45);
            graphics.lineStyle(1, color, 0.9);
            graphics.fillRect(left, top, right - left, bottom - top);
            graphics.strokeRect(left, top, right - left, bottom - top);
        }

        const visibleObstacles = data.obstacles
            .filter(enemy => {
                if (!enemy.active) return false;
                const distance = enemy.mapColumn - player.x;
                return view === "Z"
                    ? Math.abs(distance) <= 2.5
                    : distance >= -travelBehind && distance <= travelAhead;
            })
            .sort((a, b) =>
                Math.abs(a.mapColumn - player.x) - Math.abs(b.mapColumn - player.x)
            );

        for (const obstacle of visibleObstacles) {
            const isNearest = obstacle === visibleObstacles[0];
            graphics.fillStyle(obstacle.radarColor ?? (isNearest ? 0xffb84d : 0xff5d5d), isNearest ? 1 : 0.78);
            if (view === "X") {
                const x = longitudinalX(obstacle.mapColumn);
                const y = laneY(obstacle.mapRow);
                const size = 5 + obstacle.obstacleHeight / 14;
                graphics.fillRect(x - size / 2, y - size / 2, size, size);
                if (isNearest) {
                    graphics.lineStyle(1, 0xffd18a, 0.9);
                    graphics.strokeCircle(x, y, size);
                }
            } else {
                const x = view === "Z" ? laneX(obstacle.mapRow) : longitudinalX(obstacle.mapColumn);
                const top = altitudeY(obstacle.obstacleHeight);
                graphics.fillRect(x - 3, top, 6, plotBottom - top);
                if (isNearest) {
                    graphics.lineStyle(1, 0xffd18a, 0.9);
                    graphics.strokeRect(x - 5, top - 2, 10, plotBottom - top + 4);
                }
            }
        }

        const playerX = view === "Z" ? laneX(player.y) : longitudinalX(player.x);
        const playerY = view === "X" ? laneY(player.y) : altitudeY(player.z);
        graphics.fillStyle(0x66ffcc, 1);
        graphics.fillTriangle(playerX + 7, playerY, playerX - 6, playerY - 5, playerX - 6, playerY + 5);
        graphics.lineStyle(1, 0xb8ffe9, 0.9);
        graphics.strokeCircle(playerX, playerY, radar_ship_radius);

        const nearest = visibleObstacles[0];
        const obstacleReadout = nearest
            ? ` | O X${nearest.mapColumn.toFixed(0)} Y${nearest.mapRow.toFixed(1)} H${nearest.obstacleHeight}`
            : " | O --";
        this.minimapReadout.setText(
            `ZAX X${player.x.toFixed(0)} Y${player.y.toFixed(1)} Z${Math.floor(player.z)}${obstacleReadout}`
        );
        this.minimapTitle.setText(
            `${data.isSpace ? "SPACE" : `L${data.level}`} ${view}: ${view === "X" ? "ABOVE" : view === "Y" ? "SIDE" : "BEHIND"}`
        );
        this.minimapViewButtons.forEach(button => {
            const selected = button.text === view;
            button.setColor(selected ? "#071712" : "#78958d");
            button.setBackgroundColor(selected ? "#66ffcc" : "#071712");
        });
    }

    updateAltimeter() {
        // Match the radar's ground-to-maximum scale; minimum flight altitude isn't zero.
        const altitudeRatio = Phaser.Math.Clamp(
            this.altitude / altitude_max,
            0,
            1
        );
        const filledFrames = altitudeRatio * this.altimeter.length * altimeter_frame_max;

        // The gauge fills from L at the bottom toward H at the top.
        this.altimeter.forEach((section, index) => {
            const sectionsBelow = this.altimeter.length - index - 1;
            const sectionFrame = Phaser.Math.Clamp(
                Math.round(filledFrames - sectionsBelow * altimeter_frame_max),
                0,
                altimeter_frame_max
            );
            section.setFrame(sectionFrame);
        });
    }

    getPlayerMotion() {
        const climb = this.cursors.up.isDown || this.keys.Z.isDown;
        const descend = this.cursors.down.isDown || this.keys.X.isDown;
        return {
            vx: this.cursors.right.isDown ? 110 : this.cursors.left.isDown ? -220 : 0,
            vz: (Number(climb) - Number(descend)) * 60
        };
    }

    updatePlayer() {
        if (this.fuelDepleted) {
            this.updateFuelDescent();
            return;
        }
        // Avoid a visible jump after a stalled frame or returning to the tab.
        const dt = Math.min(this.game.loop.delta, 50) / 1000;
        const previousAltitude = this.altitude;
        const { vx, vz } = this.getPlayerMotion();
        this.player.setFrame(vz > 1 ? 1 : vx > 1 ? 2 : 0);
        this.altitude += vz * dt;

        // Clamp height BEFORE projecting the ship. Holding an altitude key at
        // either limit must not move the ground footprint (or its shadow).
        this.altitude = Phaser.Math.Clamp(this.altitude, altitude_min, altitude_max);
        const previousIsoY = this.player.y - this.player.x * 0.5;
        this.player.x = Phaser.Math.Clamp(this.player.x + vx * dt,
            this.playerBounds.minX, this.playerBounds.maxX);
        const isoY = previousIsoY - (this.altitude - previousAltitude);
        // Project from fixed isometric bounds. Lateral steering preserves isoY,
        // including at the X edges, where no further diagonal movement occurs.
        this.player.y = isoY + this.player.x * 0.5;
        this.player.body.updateFromGameObject();

        this.shadow.x = this.player.x;
        let hitWall = false;
        for (const wall of this.walls) {
            if (this.wallIntersectsBounds(wall, this.player.getBounds())) {
                hitWall = !GOD_MODE;
                break;
            }
        }

        this.shadow.y = this.player.y + this.altitude;
        const shadowAltitudeRatio = Phaser.Math.Clamp(
            (this.altitude - altitude_min) / (altitude_max - altitude_min),
            0,
            1
        );
        const shadowScale = Phaser.Math.Linear(shadow_scale_low, shadow_scale_high, shadowAltitudeRatio);
        this.shadow.setScale(shadowScale);

        if (hitWall && !this.isHittingWall) {
            this.crashIntoWall();
        }
        this.shadow.setAngle(hitWall ? -45 : 0);
        this.isHittingWall = hitWall;

        if (this.isPlayerCrashed) return;

        if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) {
            this.shoot();
        }
    }

    shoot() {
        const noseByFrame = [
            { x: 23, y: 0 },
            { x: 21, y: 0 },
            { x: 23, y: 1 }
        ];
        const frameIndex = Number(this.player.frame.name);
        const nose = noseByFrame[frameIndex] || noseByFrame[0];
        const noseX = this.player.x +
            (nose.x - this.player.frame.realWidth * this.player.originX) * this.player.scaleX;
        const noseY = this.player.y +
            (nose.y - this.player.frame.realHeight * this.player.originY) * this.player.scaleY;
        const b = this.bullets.create(
            noseX,
            noseY,
            "green_burst"
        ).setOrigin(0, 1).setDisplaySize(36, 21).setDepth(blast_depth);

        b.setVelocity(420, -210);
        b.altitude = this.altitude;
        b.life = 900;
    }

    updateBullets() {
        this.bullets.children.each(b => {
            const bulletBounds = b.getBounds();
            let hitWall = false;

            for (const wall of this.walls) {
                if (this.wallIntersectsBounds(wall, bulletBounds)) {
                    hitWall = true;
                    break;
                }
            }

            if (hitWall) {
                const explosion = this.add.sprite(
                    bulletBounds.centerX,
                    bulletBounds.centerY,
                    "explosion",
                    8
                ).setScale(3).setDepth(blast_depth);
                explosion.altitude = b.altitude;
                explosion.mapSourcePoint = {
                    x: (explosion.x - this.background.x) / this.background.scaleX +
                        this.background.width / 2,
                    y: (explosion.y - this.background.y) / this.background.scaleY +
                        this.background.height / 2
                };
                this.groundExplosions.push(explosion);
                explosion.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
                    const index = this.groundExplosions.indexOf(explosion);
                    if (index !== -1) this.groundExplosions.splice(index, 1);
                    explosion.destroy();
                });
                explosion.play("explosion_3");
                b.destroy();
                return;
            }

            b.life -= this.game.loop.delta;
            if (b.life <= 0 || b.x > W + 50 || b.y < -50) b.destroy();
        });
    }


}

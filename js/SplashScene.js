import { GameScene } from "./GameScene.js";
import { W, H } from "./config.js";

// zaxxon.mp4: score table, cyan title reveal, then an automated flight.
// Inherit the game so the attract flight uses exactly the same movement limits.
export class SplashScene extends GameScene {
    constructor() {
        super("SplashScene");
    }

    create() {
        super.create();
        this.cameras.main.setBackgroundColor("#000000");
        this.startedAt = this.time.now;
        this.nextDemoShot = 0;
        this.starting = false;
        [this.scoreText, this.altText, this.fuelText, this.debugButton, this.minimapGraphics,
        this.minimapTitle, this.minimapReadout, ...this.minimapViewButtons]
            .forEach(object => object.setVisible(false));

        // Synthetic controls are separate from the keyboard used to start play.
        const key = () => ({ isDown: false, isUp: true, _justDown: false });
        this.cursors = { left: key(), right: key(), up: key(), down: key() };
        this.keys = { Z: key(), X: key(), SPACE: key(), V: key() };

        const label = (x, y, value, color = "#00ffff", size = 22) =>
            this.add.text(x, y, value, {
                fontFamily: "monospace", fontSize: size, fontStyle: "bold", color
            }).setDepth(2002);
        this.arcadeTop = label(36, 8, "TOP 008900\n1UP 003700");
        this.fuel = label(46, H - 58, "FUEL  E >>>>>>>>>>>>>>>>>> F", "#ffff00", 20);
        label(W - 228, H - 28, "© SEGA 1982", "#ddddff", 20);
        this.prompt = label(W / 2, H - 30, "ENTER / SPACE / CLICK TO START", "#ffff00", 16)
            .setOrigin(0.5);
        this.enemyLabel = label(W - 170, H - 128, "ENEMY\nPLANE\n  =20", "#ddddff", 20);

        this.title = this.add.graphics().setDepth(2001);
        this.titleShip = this.add.sprite(276, 194, "ship", 0).setScale(3).setDepth(2002);
        const glyphs = {
            Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
            A: ["01110", "11011", "10001", "11111", "10001", "10001", "10001"],
            X: ["10001", "11011", "01010", "00100", "01010", "11011", "10001"],
            O: ["01110", "11011", "10001", "10001", "10001", "11011", "01110"],
            N: ["10001", "11001", "11001", "10101", "10011", "10011", "10001"]
        };
        this.drawTitle = count => {
            this.title.clear().fillStyle(0x00eeee);
            const pixel = 16;
            const left = (W - 35 * pixel) / 2;
            for (let i = 0; i < count; i++) {
                glyphs["ZAXXON"[i]].forEach((row, y) => {
                    [...row].forEach((bit, x) => {
                        if (bit === "1") this.title.fillRect(left + (i * 6 + x) * pixel,
                            210 + y * pixel, pixel, pixel);
                    });
                });
            }
            this.title.fillRect(left, 326, Math.max(0, count * 6 - 1) * pixel, 12);
        };

        this.scores = this.add.container(0, 0).setDepth(2003);
        this.scores.add(this.add.rectangle(0, 0, W, H - 145, 0x000000).setOrigin(0));
        const scoreLabel = (x, y, text, color) => {
            const object = label(x, y, text, color).setOrigin(0.5, 0);
            this.scores.add(object);
        };
        scoreLabel(W / 2, 100, "INSERT COIN", "#ffff00");
        scoreLabel(W / 2, 140, "1 PLAYER  - 1 CREDIT", "#00ffff");
        scoreLabel(W / 2, 175, "2 PLAYERS - 2 CREDITS", "#00ffff");
        scoreLabel(W / 2, 230, "HIGH SCORES", "#ffff00");
        scoreLabel(W / 2 - 140, 270, "1 008900\n2 007400\n3 006600", "#00ff00");
        scoreLabel(W / 2 + 140, 270, "4 005100\n5 004300\n6 003700", "#00ff00");
        scoreLabel(W / 2, 400, "CREDIT 00", "#ffff00");

        const start = () => {
            if (this.starting) return;
            this.starting = true;
            this.scene.start("GameScene");
        };
        this.input.keyboard.on("keydown-ENTER", start);
        this.input.keyboard.on("keydown-SPACE", start);
        this.input.once("pointerdown", start);
        this.events.once("shutdown", () => {
            this.input.keyboard.off("keydown-ENTER", start);
            this.input.keyboard.off("keydown-SPACE", start);
        });
        this.update();
    }

    // Attract mode keeps flying through collisions until its loop finishes.
    crashPlayer() { }
    crashIntoWall() { }

    getPlayerMotion() {
        const t = Math.max(0, (this.time.now - this.startedAt - 10000) / 1000);
        const targetX = this.playerBounds.minX +
            (this.playerBounds.maxX - this.playerBounds.minX) * (0.5 + 0.45 * Math.sin(t * 0.65));
        // Begin at the spawn altitude rather than chasing an initial height jump.
        const targetAltitude = 130 + 110 * Math.sin(t * 0.5 + Math.asin(30 / 110));
        // Continuous proportional steering eases toward the path without the
        // old dead zone's repeated key presses, stops, and bank-frame flicker.
        return {
            vx: Phaser.Math.Clamp((targetX - this.player.x) * 6, -220, 110),
            vz: Phaser.Math.Clamp((targetAltitude - this.altitude) * 6, -60, 60)
        };
    }

    update() {
        const elapsed = this.time.now - this.startedAt;
        if (elapsed >= 30000) {
            this.scene.restart();
            return;
        }
        const scoresVisible = elapsed < 2000;
        const demo = elapsed >= 10000;
        this.scores.setVisible(scoresVisible);
        this.title.setVisible(!scoresVisible && !demo);
        this.titleShip.setVisible(!scoresVisible && !demo);
        this.player.setVisible(demo);
        this.shadow.setVisible(demo);
        this.backgrounds.forEach(background => background.setVisible(!scoresVisible));
        [this.H, this.L, ...this.altimeter, this.fuel, this.enemyLabel]
            .forEach(object => object.setVisible(!scoresVisible));
        this.prompt.setVisible(Math.floor(elapsed / 650) % 2 === 0);
        if (!demo) {
            this.drawTitle(Math.min(6, Math.max(0, Math.floor((elapsed - 2000) / 900) + 1)));
            return;
        }
        super.update();
        this.fuel.setText(`FUEL ${Math.ceil(this.fuelAmount)}% E ${">".repeat(Math.ceil(this.fuelAmount / 5))} F`);
        if (this.time.now >= this.nextDemoShot) {
            this.shoot();
            this.nextDemoShot = this.time.now + 280;
        }
    }
}

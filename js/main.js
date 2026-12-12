import { GameScene } from "./GameScene.js";
import { SplashScene } from "./SplashScene.js";
import { W, H } from "./config.js";

const config = {
    type: Phaser.AUTO,
    width: W,
    height: H,
    pixelArt: true,
    backgroundColor: "#081018",
    physics: {
        default: "arcade",
        arcade: { debug: false }
    },
    scene: [SplashScene, GameScene]
};

new Phaser.Game(config);


import Phaser from 'phaser';
import {
  ALL_COLOR_IDS,
  BOARD_LEFT,
  BOARD_RIGHT,
  BOARD_TOP,
  BOARD_WIDTH,
  BUBBLE_COLORS,
  BUBBLE_DIAMETER,
  BUBBLE_RADIUS,
  BubbleColorId,
  DANGER_LINE_Y,
  GAME_HEIGHT,
  GAME_WIDTH,
  LAUNCHER_X,
  LAUNCHER_Y,
  MAX_AIM_ANGLE,
  MIN_AIM_ANGLE,
  ROW_HEIGHT,
  SHOT_SPEED,
} from '../game/constants';
import { gridToPixel, HexGrid } from '../game/hexGrid';
import { getLevelData } from '../game/levels';
import { sound } from '../game/sound';
import { loadSaveData, writeSaveData } from '../game/storage';
import { generateGameTextures, getBubbleTextureKey } from '../game/textures';

interface BubbleNode {
  color: BubbleColorId;
  sprite: Phaser.GameObjects.Image;
}

interface ActiveShot {
  color: BubbleColorId;
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
}

type GameState = 'ready' | 'shooting' | 'animating' | 'won' | 'lost';

export class GameScene extends Phaser.Scene {
  private grid = new HexGrid<BubbleNode>();
  private state: GameState = 'ready';

  private levelIndex = 0;
  private highestUnlockedStage = 0;
  private score = 0;
  private highScore = 0;
  private ceilingOffsetRows = 0;
  private shotsPerDrop = 6;
  private shotsUntilDrop = 6;

  private aimAngle = -Math.PI / 2;
  private isPointerAiming = false;
  private isAimCancelled = false;
  private inputLockedUntil = 0;
  private isStageSelectOpen = false;

  private boundWindowPointerMove?: (ev: PointerEvent) => void;
  private boundWindowPointerDown?: (ev: PointerEvent) => void;
  private boundWindowPointerUp?: (ev: PointerEvent) => void;

  private currentColor: BubbleColorId = 'red';
  private nextColor: BubbleColorId = 'blue';

  private activeShot: ActiveShot | null = null;

  // Visual elements
  private ceilingGraphic!: Phaser.GameObjects.Graphics;
  private aimGuideGraphic!: Phaser.GameObjects.Graphics;
  private launcherArrow!: Phaser.GameObjects.Graphics;
  private currentBubbleSprite!: Phaser.GameObjects.Image;
  private nextBubbleSprite!: Phaser.GameObjects.Image;
  private swapHitZone!: Phaser.GameObjects.Zone;

  // HUD
  private levelText!: Phaser.GameObjects.Text;
  private levelNameText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private bestScoreText!: Phaser.GameObjects.Text;
  private dropDotsGraphic!: Phaser.GameObjects.Graphics;
  private muteButtonText!: Phaser.GameObjects.Text;
  private shootButtonContainer!: Phaser.GameObjects.Container;

  // Overlay & Stage Select
  private overlayContainer!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Text;
  private overlaySubtitle!: Phaser.GameObjects.Text;
  private overlayButtonText!: Phaser.GameObjects.Text;
  private stageSelectContainer?: Phaser.GameObjects.Container;

  // Keyboard
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    const saved = loadSaveData();
    sound.muted = saved.muted;
    this.highScore = saved.highScore;
    this.highestUnlockedStage = saved.highestUnlockedStage;
    this.score = saved.currentScore;

    generateGameTextures(this);
    this.buildBackgroundAndFrame();
    this.buildLauncher();
    this.buildHud();
    this.buildOverlay();
    this.setupInput();
    this.loadLevel(saved.currentStage, false);
  }

  private persistProgress(stageOverride?: number, scoreOverride?: number): void {
    writeSaveData({
      currentStage: stageOverride ?? this.levelIndex,
      highestUnlockedStage: this.highestUnlockedStage,
      highScore: this.highScore,
      currentScore: scoreOverride ?? this.score,
      muted: sound.muted,
    });
  }

  private getCeilingY(): number {
    return BOARD_TOP + this.ceilingOffsetRows * ROW_HEIGHT;
  }

  private buildBackgroundAndFrame(): void {
    const bg = this.add.graphics();
    // Deep arcade navy background
    bg.fillGradientStyle(0x0f172a, 0x0f172a, 0x1e1b4b, 0x0f172a, 1);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Playfield backdrop
    bg.fillStyle(0x0b1222, 0.9);
    bg.fillRoundedRect(BOARD_LEFT - 6, BOARD_TOP - 6, BOARD_WIDTH + 12, GAME_HEIGHT - BOARD_TOP - 16, 12);

    // Subtle vertical guide stripes
    bg.lineStyle(1, 0x1e293b, 0.45);
    for (let x = BOARD_LEFT + BUBBLE_DIAMETER; x < BOARD_RIGHT; x += BUBBLE_DIAMETER) {
      bg.lineBetween(x, BOARD_TOP, x, DANGER_LINE_Y);
    }

    // Playfield side walls
    bg.lineStyle(4, 0x38bdf8, 0.65);
    bg.strokeRoundedRect(
      BOARD_LEFT - 4,
      BOARD_TOP - 4,
      BOARD_WIDTH + 8,
      GAME_HEIGHT - BOARD_TOP - 20,
      10
    );

    // Danger line (dashed)
    const dashLen = 10;
    const gapLen = 8;
    bg.lineStyle(2, 0xf43f5e, 0.65);
    for (let x = BOARD_LEFT + 6; x < BOARD_RIGHT - 6; x += dashLen + gapLen) {
      bg.lineBetween(x, DANGER_LINE_Y, Math.min(x + dashLen, BOARD_RIGHT - 6), DANGER_LINE_Y);
    }

    this.add
      .text(BOARD_RIGHT - 8, DANGER_LINE_Y - 14, 'DANGER LINE', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fb7185',
        letterSpacing: 1.5,
      })
      .setOrigin(1, 0.5)
      .setAlpha(0.75);

    this.ceilingGraphic = this.add.graphics().setDepth(4);
    this.aimGuideGraphic = this.add.graphics().setDepth(5);
  }

  private buildLauncher(): void {
    // Launcher base pedestal
    const pedestal = this.add.graphics().setDepth(6);
    pedestal.fillStyle(0x1e293b, 1);
    pedestal.lineStyle(2, 0x475569, 1);
    pedestal.fillCircle(LAUNCHER_X, LAUNCHER_Y, 42);
    pedestal.strokeCircle(LAUNCHER_X, LAUNCHER_Y, 42);

    // Rotating pointer arrow
    this.launcherArrow = this.add.graphics().setDepth(7);
    this.launcherArrow.setPosition(LAUNCHER_X, LAUNCHER_Y);
    this.launcherArrow.fillStyle(0x38bdf8, 0.9);
    this.launcherArrow.fillTriangle(52, 0, 32, -10, 32, 10);
    this.launcherArrow.lineStyle(3, 0x7dd3fc, 0.9);
    this.launcherArrow.lineBetween(18, 0, 38, 0);

    // Current bubble sitting in the launcher
    this.currentBubbleSprite = this.add
      .image(LAUNCHER_X, LAUNCHER_Y, getBubbleTextureKey('red'))
      .setDepth(8);

    // Next bubble tray (bottom-left) — tap to swap!
    const nextX = BOARD_LEFT + 54;
    const nextY = LAUNCHER_Y + 8;

    const tray = this.add.graphics().setDepth(6);
    tray.fillStyle(0x1e293b, 0.95);
    tray.lineStyle(2, 0x475569, 0.9);
    tray.fillCircle(nextX, nextY, 29);
    tray.strokeCircle(nextX, nextY, 29);

    this.add
      .text(nextX, nextY + 38, 'NEXT / SWAP', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(6);

    this.nextBubbleSprite = this.add
      .image(nextX, nextY, getBubbleTextureKey('blue'))
      .setScale(0.78)
      .setDepth(8);

    this.swapHitZone = this.add
      .zone(nextX, nextY, 72, 72)
      .setInteractive({ useHandCursor: true })
      .setDepth(12);

    this.swapHitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      sound.unlock();
      this.swapBubbles();
    });

    // Ceiling drop countdown tucked cleanly under the danger line (left side)
    this.add
      .text(BOARD_LEFT + 8, DANGER_LINE_Y + 16, 'CEILING', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#94a3b8',
        letterSpacing: 1,
      })
      .setOrigin(0, 0.5)
      .setDepth(6);

    this.dropDotsGraphic = this.add.graphics().setDepth(7);

    // Dedicated SHOOT button (bottom-right) — great for mobile thumb firing without disturbing aim
    const shootX = BOARD_RIGHT - 56;
    const shootY = LAUNCHER_Y + 8;

    this.shootButtonContainer = this.add.container(shootX, shootY).setDepth(11);

    const shootBg = this.add.graphics();
    shootBg.fillStyle(0x0284c7, 1);
    shootBg.lineStyle(3, 0x38bdf8, 1);
    shootBg.fillCircle(0, 0, 34);
    shootBg.strokeCircle(0, 0, 34);

    // Subtle top highlight arc
    shootBg.fillStyle(0x7dd3fc, 0.25);
    shootBg.fillCircle(0, -8, 22);

    const shootLabel = this.add
      .text(0, 0, 'SHOOT', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        letterSpacing: 0.8,
      })
      .setOrigin(0.5);

    this.shootButtonContainer.add([shootBg, shootLabel]);

    const shootHitZone = this.add
      .zone(shootX, shootY, 88, 88)
      .setInteractive({ useHandCursor: true })
      .setDepth(12);

    shootHitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      sound.unlock();
      if (this.isStageSelectOpen || this.state !== 'ready' || this.time.now < this.inputLockedUntil) return;

      this.tweens.killTweensOf(this.shootButtonContainer);
      this.shootButtonContainer.setScale(1);
      this.tweens.add({
        targets: this.shootButtonContainer,
        scale: 0.88,
        duration: 65,
        yoyo: true,
      });

      this.fireShot();
    });
  }

  private buildHud(): void {
    // Top bar background
    const hudBg = this.add.graphics().setDepth(10);
    hudBg.fillStyle(0x0f172a, 0.95);
    hudBg.fillRect(0, 0, GAME_WIDTH, BOARD_TOP - 10);

    this.levelText = this.add
      .text(BOARD_LEFT, 14, 'STAGE 1 ▾', {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#38bdf8',
      })
      .setDepth(11);

    this.levelNameText = this.add
      .text(BOARD_LEFT, 36, 'WARM-UP', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setDepth(11);

    const stageSelectZone = this.add
      .zone(BOARD_LEFT + 62, 32, 128, 48)
      .setInteractive({ useHandCursor: true })
      .setDepth(12);

    stageSelectZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      sound.unlock();
      if (this.state === 'shooting' || this.state === 'animating') return;
      if (this.isStageSelectOpen) {
        this.closeStageSelect();
      } else {
        this.openStageSelect();
      }
    });

    this.scoreText = this.add
      .text(GAME_WIDTH / 2, 11, '0', {
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5, 0)
      .setDepth(11);

    this.bestScoreText = this.add
      .text(GAME_WIDTH / 2, 38, `BEST ${this.highScore.toLocaleString()}`, {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#94a3b8',
        letterSpacing: 1,
      })
      .setOrigin(0.5, 0)
      .setDepth(11);

    // Mute button
    this.muteButtonText = this.add
      .text(BOARD_RIGHT - 62, 30, sound.muted ? 'MUTE' : 'SFX', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: sound.muted ? '#94a3b8' : '#e2e8f0',
        backgroundColor: '#1e293b',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setInteractive({ useHandCursor: true });

    this.muteButtonText.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      sound.unlock();
      const muted = sound.toggleMute();
      this.muteButtonText.setText(muted ? 'MUTE' : 'SFX');
      this.muteButtonText.setColor(muted ? '#94a3b8' : '#e2e8f0');
      this.persistProgress();
    });

    // Restart button
    const restartBtn = this.add
      .text(BOARD_RIGHT - 16, 30, '↻', {
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        backgroundColor: '#1e293b',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setInteractive({ useHandCursor: true });

    restartBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      sound.unlock();
      this.loadLevel(this.levelIndex, false);
    });
  }

  private buildOverlay(): void {
    this.overlayContainer = this.add.container(0, 0).setDepth(30).setVisible(false);

    const dimmer = this.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x020617,
      0.78
    );

    const card = this.add.graphics();
    card.fillStyle(0x1e293b, 1);
    card.lineStyle(3, 0x38bdf8, 0.9);
    card.fillRoundedRect(GAME_WIDTH / 2 - 165, GAME_HEIGHT / 2 - 120, 330, 240, 18);
    card.strokeRoundedRect(GAME_WIDTH / 2 - 165, GAME_HEIGHT / 2 - 120, 330, 240, 18);

    this.overlayTitle = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 64, 'STAGE CLEAR!', {
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#38bdf8',
      })
      .setOrigin(0.5);

    this.overlaySubtitle = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 14, 'Score: 0', {
        fontSize: '18px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);

    const btnBg = this.add.graphics();
    btnBg.fillStyle(0x0ea5e9, 1);
    btnBg.fillRoundedRect(GAME_WIDTH / 2 - 96, GAME_HEIGHT / 2 + 34, 192, 52, 12);

    this.overlayButtonText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 60, 'NEXT STAGE', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const btnZone = this.add
      .zone(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 60, 192, 52)
      .setInteractive({ useHandCursor: true });

    btnZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      sound.unlock();
      if (this.state === 'won') {
        this.loadLevel(this.levelIndex + 1, false);
      } else {
        this.loadLevel(this.levelIndex, true);
      }
    });

    this.overlayContainer.add([
      dimmer,
      card,
      this.overlayTitle,
      this.overlaySubtitle,
      btnBg,
      this.overlayButtonText,
      btnZone,
    ]);
  }

  private setupInput(): void {
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
      this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
      this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
      this.keyS = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
      this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
      this.keyR = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);

      this.keySpace.on('down', () => {
        sound.unlock();
        if (this.state === 'ready') this.fireShot();
        else if (this.state === 'won') this.loadLevel(this.levelIndex + 1, false);
        else if (this.state === 'lost') this.loadLevel(this.levelIndex, false);
      });

      this.keyW.on('down', () => {
        sound.unlock();
        if (this.state === 'ready') this.fireShot();
      });

      this.keyS.on('down', () => {
        sound.unlock();
        this.swapBubbles();
      });

      this.keyR.on('down', () => {
        sound.unlock();
        this.loadLevel(this.levelIndex, false);
      });
    }

    this.input.on(
      'pointerdown',
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        sound.unlock();
        if (this.isStageSelectOpen || this.state !== 'ready' || this.time.now < this.inputLockedUntil) return;
        if (currentlyOver.length > 0) return; // Ignore clicks on UI buttons / swap / shoot / overlay
        if (pointer.y < BOARD_TOP - 8) return; // Ignore HUD clicks

        this.isPointerAiming = true;
        this.updateAimFromCoords(pointer.x, pointer.y, pointer.wasTouch);
      }
    );

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isStageSelectOpen || this.state !== 'ready') return;
      if (this.isPointerAiming || (!pointer.isDown && !pointer.wasTouch)) {
        this.updateAimFromCoords(pointer.x, pointer.y, pointer.wasTouch);
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!this.isPointerAiming) return;
      this.isPointerAiming = false;

      if (this.isStageSelectOpen || this.state !== 'ready' || this.time.now < this.inputLockedUntil) return;
      this.updateAimFromCoords(pointer.x, pointer.y, pointer.wasTouch);

      // On touch/mobile, lifting your finger locks the aim instead of shooting — tap SHOOT to fire!
      if (pointer.wasTouch) {
        this.isAimCancelled = false;
        return;
      }

      if (!this.isAimCancelled) {
        this.fireShot();
      }
      this.isAimCancelled = false;
    });

    this.setupWindowPointerListeners();
  }

  private isLargeViewport(): boolean {
    const canvas = this.game.canvas;
    if (!canvas) return false;
    const rect = canvas.getBoundingClientRect();
    // Larger screen with side margins around the portrait canvas (e.g. desktop / landscape)
    return window.innerWidth - rect.width > 36;
  }

  private clientToGameCoords(clientX: number, clientY: number): { x: number; y: number } | null {
    const canvas = this.game.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * GAME_WIDTH,
      y: ((clientY - rect.top) / rect.height) * GAME_HEIGHT,
    };
  }

  private setupWindowPointerListeners(): void {
    this.boundWindowPointerMove = (ev: PointerEvent) => {
      if (this.isStageSelectOpen || this.state !== 'ready') return;
      if (ev.target === this.game.canvas) return;
      if (!this.isPointerAiming && !this.isLargeViewport()) return;
      if (!this.isPointerAiming && ev.pointerType === 'touch') return;

      const coords = this.clientToGameCoords(ev.clientX, ev.clientY);
      if (coords) {
        this.updateAimFromCoords(coords.x, coords.y, ev.pointerType === 'touch');
      }
    };

    this.boundWindowPointerDown = (ev: PointerEvent) => {
      if (ev.target === this.game.canvas) return;
      if (!this.isLargeViewport()) return;
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;

      sound.unlock();
      if (this.isStageSelectOpen || this.state !== 'ready' || this.time.now < this.inputLockedUntil) return;

      const coords = this.clientToGameCoords(ev.clientX, ev.clientY);
      if (!coords) return;
      if (coords.y < BOARD_TOP - 8 || coords.y > LAUNCHER_Y + 34) return;

      this.isPointerAiming = true;
      this.updateAimFromCoords(coords.x, coords.y);
    };

    this.boundWindowPointerUp = (ev: PointerEvent) => {
      if (ev.target === this.game.canvas) return;
      if (!this.isPointerAiming) return;
      this.isPointerAiming = false;

      if (this.state !== 'ready' || this.time.now < this.inputLockedUntil) return;
      const coords = this.clientToGameCoords(ev.clientX, ev.clientY);
      if (coords) {
        this.updateAimFromCoords(coords.x, coords.y, ev.pointerType === 'touch');
      }
      if (ev.pointerType === 'touch') {
        this.isAimCancelled = false;
        return;
      }
      if (!this.isAimCancelled) {
        this.fireShot();
      }
      this.isAimCancelled = false;
    };

    window.addEventListener('pointermove', this.boundWindowPointerMove);
    window.addEventListener('pointerdown', this.boundWindowPointerDown);
    window.addEventListener('pointerup', this.boundWindowPointerUp);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.boundWindowPointerMove) {
        window.removeEventListener('pointermove', this.boundWindowPointerMove);
      }
      if (this.boundWindowPointerDown) {
        window.removeEventListener('pointerdown', this.boundWindowPointerDown);
      }
      if (this.boundWindowPointerUp) {
        window.removeEventListener('pointerup', this.boundWindowPointerUp);
      }
    });
  }

  private updateAimFromCoords(x: number, y: number, isTouch = false): void {
    // On desktop mouse, dragging below the launcher cancels the shot
    if (!isTouch && this.isPointerAiming && y > LAUNCHER_Y + 34) {
      this.isAimCancelled = true;
      return;
    }

    this.isAimCancelled = false;
    const dx = x - LAUNCHER_X;
    const dy = y - LAUNCHER_Y;

    // Only aim upwards
    if (dy < -10) {
      const rawAngle = Math.atan2(dy, dx);
      this.aimAngle = Phaser.Math.Clamp(rawAngle, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
    } else if (Math.abs(dx) > 10) {
      this.aimAngle = dx < 0 ? MIN_AIM_ANGLE : MAX_AIM_ANGLE;
    }
  }

  private loadLevel(index: number, resetScore: boolean): void {
    // Clear existing grid sprites
    for (const { item } of this.grid.entries()) {
      item.sprite.destroy();
    }
    this.grid.clear();

    if (this.activeShot) {
      this.activeShot.sprite.destroy();
      this.activeShot = null;
    }

    this.levelIndex = index;
    if (resetScore) {
      this.score = 0;
    }

    const level = getLevelData(index);
    this.ceilingOffsetRows = 0;
    this.shotsPerDrop = level.shotsPerDrop;
    this.shotsUntilDrop = level.shotsPerDrop;
    this.aimAngle = -Math.PI / 2;
    this.isPointerAiming = false;
    this.isAimCancelled = false;

    for (const cell of level.cells) {
      const pos = gridToPixel(cell.row, cell.col, this.ceilingOffsetRows);
      const sprite = this.add
        .image(pos.x, pos.y, getBubbleTextureKey(cell.color))
        .setDepth(3);
      this.grid.set(cell.row, cell.col, { color: cell.color, sprite });
    }

    this.overlayContainer.setVisible(false);
    this.inputLockedUntil = this.time.now + 180;
    this.state = 'ready';

    this.currentColor = this.pickRandomAvailableColor();
    this.nextColor = this.pickRandomAvailableColor();
    this.syncLauncherSprites();

    this.levelText.setText(`STAGE ${index + 1} ▾`);
    this.levelNameText.setText(level.name.toUpperCase());
    this.updateScoreDisplay();
    this.drawCeilingBar();
    this.drawDropIndicator();
    this.persistProgress();
  }

  private openStageSelect(): void {
    this.closeStageSelect();
    this.isStageSelectOpen = true;
    this.isPointerAiming = false;

    const container = this.add.container(0, 0).setDepth(35);
    this.stageSelectContainer = container;

    const dimmer = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x020617, 0.82)
      .setInteractive();
    dimmer.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      this.closeStageSelect();
    });
    container.add(dimmer);

    const totalSlots = Math.max(10, Math.min(20, Math.ceil((this.highestUnlockedStage + 3) / 5) * 5));
    const cols = 5;
    const rows = Math.ceil(totalSlots / cols);
    const cellSize = 54;
    const gap = 10;
    const gridW = cols * cellSize + (cols - 1) * gap;
    const gridH = rows * cellSize + (rows - 1) * gap;

    const cardW = Math.max(350, gridW + 44);
    const cardH = gridH + 150;
    const cardLeft = GAME_WIDTH / 2 - cardW / 2;
    const cardTop = GAME_HEIGHT / 2 - cardH / 2;

    const card = this.add.graphics();
    card.fillStyle(0x1e293b, 1);
    card.lineStyle(3, 0x38bdf8, 0.9);
    card.fillRoundedRect(cardLeft, cardTop, cardW, cardH, 18);
    card.strokeRoundedRect(cardLeft, cardTop, cardW, cardH, 18);
    container.add(card);

    // Block clicks inside the card from hitting the dimmer
    const cardBlocker = this.add
      .zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, cardW, cardH)
      .setInteractive();
    cardBlocker.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
    });
    container.add(cardBlocker);

    container.add(
      this.add
        .text(GAME_WIDTH / 2, cardTop + 32, 'SELECT STAGE', {
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#38bdf8',
        })
        .setOrigin(0.5)
    );

    const startX = GAME_WIDTH / 2 - gridW / 2 + cellSize / 2;
    const startY = cardTop + 74 + cellSize / 2;

    for (let i = 0; i < totalSlots; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cellSize + gap);
      const y = startY + row * (cellSize + gap);

      const unlocked = i <= this.highestUnlockedStage;
      const isCurrent = i === this.levelIndex;

      const tile = this.add.graphics();
      tile.fillStyle(isCurrent ? 0x0284c7 : unlocked ? 0x0f172a : 0x0f172a, unlocked ? 1 : 0.45);
      tile.lineStyle(2, isCurrent ? 0x7dd3fc : unlocked ? 0x38bdf8 : 0x334155, unlocked ? 0.95 : 0.6);
      tile.fillRoundedRect(x - cellSize / 2, y - cellSize / 2, cellSize, cellSize, 10);
      tile.strokeRoundedRect(x - cellSize / 2, y - cellSize / 2, cellSize, cellSize, 10);
      container.add(tile);

      const label = this.add
        .text(x, y, unlocked ? `${i + 1}` : '🔒', {
          fontSize: unlocked ? '18px' : '15px',
          fontStyle: 'bold',
          color: isCurrent ? '#ffffff' : unlocked ? '#e2e8f0' : '#475569',
        })
        .setOrigin(0.5);
      container.add(label);

      if (unlocked) {
        const zone = this.add
          .zone(x, y, cellSize, cellSize)
          .setInteractive({ useHandCursor: true });
        zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          pointer.event.stopPropagation();
          sound.unlock();
          this.closeStageSelect();
          this.loadLevel(i, false);
        });
        container.add(zone);
      }
    }

    // Close button
    const closeY = cardTop + cardH - 36;
    const closeBg = this.add.graphics();
    closeBg.fillStyle(0x334155, 1);
    closeBg.fillRoundedRect(GAME_WIDTH / 2 - 64, closeY - 19, 128, 38, 10);
    container.add(closeBg);

    container.add(
      this.add
        .text(GAME_WIDTH / 2, closeY, 'CLOSE', {
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5)
    );

    const closeZone = this.add
      .zone(GAME_WIDTH / 2, closeY, 128, 38)
      .setInteractive({ useHandCursor: true });
    closeZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      this.closeStageSelect();
    });
    container.add(closeZone);
  }

  private closeStageSelect(): void {
    this.isStageSelectOpen = false;
    this.inputLockedUntil = this.time.now + 180;
    if (this.stageSelectContainer) {
      this.stageSelectContainer.destroy();
      this.stageSelectContainer = undefined;
    }
  }

  private pickRandomAvailableColor(): BubbleColorId {
    const present = this.grid.getPresentColors();
    const pool = present.length > 0 ? present : ALL_COLOR_IDS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private ensureValidQueuedColors(): void {
    const present = this.grid.getPresentColors();
    if (present.length === 0) return;
    if (!present.includes(this.currentColor)) {
      this.currentColor = this.pickRandomAvailableColor();
    }
    if (!present.includes(this.nextColor)) {
      this.nextColor = this.pickRandomAvailableColor();
    }
    this.syncLauncherSprites();
  }

  private syncLauncherSprites(): void {
    this.currentBubbleSprite
      .setTexture(getBubbleTextureKey(this.currentColor))
      .setVisible(this.state === 'ready');
    this.nextBubbleSprite.setTexture(getBubbleTextureKey(this.nextColor));
  }

  private swapBubbles(): void {
    if (this.state !== 'ready') return;
    const temp = this.currentColor;
    this.currentColor = this.nextColor;
    this.nextColor = temp;
    this.syncLauncherSprites();
    sound.playSwap();

    this.tweens.killTweensOf([this.currentBubbleSprite, this.nextBubbleSprite]);
    this.currentBubbleSprite.setScale(1);
    this.nextBubbleSprite.setScale(0.78);

    this.tweens.add({
      targets: this.currentBubbleSprite,
      scale: 1.16,
      duration: 75,
      yoyo: true,
    });
    this.tweens.add({
      targets: this.nextBubbleSprite,
      scale: 0.92,
      duration: 75,
      yoyo: true,
    });
  }

  private fireShot(): void {
    if (this.state !== 'ready') return;

    this.state = 'shooting';
    this.currentBubbleSprite.setVisible(false);
    this.aimGuideGraphic.clear();

    const color = this.currentColor;
    const sprite = this.add
      .image(LAUNCHER_X, LAUNCHER_Y, getBubbleTextureKey(color))
      .setDepth(8);

    this.activeShot = {
      color,
      sprite,
      vx: Math.cos(this.aimAngle) * SHOT_SPEED,
      vy: Math.sin(this.aimAngle) * SHOT_SPEED,
    };

    // Advance queue immediately
    this.currentColor = this.nextColor;
    this.nextColor = this.pickRandomAvailableColor();
    this.nextBubbleSprite.setTexture(getBubbleTextureKey(this.nextColor));

    sound.playShoot();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);

    if (this.state === 'ready') {
      // Keyboard aiming
      if (this.cursors) {
        const turnSpeed = 2.1; // rad/s
        if (this.cursors.left.isDown || this.keyA?.isDown) {
          this.aimAngle = Phaser.Math.Clamp(
            this.aimAngle - turnSpeed * dt,
            MIN_AIM_ANGLE,
            MAX_AIM_ANGLE
          );
        } else if (this.cursors.right.isDown || this.keyD?.isDown) {
          this.aimAngle = Phaser.Math.Clamp(
            this.aimAngle + turnSpeed * dt,
            MIN_AIM_ANGLE,
            MAX_AIM_ANGLE
          );
        }
        if (Phaser.Input.Keyboard.JustDown(this.cursors.up)) {
          sound.unlock();
          this.fireShot();
        }
      }

      this.launcherArrow.setRotation(this.aimAngle);
      this.drawAimGuide();
    } else if (this.state === 'shooting' && this.activeShot) {
      this.stepActiveShot(dt);
    }
  }

  private stepActiveShot(dt: number): void {
    const shot = this.activeShot;
    if (!shot) return;

    const totalDist = Math.hypot(shot.vx * dt, shot.vy * dt);
    const maxStep = 6;
    const steps = Math.max(1, Math.ceil(totalDist / maxStep));
    const stepDt = dt / steps;

    const minX = BOARD_LEFT + BUBBLE_RADIUS;
    const maxX = BOARD_RIGHT - BUBBLE_RADIUS;
    const ceilingStopY = this.getCeilingY() + BUBBLE_RADIUS;
    const hitDistSq = (BUBBLE_DIAMETER * 0.88) ** 2;

    for (let i = 0; i < steps; i++) {
      shot.sprite.x += shot.vx * stepDt;
      shot.sprite.y += shot.vy * stepDt;

      // Wall bounce
      if (shot.sprite.x <= minX) {
        shot.sprite.x = minX + (minX - shot.sprite.x);
        shot.vx = Math.abs(shot.vx);
        sound.playBounce();
      } else if (shot.sprite.x >= maxX) {
        shot.sprite.x = maxX - (shot.sprite.x - maxX);
        shot.vx = -Math.abs(shot.vx);
        sound.playBounce();
      }

      // Ceiling collision
      if (shot.sprite.y <= ceilingStopY) {
        shot.sprite.y = ceilingStopY;
        this.snapShotToGrid();
        return;
      }

      // Collision with existing grid bubbles
      for (const { item } of this.grid.entries()) {
        const dx = shot.sprite.x - item.sprite.x;
        const dy = shot.sprite.y - item.sprite.y;
        if (dx * dx + dy * dy <= hitDistSq) {
          this.snapShotToGrid();
          return;
        }
      }
    }
  }

  private snapShotToGrid(): void {
    const shot = this.activeShot;
    if (!shot) return;

    const cell = this.grid.findNearestEmptyCell(
      shot.sprite.x,
      shot.sprite.y,
      this.ceilingOffsetRows
    );

    this.activeShot = null;

    if (!cell) {
      shot.sprite.destroy();
      this.triggerGameOver();
      return;
    }

    const targetPos = gridToPixel(cell.row, cell.col, this.ceilingOffsetRows);
    shot.sprite.setPosition(targetPos.x, targetPos.y).setDepth(3);
    this.grid.set(cell.row, cell.col, { color: shot.color, sprite: shot.sprite });

    const cluster = this.grid.findColorCluster(cell.row, cell.col);

    if (cluster.length >= 3) {
      this.state = 'animating';
      this.popAndDrop(cluster);
    } else {
      sound.playSnap();
      this.shotsUntilDrop--;
      this.drawDropIndicator();

      if (this.shotsUntilDrop <= 0) {
        this.shotsUntilDrop = this.shotsPerDrop;
        this.lowerCeiling();
      } else {
        if (this.shotsUntilDrop === 1) {
          this.cameras.main.shake(110, 0.004);
        }
        this.finishTurn();
      }
    }
  }

  private popAndDrop(cluster: Array<{ row: number; col: number }>): void {
    sound.playPop(cluster.length);

    let sumX = 0;
    let sumY = 0;

    cluster.forEach((cell, idx) => {
      const node = this.grid.get(cell.row, cell.col);
      if (!node) return;
      this.grid.delete(cell.row, cell.col);

      sumX += node.sprite.x;
      sumY += node.sprite.y;

      this.spawnPopParticles(node.sprite.x, node.sprite.y, node.color);

      this.tweens.add({
        targets: node.sprite,
        scale: 1.4,
        alpha: 0,
        duration: 170,
        delay: idx * 24,
        ease: 'Back.easeIn',
        onComplete: () => node.sprite.destroy(),
      });
    });

    const popPoints = cluster.length * 100;
    this.score += popPoints;
    this.spawnFloatingText(
      sumX / cluster.length,
      sumY / cluster.length,
      `+${popPoints}`,
      '#fde047'
    );

    // Check for floating bubbles disconnected from the ceiling
    const floating = this.grid.findFloatingBubbles();
    if (floating.length > 0) {
      sound.playDrop(floating.length);
      const dropPoints = floating.length * 150;
      this.score += dropPoints;

      let dropX = 0;
      let dropY = 0;

      floating.forEach((cell, idx) => {
        const node = this.grid.get(cell.row, cell.col);
        if (!node) return;
        this.grid.delete(cell.row, cell.col);

        dropX += node.sprite.x;
        dropY += node.sprite.y;

        node.sprite.setDepth(9);
        const driftX = Phaser.Math.Between(-50, 50);

        this.tweens.add({
          targets: node.sprite,
          x: node.sprite.x + driftX,
          y: GAME_HEIGHT + 60,
          angle: Phaser.Math.Between(-240, 240),
          alpha: 0.25,
          duration: 520,
          delay: 60 + idx * 25,
          ease: 'Quad.easeIn',
          onComplete: () => node.sprite.destroy(),
        });
      });

      this.spawnFloatingText(
        dropX / floating.length,
        dropY / floating.length + 18,
        `DROP +${dropPoints}!`,
        '#38bdf8'
      );
    }

    this.updateScoreDisplay();

    this.time.delayedCall(220, () => {
      this.finishTurn();
    });
  }

  private lowerCeiling(): void {
    this.state = 'animating';
    this.ceilingOffsetRows++;
    sound.playCeilingDrop();
    this.cameras.main.shake(150, 0.006);
    this.drawCeilingBar();
    this.drawDropIndicator();

    const entries = this.grid.entries();
    if (entries.length === 0) {
      this.finishTurn();
      return;
    }

    entries.forEach(({ row, col, item }) => {
      const target = gridToPixel(row, col, this.ceilingOffsetRows);
      this.tweens.add({
        targets: item.sprite,
        y: target.y,
        duration: 210,
        ease: 'Bounce.easeOut',
      });
    });

    this.time.delayedCall(230, () => {
      this.finishTurn();
    });
  }

  private finishTurn(): void {
    if (this.grid.size() === 0) {
      this.triggerStageClear();
      return;
    }

    // Check if any bubble crossed the danger line
    for (const { row, col } of this.grid.entries()) {
      const pos = gridToPixel(row, col, this.ceilingOffsetRows);
      if (pos.y + BUBBLE_RADIUS > DANGER_LINE_Y) {
        this.triggerGameOver();
        return;
      }
    }

    this.state = 'ready';
    this.ensureValidQueuedColors();
    this.syncLauncherSprites();
  }

  private triggerStageClear(): void {
    this.state = 'won';
    this.aimGuideGraphic.clear();
    sound.playWin();

    const nextStage = this.levelIndex + 1;
    if (nextStage > this.highestUnlockedStage) {
      this.highestUnlockedStage = nextStage;
    }
    this.updateScoreDisplay();
    this.persistProgress(nextStage, this.score);

    this.overlayTitle.setText('STAGE CLEAR!').setColor('#38bdf8');
    this.overlaySubtitle.setText(
      `Score: ${this.score.toLocaleString()}   ·   Best: ${this.highScore.toLocaleString()}`
    );
    this.overlayButtonText.setText('NEXT STAGE');
    this.overlayContainer.setVisible(true);
  }

  private triggerGameOver(): void {
    this.state = 'lost';
    this.aimGuideGraphic.clear();
    sound.playLose();

    this.updateScoreDisplay();
    this.persistProgress(this.levelIndex, 0);

    this.overlayTitle.setText('GAME OVER').setColor('#fb7185');
    this.overlaySubtitle.setText(
      `Score: ${this.score.toLocaleString()}   ·   Best: ${this.highScore.toLocaleString()}`
    );
    this.overlayButtonText.setText('TRY AGAIN');
    this.overlayContainer.setVisible(true);
  }

  private drawCeilingBar(): void {
    const g = this.ceilingGraphic;
    g.clear();

    const ceilY = this.getCeilingY();
    if (this.ceilingOffsetRows > 0) {
      // Shaded ceiling piston area
      g.fillStyle(0x1e293b, 0.92);
      g.fillRect(BOARD_LEFT, BOARD_TOP, BOARD_WIDTH, ceilY - BOARD_TOP);

      // Diagonal hazard stripes inside lowered ceiling
      g.lineStyle(2, 0x334155, 0.7);
      for (let x = BOARD_LEFT - 40; x < BOARD_RIGHT + 40; x += 22) {
        const x1 = Phaser.Math.Clamp(x, BOARD_LEFT, BOARD_RIGHT);
        const x2 = Phaser.Math.Clamp(x + 28, BOARD_LEFT, BOARD_RIGHT);
        g.lineBetween(x1, BOARD_TOP, x2, ceilY);
      }
    }

    // Bottom edge of ceiling bar
    g.fillStyle(0x64748b, 1);
    g.fillRect(BOARD_LEFT, ceilY - 6, BOARD_WIDTH, 6);
    g.lineStyle(2, 0x94a3b8, 0.9);
    g.lineBetween(BOARD_LEFT, ceilY, BOARD_RIGHT, ceilY);
  }

  private drawDropIndicator(): void {
    const g = this.dropDotsGraphic;
    g.clear();

    const startX = BOARD_LEFT + 68;
    const centerY = DANGER_LINE_Y + 16;
    const count = this.shotsPerDrop;
    const spacing = 12;

    for (let i = 0; i < count; i++) {
      const filled = i < this.shotsUntilDrop;
      const isWarning = this.shotsUntilDrop === 1 && filled;
      g.fillStyle(isWarning ? 0xf43f5e : filled ? 0x38bdf8 : 0x334155, 1);
      g.fillCircle(startX + i * spacing, centerY, filled ? 4 : 3);
    }
  }

  private drawAimGuide(): void {
    const g = this.aimGuideGraphic;
    g.clear();

    if (this.isAimCancelled) return;

    const minX = BOARD_LEFT + BUBBLE_RADIUS;
    const maxX = BOARD_RIGHT - BUBBLE_RADIUS;
    const ceilingStopY = this.getCeilingY() + BUBBLE_RADIUS;
    const hitDistSq = (BUBBLE_DIAMETER * 0.88) ** 2;

    let x = LAUNCHER_X;
    let y = LAUNCHER_Y;
    let dx = Math.cos(this.aimAngle);
    let dy = Math.sin(this.aimAngle);

    const stepSize = 8;
    const dotInterval = 22;
    let distSinceDot = 38;
    let bounces = 0;
    const maxSteps = 120;

    const colorDef = BUBBLE_COLORS[this.currentColor];

    for (let s = 0; s < maxSteps; s++) {
      x += dx * stepSize;
      y += dy * stepSize;
      distSinceDot += stepSize;

      if (x <= minX) {
        x = minX + (minX - x);
        dx = Math.abs(dx);
        bounces++;
        if (bounces > 2) break;
      } else if (x >= maxX) {
        x = maxX - (x - maxX);
        dx = -Math.abs(dx);
        bounces++;
        if (bounces > 2) break;
      }

      if (y <= ceilingStopY) {
        g.fillStyle(colorDef.light, 0.85);
        g.fillCircle(x, ceilingStopY, 5);
        break;
      }

      let hit = false;
      for (const { item } of this.grid.entries()) {
        const bx = x - item.sprite.x;
        const by = y - item.sprite.y;
        if (bx * bx + by * by <= hitDistSq) {
          hit = true;
          break;
        }
      }

      if (hit) {
        g.lineStyle(2, colorDef.light, 0.75);
        g.strokeCircle(x, y, 8);
        break;
      }

      if (distSinceDot >= dotInterval) {
        distSinceDot = 0;
        const alpha = Math.max(0.25, 0.9 - s / maxSteps);
        g.fillStyle(colorDef.light, alpha);
        g.fillCircle(x, y, 4);
      }
    }
  }

  private spawnPopParticles(x: number, y: number, color: BubbleColorId): void {
    const def = BUBBLE_COLORS[color];
    const emitter = this.add.particles(x, y, 'spark', {
      speed: { min: 70, max: 210 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.75, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 340,
      quantity: 8,
      tint: [def.main, def.light, 0xffffff],
      emitting: false,
    });
    emitter.setDepth(15);
    emitter.explode(8);
    this.time.delayedCall(400, () => emitter.destroy());
  }

  private spawnFloatingText(x: number, y: number, label: string, color: string): void {
    const text = this.add
      .text(x, y, label, {
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#020617',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(20);

    this.tweens.add({
      targets: text,
      y: y - 42,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  private updateScoreDisplay(): void {
    this.scoreText.setText(this.score.toLocaleString());
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.persistProgress();
    }
    this.bestScoreText.setText(`BEST ${this.highScore.toLocaleString()}`);
  }
}

import Phaser from 'phaser'
import { settings as cfg } from './config'

const width = 1280
const height = 720
const assetUrl = (name: string) => `${import.meta.env.BASE_URL}${name}`
type Image = Phaser.GameObjects.Image
let instructionsSeen = false
const obstacleTextures = ['obstacle-owl', 'obstacle-cloud', 'obstacle-snowball', 'obstacle-plane', 'obstacle-kite']
const houseStyles = [
  { texture: 'house', width: 1, tint: 0xffffff, chimneyX: [0.71, 0.88], chimneyY: 0.055, bottom: 516 / 550 },
  { texture: 'cottage', width: 1.12, tint: 0xffffff, chimneyX: [0.64, 0.77], chimneyY: 0.14, bottom: 960 / 1024 },
  { texture: 'townhouse', width: 0.68, tint: 0xffffff, chimneyX: [0.70, 0.84], chimneyY: 0.05, bottom: 1510 / 1536 },
  { texture: 'barn-house', width: 0.96, tint: 0xffffff, chimneyX: [0.70, 0.87], chimneyY: 0.05, bottom: 1228 / 1278 },
  { texture: 'house', width: 0.86, tint: 0xd9e8ff, chimneyX: [0.71, 0.88], chimneyY: 0.055, bottom: 516 / 550 },
]

class Flight extends Phaser.Scene {
  private sleigh!: Image
  private landscape!: Image[]
  private moon!: Image
  private keys!: Record<string, Phaser.Input.Keyboard.Key>
  private velocity = new Phaser.Math.Vector2()
  private target = new Phaser.Math.Vector2()
  private position = new Phaser.Math.Vector2(285, 260)
  private gifts: { image: Image, vx: number, vy: number, bounced: boolean }[] = []
  private nextDrop = 0
  private offset = 0
  private houses: { image: Image, style: typeof houseStyles[number], delivered: boolean }[] = []
  private nextHouseStyle = 0
  private deliveries = 0
  private counter!: Phaser.GameObjects.Text
  private driveways!: Phaser.GameObjects.Graphics
  private nextBeer = 0
  private drinks = 0
  private drinkUntil = 0
  private obstacles: Image[] = []
  private nextObstacleStyle = 0
  private lives = 3
  private livesText!: Phaser.GameObjects.Text
  private invulnerableUntil = 0
  private gameOver = false
  private lifePickup!: Phaser.GameObjects.Text
  private runSeconds = 0
  private instructions: Phaser.GameObjects.Container | null = null

  preload() {
    for (const name of ['jace', 'jace-drinking', 'gift', 'house', 'cottage', 'townhouse', 'barn-house', 'moon', ...obstacleTextures]) {
      this.load.image(name, assetUrl(name + '.png'))
    }
    this.load.image('mountains', assetUrl('mountains-clean.png'))
    this.load.audio('delivery', assetUrl('delivery.mp3'))
  }

  create() {
    this.velocity.set(0, 0)
    this.position.set(285, 260)
    this.gifts = []
    this.houses = []
    this.obstacles = []
    this.nextObstacleStyle = 0
    this.offset = 0
    this.nextDrop = 0
    this.nextHouseStyle = 0
    this.deliveries = 0
    this.drinks = 0
    this.drinkUntil = 0
    this.lives = 3
    this.invulnerableUntil = 0
    this.gameOver = false
    this.runSeconds = 0
    this.instructions = null
    this.landscape = [0, 1, 2].map(i =>
      this.add.image(i * width, 0, 'mountains').setOrigin(0)
        .setDisplaySize(width, height).setFlipX(i === 1))
    this.moon = this.add.image(1100, 95, 'moon').setDisplaySize(112, 112)
    // A narrow street and sidewalk, with driveways tied to each passing house.
    this.add.rectangle(0, height - 38, width, 38, 0x263c55).setOrigin(0)
    this.add.rectangle(0, height - 38, width, 13, 0xb5c8d6).setOrigin(0)
    this.add.rectangle(0, height - 38, width, 3, 0xf1f8ff).setOrigin(0)
    this.driveways = this.add.graphics()
    // Keep enough houses in the queue for recycled houses to return offscreen.
    for (let x = 700; x < width + cfg.houseWidth + cfg.houseSpacing; x += cfg.houseSpacing) {
      const house = this.add.image(x, height - 38, 'house').setOrigin(0, 1)
      const entry = { image: house, style: houseStyles[0], delivered: false }
      this.setHouseStyle(entry)
      this.houses.push(entry)
    }
    this.counter = this.add.text(25, 22, 'Deliveries: 0', { fontFamily: 'Arial', fontSize: '28px', color: '#ffffff', stroke: '#071131', strokeThickness: 5 }).setDepth(3)
    this.livesText = this.add.text(width - 25, 22, '❤️ ❤️ ❤️', { fontFamily: 'Arial', fontSize: '30px', color: '#ffffff', stroke: '#071131', strokeThickness: 5 }).setOrigin(1, 0).setDepth(3)
    this.sleigh = this.add.image(this.position.x, this.position.y, 'jace').setDepth(1)
    this.sleigh.setScale(cfg.playerWidth / this.sleigh.width)
    this.nextBeer = this.time.now + cfg.beerIntervalMs
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE') as typeof this.keys
    for (let i = 0; i < 3; i++) this.addObstacle(width + 350 + i * cfg.obstacleSpacing, [170, 390, 270][i])
    this.lifePickup = this.add.text(width + 3500, 200, '💖', { fontSize: '38px' }).setOrigin(0.5).setDepth(2)
    if (!instructionsSeen) this.showInstructions()
  }

  private showInstructions() {
    const backdrop = this.add.rectangle(0, 0, width, height, 0x071126, 0.82).setOrigin(0)
    const panel = this.add.rectangle(width / 2, height / 2, 850, 485, 0x12294d, 0.98).setStrokeStyle(3, 0xe7c862)
    const title = this.add.text(width / 2, 168, 'Jace Saves Christmas', { fontFamily: 'Arial', fontSize: '52px', fontStyle: 'bold', color: '#ffe69b' }).setOrigin(0.5)
    const details = this.add.text(width / 2, 335,
      'Deliver a present down every chimney!\n\nAvoid obstacles and houses — you have 3 lives.\nMiss a house and you lose a life. Collect hearts to recover.\n\nJace drinks every 15 seconds, making steering harder\nand the sleigh sway more.\n\nMove: Arrow keys or WASD     Throw: Space',
      { fontFamily: 'Arial', fontSize: '25px', color: '#ffffff', align: 'center', lineSpacing: 3 }).setOrigin(0.5)
    const start = this.add.text(width / 2, 522, 'Press SPACE or click here to start', { fontFamily: 'Arial', fontSize: '26px', fontStyle: 'bold', color: '#ffe69b', backgroundColor: '#284e78', padding: { x: 20, y: 12 } }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    start.on('pointerdown', () => this.startGame())
    this.instructions = this.add.container(0, 0, [backdrop, panel, title, details, start]).setDepth(20)
  }

  private startGame() {
    if (!this.instructions) return
    this.instructions.destroy(true)
    this.instructions = null
    instructionsSeen = true
    this.nextBeer = this.time.now + cfg.beerIntervalMs
    this.nextDrop = this.time.now + 300
  }

  private addObstacle(x: number, y: number) {
    const obstacle = this.add.image(x, y, obstacleTextures[0]).setDepth(2)
    this.setObstacleStyle(obstacle)
    this.obstacles.push(obstacle)
  }

  private setObstacleStyle(obstacle: Image) {
    obstacle.setTexture(obstacleTextures[this.nextObstacleStyle++ % obstacleTextures.length])
    obstacle.setScale(105 / Math.max(obstacle.width, obstacle.height))
  }

  update(time: number, delta: number) {
    if (this.instructions) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.startGame()
      return
    }
    if (this.gameOver) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.scene.restart()
      return
    }
    const dt = Math.min(delta, 50) / 1000
    this.runSeconds += dt
    const obstacleSpeed = Math.min(cfg.obstacleMaxSpeed, cfg.obstacleSpeed + this.runSeconds * 0.7)
    const obstacleSpacing = Math.max(cfg.obstacleMinSpacing, cfg.obstacleSpacing - this.runSeconds * 1.5)
    const targetCount = Math.min(cfg.obstacleMaxCount, 3 + Math.floor(this.runSeconds / cfg.obstacleAddInterval))
    if (this.obstacles.length < targetCount) {
      const nextX = Math.max(width, ...this.obstacles.map(item => item.x)) + obstacleSpacing
      this.addObstacle(nextX, Phaser.Math.Between(120, 500))
    }
    if (time >= this.nextBeer) {
      this.drinks++
      this.drinkUntil = time + 1400
      const displayWidth = this.sleigh.displayWidth
      const displayHeight = this.sleigh.displayHeight
      this.sleigh.setTexture('jace-drinking').setDisplaySize(displayWidth, displayHeight)
      this.nextBeer = time + cfg.beerIntervalMs
    }
    if (this.drinkUntil && time >= this.drinkUntil) {
      const displayWidth = this.sleigh.displayWidth
      const displayHeight = this.sleigh.displayHeight
      this.sleigh.setTexture('jace').setDisplaySize(displayWidth, displayHeight)
      this.drinkUntil = 0
    }
    this.offset = (this.offset + cfg.scrollSpeed * dt) % (2 * width)
    this.landscape.forEach((tile, i) => tile.x = i * width - Math.round(this.offset))
    this.moon.x -= cfg.moonSpeed * dt
    if (this.moon.x + this.moon.displayWidth / 2 < 0) {
      this.moon.x = width + this.moon.displayWidth / 2 + cfg.moonGap
    }
    for (const entry of this.houses) {
      const house = entry.image
      house.x -= cfg.houseSpeed * dt
      if (house.x + house.displayWidth < 0) {
        if (!entry.delivered) this.hit(time)
        if (this.gameOver) return
        house.x = Math.max(...this.houses.map(h => h.image.x)) + cfg.houseSpacing
        this.setHouseStyle(entry)
        entry.delivered = false
      }
    }
    this.driveways.clear().fillStyle(0x9baebc)
    for (const { image: house } of this.houses) {
      const center = house.x + house.displayWidth * 0.5
      this.driveways.fillPoints([
        new Phaser.Geom.Point(center - 12, height - 38),
        new Phaser.Geom.Point(center + 12, height - 38),
        new Phaser.Geom.Point(center + 21, height - 25),
        new Phaser.Geom.Point(center - 21, height - 25),
      ], true)
    }
    this.fly(time, dt)
    this.sleigh.setAlpha(time < this.invulnerableUntil && Math.floor(time / 110) % 2 === 0 ? 0.25 : 1)
    for (const obstacle of this.obstacles) {
      obstacle.x -= obstacleSpeed * dt
      if (obstacle.x < -80) {
        obstacle.x = Math.max(width, ...this.obstacles.map(item => item.x)) + obstacleSpacing
        obstacle.y = Phaser.Math.Between(120, 500)
        this.setObstacleStyle(obstacle)
      }
      // Elliptical hit areas leave room around the transparent sprite edges.
      const dx = (obstacle.x - this.sleigh.x) / (this.sleigh.displayWidth * 0.37 + obstacle.displayWidth * 0.35)
      const dy = (obstacle.y - this.sleigh.y) / (this.sleigh.displayHeight * 0.3 + obstacle.displayHeight * 0.35)
      if (time >= this.invulnerableUntil && dx * dx + dy * dy < 1) this.hit(time)
      if (this.gameOver) return
    }
    for (const { image: house, style } of this.houses) {
      const left = house.x + house.displayWidth * 0.12
      const right = house.x + house.displayWidth * 0.88
      const top = house.y - house.displayHeight * (1 - style.chimneyY) + house.displayHeight * 0.2
      if (time >= this.invulnerableUntil && this.sleigh.x + this.sleigh.displayWidth * 0.32 > left && this.sleigh.x - this.sleigh.displayWidth * 0.32 < right && this.sleigh.y + this.sleigh.displayHeight * 0.25 > top && this.sleigh.y - this.sleigh.displayHeight * 0.25 < house.y) this.hit(time)
      if (this.gameOver) return
    }
    this.lifePickup.x -= cfg.obstacleSpeed * dt
    if (this.lifePickup.x < -60) {
      this.lifePickup.x = width + 6000
      this.lifePickup.y = Phaser.Math.Between(120, 480)
    }
    if (Math.abs(this.lifePickup.x - this.sleigh.x) < this.sleigh.displayWidth * 0.4 && Math.abs(this.lifePickup.y - this.sleigh.y) < this.sleigh.displayHeight * 0.4) {
      this.lives = Math.min(3, this.lives + 1)
      this.updateLives()
      this.lifePickup.x = width + 6000
      this.lifePickup.y = Phaser.Math.Between(120, 480)
    }

    const space = this.keys.SPACE
    if ((Phaser.Input.Keyboard.JustDown(space) || space.isDown) && time >= this.nextDrop) {
      const gift = this.add.image(this.sleigh.x + this.sleigh.displayWidth * 0.30, this.sleigh.y - this.sleigh.displayHeight * 0.08, 'gift')
      gift.setScale(cfg.presentWidth / gift.width)
      this.gifts.push({ image: gift, vx: cfg.presentVelocityX + this.velocity.x * cfg.presentVelocityInheritance, vy: -cfg.presentTossUp, bounced: false })
      this.nextDrop = time + cfg.cooldownMs
    }
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const gift = this.gifts[i]
      gift.vy += cfg.gravity * dt
      const image = gift.image
      const oldX = image.x
      const oldY = image.y
      image.y += gift.vy * dt
      image.x += gift.vx * dt
      const delivered = !gift.bounced && gift.vy > 0 && this.houses.find(({ image: house, style, delivered }) => {
        if (delivered) return false
        const chimneyY = house.y - house.displayHeight + house.displayHeight * style.chimneyY
        if (oldY > chimneyY || image.y < chimneyY) return false
        const fraction = (chimneyY - oldY) / (image.y - oldY)
        const crossingX = Phaser.Math.Linear(oldX, image.x, fraction)
        const houseX = house.x + cfg.houseSpeed * dt * (1 - fraction)
        return crossingX >= houseX + house.displayWidth * style.chimneyX[0] && crossingX <= houseX + house.displayWidth * style.chimneyX[1]
      })
      if (delivered) {
        delivered.delivered = true
        this.deliveries++
        this.sound.play('delivery', { volume: 0.6 })
        this.counter.setText('Deliveries: ' + this.deliveries)
        image.destroy()
        this.gifts.splice(i, 1)
        continue
      }
      if (!gift.bounced) {
        for (const { image: house, style } of this.houses) {
          const peakX = style.texture === 'cottage' ? 0.3 : 0.5
          const peakY = style.texture === 'cottage' ? 0.03 : style.texture === 'townhouse' ? 0.07 : 0.12
          const eaveY = style.texture === 'townhouse' ? 0.38 : 0.55
          const leftX = style.texture === 'townhouse' ? 0.1 : 0.02
          const rightX = style.texture === 'townhouse' ? 0.9 : 0.98
          const houseTop = house.y - house.displayHeight
          // Sweep the gift against the roof in the house's moving coordinate system.
          const startX = oldX - (house.x + cfg.houseSpeed * dt)
          const endX = image.x - house.x
          const halfGift = image.displayHeight / 2
          const path = new Phaser.Geom.Line(startX, oldY + halfGift, endX, image.y + halfGift)
          const roof = [
            new Phaser.Geom.Line(leftX * house.displayWidth, houseTop + eaveY * house.displayHeight, peakX * house.displayWidth, houseTop + peakY * house.displayHeight),
            new Phaser.Geom.Line(peakX * house.displayWidth, houseTop + peakY * house.displayHeight, rightX * house.displayWidth, houseTop + eaveY * house.displayHeight),
          ]
          const hit = new Phaser.Geom.Point()
          const roofHit = gift.vy > 0 && roof.some(edge => Phaser.Geom.Intersects.LineToLine(path, edge, hit))
          const sideY = image.y >= houseTop + eaveY * house.displayHeight && image.y <= house.y
          const left = leftX * house.displayWidth
          const right = rightX * house.displayWidth
          const sideHit = sideY && ((startX < left && endX >= left) || (startX > right && endX <= right))
          if (!roofHit && !sideHit) continue
          if (roofHit) image.y = hit.y - halfGift
          const x = roofHit ? hit.x / house.displayWidth : endX / house.displayWidth
          gift.vy = -130
          gift.vx = (x < peakX ? -1 : 1) * 155 - cfg.houseSpeed
          gift.bounced = true
          image.setDepth(2)
          break
        }
      }
      if (image.y > height + image.displayHeight / 2 || image.x > width + image.displayWidth / 2 || image.x < -image.displayWidth / 2) {
        image.destroy()
        this.gifts.splice(i, 1)
      }
    }
  }

  private updateLives() {
    this.livesText.setText('❤️ '.repeat(this.lives).trim())
  }

  private hit(time: number) {
    this.lives--
    this.updateLives()
    this.invulnerableUntil = time + cfg.invulnerableMs
    if (this.lives === 0) {
      this.gameOver = true
      this.sleigh.setAlpha(1)
      this.add.rectangle(width / 2, height / 2, width, height, 0x071126, 0.72).setDepth(9)
      this.add.text(width / 2, height / 2, 'Game Over\nPress SPACE to play again', { fontFamily: 'Arial', fontSize: '48px', align: 'center', color: '#ffffff', stroke: '#071131', strokeThickness: 6 }).setOrigin(0.5).setDepth(10)
    }
  }

  private setHouseStyle(entry: { image: Image, style: typeof houseStyles[number] }) {
    entry.style = houseStyles[this.nextHouseStyle++ % houseStyles.length]
    if (!this.textures.exists(entry.style.texture)) entry.style = houseStyles[0]
    entry.image.setTexture(entry.style.texture).setTint(entry.style.tint)
    entry.image.setScale(cfg.houseWidth * entry.style.width / entry.image.width)
    entry.image.y = height - 38 + entry.image.displayHeight * (1 - entry.style.bottom)
  }

  private fly(time: number, dt: number) {
    const k = this.keys
    const dx = Number(k.D.isDown || k.RIGHT.isDown) - Number(k.A.isDown || k.LEFT.isDown)
    const dy = Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown)
    const change = this.target.set(dx, dy).normalize().scale(cfg.maxSpeed).subtract(this.velocity)
    const steering = Math.max(cfg.minimumSteering, Math.pow(cfg.beerSteeringFactor, this.drinks))
    this.velocity.add(change.limit((dx || dy ? cfg.acceleration : cfg.deceleration) * steering * dt))

    const ship = this.sleigh
    ship.angle = cfg.tiltDegrees * this.velocity.y / cfg.maxSpeed
    const sway = Math.min(this.drinks * cfg.swayPerDrink, cfg.maxSway)
    ship.angle += Math.sin(time * 0.003) * sway * 0.35
    if (this.drinkUntil > time) {
      const progress = 1 - (this.drinkUntil - time) / 1400
      ship.angle -= Math.sin(progress * Math.PI) * 5
    }
    // Reserve room for the rotated corners and idle bob.
    const sin = Math.abs(Math.sin(Phaser.Math.DegToRad(cfg.tiltDegrees + cfg.maxSway * 0.35 + 5)))
    const padX = (ship.displayWidth + sin * ship.displayHeight) / 2 + cfg.maxSway
    const padY = (ship.displayHeight + sin * ship.displayWidth) / 2 + cfg.floatHeight
    const pos = this.position
    pos.x = Phaser.Math.Clamp(pos.x + this.velocity.x * dt, padX, width - padX)
    pos.y = Phaser.Math.Clamp(pos.y + this.velocity.y * dt, padY, height - padY)
    ship.setPosition(pos.x + Math.sin(time * 0.003) * sway, pos.y + Math.sin(time * 0.003) * cfg.floatHeight)
  }
}

const music = new Audio(assetUrl('music.mp3'))
music.loop = true
music.volume = 0.5
const musicToggle = document.querySelector<HTMLButtonElement>('#music-toggle')!
const musicVolume = document.querySelector<HTMLInputElement>('#music-volume')!
const musicMenu = document.querySelector<HTMLButtonElement>('#music-menu')!
const musicPanel = document.querySelector<HTMLDivElement>('#music-panel')!
const focusGame = () => {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas')
  if (canvas) {
    canvas.tabIndex = -1
    canvas.focus({ preventScroll: true })
  }
}
try {
  music.muted = localStorage.getItem('jace-music-muted') === 'true'
  const savedVolume = localStorage.getItem('jace-music-volume')
  if (savedVolume !== null && Number.isFinite(Number(savedVolume))) {
    music.volume = Phaser.Math.Clamp(Number(savedVolume), 0, 1)
  }
} catch { /* The game still works if browser storage is unavailable. */ }
musicVolume.value = String(Math.round(music.volume * 100))
const updateMusicButton = () => {
  const label = music.muted ? 'Unmute music' : music.paused ? 'Play music' : 'Mute music'
  musicToggle.textContent = music.muted ? '🔇' : music.paused ? '▶' : '🔊'
  musicToggle.setAttribute('aria-label', label)
  musicToggle.title = label
  musicToggle.setAttribute('aria-pressed', String(music.muted))
  musicVolume.hidden = music.muted
}
updateMusicButton()
const startMusic = () => {
  if (!music.muted && music.paused) void music.play().then(updateMusicButton).catch(updateMusicButton)
}
music.addEventListener('play', updateMusicButton)
music.addEventListener('pause', updateMusicButton)
musicMenu.addEventListener('click', event => {
  musicPanel.hidden = !musicPanel.hidden
  musicMenu.setAttribute('aria-expanded', String(!musicPanel.hidden))
  if (event.detail > 0) focusGame()
})
musicToggle.addEventListener('click', event => {
  if (music.muted) music.muted = false
  else if (!music.paused) music.muted = true
  updateMusicButton()
  try { localStorage.setItem('jace-music-muted', String(music.muted)) } catch { /* Storage is optional. */ }
  startMusic()
  if (event.detail > 0) focusGame()
})
musicVolume.addEventListener('input', () => {
  music.volume = Number(musicVolume.value) / 100
  try { localStorage.setItem('jace-music-volume', String(music.volume)) } catch { /* Storage is optional. */ }
  startMusic()
})
musicVolume.addEventListener('pointerup', focusGame)
document.querySelector('.music-controls')!.addEventListener('keydown', event => event.stopPropagation())
window.addEventListener('pointerdown', event => {
  if (!(event.target instanceof Element) || !event.target.closest('.music-controls')) {
    musicPanel.hidden = true
    musicMenu.setAttribute('aria-expanded', 'false')
    startMusic()
  }
})
window.addEventListener('keydown', startMusic)
startMusic()

new Phaser.Game({
  type: Phaser.AUTO,
  scale: { width, height, mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Flight,
})

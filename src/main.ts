import Phaser from 'phaser'
import { settings as cfg } from './config'

const width = 1280
const height = 720
type Image = Phaser.GameObjects.Image

class Flight extends Phaser.Scene {
  private sleigh!: Image
  private landscape!: Image[]
  private keys!: Record<string, Phaser.Input.Keyboard.Key>
  private velocity = new Phaser.Math.Vector2()
  private target = new Phaser.Math.Vector2()
  private position = new Phaser.Math.Vector2(285, 260)
  private gifts: { image: Image, vy: number }[] = []
  private nextDrop = 0
  private offset = 0

  preload() {
    for (const name of ['mountains', 'jace', 'gift']) {
      this.load.image(name, '/' + name + '.png')
    }
  }

  create() {
    this.landscape = [0, 1, 2].map(i =>
      this.add.image(i * width, 0, 'mountains').setOrigin(0)
        .setDisplaySize(width, height).setFlipX(i === 1))
    this.sleigh = this.add.image(this.position.x, this.position.y, 'jace').setDepth(1)
    this.sleigh.setScale(cfg.playerWidth / this.sleigh.width)
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE') as typeof this.keys
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    this.offset = (this.offset + cfg.scrollSpeed * dt) % (2 * width)
    this.landscape.forEach((tile, i) => tile.x = i * width - Math.round(this.offset))
    this.fly(time, dt)

    const space = this.keys.SPACE
    if ((Phaser.Input.Keyboard.JustDown(space) || space.isDown) && time >= this.nextDrop) {
      const gift = this.add.image(this.sleigh.x, this.sleigh.y + this.sleigh.displayHeight * 0.45, 'gift')
      gift.setScale(cfg.presentWidth / gift.width)
      this.gifts.push({ image: gift, vy: 0 })
      this.nextDrop = time + cfg.cooldownMs
    }
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const gift = this.gifts[i]
      gift.vy += cfg.gravity * dt
      const image = gift.image
      image.y += gift.vy * dt
      image.x += cfg.presentVelocityX * dt
      if (image.y > height + image.displayHeight / 2 || image.x > width + image.displayWidth / 2 || image.x < -image.displayWidth / 2) {
        image.destroy()
        this.gifts.splice(i, 1)
      }
    }
  }

  private fly(time: number, dt: number) {
    const k = this.keys
    const dx = Number(k.D.isDown || k.RIGHT.isDown) - Number(k.A.isDown || k.LEFT.isDown)
    const dy = Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown)
    const change = this.target.set(dx, dy).normalize().scale(cfg.maxSpeed).subtract(this.velocity)
    this.velocity.add(change.limit((dx || dy ? cfg.acceleration : cfg.deceleration) * dt))

    const ship = this.sleigh
    ship.angle = cfg.tiltDegrees * this.velocity.y / cfg.maxSpeed
    // Reserve room for the rotated corners and idle bob.
    const sin = Math.abs(Math.sin(Phaser.Math.DegToRad(cfg.tiltDegrees)))
    const padX = (ship.displayWidth + sin * ship.displayHeight) / 2
    const padY = (ship.displayHeight + sin * ship.displayWidth) / 2 + cfg.floatHeight
    const pos = this.position
    pos.x = Phaser.Math.Clamp(pos.x + this.velocity.x * dt, padX, width - padX)
    pos.y = Phaser.Math.Clamp(pos.y + this.velocity.y * dt, padY, height - padY)
    ship.setPosition(pos.x, pos.y + Math.sin(time * 0.003) * cfg.floatHeight)
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  scale: { width, height, mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Flight,
})

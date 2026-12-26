import type { EnemyKind, OperatorId } from './survival.ts'
import type { VehicleKind } from './summons.ts'

type SpriteKind = OperatorId | EnemyKind | VehicleKind
type RenderKind = SpriteKind | 'allyBoss'
type PixelArt = { rows: readonly string[]; colors: Readonly<Record<string, string>> }

const ink = '#101523'

export const spriteArt = {
  relay: {
    colors: { o: ink, d: '#34516b', m: '#7393a9', h: '#c6dde1', l: '#7cfcff', w: '#f1ffff' },
    rows: [
      '..ll.........',
      '..oo.ooooo...',
      '..o.oohhhhoo.',
      '...ohhhhhhhho',
      '...ohollolhho',
      '..odhomlmohdo',
      '.ooddohhhodoo',
      'odmmoohhhommo',
      'odmoodmlmodmo',
      '.oo.odhhd.oo.',
      '...oommoo....',
      '..oddooddo...',
      '..ooo..ooo...',
    ],
  },
  spark: {
    colors: { o: ink, d: '#355d57', m: '#719f70', h: '#bad98a', l: '#d1ff86', w: '#efffbe' },
    rows: [
      '......o......',
      '.....oho.....',
      '....ohhho....',
      '...ohhhhho...',
      '.o.ohollho.o.',
      'odoohollhoodo',
      'odmommdmmomdo',
      'oddoohwhooodo',
      'odomomlmomodo',
      '.lodoohodoll.',
      '...o..o..o...',
      '...l.....l...',
    ],
  },
  forge: {
    colors: { o: ink, d: '#5d3941', m: '#a96453', h: '#e1a46b', l: '#ffda83', w: '#fff1c0' },
    rows: [
      '....ooooooo....',
      '...ohhhhhhho...',
      '.oohhmmmmmhhoo.',
      'ohmhollllohmhho',
      'ohmhoddddohmmho',
      'omdohhhhhhomdmo',
      'omdoomhmooomdmo',
      'odoohmlmhooodoo',
      'oddoohohooooddo',
      'ooodohmhododooo',
      '..oddooddood...',
      '..oooo.ooooo...',
    ],
  },
  scout: {
    colors: { o: ink, d: '#603550', m: '#a95270', h: '#ed7797', l: '#ffa5ad', w: '#fff0d6' },
    rows: [
      'oo...o...oo',
      'omo.omo.omo',
      'ohmomhmohho',
      'odddooodddo',
      '.oomolomoo.',
      '...ooloo...',
      '....odoo...',
      '.....o.....',
    ],
  },
  runner: {
    colors: { o: ink, d: '#73454a', m: '#bb744d', h: '#f1a565', l: '#fff08b', w: '#fff9ce' },
    rows: [
      '......o......',
      '.....omo.....',
      '..o.ohhho.o..',
      '.odohwlwhohm.',
      'odmohlllhoodo',
      'odmoodddoodmo',
      '.oodommmodoo.',
      '...odohodoo..',
      '..oo..o..oo..',
      '..lo.....ol..',
    ],
  },
  heavy: {
    colors: { o: ink, d: '#6c3748', m: '#a75750', h: '#e88764', l: '#ffb284', w: '#fff0d6' },
    rows: [
      '....ooooooo....',
      '..ooommmmmooo..',
      '.ohdohhhhhoodo.',
      'ohmohlllllholmo',
      'omdoodddddoomdo',
      'omdoohlllhoodmo',
      'oddoohwllhooddo',
      'oddooommmoooddo',
      'oddodhhhhhdoddo',
      '.ooddoddodddoo.',
      '...ooo..ooo....',
    ],
  },
  elite: {
    colors: { o: ink, d: '#563972', m: '#996689', h: '#d18b9a', l: '#ffc979', w: '#fff3bb' },
    rows: [
      '........l........',
      '.......olo.......',
      '......olhlo......',
      '...o.ollhllo.o...',
      '..odohhhhhhhood..',
      '.odmohodddoholmo.',
      'odmohodlwldohomdo',
      'olmohoodldoohomlo',
      'oddoohmdddmhooddo',
      '.ooodohhhododooo.',
      '...oo.oddo.oo....',
      '.......oo........',
    ],
  },
  boss: {
    colors: { o: ink, d: '#4a3769', m: '#805491', h: '#c28bd0', l: '#ffb1ed', w: '#fff0f5' },
    rows: [
      '...oo...ooooo...oo...',
      '..ommo.ohhhhhh.ommo..',
      '..ohmoodmmmmmdoodho..',
      '.ohdoolololololoodho.',
      '.omdomhhhhdhhhhmodmo.',
      'odmohhoodddddoohhodmo',
      'olmohdodllllldodhomlo',
      'olmohdodlwwwldodhomlo',
      'ohmoohdodlwlodohomdho',
      'odddoohmododomhoddddo',
      '.ooddoohmmmmmhooddoo.',
      '....oodohdhododoo....',
      '......ooohhooo.......',
      '........olo..........',
    ],
  },
  tank: {
    colors: { o: ink, d: '#3f5147', m: '#79875d', h: '#b2b880', l: '#e9eb9d' },
    rows: [
      '.ooooooooo.',
      'odmdmdmdmdo',
      'ododdddddho',
      'oomhhhhhhmo',
      'odmhmdddllo',
      'odmhhhhhhmo',
      'ododdddddho',
      'odmdmdmdmdo',
      '.ooooooooo.',
    ],
  },
  bomber: {
    colors: { o: ink, d: '#404a74', m: '#7186ba', h: '#a8c8ed', l: '#d1f7ff' },
    rows: [
      '...oo......',
      '...odo.....',
      '.o.ohdo....',
      'odoommhooo.',
      'odmmhhhllho',
      'odoommhooo.',
      '.o.ohdo....',
      '...odo.....',
      '...oo......',
    ],
  },
  armored: {
    colors: { o: ink, d: '#3b4765', m: '#6081a5', h: '#98b7c6', l: '#a5f4f2' },
    rows: [
      '..oo..oo...',
      '.odmoodmoo.',
      'odmmmmmmhdo',
      'odmhdhhlhlo',
      'odmhdhhlhlo',
      'odmmmmmmhdo',
      '.odmoodmoo.',
      '..oo..oo...',
    ],
  },
} satisfies Record<SpriteKind, PixelArt>

const bitmaps = new Map<RenderKind, HTMLCanvasElement>()
const alliedBossColors = { o: ink, d: '#214e60', m: '#377c83', h: '#6eccb7', l: '#a0ffe2', w: '#ecfffa' }

function spriteBitmap(kind: RenderKind) {
  const cached = bitmaps.get(kind)
  if (cached) return cached

  const art: PixelArt = kind === 'allyBoss' ? { rows: spriteArt.boss.rows, colors: alliedBossColors } : spriteArt[kind]
  const bitmap = document.createElement('canvas')
  bitmap.width = art.rows[0]!.length
  bitmap.height = art.rows.length
  const ctx = bitmap.getContext('2d')
  if (!ctx) return bitmap

  art.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = art.colors[row[x]!]
      if (color) {
        ctx.fillStyle = color
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
  bitmaps.set(kind, bitmap)
  return bitmap
}

export function drawSprite(ctx: CanvasRenderingContext2D, kind: RenderKind, x: number, y: number, scale = 1, facing = 1, heading = 0) {
  const bitmap = spriteBitmap(kind)
  const size = 3 * scale
  const width = bitmap.width * size
  const height = bitmap.height * size
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.fillStyle = '#060b16a8'
  ctx.fillRect(Math.round(-width * .38), Math.round(height * .35), Math.round(width * .76), Math.max(2, Math.round(size * 2)))
  if (heading) ctx.rotate(heading)
  if (facing < 0) ctx.scale(-1, 1)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(bitmap, Math.round(-width / 2), Math.round(-height / 2), Math.round(width), Math.round(height))
  ctx.restore()
}

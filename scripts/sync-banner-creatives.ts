import 'dotenv/config'
import { prisma } from '../src/lib/prisma'
import { BANNER_SIZES } from '../src/lib/bannerAds'
import { staticBannerId } from '../src/lib/adServe'

async function main() {
  const banners = BANNER_SIZES.flatMap(({ size, files }) => files.map((image) => ({
    id: staticBannerId(image),
    image,
    size,
    kind: 'BANNER',
    name: image.split('/').pop()!,
  })))
  const existing = await prisma.adCreative.findMany({
    where: { image: { in: banners.map((banner) => banner.image) } },
    select: { image: true },
  })
  const managed = new Set(existing.map((row) => row.image))
  const { count } = await prisma.adCreative.createMany({
    data: banners.filter((banner) => !managed.has(banner.image)),
    skipDuplicates: true,
  })
  console.log(`Added ${count} packaged creatives. ${banners.length} catalog files.`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
}).finally(() => prisma.$disconnect())

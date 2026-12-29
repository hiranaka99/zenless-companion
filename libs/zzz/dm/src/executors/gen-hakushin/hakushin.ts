import { dumpFile, fetchJsonFromUrl } from '@zenless-companion/common/pipeline'
import { objKeyValMap, objMap } from '@zenless-companion/common/util'
import { HAKUSHIN_PATH } from '../../consts'

const URL_BASE = 'https://static.nanoka.cc/zzz/'
const VERSION = '3.4'

function convertHakushinIndex(obj: object) {
  // Convert 2-layer nested objects, except language object for equipment
  obj = objMap(obj, (v) =>
    objMap(v as object, (v, k) =>
      ['en', 'ko', 'ja', 'zh'].includes(k) ? v : convertSnakeToPascal(v)
    )
  )
  // Convert language keys for 1-layer nested objects
  return objMap(obj, (nestedObj: object) =>
    objKeyValMap(Object.entries<string, unknown>(nestedObj), ([k, v]) => [
      snakeKeyToPascal(k, false),
      v,
    ])
  )
}
// Convert snake_case to PascalCase to avoid converting all the types
function convertSnakeToPascal(objOrVal: unknown): unknown {
  if (typeof objOrVal !== 'object' || objOrVal == null) return objOrVal
  if (Array.isArray(objOrVal)) {
    return objOrVal.map((v) => convertSnakeToPascal(v))
  }
  return objKeyValMap(
    Object.entries<string, unknown>(objOrVal),
    ([k, v]) =>
      [snakeKeyToPascal(k), convertSnakeToPascal(v)] as [string, unknown]
  )
}
function snakeKeyToPascal(key: string, convertEveryString = true) {
  switch (key) {
    case 'level_exp':
      return 'LevelEXP'
    case 'en':
    case 'ko':
    case 'ja':
      return key.toUpperCase()
    case 'zh':
      return 'CHS'
    default:
      if (convertEveryString) {
        return (
          key[0].toUpperCase() +
          key
            .slice(1)
            .replace(/_([a-z])/g, (_match: string, char: string) =>
              char.toUpperCase()
            )
        )
      } else return key
  }
}

const categories = [
  'character',
  'weapon',
  'bangboo',
  'equipment', // discs
  'monster', // enemies
] as const
const MAX_DOWNLOADS = 10

export async function getDataFromHakushin(destination: string = HAKUSHIN_PATH) {
  const files = new Map<string, unknown>()
  const groups = await Promise.all(
    categories.map(async (category) => {
      const index = (await fetchJsonFromUrl(
        `${URL_BASE}${VERSION}/${category}.json`
      )) as Record<string, unknown>
      files.set(`${category}.json`, convertHakushinIndex(index))
      return Object.keys(index).map((id) => `${category}/${id}.json`)
    })
  )

  // One queue across categories. A slow item does not stall the next batch.
  const queue = ['noun.json', ...groups.flat()].values()
  async function download() {
    for (const filename of queue) {
      const data = await fetchJsonFromUrl(
        `${URL_BASE}${VERSION}/en/${filename}`
      )
      files.set(filename, convertSnakeToPascal(data))
    }
  }
  await Promise.all(Array.from({ length: MAX_DOWNLOADS }, download))

  // Publish only after the whole snapshot has downloaded successfully.
  for (const [filename, data] of files)
    dumpFile(`${destination}/${filename}`, data)
}

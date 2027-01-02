import { getDataFromHakushin } from './hakushin'

export default async function genHakushin() {
  await getDataFromHakushin()
  return { success: true }
}

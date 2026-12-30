import { readdirSync, readFileSync } from 'node:fs'
import { fireEvent, render, screen } from '@testing-library/react'
import { Translate } from '@zenless-companion/zzz/i18n/translate'
import { SkillTooltip } from '@zenless-companion/zzz/ui/game-tooltip'
import { createInstance } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import page_characters from '../../../../libs/zzz/localization/assets/locales/en/page_characters.json'
import sheet from '../../../../libs/zzz/localization/assets/locales/en/sheet.json'

const dir = '../../libs/zzz/dm-localization/assets/locales/en'
const gameText = Object.fromEntries(
  readdirSync(dir).map((file) => [
    file.replace('.json', ''),
    JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')),
  ])
)

async function renderText(children: ReactNode) {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en',
    fallbackLng: false,
    interpolation: { escapeValue: false },
    resources: { en: { ...gameText, page_characters, sheet } },
  })
  return render(<I18nextProvider i18n={i18n}>{children}</I18nextProvider>)
}

/** The key of every text, or of the block of paragraphs that it belongs to */
function textKeys(data: object, path: string[] = []): string[] {
  return Object.entries(data).flatMap(([key, value]) => {
    if (key === 'params') return []
    const next = [...path, key]
    return typeof value === 'string' || /^(desc|flavor)/.test(key)
      ? [next.join('.')]
      : textKeys(value, next)
  })
}

it('shows no markup, formula or text key in any game text', async () => {
  // Terms of the other game modes are in the data, but no text links to them.
  const linked = new Set(
    Array.from(
      JSON.stringify(gameText).matchAll(/baseKey18=(\w+)/g),
      ([, key]) => key
    )
  )
  const texts = Object.entries(gameText).flatMap(([ns, data]) =>
    textKeys(data)
      .filter((key) => ns !== 'tooltips_gen' || linked.has(key.split('.')[0]))
      .map((key) => [ns, key])
  )
  const { container } = await renderText(
    texts.map(([ns, key]) => (
      <section key={`${ns}:${key}`} data-text={`${ns}:${key}`}>
        <Translate ns={ns} key18={key} />
      </section>
    ))
  )
  const sections = container.querySelectorAll<HTMLElement>('[data-text]')
  expect(sections.length).toBeGreaterThan(1000)
  expect(
    Array.from(sections)
      .filter(({ textContent }) =>
        /[{}<>\ufffd]|_gen\b|undefined/.test(textContent)
      )
      .map(({ dataset, textContent }) => `${dataset['text']} ${textContent}`)
  ).toEqual([])
})

describe('skill tooltips', () => {
  async function openTooltip(props: {
    characterKey: 'Kafka' | 'Yanagi' | 'YeShunguang'
    skillKey: 'basic' | 'dodge'
    level?: number
  }) {
    await renderText(<SkillTooltip {...props}>Skill</SkillTooltip>)
    fireEvent.pointerOver(screen.getByText('Skill'), { pointerType: 'mouse' })
    return (await screen.findByRole('tooltip')).textContent
  }

  // 3.4 HakushinData c89ce79, character/1651.json:
  // {CAL:110+AvatarSkillLevel(0)*10,1,2}%
  it('works out a number at the level of the skill', async () => {
    const kafka = { characterKey: 'Kafka', skillKey: 'basic' } as const
    expect(await openTooltip({ ...kafka, level: 12 })).toContain(
      "additional DMG equal to 230% of Kafka's Anomaly Proficiency"
    )
  })

  it('shows the range of a number when the level is unknown', async () => {
    expect(
      await openTooltip({ characterKey: 'Kafka', skillKey: 'basic' })
    ).toContain("additional DMG equal to 120–270% of Kafka's")
  })

  it('names the stick', async () => {
    expect(
      await openTooltip({ characterKey: 'YeShunguang', skillKey: 'dodge' })
    ).toContain('Steer with the joystick, and release the joystick to stop.')
  })

  it('leaves out a move without a text', async () => {
    const text = await openTooltip({
      characterKey: 'Yanagi',
      skillKey: 'basic',
    })
    expect(gameText['char_Yanagi_gen'].basic.StanceJougen.desc).toBe('')
    expect(text).toContain('Basic Attack: Tsukuyomi Kagura')
    expect(text).not.toContain(
      gameText['char_Yanagi_gen'].basic.StanceJougen.name
    )
  })
})

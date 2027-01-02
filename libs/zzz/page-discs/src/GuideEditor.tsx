import { toggleArr } from '@zenless-companion/common/util'
import {
  allDiscSubStatKeys,
  type CharacterKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@zenless-companion/zzz/kit/sheet'
import {
  type DiscGuide,
  getRecommendedDiscs,
  guideOverrides,
} from '@zenless-companion/zzz/stats/recommended-discs'
import { DiscStat } from '@zenless-companion/zzz/ui/disc'
import { useDiscTrials } from '@zenless-companion/zzz/ui/disc-advice'
import { PencilIcon, XIcon } from 'lucide-react'
import { type Ref, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Choices, SetPicker } from './DiscChoices'

type Props = { agent: CharacterKey; picks: DiscGuide; manual?: boolean }
const slots = ['4', '5', '6'] as const

export function GuideEditor({ agent, picks, manual }: Props) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const manualStart = useRef<HTMLInputElement>(null)
  const title = t('guide.editNamed', { name: t(`charNames_gen:${agent}`) })
  return (
    <Sheet>
      <SheetTrigger asChild>
        {manual ? (
          <button
            type="button"
            className="inline-flex items-center text-sm text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
          >
            {t('guide.chooseManual')}
          </button>
        ) : (
          <Button
            variant="outline"
            aria-label={title}
            className="max-sm:px-2 max-md:h-11 pointer-coarse:h-11"
          >
            <PencilIcon />
            {t('guide.edit')}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent
        className="w-full gap-0 sm:max-w-xl motion-reduce:animate-none"
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          if (!manual || !manualStart.current) return
          event.preventDefault()
          manualStart.current.focus()
          manualStart.current.scrollIntoView({ block: 'center' })
        }}
      >
        <div className="space-y-1 border-b p-4 pr-14">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{t('guide.scope')}</SheetDescription>
        </div>
        <Draft
          agent={agent}
          picks={picks}
          manual={manual}
          manualStart={manualStart}
        />
        <SheetClose asChild>
          <Button
            className="absolute top-1 right-1 size-11"
            variant="ghost"
            aria-label={t('guide.close')}
          >
            <XIcon />
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  )
}

function Draft({
  agent,
  picks,
  manual,
  manualStart,
}: Props & { manualStart: Ref<HTMLInputElement> }) {
  const { t } = useTranslation('disc')
  const { database } = useDatabaseContext()
  const trial = useDiscTrials(agent)
  const [draft, setDraft] = useState(picks)
  const [automatic, setAutomatic] = useState(!manual && !picks.useful)
  const useful = draft.useful ?? trial.useful
  function save() {
    const changes = guideOverrides(agent, {
      ...draft,
      useful: automatic ? undefined : useful,
    })
    database.discFarming.saveGuideOverrides(agent, changes)
  }
  const invalid =
    !draft.sets.length || slots.some((slot) => !draft[`slot${slot}`].length)
      ? 'guide.missing'
      : !automatic && !useful.length
        ? 'guide.missingSubstats'
        : undefined

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        <div className="space-y-2">
          <SetPicker
            sets={draft.sets}
            placeholder={t('guide.chooseSet')}
            onChange={(sets) => setDraft({ ...draft, sets })}
          />
        </div>
        {slots.map((slotKey) => {
          const field = `slot${slotKey}` as const
          return (
            <Choices
              key={field}
              title={t('rules.mains', { slotKey })}
              options={discSlotToMainStatKeys[slotKey]}
              selected={draft[field]}
              label={(key) => <DiscStat statKey={key} />}
              onToggle={(key) =>
                setDraft({ ...draft, [field]: toggleArr(draft[field], key) })
              }
            />
          )
        })}
        <div className="border-t pt-3">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              ref={manualStart}
              checked={automatic}
              onChange={() => {
                if (automatic) setDraft({ ...draft, useful })
                setAutomatic(!automatic)
              }}
            />
            {t('guide.automatic')}
          </label>
          {!automatic && (
            <Choices
              title={t('farming.rolls.title')}
              options={allDiscSubStatKeys}
              selected={useful}
              label={(key) => <DiscStat statKey={key} />}
              onToggle={(key) =>
                setDraft({ ...draft, useful: toggleArr(useful, key) })
              }
            />
          )}
        </div>
      </div>
      <div className="space-y-2 border-t p-4">
        {invalid && (
          <p role="alert" className="text-sm text-destructive">
            {t(invalid)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2">
          <Button
            variant="ghost"
            className="mr-auto max-sm:px-2 max-md:h-11 pointer-coarse:h-11"
            onClick={() => {
              setDraft(getRecommendedDiscs(agent))
              setAutomatic(true)
            }}
          >
            {t('guide.reset')}
          </Button>
          <SheetClose asChild>
            <Button
              variant="outline"
              className="max-sm:px-2 max-md:h-11 pointer-coarse:h-11"
            >
              {t('editor.cancel')}
            </Button>
          </SheetClose>
          <SheetClose asChild>
            <Button
              className="max-sm:px-2 max-md:h-11 pointer-coarse:h-11"
              disabled={!!invalid}
              onClick={save}
            >
              {t('guide.save')}
            </Button>
          </SheetClose>
        </div>
      </div>
    </>
  )
}

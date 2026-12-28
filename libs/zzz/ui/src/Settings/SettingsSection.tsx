import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { cn } from 'cn'
import type { ReactNode } from 'react'

export const sectionStyle = 'flex flex-col gap-4 border-t py-8'
export const actionStyle = 'max-md:min-h-11'

export function SettingsSection({
  title,
  about,
  className,
  children,
}: {
  title: ReactNode
  about?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn(sectionStyle, className)}>
      <div className="flex flex-col gap-1.5">
        <SectionHeading>{title}</SectionHeading>
        {about && <p className="text-muted-foreground">{about}</p>}
      </div>
      {children}
    </section>
  )
}

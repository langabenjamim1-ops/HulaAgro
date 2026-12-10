import { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description?: string
  icon?: string
  badge?: string
  children?: ReactNode
}

function PageHeaderComponent({ title, description, icon, badge, children }: PageHeaderProps) {
  return (
    <div className="mb-6 min-w-0">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <span className="text-3xl">{icon}</span>}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-[26px]">{title}</h1>
              {badge && (
                <span className="rounded-md bg-brand-tint px-2 py-0.5 text-xs font-semibold text-brand-ink">
                  {badge}
                </span>
              )}
            </div>
            {description && <p className="max-w-2xl text-sm leading-5 text-muted-foreground">{description}</p>}
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}

export { PageHeaderComponent as PageHeader }
export default PageHeaderComponent

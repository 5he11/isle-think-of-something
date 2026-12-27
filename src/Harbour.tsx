import { childCopy as copy, equippedLabel } from './content/copy'
import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Flag,
  LockKeyhole,
  MessageCircle,
  Octagon,
  Paintbrush,
  Shell,
} from 'lucide-react'
import type { Game } from './domain/types'
import { IslandArt, Inkling } from './IslandArt'
import catalogue from './content/cosmetics.json'
import badges from './content/badges.json'
import milestones from './content/milestones.json'

export const Stop = ({ stop }: { stop: () => void }) => (
  <button className="halt" onClick={stop}>
    <Octagon size={19} />
    {copy.actions.stop}
  </button>
)

const { places, chat, landmarks } = copy
export function Harbour({
  game,
  start,
  gate,
  stop,
  choose,
  onExplore,
  saveNotice,
}: {
  onExplore?: () => void
  saveNotice?: React.ReactNode
  game: Game | null
  start: (resume: boolean) => void
  gate: () => void
  stop: () => void
  choose: (pool: string) => void
}) {
  const [panel, show] = useState('')
  const panelHeading = useRef<HTMLHeadingElement>(null)
  const panelOpener = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (panel) panelHeading.current?.focus()
  }, [panel])
  function closePanel() {
    show('')
    panelOpener.current?.focus()
  }
  const island = game?.adventure
  const settings = game?.settings
  const visible = !!(settings?.reward_system_enabled && settings.island_visible && island)
  const animate =
    visible &&
    settings.animations_enabled &&
    settings.reward_notifications_enabled &&
    !settings.reduced_motion
  const ready = game?.prompts.length
  const unlocked = places.filter(([key]) => island?.unlocked_milestone_ids.includes(key))
  return (
    <main className={'harbour' + (animate ? ' motion' : '')}>
      <header className="sea-nav row">
        <div className="row mark">
          <Compass size={28} />
          {visible ? copy.harbour.name : copy.harbour.title}
        </div>
        <div className="row">
          {game && (
            <button onClick={gate}>
              <LockKeyhole size={17} />
              {copy.harbour.parent}
            </button>
          )}
          {game && <Stop stop={stop} />}
        </div>
      </header>
      <section className="hero">
        <div className="intro">
          <h1>
            {copy.harbour.first} <br />
            {copy.harbour.middle} <span>{copy.harbour.last}</span>
          </h1>
          <p>{copy.harbour.tagline}</p>
          {!game ? (
            <>
              <button className="launch" onClick={gate}>
                <LockKeyhole size={23} />
                {copy.harbour.setup}
                <ChevronRight />
              </button>
              <small>{copy.harbour.setupHint}</small>
            </>
          ) : !ready ? (
            <p className="muted">{copy.harbour.checkTopics}</p>
          ) : (
            <div className="stack">
              {game.resume && (
                <button className="primary" onClick={() => start(true)}>
                  {copy.harbour.resume}
                </button>
              )}
              <button className="launch" onClick={() => start(false)}>
                <Compass />
                {copy.harbour.start}
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
        {!game || visible ? (
          <IslandArt world={island} />
        ) : (
          <div className="quiet">
            <Inkling size={210} />
          </div>
        )}
      </section>
      {visible && (
        <>
          <nav className="row piers" aria-label={copy.harbour.nav}>
            {(
              [
                [copy.harbour.meet, MessageCircle],
                [copy.harbour.explore, Compass],
                [copy.harbour.book, BookOpen],
                ...(island.offered_pools.length ? [[copy.harbour.decorate, Paintbrush] as const] : []),
              ] as const
            ).map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={panel === name}
                aria-controls={panel === name ? 'island-panel' : undefined}
                onClick={(event) => {
                  panelOpener.current = event.currentTarget
                  if (name !== panel) onExplore?.()
                  show(panel === name ? '' : name)
                }}
              >
                {panel === name ? <Check size={21} /> : <Icon size={21} />}
                {name}
              </button>
            ))}
          </nav>
          {panel && (
            <section
              id="island-panel"
              className="card stack wharf"
              aria-label={panel}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closePanel()
              }}
            >
              <div className="row">
                <h2 ref={panelHeading} tabIndex={-1}>
                  {panel}
                </h2>
                <button onClick={closePanel}>{copy.actions.close}</button>
              </div>
              {panel === copy.harbour.meet && chat.map((line) => <p key={line}>{line}</p>)}
              {panel === copy.harbour.explore &&
                [...landmarks, ...unlocked].map(([key, title, desc]) => (
                  <details key={key}>
                    <summary>{title}</summary>
                    <p>{desc}</p>
                  </details>
                ))}
              {panel === copy.harbour.book &&
                (!island.badge_ids.length ? (
                  <p>{copy.harbour.emptyBook}</p>
                ) : (
                  <div className="row">
                    {badges.badges
                      .filter((b) => island.badge_ids.includes(b.id))
                      .map((b) => (
                        <div key={b.id} className="badge">
                          <Shell />
                          {b.title}
                        </div>
                      ))}
                  </div>
                ))}
              {panel === copy.harbour.decorate && (
                <div className="row">
                  {catalogue.pools
                    .filter((p) => island.offered_pools.includes(p.id))
                    .map((p) => {
                      const current = p.options.find(
                        (o) =>
                          o.id ===
                          island.cosmetic_equipped[p.slot as keyof typeof island.cosmetic_equipped],
                      )
                      return (
                        <button key={p.id} onClick={() => choose(p.id)}>
                          {equippedLabel(p.name, current?.name)}
                        </button>
                      )
                    })}
                </div>
              )}
            </section>
          )}
        </>
      )}
      {saveNotice}
    </main>
  )
}

export function Decoration({
  pool,
  firstShow,
  badge,
  stop,
  apply,
  home,
  saveNotice,
}: {
  pool: string
  saveNotice?: React.ReactNode
  firstShow: boolean
  badge?: boolean
  stop: () => void
  apply: (id: string) => Promise<void>
  home: (exit: 'later' | 'skip') => void
}) {
  const [busy, setBusy] = useState(false),
    [warning, setWarning] = useState('')
  const choice = catalogue.pools.find((p) => p.id === pool)!
  const first = pool === milestones.milestones[0].choice_pool
  return (
    <main className="centre stack">
      <div className="row top">
        <button onClick={() => home('skip')}>{copy.actions.skip}</button>
        <Stop stop={stop} />
      </div>
      <section className="card stack centred">
        <Flag size={50} fill="#feba51" />
        {firstShow && (
          <>
            <h1>{first ? copy.decoration.first : copy.decoration.opened}</h1>
            {first && <p>{copy.decoration.flag}</p>}
          </>
        )}
        {badge && <p>{copy.decoration.badge}</p>}
        {firstShow ? <h2>{choice.name}</h2> : <h1>{choice.name}</h1>}
        <p>{copy.decoration.choose}</p>
        <div className="row choices">
          {choice.options.map((item) => (
            <button
              key={item.id}
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await apply(item.id)
                } catch {
                  setWarning(copy.decoration.offline)
                } finally {
                  setBusy(false)
                }
              }}
            >
              <span aria-hidden="true">{item.symbol}</span>
              {item.name}
            </button>
          ))}
        </div>
        <button onClick={() => home('later')}>{copy.decoration.later}</button>
        <details>
          <summary>{copy.actions.help}</summary>
          {copy.actions.changeLater}
        </details>
        <p role="status">{warning}</p>
      </section>
      {saveNotice}
    </main>
  )
}

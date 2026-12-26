import { useState } from 'react'
import {
  BookOpen,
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
    Stop
  </button>
)

const places = [
  ['first_landing', 'Idea Garden', 'A little seed is growing in the garden.'],
  ['explorer_library', 'Explorer Library', 'A quiet nook for stories.'],
  ['maker_workshop', 'The Write Brothers’ Workshop', 'A place to make things.'],
  ['garden_tree', 'Garden tree', 'A shady spot in the garden.'],
  ['hill_path', 'Hill path', 'A winding path above the sea.'],
  ['observatory', 'The Imaginarium', 'Look up at the sky from the observatory.'],
  ['island_lanterns', 'Lantern walk', 'Little lights around the island.'],
  ['explorer_boat', 'Explorer Boat', 'A sail to catch the wind.'],
  ['main_complete', 'Island Seasons', 'Your island remembers your adventures.'],
]
const chat = [
  'Inkling: Welcome to my island!',
  'Crab: What’s it called?',
  'Inkling: Hmm… Isle Think of Something!',
  'Crab: That’s a funny name.',
  'Inkling: Wait… you’ve just named my island!',
]
export function Harbour({
  game,
  start,
  gate,
  stop,
  choose,
  onExplore,
}: {
  onExplore?: () => void
  game: Game | null
  start: (resume: boolean) => void
  gate: () => void
  stop: () => void
  choose: (pool: string) => void
}) {
  const [panel, show] = useState('')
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
          {visible ? 'Harbour' : 'Isle Think of Something!'}
        </div>
        <div className="row">
          {game && (
            <button onClick={gate}>
              <LockKeyhole size={17} />
              Parent Mode
            </button>
          )}
          {game && <Stop stop={stop} />}
        </div>
      </header>
      <section className="hero">
        <div className="intro">
          <h1>
            Isle Think <br />
            of <span>Something!</span>
          </h1>
          <p>Little ideas. Big adventures.</p>
          {!game ? (
            <>
              <button className="launch" onClick={gate}>
                <LockKeyhole size={23} />
                Parent setup
                <ChevronRight />
              </button>
              <small>A grown-up sets up your island first.</small>
            </>
          ) : !ready ? (
            <p className="muted">A grown-up can choose topics in Parent Mode.</p>
          ) : (
            <div className="stack">
              {game.resume && (
                <button className="primary" onClick={() => start(true)}>
                  Return to my ideas
                </button>
              )}
              <button className="launch" onClick={() => start(false)}>
                <Compass />
                Start a visit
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
          <nav className="row piers" aria-label="Around the island">
            {(
              [
                ['Meet Inkling', MessageCircle],
                ['Explore', Compass],
                ['Explorer Book', BookOpen],
                ...(island.offered_pools.length ? [['Decorate', Paintbrush] as const] : []),
              ] as const
            ).map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={panel === name}
                onClick={() => {
                  if (name !== panel) onExplore?.()
                  show(panel === name ? '' : name)
                }}
              >
                <Icon size={21} />
                {name}
              </button>
            ))}
          </nav>
          {panel && (
            <section className="card stack wharf" aria-label={panel}>
              <div className="row">
                <h2>{panel}</h2>
                <button onClick={() => show('')}>Close</button>
              </div>
              {panel === 'Meet Inkling' && chat.map((line) => <p key={line}>{line}</p>)}
              {panel === 'Explore' &&
                [
                  ['harbour', 'Harbour', 'Inkling and Crab live here.'],
                  ['tank', 'The Think Tank', 'An underwater idea laboratory.'],
                  ['twist', 'Plot Twist Point', 'A place to imagine a change.'],
                  ...unlocked,
                ].map(([key, title, desc]) => (
                  <details key={key}>
                    <summary>{title}</summary>
                    <p>{desc}</p>
                  </details>
                ))}
              {panel === 'Explorer Book' &&
                (!island.badge_ids.length ? (
                  <p>This is your book of island memories.</p>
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
              {panel === 'Decorate' && (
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
                          {p.name}
                          {current && ' · ' + current.name}
                        </button>
                      )
                    })}
                </div>
              )}
            </section>
          )}
        </>
      )}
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
}: {
  pool: string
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
        <button onClick={() => home('skip')}>Skip</button>
        <Stop stop={stop} />
      </div>
      <section className="card stack centred">
        <Flag size={50} fill="#feba51" />
        {firstShow && (
          <>
            <h1>
              {first ? 'Your first Explorer Visit is saved.' : 'Something new has opened on the island.'}
            </h1>
            {first && <p>The island has a new flag.</p>}
          </>
        )}
        {badge && <p>A new badge is in your Explorer Book.</p>}
        <h2>{choice.name}</h2>
        <p>Pick one you like.</p>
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
                  setWarning('That change isn’t saved yet. You can choose later.')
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
        <button onClick={() => home('later')}>Choose later</button>
        <details>
          <summary>Help</summary>You can change it later.
        </details>
        <p role="status">{warning}</p>
      </section>
    </main>
  )
}

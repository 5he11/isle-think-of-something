import { useChoicePage } from './focus'
import { childCopy as copy } from '../content/copy'
import {
  BookOpen,
  Bubbles,
  ChevronRight,
  Compass,
  Eye,
  MessageCircle,
  ShoppingBasket,
  Shuffle,
} from 'lucide-react'
import type { Game, Genre, Mode, Pool, Stage } from '../domain/types'
import type { Prompt } from '../content/prompts'
import { genres } from './gameplay'

export const paths = [
  { mode: 'idea_basket', Icon: ShoppingBasket, ...copy.paths.idea_basket },
  { mode: 'context_bridge', Icon: BookOpen, ...copy.paths.context_bridge },
  { mode: 'change_lab', Icon: Bubbles, ...copy.paths.change_lab },
] as const
export const genreIcons = {
  story: BookOpen,
  opinion: MessageCircle,
  description: Eye,
}

type Props = {
  game: Game
  stage: Stage
  chooseMode: (mode: Mode) => void
  chooseGenre: (genre: Genre) => void
  back: () => void
  onHome: () => void
  genre: Genre
  label?: string
  pool: Pool
  setPool: (pool: Pool) => void
  topics: Prompt[]
  tags: string[]
  filter: string
  setFilter: (tag: string) => void
  preview: number
  setPreview: (page: number) => void
  expose: (prompt: Prompt) => void
}
export function Topics({
  game,
  stage,
  chooseMode,
  chooseGenre,
  back,
  onHome,
  genre,
  label,
  pool,
  setPool,
  topics,
  tags,
  filter,
  setFilter,
  preview,
  setPreview,
  expose,
}: Props) {
  const hasPlay = !!game.prompts.length
  const promptPage = preview < topics.length ? preview : 0
  const choices = useChoicePage(promptPage, topics.length, setPreview)
  return (
    <>
      {stage === 'MODE_SELECT' && (
        <>
          {hasPlay ? (
            <>
              <div className="play-options">
                {paths.map(({ mode, name, Icon, detail }) => (
                  <button className="play-path" key={mode} onClick={() => chooseMode(mode)}>
                    <Icon />
                    <strong>{name}</strong> <span>{detail}</span>
                  </button>
                ))}
              </div>
              <fieldset className="play-pools">
                <legend>{copy.topics.sets}</legend>
                <button aria-pressed={pool === 'training'} onClick={() => setPool('training')}>
                  {copy.topics.training}
                </button>
                <button aria-pressed={pool === 'measured'} onClick={() => setPool('measured')}>
                  {copy.topics.measured}
                </button>
                {game.settings.transfer_enabled && (
                  <button
                    aria-pressed={pool === 'transfer_probe'}
                    onClick={() => setPool('transfer_probe')}
                  >
                    {copy.topics.transfer}
                  </button>
                )}
              </fieldset>
            </>
          ) : (
            <p>{copy.topics.check}</p>
          )}
          <button onClick={onHome}>{copy.actions.harbour}</button>
        </>
      )}
      {stage === 'GENRE_SELECT' && (
        <>
          <div className="play-options">
            {(Object.keys(genres) as Genre[]).map((g) => {
              const Icon = genreIcons[g]
              return (
                <button className="play-path" key={g} onClick={() => chooseGenre(g)}>
                  <Icon />
                  <strong>{genres[g]}</strong> <span>{copy.genreDetails[g]}</span>
                </button>
              )
            })}
          </div>
          <button onClick={back}>{copy.actions.changePath}</button>
        </>
      )}
      {stage === 'PROMPT_SELECT_OR_DRAW' && (
        <>
          {topics.length ? (
            <>
              <p>
                {label} · {genres[genre]}
              </p>
              {pool !== 'transfer_probe' && tags.length > 1 && (
                <div className="row">
                  <label htmlFor="topic-group">{copy.topics.filter}</label>
                  <select id="topic-group" value={filter} onChange={(e) => setFilter(e.target.value)}>
                    <option value="">{copy.topics.any}</option>
                    {tags.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag === 'realistic' ? copy.topics.realistic : tag}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="play-options">
                {topics.slice(promptPage, promptPage + 3).map((topic, index) => (
                  <button
                    ref={index === 0 ? choices.first : undefined}
                    className="play-path"
                    key={topic.prompt_id}
                    onClick={() => expose(topic)}
                  >
                    <Compass />
                    <strong>{topic.tags[0]}</strong>{' '}
                    <span>
                      {topic.knowledge_requirement === 'imaginative'
                        ? copy.topics.imagine
                        : copy.topics.explore}
                      <ChevronRight aria-hidden />
                    </span>
                  </button>
                ))}
              </div>
              <div className="row">
                <button
                  className="primary"
                  onClick={() => expose(topics[Math.floor(Math.random() * topics.length)])}
                >
                  <Shuffle />
                  {copy.topics.draw}
                </button>
                {topics.length > 3 && <button onClick={choices.next}>{copy.topics.other}</button>}
              </div>
            </>
          ) : (
            <p>{copy.topics.empty}</p>
          )}
          <div className="row">
            <button onClick={back}>{copy.actions.changePath}</button>
            <button onClick={onHome}>{copy.actions.harbour}</button>
          </div>
        </>
      )}
    </>
  )
}

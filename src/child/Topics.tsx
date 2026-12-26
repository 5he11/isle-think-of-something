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
  {
    name: 'Idea Basket',
    mode: 'idea_basket',
    Icon: ShoppingBasket,
    detail: 'Collect words and ideas.',
  },
  {
    name: 'Story Portal',
    mode: 'context_bridge',
    Icon: BookOpen,
    detail: 'Imagine a character.',
  },
  {
    name: 'Change Lab',
    mode: 'change_lab',
    Icon: Bubbles,
    detail: 'Try a story with a twist.',
  },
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
                <legend>Pick a set of topics</legend>
                <button aria-pressed={pool === 'training'} onClick={() => setPool('training')}>
                  Practice
                </button>
                <button aria-pressed={pool === 'measured'} onClick={() => setPool('measured')}>
                  Just questions
                </button>
                {game.settings.transfer_enabled && (
                  <button aria-pressed={pool === 'transfer_probe'} onClick={() => setPool('transfer_probe')}>
                    New Adventure
                  </button>
                )}
              </fieldset>
            </>
          ) : (
            <p>A grown-up can check the topics in Parent Mode.</p>
          )}
          <button onClick={onHome}>Back to the harbour</button>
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
                  <strong>{genres[g]}</strong>{' '}
                  <span>
                    {g === 'story'
                      ? 'Imagine what happens.'
                      : g === 'opinion'
                        ? 'Say what you think.'
                        : 'Describe or explain.'}
                  </span>
                </button>
              )
            })}
          </div>
          <button onClick={back}>Change path</button>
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
                  <label htmlFor="topic-group">Show topics about</label>
                  <select id="topic-group" value={filter} onChange={(e) => setFilter(e.target.value)}>
                    <option value="">Anything</option>
                    {tags.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag === 'realistic' ? 'everyday life' : tag}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="play-options">
                {topics.slice(promptPage, promptPage + 3).map((topic) => (
                  <button className="play-path" key={topic.prompt_id} onClick={() => expose(topic)}>
                    <Compass />
                    <strong>{topic.tags[0]}</strong>{' '}
                    <span>
                      {topic.knowledge_requirement === 'imaginative' ? 'Imagine' : 'Explore'}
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
                  Draw a topic
                </button>
                {topics.length > 3 && (
                  <button onClick={() => setPreview(promptPage + 3 >= topics.length ? 0 : promptPage + 3)}>
                    Other topics
                  </button>
                )}
              </div>
            </>
          ) : (
            <p>There are no topics in this set. You can choose another path.</p>
          )}
          <div className="row">
            <button onClick={back}>Change path</button>
            <button onClick={onHome}>Back to the harbour</button>
          </div>
        </>
      )}
    </>
  )
}

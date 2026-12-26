import { childCopy } from './content/copy'
import type { AdventureState } from './adventure'
import catalogue from './content/cosmetics.json'
const ink = '#183953'
export function Inkling({ size = 130 }: { size?: number }) {
  return <img width={size} src="/ink.svg" alt={childCopy.interface.inkling} />
}
export function Crab() {
  return (
    <svg viewBox="0 0 148 110" width="100%" role="img" aria-label={childCopy.interface.crab}>
      <g fill="#ff7860" stroke={ink} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M47 69Q15 66 16 88M46 76Q27 78 29 96M52 82Q42 92 47 101M99 69Q131 66 132 88M98 76Q119 78 118 96M95 82Q105 92 100 101"
          fill="none"
          strokeWidth="6"
        />
        <path d="M40 63Q20 67 14 46M107 63Q127 67 133 46" fill="none" strokeWidth="8" />
        <path d="M17 14C-22 57 40 70 40 31L20 39ZM134 19C167 62 108 69 109 30L127 40Z" />
        <rect x="32" y="38" width="84" height="52" rx="26" />
        <g fill="white">
          <ellipse cx="52" cy="33" rx="13" ry="17" />
          <ellipse cx="93" cy="33" rx="13" ry="17" />
        </g>
        <path d="M62 59q10 14 22 0" fill="none" />
      </g>
      <g fill={ink}>
        <circle cx="49" cy="32" r="6" />
        <circle cx="90" cy="32" r="6" />
      </g>
    </svg>
  )
}
function Palm({ at }: { at: string }) {
  return (
    <g transform={at}>
      <path d="M-9 121Q21 72 1 3Q46 62 11 121Z" fill="#b57043" />
      <path d="M8 96l10 2m-2-29h10M14 43l9 1" fill="none" stroke="#784c41" />
      {[-1, 1].map((k) => (
        <g key={k} transform={'scale(' + k + ' 1)'}>
          <path d="M0 4Q26-81 88-23L53-21L55-29L44-19Q22-17 0 4" fill="#6dc85c" />
          <path d="M0 4Q73-32 93 45L73 31L71 20L66 28L47 20L41 9L36 16Z" fill="#1e9b69" />
          <path d="M0 4Q58 4 36 75L24 55L27 41L19 46Z" fill="#5bb955" />
        </g>
      ))}
      <circle cx="-6" cy="8" r="9" fill="#ac633f" />
      <circle cx="9" cy="12" r="9" fill="#c2854f" />
    </g>
  )
}
function House({ at, colour }: { at: string; colour: string }) {
  return (
    <g transform={at}>
      <path fill="#fff4c3" d="M0 0h75v58H0z" />
      <path d="M-8 5L17-28H60L84 5Z" fill={colour} />
      <path fill="#8c5137" d="M26 58V34a11 11 0 0 1 22 0v24Z" />
      <path d="M9 20h9v13H9zM58 20h9v13h-9z" fill="#5cc3ca" />
    </g>
  )
}

export function IslandArt({ world }: { world?: AdventureState | null }) {
  const has = (id: string) => world?.unlocked_milestone_ids.includes(id)
  function decor(slot: keyof AdventureState['cosmetic_equipped'], x: number, y: number, fallback = '') {
    const choice = catalogue.pools
      .flatMap((p) => p.options)
      .find((o) => o.id === world?.cosmetic_equipped[slot])
    return (
      <text x={x} y={y} textAnchor="middle" fontSize="28" stroke="none" fill={ink}>
        {choice?.symbol || fallback}
      </text>
    )
  }
  return (
    <div className="isle">
      <svg viewBox="0 0 700 530" role="img" aria-label={childCopy.interface.landscape}>
        <g stroke={ink} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="468" cy="116" r="84" fill="#ffe58a" stroke="#fff2ad" strokeWidth="14" />
          <g fill="#ffffef" stroke="none">
            <path d="M42 149q-6-20 32-24c1-46 66-48 75-11q37-9 39 17q38 2 30 18z" />
            <path d="M489 145q-2-18 23-21c0-30 45-38 56-16q51-54 73 10q39-1 39 27Z" />
            <path d="M139 70q5-16 24-14q29-51 62 2q23-6 29 12z" />
          </g>
          <path
            d="M330 68q12-6 22 7q9-17 27-16m-96 40q14-4 19 6q4-10 17-11m261-36q10-4 17 6q5-12 17-12"
            fill="none"
          />
          <ellipse cx="360" cy="393" rx="329" ry="97" fill="#65d5ce" stroke="none" />
          <ellipse cx="351" cy="370" rx="298" ry="97" fill="#36b4b4" stroke="#e0ffff" strokeWidth="8" />
          <path
            d="M77 363Q94 282 173 274L461 246Q621 266 632 357C640 419 473 449 287 432Q67 418 77 363Z"
            fill="#f3b865"
          />
          <path
            d="M77 350Q94 269 173 261L461 233Q621 253 632 344C640 406 473 436 287 419Q67 405 77 350Z"
            fill="#ffe39b"
          />
          <path
            d="M99 330Q120 270 189 265Q214 145 324 185Q407 78 485 215Q567 204 594 314Q617 359 410 361Q220 378 99 330Z"
            fill="#8ad573"
          />
          <path
            d="M154 324Q215 290 255 320Q273 271 339 301Q375 227 454 272L528 314Q483 364 220 344Z"
            fill="#bade63"
            stroke="none"
          />
          {has('hill_path') && (
            <path stroke="#ffe4a4" strokeWidth="13" fill="none" d="M366 342q-34-32 28-45t-5-45t-6-68" />
          )}
          <Palm at="translate(519 172) rotate(-9) scale(1.12)" />
          <Palm at="translate(116 244) rotate(-15) scale(.71)" />
          <g transform="translate(222 96)">
            <path d="M-22 58H24L44 207H-44Z" fill="#fff8db" />
            <path d="M-26 87H28L33 125H-32ZM-37 164H38L44 207H-44Z" fill="#fb7051" />
            <path d="M-14 207v-25a14 14 0 0 1 28 0v25Z" fill="#32627b" />
            <rect x="-25" y="12" width="50" height="46" rx="5" fill="#ffdd5b" />
            <path d="M0 13V56M-38 57V39H38V57" fill="none" />
            <rect x="-42" y="53" width="84" height="12" rx="6" fill="#275474" />
            <path d="M0-26V-9M-36 15L0-13L36 15Z" fill="#fa6657" />
            <circle cy="-29" r="5" fill="#ffbe39" />
            <circle cy="140" r="9" fill="#78dbe7" />
          </g>
          {has('first_landing') && (
            <g>
              <path d="M279 304V159M279 165Q297 154 343 169V210Q301 199 279 210Z" fill="#fff6b7" />
              {decor('harbour_flag', 310, 197, '⚓')}
              <path d="M455 333q-32 0-26-24q22-2 26 24q0-28 27-24q1 20-27 24" fill="#3c9c41" />
            </g>
          )}
          {has('garden_path') && (
            <g>
              <path
                d="M302 385Q395 318 436 348"
                stroke="#dec49f"
                strokeDasharray="12 22"
                strokeWidth="14"
                fill="none"
              />
              {decor('garden_path', 389, 364)}
            </g>
          )}
          {has('explorer_library') && (
            <g>
              <House at="translate(296 246)" colour="#f8786c" />
              {decor('reading_nook', 298, 302)}
            </g>
          )}
          {has('maker_workshop') && (
            <g>
              <House at="translate(446 233) scale(.84)" colour="#aa80ef" />
              {decor('workshop_theme', 514, 284)}
            </g>
          )}
          {has('garden_tree') && (
            <g>
              <path d="M455 334v-56" strokeWidth="12" stroke="#854c30" />
              <path
                d="M459 303C389 318 392 265 426 264C434 223 496 254 478 274C515 280 490 315 459 303Z"
                fill="#3ba76d"
              />
              {decor('tree_decoration', 450, 292)}
            </g>
          )}
          {has('observatory') && (
            <g>
              <path d="M368 181v-36a38 38 0 0 1 76 0v36Z" fill="#a58be5" />
              <path d="M367 146h76M410 130l41-31" strokeWidth="12" />
              {decor('telescope', 454, 107)}
            </g>
          )}
          {has('island_lanterns') && (
            <g>
              <path d="M234 253q198 127 301-39" fill="none" strokeWidth="2" />
              {[308, 365, 425, 475].map((x, k) => (
                <g key={x}>{decor('lantern', x, [303, 314, 310, 288][k], '🏮')}</g>
              ))}
            </g>
          )}
          {has('hill_path') && decor('island_animal', 416, 219, '🐇')}
          {has('main_complete') && decor('sculpture', 560, 351, '🐬')}
          <g fill="#b07951">
            <path d="M107 380v62m112-62v62" strokeWidth="14" stroke="#755742" />
            {[0, 1, 2, 3].map((i) => (
              <path
                key={i}
                transform={'translate(' + -9 * i + ' ' + i * 15 + ')'}
                d="M133 363h106v15H124Z"
                fill={i % 2 ? '#c78952' : '#edaf68'}
              />
            ))}
          </g>
          <g transform="translate(53 396) rotate(-5)">
            <path d="M0 35H133Q107 84 37 68Z" fill="#df674d" />
            <path d="M6 43H126" stroke="#fff4d5" strokeWidth="6" />
            <path d="M66 34V-59L17 24H66M74-45L117 22H74Z" fill="#fff6cd" />
            {decor('sail', 53, 19)}
          </g>
          <path
            d="M40 349h43m13 118h58m-32 13h19m367-29h87m-43 18h17m44-66h60m-391 69h25m-8 17h43"
            fill="none"
            stroke="#f4fffb"
            strokeWidth="6"
          />
        </g>
      </svg>
      <div className="sailor">
        <Inkling size={200} />
      </div>
      <div className="companion">
        <Crab />
      </div>
    </div>
  )
}

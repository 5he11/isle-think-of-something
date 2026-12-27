// Child interface copy. Prompt, operator and adventure catalogues are versioned
// separately. See copy.test.ts for their joint review and docs/copy.md for scope.
export const childCopy = {
  interface: {
    opening: 'Opening the harbour…',
    connection: 'Connection needed',
    grownUp: 'Ask a grown-up to check the connection or renew family sign-in.',
    signIn: 'Open sign-in separately',
    retry: 'Retry',
    stopped: 'Stopped.',
    island: 'Back to the island',
    finish: 'Sea you later',
    stayOpen: 'Keep this tab open. Ask a grown-up to check the connection.',
    saveHelp: 'Save help for a grown-up',
    retrySave: 'Retry save',
    inkling: 'Inkling the octopus',
    crab: 'Crab',
    landscape: 'A little green island with a striped lighthouse, a jetty and a boat',
  },
  actions: {
    stop: 'Stop',
    skip: 'Skip',
    help: 'Help',
    pause: 'Pause',
    resume: 'Resume',
    close: 'Close',
    harbour: 'Back to the harbour',
    changePath: 'Change path',
    different: 'A different topic',
    changeLater: 'You can change it later.',
  },
  save: {
    confirmed: 'Your ideas are saved.',
    pending: 'Saving…',
    offline: 'Not saved yet.',
    draft: 'These words are still in the box.',
  },
  harbour: {
    title: 'Isle Think of Something!',
    first: 'Isle Think',
    middle: 'of',
    last: 'Something!',
    tagline: 'Little ideas. Big adventures.',
    name: 'Harbour',
    parent: 'Parent Mode',
    setup: 'Parent setup',
    setupHint: 'A grown-up sets up your island first.',
    checkTopics: 'A grown-up can choose topics in Parent Mode.',
    resume: 'Return to my ideas',
    start: 'Start a visit',
    nav: 'Around the island',
    meet: 'Meet Inkling',
    explore: 'Explore',
    book: 'Explorer Book',
    decorate: 'Decorate',
    emptyBook: 'This is your book of island memories.',
  },
  chat: [
    'Inkling: Welcome to my island!',
    'Crab: What’s it called?',
    'Inkling: Hmm… Isle Think of Something!',
    'Crab: That’s a funny name.',
    'Inkling: Wait… you’ve just named my island!',
  ],
  landmarks: [
    ['harbour', 'Harbour', 'Inkling and Crab live here.'],
    ['tank', 'The Think Tank', 'An underwater idea laboratory.'],
    ['twist', 'Plot Twist Point', 'A place to imagine a change.'],
  ],
  places: [
    ['first_landing', 'Idea Garden', 'A little seed is growing in the garden.'],
    ['explorer_library', 'Explorer Library', 'A quiet nook for stories.'],
    ['maker_workshop', 'The Write Brothers’ Workshop', 'A place to make things.'],
    ['garden_tree', 'Garden tree', 'A shady spot in the garden.'],
    ['hill_path', 'Hill path', 'A winding path above the sea.'],
    ['observatory', 'The Imaginarium', 'Look up at the sky from the observatory.'],
    ['island_lanterns', 'Lantern walk', 'Little lights around the island.'],
    ['explorer_boat', 'Explorer Boat', 'A sail to catch the wind.'],
    ['main_complete', 'Island Seasons', 'Your island remembers your adventures.'],
  ],
  decoration: {
    first: 'Your first Explorer Visit is saved.',
    opened: 'Something new has opened on the island.',
    flag: 'The island has a new flag.',
    badge: 'A new badge is in your Explorer Book.',
    choose: 'Pick one you like.',
    later: 'Choose later',
    offline: 'That change isn’t saved yet. You can choose later.',
  },
  paths: {
    idea_basket: { name: 'Idea Basket', detail: 'Collect words and ideas.' },
    context_bridge: { name: 'Story Portal', detail: 'Imagine a character.' },
    change_lab: { name: 'Change Lab', detail: 'Try a story with a twist.' },
  },
  genres: { story: 'Story', opinion: 'Opinion', description: 'Description' },
  genreDetails: {
    story: 'Imagine what happens.',
    opinion: 'Say what you think.',
    description: 'Describe or explain.',
  },
  topics: {
    sets: 'Pick a set of topics',
    training: 'Practice',
    measured: 'Just questions',
    transfer: 'New Adventure',
    check: 'A grown-up can check the topics in Parent Mode.',
    filter: 'Show topics about',
    any: 'Anything',
    realistic: 'everyday life',
    imagine: 'Imagine',
    explore: 'Explore',
    draw: 'Draw a topic',
    other: 'Other topics',
    empty: 'There are no topics in this set. You can choose another path.',
    checking: 'Checking the topic…',
    inUse: 'This topic is already in use. You can choose another.',
    offline: 'We need a connection to open this topic. You can try again.',
  },
  stage: {
    controls: 'Round controls',
    mode: 'How shall we explore?',
    genre: 'What kind of ideas?',
    topic: 'Choose a topic',
    skipped: 'A different path?',
    selection: 'Now you can pick any one.',
    empty: 'You can finish here.',
    stretch: 'A little stretch?',
    quiet: 'Quiet time',
    paper: 'Want to use these ideas on paper?',
    complete: 'All done.',
    paused: 'Paused.',
  },
  help: {
    close: 'Close help',
    paused: 'Resume when you want to. Stopping is always allowed.',
    path: 'Choose a path you like. Stopping is always allowed.',
    selection: 'Any idea is okay. You can also keep them all.',
    empty: 'You can finish without choosing.',
    stretch: 'One word is okay. You can leave this empty.',
    paper: 'You can stop here.',
    firstClue: 'Explorers use clues when they want them.',
  },
  familiarity: {
    question: 'How much do you know about this topic?',
    choices: [
      ['Lots', 'familiar'],
      ['Some', 'somewhat_familiar'],
      ['Not much', 'unfamiliar'],
      ['Skip question', 'not_answered'],
    ],
  },
  bridge: {
    optional: 'You do not have to pretend this happened to you.',
    known: 'What do you know about this?',
    character: "Let's make a character.",
    roles: [
      ['A child', 'child'],
      ['An observer', 'observer'],
      ['A character from a book', 'book'],
      ['My own view', 'self'],
    ],
    name: 'What could we call them? (Optional)',
    self: 'Use my own view',
    use: 'Use this character',
    skip: 'Skip character',
    change: 'Change character',
  },
  collect: {
    intro: 'First we collect ideas. We do not choose yet.',
    next: 'Next clue',
    clue: 'Need a clue',
    information: 'I need information first',
    pause: 'You can pause here to find out more.',
    back: 'Back to ideas',
    skip: 'Skip clue',
    change: 'Kinds of change',
    enough: 'One word is enough.',
    source: 'Who is typing?',
    idea: 'Idea',
    exact: 'Confirm exact words',
    help: 'Record grown-up help',
    add: 'Add idea',
    another: 'Add another idea',
    done: "I'm done for now",
    adult: 'Grown-up · ',
  },
  sources: {
    typing: 'My typing',
    scribe: 'Parent scribe',
    content: 'Grown-up’s idea',
    reminder: 'Grown-up’s reminder',
  },
  speech: {
    speak: 'Speak on this device',
    clear: 'Clear these words',
    cancel: 'Cancel listening',
    missed: 'I didn’t catch that. You can speak again or type.',
    fallback: 'Try typing or ask a parent to write for you.',
    confirm: 'Confirm spoken words',
    parentCorrection: 'A parent corrected these words',
  },
  selection: {
    pick: 'Pick this',
    other: 'Show other ideas',
    surprise: 'Surprise me',
    all: 'Keep them all',
    none: 'Finish without choosing',
    change: 'Change my choice',
    add: 'Add and finish',
    skip: 'Finish without stretching',
    finish: 'Finish',
    quiet: 'Yes, quiet time',
    no: 'No, thanks',
  },
  stretch: {
    story: 'What could happen next?',
    opinion: 'What example could show that?',
    description: 'What is one more detail?',
  },
} as const

export function equippedLabel(pool: string, item?: string) {
  return item ? pool + ' · ' + item : pool
}

export function clueLabel(genre: string, step: { name: string; question: string }, level: number) {
  const name = step.name.replaceAll('_', ' ')
  return level === 1 ? genre : level === 2 ? name : name + ' · ' + step.question
}

// Preserve the actual fragments, including spacing. Only the surrounding
// authored text belongs to the language check.
export function speechConfirmation(words: string) {
  return `I heard “${words}”. You can change the words above or ask a grown-up to help.`
}

export function bridgeFrame(bridge: { route: string; name: string; known: string }) {
  const person =
    bridge.route === 'self'
      ? 'you'
      : bridge.name.trim()
        ? bridge.name
        : bridge.route === 'observer'
          ? 'an observer'
          : bridge.route === 'book'
            ? 'the character'
            : 'a child'
  const context = bridge.known.trim() ? `Think about “${bridge.known}”. ` : ''
  return `${context}What might ${person} notice?`
}

export function checkpointStatus(status: string, hasDraft: boolean) {
  const { confirmed, draft, pending, offline } = childCopy.save
  if (status === confirmed) return hasDraft ? draft : confirmed
  if (status === '' || status === pending) return status
  return offline
}

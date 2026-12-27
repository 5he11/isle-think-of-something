import { Component, type ReactNode } from 'react'
import { lock } from '../api'

// Tabs kept open across a deploy may request an old module that no longer
// exists. Keep the in-memory queue and its recovery preview outside this boundary.
export class ParentToolsBoundary extends Component<{
  children: ReactNode
  pending: boolean
  exit: () => void
}> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="centre card stack">
        <h1>Parent tools could not open</h1>
        <p role="alert">
          The game may have updated or lost its connection. Check your connection and family sign-in.
        </p>
        <a href="/" target="_blank" rel="noreferrer">
          Open family sign-in separately
        </a>
        {this.props.pending ? (
          <p>Keep this tab open. Retry the save or review the local copy before reloading.</p>
        ) : (
          <button
            onClick={() => {
              lock()
              window.location.reload()
            }}
          >
            Reload game
          </button>
        )}
        <button onClick={this.props.exit}>Lock and exit</button>
      </main>
    )
  }
}

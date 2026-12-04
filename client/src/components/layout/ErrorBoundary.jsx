import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('UI error', error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card mx-auto my-10 max-w-lg p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><AlertTriangle /></div>
        <h2 className="text-lg font-bold">Something broke on this screen</h2>
        <p className="mt-1 text-sm text-slate-500">{String(this.state.error?.message || this.state.error)}</p>
        <button className="mt-5 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

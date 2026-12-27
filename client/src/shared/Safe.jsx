import { Component } from 'react';
// If a screen fails, show a way back instead of a blank page
export default class Safe extends Component {
  constructor(p) { super(p); this.state = { bad: false }; }
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e) { console.error(e); }
  render() {
    if (!this.state.bad) return this.props.children;
    return <div role="alert" style={{ padding: '18vh 24px', textAlign: 'center', fontSize: 17, lineHeight: 1.6 }}><p>ይህ ገጽ አልተከፈተም። እንደገና ይሞክሩ።<br />This page did not open. Please try again.</p><button type="button" className="btn" style={{ width: 'auto', minHeight: 48, padding: '0 24px' }} onClick={() => this.setState({ bad: false })}>እንደገና ሞክር / Try again</button></div>;
  }
}

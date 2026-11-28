import { Page } from '@/components/Page';

export const metadata = { title: 'About' };

export default function About() {
  return (
    <Page>
      <div className="about">
        <div className="lp-mark" aria-hidden="true"><span>{'>'}</span><i /><i /><i /></div>
        <h1 lang="el" className="about-word">ἐντολή</h1>
        <p className="about-lead">Greek for “a command”.</p>
        <p>The chevron is the command line; the bars are a voice. Lime is only for voice and action.</p>
        <div className="lp-swatches" aria-label="Brand colours">
          <span style={{ background: '#0E0F0C' }} title="Ink" /><span style={{ background: '#FAFAF7' }} title="Paper" /><span style={{ background: '#A6E01C' }} title="Voice lime" />
        </div>
        <p className="muted">Entoli makes apps work by voice: it learns your app, asks you about it, and ships voice menus into your code.</p>
        <p><a className="btn primary" href="/">Back to Entoli</a></p>
      </div>
    </Page>
  );
}

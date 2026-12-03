/**
 * The three layers, acted out on a phone. Pure markup: the CSS (.ls-*) plays each scene on a 12-second loop.
 * Every line appears at its moment and stays (fully opaque, so contrast holds at every frame).
 *   L1 · Menus          a calendar app; one spoken line fills one slot. The rest of the app is untouched.
 *   L2 · Deep           the AI is part of the app: it proposes, you pick, it books and tells Maya. (Max: it speaks.)
 *   L3 · Full control   the screen is the AI: one sentence, and it moves through the app by itself.
 */
import type { Level } from '@/lib/layers';

const Wave = () => <span className="ls-wave" aria-hidden="true"><i /><i /><i /></span>;

export function LayerScene({ level }: { level: Level }) {
  if (level === 'L1') {
    return (
      <div className="ls ls-l1">
        <div className="ls-app-head"><strong>Calendar</strong><span>Week 48</span></div>
        <div className="ls-slots">
          <div className="ls-slot"><span>Thu 15:00</span><em>Sam</em></div>
          <div className="ls-slot ls-target"><span>Fri 15:00</span><em className="ls-free">free</em><em className="ls-filled t2">Maya ✓</em></div>
          <div className="ls-slot"><span>Fri 16:00</span><em>free</em></div>
        </div>
        <div className="ls-bubble me t1">Book Maya Friday 3pm</div>
        <div className="ls-toast t3">✓ Booked · Undo</div>
        <div className="ls-bar"><Wave /><span>Ask Calendar…</span></div>
      </div>
    );
  }
  if (level === 'L2') {
    return (
      <div className="ls ls-l2">
        <div className="ls-app-head"><strong>Calendar <span className="ls-ai">✦ AI</span></strong><span>Week 48</span></div>
        <div className="ls-bubble me t1">Find time with Maya next week, no mornings</div>
        <div className="ls-bubble ai t2"><Wave />Thursday 4pm or Friday 3pm?<span className="ls-chips"><b>Thu 16:00</b><b>Fri 15:00</b></span></div>
        <div className="ls-bubble me t3">Friday</div>
        <div className="ls-bubble ai done t4"><Wave />Booked Friday 15:00. I told Maya.</div>
        <div className="ls-bar"><Wave /><span>Listening…</span></div>
      </div>
    );
  }
  return (
    <div className="ls ls-l3">
      <div className="ls-orb" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="ls-bubble me t1">Get me ready for Friday</div>
      <ul className="ls-steps">
        <li className="t2"><span>Calendar</span>Booked Maya, 15:00 ✓</li>
        <li className="t3"><span>Reminders</span>Leave at 14:30 ✓</li>
        <li className="t4"><span>Maps</span>Route saved ✓</li>
      </ul>
      <div className="ls-bubble ai done t5"><Wave />All set for Friday.</div>
    </div>
  );
}

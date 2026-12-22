import { ArchitectureDiagram } from '../components/ArchitectureDiagram';
import { AskBox } from '../components/AskBox';
import { GITHUB_URL } from '../components/NavBar';
import { useTitle } from '../lib/hooks';

const STACK: [string, string][] = [
  ['Python + NumPy + Numba', 'carrom physics for training'],
  ['Gymnasium', 'the RL environment interface'],
  ['Stable-Baselines3 (PPO)', 'the learning algorithm'],
  ['Kaggle notebooks', 'free CPU training and evaluation'],
  ['TypeScript', 'the same physics, ported for the browser'],
  ['React + Vite + Tailwind', 'this site'],
  ['Canvas 2D', 'the board at 60 fps'],
  ['Recharts', 'Lab charts'],
  ['Vercel Functions', 'shot explanations and questions'],
  ['Gemini, Groq', 'free language-model APIs, with a template fallback'],
];

export default function About() {
  useTitle('About');
  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-10 sm:px-6">
      <h1>About StrikerZero</h1>
      <div className="mt-6 grid gap-4 text-lg text-muted">
        <p className="max-w-prose">
          Carrom is a shot-planning game: every turn is one precise flick, and the result depends on a chain of collisions that is hard to predict. Most learning-to-play projects use reflex games with instant feedback. Here, a good shot may pay off only several turns later, if at all.
        </p>
        <p className="max-w-prose">
          StrikerZero started with no idea what carrom is. It only ever saw the positions of the coins and, at the end of each board, whether it won. A curriculum of easier boards, self-play against its own past versions, and a reward that can’t be gamed did the rest.
        </p>
      </div>

      <h2 className="mt-14">How the pieces fit</h2>
      <div className="mt-5"><ArchitectureDiagram /></div>

      <h2 className="mt-14">Tools used</h2>
      <ul className="mt-5 flex flex-wrap gap-2">
        {STACK.map(([t, d]) => (
          <li key={t} className="rounded-full border border-line px-3.5 py-1.5 text-sm">
            <span className="text-ink">{t}</span> <span className="text-muted">for {d}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-14">Limitations</h2>
      <ul className="mt-5 grid max-w-prose list-disc gap-2 pl-5 text-muted">
        <li>The physics is 2D: coins slide but never spin, jump or stack.</li>
        <li>Rules are a simplified club version: one board, no thumb shots, no points carried between boards.</li>
        <li>The board size, pocket size and striker size follow published federation laws; coin size and baseline position are close approximations.</li>
        <li>Every result comes from a fixed set of opponents. A strong human might still find weaknesses the bots never exposed.</li>
        <li>Each opponent you play is a single fixed checkpoint, not a live-learning system.</li>
      </ul>

      <h2 className="mt-14">Privacy</h2>
      <p className="mt-4 max-w-prose text-muted">
        No accounts, no cookies, no analytics. Games run entirely in your browser. When you ask for a shot explanation, only a small summary of that shot (coin counts, angle, power) is sent to a language model, never anything about you. Free-tier providers may use these summaries to improve their models.
      </p>

      <h2 className="mt-14">Ask about this project</h2>
      <p className="mt-3 max-w-prose text-muted">Answers come only from the project’s own facts and results. Questions about anything else get a polite no.</p>
      <div className="mt-5"><AskBox /></div>

      <p className="mt-14 text-muted">
        The full source, notebooks and tests are on <a className="link" href={GITHUB_URL}>GitHub</a>.
      </p>
    </div>
  );
}

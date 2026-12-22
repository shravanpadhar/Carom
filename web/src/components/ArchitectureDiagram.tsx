/** Static SVG version of the architecture diagram in PROJECT_END_TO_END.md (no Mermaid runtime). */
const BOX = { rx: 8, stroke: '#2A3530', fill: '#1E2723' };

function Node({ x, y, w, text, sub, tone }: { x: number; y: number; w: number; text: string; sub?: string; tone?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={sub ? 50 : 38} {...BOX} stroke={tone ?? BOX.stroke} />
      <text x={x + w / 2} y={y + (sub ? 21 : 24)} textAnchor="middle" fill="#ECE7DC" fontSize="13" fontFamily="IBM Plex Sans, sans-serif">{text}</text>
      {sub && <text x={x + w / 2} y={y + 38} textAnchor="middle" fill="#A3ACA6" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">{sub}</text>}
    </g>
  );
}

function Arrow({ d }: { d: string }) {
  return <path d={d} stroke="#A3ACA6" strokeWidth="1.4" fill="none" markerEnd="url(#arr)" />;
}

export function ArchitectureDiagram() {
  return (
    <figure>
      <div className="overflow-x-auto rounded-card border border-line bg-surface p-3">
        <svg viewBox="0 0 860 420" className="min-w-[680px]" role="img" aria-labelledby="arch-title arch-desc">
          <title id="arch-title">StrikerZero architecture</title>
          <desc id="arch-desc">
            On Kaggle, a Python physics engine feeds a Gymnasium environment, PPO training saves checkpoints, and an evaluation notebook exports model files, results and replays.
            Those files are committed to GitHub, which runs tests and deploys to Vercel. In the visitor’s browser, the React app runs the TypeScript physics engine and a tiny neural network.
            Only shot explanations call a Vercel Function, which tries Gemini, then Groq, then a built-in template.
          </desc>
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10Z" fill="#A3ACA6" />
            </marker>
          </defs>
          <rect x="10" y="10" width="250" height="400" rx="12" fill="none" stroke="#E0A43A" strokeDasharray="5 5" />
          <text x="24" y="34" fill="#E0A43A" fontSize="13" fontFamily="IBM Plex Sans, sans-serif">Kaggle notebook (free CPU)</text>
          <Node x={30} y={52} w={210} text="Python physics (Numba)" />
          <Node x={30} y={116} w={210} text="CarromEnv + self-play" />
          <Node x={30} y={180} w={210} text="PPO training" sub="Stable-Baselines3" />
          <Node x={30} y={256} w={210} text="Evaluation panel" sub="seeds, CIs, Elo, ablations" />
          <Node x={30} y={332} w={210} text="Export" sub="models, results, replays, GIF" />
          <Arrow d="M135 90v24" /><Arrow d="M135 154v24" /><Arrow d="M135 230v24" /><Arrow d="M135 306v24" />

          <Node x={300} y={332} w={150} text="GitHub repo" sub="artifacts committed" />
          <Node x={300} y={240} w={150} text="GitHub Actions" sub="pytest, vitest, build" />
          <Node x={300} y={150} w={150} text="Vercel (Hobby)" sub="static app + functions" />
          <Arrow d="M240 357h58" /><Arrow d="M375 330v-38" /><Arrow d="M375 330c-40-60-40-110 0-128" />

          <rect x="490" y="10" width="360" height="250" rx="12" fill="none" stroke="#3FB8A8" strokeDasharray="5 5" />
          <text x="504" y="34" fill="#3FB8A8" fontSize="13" fontFamily="IBM Plex Sans, sans-serif">Visitor’s browser (no server needed to play)</text>
          <Node x={510} y={52} w={150} text="React UI" />
          <Node x={680} y={52} w={150} text="Tiny MLP policy" sub="JSON weights" />
          <Node x={510} y={130} w={150} text="TypeScript physics" />
          <Node x={680} y={130} w={150} text="Canvas, 60 fps" />
          <Node x={510} y={200} w={320} text="Rules, replays, bots" />
          <Arrow d="M585 90v38" /><Arrow d="M660 71h18" /><Arrow d="M755 104c0 14-60 30-95 40" /><Arrow d="M660 149h18" />
          <Arrow d="M450 175h38" />

          <Node x={510} y={300} w={150} text="Vercel Function" sub="/api/commentary, /api/ask" />
          <Node x={700} y={282} w={130} text="Gemini (free)" />
          <Node x={700} y={330} w={130} text="Groq (fallback)" />
          <Node x={700} y={378} w={130} text="Template" />
          <Arrow d="M585 90c-40 80-40 170 0 208" />
          <Arrow d="M660 315h38" /><Arrow d="M660 325c20 10 25 20 38 24" /><Arrow d="M660 335c20 30 25 50 38 60" />
        </svg>
      </div>
      <figcaption className="mt-2 text-sm text-muted">Training and serving never need to be online at the same time: the bridge between them is a handful of files in the repository.</figcaption>
    </figure>
  );
}

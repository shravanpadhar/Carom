import { ANGLE_MAX, ANGLE_MIN, POWER_MAX, POWER_MIN, STRIKER_X_MAX } from '../engine/constants';
import type { Aim } from '../game/input';
import { Button } from './Button';

/** Sliders mirror every pointer/keyboard control, so the game is playable with any input. */
export function AimControls({ aim, onChange, onShoot, disabled, assist, onAssist }: {
  aim: Aim; onChange: (a: Aim) => void; onShoot: () => void; disabled: boolean; assist: boolean; onAssist: (v: boolean) => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">
          <span className="flex justify-between text-muted">Striker <span className="num text-ink">{(aim.x * 100).toFixed(1)} cm</span></span>
          <input type="range" min={-STRIKER_X_MAX} max={STRIKER_X_MAX} step={0.001} value={aim.x} disabled={disabled}
            onChange={(e) => onChange({ ...aim, x: +e.target.value })} className="h-11 accent-[#E0A43A]" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="flex justify-between text-muted">Angle <span className="num text-ink">{aim.angle.toFixed(1)}°</span></span>
          <input type="range" min={ANGLE_MIN} max={ANGLE_MAX} step={0.1} value={ANGLE_MAX + ANGLE_MIN - aim.angle} disabled={disabled}
            aria-valuetext={`${aim.angle.toFixed(1)} degrees`}
            onChange={(e) => onChange({ ...aim, angle: ANGLE_MAX + ANGLE_MIN - +e.target.value })} className="h-11 accent-[#E0A43A]" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="flex justify-between text-muted">Power <span className="num text-ink">{aim.power.toFixed(2)} m/s</span></span>
          <input type="range" min={POWER_MIN} max={POWER_MAX} step={0.05} value={aim.power} disabled={disabled}
            onChange={(e) => onChange({ ...aim, power: +e.target.value })} className="h-11 accent-[#E0A43A]" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onShoot} disabled={disabled} className="min-h-[48px] flex-1 sm:flex-none sm:px-8">Shoot</Button>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={assist} onChange={(e) => onAssist(e.target.checked)} className="h-4 w-4 accent-[#E0A43A]" />
          Aim assist (shows first contact)
        </label>
      </div>
    </div>
  );
}
